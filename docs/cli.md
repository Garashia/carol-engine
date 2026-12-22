# Carol CLI reference

**English** · [日本語](ja/cli.md)

[Manual](README.md) · [Getting started](getting-started.md) · [Project](#project) · [Scene](#scene) · [Distribution](#distribution) · [AI](#ai) · [Extensions](#extensions)

[AI controls, MCP and benchmark plans](control.md) · [Blender generators](generator.md)

[3D worlds](world.md) · `new DIRECTORY --3d` · `world init | schema | get [ID] | check | patch JSON|- [--dry-run]`

Run commands from the project root. Prefix each command in the tables with `./carol` and replace uppercase placeholders such as `ID` and `FILE` with your own values. Square brackets mark optional arguments. Keep the brackets around JSON arrays in the examples.

```sh
./carol --version
./carol --help
./carol ai --help
./carol ai provider --help
./carol ext --help
```

## Project

| Command | Action and output |
| --- | --- |
| `doctor` | Locate optional executables on `PATH`. Check versions and sign-in status separately. |
| `check` | Validate the scene, extensions, and required files. Prints `Project OK` on success. |
| `serve [PORT]` | Start the editor server on `127.0.0.1`. The default port is `4173`. Press Ctrl+C to stop. |
| `new DIRECTORY` | Copy the current source and saved scene into a new directory. Enter it and run `make` to build the CLI. |
| `playtest --list [--json]` | List the scenarios for the bundled game. |
| `playtest [SCENARIO] [--scene FILE] [--json]` | Run `checkpoint` or `win`. Omit the scenario to run both. Requires Node.js 22 or later. |

`new` copies `src/`, `docs/`, `examples/`, `web/`, `tests/`, `Makefile`, `LICENSE`, `README.md`, and `.gitignore`. It skips hidden entries, `node_modules`, and `__pycache__` inside the copied directories. Choose a destination that does not exist yet. Even an empty directory will be rejected.

[Playtests](playtest.md) return `0` on success, `1` for a mismatch with expected results, or `2` for invalid arguments or an error loading the scene. `--scene` selects a different scene file. The game code still comes from the project where you run the command.

## Scene

[Scene format](runtime.md#scene-format) · [Events and actions](behaviors.md) · [Saving in the editor](editor.md#saving-and-validation)

| Command | Action |
| --- | --- |
| `scene list` | List each object's ID, type, name, and coordinates. |
| `scene get ID` | Print a single object as JSON. |
| `scene move ID X Y` | Set the top-left corner. X increases to the right and Y increases downward. |
| `scene set ID KEY VALUE` | Change an existing name or numeric value. You can also set `enabled` on any object except the player. |
| `scene add 'JSON'` / `scene remove ID` | Add or remove an object. Before removing an object, clear any references to it in other objects' actions. |
| `scene on ID EVENT 'ACTIONS'` | Replace the event's action list with a JSON array. |
| `scene off ID EVENT` | Remove the event binding. |
| `scene patch 'CHANGES' [--dry-run]` | Update one or more existing objects by ID. With `--dry-run`, print the full resulting scene without saving. |

**The CLI saves edits to `web/scene.json` immediately after validation.** Export any unsaved browser edits before using the CLI, then reload the editor to see the changes.

In the bundled game, the middle command previews a speed of `220`. The final `get` still shows the original speed.

```sh
./carol scene get fox
./carol scene patch '[{"id":"fox","speed":220}]' --dry-run
./carol scene get fox
```

Try the following commands in [a copy of the game](getting-started.md). They add a crystal, move it, and remove just that crystal.

```sh
./carol scene add '{"id":"extra","type":"shard","name":"Star","x":400,"y":120,"w":14,"h":22}'
./carol scene move extra 420 150
./carol scene get extra
./carol scene remove extra
./carol check
```

## Distribution

| Command | Local output | GitHub action |
| --- | --- | --- |
| `pack` | Write two standalone HTML files to `build/` for the standard template | None |
| `build` | Rebuild the game in `dist/` without the editor | None |
| `preview [PORT]` | Rebuild and serve the game on port `4174` by default | None |
| `publish OWNER/NAME` | Rebuild and list the files to publish | None |
| `publish OWNER/NAME --public` | Rebuild and list the files | Create a public repository and configure Pages |
| `publish OWNER/NAME --public --update` | Rebuild and list the files | Update a game previously published with Carol |

**`--public` publishes without a confirmation prompt.** Run the command without this flag first and inspect `dist/`. See [distribution formats and publishing](publish.md).

## AI

### Agent tools

Run these from the project root. The controller uses Node.js 22 or newer. See [agent workflows](agent.md), [discovery](model-discovery.md) and [GGUF launch](local-model.md).

| Command | Action |
| --- | --- |
| `brief` | Read project type, up to 128 IDs, current job and next actions. |
| `mcp [--local-models]` | Expose tools over stdio. Optionally allow local discovery, registration and inference. |
| `model discover [--base URL]` | Read loopback catalogues without sending a prompt. |
| `model connect NAME MODEL --base URL [--driver DRIVER]` | Register a model listed by a local server. |
| `model inspect FILE.gguf` / `model start FILE.gguf [--context N] [--port PORT]` | Check the header or start an installed llama-server. |
| `model status` / `model stop` | Check or stop the managed server. |
| `delegate 'TASK' [--continue] [--review [--focus ID]] [--expect PATCH] [--plain]` | Run one local assignment. Select a unique discovered model, `--provider NAME`, `--base URL --model ID` or `--gguf FILE [--context N]`. |

[Connect providers](providers.md) · [Assign and hand off work](pipeline.md) · [Memory and history](memory.md)

### Providers and instructions

| Command | Action |
| --- | --- |
| `ai provider list` | List the built-in CLI integrations and registered HTTP profiles. |
| `ai provider add NAME DRIVER MODEL [--base URL] [--key-env ENV_NAME]` | Add a profile to `.carol/providers.json`. For an API key, supply the name of the environment variable that holds it. |
| `ai provider remove NAME` | Delete an HTTP profile. Existing notes remain. |
| `ai provider test NAME` | **Send a real request** with a short, fixed prompt to check the response. Charges may apply. |
| `ai plan 'TASK'` | Preview stages and available providers without running Git or calling a model. |
| `ai project NAME 'TASK' [--review]` | Preview the prompt for an edit or a review. |
| `ai role NAME 'ROLE'` | Save an optional role template for use with `@saved`. |
| `ai scope NAME PATH...` / `ai scope NAME --reset` | Limit the edits Carol accepts from this provider on future jobs, or restore the default scope. |
| `ai memory list` | Show shared requirements and provider-specific notes. See [set, add, remove, and clear](memory.md) to change them. |
| `ai history [JOB [FILE]]` | List jobs, list files for a job, or read a specific file. |

These commands register a local profile and preview a one-stage plan without calling the model. Pick an unused name in place of `local-fox` if needed.

```sh
./carol ai provider add local-fox ollama qwen2.5-coder:7b
./carol ai plan 'Add a behavior to the lantern' --local-only --stages 1 \
  --step local-fox edit 'Set jump on fox to 460 when camp fires activate'
```

### Running a job

Start from a clean Git working tree with an initial commit and a configured Git identity. `NAME` is a built-in provider (`chatgpt`, `claude`, or `gemini`) or a registered profile name. `MODE` is `edit` or `review`. Use the instructions for this stage or `@saved` for `ROLE`.

| Command | Action |
| --- | --- |
| `ai run 'TASK' --manual` | Start a manual job. Omitting the mode in `ai run 'TASK'` gives a preview. |
| `ai run 'TASK' --live` | Send work to the assigned CLI or API. If no provider is assigned, wait for an assignment. |
| `ai enroll NAME` | Add a newly registered profile to a pending lead's options. |
| `ai assign NAME MODE 'ROLE'` | Assign or reassign the current stage. |
| `ai proposal` / `ai approve` | Read or accept the lead model's proposal. |
| `ai status` / `ai prompt` | Inspect job state and working directories, or read the current instructions. |
| `ai request` / `ai provide JOB FILE` / `ai deny` | Read a request for history, supply one report, or decline. Use `current` for `JOB` to select this job. |
| `ai resume --manual` / `ai resume --live` | Validate manual work and advance, or resume with a model. |
| `ai abandon` | End a paused job. The working tree and branch remain. |

Choose the number of stages at startup with `--stages N`. The default is three, or the number of available providers if fewer than three qualify. Request a plan with `--lead NAME` or repeat `--step NAME MODE ROLE` in execution order. Omit both to start with unassigned stages. `--pause` stops between stages. With `--revise`, reviewers can make changes within the same stage after submitting their initial report.

**Data sharing.** With `--live`, Carol passes instructions and project content to the selected CLI or API. Charges may apply. `--local-only` limits the choices to loopback HTTP profiles. A local inference server can still forward requests elsewhere. `--push` sends each stage's changes and reports to a dedicated branch on `origin`. Use the same `--push` setting when resuming.

## Extensions

| Command | Action |
| --- | --- |
| `ext build LANG SOURCE` | Register a game extension. Choose `cpp`, `rust`, `wasm`, or `lua`. Lua also accepts a trailing path to Fengari Web. |
| `ext list` / `ext check` | Show load order or validate registered files. |
| `ext remove FILENAME` | Remove the registration and generated file. The source remains. |
| `ext run LANG SCRIPT [ARG...]` | Run a `python` or `go` development tool with your user account's permissions. |

Review the source and dependencies before running an extension or tool. See [examples and toolchains by language](extensions.md).

## Import a 3D model

Run these commands from the project root. Choose one source per asset.

```sh
./carol doctor
./carol import art/station.blend
./carol import "art/Street Lamp.glb" --name lamp
./carol import art/station.blend --replace
./carol build
```

The Blender connector opens a trusted local file in background mode with factory settings and automatic scripts disabled. Install Blender with its glTF exporter on PATH (tested with 4.3.2). It exports visible objects to a temporary GLB. The source stays untouched. Review files before opening them. Blender runs with your permissions.

For other tools, export a single GLB 2.0 with embedded mesh data and textures. Direct GLB imports need no Blender. Carol checks the container, mesh list and external buffer/image references, without fully validating geometry. The GLB limit is 64 MiB. Names use 1–128 ASCII letters, digits, underscores or hyphens.

The command prints the destination, e.g. `web/assets/models/station.glb`. Use `./assets/models/station.glb` with a GLB loader in your own 3D player. Build and preview include the model under dist/assets/models. The stock 2D editor and single-file pack do not display or embed models.
