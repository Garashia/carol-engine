# Contributing to Carol Engine

**English** · [日本語](ja/CONTRIBUTING.md)

[Project overview](../README.md) · [Manual](README.md) · [Issues](https://github.com/Garashia/carol-engine/issues)

## Fix the documentation

To fix a typo or a broken link, open the Markdown file on GitHub and select the pencil icon. Check **Preview**, commit the change on your own branch, and [open a pull request](https://github.com/Garashia/carol-engine/compare). If you corrected an example, include the command you ran and the output you saw so others can reproduce it.

English pages live in `docs/` and their Japanese counterparts in `docs/ja/`. The project [README](../README.md) pairs with `docs/ja/overview.md`. When you change a command or a heading, check both versions, especially links to individual sections. The language link at the top should take readers to the same topic.

## Report a bug

[Search existing issues](https://github.com/Garashia/carol-engine/issues) first. If you can't find a matching report, [open an issue](https://github.com/Garashia/carol-engine/issues/new) and include the following details.

- The output of `./carol --version`, your operating system, and your browser name and version for display issues.
- The shortest steps to reproduce the problem in the bundled Ember Vale game. If you need a custom scene, include the smallest change that triggers the problem.
- What you expected, what happened, and the relevant lines from any error messages.

Issues and pull requests are public. Check logs and screenshots for API keys, private code, and personal information before posting. Keep `.env` and the `.carol/` directory private. The latter contains prompts and job history.

## Choose tests for your change

Run `make check` from the project root to build the C++ CLI and validate the scene and referenced files. Look for `Project OK`.

| Area | Source | How to check |
| --- | --- | --- |
| CLI and scene saving | [Commands](../src/main.cpp) · [Validation](../src/scene.cpp) · [Server](../src/server.cpp) | `python3 tests/core.py ./carol` |
| Editor | [Interface](../web/index.html) · [Controls](../web/editor.js) | Run `./carol serve`, [edit and save](editor.md), then reload to verify your changes |
| Physics and gameplay | [Engine](../web/engine.js) · [Ember Vale](../web/game.js) | `node tests/runtime.mjs` and `./carol playtest` |
| Events and effects | [Scene validation](../src/scene.cpp) · [Browser validation](../web/engine.js) | `node tests/behaviors.mjs` and `python3 tests/core.py ./carol` |
| AI assignments and history | [Stages](../src/pipeline.cpp) · [Memory](../src/memory.cpp) | `bash tests/pipeline.sh ./carol` and `bash tests/memory.sh ./carol` |
| Model connections and edits | [Transport](../src/llm.cpp) · [Scene edits](../src/scene_model.cpp) | `python3 tests/llm_transport.py ./carol` and `python3 tests/scene_model.py ./carol` |
| Game extensions | [CLI](../src/extensions.cpp) · [Loader](../web/extensions.js) | `bash tests/extensions.sh ./carol` |
| Publishing to GitHub Pages | [Build](../src/project.cpp) · [Publish](../src/publish.cpp) | `bash tests/publish.sh ./carol` |

For a custom scene, run `./carol check` to validate the format and referenced files, then play through the level to see if you can finish it. The [automated playtests](playtest.md) use inputs and expected results specific to the bundled level.

## Run the regression suite

Use the bundled scene. You'll need a C++17 compiler, GNU Make, Git 2.28 or later, Bash, Python 3.9 or later, and Node.js 22 or later.

```sh
make test
```

The tests in the [Makefile](../Makefile) use temporary local Git repositories, mock CLIs, and simulated HTTP responses. If curl is available, they also connect to a test server on the loopback interface. They run without calling AI services or publishing to GitHub.

The suite skips Go, C++ to WebAssembly, and Rust to WebAssembly tests individually when the corresponding [toolchain](extensions.md) is missing. In your pull request, explain the purpose of your change, how you tested it, what passed, and what you skipped.
