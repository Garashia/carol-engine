#include "memory.hpp"
#include "providers.hpp"
#include <set>
#include <algorithm>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>

namespace carol::memory {
namespace {
namespace fs = std::filesystem;
using std::string;
const Path store = ".carol/memory";
const Path records = ".carol/history";
const Context defaults{"gemini", "chatgpt", "claude"};
const Context keys{"vision", "rules", "interfaces"};
constexpr std::size_t contextLimit = 24 * 1024;
constexpr std::size_t archiveLimit = 2 * 1024 * 1024;
// A scene can itself reach 2 MiB. Only prompt snapshots and their revisions
// need space for both a full scene and the surrounding instructions.
std::size_t historyLimit(const string& filename) {
    const auto base = filename.substr(0, filename.find(".rev-"));
    const string suffix = ".prompt.txt";
    const bool prompt = base.size() > suffix.size() &&
        base.compare(base.size() - suffix.size(), suffix.size(), suffix) == 0;
    return prompt ? 4 * 1024 * 1024 : archiveLimit;
}
const char* usage = R"(carol ai memory set vision|rules|interfaces TEXT
carol ai memory add decision|failure|interface|task all|PROVIDER TEXT
carol ai memory list
carol ai memory remove ID
carol ai memory clear vision|rules|interfaces
)";
const char* historyUsage = "carol ai history [JOB [FILENAME]]\n";

void require(bool ok, const string& msg) {
    if (!ok) throw std::runtime_error(msg);
}

// Walk only fixed paths and validated job IDs. Reject dangling links as well.
bool directory(const Path& dir, bool create = false) {
    Path current;
    for (const auto& part : dir) {
        current /= part;
        auto entry = fs::symlink_status(current);
        if (!fs::exists(entry)) {
            if (!create) return false;
            fs::create_directory(current);
            entry = fs::symlink_status(current);
        }
        require(fs::is_directory(entry), "unsafe directory: " + current.string());
    }
    return true;
}

bool validProvider(const string& target) {
    return providers::validName(target);
}

bool validNote(const string& kind, const string& target) {
    return (kind == "decision" || kind == "failure" || kind == "interface" || kind == "task")
        && (target == "all" || validProvider(target));
}

struct Note {
    std::uint64_t id;
    string kind, target, text;
};

struct State {
    std::uint64_t next = 1;
    Context shared;
    std::vector<Note> notes;

    // Preserve spaces, quotes, backslashes and embedded line breaks byte-for-byte.
    string encode() const {
        std::ostringstream out;
        out << "carol-memory-v1 " << next << ' ' << notes.size() << '\n';
        for (const auto& text : shared) out << std::quoted(text) << '\n';
        for (const auto& n : notes)
            out << n.id << ' ' << n.kind << ' ' << n.target << ' ' << std::quoted(n.text) << '\n';
        return out.str();
    }

    string render(const string& target, bool independent = false) const {
        string result;
        for (size_t k = 0; k < keys.size(); ++k)
            if (!shared[k].empty()) result += keys[k] + " " + quote_json(shared[k]) + "\n";
        for (const auto& n : notes) {
            if (n.target != "all" && n.target != target) continue;
            if (independent && n.kind != "task" && n.kind != "interface") continue;
            result += n.kind + " #" + std::to_string(n.id) + " " + quote_json(n.text) + "\n";
        }
        require(result.size() <= contextLimit,
                "memory exceeds 24 KiB for " + target + ". Shorten entries or remove notes.");
        return result;
    }

    Context project() const {
        Context result;
        for (size_t i = 0; i < defaults.size(); ++i)
            result[i] = render(defaults[i]);
        return result;
    }
};

State load() {
    State s;
    const auto file = store / "entries";
    if (!directory(store) || !fs::exists(fs::symlink_status(file))) return s;
    const string data = read_file(file, 256 * 1024);
    const string invalid = "invalid .carol/memory/entries";
    std::istringstream in(data);
    string version;
    size_t count;
    require((in >> version >> s.next >> count) && version == "carol-memory-v1" && s.next > 0, invalid);
    for (auto& text : s.shared) require(bool(in >> std::quoted(text)), invalid);
    for (size_t i = 0; i < count; ++i) {
        Note n;
        require((in >> n.id >> n.kind >> n.target >> std::quoted(n.text))
                && n.id > (i ? s.notes.back().id : 0) && n.id < s.next
                && validNote(n.kind, n.target) && !n.text.empty(), invalid);
        s.notes.push_back(std::move(n));
    }
    require(s.encode() == data, invalid);
    return s;
}

bool validJob(const string& id) {
    return !id.empty() && id.size() <= 32 && id.find_first_not_of("0123456789") == string::npos;
}

bool validFile(const string& name, size_t limit = 160) {
    const string chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return !name.empty() && name.size() <= limit && chars.find(name.front()) != string::npos
        && name.find_first_not_of(chars + "._-") == string::npos;
}
} // namespace

Context project() { return load().project(); }
string project(const string& slug) {
    require(validProvider(slug), "invalid memory target");
    return load().render(slug);
}
string review(const string& slug) {
    require(validProvider(slug), "invalid reviewer");
    return load().render(slug, true);
}
string planning() { return load().render("all", true); }

int configure(const Args& a) {
    if (a.empty() || a == Args{"help"} || a == Args{"--help"}) {
        std::cout << usage;
        return 0;
    }
    auto s = load();
    if (a == Args{"list"}) {
        for (size_t i = 0; i < keys.size(); ++i)
            if (!s.shared[i].empty()) std::cout << keys[i] << ' ' << quote_json(s.shared[i]) << '\n';
        for (const auto& n : s.notes)
            std::cout << n.id << ' ' << n.kind << ' ' << n.target << ' ' << quote_json(n.text) << '\n';
        return 0;
    }
    if ((a[0] == "set" && a.size() == 3) || (a[0] == "clear" && a.size() == 2)) {
        const auto k = std::find(keys.begin(), keys.end(), a[1]);
        require(k != keys.end() && (a[0] == "clear" || !a[2].empty()), usage);
        s.shared[k - keys.begin()] = a[0] == "clear" ? "" : a[2];
    } else if (a[0] == "add" && a.size() == 4) {
        if (a[2] != "all") providers::load().index(a[2]);
        require(validNote(a[1], a[2]) && !a[3].empty(), usage);
        require(s.next < std::numeric_limits<std::uint64_t>::max(), "memory IDs exhausted");
        s.notes.push_back({s.next++, a[1], a[2], a[3]});
    } else if (a[0] == "remove" && a.size() == 2) {
        auto n = std::find_if(s.notes.begin(), s.notes.end(),
                              [&](const Note& v) { return std::to_string(v.id) == a[1]; });
        require(n != s.notes.end(), "unknown note ID. See carol ai memory list");
        s.notes.erase(n);
    } else throw std::runtime_error(usage);

    s.project(); // Reject oversize projections before replacing the last good state.
    const auto data = s.encode();
    require(data.size() <= 256 * 1024, "memory store exceeds 256 KiB");
    std::set<string> targets;
    for (const auto& n : s.notes)
        if (n.target != "all" && targets.insert(n.target).second) (void)s.render(n.target);
    directory(store, true);
    write_atomic(store / "entries", data);
    if (a[0] == "add") std::cout << s.notes.back().id << '\n';
    return 0;
}

void archive(const string& id, const string& filename, const string& content) {
    // Reserve space for the revision suffix and keep generated names read-only.
    require(validJob(id) && validFile(filename, 128) && filename.find(".rev-") == string::npos,
            "invalid history job or file");
    require(content.size() <= historyLimit(filename), "history file too large");
    const auto dir = records / id;
    directory(dir, true);
    const auto file = dir / filename;
    if (fs::exists(fs::symlink_status(file))) {
        const auto old = read_file(file, historyLimit(filename));
        if (old == content) return;
        // Preserve the previous attempt first. A failed replacement leaves it readable.
        for (size_t i = 1;; ++i) {
            const auto backup = filename + ".rev-" + std::to_string(i);
            require(validFile(backup), "history revision filename too long");
            if (fs::exists(fs::symlink_status(dir / backup))) continue;
            write_atomic(dir / backup, old);
            break;
        }
    }
    write_atomic(file, content);
}

string lookup(const string& id, const string& filename) {
    require(validJob(id) && validFile(filename), "invalid history job or file");
    require(directory(records / id), "unknown history job");
    return read_file(records / id / filename, historyLimit(filename));
}

int history(const Args& a) {
    if (a == Args{"help"} || a == Args{"--help"}) {
        std::cout << historyUsage;
        return 0;
    }
    if (a.size() == 2) {
        std::cout << lookup(a[0], a[1]);
        return 0;
    }
    require(a.empty() || (a.size() == 1 && validJob(a[0])), historyUsage);
    const auto dir = a.empty() ? records : records / a[0];
    if (!directory(dir)) {
        require(a.empty(), "unknown history job");
        return 0;
    }
    Args names;
    for (const auto& item : fs::directory_iterator(dir)) {
        const auto name = item.path().filename().string();
        const auto status = item.symlink_status();
        if (a.empty() ? validJob(name) && fs::is_directory(status)
                      : validFile(name) && fs::is_regular_file(status))
            names.push_back(name);
    }
    std::sort(names.begin(), names.end());
    for (const auto& name : names) std::cout << name << '\n';
    return 0;
}
} // namespace carol::memory
