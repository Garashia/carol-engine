#pragma once
#include "carol.hpp"

namespace carol::scene_model {
bool mayEdit(const Args& scope, bool is3d);
std::string prompt(const std::string& task, const std::string& role, const std::string& context,
                   const std::string& review, const std::string& history, const std::string& options,
                   int limit, bool edit, const std::string& scene, bool is3d, bool repeat, bool focus = false);
void apply(const Path& view, const std::string& reply, bool planning, bool readOnly, const Args& scope);
} // namespace carol::scene_model
