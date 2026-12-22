#pragma once
#include "carol.hpp"
#include <array>

namespace carol::memory {
// Indexed by provider (Gemini, ChatGPT, Claude), independent of execution order.
using Context = std::array<std::string, 3>;
Context project();
std::string project(const std::string& slug);
// Independent review omits decisions and prior failures for any reviewer.
std::string review(const std::string& slug);
// Before assignments, only shared specifications, tasks and interfaces apply.
std::string planning();
int configure(const Args& args);

// Job archives are local records. project() never consults them.
void archive(const std::string& id, const std::string& filename, const std::string& content);
std::string lookup(const std::string& id, const std::string& filename);
int history(const Args& args);
} // namespace carol::memory
