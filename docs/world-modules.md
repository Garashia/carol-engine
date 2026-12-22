# Editable 3D systems

[日本語](ja/world-modules.md) · [3D world format](world.md)

Run `./carol world init` once in a stock 2D checkout, or use a project created with `--3d`. Edit the project’s own files under `web/world/`. Reload the browser while running `./carol serve`. With `preview`, rebuild first. A coding agent can edit these modules within its permitted paths. HTTP world patches edit JSON only. Review changes to JavaScript and GLSL before running a project.

## Replace a single primitive

These project modules contain the actual functions invoked by [world.js](../web/world.js). Reload after editing them.

| File | Functions to edit |
|---|---|
| [objects.js](../web/world/objects.js) | material for shading, light for illumination, mesh for primitives and GLBs, place for transforms and LOD setup, collider for static bounds, player for the avatar |
| [camera.js](../web/world/camera.js) | camera for projection, layout and viewport for multi-view output, pose for default behavior, selectLOD for choosing a level per view |
| [hud.js](../web/world/hud.js) | element for screen layout, bind for interactions, update for live labels |
| [movement.js](../web/world/movement.js) | controls for input translation and controller for movement and collision response |

The standard collider supplies an axis-aligned box. Change the controller and diagnostics too if you switch to another shape. Camera selection runs per rendered output, including texture feeds.

## Change a camera algorithm

Replace the exported `pose` function in [systems.js](../web/world/systems.js) to swing the sample’s surveillance camera around the player.

```js
export function pose(self, id, camera) {
  if (id !== 'watch') return;
  const p = self.actor.position;
  const angle = self.time * 0.3;
  camera.position.set(p.x + 8 * Math.cos(angle), p.y + 6, p.z + 8 * Math.sin(angle));
  camera.lookAt(p);
}
```

The three synchronous hooks receive the same state object.

| Hook | Timing | Example |
|---|---|---|
| setup(self) | Once before drawing | Find a mesh via self.scene.getObjectByName('orb') |
| update(self) | After movement on each unpaused simulation tick | Animate with self.time or integrate using self.dt in seconds |
| pose(self, id, camera) | After default camera positioning and before LOD selection | Override a shot for an individual camera |

A camera may render once for a feed and again for a viewport. Advance animation in update to keep both outputs synchronized. The state also exposes world, input, pilot, playerId, actor, obstacles, cameras, feeds, screens, materials, lods, renderer, active and frames. Static collision bounds are cached at creation. If you animate a solid, update its bounds too. Edit [movement.js](../web/world/movement.js) to change input or collision response.

## Change the rendering order

Edit [passes.js](../web/world/passes.js). The function runs when a camera first draws. Each array entry is a GLSL fragment body. Use the same stage for several operations to save texture transfers. Separate stages let the next shader sample the previous result.

```js
export function passes(id, spec) {
  if (id === 'watch') {
    return [grade, 'c *= 0.90 + 0.10 * sin(v.y * 400.0 + time * 5.0);'];
  }
  return [bloom + grade];
}
```

Available variables include linear RGB `c`, UV `v`, sampler `source`, inverse resolution `stepUV`, simulation seconds `time`, and camera values `bloom`, `mono`, `exposure`, `vignette`. Return an empty list for a plain copy. [compositor.js](../web/world/compositor.js) manages intermediate buffers and output color conversion. The default chain is linear. Branching, history textures and custom uniforms require changes in that module.

## Observe a reproducible run

A local browser controller may set `window.__CAROL_DEV__ = {manual:true}` before page scripts run. Ordinary game launches keep automatic animation and expose only `window.carolWorld()` telemetry. Wait for `window.carolDev` before calling its methods.

```js
const dev = window.carolDev;
dev.input({type:'key', code:'KeyW', down:true});
dev.step(30);
dev.input({type:'reset'});
dev.input({type:'click', id:'cam1'});
dev.step(0);
console.log(dev.inspect('player'), dev.inspect('camera'));
```

- Inspect all for a summary with up to 32 HUD elements. Full sections are scene, player, camera, collisions, ui, lod and performance. Use `inspect('id:main')` for a component’s definition. Snapshots are detached from live state.
- Other inputs are `{type:'stick',x,z}` with axes in −1…1 and `{type:'look',dx,dy}` in pixels. A sprint button click takes an extra boolean down. Reset releases held inputs. Reload to reset the world.
- `step(count,dt,renderEach)` runs up to 60,000 ticks. Default dt is 1/60 second, maximum 0.1. Only the last tick draws unless renderEach is true. Zero ticks redraws the current state. Use fixed steps and avoid wall-clock time or unseeded randomness in custom scripts for repeatable motion.
- After warming up, call `resetStats()`, then `step(60,1/60,true)` and `inspect('performance')`. frameMs is mean CPU submission time per draw of the full scene, p95Ms covers the latest 240 renders, drawCalls and triangles cover all outputs of the last render. These timings do not measure GPU completion. FPS includes wall-clock gaps between commands. elapsed is simulated seconds and elapsedMs is wall time spent inside advancement calls.
