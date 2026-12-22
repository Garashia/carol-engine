# 3Dワールド

[English](../world.md) · [CLI](cli.md) · [設定例](../../examples/world.json)

エンジンのルートで実行します。WebGL 対応ブラウザと、jsDelivr から Three.js 0.160.0 と GLB ローダーを取得するネット接続が必要です。

```sh
make
./carol new ../station --3d
cd ../station
make
./carol world schema
./carol world get main
./carol world patch '{"main":{"fov":78},"watch":{"mono":0.4}}' --dry-run
./carol world patch '{"main":{"fov":78},"watch":{"mono":0.4}}'
./carol world check
./carol preview
```

http://127.0.0.1:4174/ を開きます。WASD・矢印で移動、ドラッグで視点、Shift で疾走。タッチでは左半分で移動、右半分で視点を操作します。1P と 3P は主画面の切り替えです。監視映像は右上と空中のモニターに表示されます。

## AIからの編集

- 同じランタイムを含む既存プロジェクトは `./carol world init` で3Dに切り替えます。web/world.json があると serve、build、preview、publish が3Dを選択します。2Dの基本ファイルは検証に使うので残してください。world.json を web の外へ移すと2Dに戻ります。従来のエディタ、pack、Ember Vale のプレイテストは2D専用です。
- `world schema` は型とフィールドの対応表、`world get` は全設定を返します。ID は半角英数字、ハイフン、アンダースコアで1〜128文字。新規IDには type が必要です。
- 差分はID単位で結合します。値を null にすると項目またはIDを削除し、配列は丸ごと置き換えます。`world patch -` は標準入力、--dry-run は保存前の全体を返します。全体の検証後にファイルを置き換えます。エラーは標準エラーに JSON で出力し終了コードは1です。
- HTTPモデルにも3D設定が渡ります。返答例は `{"report":"画角変更","patch":{"main":{"fov":80}}}`。編集範囲を限定する際は web/world.json を指定してください。ID削除も可能なのでレビューを推奨します。
- ブラウザでは `window.carolWorld()` で座標、カメラ、画面とテクスチャの出力元、一時停止、FPSを取得できます。

## コンポーネント

座標は [x,y,z] で Y が上、色は #RRGGBB。unit は0〜1、gain は0〜100、@type はその型のID参照です。

| 型 | 設定 |
|---|---|
| mesh | 箱・球・円柱・GLB。位置、度単位の回転、サイズ（GLBは倍率）。solid は近距離形状の固定境界ボックスで判定。lod 距離を超えるとカメラごとに farModel または farShape（既定は箱）へ切り替え。両方を起動時に読み込みます。 |
| material | 色、発光、金属度、粗さ。feed 指定時はカメラ映像を照明に依存せず表示。GLB 本来の材質を使う場合は material を省略。 |
| light | 環境光、原点に向かう平行光、到達範囲付きの点光源。 |
| player | 最大1人。足元座標、移動速度、疾走倍率、旋回感度、キー設定。水平面で壁沿いに移動できます。重力・剛体物理は未対応。 |
| camera | 固定、プレイヤー注視、一人称、追従。first と chase は follow が必須。追従時の position は相対位置。縦画角5〜160度。ブルーム、彩度を落とす mono、露出、周辺減光を個別指定。 |
| ui | 左上基準の正規化座標でテキストやボタンを配置。座標、FPS、カメラ名を表示。停止、疾走、主画面切り替えを指定できます。 |

## 複数カメラとレンダーテクスチャ

カメラは1〜12台で最低1台を画面に出します。view は [左,上,幅,高さ] を0〜1で指定。大きな領域から描画し、最大領域が主画面です。ボタンで切り替えても主画面の領域は維持します。screen を false にすると切り替え用または映像専用になります。feed はカメラごとに1回、横幅 resolution（32〜2048、既定512）の16:9で描画します。再帰を避けるため映像にはモニターを映しません。画面描画とは別処理なので、スマホでは表示数と解像度を調整してください。

```sh
./carol import art/station.blend
./carol world patch '{"building":{"type":"mesh","model":"station","position":[8,0,-6],"solid":true,"lod":45,"farShape":"box"}}'
./carol build
```

model は web/assets/models 内の拡張子を除いた名前です。静的な単体GLBを使います。専用デコーダーが必要な圧縮形式やボーンアニメーション再生は未対応です。
