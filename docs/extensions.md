# Game extensions and development tools

**English** · [日本語](ja/extensions.md)

[Manual](README.md) · [Extension commands](cli.md#extensions) · [Export and publish](publish.md)

Extend the running game with C++17 or Rust compiled to WebAssembly, or write an extension in Lua. Run Python or Go on your development machine to generate assets and check files. The standard game works without extensions. Run all commands below from the project root.

## Game extensions

| Language | Command | Effect |
| --- | --- | --- |
| [C++](../examples/cpp/dash.cpp) | `./carol ext build cpp examples/cpp/dash.cpp` | Increases running speed by 25% once the player has at least one crystal |
| [Rust](../examples/rust/feather.rs) | `./carol ext build rust examples/rust/feather.rs` | Reduces gravity to 70% of its normal value while falling |
| [Lua](../examples/lua/moon.lua) | `./carol ext build lua examples/lua/moon.lua` | Increases jump speed by 15% |

After building an extension, reload the browser to see its effects in both the editor preview and the standalone game. Run `./carol ext list` to check the load order. A command such as `./carol ext remove dash.wasm` removes the registration and generated file, leaving the original source intact.

### Compilers and dependencies

- **C++** requires `clang++` with wasm32 support and `wasm-ld`. The bundled build uses a single source file with `-nostdlib`, exceptions disabled, and RTTI disabled.
- **Rust** requires `rustc` and the `wasm32-unknown-unknown` target. With [rustup](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html), run `rustup target add wasm32-unknown-unknown`. Carol builds a single file as a Rust 2021 `cdylib`.
- **Prebuilt WebAssembly** modules can be registered with `./carol ext build wasm path/to/example.wasm`. Carol checks only the header at build time. The browser checks compatibility, including exported functions, when loading the module.
- **Lua** uses [Fengari Web](https://github.com/fengari-lua/fengari-web). Get a trusted copy and install it locally using either method below. Include the license notices for the runtime and its dependencies when distributing your game.

```sh
# Option 1. Install with npm. Carol copies the runtime from node_modules/fengari-web/dist/fengari-web.js.
npm install --no-save --ignore-scripts fengari-web@0.1.4
./carol ext build lua examples/lua/moon.lua

# Option 2. Pass the path to the browser build directly.
./carol ext build lua examples/lua/moon.lua /path/to/fengari-web.js
```

Carol does not contact a CDN at runtime. Lua extensions share `web/plugins/fengari-web.js`. The file remains when you remove a Lua extension. Supply the JavaScript path again at build time to replace it.

## Extension API

At each fixed time step, the game calls extensions in registration order just before the physics update. To try the C++ or Rust ABI below, copy one of the examples and edit it.

| Direction | ABI |
| --- | --- |
| Called by the game | `carol_tick(dt: f64) -> void`, where `dt` is in seconds |
| Read by the extension | `env.carol_get(index: i32) -> f64` |
| Written by the extension | `env.carol_set(index: i32, value: f64) -> void` |

| Index | Fields | Access |
| --- | --- | --- |
| 0, 1 | Player position `x`, `y` in pixels | Read and write |
| 2, 3 | Horizontal and vertical velocity `vx`, `vy` in pixels per second | Read and write |
| 4, 5, 6 | Speed limit, jump speed, gravity | Read and write. These reset to their base values at the start of each step |
| 7, 8, 9 | Grounded (0/1), horizontal input, jump input (0/1) | Read only |
| 10, 11 | Elapsed time in seconds, score | Read only |

Lua files return a function in the form `return function(frame, dt) ... end`. On `frame.player` you can access `x`, `y`, `vx`, `vy`, `speed`, `jump`, and `grounded`. You also have access to `frame.gravity`, `frame.input.x`, `frame.input.jump`, `frame.time`, `frame.score`, and `frame.entities`. Because Fengari uses JavaScript interop, the first entity is `frame.entities[0]`.

`web/plugins/manifest.json` contains a JSON array of enabled `.wasm` and `.lua` filenames. You can reorder it by hand. Each filename stem must contain 1–64 ASCII letters, digits, hyphens, or underscores and start with a letter or digit. Rebuilding the same name overwrites the previous file while preserving its position. Give C++ and Rust modules different names.

The published game needs the generated files. Keep `web/plugins/` with your project when moving to a machine where you won't rebuild the extensions.

## Development tools

The [Python palette generator](../examples/python/palette.py) and [Go scene checker](../examples/go/check.go) run on your development machine.

```sh
# Write a four-step gradient as RGBA values in JSON.
./carol ext run python examples/python/palette.py --steps 4 > palette.json

# Check for duplicate IDs, invalid dimensions, and incorrect player or goal counts.
./carol ext run go examples/go/check.go web/scene.json
```

Use Python 3 or Go 1.16 or later. Carol passes trailing arguments directly to the script.

Development tools run with your user permissions. Game extensions run in the same page as the game, and Lua can access JavaScript. Review the source and dependencies before running them.
