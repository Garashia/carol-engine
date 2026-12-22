#pragma once
#include "carol.hpp"
namespace carol {
bool check_world(const Path& root);
void init_world(const Path& root);
std::string world_schema();
void patch_world(const Path& root,const std::string& bytes,bool dry);
int world(const Args& args);
}
