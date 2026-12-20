#include "projection.hpp"
#include <algorithm>
#include <cerrno>
#include <cctype>
#include <cstdlib>
#include <set>
#include <stdexcept>
#include <sys/wait.h>
#include <unistd.h>

namespace carol::projection {
namespace {
namespace fs = std::filesystem;
using std::string;
using Files = std::set<Path>;

void require(bool ok, const string& message) {
    if (!ok) throw std::runtime_error(message);
}

// Never run Git inside a view after the agent has been given access to it.
// In particular, don't import the user's global config, templates or identity.
string git(const Path& dir, const Args& command) {
    const char* path = std::getenv("PATH");
    Args args{"env", "-i", string("PATH=") + (path ? path : "/usr/bin:/bin"),
              "GIT_CONFIG_NOSYSTEM=1", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_TERMINAL_PROMPT=0",
              "git", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false",
              "-c", "user.name=Carol", "-c", "user.email=carol@example.invalid"};
    args.insert(args.end(), command.begin(), command.end());
    std::vector<char*> argv;
    for (auto& a : args) argv.push_back(a.data());
    argv.push_back(nullptr);

    int fds[2];
    require(pipe(fds) == 0, "cannot create projection pipe");
    pid_t pid = fork();
    if (pid == 0) {
        close(fds[0]);
        if (chdir(dir.c_str()) || dup2(fds[1], STDOUT_FILENO) < 0) _exit(126);
        close(fds[1]);
        execvp(argv.front(), argv.data());
        _exit(127);
    }
    close(fds[1]);
    string out;
    char buf[4096];
    ssize_t n;
    do {
        n = read(fds[0], buf, sizeof(buf));
        if (n > 0) out.append(buf, static_cast<size_t>(n));
    } while (n > 0 || (n < 0 && errno == EINTR));
    close(fds[0]);
    require(pid > 0, "cannot start projection Git");
    int status = 0;
    pid_t result;
    do { result = waitpid(pid, &status, 0); } while (result < 0 && errno == EINTR);
    require(n == 0 && result == pid && WIFEXITED(status) && WEXITSTATUS(status) == 0,
            "projection git " + command.front() + " failed");
    return out;
}

// Check components before descending. A missing tail is fine when adding assets.
void safe_dirs(const Path& path) {
    Path dir;
    for (const auto& part : path) {
        require(part != "..", "unsafe parent path");
        dir /= part;
        auto status = fs::symlink_status(dir);
        require(!fs::exists(status) || fs::is_directory(status),
                "unsafe projection directory: " + dir.string());
    }
}

void check_roots(const Path& source, const Path& view) {
    require(!source.empty() && !view.empty(), "missing projection path");
    safe_dirs(source);
    safe_dirs(view);
    auto meta = fs::symlink_status(source / ".git");
    require(fs::is_directory(meta) || fs::is_regular_file(meta), "expected a Git worktree");
    auto a = fs::canonical(source), b = fs::weakly_canonical(fs::absolute(view));
    auto rel = b.lexically_relative(a), reverse = a.lexically_relative(b);
    require(!rel.empty() && !reverse.empty() && *rel.begin() == ".." && *reverse.begin() == "..",
            "projection and source must be separate directories");
}

void safe_name(const Path& part) {
    string name = part.string();
    for (auto& c : name) {
        auto u = static_cast<unsigned char>(c);
        require(u >= 32 && u != 127 && c != '\\' && c != ':', "unsafe projection filename");
        c = static_cast<char>(std::tolower(u));
    }
    require(!name.empty() && name.front() != '.', "hidden projection path: " + name);
    static const std::set<string> excluded = {
        "node_modules", "__pycache__", "id_rsa", "id_dsa", "id_ed25519", "id_ecdsa",
        "private", "password", "passwords", "token", "tokens", "api_key", "apikey",
        "auth", "service-account"
    };
    static const std::set<string> suffixes = {".pem", ".key", ".p12", ".pfx", ".env", ".jks"};
    require(name.find("secret") == string::npos && name.find("credential") == string::npos &&
            !excluded.count(name.substr(0, name.find('.'))) && !suffixes.count(Path(name).extension()),
            "private or generated projection path: " + name);
}

void regular(const Path& file) {
    require(fs::is_regular_file(fs::symlink_status(file)) && fs::hard_link_count(file) == 1,
            "expected a regular, unlinked file: " + file.string());
}

bool game(const Path& root) { return root == "web" || root == "extensions"; }

Files tracked(const Path& source) {
    string records = git(source, {"ls-files", "--stage", "-z", "--", "web", "extensions"});
    Files files;
    for (size_t start = 0; start < records.size();) {
        size_t end = records.find('\0', start), tab = records.find('\t', start);
        require(end != string::npos && tab < end && tab >= start + 9 &&
                (records.compare(start, 7, "100644 ") == 0 || records.compare(start, 7, "100755 ") == 0)
                && records.compare(tab - 2, 2, " 0") == 0, "unsafe or unmerged game file");
        Path file(records.substr(tab + 1, end - tab - 1));
        require(file.has_parent_path() && game(*file.begin()), "invalid game path");
        for (const auto& part : file) safe_name(part);
        safe_dirs(source / file.parent_path());
        regular(source / file);
        files.insert(file);
        start = end + 1;
    }
    require(!files.empty(), "no tracked game files to project");
    return files;
}

Files scan(const Path& view, const Args* extras, bool read_only) {
    require(fs::is_directory(fs::symlink_status(view / ".git")), "missing projection repository");
    Files files;
    for (const auto& entry : fs::recursive_directory_iterator(view)) {
        auto file = entry.path().lexically_relative(view);
        auto root = *file.begin();
        bool directory = fs::is_directory(entry.symlink_status());
        if (!directory) regular(entry.path());
        if (root == ".git") continue; // Local metadata is never copied back.
        safe_name(file.filename());
        if (game(root)) {
            require(directory || file != root, "game root must be a directory");
            // Git cannot supply empty directories to the initial snapshot.
            require(!read_only || !directory || !fs::is_empty(entry.path()),
                    "read-only stage added an empty directory: " + file.string());
            if (!directory) files.insert(file);
        } else {
            require(!directory && file == root &&
                    (!extras || std::find(extras->begin(), extras->end(), file.string()) != extras->end()),
                    "unexpected projection output: " + file.string());
        }
    }
    return files;
}

auto mode(const Path& file) { return fs::status(file).permissions() & fs::perms::all; }

void transfer(const Path& from, const Path& to) {
    auto bytes = read_file(from);
    fs::create_directories(to.parent_path());
    if (!fs::exists(to) || bytes != read_file(to)) write_atomic(to, bytes);
    if (mode(to) != mode(from)) fs::permissions(to, mode(from));
}

bool in_scope(const Path& file, const Args& scope) {
    const string name = file.generic_string();
    return scope.empty() || std::any_of(scope.begin(), scope.end(), [&](const string& entry) {
        return entry.back() == '/' ? name.rfind(entry, 0) == 0 : name == entry;
    });
}

// Preflight additions as well as edits. An untracked source file, even an
// ignored one, must never be replaced with a model's output.
void validate(const Path& source, const Path& view, const Files& before, const Files& after,
              bool read_only, const Args& scope) {
    const string error = read_only ? "read-only stage edited " : "outside the AI edit scope: ";
    for (const auto& file : before)
        if (!after.count(file)) require(!read_only && in_scope(file, scope), error + file.string());
    for (const auto& file : after) {
        safe_dirs(source / file.parent_path());
        require(before.count(file) || !fs::exists(fs::symlink_status(source / file)),
                "untracked destination already exists: " + file.string());
        require(fs::file_size(view / file) <= 64 * 1024 * 1024, "projection file too large");
        if (read_only || !in_scope(file, scope))
            require(before.count(file) && mode(source / file) == mode(view / file) &&
                    read_file(source / file) == read_file(view / file), error + file.string());
    }
}
} // namespace

void prepare(const Path& source, const Path& view) {
    check_roots(source, view);
    require(!fs::exists(view), "projection already exists");
    auto files = tracked(source);
    if (view.has_parent_path()) fs::create_directories(view.parent_path());
    auto pattern = (view.parent_path() / ".view-XXXXXX").string();
    require(mkdtemp(pattern.data()), "cannot create projection");
    Path temp(pattern);
    try {
        for (const auto& file : files) transfer(source / file, temp / file);
        git(temp, {"init", "-q", "--template=", "--initial-branch=snapshot"});
        git(temp, {"add", "-f", "--", "."});
        git(temp, {"commit", "-qm", "Game snapshot"});
        fs::rename(temp, view);
    } catch (...) {
        std::error_code ignored;
        fs::remove_all(temp, ignored);
        throw;
    }
}

void validate_scope(const Args& scope) {
    require(scope.size() <= 64, "at most 64 edit paths per scope");
    size_t bytes = 0;
    for (const auto& entry : scope) {
        require(entry.size() <= 512 && (entry.rfind("web/", 0) == 0 || entry.rfind("extensions/", 0) == 0)
                && entry.find("//") == string::npos, "expected a relative path under web/ or extensions/");
        bytes += entry.size();
        require(bytes <= 8192, "edit scope exceeds 8192 bytes");
        // Only the final separator has special meaning. No globbing or normalization.
        auto path = entry.back() == '/' ? entry.substr(0, entry.size() - 1) : entry;
        for (const auto& part : Path(path)) {
            safe_name(part);
            const auto name = part.string();
            require(name.size() <= 255 && name.front() != ' ' && name.back() != ' ' && name.back() != '.',
                    "invalid edit scope component");
            for (char32_t c : part.u32string()) {
                const bool ascii = c < 128 && (std::isalnum(static_cast<unsigned char>(c)) ||
                                               c == '.' || c == '_' || c == ' ' || c == '-');
                const bool unicode = c >= 0xa0 && !(0xd800 <= c && c <= 0xdfff) &&
                                     !(0x2028 <= c && c <= 0x202e) && !(0x2066 <= c && c <= 0x2069);
                require(ascii || unicode, "invalid character in edit scope");
            }
        }
    }
}

void inspect(const Path& source, const Path& view, const Args& allowed_extra, bool read_only,
             const Args& scope) {
    validate_scope(scope);
    check_roots(source, view);
    validate(source, view, tracked(source), scan(view, &allowed_extra, read_only), read_only, scope);
}

void apply(const Path& source, const Path& view, const Args& scope) {
    validate_scope(scope);
    check_roots(source, view);
    auto before = tracked(source), after = scan(view, nullptr, false);
    validate(source, view, before, after, false, scope);
    for (const auto& file : after)
        if (in_scope(file, scope)) transfer(view / file, source / file);
    for (const auto& file : before)
        if (in_scope(file, scope) && !after.count(file)) fs::remove(source / file);
}
} // namespace carol::projection
