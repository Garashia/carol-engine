# Carol のゲーム拡張と制作ツール

[English](../extensions.md) · **日本語**

[マニュアル](README.md) · [拡張の CLI](cli.md#拡張) · [ゲームを配る](publish.md)

ゲーム中の処理は C++17 / Rust の WebAssembly または Lua で追加できます。
素材生成や検査は開発機で Python / Go を実行します。初期状態は拡張なしで動作します。
以下はプロジェクト直下から実行してください。

## ゲーム内で動くサンプル

| 言語 | コマンド | 効果 |
| --- | --- | --- |
| [C++](../../examples/cpp/dash.cpp) | `./carol ext build cpp examples/cpp/dash.cpp` | 結晶を1個以上持つと移動速度が25%上がる |
| [Rust](../../examples/rust/feather.rs) | `./carol ext build rust examples/rust/feather.rs` | 落下時の重力を70%にする |
| [Lua](../../examples/lua/moon.lua) | `./carol ext build lua examples/lua/moon.lua` | ジャンプ力が15%上がる |

構築してブラウザを再読み込みすると、エディターのプレビューとゲーム本体の両方に反映されます。
`./carol ext list` で読み込み順を確認し、例えば `./carol ext remove dash.wasm` で
登録と生成物を削除します。元のソースは残ります。

### コンパイラと依存関係

- C++ には wasm32 対応の `clang++` と `wasm-ld` が必要です。付属のビルドは
  `-nostdlib`、例外と RTTI なしの単一ソース向けです。
- Rust には `rustc` と `wasm32-unknown-unknown` が必要です。
  [rustup の場合](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html)
  は `rustup target add wasm32-unknown-unknown` で追加します。単一ファイルを
  Rust 2021 の cdylib としてビルドします。
- 自分でビルドした互換モジュールも `./carol ext build wasm path/to/example.wasm` で登録できます。
  ビルド時はヘッダーのみ検査し、書き出し関数などの互換性はブラウザが読み込み時に検査します。
- Lua は [Fengari Web](https://github.com/fengari-lua/fengari-web) を使用します。
  初回に信頼できる配布物を用意し、以下のどちらかでローカルに組み込みます。
  配布時はランタイムとその依存パッケージのライセンス表記も同梱してください。

```sh
# 方法1   npm で導入し、既定パス node_modules/fengari-web/dist/fengari-web.js からコピー
npm install --no-save --ignore-scripts fengari-web@0.1.4
./carol ext build lua examples/lua/moon.lua

# 方法2   ブラウザ版 JS を直接指定
./carol ext build lua examples/lua/moon.lua /path/to/fengari-web.js
```

Carol は実行時に CDN へアクセスしません。コピー済みの `web/plugins/fengari-web.js` は
共用し、Lua 拡張を外しても残ります。入れ替えるにはビルド時にもう一度 JS を指定してください。

## 毎フレームの処理

ゲームの固定時間ステップごとに、物理演算の直前に登録順で拡張が呼ばれます。
C++ / Rust 側の ABI は次の通りです。サンプルを複製して試せます。

| 向き | ABI |
| --- | --- |
| ゲームから呼ぶ関数 | `carol_tick(dt: f64) -> void`。dt は秒 |
| 拡張が読み取る関数 | `env.carol_get(index: i32) -> f64` |
| 拡張が書き込む関数 | `env.carol_set(index: i32, value: f64) -> void` |

| 番号 | 項目 | アクセス |
| --- | --- | --- |
| 0, 1 | プレイヤーの x, y（ピクセル） | 読み書き |
| 2, 3 | 横速度 vx, 縦速度 vy（ピクセル毎秒） | 読み書き |
| 4, 5, 6 | 速度上限、ジャンプ力、重力 | 読み書き。毎ステップの冒頭で基本値に戻る |
| 7, 8, 9 | 接地中（0/1）、左右入力、ジャンプ入力（0/1） | 読み取り |
| 10, 11 | 経過時間（秒）、得点 | 読み取り |

Lua ファイルは `return function(frame, dt) ... end` の形で関数を返します。
`frame.player` の `x, y, vx, vy, speed, jump, grounded`、`frame.gravity`、
`frame.input.x`、`frame.input.jump`、`frame.time`、`frame.score`、`frame.entities`
にアクセスできます。Fengari の JS 連携を使うため、entities の先頭は `[0]` です。

`web/plugins/manifest.json` は有効な `.wasm` と `.lua` のファイル名を並べた JSON 配列です。
手動で順序を変更できます。ファイル名の拡張子より前は、英数字で始まる半角英数字・ハイフン・下線の
1〜64文字です。同名を再ビルドすると順序を保って上書きするため、C++ と Rust では別名を使ってください。
生成物は公開時にも必要です。別のマシンで再ビルドしない場合は `web/plugins/` を一緒に管理してください。

## 制作ツール

[Python の配色ツール](../../examples/python/palette.py) と [Go のシーン検査](../../examples/go/check.go) は、開発機で使うサンプルです。

```sh
# 4段階のグラデーションを RGBA の JSON で出力
./carol ext run python examples/python/palette.py --steps 4 > palette.json

# シーン内の ID 重複、寸法、プレイヤーとゴールの数を検査
./carol ext run go examples/go/check.go web/scene.json
```

Python 3、または Go 1.16 以降の `go` が必要です。末尾の引数はそのままスクリプトへ渡します。
ツールは開発機のユーザー権限で動きます。ゲーム拡張も同じページで動作し、Lua は
JavaScript にアクセスできます。実行前にソースと依存関係を確認してください。
