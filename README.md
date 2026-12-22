# Carol Engine

**English** · [日本語](docs/ja/overview.md)

[Manual](docs/README.md) · [Getting started](docs/getting-started.md) · [CLI reference](docs/cli.md) · [Wiki](https://github.com/Garashia/carol-engine/wiki)

[AI game controls and MCP](docs/control.md) · [Editable 3D modules](docs/world-modules.md) · [Blender generators](docs/generator.md)

[Create a 3D world](docs/world.md) with `./carol new ../station --3d`. Use typed JSON, multiple cameras, render textures and GLB assets.

**Carol 0.4.0** supports WebGL 3D worlds and Canvas 2D side-scrollers in the browser. Its Smalltalk-inspired editor and C++17 command-line tools read and write the same [scene file](web/scene.json).

![A white fox runs through the forest at dusk in Ember Vale](docs/ember-vale.png)

## Ask your assistant to build a game

Open this repository in a coding assistant that can run commands or use MCP. Try this request after building Carol.

> Use Carol to widen the main camera to 75 degrees in the 3D sample. Keep the other cameras unchanged. Show me the diff and test walking in first person on the mobile viewport.

The assistant can inspect the project with `./carol brief`, edit it directly or hand one task to a local model. New providers can join a job in progress. See the [agent workflow](docs/agent.md), [local server discovery](docs/model-discovery.md) and [GGUF launcher](docs/local-model.md).

## Play the sample game

On Linux, macOS, or Windows with WSL2, install Git, a C++17 compiler, and GNU Make. You can edit and play without npm or an AI account.

```sh
git clone https://github.com/Garashia/carol-engine.git
cd carol-engine
make -j4
./carol check
./carol serve
```

Once you see `Project OK` and the server URL, open the [editor](http://127.0.0.1:4173/) and press **Play**. Use **←** and **→** to run and **Space** to jump. Aim for the gate at the far right of *Ember Vale*. Press **Esc** to return to the editor. When you’re done, press **Ctrl+C** in the terminal to stop the server.

## Give the fox a higher jump

Make the lantern change how high the fox can jump. Search for `camp` in **Scene** and select **Waystone**. In **Inspector → On activate → ＋ Add action**, choose **Jump · #fox**. Press **Play**, run past the lantern, and try jumping again.

The lantern itself records when the action runs, what it affects, and what changes. This excerpt shows just the jump action.

```json
{
  "on": {
    "activate": [
      { "target": "fox", "jump": 460 }
    ]
  }
}
```

[Keep the existing effects](docs/editor.md#boost-jumps-at-the-lantern) · [Add behaviors from the CLI](docs/behaviors.md) · [Design notes](docs/design.md)

## Where to go next

| Goal | Documentation |
| --- | --- |
| Make your own level | [From a project copy to a single HTML file](docs/getting-started.md) · [Editor guide](docs/editor.md) |
| Write game logic | [Canvas 2D API](docs/runtime.md) · [C++, Rust, Lua, Python, and Go](docs/extensions.md) |
| Work with AI | [Local models and cloud APIs](docs/providers.md) · [Assign stages](docs/pipeline.md) · [Choose what to share](docs/memory.md) |
| Test and share a game | [Automated playtests](docs/playtest.md) · [Publish to GitHub Pages](docs/publish.md) |
| Contribute to Carol | [Source map, tests, and contributions](docs/CONTRIBUTING.md) · [Issues](https://github.com/Garashia/carol-engine/issues) |

AI roles start unassigned. Try `./carol ai plan 'Widen the first platform'` to preview a job without calling a model.

## License

Carol Engine and its bundled examples and documentation are available under [MIT-0](LICENSE). You can modify, redistribute, and sell them without crediting Carol or including its license text. Third-party libraries, models, and assets retain their own terms.
