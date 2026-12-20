#include "carol.hpp"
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

// A bounded JSON reader. Keep number lexemes and unknown properties intact on edit.
struct Value {
    enum Kind { Object, Array, Text, Number, Literal } kind = Object;
    std::map<std::string, Value> fields;
    std::vector<Value> items;
    std::string raw;
    std::string dump() const {
        if (kind == Text) return quote_json(raw);
        if (kind == Literal || kind == Number) return raw;
        std::string s;
        for (auto& [k, v] : fields) {
            if (!s.empty()) s += ", ";
            s += quote_json(k) + ": " + v.dump();
        }
        for (auto& v : items) {
            if (!s.empty()) s += ", ";
            s += v.dump();
        }
        return kind == Object ? "{" + s + "}" : "[" + s + "]";
    }
    const Value& at(const std::string& name, Kind type) const {
        auto it = fields.find(name);
        require(it != fields.end() && it->second.kind == type, "missing or invalid " + name);
        return it->second;
    }
    std::string text(const std::string& k) const { return at(k, Text).raw; }
    double number(const std::string& k) const { return std::stod(at(k, Number).raw); }
};

struct Reader {
    const std::string& in;
    std::size_t p = 0, nodes = 0;
    [[noreturn]] void bad() const {
        throw std::runtime_error("invalid JSON at byte " + std::to_string(p));
    }
    char here() const { return p < in.size() ? in[p] : 0; }
    void ws() { while (here() == ' ' || here() == '\n' || here() == '\r' || here() == '\t') ++p; }
    bool take(char c) { if (here() != c) return false; ++p; return true; }
    void need(char c) { if (!take(c)) bad(); }
    unsigned unit() {
        unsigned u = 0;
        for (int i = 0; i < 4; ++i) {
            const char c = here();
            ++p;
            u <<= 4;
            if (c >= '0' && c <= '9') u += c - '0';
            else if (c >= 'a' && c <= 'f') u += c - 'a' + 10;
            else if (c >= 'A' && c <= 'F') u += c - 'A' + 10;
            else bad();
        }
        return u;
    }
    std::string string() {
        need('"');
        std::string s;
        while (!take('"')) {
            if (static_cast<unsigned char>(here()) < 32) bad();
            if (!take('\\')) {
                unsigned c = static_cast<unsigned char>(in[p++]);
                if (c < 128) { s += char(c); continue; }
                if (c < 194 || c > 244) bad();
                unsigned n = c < 224 ? 1 : c < 240 ? 2 : 3;
                unsigned cp = c & (63u >> n);
                for (unsigned i = 0; i < n; ++i) {
                    unsigned tail = static_cast<unsigned char>(here());
                    if ((tail & 192) != 128) bad();
                    cp = cp * 64 + (tail & 63);
                    ++p;
                }
                if ((n == 2 && cp < 2048) || (n == 3 && cp < 65536) ||
                    cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) bad();
                s.append(in, p - n - 1, n + 1);
                continue;
            }
            if (!take('u')) {
                static const std::string keys = "\"\\/bfnrt";
                auto idx = keys.find(here());
                if (idx == std::string::npos) bad();
                s += "\"\\/\b\f\n\r\t"[idx];
                ++p;
                continue;
            }
            unsigned cp = unit();
            if (cp >= 0xd800 && cp <= 0xdbff) {
                need('\\'); need('u');
                unsigned low = unit();
                if (low < 0xdc00 || low > 0xdfff) bad();
                cp = 0x10000 + ((cp - 0xd800) << 10) + low - 0xdc00;
            } else if (cp >= 0xdc00 && cp <= 0xdfff) bad();
            if (cp < 128) s += char(cp);
            else {
                if (cp < 2048) s += char(192 + (cp >> 6));
                else {
                    if (cp < 65536) s += char(224 + (cp >> 12));
                    else {
                        s += char(240 + (cp >> 18));
                        s += char(128 + ((cp >> 12) & 63));
                    }
                    s += char(128 + ((cp >> 6) & 63));
                }
                s += char(128 + (cp & 63));
            }
        }
        return s;
    }
    void digits() {
        auto start = p;
        while (here() >= '0' && here() <= '9') ++p;
        if (p == start) bad();
    }
    Value parse(unsigned depth = 0) {
        if (depth > 40 || ++nodes > 100000) bad();
        ws();
        Value v;
        if (take('{')) {
            ws();
            if (!take('}')) {
                do {
                    ws(); auto key = string(); ws(); need(':');
                    if (!v.fields.emplace(key, parse(depth+1)).second) bad();
                    ws();
                } while (take(','));
                need('}');
            }
        } else if (take('[')) {
            v.kind = Value::Array;
            ws();
            if (!take(']')) {
                do { v.items.push_back(parse(depth+1)); ws(); } while (take(','));
                need(']');
            }
        } else if (here() == '"') {
            v.kind = Value::Text;
            v.raw = string();
        } else {
            auto start = p;
            if (here() == 't' || here() == 'f' || here() == 'n') {
                v.kind = Value::Literal;
                std::string lit = here() == 't' ? "true" : here() == 'f' ? "false" : "null";
                for (char c : lit) need(c);
            } else {
                v.kind = Value::Number;
                take('-');
                if (!take('0')) digits();
                if (take('.')) digits();
                if (take('e') || take('E')) {
                    if (!take('-')) take('+');
                    digits();
                }
            }
            v.raw = in.substr(start, p - start);
            if (v.kind == Value::Number && !std::isfinite(std::stod(v.raw))) bad();
        }
        ws();
        if (!depth && p != in.size()) bad();
        return v;
    }
};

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
void save_scene(const std::string& bytes) {
    require(!std::filesystem::is_symlink("web"), "refusing a symlinked web root");
    validate_scene(bytes);
    write_atomic("web/scene.json", bytes);
}

int scene(const Args& a) {
    auto data = load(read_file("web/scene.json", max_scene_bytes));
    auto& entities = data.fields.at("entities").items;
    if (a.empty() || a == Args{"list"}) {
        for (auto& e : entities)
            std::cout << e.text("id") << '\t' << e.text("type") << '\t' << e.text("name")
                      << '\t' << e.number("x") << ',' << e.number("y") << '\n';
        return 0;
    }
    const char* help = "scene list | get ID | set ID KEY VALUE | move ID X Y | add 'JSON' | remove ID";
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
        } else if (a[0] == "set" && a.size() == 4) {
            auto& fields = it->fields;
            require(fields.count(a[2]) && a[2] != "id" && a[2] != "type", "unknown or immutable field");
            auto& f = fields.at(a[2]);
            if (f.kind == Value::Text) f.raw = a[3];
            else if (f.kind == Value::Number) f = numeric(a[3]);
            else throw std::runtime_error("set supports string and number fields");
        } else throw std::runtime_error(help);
    }
    save_scene(format(data));
    std::cout << "Saved web/scene.json\n";
    return 0;
}
} // namespace carol
