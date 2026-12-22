# Carol Engine manual

**English** · [日本語](ja/README.md)

[Project overview](../README.md) · [CLI reference](cli.md) · [Wiki](https://github.com/Garashia/carol-engine/wiki) · [Contributing](CONTRIBUTING.md)

This manual covers **Carol 0.4.0**. Run `./carol --version` to check your copy. If you have a different version, open the `docs/README.md` that came with its source.

## Get started

**[Change the fox’s speed and export a playable HTML file](getting-started.md)**

Make a copy of *Ember Vale*, jump across the first gap, and compare where you land at two different speeds. You’ll need Git, a C++17 compiler, GNU Make, and a browser.

## Make a game

| Task | Guide | Reference |
| --- | --- | --- |
| Place platforms and crystals | [Scene and Inspector](editor.md#first-edit) | [Keyboard shortcuts](editor.md#keyboard-shortcuts) |
| Add behaviors to objects | [Reveal a gate when the fox collects a crystal](behaviors.md#reveal-the-gate-with-a-crystal) | [Events](behaviors.md#events) · [Actions](behaviors.md#actions) |
| Define a new level | [A scene with one crystal](runtime.md#scene-format) | [Coordinates and validation](editor.md#saving-and-validation) |
| Change the rules or rendering | [Embed the game](runtime.md#embed-the-game) | [Canvas 2D components](runtime.md#build-a-game-with-the-runtime) |
| Use other languages | [C++, Rust, and Lua examples](extensions.md#game-extensions) | [Extension API](extensions.md#extension-api) · [Python and Go tools](extensions.md#development-tools) |
| Test and share | [Check respawns and the finish line](playtest.md) | [Export formats](publish.md) · [GitHub Pages](publish.md#publish-to-github-pages) |

## Work with AI

[Give an assistant a game task](agent.md) · [Discover local models](model-discovery.md) · [Use a GGUF file](local-model.md)

To run the stages yourself, [try one stage with Ollama](providers.md#run-one-stage-with-ollama). You can choose the models, roles, and order for each job.

- **Connect** a [local server](providers.md#choose-a-local-server), a [cloud API such as GPT, Gemini, or Claude](providers.md#connect-to-cloud-apis), or a [coding CLI](pipeline.md#3-schedule-stages-in-advance).
- **Assign the work** [one stage at a time](pipeline.md#1-assign-one-stage-at-a-time) or [ask a model for a plan](pipeline.md#2-ask-a-model-to-propose-a-plan). [Choose which notes and reports to share](memory.md).
- **Review the result** by [testing between stages](playtest.md#between-stages) and [inspecting the changes before you merge](pipeline.md#7-review-and-merge-the-changes).

## Look up a command or read the source

- The [CLI reference](cli.md) covers arguments, output files, and which commands send data elsewhere.
- The [design notes](design.md) explain how htmx influenced Carol and why the saved scene and the running game have separate state.
- The [contributor guide](CONTRIBUTING.md) maps features to source files and tests, and explains how to report issues and propose fixes.

## Troubleshooting

| Symptom | Start here |
| --- | --- |
| The editor won’t open or you can’t find your save | [Server and save options](getting-started.md#troubleshooting) |
| `check` passes but an automated playtest fails | [The sample route and its expected results](playtest.md) |
| A model won’t connect | [Profile names, endpoints, and credentials](providers.md#manage-profiles-and-troubleshoot) |
| An AI job has stopped | [Job state and recovery](pipeline.md#6-find-job-files-and-resume-work) |
| A Pages update failed | [Recover a deployment](publish.md#3-update-or-recover-a-deployment) |
