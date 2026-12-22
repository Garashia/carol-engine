# ローカルの GGUF モデルを起動する

[English](../local-model.md) · [HTTP 接続先](providers.md)

信頼できる GGUF ファイルと、llama.cpp の `--offline` と `--no-webui` に対応した `llama-server` を用意します。サーバーの実行ファイルを PATH に追加するか、環境変数 CAROL_LLAMA_SERVER でパスを指定します。Carol はモデルも実行ファイルもダウンロードしません。

```sh
./carol model inspect /models/game.gguf
./carol model start /models/game.gguf --context 8192 --port 18491
./carol model status
./carol ai provider add studio openai-local carol-local --base http://127.0.0.1:18491/v1
./carol ai provider test studio
./carol model stop
```

inspect は先頭24バイトを確認し、ファイルサイズ、GGUF バージョン、テンソル数、メタデータ項目数を返します。リトルエンディアンのバージョン2・3に対応しています。モデルの互換性はロード時にサーバーが確認します。

start は HTTP の応答を最大60秒待ちます。start と status は絶対パス、プロセスID、ポート番号、`base`、`model`、`context` を JSON で返します。--port を省略するとループバックの空きポートを選ぶので、登録時は出力の base を使ってください。コンテキストは既定8192トークンで、512〜262144の範囲で指定できます。利用可能な値は実際のメモリとモデルにも依存します。

プロジェクトごとに1台のサーバーを管理します。バックグラウンドプロセスが .carol/local-model を通じて停止要求を受け、自分で起動した子プロセスだけに停止を指示します。プロジェクトの移動前に stop を実行してください。停止しても接続設定は残ります。同じ接続先を使うには同じポートを指定してください。ループバック接続には認証がないため同じ端末の他の利用者もアクセスできる可能性があります。モデルは web の外に保管し、ローカルの管理情報はコミットしないでください。
