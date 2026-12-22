# Carol Engine

**Carol 0.4.0** は、シーンに書いた仕掛けをそのまま遊べる Canvas 2D のゲーム開発ツールです。C++17 の CLI、Smalltalk の System Browser に着想を得たエディター、複数の AI に仕事を順番に渡せる Git 連携を同梱しています。最初のプロジェクトはオリジナルの横スクロールゲーム **Ember Vale** です。

![Ember Vale のゲーム画面。夕暮れの森を白いキツネが走る](docs/ember-vale.png)

[日本語 Wiki](https://github.com/Garashia/carol-engine/wiki) · [AI の分担と引き継ぎ](docs/pipeline.md) · [ゲームの公開](docs/publish.md)

## 起動

Linux、macOS、Windows 上の WSL2 向け。C++17 コンパイラと GNU Make が必要です。Linux での開発・テストを基準にしています。通常の編集とプレイに AI アカウント、npm、外部サーバーは不要です。

```sh
git clone https://github.com/Garashia/carol-engine.git
cd carol-engine
make -j4
./carol serve
```

ブラウザで **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)** を開きます。終了は Ctrl+C。ポートを変える場合は `./carol serve 5173` を使います。

1. **Play** で白いキツネを操作します。← → で移動、Space でジャンプ。結晶を拾い、右端の門へ。Esc で編集に戻ります。
2. **Scene** で足場を選んでドラッグします。**Inspector** で位置や大きさを調整し、**Save** で `web/scene.json` に保存します。
3. **Workspace** に `fox speed: 220.` を入力し、**Do it** または Ctrl+Enter を押します。**Transcript** に結果が出ます。**System Browser** は実行中のクラス・メソッドを閲覧できます。

[操作ガイドとショートカット](docs/editor.md) · [ゲームループ、物理、入力、描画、アセットの API](docs/runtime.md)

## ランタンに触れたときの動きを変える

`web/scene.json` では、オブジェクトに「いつ」「何に」「どんな変更をするか」を書きます。例えば、結晶を4個持ってランタンに触れると、キツネのジャンプ力を上げる仕掛けです。

```sh
./carol scene on camp activate '[{"minScore":4,"target":"fox","jump":460}]'
./carol scene get camp
```

この例は標準の演出を置き換えます。エディターでも **Scene → Waystone → On activate → Add action** で編集できます。結晶から門を開くなど、複数の物体を一緒に設定するには `./carol scene patch` を使います。

[6種類のイベントと5種類のアクション](docs/behaviors.md) · [htmx から取り入れた設計と参考資料](docs/design.md)

## 使いたいモデルだけをつなぐ

| 使い方 | 接続先 | できること |
| --- | --- | --- |
| 端末内の推論サーバー | Ollama、LM Studio、llama.cpp、vLLM、MLX LM、Docker Model Runner | 分担案、シーンの部分編集、シーンの点検 |
| クラウド API | OpenAI Responses、Gemini、Claude Messages、Mistral などの Chat Completions 互換 API | 同上。各社のコーディングアプリは不要 |
| コーディング CLI | Antigravity / Gemini CLI、Codex CLI、Claude Code | 分担案、ファイルの調査、許可した範囲内でのコードや素材の編集 |

例えば Ollama が起動し、`qwen2.5-coder:7b` を導入済みの場合、次の2行で名前を登録し、1工程の計画をプレビューできます。ここでは推論しません。

```sh
./carol ai provider add local-fox ollama qwen2.5-coder:7b
./carol ai plan 'ランタンに触れるとジャンプ力を上げる' --local-only --stages 1 \
  --step local-fox edit 'camp の activate で fox の jump を 460 にする'
```

実際に試すには Git の作業ツリーを整理し、`plan` を `run` に替えて `--live` を追加します。HTTP 接続には curl を使います。`--local-only` は Carol からのモデル接続をループバックに絞ります。推論サーバー側の転送設定も確認してください。

[モデル別のセットアップと API キー管理](docs/providers.md) · [担当ごとに渡す情報を選ぶ](docs/memory.md)

## AI の担当をその場で決める

**役割も実行順も未定** で始まります。工程数は既定で3つ。1つの登録名が担当できるのは1工程です。誰にでも、ゲームを変更する `edit` と、ゲームを変更せずに独立して検証する `review` を指定できます。

Git のユーザー情報を設定し、初期コミットがある作業ツリーで未コミットの変更を整理してから始めます。

### 1 工程ずつ指名する

```sh
./carol ai run '月夜の森で足場を見分けやすくする' --manual
./carol ai assign claude edit '最初の足場に月明かりを当てる'
./carol ai status
./carol ai prompt
```

ここまでは外部 AI を起動しません。手作業なら `status` の `worktree` で編集し、直下に `REPORT.md` を書いて `./carol ai resume --manual` を実行します。認証済みの CLI に任せるなら `./carol ai resume --live` で開始します。次の担当は結果を見てから `./carol ai assign gemini review '暗い背景でも足場の端が見えるか確かめる'` のように指名できます。

### 最初の AI に分担案を頼む

次は別のジョブの例です。最初に ChatGPT がゲームを読み、担当と順番を提案します。実作業の先頭は誰でも構いません。

```sh
./carol ai run '落下後の再開処理を直す' --live --lead chatgpt --pause
./carol ai proposal
```

案を読んで採用するなら `./carol ai approve`、自分で決めるなら `./carol ai assign` で担当・モード・作業内容を指定します。`./carol ai resume --live` で作業を開始し、`--pause` で各工程の区切りに担当を見直せます。

**外部送信**　`--live` では選んだ CLI や API にコードやシーン、指示が渡り、利用枠の消費や課金が発生する場合があります。`--push` を加えると各工程の変更と報告を `origin` の専用ブランチへ送ります。main へのマージは手動です。

[分担案・途中交代・手動テスト・復旧](docs/pipeline.md) · [共有ルールと担当別メモ](docs/memory.md)

## 操作を再現して次の仕事を決める

Node.js 22 以降で、付属の Ember Vale を決められた手順で自動プレイできます。`--pause` で AI の工程を区切り、結果を見てから次の担当を決められます。

```sh
./carol playtest checkpoint --json
./carol playtest win
```

前者は落下後の復帰と結晶の保持、後者はゴールまでの経路を確認します。描画とプラグインを省いたシミュレーションです。別のシーンを試す方法と終了コードは [プレイテスト](docs/playtest.md) を参照してください。

## ゲームを配る

| コマンド | 結果 |
| --- | --- |
| `./carol pack` | `build/Carol-Studio.html` と `build/Carol-Game.html` を生成。単一 HTML で開ける標準テンプレート向け |
| `./carol build` | エディターを除いた配信用ファイルを `dist/` に生成。プラグインも含む |
| `./carol preview` | 再ビルド後、ゲームを http://127.0.0.1:4174/ で確認 |
| `./carol publish OWNER/NAME` | 公開されるファイルを列挙。外部送信なし |
| `./carol publish OWNER/NAME --public` | 配信用の新しい公開リポジトリを作成し、GitHub Pages を設定 |
| `./carol publish OWNER/NAME --public --update` | Carol で配信済みのゲームを更新 |

公開には GitHub CLI の認証が必要です。開発リポジトリの公開設定は変わりません。`--public` はゲームの JavaScript、素材、シーン、プラグインを誰でも読める状態にします。必ず先に一覧とファイルの内容を確認してください。[公開と復旧の手順](docs/publish.md)

単体 HTML 版では **Save** でシーン JSON をダウンロードします。左上のゲーム名から **Import scene**、**Export game.html** を使えます。AI の実行、GitHub 公開、外部素材やプラグインを含むビルドはローカルの C++ ツールで行います。`pack` は付属のモジュール構成専用です。独自の依存ファイルは `web/modules/`、素材は `web/assets/` に置き、`build` を使ってください。`dist/` はビルド時に置き換えられるため、直接編集しないでください。

## ゲームと拡張の開発

プロジェクト直下で `./carol new ../my-game` を実行すると、現在のテンプレートから独立したソース一式を複製します。作成先で `make` を実行します。Git 履歴、認証情報、AI ジョブは複製しません。新しいプロジェクトで AI 連携を使う場合は、そのフォルダを Git で管理して初期コミットを作成してください。

```sh
./carol scene list
./carol scene get fox
./carol scene set fox jump 395
./carol scene move shard1 208 190
./carol scene add '{"id":"extra","type":"shard","name":"Star","x":400,"y":120,"w":14,"h":22}'
./carol scene remove extra
./carol check
```

ブラウザを開いたままコマンドでシーンを変えたら、再読み込みして反映します。保存が競合したときはエディターで JSON を退避してください。

| ゲーム内の処理 | 開発機の外部ツール |
| --- | --- |
| [C++ → WebAssembly](examples/cpp/dash.cpp) で加速 | [Python](examples/python/palette.py) で配色を生成 |
| [Rust → WebAssembly](examples/rust/feather.rs) で重力を制御 | [Go](examples/go/check.go) でシーンを検査 |
| [Lua → Fengari Web](examples/lua/moon.lua) でジャンプを強化 | `./carol ext run` で信頼できるスクリプトを実行 |

[各ツールチェーン、コマンド、拡張 API](docs/extensions.md) を参照してください。C++ は CLI、保存サーバー、シーン検証、ビルド、公開、AI 制御を担当します。ブラウザ側の描画・編集 UI は JavaScript です。初版は Canvas 2D の横スクロール用エディターで、3D シーンや Three.js の統合は含みません。

## テスト

`make test` は付属シーンを前提とした回帰テストです。C++17、GNU Make、Git 2.28 以降、Bash、Python 3.9 以降、Node.js 22 以降を使用します。追加コンパイラがない場合は該当するテストをスキップします。プログラムからの Git 操作は一時的なローカルリポジトリ、外部サービスは模擬 CLI と HTTP の模擬応答で確認します。curl があればループバックのテストサーバーにも実際に接続します。実際の AI 呼び出しや公開は行いません。

独自シーンの検証は `./carol check` を使ってください。形式・参照ファイルのチェックと、ゲームが実際にクリア可能かどうかのプレイテストは別に行います。
