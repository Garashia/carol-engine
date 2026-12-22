# AIにゲームの変更を依頼する

[English](../agent.md) · [ゲームを操作して確認する](control.md) · [ローカルモデルの検出](model-discovery.md) · [GGUF](local-model.md) · [複数AIへの引き継ぎ](pipeline.md)

コマンド実行かMCPツールの呼び出しができるAIで、プロジェクトのルートを開きます。Carolの[3Dサンプル](world.md)なら、次のように依頼できます。

> まず Carol の brief を実行して。メインの追従カメラの画角を75度に広げて、監視カメラと一人称の設定はそのままにしてほしい。変更箇所を見せてから、スマホ向けの画面で一人称に切り替えて前に歩けるか試して。何を確認したかも教えて。作業はローカルで完結させて。

依頼を解釈するのは、プロジェクトを開いたAIです。Carolがプロジェクトの情報、編集手段、動作確認の仕組みを提供します。最初のAIだけで進めても、途中で別のAIに参加してもらっても構いません。

3D のレビューでは対象を ID で指定できます。例えばローカルモデル studio の登録と最初の工程が済んだら、`./carol delegate '画角を確認して' --continue --review --focus main --provider studio` と頼めます。MCP では `"review":true,"focus":"main"` を渡します。モデルに送るシーンは指定の部品だけです。返り値には報告と別に、その部品の実データ `observed.main` が入ります。説明と値が違う場合は実データを優先します。`sceneValidated` はゲームデータの検証結果を示し、文章の正しさを示す `reportVerified` は false のままです。

## 最初の準備

プロジェクトのルートで `make` を実行します。操作用ツールには Node.js 22 以上、HTTP での委任には curl を使います。画面の撮影やシミュレーションには[ブラウザテストの準備](control.md)も必要です。3Dサンプルを新規作成する場合は `./carol new ../station --3d` を実行し、作成したディレクトリに移動してビルドします。標準の2Dでは `web/scene.json`、3Dでは `web/world.json` が編集対象です。

まず `./carol brief` を実行し、プロジェクトや進行中の作業を確認します。次の2通りから進め方を選べます。

## 今のAIに直接変更してもらう

3Dプロジェクトでは、AIが次のコマンドを実行できます。--dry-run は変更後のワールド全体を出力します。依頼した項目だけが変わることを確認してから保存します。

```sh
./carol brief
./carol schema camera
./carol world get main
./carol world patch '{"main":{"fov":75}}' --dry-run
./carol world patch '{"main":{"fov":75}}'
./carol validate --all
./carol test examples/walk3d.json
git diff -- web/world.json
```

歩行テストは視点の切り替えと移動を確認します。画角の数値は `./carol world get main`、実際の構図は[スクリーンショット](control.md)で確認してください。スマホ向けの設定で再現するのは画面サイズと入力です。描画性能は実機で測ります。

## ローカルモデルに1件だけ任せる

> まず Carol の brief を実行して。ローカルモデルに main.fov だけを75に変更してもらって。差分の完全一致を条件にして、採用された作業ブランチで動作を確認し、別のローカルモデルにもレビューを頼んで。マージと push はしないでね。

委任には、未コミットの変更がなく、コミットが1件以上あるGitリポジトリと、Gitのユーザー名・メールアドレス設定が必要です。`git status --short`、`git log -1 --oneline`、`git var GIT_AUTHOR_IDENT` で確認できます。未コミットの作業があれば内容を確認してから、何をコミットするか決めてください。

コマンドは元のプロジェクト直下で実行します。HTTPで接続したローカルモデルに任せられるのは、型に沿ったシーンの差分作成とレビューです。JavaScript やシェーダーの変更、ブラウザでのテストはツールを操作できるAIに任せます。

```sh
./carol brief
./carol model discover
./carol delegate 'main.fov だけを75に変更して' --expect '{"main":{"fov":75}}'
./carol ai status
./carol simulate examples/walk3d.json --target checkout
```

接続先の指定を省略した場合は、検出した候補が1つのときだけ自動で選びます。明示的に選ぶ場合は次のいずれかを使います。ファイルのパス、モデルID、登録名を手元の環境に合わせてください。--continue を付けなければ、それぞれ独立した作業を開始します。

```sh
./carol delegate 'カメラ配置を確認して' --review --provider studio
./carol delegate 'カメラ配置を確認して' --review --base http://127.0.0.1:1234/v1 --model moon
./carol delegate 'カメラ配置を確認して' --review --gguf /models/game.gguf --context 8192
```

- `--expect` で、提案された差分が指定内容と完全に一致することを求められます。対象シーン用の差分形式を使います。3DではIDをキーにします。3D の差分を指定した場合、シーンから指定の ID だけを抜き出し、依頼、選択済みのメモ、型定義とともに渡します。適用前に提案された差分を照合し、適用後にワールド全体を検証します。
- `--review` はシーンを編集せずにレビュー結果を返します。上記の変更が完了した後でレビューを依頼する例は `./carol delegate 'カメラの参照関係を確認して' --continue --review --provider studio` です。
- `--continue` は完了した作業に次の工程を加えるか、失敗・未割り当てとなった最終工程を改めて割り当てます。先に `./carol ai status` を確認してください。ほかの途中状態から再開する方法は[引き継ぎガイド](pipeline.md)を参照してください。
- 通常はスキーマで応答形式を指定します。接続先が対応していない場合は `--plain` を使います。その場合も有効な応答を返す必要があります。
- GGUFファイルからの起動はCLI専用です。信頼できるローカルファイルとインストール済みの llama-server が必要です。モデルのダウンロードは行いません。起動したサーバーは `./carol model stop` を実行するまで次の依頼に使えます。[起動と停止](local-model.md)も確認してください。

委任した変更はローカルの作業ブランチに残ります。`./carol ai status` でブランチ名を調べ、`git diff HEAD...JOB_BRANCH` の JOB_BRANCH を置き換えて差分を確認します。元のブランチでテストすると別ブランチの変更は含まれません。採用済みの変更を試すときは `--target checkout` を使ってください。委任でGitHubに push することはありません。

## MCP対応のAIを接続する

プロジェクト直下を作業ディレクトリにして、クライアントから `./carol mcp` を標準入出力で起動します。標準のツールでは brief、状態の取得、編集、テストが可能です。信頼できるAIにローカルモデルの検出・登録・委任も許可する場合は `--local-models` を付けます。cwd を指定できるクライアントでは次の設定例を使えます。

```json
{
  "mcpServers": {
    "carol": {
      "command": "/absolute/project/carol",
      "args": ["mcp", "--local-models"],
      "cwd": "/absolute/project"
    }
  }
}
```

クライアントの初期化後に呼び出す例です。各行が別々のJSON-RPCリクエストです。moon は一覧に表示された実際のIDに置き換えます。

```jsonl
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"carol_brief","arguments":{}}}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"carol_model_discover","arguments":{"base":"http://127.0.0.1:1234/v1"}}}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"carol_model_connect","arguments":{"name":"studio","base":"http://127.0.0.1:1234/v1","model":"moon"}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"carol_delegate","arguments":{"task":"Only set main.fov to 75","provider":"studio","expect":{"main":{"fov":75}}}}}
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"carol_run","arguments":{"target":"checkout","profile":"mobile","steps":[{"type":"click","id":"cam1"},{"type":"step","frames":1},{"type":"assert","part":"camera","path":"active","value":"eyes"},{"type":"capture"}]}}}
```

返されたレポートはモデルの自己申告です。carol_scene に `{"target":"checkout","id":"main"}` を渡すと、作業ブランチで採用された値を確認できます。各操作の結果を待ち、エラーやテスト失敗があればそこで止めてください。現在のプロジェクトを直接編集する場合は carol_scene と carol_patch を使います。`{"changes":{"main":{"fov":75}}}` で事前確認し、保存時に `"apply":true` を追加します。この進め方では現在の作業場所を対象にテストします。

追加ツールの carol_delegate は task、接続先の provider または base と model、さらに continue、expect、review、focus、plain を受け取ります。MCPからGGUFファイルを起動することはできません。委任先はローカルサーバーに限られますが、サーバー側から外部に転送される場合があります。シーンを渡す前に設定を確認してください。最初に使っているAI自体がクラウドに接続するかどうかは、そのAIの設定によります。
