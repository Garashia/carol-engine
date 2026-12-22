# Scene editor

**English** · [日本語](ja/editor.md)

[Manual](README.md) · [Getting started](getting-started.md) · [Scene commands](cli.md#scene)

Run `./carol serve` from the project root and open the local URL it prints. The editor loads `web/scene.json`.

## First edit

1. Select **Snow Fox** in **Scene** on the left. On the right, change **Inspector → Movement → Speed** from 176 to 220. Press Enter or click outside the field to apply the change.
2. Click **Play**. Run with ← / → or A / D and jump with Space to see how far the fox can travel. Press Esc to return to the editor.
3. Click **＋** in **Scene** to add a **Platform** or **Shard**. Drag the object into position. Press **H** to pan the camera horizontally and **V** to switch back to selection.
4. Click **Save** to write the scene to your project. **Open game** launches the saved scene in a new tab.

Editing a scene during play or while paused resets the game. See [Export and publish](publish.md) to share the game on its own or publish it on GitHub.

## Boost jumps at the lantern

1. Search for `camp` in **Scene** and select **Waystone**. A lightning bolt marks an object with a behavior.
2. In **Inspector → On activate → ＋ Add action**, select **Jump · #fox**. This sets the fox's jump speed to 460 px/s when it activates the lantern. To require at least four crystals at that moment, set **Score ≥** to 4.
3. Click **Play** and compare the height of your jumps before and after passing the lantern. Press Esc to return, then click the action name to adjust it. Click **×** on the right to remove the action. Use **Undo** and **Redo** to revisit changes.
4. Click **Save** to store the event and its actions in the scene. You can inspect the same settings with `./carol scene get camp`.

The event heading depends on the selected object. A crystal has **On collect** and a platform has **On land**. **Burst** emits particles, **Tone** plays a short sound, and **Speed** and **Jump** set the player's running speed and jump speed.

The **Enabled** action toggles visibility and collisions on its target. The **Enabled** checkbox beside the heading sets the initial state. Disabled objects stay in **Scene** in italics so you can select them again.

Actions run from top to bottom. See [Object behaviors](behaviors.md) for details and command examples.

## Editor panels

- **Scene** lets you search by name, type, or ID. Select the scene name to edit its width and gravity. Selecting an offscreen object moves the camera to it.
- **Viewport** outlines the selected object. Press G to toggle the 16 px grid and snapping together. The origin is the top-left corner of the scene.
- **Inspector** lets you edit names, coordinates, dimensions, and the player's running and jump speeds. You can duplicate or delete objects of type `platform`, `shard`, `spikes`, and `checkpoint`.
- **System Browser** shows the classes, methods, and implementations from the loaded `engine.js`. **Functions** lists standalone functions. The code is read-only.
- **Workspace** runs the messages described [below](#workspace). **Transcript** shows results and errors.
- **AI Pipeline** shows assignments and available candidates. For [HTTP connections](providers.md), it displays each registered name and driver. Click refresh to reload roles, editing scopes, and progress. A statically hosted editor shows only candidates and example commands.

## Choose the next contributor

Unassigned candidates have no preset roles or order. Select a candidate in **AI Pipeline** to copy an example assignment for `edit`, which allows game changes, or `review`, which gives the candidate a read-only review. Selecting a candidate leaves the assignment open and makes no AI call.

To start manually, run `./carol ai run 'Build a moonlit level' --manual` from a project root with an initial commit and a clean Git working tree. When you're ready to assign a stage, edit the task in the copied command and run it in your terminal. Check the `worktree` field of `./carol ai status` for the assigned working directory.

If you asked the first model to propose a plan, look for **承認待ち** (awaiting approval). Read the plan with `./carol ai proposal` and run `./carol ai approve` only if you accept it. If the job is `waiting` for history, inspect the request with `./carol ai request`. See the [pipeline guide](pipeline.md) for resuming jobs and handing off work.

## Workspace

The Workspace understands a small set of commands inspired by Smalltalk messages. It cannot execute arbitrary JavaScript or Smalltalk. Click **Do it** or press ⌘/Ctrl + Enter to run the current line or selection. Multiple lines run in order until the first error. Earlier changes still apply.

```text
fox inspect.
fox moveBy: 16 y: 0.
fox speed: 200.
scene gravity: 980.
it inspect.
game play.
game inspect.
game pause.
game reset.
```

Address an object by its ID, use `it` for the current selection, or send a message to `scene` or `game`. Numeric values can change an object's `x`, `y`, `w`, or `h`, the player's `speed` or `jump`, and the scene's `gravity` or `width`. The final period is optional.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| V / H / G / F | Select / pan / toggle grid and snapping / center selection |
| F5 / Esc | Play or pause / stop |
| ⌘/Ctrl + Z, ⌘/Ctrl + Shift + Z | Undo, redo (up to 100 changes) |
| ⌘/Ctrl + D, Delete | Duplicate, delete |
| ⌘/Ctrl + S | Save |
| ? | Open the controls guide |

## Saving and validation

**Save** sends JSON to the local server. For property edits on existing objects, the editor sends the changed fields with `PATCH /api/scene`. Adding or deleting objects and changing world settings require a full scene save with `PUT`.

If another edit changes the file's ETag, the editor reports a save conflict. Open the project name menu and choose **Export scene.json** to back up your edits before reloading. Reloading clears unsaved changes and undo history. On a static server, **Save** downloads JSON. **Import scene** loads it back into the editor.

The built-in editor checks these constraints for side-scrolling levels.

- The scene is 640–32,000 px wide and 360 px high. Gravity is 1–10,000 px/s².
- Objects must fit inside the scene, with width and height of at least 1 px. Each scene needs exactly one player and one goal.
- Player speed and jump speed are each 1–3,000 px/s.
- Names are 1–80 characters long. IDs are at most 64 characters, start with an ASCII letter or underscore, and contain only ASCII letters, digits, underscores, and hyphens. Carol reserves `it`, `game`, and `scene`.

When adding custom types or layouts, update the type definitions, validation, and display in `web/editor.js` alongside the game code.
