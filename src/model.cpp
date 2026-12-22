#include "model.hpp"
#include "json.hpp"
#include <cerrno>
#include <cstdint>
#include <iostream>
#include <sys/wait.h>
#include <unistd.h>

namespace carol {
namespace {
namespace fs = std::filesystem;
void require(bool ok, const std::string& msg) {
    if (!ok) throw std::runtime_error(msg);
}

// The adapter writes into a private staging directory. Never export into web/.
std::string blender(const Path& source) {
    std::string temp = ".carol-blender-XXXXXX";
    require(mkdtemp(temp.data()), "cannot stage Blender export");
    struct Cleanup {
        Path dir;
        ~Cleanup() { std::error_code ec; fs::remove_all(dir, ec); }
    } cleanup{temp};
    const auto out = fs::absolute(Path(temp)/"model.glb");
    const char* script = R"PY(
import bpy, sys
result = bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB',
                                   use_visible=True, check_existing=False)
if 'FINISHED' not in result:
    raise RuntimeError('GLB export cancelled')
)PY";
    pid_t child = fork();
    require(child >= 0, "cannot start Blender");
    if (!child) {
        dup2(STDERR_FILENO, STDOUT_FILENO);
        execlp("blender", "blender", "-b", "--factory-startup", "--disable-autoexec",
               source.c_str(), "--python-exit-code", "1", "--python-expr", script,
               "--", out.c_str(), static_cast<char*>(nullptr));
        perror("cannot execute blender");
        _exit(127);
    }
    int status;
    pid_t done;
    do { done = waitpid(child, &status, 0); } while (done < 0 && errno == EINTR);
    require(done == child && WIFEXITED(status) && WEXITSTATUS(status) == 0,
            "Blender export failed. Check blender on PATH and the glTF exporter.");
    return read_file(out);
}

// Shared envelope checks for all sources. No geometry decoding here.
void check_glb(const std::string& data) {
    auto word = [&](size_t i) {
        uint32_t v = 0;
        for (int k=0; k<4; ++k)
            v |= uint32_t(static_cast<unsigned char>(data[i+k])) << (8*k);
        return v;
    };
    require(data.size() >= 20 && data.compare(0,4,"glTF")==0 &&
            word(4)==2 && word(8)==data.size(), "expected a GLB 2.0 file");
    const size_t n = word(12);
    require(n%4==0 && n<=data.size()-20 && data.compare(16,4,"JSON")==0, "invalid GLB JSON chunk");
    using json::Value;
    auto doc = json::parse(data.substr(20,n));
    require(doc.at("asset",Value::Object).at("version",Value::Text).raw=="2.0" &&
            !doc.at("meshes",Value::Array).items.empty(), "expected a glTF 2.0 mesh");
    for (auto key : {"buffers","images"}) {
        if (!doc.fields.count(key)) continue;
        for (auto& entry : doc.at(key,Value::Array).items)
            if (entry.fields.count("uri"))
                require(entry.at("uri",Value::Text).raw.rfind("data:",0)==0,
                        "external resource detected. Embed textures and buffers first.");
    }
    const auto pos = 20+n;
    require(data.size()-pos>=8 && data.compare(pos+4,4,"BIN\0",4)==0 &&
            word(pos)%4==0 && word(pos)==data.size()-pos-8 && word(pos)>0,
            "expected embedded GLB binary data");
}

void directory(const Path& p) {
    require(!fs::is_symlink(p), "unsafe directory: "+p.string());
    fs::create_directory(p);
}
}

void import_model(const Args& args) {
    const char* usage = "usage: carol import FILE.blend|FILE.glb [--name ID] [--replace]";
    require(!args.empty(), usage);
    Path input = fs::absolute(args.front());
    auto id = input.stem().string();
    bool replace = false;
    for (size_t i=1; i<args.size(); ++i) {
        if (args[i]=="--replace") replace=true;
        else if (args[i]=="--name" && i+1<args.size()) id=args[++i];
        else throw std::runtime_error(usage);
    }
    require(!id.empty() && id.size()<=128 &&
            id.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")==std::string::npos,
            "use --name ID with letters A-Z, a-z, digits, underscore or hyphen");
    require(fs::is_regular_file(input) && !fs::is_symlink(input), "missing or unsafe source");
    auto ext = input.extension();
    require(ext==".glb" || ext==".blend", usage);
    require(fs::is_directory("web") && !fs::is_symlink("web"), "run from the project root");
    directory("web/assets");
    directory("web/assets/models");
    Path dest = Path("web/assets/models")/(id+".glb");
    require(!fs::is_symlink(dest) && (replace || !fs::exists(dest)), "target exists. Use --replace for regular files.");
    auto bytes = ext==".blend" ? blender(input) : read_file(input);
    check_glb(bytes);
    write_atomic(dest, bytes);
    std::cout << dest.string() << '\n';
}
}
