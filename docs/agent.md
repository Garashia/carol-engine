# Ask an agent to change a game

[日本語](ja/agent.md) · [Browser controls](control.md) · [Find local models](model-discovery.md) · [GGUF](local-model.md) · [Serial jobs](pipeline.md)

Open the project root in a coding assistant that can run commands or call MCP tools. Start with a request like this in Carol’s sample [3D world](world.md).

> Run Carol brief first. Widen the main chase camera to 75 degrees. Leave the surveillance feed and first-person camera alone. Show me the difference, then test switching to first person and walking forward on the mobile profile. Tell me exactly what you tested. Keep everything local.

The assistant interprets your request. Carol supplies the project context, editing tools and checks. A single assistant can do the whole job. You can bring in a second model at any stage.

For a 3D review, ask for the component itself. For example, use `./carol delegate 'Read the current field of view' --continue --review --focus main --provider studio` after registering the local provider and completing a stage. In MCP use `"review":true,"focus":"main"`. The model sees a single scene component. The response includes the source data under `observed.main` separately from the report. Trust the recorded value over a conflicting description. `sceneValidated` covers game data checks. `reportVerified` remains false.

## First run

Build with `make` from the project root. Use Node.js 22+ for the controller and curl for HTTP delegation. Install the [browser test dependencies](control.md) for screenshots and simulation. For a new 3D sample, use `./carol new ../station --3d`, enter that project and build there. A stock 2D project uses `web/scene.json`. A 3D project uses `web/world.json`.

Run `./carol brief` before editing. Inspect the current project and any existing AI job before choosing either workflow below. The two examples are alternatives.

## Let the current assistant make the change

The assistant can run these commands directly in a 3D project. The dry run prints the candidate world. Check that only the requested field changes before saving.

```sh
./carol brief
./carol schema camera
./carol world get main
./carol world patch '{"main":{"fov":75}}' --dry-run
./carol world patch '{"main":{"fov":75}}'
./carol validate --all
./carol test examples/walk3d.json
git diff -- web/world.json
```

The walk test checks the camera switch and movement. Verify the numeric field with `./carol world get main`. Use [screenshots](control.md) to judge framing. A mobile browser profile simulates input and viewport size. Measure real device performance separately.

## Give a local model one assignment

> Run Carol brief. Ask a local model to change only main.fov to 75. Require that exact patch. Test the accepted job checkout and ask another local model to review it. Do not merge or push.

Delegation needs a clean Git repository with a commit and a configured author name and email. Check `git status --short`, `git log -1 --oneline` and `git var GIT_AUTHOR_IDENT`. Review uncommitted work before deciding what to commit. Run from the original project root. A local HTTP model can propose a typed scene patch or return a review. Leave custom JavaScript, shader changes and browser tests to the tool-capable assistant.

```sh
./carol brief
./carol model discover
./carol delegate 'Set main.fov to 75. Change nothing else.' --expect '{"main":{"fov":75}}'
./carol ai status
./carol simulate examples/walk3d.json --target checkout
```

With no selector, automatic discovery requires a unique choice. For an explicit choice, use **one** of these forms with your actual file, installed model ID or registered local profile. Each command starts a separate job unless you pass `--continue`.

```sh
./carol delegate 'Review camera placement' --review --provider studio
./carol delegate 'Review camera placement' --review --base http://127.0.0.1:1234/v1 --model moon
./carol delegate 'Review camera placement' --review --gguf /models/game.gguf --context 8192
```

- `--expect` optionally requires an exact proposed patch. Use the scene's own patch format. A 3D patch is keyed by component ID. With an exact 3D expectation, the scene excerpt contains only the targeted IDs. The assignment, selected notes and schema still accompany it. Carol checks the proposed patch before applying it and validates the full world.
- `--review` requests a report without scene edits. To follow the completed edit above with a review, use `./carol delegate 'Check camera references' --continue --review --provider studio`.
- `--continue` adds an assignment to a completed job or retries a failed or unassigned final step with a new assignment. Check `./carol ai status` first. Recover other intermediate states using the [pipeline commands](pipeline.md).
- Structured output uses a schema by default. Use `--plain` when the server cannot accept that schema. The model must still return a valid response.
- GGUF launch is CLI only. Provide a trusted local file and installed llama-server. Carol downloads no weights. A managed server remains active for follow-up tasks until you run `./carol model stop`. See [server start and stop](local-model.md).

Delegated work stays on a local job branch. Read the branch name from `./carol ai status` and inspect it with `git diff HEAD...JOB_BRANCH`, replacing JOB_BRANCH with that name. A test of the current checkout will miss edits on a different branch. Use `--target checkout` to test accepted job changes. Delegation does not push to GitHub.

## Connect an MCP assistant

Configure the client to start `./carol mcp` over stdio with the project as its working directory. The default tools cover brief, inspection, editing and testing. To let a trusted assistant discover local models, register profiles and send local assignments, add `--local-models`. This example assumes a client that supports cwd.

```json
{
  "mcpServers": {
    "carol": {
      "command": "/absolute/project/carol",
      "args": ["mcp", "--local-models"],
      "cwd": "/absolute/project"
    }
  }
}
```

After the MCP client initializes, it can call these tools. Each line below is a separate JSON-RPC request. Substitute an ID returned by discovery for `moon`.

```jsonl
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"carol_brief","arguments":{}}}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"carol_model_discover","arguments":{"base":"http://127.0.0.1:1234/v1"}}}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"carol_model_connect","arguments":{"name":"studio","base":"http://127.0.0.1:1234/v1","model":"moon"}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"carol_delegate","arguments":{"task":"Only set main.fov to 75","provider":"studio","expect":{"main":{"fov":75}}}}}
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"carol_run","arguments":{"target":"checkout","profile":"mobile","steps":[{"type":"click","id":"cam1"},{"type":"step","frames":1},{"type":"assert","part":"camera","path":"active","value":"eyes"},{"type":"capture"}]}}}
```

Wait for each result before continuing. Treat the returned report as model-generated text. Verify the accepted scene with carol_scene using `{"target":"checkout","id":"main"}`. Stop on an error or a failed assertion. For a direct edit in the current project, use carol_scene and carol_patch instead of delegating. Preview with `{"changes":{"main":{"fov":75}}}`, then add `"apply":true` to save. Run tests with the current target for this workflow.

The optional carol_delegate tool accepts task, provider or base and model, plus continue, expect, review, focus and plain. It cannot launch GGUF files. The controller only targets local inference servers. Those servers can forward requests externally. Check their settings before exposing scene data. Your primary coding assistant may also use a cloud service under its own configuration.
