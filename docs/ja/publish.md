# ゲームを書き出して配る

[English](../publish.md) · **日本語**

[マニュアル](README.md) · [単体 HTML を作る](getting-started.md#4-保存したゲームを書き出す) · [配布の CLI](cli.md#配布)

## 配布形式を選ぶ

最初にエディターで **Save** を押します。次のコマンドはすべて保存済みのシーンを読み、手元の PC で完結します。

| やりたいこと | コマンド | 結果 |
| --- | --- | --- |
| 1ファイルで渡す | `./carol pack` | 遊ぶ人には `build/Carol-Game.html`、編集する人には `build/Carol-Studio.html` を渡す |
| 追加素材やプラグインも一緒に配る | `./carol build` | エディターを除いた `dist/` ができる。フォルダの中身一式を Web サーバーに置く |
| 配信時の表示を確かめる | `./carol preview` | 再ビルドしたゲームを [ローカルで開く](http://127.0.0.1:4174/)。終了は Ctrl+C |

`pack` は付属のモジュール構成専用です。単体版 Studio の **Save** では JSON をダウンロードします。左上のゲーム名から **Import scene** で読み込み、**Export game.html** で編集中のゲームを書き出せます。AI の実行や GitHub への公開には C++ の CLI を使います。

独自モジュールは `web/modules/`、素材は `web/assets/` に置きます。どちらかのフォルダを作ったら、中身が空でも `build` を使います。プラグインを登録した場合も同様です。`build`、`preview`、`publish` は毎回 `dist/` を作り直すため、編集は `web/` 側で行います。`unmanaged dist/ exists` と出たら、既存フォルダの内容を確認して別の場所へ退避します。

## GitHub Pages で公開する

開発用リポジトリの公開設定を変えずに、配信用のゲームを別の公開リポジトリに置けます。ローカルの Git 履歴や AI の引き継ぎメモは送信しません。配信物に含まれる JavaScript、シーン、素材、Lua や WebAssembly のプラグイン、公開履歴は誰でも取得できます。

### 1. 公開前に確認する

ゲームのプロジェクト直下で実行します。以下の `PLAYER` は自分の GitHub ユーザー名か管理する組織名、`ember-vale` は新しいゲーム専用リポジトリ名に置き換えてください。

```sh
./carol publish PLAYER/ember-vale
```

この段階ではローカルでビルドして公開予定のファイルを表示するだけで、GitHub には接続しません。`dist/` の内容を確認してください。シンボリックリンク、ドットで始まるファイル（`.nojekyll` を除く）、一部の鍵ファイルなどは公開を拒否しますが、コードや JSON に書かれた秘密情報は検出できません。API キーはゲームに含めないでください。

### 2. 初回公開

Git 2.28 以降と [GitHub CLI](https://cli.github.com/) が必要です。初回は `gh auth login --hostname github.com` で認証し、`gh auth status` でアカウントを確かめます。対象アカウントで公開リポジトリの作成、コードの書き込み、Pages の有効化が許可されている必要があります。

```sh
./carol publish PLAYER/ember-vale --public
```

`--public` を付けると、確認プロンプトなしで公開します。

1. 新しい公開リポジトリを作成します。同名の既存リポジトリがあれば停止します。
2. 独立した一時 Git リポジトリから、配信物と更新管理用の `.carol-pages` を `main` に送ります。
3. GitHub Pages で `main` のルートを配信するように設定し、GitHub が返した URL を表示します。配信の完了まで時間がかかることがあります。進捗は配信用リポジトリの **Actions** と **Settings → Pages** で確認できます。

GitHub.com のプロジェクトサイト専用です。`PLAYER/PLAYER.github.io` のようなアカウント直下のサイトや独自ドメインの設定には対応しません。

### 3. アップデートと復旧

```sh
./carol publish PLAYER/ember-vale --public --update
```

このコマンドはビルドし直した配信物で公開内容を置き換えます。前回の配信物から削除したファイルは公開先の最新バージョンからも消えます。Git の過去の履歴は残ります。

- 公開先が非公開、管理ファイルがない、前回以降に手作業で内容が変更された、Pages の配信元が異なる場合は停止します。強制プッシュは行いません。手動で編集した配信先を使っている場合は、変更を取り込んだうえで別名のリポジトリに初回公開できます。
- ファイル送信後に Pages の有効化だけが失敗した場合、**ファイルは公開済み**です。権限を確認して `--public --update` で再試行してください。新しい変更がなければ追加のコミットは作成しません。
- リポジトリ作成後、最初のプッシュの前に失敗した場合、空の公開リポジトリが残ることがあります。GitHub で状態を確認し、認証やアクセス設定を直した後に別名で公開できます。

実装の参照先は [gh repo create](https://cli.github.com/manual/gh_repo_create)、[gh api](https://cli.github.com/manual/gh_api)、[GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages#create-a-github-pages-site) です。オフライン検証はプロジェクト直下で `bash tests/publish.sh ./carol` を実行します。
