# 起動中のローカルモデルを登録する

[English](../model-discovery.md) · [プロバイダー](providers.md)

ローカルサーバーを起動し、プロジェクト直下で一覧を取得します。大文字・小文字やタグを含め、表示されたモデルIDをそのまま指定してください。下記は指定のモデルが一覧にある場合の例です。

```sh
./carol model discover
./carol model discover --base http://127.0.0.1:11434
./carol model connect local-fox qwen2.5-coder:7b --base http://127.0.0.1:11434 --driver ollama
./carol model connect studio moon --base http://127.0.0.1:1234/v1
./carol ai provider list
```

discover は JSON で結果を返します。`models` にドライバー、ベースURL、モデルIDが入ります。任意項目の `contextTokens` はサーバーが報告した値で、運用中の上限と異なる場合があります。`checks` には応答のなかったサーバーも含めて接続先ごとの結果を示します。取得成功で一覧が空の場合は対応形式のIDがありません。

| 既定ポート | 一覧の取得先 | 利用例 |
|---|---|---|
| 11434 | /api/tags | Ollama |
| 1234 | /v1/models | LM Studio |
| 8080 | /v1/models | llama.cpp |
| 8000 | /v1/models | vLLM |
| 8081 | /v1/models | MLX LM |
| 12434 | /engines/v1/models | Docker Model Runner |

ベースURLには 127.0.0.1 の HTTP とポート番号を指定します。ルートURLでは [Ollama](https://docs.ollama.com/api/tags) と [OpenAI互換](https://lmstudio.ai/docs/developer/openai-compat/models) の両方を確認します。/v1 または /engines/v1 を付けると OpenAI 互換のみを確認します。両方に同じIDがある場合は Ollama を優先します。connect では `--driver openai-local` または `--driver ollama` で方式を指定できます。

接続先の指定を省略すると、プロジェクトで起動した GGUF サーバーも検出します。自動で選択されたポートにも対応し、`managed: true` と起動時のコンテキスト長を返します。1つのサーバーで同じモデルを両方式から利用できる場合、URL をポート番号まで指定すると Ollama を優先します。/v1 を付けると OpenAI 互換方式になります。

一覧の取得は GET のみです。プロキシやリダイレクトを使わず、プロジェクトの情報、キー、推論用プロンプトは送りません。接続先ごとの上限は2秒、1 MiB、対応モデルID 512件です。

connect はベースURLの指定が必須です。一覧を再確認したうえで .carol/providers.json に今後の作業用の設定を登録します。保存済みのURL、ドライバー、モデルIDが一致し、キー指定もない場合は `reused: true` を返します。異なる同名設定は上書きせずに保持します。別名を選ぶか、以前の設定を明示的に削除してください。

登録時にチャット動作は確認しません。別途 `./carol ai provider test local-fox` で短いプロンプトを送って試せます。ローカルサーバーから外部サービスに転送する構成もあるため、機密情報を扱う前にサーバー側の設定を確認してください。
