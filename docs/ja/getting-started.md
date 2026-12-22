# 白いキツネの速さを変えて、遊べる HTML を作る

[English](../getting-started.md) · **日本語**

[マニュアル](README.md) · [エディター操作](editor.md) · [CLI リファレンス](cli.md)

付属ゲーム *Ember Vale* のコピーを作り、キツネが走る速さを **176 から 220 px/s** に変えます。最後にゲームを1ファイルにまとめ、開発用サーバーを止めた状態で遊んでみましょう。AI の設定は不要です。

## 1. サンプルを用意する

Linux、macOS、Windows の WSL2 で Git、C++17 対応コンパイラ、GNU Make を用意します。開発とテストの基準環境は Linux です。すでに [README](overview.md) から起動した場合は **Ctrl+C** でサーバーを止め、同じフォルダで手順2に進みます。

```sh
git clone https://github.com/Garashia/carol-engine.git
cd carol-engine
make -j4
./carol check
```

`Project OK` と表示されたら準備完了です。Node.js 22 以降がある場合は、ここで `./carol playtest` も試せます。付属シーンでは `PASS checkpoint` と `PASS win` が表示されます。

## 2. 自分のゲームを作る

`moon-run` はまだ存在しないフォルダ名にしてください。`new` は、今ディスクに保存されているシーンやソースを複製します。未コミットの編集も含みます。Git の履歴、AI の設定や作業記録、ビルド済みの実行ファイルは引き継ぎません。

```sh
./carol new ../moon-run
cd ../moon-run
make -j4
./carol serve
```

ターミナルに表示された [http://127.0.0.1:4173/](http://127.0.0.1:4173/) を開きます。ターミナルは起動したままにします。

## 3. 走って、変えて、もう一度走る

1. **Play** を押し、**→** で走り出します。最初の足場の端で **Space** を押してジャンプし、着地する場所を覚えておきます。**Esc** で編集に戻ります。
2. 左の **Scene** で `fox` を検索し、**Snow Fox** を選びます。右の **Inspector → Movement → Speed** を `220` に変更し、**Enter** で確定します。
3. **Play** でもう一度、同じ位置から跳んでみます。ジャンプの初速を変えずに、横に進む距離がどう変わるか比べます。
4. **Esc** で戻り、**Save** を押します。画面下部の表示が **Unsaved changes** から **Local server** に戻ったら、**Open game** で保存済みのゲームを別タブで開けます。

**Workspace** からも同じ変更ができます。`fox speed: 220.` と入力し、その行にカーソルを置いて **Do it** を押します。結果は **Transcript** に出ます。変更を残すには **Save** を押します。

## 4. 保存したゲームを書き出す

サーバーを動かしているターミナルで **Ctrl+C** を押し、`moon-run` の中で実行します。

```sh
./carol scene get fox
./carol check
./carol pack
```

最初の出力に `"speed": 220` があり、次に `Project OK` と表示されることを確認します。`pack` が完了したら、次のファイルをブラウザで直接開けます。

| ファイル | できること |
| --- | --- |
| `build/Carol-Game.html` | ゲームを遊ぶ。友人に遊んでもらうときはこれだけ渡せば十分です |
| `build/Carol-Studio.html` | ゲームを編集する。**Save** で JSON をダウンロードし、左上のゲーム名から **Import scene** で読み込む |

書き出した HTML には、その時点のシーンが入っています。プロジェクトを再編集したら、保存してもう一度 `./carol pack` を実行します。追加素材やプラグインがあるゲームには [配信用ビルド](publish.md) を使います。

## 困ったとき

| 症状 | 対処 |
| --- | --- |
| `cannot listen` と表示された | ポートが使用中なら `./carol serve 5173` で起動し、表示された URL を開きます |
| **Save** を押すとファイルがダウンロードされる | 単体版や静的配信時の動作です。プロジェクトへ保存するには `./carol serve` で開き、**Import scene** で読み込んで **Save** します。読み込む前に既存シーンも退避します |
| 「別の変更があります」と出た | 左上のゲーム名 → **Export scene.json** で編集内容を退避してから再読み込みし、ディスクの変更と見比べます。**Import scene** はシーン全体を置き換えます |
| 速度を変えたら `playtest` が失敗した | 自動プレイのジャンプ位置と取得数は付属シーン用です。元の `carol-engine` で基準を確認し、編集版は **Play** で確かめます |

次は [ランタンに仕掛けを付ける](behaviors.md)、[ゲームを GitHub Pages で公開する](publish.md)、[AI に作業を依頼する](pipeline.md) のいずれかを試せます。
