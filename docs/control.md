# Play, measure and hand off

[日本語](ja/control.md) · [Serial jobs](pipeline.md) · [3D modules](world-modules.md) · [Blender generators](generator.md)

The CLI and the stdio MCP server share [one action table](../tools/actions.cjs). Run from a trusted project root. The CLI is C++17. The browser controller uses Node.js 22+ and Playwright. No AI subscription is needed to test a game.

## Start with a local run

```sh
make
npm install --no-save --no-package-lock playwright three@0.160.0
npx playwright install chromium
./carol capabilities --json
./carol validate --all
./carol test examples/walk2d.json
```

For the 3D template, run `./carol world init` once or start in a project created with `./carol new ../demo --3d`. Run make and install the browser packages in that project. The test controller uses the matching local Three.js package if installed, otherwise the stock player requests jsDelivr. Set CAROL_CHROMIUM to the absolute path of a compatible Chromium executable to select an existing browser.

```sh
./carol schema camera
./carol references watch
./carol source passes
./carol simulate examples/walk3d.json --name smoke
./carol benchmark examples/walk3d.json --frames 60 --name before
# Edit a module or the scene here.
./carol benchmark examples/walk3d.json --frames 60 --name after --baseline before
```

Choose fresh run IDs. Each run stores plan.json, PNGs and report.json under .carol/runs/ID. The report includes the Git revision when available (uncommitted edits are not a commit), viewport, assertions, errors and measurements. Tests exit 1 on a failed assertion, browser console error or runtime failure. Validation checks the project and parses the active stock JS modules. Use a browser run to check rendering and GLSL.

- A plan uses an ordered steps array. Input types are press (code and frames), key (code and down), look (dx, dy), stick (x, z), click (id, plus down for sprint), reset and step (frames). Capture uses `{"type":"capture"}`. An assertion selects a state section, dotted path, optional eq/gt/lt/gte/lte operator and scalar value. See [walk3d](../examples/walk3d.json).
- Simulation advances at 60 Hz. 2D performs two physics ticks per step. After the steps, frames controls the additional frames to simulate (1–3600) or measure (1–600). Benchmark warms up, then times those frames with requestAnimationFrame. For moving measurements, leave a key down during the sampling window. Baselines require identical plans, viewports and engine mode. Use the same machine and browser. Positive deltaMs means slower. Draw counts and CPU submission time in 3D differ from GPU timings.
- The mobile profile selects 390×844 and touch emulation. Desktop is 1024×640. Neither emulates a device GPU. Keep real device testing for performance decisions.

## Live browser control

Run `./carol play --headless --profile mobile` in the foreground. In a second terminal in the same directory, try the following in 3D.

```sh
./carol inspect camera
./carol input press W --duration 0.5s
./carol input look 80 -10
./carol input click cam1
./carol input step 1
./carol inspect collisions
./carol inspect lod
./carol inspect ui
./carol profile frame
./carol capture screenshot
./carol stop
```

Omit --headless for interactive real-time play. Manual stepping requires headless mode. The controller listens on loopback with a private per-launch key in .carol/player.json. Keep .carol private. Canvas supports keyboard input, button clicks, player, camera and UI inspection. 3D adds sticks, mouse look, contacts, LOD, frame stats and per-ID inspection. The stock game loop must be present. Unrelated games need an adapter.

## One agent first, then a second opinion

In a clean committed Git project with configured providers, --live calls a real provider. Use --manual for local handoffs. Run the browser check from the original project, keeping generated evidence outside the assigned game files.

```sh
./carol ai run "Adjust the chase camera" --agent claude --live
./carol simulate examples/walk3d.json --target checkout --name chase
# Review the local JSON before attaching it.
./carol ai evidence .carol/runs/chase/report.json
./carol ai handoff chatgpt review "Check near-wall behavior"
./carol ai prompt
./carol ai resume --live
./carol ai handoff claude edit "Address the findings"
```

Choose current (default), worktree (uncommitted stage) or checkout (accepted job branch). Evidence is an explicit one-assignment JSON snapshot up to 64 KiB. Screenshot paths are text. The images stay local. Never attach secrets. A handoff begins from accepted changes. Save the current report and finish a stage before handing off edits you want to keep.

## MCP

Start the executable with argument `mcp` and set the working directory to the project root. Example client configuration for clients supporting cwd:

```json
{"mcpServers":{"carol":{"command":"/absolute/project/carol","args":["mcp"],"cwd":"/absolute/project"}}}
```

The server implements newline-framed JSON-RPC over stdio. Discover tools with tools/list. Start with carol_brief, carol_check and carol_scene. Read an accepted job with carol_scene and target checkout. carol_patch previews by default and saves only with apply=true. Reload by calling carol_play after an edit. carol_input, carol_inspect and carol_capture share this client's headless session until carol_stop or disconnect. carol_capture returns a PNG to the client. carol_run creates an independent run. The default server cannot call other models. With `./carol mcp --local-models`, a trusted client can also discover, register and delegate to local HTTP models. See the [agent guide](agent.md) for the tool arguments. Shell commands, Git push, GGUF launch and Blender scripts remain unavailable over MCP. Only use projects whose scripts you trust.

Run the optional integration suite with `CAROL_BROWSER_TEST=1 python3 tests/control.py ./carol`.
