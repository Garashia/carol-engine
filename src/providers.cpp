#include "providers.hpp"
#include "json.hpp"
#include <algorithm>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace carol::providers {
namespace fs = std::filesystem;
using std::string;
namespace {
const Path file = ".carol/providers.json";
constexpr size_t maxConfig = 64 * 1024;
const char* usage = R"(carol ai provider list
carol ai provider add NAME DRIVER MODEL [--base URL] [--key-env ENV_NAME]
carol ai provider remove NAME
carol ai provider test NAME
Drivers: ollama, openai-local, openai-compatible, openai, anthropic, gemini.
Use an environment variable name, never a key. Only test sends a probe.
)";
void require(bool ok, const string& reason) {
    if (!ok) throw std::runtime_error(reason);
}
void checkName(const string& name) {
    require(validName(name) && name != "gemini" && name != "chatgpt" && name != "claude",
            "use a distinct lowercase name (1..32 letters, digits or hyphens; start with a letter)");
}
} // namespace

bool validName(const string& name) {
    const string letters = "abcdefghijklmnopqrstuvwxyz";
    if (name.empty() || name.size() > 32 || letters.find(name[0]) == string::npos ||
        name.find_first_not_of(letters+"0123456789-") != string::npos) return false;
    // Reserve history names, planning view prefixes and review suffixes.
    return name != "all" && name != "current" && name != "planning" &&
           name.rfind("plan-", 0) != 0 && name.find("-review") == string::npos &&
           name.find("-followup") == string::npos;
}

void Registry::localOnly() {
    names.clear();
    for (auto it = profiles.begin(); it != profiles.end();) {
        auto& driver = it->second.driver;
        if (driver == "ollama" || driver == "openai-local") {
            names.push_back(it->first);
            ++it;
        } else it = profiles.erase(it);
    }
    require(!names.empty(), "register an ollama or openai-local profile first");
    labels = names;
}

int Registry::index(const string& name) const {
    auto it = std::find(names.begin(), names.end(), name);
    require(it != names.end(), "unknown provider; see carol ai provider list");
    return static_cast<int>(it - names.begin());
}

string Registry::encode() const {
    std::ostringstream out;
    out << "{";
    for (auto it = profiles.begin(); it != profiles.end(); ++it) {
        auto& p = it->second;
        if (it != profiles.begin()) out << ",";
        out << "\n  " << quote_json(it->first) << ": {\"driver\":" << quote_json(p.driver)
            << ",\"model\":" << quote_json(p.model) << ",\"base\":" << quote_json(p.base)
            << ",\"keyEnv\":" << quote_json(p.keyEnv) << "}";
    }
    return out.str() + "\n}\n";
}

Registry decode(const string& data) {
    require(data.size() <= maxConfig, "provider config exceeds 64 KiB");
    const auto root = json::parse(data);
    require(root.kind == json::Value::Object && root.fields.size() <= 32,
            "expected up to 32 profiles in .carol/providers.json");
    Registry result;
    for (const auto& [name, v] : root.fields) {
        checkName(name);
        require(v.fields.size() == 4, "profile expects driver, model, base, keyEnv");
        llm::Config config{v.text("driver"), v.text("model"), v.text("base"), v.text("keyEnv")};
        llm::validate(config);
        result.profiles.emplace(name, config);
        result.names.push_back(name);
        result.labels.push_back(name);
    }
    return result;
}

Registry load() {
    require(!fs::is_symlink(file.parent_path()), "unsafe .carol directory");
    if (!fs::exists(fs::symlink_status(file))) return {};
    return decode(read_file(file, maxConfig));
}

int command(const Args& a) {
    if (a.empty() || a == Args{"help"} || a == Args{"--help"}) {
        std::cout << usage;
        return 0;
    }
    auto r = load();
    if (a == Args{"list"}) {
        std::cout << "gemini\tcli\tagy or gemini\nchatgpt\tcli\tcodex\nclaude\tcli\tclaude\n";
        for (const auto& [name, p] : r.profiles)
            std::cout << name << '\t' << p.driver << '\t' << p.model << '\t'
                      << p.base << '\t' << p.keyEnv << '\n';
        return 0;
    }
    require(a.size() >= 2, usage);
    checkName(a[1]);
    if (a[0] == "test" && a.size() == 2) {
        require(r.profiles.count(a[1]), "unknown HTTP profile");
        auto reply = llm::generate(r.profiles.at(a[1]), "Reply with the single word OK.");
        std::cout << (reply.size() <= 240 ? reply : "Received a long response; check the model settings.") << '\n';
        return 0;
    }
    if (a[0] == "add" && a.size() >= 4 && a.size() <= 8 && a.size()%2 == 0) {
        require(!r.profiles.count(a[1]), "profile exists; choose another name or remove it first");
        llm::Config p{a[2], a[3], {}, {}};
        for (size_t i = 4; i < a.size(); i += 2) {
            require(!a[i+1].empty(), usage);
            if (a[i] == "--base" && p.base.empty()) p.base = a[i+1];
            else if (a[i] == "--key-env" && p.keyEnv.empty()) p.keyEnv = a[i+1];
            else throw std::runtime_error(usage);
        }
        r.profiles.emplace(a[1], p);
    } else if (a[0] == "remove" && a.size() == 2) {
        require(r.profiles.erase(a[1]), "unknown HTTP profile");
    } else throw std::runtime_error(usage);
    const auto data = r.encode();
    (void)decode(data);
    write_atomic(file, data);
    std::cout << "Updated .carol/providers.json. New names can be assigned now.\n";
    return 0;
}
} // namespace carol::providers
