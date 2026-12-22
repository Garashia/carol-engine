# Carol Engine の改善に参加する

[English](../CONTRIBUTING.md) · **日本語**

[プロジェクト概要](overview.md) · [ドキュメント一覧](README.md) · [Issues](https://github.com/Garashia/carol-engine/issues)

## 説明を直す

誤字やリンク切れは、GitHub で該当の Markdown ファイルを開き、鉛筆アイコンから編集できます。**Preview** で表示を確認し、変更を自分のブランチに保存して、[プルリクエスト](https://github.com/Garashia/carol-engine/compare)を作成します。操作例の修正なら、試したコマンドと実際の出力も添えると、同じ手順を追えます。

英語版は `docs/`、日本語版は `docs/ja/` にあります。ルートの `README.md` に対応するのは [日本語版の概要](overview.md) です。コマンドや見出しを変更するときは、両方のページで手順と見出しへのリンクを確認してください。ページ上部の言語リンクから同じ内容のページに移動できます。

## 不具合を報告する

[既存の報告](https://github.com/Garashia/carol-engine/issues)を検索し、同じ現象が見つからなければ、次の情報をまとめて [Issue を作成](https://github.com/Garashia/carol-engine/issues/new)できます。

- `./carol --version` の結果、OS、画面の問題ならブラウザ名とバージョン
- 付属の Ember Vale から再現する最短の手順。独自のシーンが必要なら、問題が起きる最小限の変更
- 期待した結果と実際の結果、関連するエラーの抜粋

Issue とプルリクエストは公開されます。ログや画像に API キー、非公開のコード、個人情報が含まれていないか確認してください。`.env` や、指示・作業履歴を含む `.carol/` は添付しないでください。

## 変更箇所からテストを選ぶ

プロジェクト直下で `make check` を実行すると、C++ の CLI をビルドし、シーンと参照ファイルを検査します。成功すると `Project OK` と表示されます。

| 変更する機能 | 実装を読む | 確認するコマンド |
| --- | --- | --- |
| CLI・シーンの保存 | [コマンド](../../src/main.cpp)・[検証](../../src/scene.cpp)・[サーバー](../../src/server.cpp) | `python3 tests/core.py ./carol` |
| エディター | [画面](../../web/index.html)・[操作](../../web/editor.js) | `./carol serve` で[編集と保存](editor.md)を試し、再読み込みして確認 |
| 物理・ゲーム進行 | [エンジン](../../web/engine.js)・[Ember Vale](../../web/game.js) | `node tests/runtime.mjs` と `./carol playtest` |
| イベントと効果 | [シーン検証](../../src/scene.cpp)・[ブラウザ側の検証](../../web/engine.js) | `node tests/behaviors.mjs` と `python3 tests/core.py ./carol` |
| AI の分担・履歴 | [工程](../../src/pipeline.cpp)・[履歴](../../src/memory.cpp) | `bash tests/pipeline.sh ./carol` と `bash tests/memory.sh ./carol` |
| モデルとの通信・編集 | [通信](../../src/llm.cpp)・[シーン編集](../../src/scene_model.cpp) | `python3 tests/llm_transport.py ./carol` と `python3 tests/scene_model.py ./carol` |
| ゲーム拡張 | [CLI](../../src/extensions.cpp)・[読み込み](../../web/extensions.js) | `bash tests/extensions.sh ./carol` |
| GitHub Pages への公開 | [ビルド](../../src/project.cpp)・[公開](../../src/publish.cpp) | `bash tests/publish.sh ./carol` |

独自のシーンでは `./carol check` で形式と参照ファイルを検査し、実際にプレイしてクリアできるか確かめます。[自動プレイ](playtest.md)の操作と合格条件は付属ステージ専用です。

## 回帰テストをまとめて実行する

付属シーンを使い、C++17 対応コンパイラ、GNU Make、Git 2.28 以降、Bash、Python 3.9 以降、Node.js 22 以降を用意します。

```sh
make test
```

[Makefile](../../Makefile) のテストは、一時的なローカル Git リポジトリと模擬 CLI、HTTP の模擬応答を使います。curl があれば、ループバックのテストサーバーへの接続も検証します。実際の AI の呼び出しや GitHub での公開は行いません。

Go、C++ から WebAssembly への変換、Rust から WebAssembly への変換は、それぞれに必要な[ツールチェーン](extensions.md)がなければ該当するテストをスキップします。プルリクエストには変更の目的、確認した手順と結果、スキップした項目を添えると、レビュー時に検証の範囲が分かります。
