# Start a local GGUF model

[日本語](ja/local-model.md) · [HTTP profiles](providers.md)

Use a trusted local GGUF file with a recent `llama-server` from llama.cpp that supports `--offline` and `--no-webui`. Install the server on PATH or set CAROL_LLAMA_SERVER to its executable path. Carol downloads neither weights nor executables.

```sh
./carol model inspect /models/game.gguf
./carol model start /models/game.gguf --context 8192 --port 18491
./carol model status
./carol ai provider add studio openai-local carol-local --base http://127.0.0.1:18491/v1
./carol ai provider test studio
./carol model stop
```

Inspect reads the 24-byte header, reports file size, GGUF version and tensor and metadata counts. The header check allows little-endian versions 2 and 3. The server checks model compatibility on load.

Start waits up to 60 seconds for HTTP health. Both start and status report JSON with the absolute file path, process ID, port, `base`, `model` and `context`. Without --port Carol chooses a free loopback port. Use the returned base URL when registering your provider. Context defaults to 8192 tokens and accepts 512–262144 subject to available memory and model support.

Only one managed server runs per project. A background process owns the server and accepts a stop request through .carol/local-model. It signals only its own child. Use stop before moving the project. Stop leaves provider settings intact. Reuse the same port for the same profile. The loopback endpoint has no authentication, so other users on the machine may access it. Keep model files outside web and commit no local state.
