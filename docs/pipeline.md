# Assign AI work one stage at a time

**English** · [日本語](ja/pipeline.md)

[Manual](README.md) · [Connect providers](providers.md) · [Memory and history](memory.md) · [AI commands](cli.md#ai)

New jobs in Carol 0.4.0 start with no preset roles or execution order. You can mix built-in coding CLIs and [local LLM or cloud API profiles](providers.md) **in any order**. Choose when to assign each stage.

| Workflow | Option at startup | Who chooses the next provider? |
| --- | --- | --- |
| Decide after seeing the results | Leave stages unassigned | You assign each stage with `ai assign` |
| Ask a model for a plan | `--lead PROVIDER` | The model proposes a plan. You approve it or make your own assignments. |
| Schedule the work up front | Repeat `--step PROVIDER MODE ROLE` up to the number of stages | Carol follows your order. You can fill in the remaining stages later. |

For each stage, choose `edit` to allow game changes or `review` for an independent review, then describe the task in your own words. **Reviews are optional.** The mode determines edit permissions. You can use any role description, such as level design, implementation, or testing.

## Choose providers and stage count

The default is three stages. Use `--stages 1` for a single provider. For four stages, make at least four providers available and pass `--stages 4` when starting the job. By default you can use each name once for the main stages. Planning and revisions after a review do not count toward this limit. The examples below use three stages.

`--local-only` restricts both planning and execution to `ollama` and `openai-local` profiles. If fewer than three qualify, the default stage count matches the number available. A local server may still forward requests elsewhere, and an explicit Git `--push` still works. Carol freezes each initial profile and edit scope when the job starts. To add another provider later, register a **new name** and use it directly in `ai assign` for an open slot or `ai handoff` after a checkpoint. For example, choose a local model already installed on your server.

```sh
./carol ai provider add extra ollama llama3.2
./carol ai scope extra web/world.json
./carol ai handoff extra review 'Check the camera references'
./carol ai prompt
```

When a lead is still preparing a proposal, `./carol ai enroll extra` adds the new option to its prompt. A proposal alone cannot enroll providers. Check the `roster` in `ai status`. A newly admitted profile receives its own snapshot of permissions, project notes and independent review context. Other assignments keep their original settings. Local-only jobs continue to reject hosted providers. Reusing an existing name with a different model, endpoint, driver or key variable blocks live invocation. Use another name to change configurations.

> Jobs already in progress from 0.2 or 0.3 keep their original roles and order. Finish a 0.1 job with 0.1, or use `./carol ai abandon` to stop resuming it before starting a new job.

## Start alone, then hand off

`--agent` schedules a single edit. Leave off the execution flag to preview locally. The example uses a live CLI and a report from an earlier test run. Replace the file path with your own or skip the evidence step.

```sh
./carol ai run 'Adjust the chase camera' --agent claude --live
./carol ai evidence .carol/runs/chase/report.json
./carol ai handoff chatgpt review 'Check clipping near walls'
./carol ai prompt
./carol ai resume --live
./carol ai handoff claude edit 'Refine the camera offset'
./carol ai resume --live
```

`handoff` opens a fresh working directory. It never starts a model on its own. On a completed job it appends one stage to the same branch and task. On an open assignment it replaces the current assignment from the last committed snapshot, preserving unfinished edits in their previous directory. Previously admitted profiles, scopes, local-only setting and push policy stay with the job. Use `ai status` to check them. The stage count cannot exceed 99.

To queue repeated names, include `--repeat` on `ai plan` or `ai run`. With explicit steps it defaults to the number supplied. Use `--stages N` for additional empty slots. Reuse also works for lead proposals when enabled.

```sh
./carol ai plan 'Tune movement' --repeat \
  --step gemini edit 'Change acceleration' \
  --step claude review 'Check touch controls' \
  --step gemini edit 'Compare the revised movement'
```

The first report keeps its provider name. Later assignments by the same provider use the stage number, e.g. `3-gemini.md`. Each accepted stage also records commit IDs and local Git file statistics in `NAME.changes.txt`, available through `ai history JOB NAME.changes.txt`. Previous reports still require explicit disclosure.

`ai evidence FILE` attaches a snapshot of one JSON object up to 64 KiB, replacing any current attachment. Use it on a manual or failed assignment, an unassigned slot or after completion for the next handoff. A review receiving evidence sees it immediately. Include only data intended for that recipient. The next live invocation gets the JSON, including file names, but Carol does not read any image paths from it. The attachment stays for retries and follow-ups within that assignment. Advancing or replacing the assignment clears it. Use `ai evidence --clear` to detach before resuming. Local history retains the snapshot and any prompt records. The attachment is not committed by Carol, but the recipient could quote it in a public report.

## 1. Assign one stage at a time

Use a Git repository with an initial commit and a configured user name and email address. Include `/.carol/` in `.gitignore` and check that `git status --short` prints nothing. Run all Carol commands below from **the root of the original project**.

<details>
<summary>Create the first commit in a game copied with carol new</summary>

Run these commands in the copy. Skip this step if the project is already under Git version control.

```sh
git init -b main
git add .gitignore Makefile README.md LICENSE src docs examples web tests
git diff --cached --stat
```

Review the staged files for secrets or assets you cannot share. Once the files are ready, commit them locally.

```sh
git commit -m 'Record the initial game'
git status --short
```

You can work locally without a GitHub connection. Set up an `origin` remote separately if you want to use `--push`.

</details>

```sh
./carol ai run 'Make platform edges easier to see in the moonlit level' --manual
./carol ai status
```

When `phase` is `unassigned`, Carol is waiting for an assignment. There is no provider working directory yet. Even with `--live`, Carol waits until you choose a provider before calling a model.

```sh
./carol ai assign claude edit 'Adjust platform colors so they stand out against the dark background'
./carol ai status
./carol ai prompt
```

1. Open the **`worktree`** path from `status`. Leave `checkout` alone. Carol uses it to manage commits.
2. Follow the instructions from `prompt` and edit files in `worktree`. At its root, write **`REPORT.md`** with your changes, tests, and anything still unverified. Keep it within 16 KiB.
3. Run `./carol ai resume --manual`. Carol validates and commits the work without calling an external AI.
4. When the next stage becomes `unassigned`, choose the next provider based on what you learned.

For example, you can check the new colors in play and then make a further adjustment.

```sh
./carol ai assign gemini review 'Check whether you can spot the next platform while running'
./carol ai status
# Write the test results in REPORT.md in the new worktree.
./carol ai resume --manual

./carol ai assign chatgpt edit 'Outline the platform edges and check visibility'
./carol ai status
# Edit the game and write REPORT.md in this new worktree.
./carol ai resume --manual
./carol ai status
```

Check `status` for the working directory at every stage. To have an authenticated external CLI perform the work, use `./carol ai resume --live`.

### Change an assignment

You can reassign a stage with `ai assign` while it is stopped in `manual` or `failed`. These two commands switch the same stage from Claude to Gemini.

```sh
./carol ai assign claude edit 'Adjust the colors'
./carol ai assign gemini review 'Inspect the screen before any color changes'
```

Carol prepares a fresh directory and keeps the previous uncommitted edits separately. The new provider starts from the committed game. Moving a provider up from a later stage leaves that later assignment open. A provider that has completed a stage cannot be assigned again.

## 2. Ask a model to propose a plan

This example starts a separate job. Only one job can run at a time in each project. The `--live` command calls the selected model and may incur charges.

```sh
./carol ai run 'Keep collected crystals after a fall' --live --lead chatgpt --pause
./carol ai proposal
```

Here, ChatGPT reads the task, shared notes, and game files and writes `PLAN.txt`. Carol rejects game changes during planning. Planning happens outside the three stages, so the lead can also take any position in the sequence.

```text
gemini review Check the fall and respawn sequence and report when the crystal count changes
claude edit Preserve the crystal count when respawning at a checkpoint
chatgpt review Verify that respawning and starting a new run behave differently
```

In `PLAN.txt`, write **one provider name, mode, and task per line**, separated by spaces. Use each name once unless --repeat is enabled. Include at least one line and at most as many lines as there are stages. You can assign the remaining stages later. To try this manually, use `--manual` in place of `--live`, save the example as `PLAN.txt` at the root of the `planning` stage's `worktree`, and run `./carol ai resume --manual`.

When the job stops at `proposed`, read the plan with `./carol ai proposal` and choose one of the following.

- **Accept the plan** with `./carol ai approve`. Carol prepares the first working directory.
- **Discard the plan** by making an assignment such as `./carol ai assign claude edit 'Fix respawning'`.

Both options leave you in control of when to call a model. Review the next instructions with `./carol ai prompt`, then use `./carol ai resume --live` or continue manually. Because this example uses `--pause`, Carol stops between stages even when the next provider is already scheduled. Use `ai assign` at that point to change the assignment.

### Test the game before the next assignment

For an Ember Vale scene change, check the `checkout` field in `./carol ai status` when `--pause` stops the job. Replace `.carol/ai-1234` in this command with that path.

```sh
./carol playtest checkpoint --scene .carol/ai-1234/web/scene.json --json
```

This test requires Node.js 22 or later. Exit codes are 0 for success, 1 for a mismatch with expected results, and 2 for input errors. `--scene` loads a different JSON file while using the game code from the project where you run the command. The test skips rendering and plugins. See [playtesting between stages](playtest.md#between-stages).

## 3. Schedule stages in advance

Carol works through `--step` options in the order you give them. Optionally, save instructions you want to reuse with `ai role`. Specify `@saved` as the role in `--step` or `ai assign` to use them.

```sh
./carol ai role gemini 'Implement controls and collision detection'
./carol ai run 'Make a platform glow briefly when the player lands on it' --manual \
  --step chatgpt edit 'Adjust the platform layout' \
  --step gemini edit @saved \
  --step claude review 'Check the visuals just after jumping and landing'
```

Choose either `--lead` or `--step`. Switching this example from `--manual` to `--live` hands the work to the external CLIs. Sign in first and use only projects you trust. Run `./carol doctor` to locate the executables.

| Provider name | CLI |
| --- | --- |
| `gemini` | Gemini via Antigravity CLI (`agy`). To use Gemini CLI directly, run `export CAROL_GEMINI_CLI=gemini`. |
| `chatgpt` | OpenAI Codex CLI |
| `claude` | Claude Code |

- **`--live`** may send code and instructions to external services. Planning, revisions, and retries can all consume quota or incur charges.
- **`--revise`** at startup lets each reviewer make changes in a separate working directory after Carol saves the initial review. At completion, the number of commits still matches the stage count, including jobs with planning or revisions.
- **`--push`** sends the changes, reports, and parent commits for each stage to a dedicated branch on `origin`. Carol checks that the remote commit ID matches before continuing. Reports in a public repository are public too. [Publishing the game](publish.md) is a separate operation.
- **When resuming**, choose `--manual` or `--live`. Include `--push` on every `resume` if you started with it. Otherwise omit it. Leave out the other startup options.

## 4. Preview prompts and limit edits

```sh
./carol ai memory set rules 'Players must be able to finish using touch controls alone'
./carol ai memory add failure gemini 'Collected crystals used to reappear on respawn'
./carol ai scope gemini web/game.js web/modules/
./carol ai plan 'Adjust crystal collection'
./carol ai project gemini 'Adjust crystal collection'
./carol ai project gemini 'Adjust crystal collection' --review
```

`plan`, `project`, and `run` without an execution mode keep the preview local. Compare the two `project` commands to see how an independent review omits `failure` and `decision` notes. To keep a previous provider's conclusions out of the review, leave them out of the shared task and role instructions too.

Carol snapshots notes and edit scopes when each provider joins a job. Configure `scope` per provider. A file path matches exactly, and a directory ending in `/` includes its contents. The example limits Gemini's edits to `web/game.js` and `web/modules/`. The initial independent review is read-only regardless of scope. To restore the default `web/` and `extensions/` scope for future jobs, run `./carol ai scope gemini --reset`.

You can also inspect roles and scopes in the editor's **AI Pipeline** panel. Keep secrets out of role instructions. See [provider notes and history](memory.md).

## 5. Handle a request for history

A coding CLI or a person working manually can request history once during the initial pass of a stage. At the root of the working directory, write `REQUEST.txt` explaining what you need and why, in up to 4 KiB. An `edit` stage can defer `REPORT.md` until after the response. **A `review` stage must submit its independent `REPORT.md` alongside the request.** Carol saves that review before sharing any history.

When `phase` becomes `waiting`, read the request and inspect any report you might share. Replace `1234` with the `id` from `status`.

```sh
./carol ai status
./carol ai request
./carol ai history 1234
./carol ai history 1234 gemini.md
```

Choose **one** response.

| Choice | Command |
| --- | --- |
| Share only Gemini's report from this job | `./carol ai provide current gemini.md` |
| Share only ChatGPT's report from an earlier job, 1234 | `./carol ai provide 1234 chatgpt.md` |
| Continue without sharing a report | `./carol ai deny` |

You can share a saved provider report such as `gemini.md`, `chatgpt.md`, or `claude.md`, or an initial review such as `gemini-review.md`. Models connected over HTTP cannot request history themselves. Neither `provide` nor `deny` calls a model. Check `./carol ai prompt` and resume with `./carol ai resume --live`, or finish the manual work and report in the current `worktree` and run `./carol ai resume --manual`. Match the original `--push` setting and omit `--revise` when resuming.

When a reviewer requests history, Carol gives the reviewer a separate directory with the initial review and your response. Unless you enabled `--revise` at startup, the game stays read-only and Carol continues to omit `decision` and `failure` notes.

## 6. Find job files and resume work

| Location | Contents |
| --- | --- |
| `.carol/views-1234/` | Provider working directories built from tracked files in `web/` and `extensions/`. Each starts with a single snapshot commit and no remote. |
| `.carol/ai-1234` | Git working tree where Carol commits changes and reports. |
| `.carol/history/1234/` | Local records of the task, provider prompts, reports, requests, job state, and errors. Carol does not record full conversations with external CLIs. |
| `handoff/1234/` | Reports on the job branch, named after each provider (for example, `local-fox.md`). If a review has a follow-up, `NAME-review.md` holds the initial report. |

Run `./carol ai history` to list jobs or `./carol ai history 1234` to list records for that job. Append a filename to read a record. Carol keeps the local records in `.carol/` out of commits. Reports remain in Git history, so leave out anything you want to keep private.

**Provider directories offer no OS-level sandboxing.** Depending on its permissions, an external CLI may access files outside its directory. Check its permissions and the data it sends before running it. Carol stops on out-of-scope edits, symbolic links, some private key filenames, empty reports, invalid scenes, and errors from `git diff --cached --check`. These checks cannot rule out secrets in file contents.

`./carol ai status` returns JSON with `id`, `branch`, `worktree`, `checkout`, `phase`, the latest `head`, and the status of each stage. `stages` is the stage count, `steps` describes the individual stages, and `alternatives` lists candidates beyond the selected stage count.

- At `failed`, inspect the error and any remaining changes in the working directory. `resume --live` retries the failed provider. `resume --manual` validates your manual fixes and stops at the next stage.
- At `pushing`, check authentication and GitHub permissions. Resuming retries the push and verification of the same commit.
- `ai abandon` ends a paused job. It leaves the working tree, branch, and previously pushed changes in place.
- Carol stores job state locally in `.carol/ai-job`. It cannot automatically resume on another computer or run as a persistent service in GitHub Actions.

## 7. Review and merge the changes

When `phase` is `done`, the job is complete and the original branch is unchanged. Replace `1234` with the ID from `ai status` and the 3 in `~3` with the number of completed stages.

```sh
git diff carol/ai-1234~3..carol/ai-1234
# Optionally open a pull request if you pushed the branch to GitHub.
gh pr create --head carol/ai-1234 --fill
```

After reviewing the diff and playtesting, merge on GitHub or run `git merge --ff-only carol/ai-1234` on the original branch. When you no longer need the dedicated working tree, remove it with `git worktree remove .carol/ai-1234`. Provider directories and local history remain separate.

## Tests and references

`bash tests/pipeline.sh ./carol` uses temporary repositories, a local bare remote, and mock CLIs. It runs without sending data to AI services. Check the available options and sign-in instructions for your installed CLI versions.

- [Gemini CLI headless mode](https://geminicli.com/docs/cli/headless/)
- [Antigravity CLI headless mode](https://antigravity.google/docs/cli/headless/)
- [Codex CLI](https://developers.openai.com/codex/cli/) and `codex exec --help`
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference)
