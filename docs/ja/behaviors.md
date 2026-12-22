# オブジェクトに振る舞いを書く

[English](../behaviors.md) · **日本語**

[マニュアル](README.md) · [Inspector で追加する](editor.md#ランタンをジャンプ台にする) · [シーンの CLI](cli.md#シーン)

「ランタンに触れると、キツネのジャンプが高くなる」という仕掛けを作ってみましょう。付属ゲームの `web/scene.json` でランタン `camp` を見れば、発火するイベント、対象、変更がその場で読めます。

```json
{
  "id": "camp", "name": "Waystone", "type": "checkpoint",
  "x": 559, "y": 196, "w": 28, "h": 57,
  "on": {
    "activate": [
      {"target":"fox", "jump":460},
      {"target":"fox", "burst":"#74c5ff"},
      {"minScore":4, "tone":990}
    ]
  }
}
```

最初の2行は必ず実行し、最後の音は結晶を4個以上持っている場合にだけ鳴ります。標準のシーンにはランタンの青い光と条件付きの音、最初の結晶のピンクの光が設定されています。

## 手元で試す

[Inspector](editor.md) か、次のコマンドで設定できます。`scene on` はそのイベントのアクション一覧を置き換えます。`scene off` は一覧を削除します。どちらもシーンファイルに直接保存します。

```sh
./carol scene get camp
./carol scene on camp activate '[{"target":"fox","jump":460},{"target":"fox","burst":"#74c5ff"},{"minScore":4,"tone":990}]'
./carol check
./carol serve
```

ブラウザーの **Play** でランタンまで進み、通過前後でジャンプの高さを比べます。ゲームの進行中に **Workspace** で `game inspect.` を実行すると、`player.jump` を数値でも確認できます。ターミナルで Ctrl+C を押してサーバーを終了します。

```sh
# 追加の振る舞いを取り除く
./carol scene off camp activate
# 付属シーンの元の演出に戻す
./carol scene on camp activate '[{"burst":"#74c5ff"},{"tone":990,"minScore":4}]'
```

### スイッチで門を出現させる

門を最初は無効にし、最後の結晶 `shard8` に触れたら出現させます。`scene patch` で2つのオブジェクトを一緒に変更します。

```sh
./carol scene patch '[{"id":"gate","enabled":false},{"id":"shard8","on":{"collect":[{"target":"gate","enabled":true},{"target":"gate","burst":"#ffe278"}]}}]'
./carol playtest win
```

門が出る条件は `shard8` そのものの取得です。順番に関係なく8個すべてを条件にするには、**各結晶** の `collect` に `{"target":"gate","enabled":true,"minScore":8}` を加えます。条件はイベント発生時にだけ判定します。

標準の遊び方に戻すには次を実行します。

```sh
./carol scene set gate enabled true
./carol scene off shard8 collect
```

## 変更前に差分を確かめる

次のプレビューは、保存した場合のシーン全体を標準出力へ返します。ディスクの内容は変わりません。確認してから `--dry-run` を外します。

```sh
./carol scene patch '[{"id":"fox","speed":195},{"id":"camp","x":565}]' --dry-run
```

差分は既存の ID を持つオブジェクトの配列です。1つの ID は1回だけ書きます。対象は `name`、`x`、`y`、`w`、`h`、`on`、プレイヤー以外の `enabled`、プレイヤーの `speed` と `jump` です。指定しなかった項目は残ります。`on` はオブジェクト単位で置き換え、`"on":{}` で仕掛けを空にできます。ID や種類の変更には使えません。

存在しない対象、範囲外の値、不正なイベントが1件でもあれば、変更全体を取り消します。同じ差分形式を Inspector のプロパティ保存と [HTTP モデル](providers.md) でも使います。モデルの応答に実行コマンドを書く欄はありません。

## どの瞬間に動くか

| 種類 | イベント | タイミング |
| --- | --- | --- |
| `shard` | `collect` | 結晶が取得済みになり、1点を加算した直後 |
| `checkpoint` | `activate` | 新しい復帰地点を記録した直後。同じ地点に居続けても繰り返さない |
| `platform` | `land` | 空中から足場に着地したとき。開始直後の初接地も含む |
| `spikes` | `hit` | トゲに触れて復帰する直前 |
| `player` | `respawn` | 落下やトゲで復帰し、位置と速度をリセットした直後 |
| `goal` | `enter` | 門に入ってクリア状態になったとき |

## 何を変更できるか

1つのイベントにつき1～8個のアクションを上から順に実行します。各アクションに次のいずれか1つを指定します。追加できる共通項目は `target`（既存の ID、省略時は自分自身）と `minScore`（0～2000の整数、省略時は0）です。

| アクション | 値 | 適用先と効果 |
| --- | --- | --- |
| `burst` | `"#RRGGBB"` | 対象の中心に指定色の粒子を出す |
| `tone` | 80～2000 Hz | 短い音を鳴らす。位置による音量の変化はない |
| `enabled` | `true` / `false` | プレイヤー以外。表示と当たり判定を一緒に切り替える |
| `speed` | 1～3000 px/s | プレイヤーの移動速度 |
| `jump` | 1～3000 px/s | プレイヤーのジャンプ初速 |

プレイヤー以外のオブジェクトには初期状態の `enabled` も書けます。省略時は有効です。無効な結晶も総数には数えます。取得済みの結晶を再び有効にしても再取得はできません。無効な足場はすり抜けるので、復帰地点の真下にある足場を消す場合は注意してください。

変更はプレイ中の状態に限られ、復帰しても残ります。最初から遊び直すと、シーンの初期値に戻ります。アクションは JavaScript、任意の式、外部コマンドを実行しません。入力や物理計算を自由に変えたい場合は [ランタイム](runtime.md) と [拡張](extensions.md) を参照してください。

## 設計の参考

htmx の [Locality of Behaviour](https://htmx.org/essays/locality-of-behaviour/)、[hx-trigger](https://htmx.org/attributes/hx-trigger/)、[hx-target](https://htmx.org/attributes/hx-target/) を参考に、発火条件と対象をオブジェクトの近くに置きました。Carol の `on` は独自の JSON 記法です。イベントの処理はゲーム内で完結し、htmx の導入やプレイ中の HTTP リクエストを必要としません。
