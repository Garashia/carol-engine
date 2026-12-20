# Carol Engine

C++17 のコマンドラインからゲームを編集、検証、配信する開発ツールです。Canvas 2D のランタイム、Smalltalk の System Browser に着想を得たエディター、3 つの AI を順番に動かす Git 連携を同梱しています。最初のプロジェクトはオリジナルの横スクロールゲーム **Ember Vale** です。

![Ember Vale のゲーム画面。夕暮れの森を白いキツネが走る](docs/ember-vale.png)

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

## Gemini → ChatGPT → Claude

**コードは順に引き継ぎ、指示は担当ごとに絞ります。** Gemini が美術・配置、ChatGPT がゲーム処理を担当し、Claude がその時点のゲームを独立にレビューします。Carol は依頼、各担当への指示、報告をローカルに記録します。先行担当の報告を求められたら、その担当に渡す報告を開発者が 1 件選べます。

```sh
./carol doctor
./carol ai role gemini '森に月明かりと光る足場を配置する'
./carol ai role chatgpt '足場の当たり判定と点滅の周期を実装する'
./carol ai role claude 'すべての区間を越えられるか検証し、再現手順を報告する'
./carol ai scope gemini web/scene.json web/assets/
./carol ai memory set rules 'キーボードとタッチの両方でクリア可能にする'
./carol ai memory add task gemini '光る足場には輪郭線を付ける'
./carol ai plan '月夜のステージを作る'
./carol ai project gemini '月夜のステージを作る'
./carol ai project claude '月夜のステージを作る'
```

`plan` で担当順を、`project` で各担当に渡す指示を送信前に確認できます。上の例で「輪郭線」の指示を受け取るのは Gemini だけです。`scope` で Gemini が変更できる場所をシーンと素材に限定しています。Claude の初回レビューでは過去の判断や失敗のメモを省き、ゲームの変更も受け付けません。レビュー後の修正まで任せる場合は、開始時に `--revise` を追加します。

実行前に Git のユーザー情報を設定し、未コミットの変更を整理します。認証済みの Antigravity CLI（Gemini を選択）、Codex CLI、Claude Code と、書き込み可能な GitHub の `origin` があれば、次のコマンドで 3 工程を実行できます。

```sh
./carol ai run '月夜のステージを作る' --live --push
./carol ai status
```

**実行時の範囲**　`--live` は外部 CLI を起動します。コードや依頼内容の送信、利用枠の消費や課金が発生する場合があります。担当別の作業フォルダは OS の権限を制限しません。`--push` はゲームの変更と報告を含む各コミットを GitHub の専用ブランチに送り、コミット ID を照合します。main への自動マージは行いません。

外部 CLI を起動せずに試すには `./carol ai run '月夜のステージを作る' --manual` を使います。各工程の作業フォルダに `REPORT.md` を書いてから `./carol ai resume --manual` で進みます。

[手動実行、履歴の開示、再開とマージ](docs/pipeline.md) · [共有ルール、担当別のメモと履歴](docs/memory.md)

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

`make test` は付属シーンを前提とした回帰テストです。C++17、GNU Make、Git 2.28 以降、Bash、Python 3.9 以降、Node.js 22 以降を使用します。追加コンパイラがない場合は該当するテストをスキップします。プログラムからの Git 操作は一時的なローカルリポジトリ、外部サービスは模擬 CLI で確認します。実際の AI 呼び出しや公開は行いません。

独自シーンの検証は `./carol check` を使ってください。形式・参照ファイルのチェックと、ゲームが実際にクリア可能かどうかのプレイテストは別に行います。
