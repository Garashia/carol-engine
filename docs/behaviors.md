# Object behaviors

**English** · [日本語](ja/behaviors.md)

[Manual](README.md) · [Add an action in the Inspector](editor.md#boost-jumps-at-the-lantern) · [Scene commands](cli.md#scene)

Make the fox jump higher after touching the lantern. In `web/scene.json`, the lantern's `camp` object holds the event that triggers the behavior, the objects it affects, and the changes it makes.

```json
{
  "id": "camp", "name": "Waystone", "type": "checkpoint",
  "x": 559, "y": 196, "w": 28, "h": 57,
  "on": {
    "activate": [
      {"target":"fox", "jump":460},
      {"target":"fox", "burst":"#74c5ff"},
      {"minScore":4, "tone":990}
    ]
  }
}
```

When the lantern activates, the first two actions always run. The tone plays only if the player has collected at least four crystals. The original scene gives the lantern a blue burst and a conditional tone, and the first crystal a pink burst.

## Try the lantern

Use the [Inspector](editor.md) or the commands below. `scene on` replaces the entire action list for the specified event. `scene off` removes the list. Both commands save directly to the scene file.

```sh
./carol scene get camp
./carol scene on camp activate '[{"target":"fox","jump":460},{"target":"fox","burst":"#74c5ff"},{"minScore":4,"tone":990}]'
./carol check
./carol serve
```

Click **Play** in the browser and compare your jumps before and after reaching the lantern. During play, run `game inspect.` in **Workspace** to see the value of `player.jump`. Press Ctrl+C in the terminal to stop the server.

```sh
# Remove the lantern behavior
./carol scene off camp activate
# Restore the effects from the original scene
./carol scene on camp activate '[{"burst":"#74c5ff"},{"tone":990,"minScore":4}]'
```

### Reveal the gate with a crystal

Start with the gate disabled and make it appear when the player picks up the last crystal on the map, `shard8`. Use `scene patch` to update both objects together.

```sh
./carol scene patch '[{"id":"gate","enabled":false},{"id":"shard8","on":{"collect":[{"target":"gate","enabled":true},{"target":"gate","burst":"#ffe278"}]}}]'
./carol playtest win
```

This rule checks whether the player collected `shard8`. To require all eight crystals in any order, use `{"target":"gate","enabled":true,"minScore":8}` in the `collect` list of **every crystal** in place of the unconditional gate action. Carol checks the score only when an event fires.

Run these commands to restore the original gameplay.

```sh
./carol scene set gate enabled true
./carol scene off shard8 collect
```

## Preview a patch

This preview prints the entire scene as it would look after saving. It leaves the file on disk unchanged. Remove `--dry-run` when you're ready to save.

```sh
./carol scene patch '[{"id":"fox","speed":195},{"id":"camp","x":565}]' --dry-run
```

A patch is an array of changes to existing objects. Each ID may appear once. You can change `name`, `x`, `y`, `w`, `h`, `on`, the player's `speed` and `jump`, and `enabled` on any object except the player. Omitted fields keep their values. Supplying `on` replaces that object's entire set of behaviors. Use `"on":{}` to clear it. IDs and types cannot change in a patch.

Carol rejects the entire patch if any target is missing, any value is out of range, or any event is invalid. The Inspector uses this format for property edits, as do [models connected over HTTP](providers.md). Model responses have no field for executable commands.

## Events

| Object type | Event | When it fires |
| --- | --- | --- |
| `shard` | `collect` | Just after Carol marks the crystal as collected and adds one point |
| `checkpoint` | `activate` | Just after saving a new respawn point. Staying at the same checkpoint does not trigger it again |
| `platform` | `land` | When the player lands from the air, including first contact with the ground at the start of play |
| `spikes` | `hit` | When the player touches spikes, just before respawning |
| `player` | `respawn` | Just after Carol resets the player's position and velocity following a fall or contact with spikes |
| `goal` | `enter` | When the player enters the gate and wins |

## Actions

An event runs 1–8 actions in order. Each action has exactly one effect from the table. Two optional fields apply to all effects. `target` is an existing ID and defaults to the object that triggered the event. `minScore` is an integer from 0 to 2,000 and defaults to 0.

| Effect | Value | Target and result |
| --- | --- | --- |
| `burst` | `"#RRGGBB"` | Emit particles of the given color at the target's center |
| `tone` | 80–2,000 Hz | Play a short tone. Position does not affect volume |
| `enabled` | `true` or `false` | Toggle visibility and collisions together on any object except the player |
| `speed` | 1–3,000 px/s | Set the player's running speed |
| `jump` | 1–3,000 px/s | Set the player's initial jump speed |

Any object except the player can also have an initial `enabled` value. The default is `true`. Disabled crystals still count toward the total. Re-enabling a collected crystal does not let the player collect it again. The player falls through disabled platforms, so take care when disabling the ground beneath a checkpoint.

Changes last for the current play session and survive respawns. Restarting the game restores the scene's initial values. Actions cannot run JavaScript, arbitrary expressions, or external commands. To customize input or physics, see the [runtime](runtime.md) and [extensions](extensions.md).

## Design references

The htmx essay [Locality of Behaviour](https://htmx.org/essays/locality-of-behaviour/) and its [hx-trigger](https://htmx.org/attributes/hx-trigger/) and [hx-target](https://htmx.org/attributes/hx-target/) attributes inspired the decision to keep triggers and targets close to the object. Carol uses its own JSON syntax for `on`. The game handles events locally, with no htmx dependency or HTTP requests for these actions.
