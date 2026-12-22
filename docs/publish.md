# Export and share a game

**English** · [日本語](ja/publish.md)

[Manual](README.md) · [Create a single HTML file](getting-started.md#4-export-the-saved-game) · [Distribution commands](cli.md#distribution)

## Choose an export format

Click **Save** in the editor first. All three commands below read the saved scene and run locally.

| Goal | Command | Result |
| --- | --- | --- |
| Share one file | `./carol pack` | Give players `build/Carol-Game.html` and editors `build/Carol-Studio.html`. |
| Include custom assets or plugins | `./carol build` | Serve the contents of `dist/` on a web server. The build omits the editor. |
| Check the game before sharing | `./carol preview` | Rebuild and [play locally](http://127.0.0.1:4174/). Press Ctrl+C to stop. |

`pack` supports the bundled module layout. In standalone Studio, **Save** downloads the scene as JSON. Click the game title at the top left and choose **Import scene** to load a scene or **Export game.html** to export the current game. Use the C++ CLI for AI jobs and GitHub publishing.

Put custom modules in `web/modules/` and assets in `web/assets/`. Use `build` if either directory exists, even if empty, or if you registered plugins. The `build`, `preview`, and `publish` commands regenerate `dist/` every time. Edit files in `web/`. If you see `unmanaged dist/ exists`, inspect the existing directory and move it somewhere safe.

## Publish to GitHub Pages

Carol puts your game in a separate public repository and leaves the development repository’s visibility unchanged. It omits your local Git history and AI handoff notes. Anyone can download the published JavaScript, scene, assets, Lua or WebAssembly plugins, and deployment history.

### 1. Inspect the files

Run the following from the project root. Replace `PLAYER` with your GitHub username or an organization you manage, and `ember-vale` with a new repository name for this game.

```sh
./carol publish PLAYER/ember-vale
```

This builds locally and lists the files without contacting GitHub. Inspect `dist/`. Carol rejects symlinks, dotfiles other than `.nojekyll`, and certain key files, but it cannot detect secrets embedded in code or JSON. Keep API keys out of your game.

### 2. Publish for the first time

You’ll need Git 2.28 or later and the [GitHub CLI](https://cli.github.com/). Sign in with `gh auth login --hostname github.com` and check the account with `gh auth status`. The account needs permission to create public repositories, push code, and enable Pages.

**`--public` publishes immediately without a confirmation prompt.**

```sh
./carol publish PLAYER/ember-vale --public
```

1. Carol creates a public repository. It stops if the name is already in use.
2. From a temporary Git repository, Carol pushes the game and its `.carol-pages` file list to `main`.
3. Carol configures Pages to serve the root of `main` and prints the URL returned by GitHub. Deployment may take time. Check **Actions** and **Settings → Pages** in the new repository.

Carol supports project sites on GitHub.com. Account sites such as `PLAYER/PLAYER.github.io` and custom domain configuration are outside its scope.

### 3. Update or recover a deployment

```sh
./carol publish PLAYER/ember-vale --public --update
```

This replaces the published game with a fresh build. Files you removed from the build disappear from the latest public version. Earlier revisions remain in Git history.

- Carol stops if the destination is private, the file list is missing, someone edited the deployment manually, or the Pages source changed. It never force-pushes. To keep manual changes, bring them into your project and publish to a new repository.
- If the push succeeded but enabling Pages failed, **the files are already public**. Check permissions and retry with `--public --update`. An unchanged build creates no extra commit.
- If the operation failed after creating the repository but before the first push, an empty public repository may remain. Check its state on GitHub, fix the authentication or permission issue, and retry the first publication under a different name.

See [gh repo create](https://cli.github.com/manual/gh_repo_create), [gh api](https://cli.github.com/manual/gh_api), and the [GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages#create-a-github-pages-site). Run `bash tests/publish.sh ./carol` from the project root to test publishing offline.
