#pragma once
#include "carol.hpp"
#include "llm.hpp"
#include <map>

namespace carol::providers {
// Stable built-in indices preserve older job files. Registered names are
// independent of API protocol, model and the order of assignments.
struct Registry {
    Args names{"gemini", "chatgpt", "claude"};
    Args labels{"Gemini", "ChatGPT", "Claude"};
    std::map<std::string, llm::Config> profiles;
    void localOnly();
    int index(const std::string& name) const;
    std::string encode() const;
};
bool validName(const std::string& name);
Registry decode(const std::string& json);
Registry load();
int command(const Args& a);
} // namespace carol::providers
