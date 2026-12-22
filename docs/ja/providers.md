# ローカル LLM とクラウド API を Carol に接続する

[English](../providers.md) · **日本語**

[マニュアル](README.md) · [AI の分担](pipeline.md) · [AI コマンド](cli.md#ai)

AI から [推論サーバーの検出](model-discovery.md) や [GGUF の起動](local-model.md) を使って、[シーンの作業を1件だけ委任](agent.md) できます。接続先を自分で管理する場合は以下の手順を使います。

モデルを替えるときは接続先を登録し、担当を決めるときは登録名を使います。例えば自分の PC で動くモデルに `local-fox` と名付けると、同じモデルを今回は編集、次回はレビューに使えます。**ゲームを遊ぶ人に LLM や API キーは不要です。**

| 経路 | Carol での呼び方 | 任せられること |
| --- | --- | --- |
| ローカル推論サーバー | `ollama` または `openai-local` で登録した名前 | 分担案、シーンの部分変更、シーンのレビュー |
| 外部 API | `openai`、`anthropic`、`gemini`、`openai-compatible` で登録した名前 | 同上。各社のコーディングアプリをインストールせずに使える |
| [コーディング CLI](pipeline.md) | 組み込み名 `chatgpt`、`claude`、`gemini` | 作業フォルダ内のソースを調査し、許可範囲内でコードや素材を編集できる |

HTTP 接続は C++ の Carol が `curl` を起動して行います。組み込みの通信方式とモデルを組み合わせて登録する、開発時の機能です。ブラウザーの `web/plugins/` にファイルを追加する必要はありません。以下のコマンドは各サーバーの起動を除き、ビルド済みのプロジェクト直下で実行します。

[ローカルサーバー別の設定](#使っているローカルサーバーを選ぶ) · [クラウド API の設定](#クラウド-api-をコーディング-cli-と別に登録する) · [複数モデルの使い方](#モデルを組み合わせる) · [トラブル対処](#設定の管理とトラブル対処)

## 設定ファイルから接続を差し込む

`ai provider add` で作成した `.carol/providers.json` は次の形式です。既存の設定を保ったまま項目を足すには CLI を使います。手動で編集する場合は、接続ごとに4つの文字列をすべて書きます。空文字列はドライバーの既定値を使う指定です。

```json
{
  "local-fox": {"driver":"ollama","model":"qwen2.5-coder:7b","base":"","keyEnv":""},
  "studio": {"driver":"openai-local","model":"moon","base":"http://127.0.0.1:1234/v1","keyEnv":""}
}
```

`./carol ai provider list` で設定を読み直し、送信先とモデル名を確認します。**このファイルには秘密鍵やトークンを書きません。** 他人から受け取った設定は、特に `base` と `keyEnv` を確認してください。環境変数の値が認証ヘッダーとしてその接続先へ渡るためです。

ここで差し替える単位は HTTP 接続設定です。ゲーム内の Lua や Wasm に API キーを渡す必要はありません。未知の通信方式を追加する場合は C++ の [送信先・リクエスト・応答処理](../../src/llm.cpp) を追加して再ビルドし、[通信テスト](../../tests/llm_transport.py) を行います。

## まず Ollama で1工程だけ試す

1. [Ollama](https://docs.ollama.com/cli) を用意し、アプリまたは別のターミナルでサーバーを起動します。起動済みなら二重起動は不要です。
2. インストール済みの対話モデルを選びます。下の例は [Qwen2.5-Coder](https://ollama.com/library/qwen2.5-coder) です。すでにモデルがあれば `pull` を省き、`ollama list` に出る名前を使えます。
3. `add` で登録します。**`provider test` は実際に推論を1回依頼します。** テストで送るのは固定文 `Reply with the single word OK.` です。プロジェクトのデータは送りません。

```sh
# サーバーを手動起動する場合。別のターミナルで実行
OLLAMA_NO_CLOUD=1 ollama serve
```

```sh
# pull はモデルをダウンロードするので通信とディスク容量が必要
ollama pull qwen2.5-coder:7b
ollama list
./carol ai provider add local-fox ollama qwen2.5-coder:7b
./carol ai provider list
./carol ai provider test local-fox
```

ローカルサーバーでも、選んだモデルがクラウドへ転送される場合があります。外部へ送らずに推論するには、端末に保存したモデルを選び、[Ollama のクラウド機能](https://docs.ollama.com/faq) を無効化します。起動済みのアプリでは、**サーバー側**の設定を変更して再起動してください。Carol を起動する側だけに環境変数を設定しても、別プロセスの設定は変わりません。

### ほかのモデルを使う場合

Ollama で使えるタグと登録例です。使う行のモデルを先に `ollama pull` で入手しておきます。モデルごとに必要なメモリや対応する入力長が異なります。下の例は接続方法を示すもので、すべてのモデルで編集やレビューの成功を確認したわけではありません。

| Ollama のモデル掲載ページ | Carol に登録するコマンド |
| --- | --- |
| [Gemma 3](https://ollama.com/library/gemma3) | `./carol ai provider add gemma-local ollama gemma3:4b` |
| [Llama 3.2](https://ollama.com/library/llama3.2) | `./carol ai provider add llama-local ollama llama3.2:3b` |
| [DeepSeek-R1](https://ollama.com/library/deepseek-r1) | `./carol ai provider add deepseek-local ollama deepseek-r1:8b` |
| [gpt-oss](https://ollama.com/library/gpt-oss) | `./carol ai provider add oss-local ollama gpt-oss:20b` |

### キツネの速さだけ変える

[Git の初期設定](pipeline.md) を済ませ、未コミットの変更がない状態で試します。まず指示を確認し、実際にモデルを呼び出すのは最後の `resume --live` です。

```sh
./carol ai run 'キツネの走る速度を調整する' --local-only --stages 1 --manual
./carol ai assign local-fox edit 'fox の speed だけを 195 にする'
./carol ai prompt
./carol ai resume --live
./carol ai status
```

`--local-only` を指定すると、Carol は `ollama` と `openai-local` の登録名だけを計画と実作業の候補にします。外部 CLI とクラウド用ドライバーを選択できません。ローカルサーバーから先の転送はサーバー側で管理してください。Git の送信を行う `--push` は別の指定です。

完了後に `ai status` の `branch` と `checkout` を確認します。例えば ID が `1234` の場合、次のように元のシーンとの差分や変更後の挙動を確認できます。自動プレイは Node.js 22 以降が必要です。

```sh
git diff HEAD carol/ai-1234 -- web/scene.json
./carol playtest --scene .carol/ai-1234/web/scene.json --json
```

速度を変えると、標準のジャンプ位置ではクリアできなくなる場合があります。[プレイテスト](playtest.md) の結果を読んで、次に調べることを決めてください。

## 使っているローカルサーバーを選ぶ

以下はそれぞれ独立した例です。使いたいものだけ登録してください。サーバーの起動方法と API の仕様は各節の公式資料で確認できます。個々のモデルが Carol の出力形式を守れるかは、短い作業で確認してください。

- `ollama` は [ネイティブ API](https://docs.ollama.com/api/chat) の `/api/chat` に送信します。既定の接続先は `http://127.0.0.1:11434` です。モデルは [GET /api/tags](https://docs.ollama.com/api/tags) でも確認できます。
- `openai-local` は OpenAI 互換の `/chat/completions` に送信します。既定のベース URL は `http://127.0.0.1:1234/v1` です。通常は `curl -fsS http://127.0.0.1:1234/v1/models` のように、利用中のポートでモデル一覧を確認し、`data[].id` を使います。
- 両ドライバーとも HTTP または HTTPS で `127.0.0.1`、`localhost`（IPv4）、`[::1]` に接続します。サーバーで認証を有効にした場合は `--key-env LM_API_TOKEN` のように Bearer トークンの環境変数名を指定します。WSL やコンテナでは Carol から見たループバックにサーバーがあるか確認してください。

### Ollama の互換 API

同じモデルを [Chat Completions 互換 API](https://docs.ollama.com/api/openai-compatibility) でも登録できます。

```sh
./carol ai provider add ollama-chat openai-local qwen2.5-coder:7b --base http://127.0.0.1:11434/v1
```

### LM Studio

[ダウンロード済みの一覧](https://lmstudio.ai/docs/cli/local-models/ls) からモデルを選び、[識別名を指定してロード](https://lmstudio.ai/docs/cli/local-models/load) します。以下は Bash の例です。[サーバー](https://lmstudio.ai/docs/cli/serve/server-start) を GUI で起動済みなら、その [API](https://lmstudio.ai/docs/developer/openai-compat) のポートとモデル ID に合わせてください。[認証](https://lmstudio.ai/docs/developer/core/authentication) が必要なときは登録時に `--key-env` を追加します。

```bash
lms ls --llm
read -r -p 'モデルのキーを入力 > ' LM_MODEL
lms load "$LM_MODEL" --identifier moon
lms server start --bind 127.0.0.1 --port 1234
./carol ai provider add studio openai-local moon
```

### llama.cpp

[llama-server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) を起動します。`./model.gguf` はチャット用 GGUF ファイルの実際のパスに置き換えます。`--alias` で指定した名前を使うと、モデルファイルのパスを Carol に保存せずに済みます。

```sh
# サーバー側
llama-server -m ./model.gguf --alias moon --host 127.0.0.1 --port 8080
```

```sh
./carol ai provider add cpp-local openai-local moon --base http://127.0.0.1:8080/v1
```

### vLLM

[vLLM のクイックスタート](https://docs.vllm.ai/en/stable/getting_started/quickstart/) にあるモデルを使う例です。サーバーの [起動オプション](https://docs.vllm.ai/en/stable/cli/serve/) で待ち受け先を指定します。初回はモデルのダウンロードが発生することがあります。

```sh
# サーバー側
vllm serve Qwen/Qwen2.5-1.5B-Instruct --host 127.0.0.1 --port 8000
```

```sh
./carol ai provider add vllm-local openai-local Qwen/Qwen2.5-1.5B-Instruct --base http://127.0.0.1:8000/v1
```

### MLX LM

[MLX LM の HTTP サーバー](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/SERVER.md) を開発用端末で使う例です。ほかのサーバーと重ならないよう [ポートを指定](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/server.py) しています。

```sh
# サーバー側
mlx_lm.server --model mlx-community/Mistral-7B-Instruct-v0.3-4bit --host 127.0.0.1 --port 8081
```

```sh
./carol ai provider add mlx-local openai-local mlx-community/Mistral-7B-Instruct-v0.3-4bit --base http://127.0.0.1:8081/v1
```

### Docker Model Runner

[ホストからの TCP 接続を有効化](https://docs.docker.com/ai/model-runner/get-started/) し、モデルを用意します。[ホスト用 API](https://docs.docker.com/ai/model-runner/api-reference/) のベース URL には `/engines` も含めます。

```bash
curl -fsS http://127.0.0.1:12434/engines/v1/models
read -r -p 'チャット用モデルの ID を入力 > ' DOCKER_MODEL
./carol ai provider add docker-local openai-local "$DOCKER_MODEL" --base http://127.0.0.1:12434/engines/v1
```

## クラウド API をコーディング CLI と別に登録する

API キーを発行し、アカウントで使える**テキスト生成モデルの ID** を確認します。モデル一覧にあっても画像専用や埋め込み専用のモデルは使えません。モデルの提供状況や利用枠はサービスとアカウントごとに異なります。

| 使う API と公式設定手順 | ドライバー | 既定の環境変数 | モデル ID の確認 |
| --- | --- | --- | --- |
| OpenAI [Responses API](https://developers.openai.com/api/docs/quickstart) | `openai` | `OPENAI_API_KEY` | [List models](https://developers.openai.com/api/reference/resources/models/methods/list) の `id`。Responses に対応するモデルを選択 |
| Google [Gemini API](https://ai.google.dev/gemini-api/docs/api-key) の [generateContent](https://ai.google.dev/api/generate-content) | `gemini` | `GEMINI_API_KEY` | [Models](https://ai.google.dev/api/models) の `supportedGenerationMethods` に `generateContent` があるもの。`name` から先頭の `models/` を除く |
| Anthropic [Claude API](https://platform.claude.com/docs/en/manage-claude/api-keys) の [Messages](https://platform.claude.com/docs/en/api/messages/create) | `anthropic` | `ANTHROPIC_API_KEY` | [List Models](https://platform.claude.com/docs/en/api/models/list) の `id`。1つのワークスペースに限定した開発者キーを使用 |

上記3社のドライバーは公式の送信先を使うため `--base` を受け付けません。Anthropic では [API バージョン](https://platform.claude.com/docs/en/api/versioning) `2026-10-21` を使います。組織全体を対象にしたキーで必要になるワークスペース指定には対応していません。

**料金と送信先を確認してください。** クラウドに対する `provider test` や `--live` では API の利用枠を消費し、料金が発生する場合があります。[OpenAI API の請求は ChatGPT と別です](https://help.openai.com/en/articles/9039756)。コーディング CLI にログインしていても、ここでは別途 API キーを用意します。

### 例　OpenAI を `gpt-api` として登録する

以下は Bash の例です。API キーは画面に表示せず入力し、接続テスト後に変数を消します。再び使うときは、その端末でキーを設定し直してください。秘密情報の管理ツールで環境変数を渡す方法も使えます。

```bash
read -r -p 'Responses 用モデル ID > ' GPT_MODEL
./carol ai provider add gpt-api openai "$GPT_MODEL"
read -r -s -p 'OpenAI API key > ' OPENAI_API_KEY
printf '\n'
export OPENAI_API_KEY
./carol ai provider test gpt-api
unset OPENAI_API_KEY
```

### 例　Gemini と Claude を登録する

それぞれ使うものだけ実行します。`gemini-api` が Carol での呼び名で、次の `gemini` が API の種類です。組み込みの `gemini` を直接指名すると従来の CLI が起動します。

```bash
read -r -p 'Gemini モデル ID > ' GEMINI_MODEL
./carol ai provider add gemini-api gemini "$GEMINI_MODEL"
read -r -p 'Claude モデル ID > ' CLAUDE_MODEL
./carol ai provider add claude-api anthropic "$CLAUDE_MODEL"
```

テストを行う場合は上の OpenAI の例と同じ要領で `GEMINI_API_KEY` または `ANTHROPIC_API_KEY` を環境に設定し、`./carol ai provider test gemini-api` または `./carol ai provider test claude-api` を実行します。

### 例　Mistral や社内の互換 API

[Chat Completions](https://docs.mistral.ai/api/endpoint/chat) が使える Mistral モデルを [一覧](https://docs.mistral.ai/api/endpoint/models) から選ぶ例です。`openai-compatible` では HTTPS のベース URL と、そのサービス専用のキーを格納した環境変数名の両方を指定します。

```bash
read -r -p 'Mistral モデル ID > ' MISTRAL_MODEL
./carol ai provider add mistral-api openai-compatible "$MISTRAL_MODEL" \
  --base https://api.mistral.ai/v1 --key-env MISTRAL_API_KEY
```

Carol がベース URL に `/chat/completions` を追加します。互換 API は Bearer 認証と非ストリーミング形式で、`choices[0].message.content` に文字列を返す必要があります。独自ヘッダーや特別なクエリが必要なサービスはこの方式では接続できません。送信先にキーも渡るので、信頼できる URL とその接続先専用の認証情報だけを使ってください。

## モデルを組み合わせる

以下は別々のジョブです。進行中のジョブを完了してから次の例を試します。1工程でよい場合は `--stages 1`、2工程なら `--stages 2` と指定します。省略時は3工程です。`--local-only` で使える登録名が3つ未満のときは、その数が既定の工程数になります。各登録名を本作業に使えるのは1ジョブにつき1回です。

### ローカルで編集してから、別のモデルに確認を頼む

```sh
./carol ai run '最後の結晶で門が現れるようにする' --stages 2 --live --pause \
  --step local-fox edit 'gate を初期状態で無効にし、shard8 の collect で有効にする'
./carol ai status
```

最初の工程が成功すると、次の担当を指名できます。ここでは Gemini API を使う例です。ローカルだけで進めたい場合は、ローカルの接続先を2つ用意して最初の `run` に `--local-only` を追加し、次の指名先もローカルの名前に替えてください。

```sh
./carol ai assign gemini-api review '門が現れる条件と、結晶を取り逃した場合の挙動を調べる'
./carol ai prompt
# GEMINI_API_KEY を設定し、送信してよいことを確認してから実行
./carol ai resume --live
```

### 最初のモデルに分担案だけを頼む

```sh
./carol ai run '最初の穴を飛び越えやすくする' --lead local-fox --stages 2 --live --pause
./carol ai proposal
```

計画担当は `登録名 edit 作業内容` または `登録名 review 作業内容` を1工程1行で提案します。計画担当自身も実作業を兼任できます。**この例ではローカルの計画担当もクラウドの接続先や外部 CLI を提案できます。** 候補をローカルに限る場合は、ジョブ開始時に `--local-only` を追加してください。 内容と送信先を読んでから、採用するなら `./carol ai approve` を、計画を破棄するなら `./carol ai assign local-fox edit '最初の足場を少し広げる'` などを使います。準備した内容は `./carol ai prompt` で確認し、`./carol ai resume --live` で実行します。

## HTTP モデルに渡すデータと受け取る差分

[3Dワールド](world.md) では2Dシーンの代わりに web/world.json を送信します。編集担当はID単位でコンポーネントを追加・更新・削除できます。編集範囲の指定にご注意ください。以下は2Dの場合です。

HTTP 経由では依頼、担当向けの[メモ](memory.md)と指示、`web/scene.json` がモデルに渡ります。自動でソースファイル一式を添付することはありません。モデルは実際にプレイしたり、ターミナルでテストを実行したりできません。シーンの記述から判断できることと、実行して確かめたことを分けて扱ってください。

例えば、速度を調整するモデルは次のような JSON を返します。ここでの `patch` は Carol の[シーンの部分変更](behaviors.md)です。既存の ID を指定し、変更箇所だけを列挙します。モデル自身はファイルを書き込めません。

```json
{"report":"fox の走る速度を 195 に変更。実機プレイは未確認。","patch":[{"id":"fox","speed":195}]}
```

レビューでは `{"report":"確認した内容"}` のみ返します。シーン全体の書き直し、任意の JavaScript の追加、ゲームの配信などは HTTP モデルの担当範囲外です。より広い変更は手作業や [CLI 経由の編集](pipeline.md) で進めてください。

## 設定の管理とトラブル対処

- 登録名は小文字の英字で始まる英小文字、数字、ハイフンの1～32文字。組み込み名のほか、`all`、`current`、`planning`、`plan-` で始まる名前、`-review` や `-followup` を含む名前は予約されています。最大32件まで登録でき、設定は `.carol/providers.json` に保存します。`--key-env` に指定するのは**環境変数の名前**です。キーそのものを引数、シーン、メモ、Git 管理下のファイルに書かないでください。同じ端末から起動する外部 CLI に環境変数が継承され得ます。使い終わったキーは `unset` してから次の工程に移ります。
- `./carol ai provider list` で登録を確認し、不要なら `./carol ai provider remove local-fox` のように削除します。設定を変えるときは別名で追加するか、元の名前を削除してから再登録します。ジョブ開始後に接続設定を変えたり削除したりすると、その登録名の実行は停止します。元の設定に戻すか、別の登録名に交代してください。[後から登録したモデルも参加可能です](pipeline.md)。
- **接続できない**　同じ端末からサーバー側のモデル一覧を確認してください。Carol は HTTP プロキシとリダイレクトを使いません。接続待ちは10秒、リクエスト全体は180秒、応答は4 MiB までです。モデルの初回ロードが長い場合は、先にサーバー側でロードします。
- **401・403**　実行中のシェルから指定した環境変数を利用できるか、キーがモデルを利用できるか確認します。**404** ならモデル ID と URL の末尾を見直します。**429** なら上限や課金状況を確認し、連続再試行を避けます。
- **接続テストは通るが作業が失敗する**　接続テストで確認できるのは短い応答です。入力が収まるコンテキスト長、出力上限、モデルのチャットテンプレートを確認し、作業を1つに絞ってください。失敗した工程は `./carol ai status` で調べ、[担当を交代するか手動で再開](pipeline.md) できます。
