# Design notes for Carol 0.4

**English** · [日本語](ja/design.md)

[Manual](README.md) · [Try a behavior](behaviors.md) · [Implementation and tests](CONTRIBUTING.md)

**Inspect the lantern to find out what happens when you touch it.** In the bundled level, the `camp` object describes the lantern's position, type, and effects in one place. Run this command to inspect it.

```sh
./carol scene get camp
```

The `on.activate` list always emits blue particles. It plays a tone only if the player has collected at least four crystals. The following commands replace both actions with a jump boost and start the editor.

```sh
./carol scene on camp activate '[{"target":"fox","jump":460}]'
./carol serve
```

Click **Play** and compare your jump height before and after passing the lantern. Restarting resets the player's jump speed. The rule you saved with the command stays in the file. See [Object behaviors](behaviors.md) to restore the original effects and explore the other events.

## Design references

| Primary source | What it describes | How Carol uses the idea |
| --- | --- | --- |
| htmx [Locality of Behaviour](https://htmx.org/essays/locality-of-behaviour/) | Keeping an element's behavior close to the element makes it easier to read in context. | The object that triggers a behavior holds its `on` rules. You can select that object and edit the rules in the Inspector. |
| htmx [hx-trigger](https://htmx.org/attributes/hx-trigger/), [hx-target](https://htmx.org/attributes/hx-target/), [hx-swap](https://htmx.org/attributes/hx-swap/) | Attributes can specify what triggers a request, where the response goes, and how it is applied. | A rule combines a game event, a target ID, and a value to change. The game handles events locally. |
| htmx [Requests and responses](https://htmx.org/docs/#requests) | A response can contain an HTML fragment to apply to a target. | During development, a JSON patch identifies objects by ID. A small language model can submit a change without rewriting the whole scene. |
| React [Render and Commit](https://react.dev/learn/render-and-commit) | React calculates and applies the DOM operations needed on a re-render. | Partial updates alone do not distinguish these designs. Carol focuses on where rules live and what data moves between components. |
| Godot [Signals](https://docs.godotengine.org/en/stable/getting_started/step_by_step/signals.html) | Two objects can communicate changes without directly referencing one another. | In small levels, explicit IDs make targets easy to trace. Carol checks for broken references before saving a deletion. |
| Godot [Command line tutorial](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html) | Some operations can run without a graphical interface. | Separate commands validate a scene, replay test inputs, and build a game for distribution. |

The last column describes Carol's design decisions. Carol has no dependency on htmx or React. These notes make no performance comparison with either library.

## Editing and playing

| Operation | Input | Where the change goes |
| --- | --- | --- |
| Edit an existing object's properties in the Inspector and click **Save** | Changed IDs and fields sent to `PATCH /api/scene` | The project's `web/scene.json`. A mismatched ETag stops the save |
| Add or remove objects or change world settings | Full scene sent to `PUT /api/scene` | The same scene file, after validation of the entire scene |
| Run `scene patch` | The same array of changes the Inspector uses | `--dry-run` prints the result to standard output. Otherwise Carol saves it after validation |
| Request an edit from a model over HTTP | A report and an array of changes returned by the model | The assigned working directory. After checks, Carol commits the result to a dedicated branch |
| Trigger an in-game event | The actions listed in `on` | In-memory game state only. The actions access neither files nor external models |

A patch describes the edit. The C++ tool reads the entire scene to check consistency, then replaces the file with a validated temporary copy. It preserves the formatting of objects outside the patch. The game loop continues to handle Canvas rendering.

## When to write code

Combine the built-in actions to reveal a gate when the player collects a crystal or emit particles on landing. For custom physics, pathfinding, or rendering, use the [JavaScript runtime](runtime.md) or [Lua and WebAssembly extensions](extensions.md). The `on` field does not run arbitrary scripts.

Model integration is optional during development. You can open, edit, and publish games without AI. Use [HTTP connections](providers.md) to register model names per project or [coding CLIs](pipeline.md) to edit source files. An HTTP edit that fails to match the required patch format stops that stage. How reliably a small model follows the format depends on the model and its settings.
