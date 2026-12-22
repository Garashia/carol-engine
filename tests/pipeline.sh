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
grep -Fq REPORT.md <<<"$prompt"
test -d .git
test "$(git rev-list --all --count)" = 1
test -z "$(git remote)"
test ! -e .carol
test ! -e handoff
test ! -e private.txt
test ! -e REPORT.md
[[ "$prompt" != *"handoff by"* ]]
review=false
case "$name" in
  gemini|agy)
    grep -Fq 'scene spec' <<<"$prompt"
    if (cd "$fixture/project" && "$cli" ai abandon >/dev/null 2>&1); then exit 70; fi
    ;;
  codex)
    test "$(cat web/history.txt)" = gemini
    [[ "$prompt" != *"scene spec"* ]]
    ;;
  claude)
    test "$(cat web/history.txt)" = $'gemini\ncodex'
    [[ "$prompt" != *"scene spec"* ]]
    if [[ "$prompt" == *"independent-findings"* ]]; then
      test -e "$fixture/revise"
    else
      grep -Fq 'Independent review' <<<"$prompt"
      review=true
    fi
    ;;
  *) exit 2;;
esac
printf '%s\n' "$name" >>"$fixture/log"
if test -e "$fixture/verify-remote" && test "$name" != gemini; then
  state=$(cd "$fixture/project" && "$cli" ai status)
  read -r branch sha < <(python3 -c 'import json,sys; j=json.load(sys.stdin); print(j["branch"],j["head"])' <<<"$state")
  test "$sha" = "$(git --git-dir="$fixture/origin" rev-parse "$branch")"
fi
if test "$name" = codex && test -e "$fixture/fail"; then exit 8; fi
if test -e "$fixture/outside"; then echo 'unrelated' >private.txt; fi
if test -e "$fixture/bad-scene"; then echo 'not json' >web/scene.json; fi
if test -e "$fixture/no-report"; then exit 0; fi
if "$review"; then
  echo "independent-findings" >REPORT.md
else
  echo "handoff by $name" >REPORT.md
  echo "$name" >>web/history.txt
fi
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
echo 'do not project this root file' >private.txt
echo 'const speed = 2' >web/control.js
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

# Providers are candidates, without implicit instructions or review privileges.
ai status | python3 -c '
import json,sys
steps = json.load(sys.stdin)["steps"]
assert sorted(s["provider"] for s in steps) == ["ChatGPT", "Claude", "Gemini"]
assert all(s["mode"] == "unassigned" and s["role"] == "" for s in steps)
'

# Pin the original workflow explicitly for serial handoff and retry tests.
classic=(--step gemini edit 'scene spec' --step chatgpt edit implement --step claude review test)
ai role gemini 'scene spec "日本語"'
ai plan preview --step gemini edit @saved | tail -1 | python3 -c '
import json,sys
assert json.load(sys.stdin)["steps"][0]["role"] == "scene spec \"日本語\""
'
[[ "$(ai plan preview)" != *"scene spec"* ]]
ai run 'preview' | grep 'PREVIEW' >/dev/null
test "$(field phase)" = idle
test ! -e "$root/log"
fail_ai run 'preview' --push
echo untouched >dirty
fail_ai run task "${classic[@]}" --live
test "$(cat dirty)" = untouched
rm dirty

touch "$root/fail" "$root/verify-remote"
fail_ai run 'task $(touch INJECTED)' "${classic[@]}" --live --push
test "$(field phase)" = failed
test "$(cat "$root/log")" = $'gemini\ncodex'
test "$(git branch --show-current)" = main
test -z "$(git status --porcelain)"
branch=$(field branch)
work=$(field worktree)
job=$(field id)
test "$work" != "$(field checkout)"
test ! -e "$work/INJECTED"
test "$(git --git-dir="$root/origin" rev-list --count "$branch")" = 2
fail_ai resume --live
rm "$root/fail"
ai resume --live --push
test "$(field phase)" = done
test "$(cat "$root/log")" = $'gemini\ncodex\ncodex\nclaude'
test "$(git --git-dir="$root/origin" rev-parse "$branch")" = "$(git rev-parse "$branch")"
test "$(git rev-list --count "main..$branch")" = 3
test "$(git show "$branch:web/history.txt")" = $'gemini\ncodex'
test "$(ai history "$job" gemini.md)" = 'handoff by gemini'
test "$(ai history "$job" chatgpt.md)" = 'handoff by codex'
test "$(ai history "$job" claude.md)" = 'independent-findings'
for note in gemini chatgpt claude; do
  git --git-dir="$root/origin" show "$branch:handoff/$job/$note.md" | cmp - ".carol/history/$job/$note.md"
done
test -z "$(git ls-tree -r "$branch" -- .carol REPORT.md REQUEST.txt)"
test ! -f web/history.txt
fail_ai resume --live --push
rm "$root/verify-remote"

# A rejected checkpoint push must retry the same commit, not the model.
printf '#!/bin/sh\nexit 1\n' >"$root/origin/hooks/pre-receive"
chmod +x "$root/origin/hooks/pre-receive"
fail_ai run task "${classic[@]}" --live --push
test "$(field phase)" = pushing
rm "$root/origin/hooks/pre-receive"
ai resume --live --push
test "$(wc -l <"$root/log")" = 7

touch "$root/no-report"
fail_ai run task "${classic[@]}" --live
test "$(field phase)" = failed
rm "$root/no-report"
touch "$root/outside"
fail_ai resume --live
test "$(git rev-list --count "main..$(field branch)")" = 0
rm "$root/outside"
ai abandon
touch "$root/bad-scene"
fail_ai run task "${classic[@]}" --live
test "$(field phase)" = failed
test "$(git rev-list --count "main..$(field branch)")" = 0
rm "$root/bad-scene"
ai abandon

# A manual handoff carries game files forward but does not reveal prior notes.
ai memory set vision 'vision-at-start'
ai run manual "${classic[@]}" --manual >"$root/manual"
test "$(field phase)" = manual
manual=$(field id)
branch=$(field branch)
art=$(field worktree)
ai memory set vision 'vision-for-next-job'
mkdir -p "$art/extensions"
printf 'a\0b' >"$art/extensions/asset.bin"
echo 'art-private-note' >"$art/REPORT.md"
ai resume --manual >"$root/manual"
code=$(field worktree)
test "$code" != "$art"
cmp "$art/extensions/asset.bin" "$code/extensions/asset.bin"
rm "$code/extensions/asset.bin"
echo 'implementation-private-note' >"$code/REPORT.md"
ai resume --manual >"$root/manual"
review=$(field worktree)
test "$review" != "$code"
test ! -e "$review/extensions/asset.bin"
prompt=$(ai prompt)
[[ "$prompt" == *vision-at-start* && "$prompt" != *vision-for-next-job* ]]
[[ "$prompt" != *private-note* ]]

# An independent review may only request history after recording its own findings.
echo 'Please disclose the art note' >"$review/REQUEST.txt"
fail_ai resume --manual
echo 'first-impression' >"$review/REPORT.md"
echo 'unauthorized' >"$review/web/extra.txt"
fail_ai resume --manual
test ! -e "$(field checkout)/web/extra.txt"
rm "$review/web/extra.txt"
ai resume --manual >"$root/manual"
test "$(field phase)" = waiting
test "$(ai request)" = 'Please disclose the art note'
fail_ai resume --live
fail_ai provide current ../gemini.md
fail_ai provide current task.txt
ai provide current gemini.md
fail_ai request
followup=$(field worktree)
test "$followup" != "$review"
prompt=$(ai prompt)
[[ "$prompt" == *first-impression* && "$prompt" == *art-private-note* ]]
[[ "$prompt" != *implementation-private-note* ]]
echo 'final-impression' >"$followup/REPORT.md"
cp "$followup/web/scene.json" "$root/original.json"
echo ' ' >>"$followup/web/scene.json"
fail_ai resume --manual
cp "$root/original.json" "$followup/web/scene.json"
ai resume --manual >"$root/manual"
test "$(field phase)" = done
test "$(git rev-list --count "main..$branch")" = 3
test "$(ai history "$manual" claude-review.md)" = first-impression
test "$(git show "$branch:handoff/$manual/claude.md")" = final-impression
test "$(ai history "$job" claude.md)" = independent-findings
test "$(wc -l <"$root/log")" = 10

# Other stages can ask without a report, and a denied request stays private.
ai run deny "${classic[@]}" --manual >"$root/manual"
echo 'request denied in test' >"$(field worktree)/REQUEST.txt"
ai resume --manual >"$root/manual"
test "$(field phase)" = waiting
test "$(ai request)" = 'request denied in test'
ai deny
fail_ai request
prompt=$(ai prompt)
[[ "$prompt" == *vision-for-next-job* && "$prompt" != *art-private-note* ]]
work=$(field worktree)
echo 'done' >"$work/REPORT.md"
ln -s "$root/project/private.txt" "$work/web/link"
fail_ai resume --manual
rm "$work/web/link"
echo 'private' >"$work/web/.env"
fail_ai resume --manual
rm "$work/web/.env"
ai resume --manual >"$root/manual"
test "$(git rev-list --count "main..$(field branch)")" = 1
ai abandon

# A scope permits exact files and complete subtrees. The running job keeps its
# scope even if the operator resets future jobs to the default during a stage.
for bad in / ../ web/../extensions/ web/../../foo /web/foo src/ .carol/ web/.git/config; do
  fail_ai scope gemini "$bad"
done
fail_ai scope nobody web/scene.json
ai scope gemini web/scene.json web/assets/
ai scope claude web/assets/
prompt=$(ai project gemini 'configure scope')
[[ "$prompt" == *web/scene.json* && "$prompt" == *web/assets/* ]]
ai run scoped "${classic[@]}" --manual --revise >"$root/manual"
art=$(field worktree)
branch=$(field branch)
checkout=$(field checkout)
ai scope gemini --reset
prompt=$(ai prompt)
[[ "$prompt" == *web/scene.json* && "$prompt" == *web/assets/* ]]
echo 'scoped art' >"$art/REPORT.md"
mkdir -p "$art/web/assets/level" "$art/web/assets-old"
echo 'tile' >"$art/web/assets/level/tile.txt"
sed '1s/^/ /' web/scene.json >"$art/web/scene.json"
echo 'bad asset' >"$art/web/assets-old/tile.txt"
fail_ai resume --manual
rm -r "$art/web/assets-old"
echo 'bad file' >"$art/web/scene.json.bak"
fail_ai resume --manual
rm "$art/web/scene.json.bak"
echo 'const speed = 3' >"$art/web/control.js"
fail_ai resume --manual
rm "$art/web/control.js"
fail_ai resume --manual
test "$(git rev-list --count "main..$branch")" = 0
test -z "$(git -C "$checkout" status --porcelain)"
cmp web/control.js "$checkout/web/control.js"
cmp web/scene.json "$checkout/web/scene.json"
cp web/control.js "$art/web/control.js"
ai resume --manual >"$root/manual"
code=$(field worktree)
cmp "$art/web/scene.json" "$code/web/scene.json"
test "$(cat "$code/web/assets/level/tile.txt")" = tile
echo 'const speed = 4' >"$code/web/control.js"
echo 'changed controls' >"$code/REPORT.md"
ai resume --manual >"$root/manual"

# Even a matching scope cannot enable edits during Claude's first pass.
review=$(field worktree)
echo 'inspect tiles' >"$review/REPORT.md"
echo 'premature' >"$review/web/assets/tile.txt"
fail_ai resume --manual
rm "$review/web/assets/tile.txt"
ai resume --manual >"$root/manual"
revise=$(field worktree)
test "$review" != "$revise"
echo 'revised tiles' >"$revise/REPORT.md"
echo 'final' >"$revise/web/assets/tile.txt"
echo 'unrelated' >"$revise/web/new.js"
fail_ai resume --manual
rm "$revise/web/new.js"
ai resume --manual >"$root/manual"
test "$(field phase)" = done
test "$(git show "$branch:web/assets/tile.txt")" = final
test "$(git show "$branch:web/control.js")" = 'const speed = 4'
ai scope claude --reset

# The optional fourth invocation sees its own review and may edit the game.
touch "$root/revise"
ai run task "${classic[@]}" --live --revise
test "$(field phase)" = done
branch=$(field branch)
job=$(field id)
test "$(tail -n 4 "$root/log")" = $'gemini\ncodex\nclaude\nclaude'
test "$(git rev-list --count "main..$branch")" = 3
test "$(git show "$branch:handoff/$job/claude-review.md")" = independent-findings
test "$(git show "$branch:handoff/$job/claude.md")" = 'handoff by claude'
test "$(git show "$branch:web/history.txt")" = $'gemini\ncodex\nclaude'

# A prior job's note can be released to just one stage. A rejected commit
# leaves the central checkout clean and the corrected report gets a revision.
ai run retry "${classic[@]}" --manual >"$root/manual"
next=$(field id)
work=$(field worktree)
echo "Which asset?" >"$work/REQUEST.txt"
ai resume --manual >"$root/manual"
ai provide "$manual" gemini.md
prompt=$(ai prompt)
[[ "$prompt" == *art-private-note* && "$prompt" != *implementation-private-note* ]]
printf 'draft  \n' >"$work/REPORT.md"
echo 'tile' >"$work/web/new.txt"
fail_ai resume --manual
test -z "$(git -C "$(field checkout)" status --porcelain)"
test ! -f "$(field checkout)/web/new.txt"
echo 'clean' >"$work/REPORT.md"
ai resume --manual >"$root/manual"
test "$(ai history "$next" gemini.md.rev-1)" = 'draft  '
test "$(ai history "$next" gemini.md)" = clean
test "$(cat "$(field worktree)/web/new.txt")" = tile
[[ "$(ai prompt)" != *art-private-note* ]]
ai abandon

# Switch to a mock that checks the assigned work, independent of provider order.
cat >"$root/bin/provider" <<'DYNAMIC'
#!/usr/bin/env bash
set -eu
name=${0##*/}
prompt=${!#}
test ! -e PLAN.txt
test ! -e handoff
test ! -e REPORT.md
if [[ "$prompt" == *PLAN.txt* ]]; then
  echo "$name:planning" >>"$fixture/calls"
  [[ "$prompt" == *common-contract* ]]
  [[ "$prompt" != *private-* && "$prompt" != *old-judgment* ]]
  cp "$fixture/plan" PLAN.txt
  exit 0
fi
echo "$name" >>"$fixture/calls"
[[ "$prompt" == *REPORT.md* ]]
if test -e "$fixture/stop"; then
  echo 'unfinished' >web/partial.txt
  exit 9
fi
case "$name" in
  claude)
    [[ "$prompt" == *visual-design* && "$prompt" == *private-claude* ]]
    [[ "$prompt" != *private-gemini* && "$prompt" != *level-review* ]]
    echo 'art' >web/changes.txt
    echo 'artist-finding' >REPORT.md
    ;;
  gemini)
    [[ "$prompt" == *level-review* && "$prompt" == *private-gemini* ]]
    [[ "$prompt" != *private-claude* && "$prompt" != *artist-finding* ]]
    test "$(cat web/changes.txt)" = art
    if [[ "$prompt" == *review-finding* ]]; then
      [[ "$prompt" == *old-judgment* ]]
      echo 'fix' >>web/changes.txt
      echo 'fixed-finding' >REPORT.md
    else
      [[ "$prompt" != *old-judgment* ]]
      echo 'review-finding' >REPORT.md
    fi
    ;;
  codex)
    [[ "$prompt" == *implement-game* && "$prompt" == *private-codex* ]]
    [[ "$prompt" != *review-finding* && "$prompt" != *fixed-finding* ]]
    echo 'controls' >>web/changes.txt
    echo 'controls-finding' >REPORT.md
    ;;
  *) exit 1;;
esac
DYNAMIC
: >"$root/calls"
ai memory set interfaces common-contract
ai memory add decision all old-judgment >/dev/null
ai memory add task gemini private-gemini >/dev/null
ai memory add task chatgpt private-codex >/dev/null
ai memory add task claude private-claude >/dev/null

# No model calls without assignment. Reject invalid steps before starting a job.
fail_ai run clash --live --lead claude --step gemini edit level
fail_ai run duplicate --live --step gemini edit first --step gemini review second
fail_ai run bad-mode --live --step gemini deploy release
ai run flexible --live >"$root/manual"
test "$(field phase)" = unassigned
test -z "$(field worktree)"
fail_ai assign other edit test
fail_ai assign claude deploy release
test ! -s "$root/calls"
ai assign chatgpt review '先に動作を調べる' >"$root/manual"
test "$(field phase)" = manual
work=$(field worktree)
prompt=$(ai prompt)
[[ "$prompt" == *先に動作を調べる* && "$prompt" == *private-codex* && "$prompt" != *old-judgment* ]]
echo 'first-impression' >"$work/REPORT.md"
echo 'changed' >"$work/web/control.js"
fail_ai resume --manual
cp web/control.js "$work/web/control.js"
ai resume --manual >"$root/manual"
test "$(field phase)" = unassigned
fail_ai assign chatgpt edit again
ai assign gemini review inspect >"$root/manual"
echo 'reason?' >"$(field worktree)/REQUEST.txt"
echo 'second-impression' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field phase)" = waiting
ai provide current chatgpt.md
prompt=$(ai prompt)
[[ "$prompt" == *first-impression* && "$prompt" == *second-impression* ]]
echo 'checked' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
ai assign claude edit '照明調整' >"$root/manual"
prompt=$(ai prompt)
[[ "$prompt" == *照明調整* && "$prompt" != *first-impression* && "$prompt" != *second-impression* ]]
echo 'done' >"$(field worktree)/REPORT.md"
echo 'lights' >"$(field worktree)/web/lights.txt"
ai resume --manual >"$root/manual"
test "$(field phase)" = done
test "$(git show "$(field branch):web/lights.txt")" = lights
test ! -s "$root/calls"

# Failed work remains available for inspection but must not follow a replacement.
touch "$root/stop"
fail_ai run replace --live --step gemini edit first --step claude review stale
rm "$root/stop"
test "$(field phase)" = failed
old=$(field worktree)
ai assign claude edit 'new role' >"$root/manual"
test "$old" != "$(field worktree)"
test ! -e "$(field worktree)/web/partial.txt"
test -n "$(find .carol -name partial.txt -type f -print -quit)"
[[ "$(ai prompt)" == *"new role"* && "$(ai prompt)" != *stale* ]]
ai assign chatgpt edit replacement >"$root/manual"
echo 'ok' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field phase)" = unassigned
ai abandon

# Moving the second provider ahead must not bring a later review forward.
ai run reorder --manual "${classic[@]}" >"$root/manual"
ai assign chatgpt edit 'first' >"$root/manual"
echo 'done' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field phase)" = unassigned
ai status | python3 -c '
import json,sys
steps = json.load(sys.stdin)["steps"]
assert [(s["provider"], s["mode"], s["role"]) for s in steps] == [
    ("ChatGPT", "edit", "first"), ("Gemini", "unassigned", ""), ("Claude", "review", "test")]
'
ai abandon

# A lead may suggest an order, including a reviewer in the middle, but has no
# authority to advance into the first assignment or alter the game snapshot.
: >"$root/calls"
printf 'claude edit visual-design\ngemini review level-review\nchatgpt edit implement-game\n' >"$root/plan"
ai run delegated --live --lead chatgpt --revise --pause >"$root/manual"
test "$(field phase)" = proposed
test "$(cat "$root/calls")" = codex:planning
[[ "$(ai proposal)" == *visual-design* ]]
echo 'gemini edit overwritten' >"$(field worktree)/PLAN.txt"
[[ "$(ai proposal)" == *visual-design* ]]
test "$(git rev-list --count "main..$(field branch)")" = 0
fail_ai resume --live
ai approve >"$root/manual"
test "$(field phase)" = manual
test "$(cat "$root/calls")" = codex:planning
ai status | python3 -c '
import json,sys
steps = json.load(sys.stdin)["steps"]
assert [(s["provider"], s["mode"]) for s in steps] == [
    ("Claude", "edit"), ("Gemini", "review"), ("ChatGPT", "edit")]
'
ai resume --live >"$root/manual"
test "$(field phase)" = manual
test "$(cat "$root/calls")" = $'codex:planning\nclaude'
ai resume --live >"$root/manual"
test "$(field phase)" = manual
test "$(cat "$root/calls")" = $'codex:planning\nclaude\ngemini\ngemini'
ai resume --live >"$root/manual"
test "$(field phase)" = done
test "$(tail -1 "$root/calls")" = codex
job=$(field id)
branch=$(field branch)
test "$(git rev-list --count "main..$branch")" = 3
test "$(git show "$branch:web/changes.txt")" = $'art\nfix\ncontrols'
test "$(git show "$branch:handoff/$job/gemini-review.md")" = review-finding
test "$(git show "$branch:handoff/$job/gemini.md")" = fixed-finding
test -z "$(git ls-tree -r "$branch" -- PLAN.txt .carol)"

# A partial proposal may be rejected in favor of an operator assignment.
ai run choose --manual --lead claude >"$root/manual"
test "$(field phase)" = planning
work=$(field worktree)
echo 'gemini edit ignored' >"$work/PLAN.txt"
echo 'forbidden' >"$work/web/illegal.txt"
fail_ai resume --manual
test ! -e "$(field checkout)/web/illegal.txt"
ai abandon
ai run choose --manual --lead claude >"$root/manual"
echo 'gemini edit ignored' >"$(field worktree)/PLAN.txt"
ai resume --manual >"$root/manual"
test "$(field phase)" = proposed
ai assign chatgpt edit 'new task' >"$root/manual"
[[ "$(ai prompt)" == *"new task"* && "$(ai prompt)" != *ignored* ]]
fail_ai approve
ai abandon

# A plan cannot grant unsupported powers or claim the same provider twice.
for invalid in 'gemini deploy release' 'other edit unknown' 'gemini edit @saved' $'claude edit x\nclaude review y'; do
  ai run invalid --manual --lead gemini >"$root/manual"
  echo "$invalid" >"$(field worktree)/PLAN.txt"
  fail_ai resume --manual
  fail_ai approve
  test "$(git rev-list --count "main..$(field branch)")" = 0
  ai abandon
done

# Solo start, operator-selected evidence, and a handoff that appends to the
# same job without ever invoking a live model.
fail_ai handoff gemini edit lost
fail_ai run clash --agent claude --manual --stages 2
fail_ai run clash --agent claude --manual --step gemini edit clash
ai run solo --manual --agent claude >"$root/manual"
test "$(field stages)" = 1
echo 'solo' >"$(field worktree)/REPORT.md"
echo 'change' >"$(field worktree)/web/solo.txt"
ai resume --manual >"$root/manual"
test "$(field phase)" = done
job=$(field id)
branch=$(field branch)
[[ "$(ai history "$job" claude.changes.txt)" == *web/solo.txt* ]]
echo '[]' >"$root/evidence"
fail_ai evidence "$root/evidence"
echo '{"capture":"example.png","note":"private-evidence"}' >"$root/evidence"
ai evidence "$root/evidence"
echo 'mutated' >"$root/evidence"
ai handoff gemini review 'inspect change' >"$root/manual"
test "$(field phase)" = manual
test "$(field stages)" = 2
[[ "$(ai prompt)" == *private-evidence* ]]
[[ "$(ai status)" != *private-evidence* ]]
test -f "$(field worktree)/web/solo.txt"
echo 'observed' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field evidenceAttached)" = False
ai handoff claude edit 'refine' >"$root/manual"
[[ "$(ai prompt)" != *private-evidence* ]]
test "$(field stage)" = 3-claude
test ! -f "$(field worktree)/REPORT.md"
echo 'refined' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field phase)" = done
test "$(git rev-list --count "main..$branch")" = 3
test "$(git show "$branch:handoff/$job/claude.md")" = solo
test "$(git show "$branch:handoff/$job/3-claude.md")" = refined
test -z "$(git grep private-evidence "$branch" || :)"

# Repeats are opt-in for predefined jobs and optional for the lead.
ai run repeat --manual --repeat --step gemini edit one --step claude review two \
    --step gemini edit three --step gemini review four >"$root/manual"
test "$(field stages)" = 4
for expected in gemini claude 3-gemini 4-gemini; do
  test "$(field stage)" = "$expected"
  echo "$expected" >"$(field worktree)/REPORT.md"
  ai resume --manual >"$root/manual"
done
test "$(field phase)" = done
ai run lead --manual --repeat --lead claude --stages 2 >"$root/manual"
fail_ai evidence "$root/evidence"
job=$(field id)
printf 'gemini edit design\ngemini review revise\n' >"$(field worktree)/PLAN.txt"
ai resume --manual >"$root/manual"
ai approve >"$root/manual"
echo '{"test":"evidence-secret"}' >"$root/evidence"
ai evidence "$root/evidence"
[[ "$(ai prompt)" == *evidence-secret* ]]
[[ "$(ai history "$job" gemini.prompt.txt)" == *evidence-secret* ]]
ai evidence --clear
[[ "$(ai history "$job" gemini.prompt.txt)" != *evidence-secret* ]]
[[ "$(ai prompt)" != *evidence-secret* ]]
ai evidence "$root/evidence"
ai handoff chatgpt review alternate >"$root/manual"
[[ "$(ai prompt)" != *evidence-secret* ]]
ai abandon

# HTTP repeats respect frozen scopes, independent review and the committed
# branch's active scene even if the operator changes their own checkout.
ai provider add tester ollama demo:1b --base http://127.0.0.1:4321
ai scope tester web/assets/
ai run limited --local-only --manual --repeat --step tester edit one --step tester review two >"$root/manual"
job=$(field id)
echo '{}' > web/world.json
ai evidence "$root/evidence"
[[ "$(ai prompt)" == *evidence-secret* && "$(ai prompt)" == *"Read only"* ]]
[[ "$(ai history "$job" tester.prompt.txt)" == *evidence-secret* ]]
rm web/world.json
view=$(field worktree)
echo ' ' >>"$view/web/scene.json"
echo 'ready' >"$view/REPORT.md"
fail_ai resume --manual
cp web/scene.json "$view/web/scene.json"
ai resume --manual >"$root/manual"
test "$(field stage)" = 2-tester
[[ "$(ai prompt)" != *evidence-secret* ]]
fail_ai handoff claude edit switch
view=$(field worktree)
echo 'review' >"$view/REPORT.md"
echo ' ' >>"$view/web/scene.json"
fail_ai resume --manual
cp web/scene.json "$view/web/scene.json"
ai resume --manual >"$root/manual"
ai evidence "$root/evidence"
ai handoff tester edit append >"$root/manual"
[[ "$(ai prompt)" == *evidence-secret* && "$(ai prompt)" == *"Read only"* ]]
ai abandon
ai provider remove tester

# New profiles may enter an existing job by explicit assignment. Re-sorting
# must never rebind a prior slot or someone else's frozen edit permissions.
ai provider add zed ollama demo:1b --base http://127.0.0.1:4321
ai scope zed web/assets/
ai memory add task zed private-zed
ai run expand --manual --stages 2 --step zed edit first >"$root/manual"
job=$(field id)
echo 'zed work' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field phase)" = unassigned
ai scope zed --reset
ai provider add alpha openai-local demo --base http://127.0.0.1:4321/v1
ai memory add task alpha alpha-task
ai memory add decision alpha alpha-private
ai scope alpha web/scene.json
ai evidence "$root/evidence"
ai assign alpha review 'late review' >"$root/manual"
[[ "$(ai prompt)" == *alpha-task* && "$(ai prompt)" != *alpha-private* ]]
[[ "$(ai prompt)" == *evidence-secret* && "$(ai prompt)" != *private-zed* ]]
ai status | python3 -c '
import json,sys
j=json.load(sys.stdin)
assert [(s["provider"],s["scope"]) for s in j["steps"]] == [("zed",["web/assets/"]),("alpha",["web/scene.json"])]
'
echo 'check' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
test "$(field phase)" = done
ai provider remove zed
ai provider add zed ollama changed-model --base http://127.0.0.1:4321
ai provider add beta ollama demo --base http://127.0.0.1:4321
ai evidence "$root/evidence"
ai handoff beta edit third >"$root/manual"
[[ "$(ai prompt)" == *evidence-secret* && "$(ai prompt)" != *alpha-private* ]]
echo 'third work' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
ai handoff zed edit frozen >"$root/manual"
[[ "$(ai prompt)" == *"Read only"* ]]
fail_ai resume --live
grep -q 'profile changed' "$root/output"
ai abandon

# Only the operator may enroll new planning candidates. The lead and queued
# stages retain their identities across enrollments, including local-only jobs.
ai run plan-now --local-only --manual --lead zed --stages 2 >"$root/manual"
ai provider add aardvark ollama demo --base http://127.0.0.1:4321
ai provider add hosted openai demo
fail_ai enroll hosted
fail_ai assign hosted review blocked
fail_ai handoff hosted review blocked
echo 'aardvark edit new task' >"$(field worktree)/PLAN.txt"
fail_ai resume --manual
ai enroll aardvark
test "$(field lead)" = zed
[[ "$(ai prompt)" == *aardvark* && "$(ai prompt)" != *private-zed* ]]
ai resume --manual >"$root/manual"
ai approve >"$root/manual"
test "$(field stage)" = aardvark
echo 'task completed' >"$(field worktree)/REPORT.md"
ai resume --manual >"$root/manual"
ai assign zed review 'task result' >"$root/manual"
test "$(field stage)" = zed
ai abandon
for alias in alpha beta zed aardvark hosted; do ai provider remove "$alias"; done

# A legacy job remains discoverable and can be abandoned without losing edits.
mkdir .carol/ai-101
echo 'unfinished' >.carol/ai-101/pending.txt
printf '101 %s 1 manual 0\n"task"\n"art"\n"code"\n"review"\n' "$(git rev-parse HEAD)" >.carol/ai-job
test "$(field legacy)" = True
test "$(field worktree)" = .carol/ai-101
fail_ai resume --manual
fail_ai run replacement "${classic[@]}" --manual
test "$(field phase)" = manual
ai abandon
test "$(field phase)" = abandoned
test "$(cat .carol/ai-101/pending.txt)" = unfinished
test -z "$(git status --porcelain)"
echo 'Carol AI: dynamic assignments, planning, serial handoff, retry, push, scope and review passed.'
