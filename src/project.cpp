#include "world.hpp"
#include "carol.hpp"
#include <cerrno>
#include <cstring>
#include <fstream>
#include <iostream>
#include <set>
#include <stdexcept>
#include <sys/stat.h>
#include <unistd.h>

namespace carol {
namespace fs = std::filesystem;
namespace {
const Args gameFiles = {"scene.json", "engine.js", "game.js", "extensions.js", "play.html"};
void ensure(bool ok, const std::string& reason) {
    if (!ok) throw std::runtime_error(reason);
}

void copyTree(const Path& src, const Path& dst) {
    ensure(!fs::is_symlink(src), "symlink not allowed: " + src.string());
    if (fs::is_directory(src)) {
        fs::create_directories(dst);
        for (auto& child : fs::directory_iterator(src)) {
            auto name = child.path().filename();
            if (name.string().front() != '.' && name != "__pycache__" && name != "node_modules")
                copyTree(child.path(), dst/name);
        }
    } else {
        ensure(fs::is_regular_file(src), "not a regular file: " + src.string());
        fs::copy_file(src, dst);
    }
}
}

std::string read_file(const Path& path, std::size_t max_size) {
    ensure(!fs::is_symlink(path) && fs::is_regular_file(path), "missing or unsafe file: " + path.string());
    auto length = fs::file_size(path);
    ensure(length <= max_size, "file too large: " + path.string());
    std::ifstream in(path, std::ios::binary);
    std::string data(length, '\0');
    ensure(bool(in.read(data.data(), length)), "read failed: " + path.string());
    return data;
}

void write_atomic(const Path& path, const std::string& bytes) {
    auto tmp = (path.parent_path()/".carol-write-XXXXXX").string();
    int fd = mkstemp(tmp.data());
    ensure(fd >= 0, "cannot create temporary file for " + path.string());
    try {
        std::size_t offset = 0;
        while (offset < bytes.size()) {
            auto n = write(fd, bytes.data() + offset, bytes.size() - offset);
            if (n < 0 && errno == EINTR) continue;
            ensure(n > 0, "write failed: " + path.string());
            offset += static_cast<std::size_t>(n);
        }
        struct stat previous{};
        if (lstat(path.c_str(), &previous) == 0) {
            ensure(S_ISREG(previous.st_mode), "refusing to overwrite a non-regular file");
            ensure(fchmod(fd, previous.st_mode & 0777) == 0, "cannot preserve file permissions");
        }
        ensure(fsync(fd) == 0, "cannot sync " + path.string());
        const int closed = close(fd); fd = -1;
        ensure(closed == 0, "cannot close " + path.string());
        fs::rename(tmp, path);
    } catch (...) {
        if (fd != -1) close(fd);
        unlink(tmp.c_str());
        throw;
    }
}

void check_project() {
    ensure(!fs::is_symlink("web") && !fs::is_symlink("web/plugins"), "symlink in project");
    check_world(".");
    validate_scene(read_file("web/scene.json", max_scene_bytes));
    check_extensions();
    for (auto& name : gameFiles)
        ensure(!read_file(Path("web") / name).empty(), "empty game file: " + name);
    for (auto name : {"index.html", "editor.css", "editor.js", "plugins/manifest.json"})
        ensure(!read_file(Path("web") / name).empty(), std::string("empty file: ") + name);
}

void build_game() {
    check_project();
    // Keep a record outside the public bundle. Never recursively remove an arbitrary dist/.
    const Path out("dist"), meta(".carol");
    ensure(!fs::is_symlink(meta) && !fs::is_symlink(out), "unsafe build path");
    fs::create_directories(meta);
    const Path mark = meta/"managed-dist";
    if (fs::exists(out)) {
        ensure(fs::is_directory(out) && (fs::is_empty(out) ||
               (fs::is_regular_file(mark) && fs::is_regular_file(out/".nojekyll") &&
                read_file(mark) == fs::canonical(out).string())),
               "unmanaged dist/ exists; move it before building");
    }
    auto tempPath = (meta / "build-XXXXXX").string();
    ensure(mkdtemp(tempPath.data()), "cannot create build directory");
    const Path temp(tempPath), stage = temp/"game", backup = temp/"previous";
    try {
        fs::create_directory(stage);
        if (fs::exists("web/world.json")) {
            copyTree("web/world.html", stage/"index.html");
            for (auto n : {"world.json","world.js","world"}) copyTree(Path("web")/n,stage/n);
        } else {
            for (auto& name : gameFiles)
                copyTree(Path("web") / name, stage / (name == "play.html" ? "index.html" : name));
        }
        for (auto name : {"plugins", "assets", "modules"}) {
            auto path = Path("web")/name;
            if (fs::exists(path)) copyTree(path, stage/name);
        }
        write_atomic(stage/".nojekyll", "");
        write_atomic(mark, (fs::canonical(".")/out).string());
        if (fs::exists(out)) fs::rename(out, backup);
        try { fs::rename(stage, out); }
        catch (...) {
            if (fs::exists(backup)) fs::rename(backup, out);
            throw;
        }
    } catch (...) {
        std::error_code ignored;
        if (!fs::exists(backup)) fs::remove_all(temp, ignored);
        throw;
    }
    fs::remove_all(temp);
    std::cout << "Built dist/index.html · game only\n";
}

void new_project(const Path& dest) {
    check_project();
    ensure(!dest.empty() && !fs::exists(dest) && !fs::is_symlink(dest), "choose a new project directory");
    auto relative = fs::weakly_canonical(fs::absolute(dest)).lexically_relative(fs::canonical("."));
    auto first = relative.begin();
    const Args dirs = {"src", "docs", "examples", "web", "tests", "tools"};
    for (auto& folder : dirs)
        ensure(first == relative.end() || *first != folder, "cannot create a project inside " + folder);
    fs::create_directories(dest);
    for (auto& folder : dirs) copyTree(folder, dest / folder);
    for (auto name : {"Makefile", "README.md", ".gitignore"}) copyTree(name, dest/name);
    if (fs::exists("AGENTS.md")) copyTree("AGENTS.md", dest/"AGENTS.md");
    if (fs::exists("LICENSE")) copyTree("LICENSE", dest/"LICENSE");
    std::cout << "Created " << dest << ". Enter that directory and run make serve.\n";
}
} // namespace carol
