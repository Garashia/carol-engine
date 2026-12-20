#!/usr/bin/env bash
# Exercises real git commits and fast-forward pushes to an isolated local bare repo.
# The two CLI shims prevent any request to GitHub.
set -euo pipefail
carol="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
tmp=$(mktemp -d "$PWD/.publish-test-XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export TMPDIR="$tmp" MOCK_HOME="$tmp" REAL_GIT="$(command -v git)"
export GIT_ALLOW_PROTOCOL=file GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=Test GIT_AUTHOR_EMAIL=test@example.org
export GIT_COMMITTER_NAME=Test GIT_COMMITTER_EMAIL=test@example.org
mkdir "$tmp/bin" "$tmp/game"
cp -R web "$tmp/game/"
cd "$tmp/game"
echo 'never send' > .env
export PATH="$tmp/bin:$PATH"
cat > "$tmp/bin/gh" <<'GH'
#!/usr/bin/env bash
set -eu
echo "$*" >> "$MOCK_HOME/calls"
case "$*" in
  "repo create Player/game --public")
    ! test -d "$MOCK_HOME/remote" || exit 1
    "$REAL_GIT" init -q --bare --initial-branch=main "$MOCK_HOME/remote";;
  "api repos/Player/game/pages -X POST -f source[branch]=main -f source[path]=/ --jq .html_url")
    if test -f "$MOCK_HOME/fail-pages"; then exit 1; fi
    touch "$MOCK_HOME/pages"
    echo 'https://player.github.io/game/';;
  "api repos/Player/game/pages --jq "*)
    test -f "$MOCK_HOME/pages"
    echo 'https://player.github.io/game/';;
  "api repos/Player/game --jq "*)
    p=false; if test -f "$MOCK_HOME/pages"; then p=true; fi
    printf 'Player/game\t%s\t%s\n' "${VISIBILITY:-public}" "$p";;
  *) echo "Unexpected gh call" >&2; exit 1;;
esac
GH
cat > "$tmp/bin/git" <<'GIT'
#!/usr/bin/env bash
set -eu
args=()
for arg; do
  case "$arg" in
    https://github.com/Player/game.git) arg="$MOCK_HOME/remote";;
    http*://*|-f*orce*|--force*|+*) exit 1;;
  esac
  args+=("$arg")
done
exec "$REAL_GIT" "${args[@]}"
GIT
chmod +x "$tmp/bin/gh" "$tmp/bin/git"
publish() { "$carol" publish Player/game "$@"; }
fail() { if "$@" > "$tmp/failure-log" 2>&1; then echo "unexpected success: $*" >&2; exit 1; fi; }
remote() { "$REAL_GIT" --git-dir="$tmp/remote" "$@"; }

publish > "$tmp/list"
grep -Fq 'DRY RUN' "$tmp/list"
fail publish --update
fail "$carol" publish 'Player/$(touch PWN)' --public
fail "$carol" publish 'Player/Player.github.io' --public
fail "$carol" publish 'Player/../foo' --public
test ! -e PWN && test ! -e "$tmp/calls"

# A Pages permission failure occurs *after* publication. No need for force-push to retry.
touch "$tmp/fail-pages"
fail publish --public
rm "$tmp/fail-pages"
remote ls-tree -r --name-only main > "$tmp/names"
grep -Fxq .carol-pages "$tmp/names"
grep -Fxq .nojekyll "$tmp/names"
grep -Fxq index.html "$tmp/names"
if grep -Eq 'editor|\.env|\.cpp' "$tmp/names"; then exit 1; fi
publish --public --update > "$tmp/site"
grep -Fq 'https://player.github.io/game/' "$tmp/site"
test "$(remote rev-list --count main)" = 1
fail publish --public
echo '// change' >> web/game.js
export VISIBILITY=private
fail publish --public --update
unset VISIBILITY
publish --public --update > "$tmp/site"
test "$(remote rev-list --count main)" = 2
remote show main:game.js > "$tmp/published-game"
grep -Fxq '// change' "$tmp/published-game"
test ! -e .git

# A user edit outside Carol must be preserved.
"$REAL_GIT" clone -q "$tmp/remote" "$tmp/other"
echo hand-edited > "$tmp/other/notes.md"
"$REAL_GIT" -C "$tmp/other" add notes.md
"$REAL_GIT" -C "$tmp/other" commit -q -m 'manual edit'
"$REAL_GIT" -C "$tmp/other" push -q origin main
fail publish --public --update
grep -Fq 'edited outside Carol' "$tmp/failure-log"
test "$(remote show main:notes.md)" = hand-edited
echo "publish: dry run, create, retry, update and refusal checks passed (offline)"
