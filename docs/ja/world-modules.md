# 3Dの処理を差し替える

[English](../world-modules.md) · [3Dワールドの書式](world.md)

標準の2Dプロジェクトで `./carol world init` を実行するか、`--3d` を付けてプロジェクトを作ります。プロジェクト内の `web/world/` を直接編集します。`./carol serve` ではブラウザを再読み込みします。preview では先に再ビルドしてください。コード編集を許可したAIは指定範囲内のモジュールを書き換えられます。HTTP経由のワールド差分はJSONに限られます。JavaScript と GLSL の変更内容を確認してから起動してください。

## 個々の処理を差し替える

[world.js](../../web/world.js) から次の関数を呼び出します。プロジェクト内のソースを編集し、再読み込みしてください。

| ファイル | 変更できる関数 |
|---|---|
| [objects.js](../../web/world/objects.js) | material は材質、light は照明、mesh は基本形状と GLB、place は配置と LOD の準備、collider は固定境界、player は自機の見た目 |
| [camera.js](../../web/world/camera.js) | camera は投影、layout と viewport は複数画面の配置、pose は標準動作、selectLOD は各視点での描画レベル選択 |
| [hud.js](../../web/world/hud.js) | element は画面配置、bind は操作、update は表示値の更新 |
| [movement.js](../../web/world/movement.js) | controls は入力の解釈、controller は移動と衝突応答 |

標準の collider は軸に平行な境界ボックスを返します。別の形状に切り替える場合は移動と診断も合わせて変更してください。カメラの処理はテクスチャを含む各出力ごとに実行されます。

## カメラの動きそのものを変える

[systems.js](../../web/world/systems.js) の pose を次の関数に置き換えると、サンプルの監視カメラがプレイヤーの周囲を回ります。

```js
export function pose(self, id, camera) {
  if (id !== 'watch') return;
  const p = self.actor.position;
  const angle = self.time * 0.3;
  camera.position.set(p.x + 8 * Math.cos(angle), p.y + 6, p.z + 8 * Math.sin(angle));
  camera.lookAt(p);
}
```

3つの同期関数が同じ状態オブジェクトを受け取ります。

| 関数 | 呼び出し時点 | 使い方 |
|---|---|---|
| setup(self) | 初回描画前の1回 | self.scene.getObjectByName('orb') でメッシュを取得 |
| update(self) | 一時停止中を除き、移動処理後の各シミュレーションステップ | self.time や self.dt でアニメーションを進める。単位は秒 |
| pose(self, id, camera) | 標準の位置決定後、LOD選択前 | カメラごとに演出を上書き |

映像と画面の両方に出力するカメラは、1フレームに複数回処理されます。アニメーションの時間は update で進めると同期を保てます。ほかに world、input、pilot、playerId、actor、obstacles、cameras、feeds、screens、materials、lods、renderer、active、frames を参照できます。衝突境界は初期化時に保存するため、障害物を動かす場合は境界も更新してください。入力解釈や衝突応答の変更箇所は [movement.js](../../web/world/movement.js) です。

## 描画順を変える

[passes.js](../../web/world/passes.js) の passes を編集します。カメラの初回描画時に配列の各要素を GLSL のフラグメント処理として読み込みます。処理を1段にまとめるとテクスチャの転送を減らせます。分けると前段の結果を次段でサンプリングできます。

```js
export function passes(id, spec) {
  if (id === 'watch') {
    return [grade, 'c *= 0.90 + 0.10 * sin(v.y * 400.0 + time * 5.0);'];
  }
  return [bloom + grade];
}
```

使用できる変数は線形RGBの c、UVの v、入力テクスチャの source、解像度の逆数 stepUV、シミュレーション時間 time（秒）、カメラ設定の bloom、mono、exposure、vignette です。空配列で入力をそのまま出力します。[compositor.js](../../web/world/compositor.js) が中間バッファと出力色変換を管理します。標準の処理は直列です。分岐、過去フレームの保持、独自の uniform はこのモジュールを編集して追加します。

## 同じ入力で動作を確かめる

開発用ブラウザコントローラーがページのスクリプト実行前に `window.__CAROL_DEV__ = {manual:true}` を設定すると、手動で時間を進められます。通常起動では自動描画と `window.carolWorld()` による状態取得が使えます。開発用操作は `window.carolDev` の準備を待って実行します。

```js
const dev = window.carolDev;
dev.input({type:'key', code:'KeyW', down:true});
dev.step(30);
dev.input({type:'reset'});
dev.input({type:'click', id:'cam1'});
dev.step(0);
console.log(dev.inspect('player'), dev.inspect('camera'));
```

- all は概要と最大32個のHUD要素を返します。個別には scene、player、camera、collisions、ui、lod、performance を指定できます。IDでの設定取得例は `inspect('id:main')` です。返された値の編集は実行中のゲームに反映されません。
- `{type:'stick',x,z}` は各軸 −1〜1、`{type:'look',dx,dy}` はピクセル指定です。疾走ボタンには真偽値 down も渡します。reset は入力を解除します。ワールドの初期化は再読み込みで行います。
- `step(count,dt,renderEach)` は最大60,000ステップ。dt の既定は1/60秒、上限は0.1秒です。renderEach が true の場合は毎回描画し、それ以外は最終状態だけを描画します。0ステップで現状の再描画ができます。再現性を保つにはステップを固定し、実時間やシード未指定の乱数への依存を避けてください。
- 初回描画後の計測例は `resetStats()` → `step(60,1/60,true)` → `inspect('performance')` です。frameMs はシーン全体の描画指示をCPUが発行する所要時間の平均、p95Ms は直近240描画の95パーセンタイル、drawCalls と triangles は最終描画の全出力合計です。GPUの完了時間は計測しません。FPSにはコマンド間の待機も含まれます。elapsed はシミュレーション上の秒数、elapsedMs は実際に更新・描画した所要時間です。
