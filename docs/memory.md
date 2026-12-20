# AI に渡す情報と作業履歴

Carol のプロジェクトルートで、全員が守る仕様と担当別のメモを登録できます。たとえば「最後の欠片に触れても、クリア音は一度だけ」という条件を全員に伝え、過去に起きた二重再生の原因は実装担当にだけ渡せます。

## 共有する仕様と、宛先を指定するメモ

```sh
./carol ai memory set vision '月の欠片を集め、夜空を満月に戻す'
./carol ai memory set rules '最後の欠片でクリア音を一度だけ鳴らす'
./carol ai memory set interfaces 'collect(id) は初回取得時だけ true を返す'

./carol ai memory add task gemini '最後の欠片を拾うと月の輪郭を光らせる'
./carol ai memory add failure chatgpt '接触中に毎フレーム効果音を再生してしまった'
./carol ai memory add interface claude '音声の呼び出しは sound.play で数える'
./carol ai memory add decision all '取得済みの ID はステージ内で保持する'
./carol ai memory list
```

- `set` は `vision`（目標）、`rules`（ルール）、`interfaces`（共有 API）をそれぞれ上書きします。例として `./carol ai memory clear rules` でルール欄を空にできます。
- `add 種別 宛先 '本文'` はメモを追加し、削除用の番号を返します。種別は `decision`（決定）、`failure`（失敗例）、`interface`（接続仕様）、`task`（作業）。宛先は `all`、`gemini`、`chatgpt`、`claude` のいずれかです。
- `list` で全項目を確認し、たとえば番号 2 のメモは `./carol ai memory remove 2` で削除します。メモは削除まで残ります。完了した作業も必要に応じて削除してください。

## 送信前に確認する

```sh
./carol ai project gemini '最後の欠片の演出を仕上げる'
./carol ai project chatgpt '最後の欠片の演出を仕上げる'
./carol ai project claude '最後の欠片の演出を仕上げる'
```

共通の 3 項目に加え、各担当には自分宛てと `all` のメモが入ります。Claude の初回レビューでは、先行判断に引きずられにくくするため、`all` 宛てを含めて `decision` と `failure` を省きます。読み取り専用の追加確認でもこの条件は同じです。`--revise` による修正では Claude 宛てと `all` の全種別を使います。

メモの投影結果は 1 担当あたり最大 24 KiB です。引用符や改行などをエスケープした後のバイト数で判定します。上限を超える変更はエラーになり、直前の内容が残ります。ジョブ開始時に内容が固定され、後の変更は次のジョブで反映されます。

## 履歴を読む

```sh
./carol ai history
./carol ai history 1234
./carol ai history 1234 state.json
```

順にジョブ一覧、ファイル一覧、最新のジョブ状態を表示します。`1234` は一覧にある実際のジョブ番号に置き換えます。ほかの記録を読むには `state.json` を一覧にあるファイル名に変えます。ファイルは 1 件 2 MiB までです。同名ファイルの内容が変わると旧版が `.rev-1`、`.rev-2` の順に残ります。

担当が過去の報告を求めて停止したら、`./carol ai request` で質問を確認します。たとえば今回の Gemini の報告を渡すときは `./carol ai provide current gemini.md`、過去のジョブなら `current` をジョブ番号に変えます。`./carol ai deny` で報告を渡さずに進めることもできます。再開前に `./carol ai prompt` で実際の指示を確認できます。

登録内容は `.carol/memory/`、履歴は `.carol/history/<ジョブ番号>/` にローカル保存されます。履歴全体は次のジョブに自動挿入されません。引き継ぎたい内容を選び、`memory add` で登録してください。メモを削除しても過去の履歴は残ります。

宛先はプロンプトに含める情報を選ぶ設定です。ファイルへのアクセス権は制限しません。`--live` では選択された内容が外部 CLI に渡るため、秘密情報を登録しないでください。引き継ぎファイルと GitHub への送信については [直列開発の手順](pipeline.md) を参照してください。

## C++ から使う場合

`src/memory.hpp` の `carol::memory::project()` は Gemini、ChatGPT、Claude の順で通常のメモを返します。`review()` は Claude の独立レビュー用です。`archive(job, filename, text)` で履歴を保存し、`lookup(job, filename)` で取り出します。書き込みの排他制御は呼び出し側で行います。
