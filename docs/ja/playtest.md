# Ember Vale のプレイテスト

[English](../playtest.md) · **日本語**

[マニュアル](README.md) · [ゲームの操作](runtime.md#ember-vale-の遊び方) · [エンジンのテスト](CONTRIBUTING.md#回帰テストをまとめて実行する)

Node.js 22 以降を用意し、Carol のルートで実行します。ブラウザーや AI の起動、追加パッケージのインストールは不要です。

```sh
./carol playtest --list
./carol playtest
./carol playtest checkpoint
./carol playtest win --json
```

シナリオ名を省くと両方を実行します。付属の `web/scene.json` で右キーを押し続け、決められた X 座標を越えて接地したときにジャンプします。時計は毎秒 60 フレームで進み、各シナリオは最大 540 フレームで終了します。

| シナリオ | 操作と合格条件 |
| --- | --- |
| `checkpoint` | 2 回ジャンプしてランタンを通過し、そのまま落下。1 回の死亡後に `camp` で再開し、落下前の結晶 4 個を保持する |
| `win` | 8 回のジャンプでランタンを通過し、結晶を全 8 個集めて一度も死亡せずゴールする |

## 工程の合間に変更を試す

`./carol ai status` の `checkout` が `.carol/ai-1234` の場合、次の例でその時点のシーンを検証できます。作業中の変更を確認するには、該当の `worktree` にある `web/scene.json` を指定します。

```sh
./carol playtest checkpoint --scene .carol/ai-1234/web/scene.json --json
```

`--scene` はプロジェクト内の 2 MiB 以下の JSON に対応します。ゲームコードは常に実行元の `web/game.js` と `web/engine.js` を使います。指定先のコードやプラグインは読み込みません。描画結果、音声、実機の入力は [ブラウザーで確認](runtime.md) してください。

ゲームコードも変わったときは、先に差分を読み、実行してよいことを確認してください。次の例では `checkout` にあるテストとゲームコードを Node.js で実行します。括弧の中だけ作業場所を移すので、続けて元のプロジェクトで担当を指名できます。

```sh
git diff HEAD carol/ai-1234 -- web/
(cd .carol/ai-1234 && ../../carol playtest --json)
```

終了コードは成功が 0、シナリオの失敗が 1、引数やシーンの読み込みエラーが 2 です。`--json` では全体の `passed` と各シナリオの `results` を出力します。失敗したら `expected` と `actual` を比較し、`frame`、`player`、`jumpsTaken` からどこまで進んだかを確認します。

## クリアしてもテストが失敗するとき

判定は付属ステージ専用です。[入門編](getting-started.md) のように `fox` の `speed` だけを 176 から 220 にすると、同じ地点でジャンプしても着地点が変わります。Carol 0.4.0 の `win` では、門に到達しても結晶が7個で、期待値の8個に届きません。

まず変更前のプロジェクトで同じテストを実行し、編集版の `--json` と比べます。意図した変更なら、[シナリオ定義](../../tests/playtest.mjs) のジャンプ位置や期待値をゲームに合わせます。付属のシナリオ自体を直した場合は `node tests/playtest_test.mjs ./carol` で再現性と失敗時の出力も検証できます。
