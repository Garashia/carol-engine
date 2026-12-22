# Carol Engine マニュアル

[English](../README.md) · **日本語**

[プロジェクト概要](overview.md) · [コマンド一覧](cli.md) · [Wiki の実習](https://github.com/Garashia/carol-engine/wiki/Japanese) · [変更の提案](CONTRIBUTING.md)

**Carol 0.4.0** の使い方と仕様をまとめています。手元の版は `./carol --version` で確認できます。別の版を使っている場合は、そのソースに付属する `docs/ja/README.md` から読み始めてください。

## はじめて使う

**[白いキツネの速さを変えて、遊べる HTML を作る](getting-started.md)**

付属ゲーム *Ember Vale* を複製し、最初の穴を飛び越えて、速度を変える前後の違いを比べます。必要なものは Git、C++17 対応コンパイラ、GNU Make とブラウザです。

## ゲームを作る

| 作業 | ガイド | 参照先 |
| --- | --- | --- |
| 足場や結晶を並べる | [Scene と Inspector](editor.md#最初の編集) | [ショートカット](editor.md#ショートカット) |
| ランタンや門に仕掛けを付ける | [結晶を拾うと門が現れる](behaviors.md#スイッチで門を出現させる) | [イベント](behaviors.md#どの瞬間に動くか) · [アクション](behaviors.md#何を変更できるか) |
| 新しいステージを定義する | [結晶が1個のシーン](runtime.md#シーンを作る) | [座標と保存時の制限](editor.md#データの扱い) |
| ゲームのルールや描画を変える | [ゲームコードを差し替える](runtime.md#ゲームコードを差し替える) | [Canvas 2D の共通部品](runtime.md#共通部品から新しいゲームを作る) |
| 他の言語を使う | [C++・Rust・Lua のサンプル](extensions.md#ゲーム内で動くサンプル) | [拡張 API](extensions.md#毎フレームの処理) · [Python・Go の制作ツール](extensions.md#制作ツール) |
| 遊べるか確かめて配る | [結晶の保持とゴールのテスト](playtest.md) | [配布形式の選択](publish.md) · [公開と更新](publish.md#github-pages-で公開する) |

## AI と開発する

[AI にゲーム制作を頼む](agent.md) · [ローカルモデルを探す](model-discovery.md) · [GGUF を使う](local-model.md)

**1モデルだけで試す**なら、[Ollama での最初の1工程](providers.md#まず-ollama-で1工程だけ試す) から始めます。担当を増やすときも、役割と順番はジョブごとに決められます。

- **接続する**　[ローカル推論サーバー](providers.md#使っているローカルサーバーを選ぶ) · [GPT・Gemini・Claude などの API](providers.md#クラウド-api-をコーディング-cli-と別に登録する) · [コーディング CLI](pipeline.md#3-事前に手順を組む)
- **仕事を渡す**　[自分で指名](pipeline.md#1-まず手動で-1-工程ずつ試す) · [最初の AI に分担案を依頼](pipeline.md#2-最初の-ai-に分担案を頼む) · [渡すメモと履歴の選択](memory.md)
- **結果を受け取る**　[途中のシーンを検証](playtest.md#工程の合間に変更を試す) · [差分を確認して取り込む](pipeline.md#7-差分を確認して取り込む)

## コマンドや実装を調べる

- [CLI リファレンス](cli.md) で、引数、保存先、外部送信の有無を調べられます。
- [設計と調査資料](design.md) では、htmx から取り入れた考え方や、シーンと実行中の状態を分ける理由を説明しています。
- [開発者ガイド](CONTRIBUTING.md) には、実装の場所、テスト方法、不具合や修正の伝え方があります。

## 困ったとき

| 症状 | 最初に確認すること |
| --- | --- |
| エディターが開かない、保存先が分からない | [起動と保存の確認](getting-started.md#困ったとき) |
| `check` は通るのに自動プレイが失敗する | [付属シーンの操作と期待値](playtest.md) |
| モデルに接続できない | [登録名、URL、認証の確認](providers.md#設定の管理とトラブル対処) |
| AI の処理が途中で止まった | [ジョブの状態と再開方法](pipeline.md#6-保存先と停止時の対応) |
| 公開先の更新に失敗した | [GitHub Pages の復旧](publish.md#3-アップデートと復旧) |
