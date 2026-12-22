# Connect local LLMs and cloud APIs to Carol

**English** · [日本語](ja/providers.md)

[Manual](README.md) · [Assign AI work](pipeline.md) · [AI commands](cli.md#ai)

An assistant can [delegate a single scene task](agent.md) using [server discovery](model-discovery.md) or [a GGUF file](local-model.md). For persistent named connections, follow the steps below.

Give each model connection a name, then use that name when assigning work. For example, a model running on your PC as `local-fox` can edit a scene in one job and review it in another. **Players need no LLM or API key.**

| Connection | How to select it in Carol | What it can do |
| --- | --- | --- |
| Local inference server | A profile registered with `ollama` or `openai-local` | Propose a plan, change properties on existing scene objects, review a scene |
| Hosted API | A profile registered with `openai`, `anthropic`, `gemini` or `openai-compatible` | The same tasks as a local server, without installing the vendor's coding app |
| [Coding CLI](pipeline.md) | The built-in name `chatgpt`, `claude` or `gemini` | Inspect source files in the working folder and edit code or assets within the allowed scope |

Carol's C++ tool runs `curl` to make HTTP requests. Each profile pairs a built-in driver with a model for use during development. No files are required in the browser's `web/plugins/` directory. Run Carol commands from the project root after building the CLI. Start inference servers separately.

[Local servers](#choose-a-local-server) · [Cloud APIs](#connect-to-cloud-apis) · [Multiple models](#combine-models) · [Troubleshooting](#manage-profiles-and-troubleshoot)

## Configure HTTP profiles

`ai provider add` creates `.carol/providers.json` in the format below. Use the CLI to add a profile while keeping the others. If you edit the file by hand, include all four strings in each profile. Leave `base` or `keyEnv` empty to use the driver's default.

```json
{
  "local-fox": {"driver":"ollama","model":"qwen2.5-coder:7b","base":"","keyEnv":""},
  "studio": {"driver":"openai-local","model":"moon","base":"http://127.0.0.1:1234/v1","keyEnv":""}
}
```

Run `./carol ai provider list` to reload the file and check the endpoints and model names. **Keep keys and tokens out of this file.** Inspect `base` and `keyEnv` carefully in profiles you receive from others. Carol sends the environment variable's value to that endpoint in an authentication header.

You can switch HTTP profiles without passing API keys to Lua or Wasm code in the game. To support a new protocol, implement [endpoint selection, requests and response handling](../src/llm.cpp) in C++, rebuild Carol and run the [transport tests](../tests/llm_transport.py).

## Run one stage with Ollama

1. Install [Ollama](https://docs.ollama.com/cli). If the server is not already running, start it in the app or in a separate terminal.
2. Choose an installed chat model. This example uses [Qwen2.5-Coder](https://ollama.com/library/qwen2.5-coder). If you already have a model, skip `pull` and use its name from `ollama list`.
3. Register the model with `add`. **`provider test` makes one real inference request.** It sends the fixed prompt `Reply with the single word OK.` without any project data.

```sh
# Run in a separate terminal if starting the server manually.
OLLAMA_NO_CLOUD=1 ollama serve
```

```sh
# Downloading a model requires a network connection and disk space.
ollama pull qwen2.5-coder:7b
ollama list
./carol ai provider add local-fox ollama qwen2.5-coder:7b
./carol ai provider list
./carol ai provider test local-fox
```

A local server can forward requests to the cloud for some models. For on-device inference, choose a model stored on your machine and disable [Ollama's cloud features](https://docs.ollama.com/faq). If the app is running, change the **server's settings** and restart it. Setting an environment variable only in the terminal running Carol has no effect on a separate server process.

### Try another Ollama model

Run `ollama pull` with your chosen model tag before registering it. Memory requirements and context lengths vary by model. These commands illustrate registration. Editing and review have not been verified on every listed model.

| Model on Ollama | Register with Carol |
| --- | --- |
| [Gemma 3](https://ollama.com/library/gemma3) | `./carol ai provider add gemma-local ollama gemma3:4b` |
| [Llama 3.2](https://ollama.com/library/llama3.2) | `./carol ai provider add llama-local ollama llama3.2:3b` |
| [DeepSeek-R1](https://ollama.com/library/deepseek-r1) | `./carol ai provider add deepseek-local ollama deepseek-r1:8b` |
| [gpt-oss](https://ollama.com/library/gpt-oss) | `./carol ai provider add oss-local ollama gpt-oss:20b` |

### Change only the fox's speed

Complete the [Git setup](pipeline.md) and start with a clean working tree. Inspect the prompt before running `resume --live`, the only command in this example that calls the model.

```sh
./carol ai run 'Adjust the running speed of the fox' --local-only --stages 1 --manual
./carol ai assign local-fox edit 'Set speed on fox to 195 and leave all other properties unchanged'
./carol ai prompt
./carol ai resume --live
./carol ai status
```

`--local-only` limits planning and assignments to `ollama` and `openai-local` profiles. Carol excludes coding CLIs and cloud drivers. Control any forwarding by the local inference server in its own settings. The separate `--push` option controls Git uploads.

Once the job finishes, look up `branch` and `checkout` in `ai status`. For a job with ID `1234`, the following commands compare the scene with the original and test the changes. Automated playtests require Node.js 22 or later.

```sh
git diff HEAD carol/ai-1234 -- web/scene.json
./carol playtest --scene .carol/ai-1234/web/scene.json --json
```

Changing speed can make the original jump positions miss the goal. Check the [playtest results](playtest.md) to decide what to investigate next.

## Choose a local server

The examples below are independent. Register only the connections you need. Each section links to the server's documentation for startup instructions and API details. Try a small task to see whether the model follows Carol's response format.

- `ollama` uses the [native API](https://docs.ollama.com/api/chat) at `/api/chat`. The default server is `http://127.0.0.1:11434`. You can also list models with [GET /api/tags](https://docs.ollama.com/api/tags).
- `openai-local` uses an OpenAI-compatible `/chat/completions` endpoint. The default base URL is `http://127.0.0.1:1234/v1`. To find a model ID, run a command such as `curl -fsS http://127.0.0.1:1234/v1/models` with your server's port and look for `data[].id`.
- Both drivers accept HTTP or HTTPS on `127.0.0.1`, `localhost` (IPv4) and `[::1]`. If the server requires authentication, supply the name of the environment variable holding your bearer token, for example `--key-env LM_API_TOKEN`. With WSL or containers, check that Carol can reach the server on its own loopback interface.

### Ollama's compatibility API

You can register the same model through Ollama's [Chat Completions compatibility API](https://docs.ollama.com/api/openai-compatibility).

```sh
./carol ai provider add ollama-chat openai-local qwen2.5-coder:7b --base http://127.0.0.1:11434/v1
```

### LM Studio

Choose a model from the [downloaded models](https://lmstudio.ai/docs/cli/local-models/ls) and [load it with an identifier](https://lmstudio.ai/docs/cli/local-models/load). The example uses Bash. If you already started the [server](https://lmstudio.ai/docs/cli/serve/server-start) in the GUI, use its [API](https://lmstudio.ai/docs/developer/openai-compat) port and model ID. Add `--key-env` during registration if [authentication](https://lmstudio.ai/docs/developer/core/authentication) is required.

```bash
lms ls --llm
read -r -p 'Model key > ' LM_MODEL
lms load "$LM_MODEL" --identifier moon
lms server start --bind 127.0.0.1 --port 1234
./carol ai provider add studio openai-local moon
```

### llama.cpp

Start [llama-server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md). Replace `./model.gguf` with the path to your GGUF chat model. Using `--alias` lets you keep the file path out of Carol's settings.

```sh
# Run in the server terminal.
llama-server -m ./model.gguf --alias moon --host 127.0.0.1 --port 8080
```

```sh
./carol ai provider add cpp-local openai-local moon --base http://127.0.0.1:8080/v1
```

### vLLM

This example uses a model from the [vLLM quickstart](https://docs.vllm.ai/en/stable/getting_started/quickstart/). The [server options](https://docs.vllm.ai/en/stable/cli/serve/) set the listening address and port. The first run may download the model.

```sh
# Run in the server terminal.
vllm serve Qwen/Qwen2.5-1.5B-Instruct --host 127.0.0.1 --port 8000
```

```sh
./carol ai provider add vllm-local openai-local Qwen/Qwen2.5-1.5B-Instruct --base http://127.0.0.1:8000/v1
```

### MLX LM

Run the [MLX LM HTTP server](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER.md) on your development machine. The example [sets a port](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/server.py) to avoid conflicts with the other servers.

```sh
# Run in the server terminal.
mlx_lm.server --model mlx-community/Mistral-7B-Instruct-v0.3-4bit --host 127.0.0.1 --port 8081
```

```sh
./carol ai provider add mlx-local openai-local mlx-community/Mistral-7B-Instruct-v0.3-4bit --base http://127.0.0.1:8081/v1
```

### Docker Model Runner

[Enable TCP access from the host](https://docs.docker.com/ai/model-runner/get-started/) and prepare your model. Include `/engines` in the [host API](https://docs.docker.com/ai/model-runner/api-reference/) base URL.

```bash
curl -fsS http://127.0.0.1:12434/engines/v1/models
read -r -p 'Chat model ID > ' DOCKER_MODEL
./carol ai provider add docker-local openai-local "$DOCKER_MODEL" --base http://127.0.0.1:12434/engines/v1
```

## Connect to cloud APIs

You can use cloud APIs independently of the vendors' coding CLIs. Create an API key and select a **text generation model ID** available to your account. Models that only produce images or embeddings cannot handle these tasks, even if the API lists them. Availability and quotas vary by service and account.

| API and official setup guide | Driver | Default environment variable | Where to find a model ID |
| --- | --- | --- | --- |
| OpenAI [Responses API](https://developers.openai.com/api/docs/quickstart) | `openai` | `OPENAI_API_KEY` | Use the `id` of a model that supports Responses from [List models](https://developers.openai.com/api/reference/resources/models/methods/list). |
| Google [Gemini API](https://ai.google.dev/gemini-api/docs/api-key) [generateContent](https://ai.google.dev/api/generate-content) | `gemini` | `GEMINI_API_KEY` | In [Models](https://ai.google.dev/api/models), look for `generateContent` in `supportedGenerationMethods`. Remove the leading `models/` from `name`. |
| Anthropic [Claude API](https://platform.claude.com/docs/en/manage-claude/api-keys) [Messages](https://platform.claude.com/docs/en/api/messages/create) | `anthropic` | `ANTHROPIC_API_KEY` | Use the `id` from [List Models](https://platform.claude.com/docs/en/api/models/list) and a developer key scoped to one workspace. |

These three drivers use their official endpoints and reject `--base`. Carol sends Anthropic [API version](https://platform.claude.com/docs/en/api/versioning) `2026-10-21`. It cannot specify the workspace required by an organization-wide key.

**Check pricing and the destination first.** Using `provider test` or `--live` with cloud APIs can consume quota and incur charges. [OpenAI bills API usage separately from ChatGPT](https://help.openai.com/en/articles/9039756). You need an API key even if you have already signed in to the coding CLI.

### Register OpenAI as `gpt-api`

This Bash example hides the API key as you type and clears the variable after the connection test. Set it again in your terminal for subsequent calls. You can also supply environment variables through a secrets manager.

```bash
read -r -p 'Responses model ID > ' GPT_MODEL
./carol ai provider add gpt-api openai "$GPT_MODEL"
read -r -s -p 'OpenAI API key > ' OPENAI_API_KEY
printf '\n'
export OPENAI_API_KEY
./carol ai provider test gpt-api
unset OPENAI_API_KEY
```

### Register Gemini and Claude

Run only the commands you need. In the Gemini example, `gemini-api` is the profile name and the following `gemini` selects the API driver. Assigning work to the built-in name `gemini` directly invokes the coding CLI.

```bash
read -r -p 'Gemini model ID > ' GEMINI_MODEL
./carol ai provider add gemini-api gemini "$GEMINI_MODEL"
read -r -p 'Claude model ID > ' CLAUDE_MODEL
./carol ai provider add claude-api anthropic "$CLAUDE_MODEL"
```

To test a profile, set `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` in your environment as in the OpenAI example. Run `./carol ai provider test gemini-api` or `./carol ai provider test claude-api`.

### Register Mistral or an internal compatible API

Choose a Mistral model from the [list](https://docs.mistral.ai/api/endpoint/models) that supports [Chat Completions](https://docs.mistral.ai/api/endpoint/chat). The `openai-compatible` driver requires an HTTPS base URL and the name of an environment variable holding a key dedicated to that service.

```bash
read -r -p 'Mistral model ID > ' MISTRAL_MODEL
./carol ai provider add mistral-api openai-compatible "$MISTRAL_MODEL" \
  --base https://api.mistral.ai/v1 --key-env MISTRAL_API_KEY
```

Carol appends `/chat/completions` to the base URL. The service must accept bearer authentication and return a non-streaming response with a string in `choices[0].message.content`. Services requiring custom headers or special query parameters are unsupported. The endpoint receives your API key, so use only a trusted URL and credentials dedicated to that endpoint.

## Combine models

The examples below are separate jobs. Finish the current job before trying another. Use `--stages 1` for one stage or `--stages 2` for two. The default is three stages. If `--local-only` leaves fewer than three eligible profiles, Carol uses the number available. Each name can take one regular stage per job.

### Edit locally and ask another model to review

```sh
./carol ai run 'Reveal the gate when the last crystal is collected' --stages 2 --live --pause \
  --step local-fox edit 'Disable gate initially and enable it on the collect event of shard8'
./carol ai status
```

After the first stage succeeds, choose the next model. This example uses the Gemini API. To keep both stages local, set up two local profiles, add `--local-only` to the initial `run` command and assign the review to the second local profile.

```sh
./carol ai assign gemini-api review 'Check when the gate appears and what happens if the player misses a crystal'
./carol ai prompt
# Set GEMINI_API_KEY and confirm you can share the data before running this.
./carol ai resume --live
```

### Ask the first model to propose a plan

```sh
./carol ai run 'Make the first gap easier to jump across' --lead local-fox --stages 2 --live --pause
./carol ai proposal
```

The planner proposes one stage per line in the form `NAME edit TASK` or `NAME review TASK`. It can also take a regular stage. **In this example the local planner can propose cloud profiles or external CLIs.** Add `--local-only` when starting the job to restrict the candidates to local profiles.

Check the proposed tasks and destinations. Use `./carol ai approve` to accept the plan. To discard it and choose a task yourself, run a command such as `./carol ai assign local-fox edit 'Widen the first platform slightly'`. Inspect the prepared prompt with `./carol ai prompt` and start work with `./carol ai resume --live`.

## What HTTP models receive and return

For [3D worlds](world.md), the model receives web/world.json in place of the 2D scene. Edit stages can add, update and remove typed components via ID-keyed patches. Scope access accordingly. The following examples describe 2D.

Carol sends the task, the assigned model's [notes](memory.md) and instructions, and `web/scene.json`. It does not automatically attach the project's source files. HTTP models cannot play the game or run tests in a terminal. Distinguish conclusions drawn from scene data from observations made during a playtest.

For example, a model adjusting the running speed can return the JSON below. A `patch` is a [partial scene update](behaviors.md) that lists each existing object ID and just the properties to change. Carol applies the patch. The model cannot write files directly.

```json
{"report":"Set the running speed of fox to 195. Gameplay has not been tested on a device.","patch":[{"id":"fox","speed":195}]}
```

A reviewer returns only `{"report":"Review findings"}`. HTTP models cannot rewrite the entire scene, add arbitrary JavaScript or publish the game. Make broader changes by hand or through a [coding CLI](pipeline.md).

## Manage profiles and troubleshoot

- **Names and limits.** Each name must start with a lowercase ASCII letter and contain 1–32 lowercase letters, digits or hyphens. Carol reserves its built-in names, `all`, `current`, `planning`, names starting with `plan-` and names containing `-review` or `-followup`. Store up to 32 profiles in `.carol/providers.json`.
- **Credentials.** Pass an **environment variable name** to `--key-env`. Keep key values out of command arguments, scenes, notes and files tracked by Git. External CLIs started from the same terminal can inherit environment variables. Use `unset` to clear keys you no longer need before the next stage.
- **Changing profiles.** Check registrations with `./carol ai provider list`. Use `./carol ai provider remove local-fox` to remove an unused profile. To change settings, add a profile under a different name or remove the old profile and register it again. If you change or remove a profile during a job, Carol stops when it tries to use that name. Restore the original settings or assign a different name. A [newly registered profile](pipeline.md) can join the current job.
- **Connection failure.** Check the server's model list from the same terminal. Carol bypasses HTTP proxies and does not follow redirects. It allows 10 seconds to connect, 180 seconds for the entire request and up to 4 MiB per response. If loading the model takes too long, preload it on the server.
- **HTTP errors.** For `401` or `403`, check that the current shell has access to the named variable and the key has access to the model. For `404`, check the model ID and URL suffix. For `429`, check quota and billing before retrying. Avoid repeated requests.
- **The connection test passes but the task fails.** The test checks only a short reply. Check that the model's context window can fit the input, review its output limit and chat template, and narrow the request to one task. Inspect the failed stage with `./carol ai status` and [switch providers or resume manually](pipeline.md).
