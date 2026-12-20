#include "carol.hpp"
#include <algorithm>
#include <cerrno>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <sys/wait.h>
#include <unistd.h>
#include <vector>

// CLI-only. No compiler or script interpreter is ever started by the web server.
namespace carol {
namespace {
namespace fs = std::filesystem;
const fs::path plugins = "web/plugins";
const fs::path manifest = plugins / "manifest.json";

void check(bool ok, const std::string& message) {
    if (!ok) throw std::runtime_error(message);
}

bool valid(const std::string& file) {
    auto dot = file.find('.');
    if (dot == std::string::npos || dot < 1 || dot > 64) return false;
    auto ext = file.substr(dot);
    const char* letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    return (ext == ".lua" || ext == ".wasm") && file.find_first_of(letters) == 0 &&
           file.find_first_not_of(std::string(letters) + "-_") == dot;
}

// Restrict this JSON file to a flat list of portable, unescaped filenames.
Args readList() {
    check(fs::is_directory("web") && !fs::is_symlink("web") && !fs::is_symlink(plugins)
          && fs::is_regular_file(manifest) && !fs::is_symlink(manifest),
          "run in a Carol project with web/plugins/manifest.json");
    std::ifstream stream(manifest);
    const std::string error = "expected an array of unique .lua/.wasm names in " + manifest.string();
    char c;
    check((stream >> c) && c == '[', error);
    Args names;
    while ((stream >> c) && c != ']') {
        if (!names.empty()) check(c == ',' && (stream >> c), error);
        std::string name;
        check(c == '"' && std::getline(stream, name, '"') && valid(name)
              && std::find(names.begin(), names.end(), name) == names.end(), error);
        names.push_back(name);
    }
    check(c == ']' && (stream >> std::ws).eof(), error);
    return names;
}

class Staging {
public:
    fs::path dir;
    Staging() {
        auto tmp = (plugins / ".carol-XXXXXX").string();
        check(mkdtemp(tmp.data()) != nullptr, "cannot create staging directory");
        dir = tmp;
    }
    ~Staging() {
        std::error_code ec;
        fs::remove_all(dir, ec);
    }
    void save(const Args& names) const {
        auto tmp = dir / "manifest.json";
        std::ofstream out;
        out.exceptions(std::ofstream::failbit | std::ofstream::badbit);
        out.open(tmp);
        out << '[';
        for (size_t i = 0; i < names.size(); ++i)
            out << (i ? ", " : "") << '"' << names[i] << '"';
        out << "]\n";
        out.close();
        fs::rename(tmp, manifest);
    }
};

int execute(const Args& args) {
    std::vector<char*> argv;
    for (auto& arg : args) argv.push_back(const_cast<char*>(arg.c_str()));
    argv.push_back(nullptr);
    auto pid = fork();
    check(pid >= 0, "fork failed");
    if (!pid) {
        execvp(argv[0], argv.data());
        perror(argv[0]);
        _exit(127);
    }
    int status;
    while (waitpid(pid, &status, 0) == -1)
        check(errno == EINTR, "waitpid failed");
    return WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
}

fs::path sourceFile(const fs::path& path, const std::string& suffix) {
    check(path.extension() == suffix && fs::is_regular_file(path) && !fs::is_symlink(path),
          "expected a regular " + suffix + " file: " + path.string());
    return fs::absolute(path);
}

void checkWasm(const fs::path& path) {
    char magic[8]{};
    std::ifstream wasm(path, std::ios::binary);
    check(wasm.read(magic, 8) && std::string(magic, 8) == std::string("\0asm\1\0\0\0", 8),
          "invalid WebAssembly header in " + path.string());
}

int build(const Args& args) {
    const auto& lang = args[1];
    check(lang == "lua" || args.size() == 3, "only Lua accepts a runtime path");
    check(lang == "cpp" || lang == "rust" || lang == "lua" || lang == "wasm", "unknown game language");
    auto src = sourceFile(args[2], lang == "rust" ? ".rs" : "." + lang);
    const auto name = src.stem().string() + (lang == "lua" ? ".lua" : ".wasm");
    check(valid(name), "source basename must be 1–64 ASCII letters/digits, '-' or '_' and start with a letter or digit");
    auto names = readList();
    const auto dst = plugins / name;
    check(!fs::is_symlink(dst) && (!fs::exists(dst) || !fs::equivalent(src, dst)),
          "keep source files outside web/plugins");
    Staging stage;
    const auto out = stage.dir / name;
    if (lang == "lua") {
        check(fs::file_size(src) > 0, "empty Lua script");
        auto runtime = plugins / "fengari-web.js";
        check(!fs::is_symlink(runtime), "unexpected runtime symlink");
        if (args.size() == 4 || !fs::exists(runtime)) {
            auto js = sourceFile(args.size() == 4 ? args[3] : "node_modules/fengari-web/dist/fengari-web.js", ".js");
            check(fs::file_size(js) > 0, "empty Lua runtime");
            fs::copy_file(js, stage.dir / runtime.filename());
            fs::rename(stage.dir / runtime.filename(), runtime);
        } else {
            check(fs::is_regular_file(runtime) && fs::file_size(runtime) > 0, "invalid Lua runtime");
        }
        fs::copy_file(src, out);
    } else {
        int result = 0;
        if (lang == "cpp") {
            result = execute({"clang++", "--target=wasm32", "-std=c++17", "-O2", "-nostdlib",
                "-fno-exceptions", "-fno-rtti", "-Wl,--no-entry", "-Wl,--export=carol_tick",
                "-Wl,--allow-undefined", src.string(), "-o", out.string()});
        } else if (lang == "rust") {
            result = execute({"rustc", "--edition=2021", "--target=wasm32-unknown-unknown",
                "--crate-type=cdylib", "--crate-name=carol_game", "-C", "panic=abort", "-O",
                src.string(), "-o", out.string()});
        } else {
            fs::copy_file(src, out);
        }
        if (result) return result;
        checkWasm(out);
    }
    fs::rename(out, dst);
    if (std::find(names.begin(), names.end(), name) == names.end()) names.push_back(name);
    stage.save(names);
    std::cout << "Enabled " << name << " (reload the game)\n";
    return 0;
}
} // anonymous namespace

void check_extensions() {
    for (const auto& name : readList()) {
        const auto plugin = plugins / name;
        sourceFile(plugin, plugin.extension().string());
        if (plugin.extension() == ".wasm") {
            checkWasm(plugin);
        } else {
            const auto runtime = sourceFile(plugins / "fengari-web.js", ".js");
            check(fs::file_size(runtime) > 0 && fs::file_size(plugin) > 0,
                  "empty Lua script or runtime for " + name);
        }
    }
}

int extensions(const std::vector<std::string>& args) {
    try {
        if (args.size() >= 3 && args[0] == "run") {
            check(args[1] == "python" || args[1] == "go", "choose python or go");
            const bool py = args[1] == "python";
            auto src = sourceFile(args[2], py ? ".py" : ".go");
            Args cmd = py ? Args{"python3", src.string()} : Args{"go", "run", src.string()};
            cmd.insert(cmd.end(), args.begin() + 3, args.end());
            return execute(cmd);
        }
        if ((args.size() == 3 || args.size() == 4) && args[0] == "build")
            return build(args);
        if (args == Args{"list"}) {
            for (auto& entry : readList()) std::cout << entry << '\n';
            return 0;
        }
        if (args == Args{"check"}) {
            check_extensions();
            return 0;
        }
        if (args.size() == 2 && args[0] == "remove") {
            auto names = readList();
            auto it = std::find(names.begin(), names.end(), args[1]);
            check(it != names.end(), "specify an enabled filename from 'carol ext list'");
            names.erase(it);
            Staging().save(names);
            const auto path = plugins / args[1];
            if (fs::is_regular_file(path) && !fs::is_symlink(path)) fs::remove(path);
            return 0;
        }
        std::cout << "carol ext build cpp|rust|wasm SOURCE\n"
                     "carol ext build lua SOURCE [fengari-web.js]\n"
                     "carol ext run python|go SCRIPT [ARG ...]\n"
                     "carol ext list | check | remove FILE.wasm|FILE.lua\n";
        return args.empty() || args == Args{"--help"} ? 0 : 2;
    } catch (const std::exception& e) {
        std::cerr << "carol ext: " << e.what() << '\n';
        return 1;
    }
}
} // namespace carol
