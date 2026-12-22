#include "generator.hpp"
#include "model.hpp"
#include <cerrno>
#include <cstdlib>
#include <iostream>
#include <set>
#include <stdexcept>
#include <sys/wait.h>
#include <unistd.h>

namespace carol {
namespace {
namespace fs = std::filesystem;
using std::string;
const Path scripts = "generators";

void require(bool ok, const string& reason) {
    if (!ok) throw std::runtime_error(reason);
}
bool valid(const string& id) {
    const string chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    return id.size() <= 64 && id.find_first_of(chars) == 0 &&
           id.find_first_not_of(chars + "_-") == string::npos;
}
void directory(const Path& dir) {
    require(!fs::is_symlink(dir), "unsafe directory: " + dir.string());
    fs::create_directory(dir);
}
struct Stage {
    Path root;
    Stage() {
        directory(".carol");
        string tmp = ".carol/stage-XXXXXX";
        require(mkdtemp(tmp.data()), "cannot create a private staging directory");
        root = fs::absolute(tmp);
    }
    ~Stage() { std::error_code ec; fs::remove_all(root,ec); }
};

void list() {
    std::set<string> names;
    for (auto& item : fs::directory_iterator(scripts)) {
        if (!fs::is_regular_file(item.symlink_status()) || item.path().extension()!=".py") continue;
        const auto name = item.path().stem().string();
        if (valid(name)) names.insert(name);
    }
    std::cout<<"[";
    for (auto it=names.begin(); it!=names.end(); ++it)
        std::cout<<(it==names.begin()?"":",")<<quote_json(*it);
    std::cout<<"]\n";
}

void generate(const string& id,const Path& script,bool replace) {
    require(fs::is_regular_file(fs::symlink_status(script)) && fs::hard_link_count(script)==1,
            "expected a regular Blender script in generators/");
    auto dest=Path("web/assets/models")/(id+".glb");
    require(fs::is_directory(fs::symlink_status("web")) && !fs::is_symlink("web/assets") &&
            !fs::is_symlink("web/assets/models") && !fs::is_symlink(dest) &&
            (!fs::exists(dest) || (replace && fs::is_regular_file(dest))),
            "unsafe output or model already exists; use --replace for regular files");
    Stage stage;
    const Path out=stage.root/(id+".glb");
    const auto source=fs::absolute(script);
    const char* export_scene=R"PY(
import bpy, sys
result=bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format='GLB',use_visible=True,check_existing=False)
if 'FINISHED' not in result:
    raise RuntimeError('Cancelled GLB export')
)PY";
    const auto child=fork();
    require(child>=0,"cannot start Blender");
    if (!child) {
        dup2(STDERR_FILENO,STDOUT_FILENO);
        execlp("blender","blender","-b","--factory-startup","--disable-autoexec",
               "--python-exit-code","1","--python-expr","import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)",
               "--python",source.c_str(),"--python-expr",export_scene,"--",out.c_str(),static_cast<char*>(nullptr));
        perror("cannot execute blender");
        _exit(127);
    }
    int status;
    pid_t done;
    do { done=waitpid(child,&status,0); } while (done<0 && errno==EINTR);
    require(done==child && WIFEXITED(status) && WEXITSTATUS(status)==0,"Blender generator failed");
    Args args{out.string()};
    if (replace) args.push_back("--replace");
    import_model(args);
}
}

int generator(const Args& args) {
    const string usage="carol generator add NAME FILE.py | list | run NAME [--replace]";
    if (args.empty() || args==Args{"--help"}) { std::cout<<usage<<"\n"; return 0; }
    directory(scripts);
    if (args==Args{"list"}) { list(); return 0; }
    require(args.size()>=2 && valid(args[1]),usage);
    const auto script=scripts/(args[1]+".py");
    if (args[0]=="add" && args.size()==3 && Path(args[2]).extension()==".py") {
        const auto data=read_file(args[2],max_scene_bytes);
        require(!data.empty() && !fs::exists(fs::symlink_status(script)),"empty source or generator already exists");
        write_atomic(script,data);
        std::cout<<script.string()<<'\n';
    } else if (args[0]=="run" && (args.size()==2 || (args.size()==3 && args[2]=="--replace")))
        generate(args[1],script,args.size()==3);
    else throw std::runtime_error(usage);
    return 0;
}
} // namespace carol
