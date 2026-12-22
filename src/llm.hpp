#pragma once
#include <string>

namespace carol::llm {
// A profile holds an environment variable name, never an API credential.
struct Config {
    std::string driver, model, base, keyEnv;
};

// Offline validation. No model lookup, key access or HTTP request.
void validate(const Config& config);
std::string generate(const Config& config, const std::string& prompt,
                     const std::string& schema = {});
} // namespace carol::llm
