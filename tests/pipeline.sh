#!/usr/bin/env bash
# Offline integration test: local bare origin, disposable repository, no model calls.
set -eu
case "$1" in /*) cli=$1;; *) cli=$PWD/$1;; esac
root=$(mktemp -d "$PWD/.carol-pipeline.XXXXXXXX")
trap 'rm -rf "$root"' EXIT
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALLOW_PROTOCOL=file
export CAROL_GEMINI_CLI=gemini fixture=$root cli
mkdir -p "$root/bin" "$root/project/web"
cat > "$root/bin/provider" <<'MOCK'
#!/usr/bin/env bash
set -eu
name=${0##*/}
prompt=${!#}
case "$name" in
  gemini|agy)
    grep -Fq 'scene spec' <<<"$prompt"
    if (cd "$fixture/project" && "$cli" ai abandon >/dev/null 2>&1); then exit 70; fi
    ;;
  codex)
    test "$(cat web/history.txt)" = gemini
    test -s handoff/*/gemini.md
    grep -q 'gemini.md' <<<"$prompt"
    ;;
  claude)
    test -s handoff/*/chatgpt.md
    test "$(tail -1 web/history.txt)" = codex
    ;;
  *) exit 2;;
esac
printf '%s\n' "$name" >>"$fixture/log"
if test -e "$fixture/verify-remote" && test "$name" != gemini; then
  branch=$(git branch --show-current)
  test "$(git rev-parse HEAD)" = "$(git --git-dir="$fixture/origin" rev-parse "$branch")"
fi
if test "$name" = codex && test -e "$fixture/fail"; then exit 8; fi
if test -e "$fixture/outside"; then echo 'unrelated' >private.txt; fi
if test -e "$fixture/bad-scene"; then echo 'not json' >web/scene.json; fi
if test -e "$fixture/no-report"; then exit 0; fi
report=$(sed -n 's/^.*summary to \(handoff\/[^ ]*\.md\) including.*$/\1/p' <<<"$prompt")
test -n "$report"
echo "handoff by $name" >"$report"
echo "$name" >>web/history.txt
MOCK
chmod +x "$root/bin/provider"
for p in gemini agy codex claude; do ln -s provider "$root/bin/$p"; done
export PATH="$root/bin:$PATH"
cp web/scene.json "$root/project/web/scene.json"
cd "$root/project"
git init -q -b main
git config user.name "Carol test"
git config user.email "carol@example.invalid"
echo '/.carol/' >.gitignore
git add .
git commit -qm base
git init --bare -q "$root/origin"
git remote add origin "$root/origin"

ai() { "$cli" ai "$@"; }
fail_ai() {
  if ai "$@" >"$root/output" 2>&1; then
    echo "Expected failure: ai $*" >&2
    exit 1
  fi
}
field() { ai status | python3 -c 'import json,sys; print(json.load(sys.stdin)[sys.argv[1]])' "$1"; }

ai role gemini 'scene spec "日本語"'
ai run 'preview' | grep 'PREVIEW' >/dev/null
test "$(field phase)" = idle
test ! -e "$root/log"
fail_ai run 'preview' --push
echo untouched >dirty
fail_ai run task --live
test "$(cat dirty)" = untouched
rm dirty

touch "$root/fail" "$root/verify-remote"
fail_ai run 'task $(touch INJECTED)' --live --push
test "$(field phase)" = failed
test "$(cat "$root/log")" = $'gemini\ncodex'
test "$(git branch --show-current)" = main
test -z "$(git status --porcelain)"
branch=$(field branch)
work=$(field worktree)
test ! -e "$work/INJECTED"
test "$(git --git-dir="$root/origin" rev-list --count "$branch")" = 2
fail_ai resume --live
rm "$root/fail"
ai resume --live --push
test "$(field phase)" = done
test "$(cat "$root/log")" = $'gemini\ncodex\ncodex\nclaude'
test "$(git --git-dir="$root/origin" rev-parse "$branch")" = "$(git rev-parse "$branch")"
test "$(git rev-list --count "main..$branch")" = 3
test ! -f web/history.txt
fail_ai resume --live --push
rm "$root/verify-remote"

# A rejected checkpoint push must retry the same commit, not the model.
printf '#!/bin/sh\nexit 1\n' >"$root/origin/hooks/pre-receive"
chmod +x "$root/origin/hooks/pre-receive"
fail_ai run task --live --push
test "$(field phase)" = pushing
rm "$root/origin/hooks/pre-receive"
ai resume --live --push
test "$(wc -l <"$root/log")" = 7

touch "$root/no-report"
fail_ai run task --live
test "$(field phase)" = failed
rm "$root/no-report"
touch "$root/outside"
fail_ai resume --live
test "$(git rev-list --count "main..$(field branch)")" = 0
rm "$root/outside"
ai abandon
touch "$root/bad-scene"
fail_ai run task --live
test "$(field phase)" = failed
test "$(git rev-list --count "main..$(field branch)")" = 0
rm "$root/bad-scene"
ai abandon
ai run manual --manual >"$root/manual"
test "$(field phase)" = manual
work=$(field worktree)
for p in gemini chatgpt claude; do
  echo "$p" >"$work/handoff/${work##*-}/$p.md"
  ai resume --manual >"$root/manual"
done
test "$(field phase)" = done
test "$(git rev-list --count "main..$(field branch)")" = 3
test "$(wc -l <"$root/log")" = 10
echo 'Carol AI: offline serial, retry, push, isolation and manual tests passed.'
