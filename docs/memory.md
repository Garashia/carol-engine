# Choose what each AI sees and inspect job history

**English** · [日本語](ja/memory.md)

[Manual](README.md) · [Assign AI work](pipeline.md) · [AI commands](cli.md#ai)

In Carol 0.4, you choose each assignment per job. Carol selects notes by recipient and by the work the recipient will do. For example, everyone can see the rule to play the victory sound once when the player collects the last moon shard. An independent reviewer can check that rule without seeing the cause of a previous double playback.

## Set shared requirements and targeted notes

```sh
./carol ai memory set vision 'Collect moon shards to restore the full moon in the night sky'
./carol ai memory set rules 'Play the victory sound once when the player collects the last shard'
./carol ai memory set interfaces 'collect(id) returns true only on the first pickup'

./carol ai memory add task all 'Check the effect when the player picks up the last shard'
./carol ai memory add failure chatgpt 'The sound played every frame while the player touched a shard'
./carol ai memory add interface chatgpt 'Count calls to sound.play during the test'
./carol ai memory add decision all 'Keep collected IDs for the duration of the stage'
./carol ai memory list
```

- `set` replaces one shared field. Use `vision` for the goal, `rules` for game rules and `interfaces` for shared APIs. For example, `./carol ai memory clear rules` empties the rules field.
- `add KIND RECIPIENT 'TEXT'` adds a note and returns its number for later removal. The kinds are `decision`, `failure`, `interface` and `task`. Target `all`, `gemini`, `chatgpt`, `claude` or a [registered profile name](providers.md). Removing a profile leaves its notes in place. If you reuse a name, Carol applies the old notes, so remove any that no longer apply.
- `list` shows all entries. To delete note 2, run `./carol ai memory remove 2`. Notes persist until you remove them, even after a task is complete.

## Preview a prompt

```sh
./carol ai project chatgpt 'Finish the effect for the last shard'
./carol ai project chatgpt 'Finish the effect for the last shard' --review
./carol ai project gemini 'Finish the effect for the last shard' --review
```

Compare the first two prompts. The regular ChatGPT assignment includes the repeated sound issue. The independent review omits it. Both include the instruction to count calls to `sound.play`. In the third prompt, Gemini receives no notes addressed to ChatGPT. The `project` command previews a prompt without making an assignment or sending data to a model.

| Information | Planner | Regular work or revision | Independent review |
| --- | --- | --- | --- |
| Shared goal, rules and APIs | Yes | Yes | Yes |
| Tasks and interfaces for everyone | Yes | Yes | Yes |
| Tasks and interfaces for this recipient | No | Yes | Yes |
| Decisions and failures for everyone or this recipient | No | Yes | No |

To choose the next assignment yourself, start an unassigned job with `./carol ai run 'Finish the effect for the last shard' --manual`. Then use `./carol ai assign chatgpt review 'Check how many times the sound plays'` to assign an independent review. To ask an AI to propose the stages first, see the [sequential workflow](pipeline.md).

Notes follow the recipient's name. If you reassign a stage, the replacement does not inherit the previous recipient's notes. Put requirements everyone needs in a shared field or address them to `all`. Reviewers can still see any explanation of a past failure that you include in the task itself or in a shared field.

Carol allows up to 24 KiB of selected notes per recipient after escaping characters such as quotes and line breaks. If an update exceeds the limit, Carol rejects it and keeps the previous contents. Carol snapshots notes for the initial providers at job start and for a new profile when it joins. Changes to a provider’s notes after that snapshot apply to the next job.

## Read job history

```sh
./carol ai history
./carol ai history 1234
./carol ai history 1234 state.json
```

These commands list jobs, list one job's files, and show its latest state. Replace `1234` with an ID from the first command. Replace `state.json` with another listed filename to read that record. The limit is 2 MiB per file and 4 MiB for prompt snapshots that include a scene. When a file changes, Carol keeps older versions with suffixes such as `.rev-1` and `.rev-2`.

A coding CLI or a person working manually can request an earlier report. If a job pauses for a request, run `./carol ai request` to read the question. HTTP models cannot request history themselves.

- To share Gemini's report from this job, run `./carol ai provide current gemini.md`. For a previous job, replace `current` with its ID.
- To continue without sharing a report, run `./carol ai deny`.
- Before resuming, inspect the actual instructions with `./carol ai prompt`.

Carol stores notes locally under `.carol/memory/` and history under `.carol/history/<job-id>/`. The next job does not automatically receive the full history. Use `memory add` to carry over selected details. Deleting a note leaves earlier history intact.

Recipients control which notes appear in a prompt. They do not restrict file access. With `--live`, the selected CLI or HTTP endpoint receives the included information. Keep secrets out of notes. See the [sequential workflow](pipeline.md) for handoff files and GitHub uploads.

## Use memory from C++

In `src/memory.hpp`, `carol::memory::project()` returns the regular notes for Gemini, ChatGPT and Claude in that order, regardless of execution order. For a registered profile, pass its name, as in `project("local-fox")`. Use `review("gemini")` for the independent review notes of a specific recipient and `planning()` for the shared information used to propose a plan. Save a record with `archive(job, filename, text)` and retrieve it with `lookup(job, filename)`. The caller must coordinate concurrent writes.
