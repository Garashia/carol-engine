# Carol CLI リファレンス

[English](../cli.md) · **日本語**

[マニュアル](README.md) · [起動と初めての編集](getting-started.md) · [シーン](#シーン) · [配布](#配布) · [AI](#ai) · [拡張](#拡張)

[AI操作・MCP・性能テスト](control.md) · [Blender生成](generator.md)

[3Dワールド](world.md) · `new DIRECTORY --3d` · `world init | schema | get [ID] | check | patch JSON|- [--dry-run]`

プロジェクト直下で `./carol` に続けて表のコマンドを入力します。`ID` や `FILE` などの大文字は実際の値に置き換えます。角括弧 `[ ]` は省略できる引数を表します。JSON の配列を囲む角括弧はそのまま残します。

```sh
./carol --version
./carol --help
./carol ai --help
./carol ai provider --help
./carol ext --help
```

## プロジェクト

| コマンド | 動作と出力 |
| --- | --- |
| `doctor` | オプションの実行ファイルを `PATH` から探す。バージョンや認証状態は別に確認する |
| `check` | シーン、拡張、必要なファイルを検査し、成功時に `Project OK` を表示する |
| `serve [PORT]` | 編集用サーバーを `127.0.0.1` で起動する。既定は `4173`、終了は Ctrl+C |
| `new DIRECTORY` | 現在のソースと保存済みのシーンを新しいフォルダに複製する。作成先に移り `make` でビルドする |
| `playtest --list [--json]` | 付属ゲームのシナリオ一覧を表示する |
| `playtest [SCENARIO] [--scene FILE] [--json]` | `checkpoint` または `win` を実行する。省略すると両方。Node.js 22 以降が必要 |

`new` の複製対象は `src/`、`docs/`、`examples/`、`web/`、`tests/` と `Makefile`、`LICENSE`、`README.md`、`.gitignore` です。各フォルダ内の隠しファイル、`node_modules`、`__pycache__` は除外されます。既存のフォルダは空でも指定できません。

[自動プレイ](playtest.md) の終了コードは成功が `0`、期待値との不一致が `1`、引数やシーンの読み込みエラーが `2` です。`--scene` で切り替えるのはシーンだけです。ゲームコードは実行元のものを使います。

## シーン

[シーンの形式](runtime.md#シーンを作る) · [イベントとアクション](behaviors.md) · [エディターの保存](editor.md#データの扱い)

| コマンド | 動作 |
| --- | --- |
| `scene list` | ID、種類、名前、座標を一覧表示する |
| `scene get ID` | 物体1個の JSON を表示する |
| `scene move ID X Y` | 左上の座標を変更する。右が X、下が Y の正方向 |
| `scene set ID KEY VALUE` | 既存の名前や数値を変更する。プレイヤー以外には `enabled` も指定できる |
| `scene add 'JSON'` / `scene remove ID` | 物体を追加、削除する。他の仕掛けが参照している物体は先に参照を外す |
| `scene on ID EVENT 'ACTIONS'` | 指定イベントのアクション一覧を JSON 配列で置き換える |
| `scene off ID EVENT` | 指定イベントの仕掛けを削除する |
| `scene patch 'CHANGES' [--dry-run]` | 既存の物体を ID ごとにまとめて更新する。`--dry-run` は変更後のシーン全文を表示し、保存しない |

**編集コマンドは検証後すぐに `web/scene.json` に保存します。** ブラウザにも未保存の変更があれば先に退避し、CLI での変更後に再読み込みします。

例えば、次の3行では真ん中の出力だけ速度が `220` になります。最後の `get` には元の値が残ります。

```sh
./carol scene get fox
./carol scene patch '[{"id":"fox","speed":220}]' --dry-run
./carol scene get fox
```

以下は [複製したゲーム](getting-started.md) で試す例です。結晶を追加して動かし、最後にその結晶だけを取り除きます。

```sh
./carol scene add '{"id":"extra","type":"shard","name":"Star","x":400,"y":120,"w":14,"h":22}'
./carol scene move extra 420 150
./carol scene get extra
./carol scene remove extra
./carol check
```

## 配布

| コマンド | ローカルで生成するもの | GitHub への送信 |
| --- | --- | --- |
| `pack` | 標準構成の単体 HTML 2本を `build/` に生成 | なし |
| `build` | ゲーム専用の `dist/` を再生成 | なし |
| `preview [PORT]` | 再ビルドしてゲームを配信。既定は `4174` | なし |
| `publish OWNER/NAME` | 再ビルドして公開予定のファイルを列挙 | なし |
| `publish OWNER/NAME --public` | 同上 | 新しい公開リポジトリを作成し Pages を設定 |
| `publish OWNER/NAME --public --update` | 同上 | Carol で配信した既存ゲームを更新 |

**`--public` は確認プロンプトなしで公開します。** 先にフラグを付けずに実行し、`dist/` の中身を確認してください。[配布形式の違いと公開手順](publish.md)

## AI

### AI が使う操作

プロジェクト直下から実行します。操作用ツールには Node.js 22 以上を使います。[依頼例](agent.md) · [モデル検出](model-discovery.md) · [GGUF の起動](local-model.md)

| コマンド | 動作 |
| --- | --- |
| `brief` | 種類、最大128件の ID、ジョブの状態、操作の手順を取得 |
| `mcp [--local-models]` | 標準入出力でツールを公開。オプションでローカルモデルの検出、登録、推論を許可 |
| `model discover [--base URL]` | プロンプトを送らずローカルの一覧を取得 |
| `model connect NAME MODEL --base URL [--driver DRIVER]` | サーバーの一覧にあるモデルを登録 |
| `model inspect FILE.gguf` / `model start FILE.gguf [--context N] [--port PORT]` | 先頭データを確認、またはインストール済みの llama-server を起動 |
| `model status` / `model stop` | 管理中のサーバーの状態を確認、または停止 |
| `delegate 'TASK' [--continue] [--review [--focus ID]] [--expect PATCH] [--plain]` | ローカルで一工程を実行。検出候補が1件なら自動選択。明示する場合は `--provider NAME`、`--base URL --model ID`、`--gguf FILE [--context N]` から選択 |

[接続設定](providers.md) · [分担と引き継ぎ](pipeline.md) · [メモと履歴](memory.md)

### 接続先と指示

| コマンド | 動作 |
| --- | --- |
| `ai provider list` | 組み込み CLI と登録済み HTTP 接続の一覧を表示する |
| `ai provider add NAME DRIVER MODEL [--base URL] [--key-env ENV_NAME]` | 接続を `.carol/providers.json` に追加する。鍵の指定には環境変数名を使う |
| `ai provider remove NAME` | HTTP 接続の登録を削除する。過去のメモは残る |
| `ai provider test NAME` | **実際に接続する**。固定の短い指示で応答を調べる。課金の可能性がある |
| `ai plan 'TASK'` | 工程と候補をプレビューする。Git 操作やモデル呼び出しは行わない |
| `ai project NAME 'TASK' [--review]` | 通常またはレビュー時の指示をプレビューする |
| `ai role NAME 'ROLE'` | `@saved` で使う任意の役割を保存する |
| `ai scope NAME PATH...` / `ai scope NAME --reset` | 次のジョブで受け付ける編集範囲を指定する、または既定に戻す |
| `ai memory list` | 共有仕様と担当別メモを確認する。変更は [set、add、remove、clear](memory.md) を参照 |
| `ai history [JOB [FILE]]` | ジョブ一覧、ファイル一覧、指定した記録の順に絞り込む |

次の例はローカル設定を追加して、1工程の計画を確認します。この2つのコマンドではモデルを呼び出しません。`local-fox` には未使用の登録名を指定します。

```sh
./carol ai provider add local-fox ollama qwen2.5-coder:7b
./carol ai plan 'ランタンに仕掛けを付ける' --local-only --stages 1 \
  --step local-fox edit 'camp の activate で fox の jump を 460 にする'
```

### ジョブの進行

初期コミットと Git のユーザー設定を用意し、作業ツリーに未コミットの変更がない状態で開始します。`NAME` は組み込みの `chatgpt`、`claude`、`gemini` または登録名です。`MODE` は `edit` か `review`、`ROLE` は今回の依頼文か `@saved` です。

| コマンド | 動作 |
| --- | --- |
| `ai run 'TASK' --manual` | 手動でジョブを開始する。実行モードを省いた `ai run 'TASK'` はプレビュー |
| `ai run 'TASK' --live` | 指名した CLI や API に依頼する。未割り当ての場合は指名を待つ |
| `ai enroll NAME` | 計画作成中の AI に新しい登録名を候補として追加 |
| `ai assign NAME MODE 'ROLE'` | 現在の工程を指名、または交代する |
| `ai proposal` / `ai approve` | 最初のモデルの分担案を読む、または採用する |
| `ai status` / `ai prompt` | ジョブ状態や作業フォルダ、または現在の指示を表示する |
| `ai request` / `ai provide JOB FILE` / `ai deny` | 履歴要請を確認し、指定した報告を渡すか断る。今回のジョブは `JOB` に `current` を指定する |
| `ai resume --manual` / `ai resume --live` | 手作業の結果を検証して進める、またはモデルを使って再開する |
| `ai abandon` | 停止中のジョブを終了する。作業ツリーやブランチは残る |

開始時に `--stages N` で工程数を選べます。既定は3工程で、候補が3人未満なら候補の人数分です。`--lead NAME` で分担案を依頼するか、`--step NAME MODE ROLE` を順に指定します。どちらも省くと未割り当てから始まります。`--pause` は工程ごとに停止し、`--revise` を付けると、レビュー担当が初回報告の後に同じ工程内で修正できます。

**外部送信**　`--live` で指示やプロジェクトの内容が選択した CLI や API に渡り、利用料金が発生する場合があります。`--local-only` は候補をループバックの HTTP 接続に限定します。推論サーバー側の転送には影響しません。`--push` は各工程の変更や報告を `origin` の専用ブランチに送ります。再開時も開始時と同じ `--push` の有無を指定します。

## 拡張

| コマンド | 動作 |
| --- | --- |
| `ext build LANG SOURCE` | `cpp`、`rust`、`wasm`、`lua` のいずれかでゲーム拡張を登録する。Lua は末尾に Fengari Web のパスを指定できる |
| `ext list` / `ext check` | 読み込み順を表示する、または登録済みのファイルを検査する |
| `ext remove FILENAME` | 登録と生成物を削除する。元のソースは残る |
| `ext run LANG SCRIPT [ARG...]` | `python` または `go` の制作ツールを開発機のユーザー権限で実行する |

実行する前にソースと依存関係を確認してください。[各言語のサンプルとツールチェーン](extensions.md) から動作例を選べます。

## 3Dモデルの取り込み

プロジェクト直下で実行します。モデルごとに入力形式を選べます。

```sh
./carol doctor
./carol import art/station.blend
./carol import "art/Street Lamp.glb" --name lamp
./carol import art/station.blend --replace
./carol build
```

Blender と付属の glTF エクスポーターが必要です（4.3.2 で確認）。PATH に blender を追加してください。初期設定でスクリプトの自動実行を無効にしてバックグラウンドで開き、表示対象を一時 GLB に書き出します。元のファイルは変更しません。Blender は利用者の権限で動作するため、信頼できるファイルだけを開いてください。

他の制作ツールでは、メッシュとテクスチャを埋め込んだ GLB 2.0 を用意してください。GLB の直接取り込みに Blender は不要です。ファイル構造、メッシュ一覧、外部バッファや画像への参照を確認します。形状の完全検証は行いません。GLB は最大 64 MiB、名前は半角英数字とハイフン、アンダースコアで 1〜128 文字です。更新時は --replace を指定します。

出力先は例として `web/assets/models/station.glb` です。独自の3Dプレイヤーからは `./assets/models/station.glb` を GLB ローダーで読み込みます。build と preview では dist/assets/models に入ります。標準の2Dエディタでの表示と pack による単一 HTML への埋め込みは未対応です。
