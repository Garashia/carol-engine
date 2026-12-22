#pragma once
#include "llm.hpp"

namespace carol {
// Applies to one HTTP scene assignment only. Never changes a normal ai resume.
struct LocalStep {
    bool review, plain;
    std::string expected, focusId;
    std::string observed = "null";
    void check(bool world) const;
    std::string focus(const std::string& scene) const;
    std::string generate(const llm::Config&, const std::string& prompt, bool world) const;
};
}
