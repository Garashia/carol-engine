#include "carol.hpp"
#include "json.hpp"
#include <algorithm>
#include <cmath>
#include <iostream>
#include <map>
#include <set>
#include <stdexcept>

namespace carol {
std::string quote_json(const std::string& s) {
    static const char hex[] = "0123456789abcdef";
    std::string out = "\"";
    for (unsigned char c : s) {
        if (c == '"' || c == '\\') out += '\\';
        if (c < 32) {
            out += "\\u00";
            out += hex[c >> 4];
            out += hex[c & 15];
        } else out += c;
    }
    return out + '"';
}

namespace {
void require(bool condition, const std::string& error) {
    if (!condition) throw std::runtime_error(error);
}

using json::Value;
using json::Reader;

bool boolean(const Value& value) {
    return value.kind == Value::Literal && (value.raw == "true" || value.raw == "false");
}

void validateBehaviors(const std::vector<Value>& objects) {
    static const std::map<std::string, std::string> events{
        {"shard","collect"}, {"platform","land"}, {"player","respawn"},
        {"checkpoint","activate"}, {"spikes","hit"}, {"goal","enter"}};
    std::map<std::string, std::string> types;
    for (const auto& e : objects) types.emplace(e.text("id"), e.text("type"));
    for (const auto& e : objects) {
        const auto id = e.text("id"), type = e.text("type");
        if (e.fields.count("enabled"))
            require(type != "player" && boolean(e.fields.at("enabled")), "invalid enabled on " + id);
        if (!e.fields.count("on")) continue;
        for (const auto& [event, list] : e.at("on",Value::Object).fields) {
            require(event == events.at(type), "invalid event on " + id + ": " + event);
            require(list.kind == Value::Array && !list.items.empty() && list.items.size() <= 8,
                    "expected 1..8 actions on " + id);
            for (const auto& action : list.items) {
                const auto target = action.fields.count("target") ? action.text("target") : id;
                require(types.count(target), "unknown target " + target + " on " + id);
                if (action.fields.count("minScore")) {
                    auto score = action.number("minScore");
                    require(score >= 0 && score <= 2000 && std::floor(score) == score,
                            "expected minScore integer 0..2000 on " + id);
                }
                int count = 0;
                for (const auto& [key, value] : action.fields) {
                    if (key == "target" || key == "minScore") continue;
                    ++count;
                    bool valid = false;
                    if (key == "burst")
                        valid = value.kind == Value::Text && value.raw.size() == 7 && value.raw[0] == '#' &&
                                value.raw.find_first_not_of("0123456789abcdefABCDEF",1) == std::string::npos;
                    if (key == "tone") valid = action.number(key) >= 80 && action.number(key) <= 2000;
                    if (key == "enabled") valid = types.at(target) != "player" && boolean(value);
                    if (key == "jump" || key == "speed")
                        valid = types.at(target) == "player" && action.number(key) >= 1 && action.number(key) <= 3000;
                    require(valid, "invalid action " + key + " on " + id);
                }
                require(count == 1, "expected one action per object on " + id);
            }
        }
    }
}

Value load(const std::string& bytes) {
    require(bytes.size() <= max_scene_bytes, "scene exceeds 2 MiB");
    auto root = Reader{bytes}.parse();
    const auto validName = [](const std::string& s) {
        std::size_t length = 0;
        for (unsigned char c : s) length += c >= 240 ? 2 : (c & 192) != 128;
        return length <= 80 && s.find_first_not_of(" \n\r\t") != std::string::npos;
    };
    require(validName(root.text("name")), "scene needs a name (1..80 characters)");
    const auto width = root.number("width"), height = root.number("height");
    require(width >= 640 && width <= 32000 && height == 360, "expected a 640..32000 x 360 world");
    require(root.number("gravity") >= 1 && root.number("gravity") <= 10000, "invalid gravity");
    std::set<std::string> ids;
    int players = 0, goals = 0;
    const std::set<std::string> types{"player", "goal", "platform", "shard", "spikes", "checkpoint"};
    auto& objects = root.at("entities", Value::Array).items;
    require(objects.size() <= 2000, "too many entities");
    for (auto& e : objects) {
        auto id = e.text("id");
        const std::string letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_";
        require(!id.empty() && id.size() <= 64 && id.find_first_of(letters) == 0 &&
                id.find_first_not_of(letters + "0123456789-") == std::string::npos &&
                id != "scene" && id != "it" && id != "game" && ids.insert(id).second,
                "invalid or duplicate entity id: " + id);
        const auto type = e.text("type");
        require(validName(e.text("name")) && types.count(type), "invalid entity: " + id);
        goals += type == "goal";
        if (type == "player") {
            ++players;
            for (auto key : {"speed", "jump"})
                require(e.number(key) >= 1 && e.number(key) <= 3000, "invalid player " + std::string(key));
        }
        auto x = e.number("x"), y = e.number("y"), w = e.number("w"), h = e.number("h");
        require(x >= 0 && y >= 0 && w >= 1 && h >= 1 && x <= width-w && y <= height-h,
                "invalid bounds: " + id);
    }
    require(players == 1 && goals == 1, "expected exactly one player and one goal");
    validateBehaviors(objects);
    return root;
}

Value numeric(const std::string& raw) {
    auto v = Reader{raw}.parse();
    require(v.kind == Value::Number, "expected a number");
    return v;
}

std::string format(const Value& root) {
    std::string result = "{\n";
    for (const auto& [key, v] : root.fields) {
        if (key != "entities") result += "  " + quote_json(key) + ": " + v.dump() + ",\n";
    }
    result += "  \"entities\": [\n";
    auto& items = root.fields.at("entities").items;
    for (std::size_t i = 0; i < items.size(); ++i)
        result += "    " + items[i].dump() + (i + 1 == items.size() ? "\n" : ",\n");
    return result + "  ]\n}\n";
}
} // namespace

void validate_scene(const std::string& bytes) { (void)load(bytes); }
// Patch top-level fields by stable entity ID. No scripts, paths, new entity
// types or arbitrary file writes. Replace only the changed entity spans.
std::string patch_scene(const std::string& bytes, const std::string& changes) {
    auto root = load(bytes);
    require(changes.size() <= max_scene_bytes, "oversized patch");
    auto patch = json::parse(changes);
    require(patch.kind == Value::Array && patch.items.size() <= 2000, "expected an array of entity changes");
    std::map<std::string, Value*> byId;
    auto& objects = root.fields.at("entities").items;
    for (auto& e : objects) byId.emplace(e.text("id"), &e);
    std::set<std::string> changed;
    for (const auto& change : patch.items) {
        const auto id = change.text("id");
        require(byId.count(id) && changed.insert(id).second, "unknown or repeated patch target: " + id);
        require(change.fields.size() > 1, "empty entity change: " + id);
        auto& e = *byId.at(id);
        for (const auto& [key, v] : change.fields) {
            if (key == "id") continue;
            require(key == "name" || key == "x" || key == "y" || key == "w" || key == "h" ||
                    key == "on" || key == "enabled" ||
                    (e.text("type") == "player" && (key == "jump" || key == "speed")),
                    "unknown or immutable field: " + key);
            e.fields[key] = v;
        }
    }
    std::string result;
    std::size_t cursor = 0;
    for (const auto& e : objects) if (changed.count(e.text("id"))) {
        result.append(bytes, cursor, e.begin - cursor);
        result += e.dump();
        cursor = e.end;
    }
    result.append(bytes, cursor);
    validate_scene(result);
    return result;
}

void save_scene(const std::string& bytes) {
    require(!std::filesystem::is_symlink("web"), "refusing a symlinked web root");
    validate_scene(bytes);
    write_atomic("web/scene.json", bytes);
}

int scene(const Args& a) {
    auto bytes = read_file("web/scene.json", max_scene_bytes);
    if ((a.size() == 2 || (a.size() == 3 && a[2] == "--dry-run")) && a[0] == "patch") {
        auto next = patch_scene(bytes, a[1]);
        if (a.size() == 3) std::cout << next;
        else { save_scene(next); std::cout << "Saved web/scene.json\n"; }
        return 0;
    }
    auto data = load(bytes);
    auto& entities = data.fields.at("entities").items;
    if (a.empty() || a == Args{"list"}) {
        for (auto& e : entities)
            std::cout << e.text("id") << '\t' << e.text("type") << '\t' << e.text("name")
                      << '\t' << e.number("x") << ',' << e.number("y") << '\n';
        return 0;
    }
    const char* help = "scene list | get ID | set ID KEY VALUE | move ID X Y | add 'JSON' | remove ID | on ID EVENT ARRAY | off ID EVENT | patch ARRAY [--dry-run]";
    require(a.size() >= 2, help);
    if (a[0] == "add" && a.size() == 2) {
        entities.push_back(Reader{a[1]}.parse());
    } else {
        auto it = std::find_if(entities.begin(), entities.end(),
                               [&](auto& e) { return e.text("id") == a[1]; });
        require(it != entities.end(), "unknown entity: " + a[1]);
        if (a[0] == "get" && a.size() == 2) {
            std::cout << it->dump() << '\n';
            return 0;
        } else if (a[0] == "remove" && a.size() == 2) {
            entities.erase(it);
        } else if (a[0] == "move" && a.size() == 4) {
            it->fields["x"] = numeric(a[2]);
            it->fields["y"] = numeric(a[3]);
        } else if (a[0] == "on" && a.size() == 4) {
            it->fields["on"].fields[a[2]] = json::parse(a[3]);
        } else if (a[0] == "off" && a.size() == 3) {
            auto& event = it->fields["on"];
            require(event.fields.erase(a[2]), "unknown event binding");
            if (event.fields.empty()) it->fields.erase("on");
        } else if (a[0] == "set" && a.size() == 4 && a[2] == "enabled") {
            it->fields["enabled"] = json::parse(a[3]);
        } else if (a[0] == "set" && a.size() == 4) {
            auto& fields = it->fields;
            require(fields.count(a[2]) && a[2] != "id" && a[2] != "type", "unknown or immutable field");
            auto& f = fields.at(a[2]);
            if (f.kind == Value::Text) f.raw = a[3];
            else if (f.kind == Value::Number) f = numeric(a[3]);
            else throw std::runtime_error("set supports string and number fields");
        } else throw std::runtime_error(help);
        if (a[0] != "remove") {
            bytes.replace(it->begin, it->end - it->begin, it->dump());
            save_scene(bytes);
            std::cout << "Saved web/scene.json\n";
            return 0;
        }
    }
    save_scene(format(data));
    std::cout << "Saved web/scene.json\n";
    return 0;
}
} // namespace carol
