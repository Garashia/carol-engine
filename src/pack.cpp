#include "carol.hpp"
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace carol {
namespace {
using std::string;

void replace(string& s, const string& key, const string& value) {
    const auto pos = s.find(key);
    if (pos == string::npos)
        throw std::runtime_error("pack expects the stock module layout; use carol build for custom modules");
    s.replace(pos, key.size(), value);
}

// Escape the HTML parser as well as the JS string parser, including scene names.
string embedded(const string& text) {
    string out;
    for (char c : quote_json(text)) {
        if (c == '<') out += "\\u003c";
        else out += c;
    }
    return out;
}

// Small, deliberately narrow bundler for the supplied template. Do not rewrite JS expressions.
string module(const Path& file) {
    std::istringstream in(read_file(file));
    string result, exports, line;
    while (std::getline(in,line)) {
        if (line.rfind("import ",0) == 0) {
            if (line.find("from './engine.js';") != string::npos && line.find('{') != string::npos)
                result += "const " + line.substr(7, line.find('}')-6) + " = engine;\n";
            else if (line == "import { loadExtensions } from './extensions.js';")
                result += "const loadExtensions = async () => [];\n";
            else if (line != "import * as engine from './engine.js';" &&
                     line != "import {createGame} from './game.js';")
                throw std::runtime_error("extra import in " + file.string() + "; use carol build");
            continue;
        }
        if (line.rfind("export ",0) == 0) {
            line.erase(0,7);
            const auto start = line.find(' ') + 1;
            exports += line.substr(start,line.find_first_of("( {",start)-start) + ",";
        }
        result += line + "\n";
    }
    if (result.find("</script") != string::npos)
        throw std::runtime_error("inline script delimiter in " + file.string());
    if (exports.empty()) return result;
    return "(() => {\n" + result + "return {" + exports + "};\n})();\n";
}
}

void pack() {
    check_project();
    if (std::filesystem::exists("web/world.json")) throw std::runtime_error("3D worlds use carol build instead of pack");
    namespace fs = std::filesystem;
    if (read_file("web/plugins/manifest.json").find_first_not_of("[] \r\t\n") != string::npos ||
        fs::exists("web/assets") || fs::exists("web/modules"))
        throw std::runtime_error("pack supports the self-contained template only; use carol build for plugins/assets");
    if (fs::is_symlink("build")) throw std::runtime_error("unsafe build folder");
    fs::create_directories("build");
    const auto scene = embedded(read_file("web/scene.json"));
    const auto runtime = "const engine=" + module("web/engine.js")
                       + "const {createGame}=" + module("web/game.js");
    auto game = read_file("web/play.html");
    replace(game, "const {createGame}=await import('./game.js');", runtime);
    replace(game, "await fetch('./scene.json')", "new Response(__CAROL_SCENE__)");
    auto player = game;
    replace(player, "__CAROL_SCENE__", scene);
    write_atomic("build/Carol-Game.html", player);

    auto studio = read_file("web/index.html");
    replace(studio, "<link rel=\"stylesheet\" href=\"./editor.css\">", "<style>\n" + read_file("web/editor.css") + "</style>");
    replace(studio, "Open saved game", "Export game.html");
    replace(studio, "Open game は保存済みのシーンを開きます。", "Open game は編集中のシーンを開きます。Export game.html でゲームを単体保存できます。");
    replace(studio, "保存済みのゲームを別タブで開く", "編集中のゲームを別タブで開く");
    auto editor = module("web/editor.js");
    const auto local = "const embeddedScene=" + scene + ";\nconst gameTemplate=" + embedded(game) + ";\n";
    const string offline = R"js(
const fetch = async path => path === './scene.json' ?
    new Response(embeddedScene) : new Response('', {status:404});
for (const link of document.querySelectorAll('a[href="./play.html"]')) {
  link.href = '#';
  if (link.id !== 'launch') {
    link.download = 'Carol-Game.html';
    link.removeAttribute('target');
  }
  link.addEventListener('click', () => {
    const json = JSON.stringify(JSON.stringify(scene)).replaceAll('<','\\u003c');
    const page = gameTemplate.replace('__CAROL_SCENE__', () => json);
    const url = URL.createObjectURL(new Blob([page],{type:'text/html;charset=utf-8'}));
    link.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
}
)js";
    replace(studio, "<script type=\"module\" src=\"./editor.js\"></script>",
            "<script type=\"module\">\n" + runtime + local + offline + editor + "</script>");
    write_atomic("build/Carol-Studio.html", studio);
    std::cout << "Built build/Carol-Studio.html and build/Carol-Game.html\n";
}
} // namespace carol
