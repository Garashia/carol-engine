# Connect a running local model server

[日本語](ja/model-discovery.md) · [Providers](providers.md)

Start your local server, then run discovery from the project root. Copy the exact model ID, including any tag and capitalization. The sample IDs below work only if your server advertises them.

```sh
./carol model discover
./carol model discover --base http://127.0.0.1:11434
./carol model connect local-fox qwen2.5-coder:7b --base http://127.0.0.1:11434 --driver ollama
./carol model connect studio moon --base http://127.0.0.1:1234/v1
./carol ai provider list
```

With no base specified, Carol also checks the project’s running GGUF server, including a dynamically allocated port. Its entry uses `managed: true` and the configured context length. If the same server advertises a model through both protocols, use a bare base to prefer Ollama or specify /v1 for the OpenAI-compatible interface.

Discovery returns a JSON object. Each entry in `models` includes a driver, base and model. An optional `contextTokens` is a value advertised by the server and can differ from its active context limit. `checks` lists the result for each endpoint, including unreachable servers. A successful empty list means no compatible IDs were advertised.

| Default port | Catalogue request | Typical service |
|---|---|---|
| 11434 | /api/tags | Ollama |
| 1234 | /v1/models | LM Studio |
| 8080 | /v1/models | llama.cpp |
| 8000 | /v1/models | vLLM |
| 8081 | /v1/models | MLX LM |
| 12434 | /engines/v1/models | Docker Model Runner |

An explicit base is limited to HTTP on 127.0.0.1 with a port. A root URL checks both the [Ollama catalogue](https://docs.ollama.com/api/tags) and the [OpenAI-compatible catalogue](https://lmstudio.ai/docs/developer/openai-compat/models). Adding /v1 or /engines/v1 selects the latter. If both return a matching ID, connect prefers Ollama. Supply `--driver openai-local` or `--driver ollama` to restrict the lookup.

Carol only requests catalogues via GET. These commands bypass proxies, ignore redirects and send no project data, keys or inference prompts. Limits per endpoint are two seconds, 1 MiB and 512 compatible model IDs.

Connect requires an explicit base, rechecks the catalogue and registers the profile for future jobs in .carol/providers.json. Repeating an identical connection with the same stored base, driver, model and no key returns `reused: true`. A conflicting profile is preserved. Choose a new name or explicitly remove the old profile.

Registration does not verify chat capability. Running `./carol ai provider test local-fox` separately sends a short prompt. Local servers may forward requests to external services. Check the server settings before handling private data.
