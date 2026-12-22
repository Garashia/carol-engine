#pragma once
#include "carol.hpp"
#include <cmath>
#include <map>
#include <stdexcept>

namespace carol::json {
// A bounded JSON reader. Keep number lexemes and unknown properties intact on edit.
struct Value {
    enum Kind { Object, Array, Text, Number, Literal } kind = Object;
    std::map<std::string, Value> fields;
    std::vector<Value> items;
    std::string raw;
    std::size_t begin = 0, end = 0; // Preserve untouched bytes in partial edits.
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
        if (it == fields.end() || it->second.kind != type)
            throw std::runtime_error("missing or invalid " + name);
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
        v.begin = p;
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
        v.end = p;
        ws();
        if (!depth && p != in.size()) bad();
        return v;
    }
};

inline Value parse(const std::string& bytes) { return Reader{bytes}.parse(); }
} // namespace carol::json
