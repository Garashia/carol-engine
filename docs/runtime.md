# Canvas 2D runtime

**English** · [日本語](ja/runtime.md)

[Manual](README.md) · [Scene commands](cli.md#scene) · [Events and actions](behaviors.md) · [Game extensions](extensions.md)

The built-in editor in Carol 0.4.0 supports side-scrolling Canvas 2D games. It does not include 3D scenes or Three.js integration.

Run `make serve` and click **Play** in the editor. Select **Open game** to play in a separate tab. The standalone player starts at `web/play.html`. Running `./carol build` turns that page into `dist/index.html`. These pages use ES modules and `fetch`, so open them over HTTP.

## Play Ember Vale

Guide the white fox to the glowing gate on the right. The level has eight golden crystals. You can reach the goal even if you miss some. Touch the lantern to turn it light blue. If you fall into a pit or touch spikes, you'll keep your crystals and restart at the last lantern you activated.

- Run with ← / → or A / D. Jump with Space, ↑, or W.
- On a touchscreen, hold the left or right button in the lower left and tap the jump button in the lower right with another finger.
- Press R to start over. After winning, you can also press Enter or tap the screen to restart.
- If audio is suspended, tap the game or press a key.

## Scene format

Add `on` to an object to respond to events such as collecting a crystal, landing, or respawning. See [Object behaviors](behaviors.md) for syntax and conditions.

Coordinates in `web/scene.json` start at the top left. X increases to the right and Y increases downward. The viewport is 640 × 360 px. The scene can be 640–32,000 px wide and must be 360 px high.

To try this level with a single crystal, save the JSON to a separate file and choose **Import scene**.

```json
{
  "name": "First Jump", "width": 640, "height": 360, "gravity": 950,
  "entities": [
    {"id":"fox","name":"Fox","type":"player","x":54,"y":238,"w":38,"h":32,"speed":176,"jump":370},
    {"id":"floor","name":"Floor","type":"platform","x":0,"y":270,"w":640,"h":90},
    {"id":"gold","name":"Gold","type":"shard","x":320,"y":195,"w":14,"h":22},
    {"id":"gate","name":"Gate","type":"goal","x":555,"y":193,"w":58,"h":77}
  ]
}
```

Every object needs a unique ID, a name, a type, top-left coordinates `x` and `y`, and dimensions `w` and `h`. Include exactly one `player` and one `goal`. You can also place `platform`, `shard`, `checkpoint`, and `spikes` objects.

Set the player's running speed with `speed` and initial jump speed with `jump`. Speeds use pixels per second and gravity uses pixels per second squared.

Line up the bottom edges of the player, lantern, and gate with the platforms they stand on. For example, if the ground starts at Y = 270 and the fox is 32 px tall, place the fox at Y = 238. A scene can pass JSON validation and still be unplayable if the player starts inside a wall or a gap is too wide to jump.

## Embed the game

`web/engine.js` contains reusable components. `web/game.js` defines Ember Vale's rules and rendering. The editor and the standalone player both call `createGame`. You can use the same function to embed the game in another page.

```js
import { Assets } from './engine.js';
import { createGame } from './game.js';

const assets = new Assets();
const game = createGame(document.querySelector('canvas'), await assets.json('scene.json'), {
  onState(state) { document.title = state.score + ' / ' + state.total; },
  onError(error) { console.error(error); }
});
await game.ready;
game.play();
```

`createGame` draws a still frame immediately. `play()` waits for extensions to load and starts the game. `pause()` pauses it and `reset()` returns it to the initial editing state.

Use `setScene(json)` to replace the scene, `lookAt(x)` to move the camera's left edge, `setMuted(true)` to mute audio, and `destroy()` to release loop, input, and audio resources.

`getState()` returns the same fields that `onState` receives, namely `{status,score,total,time,deaths,cameraX,cameraY,player,checkpoint,extensionError}`. The possible values of `status` are `idle`, `playing`, `paused`, and `won`. If extensions fail to load, the game calls `onError` and continues with its built-in logic.

The [extensions guide](extensions.md) covers C++, Rust, and Lua game logic and Python and Go development tools.

## Build a game with the runtime

Store images and JSON in `web/assets/` and custom modules in `web/modules/` to include them in the build. The example below plays four frames arranged in a horizontal strip at 10 frames per second. Supply a 128 × 32 px sprite sheet at `web/assets/walk.png`.

```js
import { Assets, GameLoop, Sprite, SpriteAnimation, Input } from './engine.js';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const sheet = await new Assets().image('assets/walk.png');
const frames = [0, 1, 2, 3].map(i => new Sprite(sheet, i*32, 0, 32, 32));
const walk = new SpriteAnimation(frames, 10);
const input = new Input(canvas);
let x = 100;
const loop = new GameLoop(dt => {
  x += input.axis()*120*dt;
  if (input.axis()) walk.update(dt);
}, () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  walk.draw(ctx, x, 50, 64, 64, input.axis() < 0);
});
loop.start();
// Clean up when finished.
// loop.stop(); input.destroy();
```

| Component | What it does |
| --- | --- |
| `GameLoop` | Runs fixed updates at 120 Hz by default and renders with `requestAnimationFrame`. The time step `dt` is in seconds. |
| `Input` | Handles key bindings, continuous input with `held`, single presses with `pressed`, horizontal movement with `axis`, and multitouch. |
| `moveBody` / `overlaps` | Moves axis-aligned rectangles and checks collisions and overlaps. Supports stationary platforms and `oneWay` platforms you can land on from above. Rotation and rigid-body bounce are outside its scope. |
| `Camera` | Positions the camera with `lookAt` or smoothly tracks a target with `follow`. |
| `Sprite` / `SpriteAnimation` | Crops, scales, and flips images horizontally and advances animation frames. |
| `Assets` | Loads images and JSON and reuses requests for the same resource. |
| `Sound` | Initializes Web Audio with `unlock` and synthesizes effects with `tone`. |
| `Particles` | Creates particles with `emit` and uses `update` and `draw` to show them falling and fading away. |

Run `node tests/runtime.mjs` to check collection of all eight crystals, respawning, winning, and restarting in the bundled level. This logic test uses a stubbed drawing API. If you redesign the level, revisit the jump positions in the test.
