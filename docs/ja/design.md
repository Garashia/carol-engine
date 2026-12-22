# Carol 0.4 の設計と調査メモ

[English](../design.md) · **日本語**

[マニュアル](README.md) · [仕掛けを試す](behaviors.md) · [実装とテスト](CONTRIBUTING.md)

**ランタンを調べれば、触れたときに何が起きるか分かる。** Carol の標準ステージでは、ランタン `camp` の位置、見た目の種類、起動時の演出を同じオブジェクトで読めます。次のコマンドで見てください。

```sh
./carol scene get camp
```

`on.activate` には、青い粒子を出すアクションと、結晶を4個以上持つときにだけ音を鳴らすアクションがあります。試しに、ジャンプ力を上げる仕掛けに差し替えます。

```sh
./carol scene on camp activate '[{"target":"fox","jump":460}]'
./carol serve
```

**Play** でランタンを通過し、前後のジャンプを比べます。実行時の変更は再スタートで初期化されます。上のコマンドで書いたルールそのものはファイルに残ります。[元の演出に戻す方法と各イベント](behaviors.md)

## 調査で参照した設計

| 参照した一次資料 | 資料で説明されていること | Carol での判断 |
| --- | --- | --- |
| htmx [Locality of Behaviour](https://htmx.org/essays/locality-of-behaviour/) | 一つの要素の振る舞いをその近くで読めるようにする考え方 | 仕掛けを発生元の `on` に置く。Inspector でも物体を選んだ場所で編集する |
| htmx [hx-trigger](https://htmx.org/attributes/hx-trigger/)・[hx-target](https://htmx.org/attributes/hx-target/)・[hx-swap](https://htmx.org/attributes/hx-swap/) | リクエストのきっかけ、反映先、反映方法を属性で指定できる | ゲーム内のイベント名、対象 ID、変更する値を組み合わせる。実行中のイベントは端末内で処理する |
| htmx [リクエストと応答](https://htmx.org/docs/#requests) | 応答として HTML の断片を受け取り、対象に反映できる | 制作中は ID 付きの JSON 差分を編集単位にする。小さな LLM にシーン全体を書き直させずに済む |
| React [Render and Commit](https://react.dev/learn/render-and-commit) | 再レンダー時に必要な DOM 操作を計算して適用する | 部分更新だけでは両者の違いは説明できない。Carol では「どこにルールを書くか」「何を受け渡すか」に着目した |
| Godot [Signals](https://docs.godotengine.org/en/stable/getting_started/step_by_step/signals.html) | 二つのオブジェクトが互いを直接参照せずに変化を伝えられる | 小規模なステージでは対象を追いやすい明示的な ID を使う。ID の削除で壊れる参照は保存前に検出する |
| Godot [コマンドライン](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html) | 画面を開かずに実行できるモードを備える | Carol ではシーン検証、入力を再現するテスト、配信用の出力を個別のコマンドに分ける |

右列は Carol 側の設計判断です。htmx や React は依存関係に含みません。両者との性能比較は行っていません。

## 編集中とプレイ中の境界

| 操作 | 入力 | 反映先 |
| --- | --- | --- |
| Inspector で既存オブジェクトの値を変えて Save | 変更した ID とフィールドを `PATCH /api/scene` に送る | 開発中の `web/scene.json`。ETag が異なると保存を止める |
| オブジェクトの追加・削除、ワールドの変更等 | 全体を `PUT /api/scene` に送る | 同じシーン。全件を検証してから保存 |
| `scene patch` | Inspector と同じ差分配列 | `--dry-run` なら結果を標準出力に表示。通常は検証後に保存 |
| HTTP で LLM に編集を依頼 | モデルから報告と差分配列を受け取る | その担当の作業場所。確認を経て専用ブランチに記録 |
| ゲーム中のイベント | `on` に列挙したアクション | プレイ中のメモリーのみ。ファイルや外部モデルにアクセスしない |

部分更新は編集の単位です。C++ は整合性を確かめるためにシーン全体を読み、検証した結果を一時ファイルから置き換えます。変更対象以外のオブジェクトの書式はそのまま残します。Canvas の描画は従来のゲームループを使います。

## どこまで宣言で書くか

結晶で門を開く、着地時に粒子を出す、といった仕掛けには既存のアクションを組み合わせます。新しい物理法則、経路探索、独自の描画は [JavaScript のランタイム](runtime.md) や [Lua・Wasm 拡張](extensions.md) の担当です。`on` に任意のスクリプトを埋め込む機能はありません。

モデルとの連携は開発時に選べます。AI なしでゲームを開き、編集し、公開できます。プロジェクトごとに名前を登録できる [HTTP 接続](providers.md) と、ソースを編集できる [コーディング CLI](pipeline.md) の2経路があります。HTTP 接続では、決められた差分以外を受け取ったときに工程を失敗として止めます。小さなモデルがどの程度形式を守れるかは、利用するモデルと設定で変わります。
