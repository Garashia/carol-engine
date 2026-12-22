# AIでゲームを操作・計測し、次の担当に渡す

[English](../control.md) · [直列開発](pipeline.md) · [3Dの処理を差し替える](world-modules.md) · [Blender生成](generator.md)

CLIとMCPは[共通の操作定義](../../tools/actions.cjs)を使います。C++17のCLIから、ブラウザ制御には Node.js 22 以上と Playwright を使います。テストだけならAI契約は不要です。信頼できるプロジェクトのルートで実行してください。

## 最短の動作確認

```sh
make
npm install --no-save --no-package-lock playwright three@0.160.0
npx playwright install chromium
./carol capabilities --json
./carol validate --all
./carol test examples/walk2d.json
```

3Dを試すなら標準プロジェクトで一度だけ `./carol world init` を実行します。別のプロジェクトを作る場合は `./carol new ../demo --3d` で作り、作成先でビルドと依存パッケージの導入を行ってください。テスト環境ではローカルの Three.js 0.160.0 を優先し、なければ jsDelivr を使います。既存の Chromium を指定するには CAROL_CHROMIUM に実行ファイルの絶対パスを設定します。

```sh
./carol schema camera
./carol references watch
./carol source passes
./carol simulate examples/walk3d.json --name smoke
./carol benchmark examples/walk3d.json --frames 60 --name before
# ここでシーンまたはモジュールを変更する
./carol benchmark examples/walk3d.json --frames 60 --name after --baseline before
```

毎回異なる名前を使います。.carol/runs/名前/ に手順 plan.json、画面 PNG、結果 report.json が残ります。結果には取得可能なGitリビジョン、画面サイズ、判定、エラー、計測値が含まれます。未コミットの差分はリビジョンに含まれません。条件不一致、ブラウザのコンソールエラー、実行失敗で終了コード1を返します。validate はプロジェクト検査と標準JSの構文確認を行います。描画やGLSLはブラウザ実行で確認してください。

- [操作例](../../examples/walk3d.json) の steps を上から順に実行します。press はキーを一定時間押し、key は押下状態を指定します。ほかに look、stick、click、reset、step、capture、assert が使えます。判定は part とドット区切りの path で値を選び、eq、gt、lt、gte、lte で比較します。
- 1ステップは1/60秒。2Dでは物理更新を2回行います。frames は手順を終えた後の追加フレーム数です。simulate は1〜3600、benchmark は1〜600です。benchmark は予備描画後に requestAnimationFrame の間隔を計測します。移動中を測るには key の down を true にしたままにします。
- 比較には同じ手順、プロファイル、エンジン種別、計測フレーム数が必要です。同じマシン・ブラウザで実行してください。deltaMs が正なら遅くなっています。3DのCPU処理時間はGPU処理時間とは異なります。mobile は390×844のタッチ環境、desktop は1024×640です。実機性能は別途確認してください。

## 起動中のゲームを操作

端末1で `./carol play --headless --profile mobile` を起動し、同じ場所で端末2から次を実行します。

```sh
./carol inspect camera
./carol input press W --duration 0.5s
./carol input look 80 -10
./carol input click cam1
./carol input step 1
./carol inspect collisions
./carol inspect lod
./carol inspect ui
./carol profile frame
./carol capture screenshot
./carol stop
```

--headless を外すと実時間で遊べます。手動ステップはヘッドレス専用です。制御はループバック限定で、接続用の一時キーを .carol/player.json に保存します。.carol は非公開にしてください。2Dはキーボード、ボタン、プレイヤー、カメラ、UIなどが対象です。3Dでは視点、スティック、接触、LOD、描画計測、ID単位の確認もできます。独自ランタイムは標準操作APIへの接続が必要です。

## 一体で始めて、あとから担当を追加

Gitにコミット済みで未保存の変更がないプロジェクトを使います。--live は設定済みのAIを実際に呼びます。手動で試すなら --manual を使ってください。テストは元のプロジェクトから実行し、担当の作業場所に画像や計測結果を混ぜません。

```sh
./carol ai run '追従カメラを調整' --agent claude --live
./carol simulate examples/walk3d.json --target checkout --name chase
# 内容を確認してから引き継ぐ
./carol ai evidence .carol/runs/chase/report.json
./carol ai handoff chatgpt review '壁際の挙動を確認'
./carol ai prompt
./carol ai resume --live
./carol ai handoff claude edit '指摘を反映'
```

target は current（現在）、worktree（AIの作業中の内容）、checkout（確定済みの作業ブランチ）から選べます。evidence で指定した64 KiB以内のJSONを1工程に渡します。画像はパスのみです。秘密情報を含めないでください。交代時は確定済みの状態から開始するため、残したい変更は工程完了後に渡してください。

## MCP接続

実行ファイルに mcp を渡し、作業ディレクトリをプロジェクト直下に指定します。cwd に対応したクライアントの例です。

```json
{"mcpServers":{"carol":{"command":"/absolute/project/carol","args":["mcp"],"cwd":"/absolute/project"}}}
```

標準入出力で1行ずつJSON-RPCを処理します。tools/list で操作一覧を取得し、carol_brief、carol_check、carol_scene で状況を確認します。carol_scene の target に checkout を指定すると、作業ブランチで確定したシーンを読めます。carol_patch はプレビューが既定で apply=true のときだけ保存します。変更後は carol_play を再実行します。carol_input、carol_inspect、carol_capture は carol_stop または切断までクライアント専用のセッションを共有します。carol_capture はPNG自体もクライアントに返します。carol_run は独立した検証です。既定では別のモデルを呼びません。信頼できるクライアントで `./carol mcp --local-models` を使うと、ローカルの HTTP モデルを検出・登録して一工程を委任できます。[AI に依頼する手順](agent.md) に引数の例があります。シェル実行、Git への push、GGUF の起動、Blender スクリプトの実行は MCP に公開していません。

ブラウザ統合テストは `CAROL_BROWSER_TEST=1 python3 tests/control.py ./carol` で実行できます。
