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

Carol は 1 工程ずつ専用の Git 作業ツリーで実行します。各工程は変更と引き継ぎメモを 1 コミットにまとめ、次の担当が同じブランチで読みます。初期設定は Gemini が美術・配置、ChatGPT がゲーム処理、Claude が統合・検証です。担当内容は自由に設定できます。

```sh
./carol doctor
./carol ai role gemini '森に月明かりと光る足場を配置する'
./carol ai role chatgpt '足場の当たり判定と点滅の周期を実装する'
./carol ai role claude 'すべての区間を越えられるか検証し、必要なら直す'
./carol ai plan '月夜のステージを作る'
```

`plan` は送信しません。実行前に Git のユーザー情報を設定し、未コミットの変更を整理します。認証済みの Antigravity CLI（Gemini を選択）、Codex CLI、Claude Code と、書き込み可能な GitHub の `origin` がある場合は次のコマンドで 3 工程を実行します。

```sh
./carol ai run '月夜のステージを作る' --live --push
./carol ai status
```

**実行時の範囲**　`--live` は各社の CLI を呼び、コードや依頼内容を送信できます。利用枠の消費や課金が発生する場合があります。`--push` は各コミットを GitHub に送信し、リモートのコミット ID を確認してから次に進みます。失敗したらそこで停止します。レビュー前に main へ自動マージする処理はありません。

完全手動で試すには `./carol ai run '月夜のステージを作る' --manual` を使用します。詳細は [担当ごとの作業、再開、確認とマージ](docs/pipeline.md) を参照してください。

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
