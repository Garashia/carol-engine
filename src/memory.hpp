#pragma once
#include "carol.hpp"
#include <array>

namespace carol::memory {
// Gemini, ChatGPT (Codex), Claude. The caller snapshots these at job start.
using Context = std::array<std::string, 3>;
Context project();
// Independent Claude review omits decisions and prior failure notes.
std::string review();
int configure(const Args& args);

// Job archives are local records. project() never consults them.
void archive(const std::string& id, const std::string& filename, const std::string& content);
std::string lookup(const std::string& id, const std::string& filename);
int history(const Args& args);
} // namespace carol::memory
