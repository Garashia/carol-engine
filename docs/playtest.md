# Playtest Ember Vale

**English** · [日本語](ja/playtest.md)

[Manual](README.md) · [Game controls](runtime.md#play-ember-vale) · [Regression tests](CONTRIBUTING.md#run-the-regression-suite)

Run these commands from the project root with Node.js 22 or later. The tests run without a browser, AI, or extra packages.

```sh
./carol playtest --list
./carol playtest
./carol playtest checkpoint
./carol playtest win --json
```

Omit the scenario name to run both tests. With the bundled `web/scene.json`, the runner holds Right and jumps when the fox is on the ground past each preset X coordinate. Each scenario runs for at most 540 frames at 60 frames per second.

| Scenario | Route and success criteria |
| --- | --- |
| `checkpoint` | Jump twice, pass the lantern, and fall. After one death, respawn at `camp` with all four crystals collected before the fall. |
| `win` | Jump eight times, pass the lantern, collect all eight crystals, and reach the gate without dying. |

## Between stages

Check `./carol ai status`. If `checkout` is `.carol/ai-1234`, use the command below to test the scene recorded so far. To include edits still in progress, point `--scene` at `web/scene.json` inside the active `worktree`.

```sh
./carol playtest checkpoint --scene .carol/ai-1234/web/scene.json --json
```

`--scene` accepts a JSON file up to 2 MiB inside the project. The runner uses `web/game.js` and `web/engine.js` from the project where you run the command. It skips plugins and ignores game code next to the alternate scene. [Use a browser](runtime.md) to verify graphics, sound, and device input.

If the game code also changed, review the diff before running it. The second command below runs the tests and game code from `checkout` in a subshell, leaving your terminal in the original project for the next assignment.

```sh
git diff HEAD carol/ai-1234 -- web/
(cd .carol/ai-1234 && ../../carol playtest --json)
```

Exit codes are `0` for success, `1` for a failed scenario, and `2` for invalid arguments or scene loading errors. With `--json`, check the overall `passed` flag and each entry in `results`. Compare `expected` with `actual`, then inspect `frame`, `player`, and `jumpsTaken` to see how far the fox got.

## Why a win can still fail the test

The test checks the entire route. In the [getting started guide](getting-started.md), changing only the fox’s `speed` from 176 to 220 shifts the landing points. In Carol 0.4.0 the `win` scenario still reaches the gate, but the fox picks up seven of the eight expected crystals.

Compare `--json` output from the original and edited projects. If the change is intentional, adjust the jump positions or expectations in the [scenario definitions](../tests/playtest.mjs). After changing the bundled scenarios, run `node tests/playtest_test.mjs ./carol` to check repeatability and failure reporting.
