#!/usr/bin/env bash
set -euo pipefail
bin=${1:-./carol}
bin="$(cd "$(dirname "$bin")" && pwd)/$(basename "$bin")"
project=$(pwd)
tmp=$(mktemp -d "$project/.ext-test.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
cp -R examples "$tmp/"
mkdir -p "$tmp/web/plugins"
cp web/extensions.js "$tmp/web/extensions.mjs"
cd "$tmp"
export TMPDIR="$tmp"
printf '[]\n' >web/plugins/manifest.json
[ -z "$("$bin" ext list)" ]
"$bin" ext run python examples/python/palette.py --steps 3 >palette.json
python3 -c 'import json; assert json.load(open("palette.json")) == [[32,29,86,255],[144,113,98,255],[255,197,111,255]]'
printf '%s\n' 'import sys; print(sys.argv[1])' >'space file.py'
[ "$("$bin" ext run python 'space file.py' '; touch caught')" = '; touch caught' ]
[ ! -f caught ]
if go version 2>/dev/null | grep -q 'go version go'; then
    printf '%s' '{"name":"Test","entities":[{"id":"a","type":"player","w":1,"h":1},{"id":"b","type":"goal","w":2,"h":2}]}' >scene.json
    "$bin" ext run go examples/go/check.go scene.json | grep -q '2 entities'
else
    echo 'SKIP Go (Go compiler unavailable)'
fi
if "$bin" ext build lua examples/lua/moon.lua >/dev/null 2>&1; then exit 1; fi
# A packaging fixture only. Never evaluate this dummy runtime.
printf '%s\n' '// packaging fixture' > local.js
"$bin" ext build lua examples/lua/moon.lua local.js
"$bin" ext build lua examples/lua/moon.lua
[ "$("$bin" ext list)" = 'moon.lua' ]
cmp examples/lua/moon.lua web/plugins/moon.lua
cmp local.js web/plugins/fengari-web.js
"$bin" ext check
rm web/plugins/fengari-web.js
if "$bin" ext check >/dev/null 2>&1; then exit 1; fi
"$bin" ext remove moon.lua
[ ! -e web/plugins/moon.lua ]
if command -v lua >/dev/null; then
    lua -e 'local t = dofile("examples/lua/moon.lua"); local f={player={jump=100}}; t(f, 0.01); assert(math.abs(f.player.jump - 115) < 0.0001)'
fi

# Tiny module implementing carol_set(4, carol_get(4) + dt) with env imports.
python3 - <<'PY'
import base64, pathlib
pathlib.Path('boost.wasm').write_bytes(base64.b64decode(
    "AGFzbQEAAAABDwNgAX8BfGACf3wAYAF8AAIhAgNlbnYJY2Fyb2xfZ2V0AAADZW52CWNhcm9sX3NldAABAwIBAgcOAQpjYXJvbF90aWNrAAIKDwENAEEEQQQQACAAoBABCw=="))
PY
"$bin" ext build wasm boost.wasm
printf 'bad' >boost.wasm
if "$bin" ext build wasm boost.wasm >/dev/null 2>&1; then exit 1; fi
[ "$("$bin" ext list)" = 'boost.wasm' ]
"$bin" ext check
mv web/plugins/boost.wasm web/plugins/elsewhere.wasm
if "$bin" ext check >/dev/null 2>&1; then exit 1; fi
mv web/plugins/elsewhere.wasm web/plugins/boost.wasm
if command -v clang++ >/dev/null && command -v wasm-ld >/dev/null &&
   clang++ --print-targets | grep -q 'wasm32'; then
    "$bin" ext build cpp examples/cpp/dash.cpp
else
    echo 'SKIP C++ to Wasm (clang++ with Wasm target and wasm-ld required)'
fi
if command -v rustc >/dev/null &&
   [ -d "$(rustc --print target-libdir --target wasm32-unknown-unknown)" ]; then
    "$bin" ext build rust examples/rust/feather.rs
else
    echo 'SKIP Rust to Wasm (rustc with wasm32-unknown-unknown required)'
fi
if command -v node >/dev/null; then
node --input-type=module <<'JS'
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {loadExtensions} from './web/extensions.mjs';
globalThis.fetch = async url => {
    const data = await readFile(url);
    return {ok: true, json: () => JSON.parse(data), arrayBuffer: () => data};
};
const names = JSON.parse(await readFile('web/plugins/manifest.json'));
const hooks = await loadExtensions();
assert.equal(names.length, hooks.length);
const state = {player:{speed: 9, vy: 2}, score: 1, gravity: 100};
for (const tick of hooks) tick(state, 0.5);
assert.equal(state.player.speed, names.includes('dash.wasm') ? 11.875 : 9.5);
assert.equal(state.gravity, names.includes('feather.wasm') ? 70 : 100);
JS
else
    echo 'SKIP JS/Wasm integration (Node required)'
fi
printf '["../../other.lua"]\n' >web/plugins/manifest.json
if "$bin" ext remove '../../other.lua' >/dev/null 2>&1; then exit 1; fi
echo 'Extension checks passed'
