#!/usr/bin/env bash
# Exercise only local projections and history. No AI, network or Git setup.
set -eu
case "$1" in /*) cli=$1;; *) cli=$PWD/$1;; esac
root=$(mktemp -d "$PWD/.carol-memory.XXXXXXXX")
trap 'rm -rf "$root"' EXIT
cd "$root"
ai() { "$cli" ai "$@"; }
expect_failure() {
  if ai "$@" >failure.log 2>&1; then
    echo "Unexpected success: ai $1" >&2
    exit 1
  fi
}
contains() {
  grep -Fq -- "$2" "$1" || { echo "Missing $2 in $1" >&2; exit 1; }
}
excludes() {
  if grep -Fq -- "$2" "$1"; then echo "Unexpected $2 in $1" >&2; exit 1; fi
}

test -z "$(ai memory list)"
test -z "$(ai history)"
title=$'月の石 🌒\n"second line" \\ $(touch INJECTED)'
ai memory set vision "$title"
ai memory set rules SHARED_RULE
ai memory set interfaces SHARED_API
first=$(ai memory add decision all PRIOR_DECISION)
ai memory add failure all OLD_FAILURE >/dev/null
ai memory add task gemini ART_TASK >/dev/null
ai memory add failure chatgpt GAME_FAILURE >/dev/null
ai memory add task claude REVIEW_TASK >/dev/null
ai memory add interface claude REVIEW_API >/dev/null
ai memory add decision claude CLAUDE_DECISION >/dev/null
ai memory add interface all COMMON_API >/dev/null
ai memory list >before
python3 - "$title" <<'PY'
import json, sys
with open("before", encoding="utf-8") as f:
    row = next(x for x in f if x.startswith("vision "))
assert json.loads(row.split(" ", 1)[1]) == sys.argv[1]
PY

# Seed an unrelated local archive. It must never appear in a projection.
mkdir -p .carol/history/42
printf 'PRIVATE_HISTORY\n' >.carol/history/42/test.md
for role in gemini chatgpt claude; do
  ai project "$role" NEW_REQUEST >"$role"
  for key in NEW_REQUEST 月の石 SHARED_RULE SHARED_API COMMON_API; do
    contains "$role" "$key"
  done
  excludes "$role" PRIVATE_HISTORY
done
test ! -e INJECTED
contains gemini ART_TASK
excludes gemini GAME_FAILURE
contains chatgpt GAME_FAILURE
excludes chatgpt ART_TASK
for role in gemini chatgpt; do
  contains "$role" OLD_FAILURE
  contains "$role" PRIOR_DECISION
  excludes "$role" REVIEW_API
  excludes "$role" REVIEW_TASK
  excludes "$role" CLAUDE_DECISION
done
contains claude REVIEW_TASK
contains claude REVIEW_API
for key in ART_TASK GAME_FAILURE OLD_FAILURE PRIOR_DECISION CLAUDE_DECISION; do
  excludes claude "$key"
done

expect_failure memory add task unknown oops
expect_failure memory add invalid all oops
expect_failure memory remove 0
expect_failure memory set vision "$(python3 -c 'print("a"*24576)')"
ai memory list >after
cmp before after
ai memory clear rules
ai memory remove "$first"
expect_failure memory remove "$first"
ai project gemini NEW_REQUEST >updated
excludes updated SHARED_RULE
excludes updated PRIOR_DECISION

test "$(ai history)" = 42
test "$(ai history 42)" = test.md
test "$(ai history 42 test.md)" = PRIVATE_HISTORY
expect_failure history ..
expect_failure history 42 ../test.md
ln -s test.md .carol/history/42/unsafe
ln -s 42 .carol/history/43
expect_failure history 42 unsafe
expect_failure history 43 test.md
python3 -c 'open(".carol/history/42/oversize", "wb").truncate(2*1024*1024+1)'
expect_failure history 42 oversize
mv .carol/memory original
ln -s ../original .carol/memory
expect_failure memory list
expect_failure memory set rules oops
rm .carol/memory
mv original .carol/memory
printf 'invalid' >.carol/memory/entries
expect_failure memory add task all oops
test "$(cat .carol/memory/entries)" = invalid
echo 'Carol memory: projections, independent review, persistence, rollback and history passed.'
