#include "delegate.hpp"
#include "json.hpp"
#include <stdexcept>

namespace carol {
namespace {
using std::string;
using json::Value;

// Constrain the shape but never insert the oracle's values into the response.
string shape(const Value& v) {
    if (v.kind == Value::Object) {
        string properties, keys;
        for (const auto& [name, value] : v.fields) {
            if (!keys.empty()) { properties += ','; keys += ','; }
            keys += quote_json(name);
            properties += quote_json(name) + ":" + shape(value);
        }
        return R"({"type":"object","properties":{)" + properties + R"(},"required":[)" +
            keys + R"(],"additionalProperties":false})";
    }
    if (v.kind == Value::Array) return R"({"type":"array","items":{}})";
    if (v.kind == Value::Number) return v.raw.find_first_of(".eE") == string::npos ?
        R"({"type":"integer"})" : R"({"type":"number"})";
    if (v.kind == Value::Text) return R"({"type":"string"})";
    return v.raw == "null" ? R"({"type":"null"})" : R"({"type":"boolean"})";
}

string schema(const LocalStep& step, bool world) {
    if (step.plain) return {};
    string s = R"({"type":"object","properties":{"report":{"type":"string"})";
    if (step.review) return s + R"(},"required":["report"],"additionalProperties":false})";
    const auto patch = !step.expected.empty() ? shape(json::parse(step.expected)) :
        world ? R"({"type":"object","additionalProperties":true})" :
        R"({"type":"array","items":{"type":"object","additionalProperties":true}})";
    return s + R"(,"patch":)" + patch + R"(},"required":["report","patch"],"additionalProperties":false})";
}
}

void LocalStep::check(bool world) const {
    if (!focusId.empty() && (!review || !world || focusId.size() > 128))
        throw std::runtime_error("focus requires a 3D review and an existing component ID");
    if (expected.empty()) return;
    if (review || expected.size() > 65536 ||
        json::parse(expected).kind != (world ? Value::Object : Value::Array))
        throw std::runtime_error("expect requires an edit with a matching scene patch, up to 64 KiB");
}

// The target IDs are known for an exact 3D patch. Keep unrelated scene
// objects out of the prompt, then validate the reply against the full world.
std::string LocalStep::focus(const string& scene) const {
    auto world = json::parse(scene);
    if (!focusId.empty()) {
        Value subset;
        subset.fields.emplace(focusId, world.at(focusId, Value::Object));
        return subset.dump();
    }
    const auto targets = json::parse(expected);
    for (auto it = world.fields.begin(); it != world.fields.end();) {
        if (!targets.fields.count(it->first)) it = world.fields.erase(it);
        else ++it;
    }
    return world.dump();
}

std::string LocalStep::generate(const llm::Config& config, const string& prompt, bool world) const {
    if (config.driver != "ollama" && config.driver != "openai-local")
        throw std::runtime_error("delegate needs a local HTTP model");
    auto response = llm::generate(config, prompt, schema(*this, world));
    const auto result = json::parse(response);
    if (!review) {
        const auto& patch = result.at("patch", world ? Value::Object : Value::Array);
        if (!expected.empty() && patch.dump() != json::parse(expected).dump())
            throw std::runtime_error("model patch differs from --expect; no changes accepted");
    }
    return response;
}
}
