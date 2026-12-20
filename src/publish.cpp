#include "carol.hpp"

#include <algorithm>
#include <cerrno>
#include <cctype>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <sys/wait.h>
#include <unistd.h>

namespace carol {
namespace {
namespace fs = std::filesystem;
using std::string;

void require(bool ok, const string& reason) {
    if (!ok) throw std::runtime_error(reason);
}

string lower(string s) {
    for (char& c : s) c = char(std::tolower(static_cast<unsigned char>(c)));
    return s;
}

bool valid_target(const string& target) {
    const auto slash = target.find('/');
    if (slash == string::npos || slash < 1 || slash > 39) return false;
    auto owner = target.substr(0, slash), name = target.substr(slash + 1);
    auto legal = [](unsigned char c) { return c < 128 && (std::isalnum(c) || c == '-'); };
    return std::all_of(owner.begin(), owner.end(), legal)
        && owner.front() != '-' && owner.back() != '-'
        && !name.empty() && name.size() <= 100 && name.front() != '.' && name.front() != '-'
        && std::all_of(name.begin(), name.end(), [&](char c) { return legal(c) || c == '_' || c == '.'; })
        && !(name.size() >= 4 && name.substr(name.size()-4) == ".git")
        && name != owner + ".github.io";
}

// No source checkout, hooks, credentials or project history in the deployment.
struct Stage {
    Path dir;
    Stage() {
        auto path = fs::absolute(".carol-publish-XXXXXX").string();
        require(mkdtemp(path.data()), "cannot create deployment directory");
        dir = path;
    }
    ~Stage() {
        std::error_code ec;
        fs::remove_all(dir, ec);
    }

    string run(const Args& args) const {
        std::vector<char*> command;
        for (auto& arg : args) command.push_back(const_cast<char*>(arg.c_str()));
        command.push_back(nullptr);
        int fd[2];
        require(pipe(fd) == 0, "pipe failed");
        pid_t pid = fork();
        if (!pid) {
            close(fd[0]);
            if (chdir(dir.c_str()) || dup2(fd[1], STDOUT_FILENO) < 0) _exit(126);
            close(fd[1]);
            for (const auto* key : {"GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE",
                                    "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES",
                                    "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS", "GH_REPO",
                                    "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME",
                                    "GIT_COMMITTER_EMAIL", "GIT_AUTHOR_DATE", "GIT_COMMITTER_DATE"})
                unsetenv(key);
            setenv("GIT_CONFIG_GLOBAL", "/dev/null", 1);
            setenv("GIT_CONFIG_NOSYSTEM", "1", 1);
            setenv("GIT_TERMINAL_PROMPT", "0", 1);
            setenv("GH_HOST", "github.com", 1);
            setenv("GH_PROMPT_DISABLED", "1", 1);
            execvp(command[0], command.data());
            perror(command[0]);
            _exit(127);
        }
        close(fd[1]);
        if (pid < 0) {
            close(fd[0]);
            throw std::runtime_error("fork failed");
        }
        string result;
        char buf[8192];
        ssize_t n;
        for (;;) {
            n = read(fd[0], buf, sizeof buf);
            if (n < 0 && errno == EINTR) continue;
            if (n <= 0) break;
            result.append(buf, size_t(n));
        }
        close(fd[0]);
        int status = 0;
        while (waitpid(pid, &status, 0) < 0)
            require(errno == EINTR, "waitpid failed");
        require(n == 0 && WIFEXITED(status) && WEXITSTATUS(status) == 0,
                args[0] + " failed during publication (check gh auth status, permissions and the target)");
        return result;
    }

    string git(const Args& args) const {
        Args cmd = {"git", "-c", "core.hooksPath=/dev/null", "-c", "credential.helper=!gh auth git-credential",
                    "-c", "user.name=Carol Pages", "-c", "user.email=carol@localhost.invalid"};
        cmd.insert(cmd.end(), args.begin(), args.end());
        return run(cmd);
    }
};

string trim(string s) {
    while (!s.empty() && (s.back() == '\n' || s.back() == '\r')) s.pop_back();
    return s;
}

std::vector<Path> inventory() {
    require(!fs::is_symlink("dist") && fs::is_directory("dist") && fs::is_regular_file("dist/index.html")
            && fs::is_regular_file("dist/.nojekyll"), "missing game export");
    std::vector<Path> result;
    for (auto& entry : fs::recursive_directory_iterator("dist")) {
        auto rel = entry.path().lexically_relative("dist");
        string name = lower(rel.filename().string()), ext = lower(rel.extension().string());
        require(!entry.is_symlink() && (entry.is_regular_file() || entry.is_directory())
                && (name.front() != '.' || rel == ".nojekyll")
                && name != "cname" && name != "credentials.json" && name != "id_rsa" && name != "id_ed25519"
                && ext != ".pem" && ext != ".key" && ext != ".p12" && ext != ".pfx" && ext != ".env"
                && std::none_of(name.begin(), name.end(), [](unsigned char c) { return c < 32 || c == 127; }),
                "unexpected or sensitive file in dist; review the build before publishing");
        if (entry.is_regular_file()) result.push_back(rel);
    }
    std::sort(result.begin(), result.end());
    return result;
}

} // namespace

int publish(const Args& args) {
    constexpr auto usage = "usage: carol publish OWNER/NAME [--public [--update]]";
    require(!args.empty() && valid_target(lower(args.front())), usage);
    bool live = false, update = false;
    for (size_t i = 1; i < args.size(); ++i) {
        if (args[i] == "--public" && !live) live = true;
        else if (args[i] == "--update" && !update) update = true;
        else throw std::runtime_error(usage);
    }
    require(live || !update, usage);
    const auto repo = lower(args.front());
    const auto files = inventory();
    const string url = "https://github.com/" + args.front();
    std::cout << (live ? "PUBLIC" : "DRY RUN") << "  " << url << "  (main /)\n";
    for (auto& f : files) std::cout << "  " << f.generic_string() << '\n';
    std::cout << "  .carol-pages (managed file list)\n" << std::flush;
    if (!live) {
        std::cout << "No network access. Use --public to create a public game repository.\n";
        return 0;
    }

    Stage stage;
    const auto remote = url + ".git";
    const string endpoint = "repos/" + args.front(), pages = endpoint + "/pages";
    const string header = "Carol Pages v1\n" + repo + "\n";
    const string marker = ".carol-pages";
    string site;
    stage.git({"init", "--quiet", "--initial-branch=main", "--template="});

    if (update) {
        auto metadata = lower(trim(stage.run({"gh", "api", endpoint, "--jq",
             "[.full_name,.visibility,.has_pages] | @tsv"})));
        const string prefix = repo + "\tpublic\t";
        require(metadata == prefix + "true" || metadata == prefix + "false",
                "expected an existing public repository with the exact requested name");
        if (metadata == prefix + "true") {
            site = trim(stage.run({"gh", "api", pages, "--jq",
                "select(.source.branch == \"main\" and .source.path == \"/\" and (.build_type // \"legacy\") == \"legacy\") | .html_url"}));
            require(site.rfind("https://", 0) == 0 || site.rfind("http://", 0) == 0,
                    "Pages configuration differs; refusing to change it");
        }
        // Read the existing index without checking out any of the remote's content.
        stage.git({"fetch", "--no-tags", remote, "refs/heads/main"});
        stage.git({"reset", "--quiet", "--mixed", "FETCH_HEAD"});
        auto last = stage.git({"show", "HEAD:" + marker});
        auto tracked = stage.git({"ls-files", "--stage", "--", ".", ":(exclude)" + marker});
        require(last == header + tracked, "not a Carol deployment or contents edited outside Carol; stopped");
    }

    for (const auto& rel : files) {
        fs::create_directories((stage.dir / rel).parent_path());
        fs::copy_file(Path("dist") / rel, stage.dir / rel);
    }
    stage.git({"add", "-f", "-A", "--", "."});
    const auto manifest = header + stage.git({"ls-files", "--stage"});
    std::ofstream out;
    out.exceptions(std::ios::failbit | std::ios::badbit);
    out.open(stage.dir / marker, std::ios::binary);
    out << manifest;
    out.close();
    stage.git({"add", "-f", "--", marker});
    if (!update || !stage.git({"diff", "--cached", "--name-only"}).empty()) {
        stage.git({"commit", "--quiet", "-m", "Publish Carol game"});
        if (!update)
            stage.run({"gh", "repo", "create", args.front(), "--public"});
        stage.git({"push", remote, "HEAD:refs/heads/main"});
    }
    if (site.empty()) {
        std::cout << "Public files are on GitHub. If Pages setup fails, retry with --public --update.\n" << std::flush;
        site = trim(stage.run({"gh", "api", pages, "-X", "POST", "-f", "source[branch]=main",
                               "-f", "source[path]=/", "--jq", ".html_url"}));
        require(site.rfind("https://", 0) == 0 || site.rfind("http://", 0) == 0,
                "no Pages URL returned; check Settings > Pages");
    }
    std::cout << "GitHub Pages configured (deployment may still be running): " << site << '\n';
    return 0;
}
} // namespace carol
