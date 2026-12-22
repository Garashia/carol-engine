# 3D worlds

[日本語](ja/world.md) · [CLI](cli.md) · [Example](../examples/world.json)

Start in the engine checkout. Use a WebGL browser with internet access for Three.js 0.160.0 and the GLB loader from jsDelivr.

```sh
make
./carol new ../station --3d
cd ../station
make
./carol world schema
./carol world get main
./carol world patch '{"main":{"fov":78},"watch":{"mono":0.4}}' --dry-run
./carol world patch '{"main":{"fov":78},"watch":{"mono":0.4}}'
./carol world check
./carol preview
```

Open http://127.0.0.1:4174/ and reload after rebuilding. Move with WASD or arrows and drag to look. Hold Shift to sprint. On touch devices drag left to move and right to look. Try 1P, 3P, RUN and pause. The inset and the suspended monitor show the same camera from different aspect ratios.

## Editing contract

Use `./carol world init` once in an existing 2D project containing this runtime. The presence of web/world.json selects 3D for serve, build, preview and publish. Keep the base project files for project checks. Move world.json outside web to return to 2D. The Smalltalk editor, pack and Ember Vale playtests are 2D only.

- `world schema` prints a compact field dictionary. `world get` prints the entire document. Use stable IDs of 1–128 ASCII letters, digits, underscores or hyphens.
- Merge fields by ID. Set a field or whole ID to null to remove it. Arrays replace in full. New IDs need a type. Pipe JSON to `world patch -` or pass it directly. The CLI validates the whole result before atomic replacement. Dry runs print the candidate. Failures return JSON on stderr and exit 1.
- HTTP profiles receive the active world and can return a typed patch such as `{"report":"Wider view","patch":{"main":{"fov":80}}}`. Allow web/world.json in edit scopes. Use a review stage for deletions. A coding agent can use the same format in the checkout. The browser exposes a snapshot via `window.carolWorld()` with position, active camera, screens, texture feeds, pause and FPS.
- Vectors are [x,y,z], Y up. Colors are #RRGGBB. Unit values are 0–1, gain 0–100, @type references an ID of that type. Refer to the example for field names.

## Components

| Type | Behavior |
|---|---|
| mesh | Box, sphere, cylinder or imported model. position, rotation in degrees and size (scale for GLBs). solid uses the near mesh's fixed world AABB. lod switches per camera to farModel or farShape (default box) at the given distance. Both levels load at startup. |
| material | Standard shading with color, emission, metalness and roughness. A feed uses an unlit camera texture instead. Omit material on a GLB to retain its original materials. |
| light | Ambient, directional toward origin, or point with range. |
| player | One optional ground-plane controller. Position is at the feet. speed is units per second. sprint and turn are multipliers. Controls accept wasd, arrows or both plus touch. Axis-based wall sliding, no gravity or rigid bodies. |
| camera | Fixed with target or player follow. first and chase require follow. Chase position is an offset. Vertical fov is 5–160 degrees. Each camera has its own bloom, mono, exposure and vignette. |
| ui | Text or button at normalized [x,y] from top left. Bind position, fps or camera. Actions pause, sprint or switch the primary camera. |

## Multiple views and render textures

Use 1–12 cameras with at least one screen. A view is normalized [left,top,width,height]. Larger areas draw first, with the largest acting as the primary slot. A camera button changes that slot's source, keeping its rectangle. Set screen to false for a selectable or feed-only camera. Each distinct feed renders once into a 16:9 texture with width resolution (32–2048, default 512). Feed passes exclude all monitors to avoid recursive sampling. Screen and texture outputs are separate passes. Reduce visible views and feed resolutions on mobile.

```sh
./carol import art/station.blend
./carol world patch '{"building":{"type":"mesh","model":"station","position":[8,0,-6],"solid":true,"lod":45,"farShape":"box"}}'
./carol build
```

A model ID is the basename under web/assets/models without .glb. Use static, self-contained assets. Compressed assets needing additional decoders, skeletal animation playback and physics simulation are outside this runtime.
