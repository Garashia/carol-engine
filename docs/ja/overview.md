# Carol Engine 日本語版

[English](../../README.md) · **日本語**

[マニュアル](README.md) · [はじめてのゲーム編集](getting-started.md) · [CLI リファレンス](cli.md) · [日本語 Wiki](https://github.com/Garashia/carol-engine/wiki/Japanese)

[AI操作とMCP](control.md) · [3Dの処理を差し替える](world-modules.md) · [Blender生成](generator.md)

[3Dワールドを作る](world.md) — `./carol new ../station --3d` で複数カメラ、レンダーテクスチャ、GLB を試せます。

**Carol 0.4.0** は、WebGL 3D と Canvas 2D に対応しています。C++17 のコマンドラインツールと Smalltalk 風のエディターで、同じ [シーンファイル](../../web/scene.json) を編集できます。

![Ember Vale のゲーム画面。夕暮れの森を白いキツネが走る](../ember-vale.png)

## AI にゲーム制作を頼む

コマンド実行または MCP に対応した AI でこのリポジトリを開きます。ビルド後は、例えば次のように依頼できます。

> Carol の 3D サンプルで、メインカメラだけ画角を 75 度にして。ほかのカメラはそのまま。スマホ向け画面で一人称に切り替えて歩けるか試し、差分を見せて。

AI は `./carol brief` でプロジェクトを調べ、直接編集したり、途中からローカルモデルに一工程だけ任せたりできます。[AI に依頼する手順](agent.md) · [推論サーバーの検出](model-discovery.md) · [GGUF の起動](local-model.md)

## サンプルを起動する

Linux、macOS、Windows の WSL2 で Git、C++17 対応コンパイラ、GNU Make を用意します。編集とプレイに AI アカウントや npm は不要です。

```sh
git clone https://github.com/Garashia/carol-engine.git
cd carol-engine
make -j4
./carol check
./carol serve
```

`Project OK` が出てサーバーが起動したら、[エディター](http://127.0.0.1:4173/) を開いて **Play** を押します。**← →** で走り、**Space** で穴を飛び越え、右端の門を目指しましょう。**Esc** で編集に戻り、ターミナルの **Ctrl+C** で終了します。

## 仕掛けをひとつ作る

ランタンを通ると、キツネのジャンプが高くなるようにしてみましょう。**Scene** で `camp` を検索し、**Waystone** を選びます。**Inspector → On activate → ＋ Add action** で **Jump · #fox** を選び、もう一度 **Play** を押します。

「いつ、何を、どう変えるか」はランタン自身に記録できます。次はジャンプだけを設定した場合の抜粋です。

```json
{
  "on": {
    "activate": [
      { "target": "fox", "jump": 460 }
    ]
  }
}
```

[既存の演出を残して保存する](editor.md#ランタンをジャンプ台にする) · [コマンドで仕掛けを作る](behaviors.md) · [設計の考え方](design.md)

## 目的から探す

| やりたいこと | 読むページ |
| --- | --- |
| 自分のステージを作る | [複製から単体 HTML まで](getting-started.md) · [エディター操作](editor.md) |
| ゲームの動きを書く | [Canvas 2D API](runtime.md) · [C++、Rust、Lua、Python、Go](extensions.md) |
| AI に作業を引き継ぐ | [ローカル LLM とクラウド API](providers.md) · [担当と順番を決める](pipeline.md) · [渡す履歴を選ぶ](memory.md) |
| 動作を確かめて配る | [自動プレイ](playtest.md) · [GitHub Pages で公開](publish.md) |
| Carol 本体を改良する | [コードの場所・テスト・変更の提案](CONTRIBUTING.md) · [Issues](https://github.com/Garashia/carol-engine/issues) |

AI の担当は毎回自由に選べます。`./carol ai plan '最初の足場を広くする'` で、モデルを呼び出さずに計画を確認できます。

## ライセンス

Carol Engine 本体、付属サンプル、ドキュメントには [MIT-0](../../LICENSE) を適用しています。改変、再配布、販売が可能で、Carol のクレジット表示やライセンス文の同梱は任意です。第三者のライブラリ、モデル、素材にはそれぞれの利用条件が適用されます。
