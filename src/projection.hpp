#pragma once
#include "carol.hpp"

namespace carol::projection {
// A view is a fresh, history-free working copy for one stage, not an OS sandbox.
void prepare(const Path& source, const Path& view);
// An empty scope permits all game paths. Trailing '/' permits descendants.
// A read-only stage always forbids game edits, regardless of scope.
void validate_scope(const Args& scope);
void inspect(const Path& source, const Path& view, const Args& allowed_extra, bool read_only,
             const Args& scope = {});
// Call inspect with the stage's policy before applying a writable view.
void apply(const Path& source, const Path& view, const Args& scope = {});
}
