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
ai memory add task all COMMON_TASK >/dev/null
ai memory add interface all COMMON_API >/dev/null
for slug in gemini chatgpt claude; do
  ai memory add task "$slug" "${slug}_TASK" >/dev/null
  ai memory add interface "$slug" "${slug}_API" >/dev/null
  ai memory add failure "$slug" "${slug}_FAILURE" >/dev/null
  ai memory add decision "$slug" "${slug}_DECISION" >/dev/null
done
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
for slug in gemini chatgpt claude; do
  ai project "$slug" NEW_REQUEST >"$slug"
  ai project "$slug" NEW_REQUEST --review >"$slug.review"
  for file in "$slug" "$slug.review"; do
    for key in NEW_REQUEST 月の石 SHARED_RULE SHARED_API COMMON_TASK COMMON_API "${slug}_TASK" "${slug}_API"; do
      contains "$file" "$key"
    done
    excludes "$file" PRIVATE_HISTORY
    for other in gemini chatgpt claude; do
      if test "$other" != "$slug"; then excludes "$file" "${other}_"; fi
    done
  done
  for key in OLD_FAILURE PRIOR_DECISION "${slug}_FAILURE" "${slug}_DECISION"; do
    contains "$slug" "$key"
    excludes "$slug.review" "$key"
  done
done
test ! -e INJECTED
expect_failure project all NEW_REQUEST --review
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
