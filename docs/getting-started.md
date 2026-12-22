# Change the fox’s speed and export a playable HTML file

**English** · [日本語](ja/getting-started.md)

[Manual](README.md) · [Editor guide](editor.md) · [CLI reference](cli.md)

Make a copy of *Ember Vale* and change the fox’s running speed from **176 to 220 pixels per second**. Then pack the game into a single file you can play with the development server turned off. You can do this without setting up AI.

## 1. Build the sample

On Linux, macOS, or Windows with WSL2, you’ll need Git, a C++17 compiler, and GNU Make. Linux is the primary development and test environment. If you already started the editor from the [README](../README.md), press **Ctrl+C** in the terminal and skip to step 2 in the same directory.

```sh
git clone https://github.com/Garashia/carol-engine.git
cd carol-engine
make -j4
./carol check
```

Look for `Project OK`. If you have Node.js 22 or later, you can also run `./carol playtest` now. The original scene should print `PASS checkpoint` and `PASS win`.

## 2. Make your own copy

Pick a directory name that doesn’t exist yet. This example uses `moon-run`. The `new` command copies the source and scene currently on disk, including uncommitted edits. Git history, AI settings, job records, and compiled executables stay in the original project.

```sh
./carol new ../moon-run
cd ../moon-run
make -j4
./carol serve
```

Leave the server running and open the URL printed in the terminal, normally [http://127.0.0.1:4173/](http://127.0.0.1:4173/).

## 3. Compare two jumps

1. Press **Play** and hold **→** to run. Press **Space** near the edge of the first platform. Notice where the fox lands, then press **Esc** to return to the editor.
2. In **Scene** on the left, search for `fox` and select **Snow Fox**. On the right, change **Inspector → Movement → Speed** to `220` and press **Enter**.
3. Press **Play** and jump from the same spot. Compare how far the fox travels horizontally with the same initial jump velocity.
4. Press **Esc**, then **Save**. Watch the status at the bottom change from **Unsaved changes** to **Local server**. Choose **Open game** to play the saved scene in a new tab.

You can make the same edit in **Workspace**. Type `fox speed: 220.`, place the cursor on that line, and click **Do it**. Check **Transcript** for the result. Click **Save** to keep the change.

## 4. Export the saved game

Stop the server with **Ctrl+C**. Run these commands in `moon-run`.

```sh
./carol scene get fox
./carol check
./carol pack
```

Check that the first command prints `"speed": 220` and the second prints `Project OK`. Once `pack` finishes, you can open either file directly in a browser.

| File | What you can do |
| --- | --- |
| `build/Carol-Game.html` | Play the game. Send just this file to a friend who wants to play. |
| `build/Carol-Studio.html` | Edit the game. **Save** downloads the scene as JSON. Click the game title at the top left and choose **Import scene** to load it. |

The HTML files include the scene as it was when you ran `pack`. After further edits, save and run `./carol pack` again. If your game uses additional assets or plugins, use the [distribution build](publish.md).

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| `cannot listen` | If the port is in use, run `./carol serve 5173` and open the URL it prints. |
| **Save** downloads a file | This is expected in the standalone editor and static previews. Start `./carol serve`, back up the current scene, then use **Import scene** and **Save** to update the project. |
| `別の変更があります` (the scene changed on disk) | Click the game title and choose **Export scene.json** before reloading. Compare your edits with the version on disk. **Import scene** replaces the whole scene. |
| `playtest` fails after the speed change | The automated route and expected crystal count are specific to the original scene. Run the test in the original `carol-engine` directory and use **Play** to check your edited version. |

Next, [add a behavior to the lantern](behaviors.md), [publish on GitHub Pages](publish.md), or [assign a task to an AI](pipeline.md).
