#include "generator.hpp"
#include "world.hpp"
#include "carol.hpp"
#include "model.hpp"
#include "local_model.hpp"
#include <cerrno>
#include <cstring>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <unistd.h>

namespace {
const char* help = R"(Carol Engine 0.4.0  ·  Canvas 2D + WebGL 3D + a serial AI workbench
Run from a project root.

  carol serve [port]                         open the local editor server (4173)
  carol check                                validate scene and project files
  carol playtest [checkpoint|win] [--scene FILE] [--json]
  carol playtest --list [--json]             list Ember Vale scenarios (Node.js 22+)
  carol capabilities [--json] | schema [TYPE] | references ID | source NAME
  carol play [--headless] [--profile mobile|desktop]   local browser session
  carol input press KEY [--duration 1s] | look DX DY | click ID | step FRAMES
  carol inspect [PART] | capture screenshot | profile frame | stop
  carol simulate|benchmark [PLAN.json] [--frames N] [--name ID] [--baseline ID] [--profile mobile|desktop]
  carol validate --all | test [PLAN.json] | mcp [--local-models]
  carol brief                                read the current project and serial job
  carol delegate "task" [--gguf FILE [--context N] | --provider NAME | --base URL --model ID]
                 [--continue] [--review [--focus ID]] [--expect PATCH] [--plain]
  carol model discover [--base URL] | connect NAME MODEL --base URL [--driver DRIVER]
  carol model inspect FILE.gguf | start FILE.gguf [--context N] [--port PORT] | status | stop
  carol generator add NAME SCRIPT.py | list | run NAME [--replace]
  carol new DIRECTORY [--3d]                 copy a standalone project template
  carol world init | schema | get [ID] | check | patch JSON|- [--dry-run]
  carol scene list | get ID | move ID X Y    inspect and place entities
  carol scene set ID KEY VALUE               edit a property or enabled flag
  carol scene on ID EVENT 'ACTIONS'          attach a JSON action list
  carol scene off ID EVENT                   remove the event binding
  carol scene patch 'CHANGES' [--dry-run]    apply partial entity updates by ID
  carol scene add 'JSON' | remove ID         change the scene
  carol ai provider list|add|test|remove     manage local and hosted HTTP models
  carol ai plan "task"                       preview without calling an AI
  carol ai role PROVIDER "instructions"      save a role template for @saved
  carol ai scope PROVIDER PATH...|--reset    restrict accepted game edits
  carol ai project PROVIDER "task" [--review]  preview a provider's context
  carol ai memory [list|set|add|remove|clear]
  carol ai history [JOB [FILE]]              inspect local records
  carol ai run "task" --manual|--live [--push] [--revise] [--pause] [--local-only] [--stages N]
               [--lead PROVIDER | --step PROVIDER MODE ROLE ...]
               [--agent PROVIDER | --repeat]
  carol ai handoff PROVIDER edit|review ROLE
  carol ai evidence FILE|--clear
  carol ai enroll PROFILE                    add an option to a pending lead
  carol ai assign PROVIDER MODE ROLE         choose or replace the current assignment
  carol ai proposal | approve                inspect or accept a lead's proposal
  carol ai request | provide current|JOB FILE | deny
  carol ai resume --manual|--live [--push]
  carol ai status | prompt | abandon
  carol import FILE.blend|FILE.glb [--name ID] [--replace]   import a 3D model
  carol ext build cpp|rust|wasm|lua SOURCE [fengari-web.js]
  carol ext run python|go SCRIPT [ARG...]    run a trusted development tool
  carol ext check | list | remove FILENAME
  carol pack                                 offline studio and player HTML (stock template)
  carol build | preview [port]               export or serve game only (4174)
  carol publish OWNER/NAME [--public [--update]]
  carol doctor                               locate optional dependencies

AI roles start unassigned. Choose built-in CLIs or registered models in any order.
MODE is edit or review. ROLE is quoted text or @saved. Repeat --step to queue work.
Only --live and ai provider test call models. --push sends commits to Git origin.
Publishing is a dry run unless --public is supplied. See README.md.
)";
int node(carol::Args command, const carol::Args& args) {
    command.insert(command.end(), args.begin(), args.end());
    std::vector<char*> argv;
    for (auto& arg : command) argv.push_back(arg.data());
    argv.push_back(nullptr);
    execvp(argv.front(), argv.data()); // Preserve the runner's output and exit status.
    const int error = errno;
    std::cerr << "carol: cannot start node (" << std::strerror(error)
              << "). Install Node.js 22+ and check PATH.\n";
    return error == ENOENT ? 127 : 126;
}
int port(const carol::Args& args, int fallback) {
    if (args.empty()) return fallback;
    if (args.size() == 1 && args[0].find_first_not_of("0123456789") == std::string::npos) {
        const int p = std::stoi(args[0]);
        if (p > 0 && p <= 65535) return p;
    }
    throw std::runtime_error("expected a port from 1 to 65535");
}
void doctor() {
    std::cout << "Executable paths only; verify versions and sign-in separately.\n";
    const auto path = std::getenv("PATH");
    for (auto tool : {"git", "gh", "gemini", "agy", "codex", "claude", "python3", "go", "clang++", "wasm-ld", "rustc", "node", "curl", "blender"}) {
        std::istringstream dirs(path ? path : "");
        std::string dir, match;
        while (std::getline(dirs, dir, ':')) {
            auto file = carol::Path(dir) / tool;
            if (std::filesystem::is_regular_file(file) && !access(file.c_str(), X_OK)) { match = file; break; }
        }
        std::cout << tool << "\t" << (match.empty() ? "not found" : match) << '\n';
    }
}
}

int main(int argc, char** argv) {
    using namespace carol;
    try {
        const std::string cmd = argc < 2 ? "--help" : argv[1];
        Args a(argv + (argc < 2 ? 1 : 2), argv + argc);
        if (cmd == "--help" || cmd == "-h" || cmd == "help") std::cout << help;
        else if (cmd == "--version") std::cout << "Carol 0.4.0\n";
        else if (cmd == "doctor" && a.empty()) doctor();
        else if (cmd == "serve") { check_project(); return serve(port(a, 4173), false); }
        else if (cmd == "preview") { auto p = port(a, 4174); build_game(); return serve(p, true); }
        else if (cmd == "check" && a.empty()) { check_project(); std::cout << "Project OK\n"; }
        else if (cmd == "playtest") return node({"node","tests/playtest.mjs"},a);
        else if (cmd == "generator") return generator(a);
        else if (cmd=="model" && (a.empty() || (a[0]!="discover" && a[0]!="connect"))) return local_model(a);
        else if (cmd=="model" || cmd=="delegate" || cmd=="brief" || cmd=="play" || cmd=="inspect" || cmd=="input" || cmd=="capture" ||
                 cmd=="profile" || cmd=="stop" || cmd=="simulate" || cmd=="benchmark" ||
                 cmd=="test" || cmd=="mcp" || cmd=="capabilities" || cmd=="schema" ||
                 cmd=="source" || cmd=="references" || cmd=="validate")
            return node({"node","tools/control.cjs",argv[0],cmd},a);
        else if (cmd == "pack" && a.empty()) pack();
        else if (cmd == "build" && a.empty()) build_game();
        else if (cmd == "world") return world(a);
        else if (cmd == "new" && a.size()==2 && a[1]=="--3d") { new_project(a[0]); if (!std::filesystem::exists(Path(a[0])/"web/world.json")) init_world(a[0]); }
        else if (cmd == "new" && a.size() == 1) new_project(a[0]);
        else if (cmd == "publish" && !a.empty()) { build_game(); return publish(a); }
        else if (cmd == "scene") return scene(a);
        else if (cmd == "ai") return pipeline(a);
        else if (cmd == "import") import_model(a);
        else if (cmd == "ext") return extensions(a);
        else throw std::runtime_error("unknown command or arguments; see carol --help");
        return 0;
    } catch (const std::exception& e) {
        std::cerr << "carol: " << e.what() << '\n';
        return 1;
    }
}
