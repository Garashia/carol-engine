#pragma once
#include <filesystem>
#include <string>
#include <vector>

namespace carol {
using Args = std::vector<std::string>;
using Path = std::filesystem::path;
constexpr std::size_t max_scene_bytes = 2 * 1024 * 1024;
std::string read_file(const Path& path, std::size_t max_size = 64 * 1024 * 1024);
void write_atomic(const Path& path, const std::string& bytes);
std::string quote_json(const std::string& value);
void validate_scene(const std::string& bytes);
std::string patch_scene(const std::string& bytes, const std::string& changes);
void save_scene(const std::string& bytes);
int scene(const Args& args);
int pipeline(const Args& args);
std::string pipeline_json();
int extensions(const Args& args);
int publish(const Args& args);
int serve(int port, bool preview);
void check_extensions();
void check_project();
void pack();
void build_game();
void new_project(const Path& dest);
}
