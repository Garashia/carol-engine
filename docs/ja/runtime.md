# Canvas 2D ランタイム

[English](../runtime.md) · **日本語**

[マニュアル](README.md) · [シーンの CLI](cli.md#シーン) · [イベントと効果](behaviors.md) · [ゲーム拡張](extensions.md)

Carol 0.4.0 の標準エディターは横スクロールの Canvas 2D ゲーム用です。3D シーンや Three.js の統合は含みません。

`make serve` で起動し、エディターで **Play** を押します。別タブで遊ぶには
**Open game** を選びます。`web/play.html` が単独プレイ用の入口です。
`./carol build` を実行すると、このページが `dist/index.html` になります。
ES Modules と fetch を使うので、ファイルを直接ダブルクリックせず HTTP で開いてください。

## Ember Vale の遊び方

白いキツネを動かして、右端に光る門を目指します。金色の結晶は全8個。
すべて集めなくてもゴールできます。途中のランタンに触れると水色に変わります。
穴に落ちたりトゲに触れたりすると、集めた結晶を保持して最後のランタンから再開します。

- 左右は ← → または A D。ジャンプは Space、↑ または W。
- タッチ時は画面左下の左右ボタン、右下のジャンプボタン。押しながら別の指でジャンプできます。
- R で最初から。クリア後は Enter または画面タップでも再開します。
- 音声が止まっている場合はゲーム画面をタップするかキーを押してください。

## シーンを作る

オブジェクトに `on` を付けると、取得、着地、復帰などのイベントを設定できます。[イベントの書式と条件](behaviors.md) を参照してください。

`web/scene.json` の座標は左上原点で、右が X の正方向、下が Y の正方向です。
表示範囲は 640 × 360、横幅は 640 ～ 32,000 ピクセル、縦は 360 ピクセルです。
下記は結晶を1個だけ置いた例です。別ファイルに保存して **Import scene** から試せます。

```json
{
  "name": "First Jump", "width": 640, "height": 360, "gravity": 950,
  "entities": [
    {"id":"fox","name":"Fox","type":"player","x":54,"y":238,"w":38,"h":32,"speed":176,"jump":370},
    {"id":"floor","name":"Floor","type":"platform","x":0,"y":270,"w":640,"h":90},
    {"id":"gold","name":"Gold","type":"shard","x":320,"y":195,"w":14,"h":22},
    {"id":"gate","name":"Gate","type":"goal","x":555,"y":193,"w":58,"h":77}
  ]
}
```

各オブジェクトに一意の ID と名前、種類、左上座標 `x,y`、大きさ `w,h` が必要です。
種類は `player`、`goal`（各1個）、`platform`、`shard`、`checkpoint`、`spikes`。
プレイヤーには移動速度 `speed` とジャンプの初速 `jump` を指定します。
速度の単位はピクセル毎秒、重力はピクセル毎秒毎秒です。
足場・プレイヤー・ランタン・門の下端や接地位置を合わせてください。
たとえば地面が Y=270、キツネの高さが32なら、キツネを Y=238 に置きます。
JSON の構造が正しくても、壁に埋め込んだりジャンプ距離を超える穴を作ったりすると遊べません。

## ゲームコードを差し替える

`web/engine.js` は共通部品、`web/game.js` は Ember Vale 固有のルールと描画です。
ゲームとエディターは同じ `createGame` を使用します。別のページから組み込む例です。

```js
import { Assets } from './engine.js';
import { createGame } from './game.js';

const assets = new Assets();
const game = createGame(document.querySelector('canvas'), await assets.json('scene.json'), {
  onState(state) { document.title = state.score + ' / ' + state.total; },
  onError(error) { console.error(error); }
});
await game.ready;
game.play();
```

`createGame` は生成直後に静止画を描きます。`play()` は拡張の読み込みを待って再生し、
`pause()` は一時停止、`reset()` は最初の編集状態に戻します。
`setScene(json)` でシーンを交換し、`lookAt(x)` でカメラ左端を移動、
`setMuted(true)` で消音、`destroy()` でループ・入力・音声を解放します。
`getState()` の戻り値と `onState` の引数は
`{status,score,total,time,deaths,cameraX,cameraY,player,checkpoint,extensionError}`。
状態は `idle`、`playing`、`paused`、`won` のいずれかです。
拡張の読み込み失敗時には `onError` に通知し、標準の処理で続行します。
C++、Rust、Lua のゲーム処理と Python、Go の制作ツールは[拡張ガイド](extensions.md)にまとめています。

## 共通部品から新しいゲームを作る

`web/assets/` に画像や JSON、`web/modules/` に自作モジュールを置くと、ビルドにも含まれます。
次の例は横並びの4コマを1秒に10コマの速さで再生するものです。
自分の 128 × 32 ピクセルの画像を `web/assets/walk.png` に置いてください。

```js
import { Assets, GameLoop, Sprite, SpriteAnimation, Input } from './engine.js';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const sheet = await new Assets().image('assets/walk.png');
const frames = [0, 1, 2, 3].map(i => new Sprite(sheet, i*32, 0, 32, 32));
const walk = new SpriteAnimation(frames, 10);
const input = new Input(canvas);
let x = 100;
const loop = new GameLoop(dt => {
  x += input.axis()*120*dt;
  if (input.axis()) walk.update(dt);
}, () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  walk.draw(ctx, x, 50, 64, 64, input.axis() < 0);
});
loop.start();
// 終了時に loop.stop(); input.destroy();
```

| 部品 | 用途 |
| --- | --- |
| GameLoop | 既定は 120 Hz の固定ステップ。描画は requestAnimationFrame。dt は秒。 |
| Input | キーの割り当て、押し続ける held と1回だけの pressed、左右の axis、複数タッチ。 |
| moveBody / overlaps | 軸に沿った矩形の移動・衝突と重なり判定。静止した足場、上から乗る oneWay に対応。回転や剛体同士の反発は対象外。 |
| Camera | lookAt で位置指定、follow で滑らかに追跡。 |
| Sprite / SpriteAnimation | 画像の切り出し、拡縮・左右反転、コマ送り。 |
| Assets | 画像と JSON を読み込み、同じリソースへのリクエストを再利用。 |
| Sound | unlock で Web Audio を初期化し、tone で効果音を合成。 |
| Particles | emit で粒子を生成し、update と draw で落下・消滅を描画。 |

`node tests/runtime.mjs` は同梱ステージを前提に、結晶8個・復活・ゴール・再開を検査します。
描画 API を置き換えたロジックテストです。ステージを作り替えたら、テストのジャンプ位置も見直してください。
