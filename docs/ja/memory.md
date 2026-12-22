# AI に渡す情報と作業履歴

[English](../memory.md) · **日本語**

[マニュアル](README.md) · [AI の分担](pipeline.md) · [AI コマンド](cli.md#ai)

Carol 0.4 では、ジョブごとに担当を決められます。メモは「どの AI に宛てたか」と「今回は何を任せるか」の両方で選びます。たとえば「最後の欠片でクリア音を一度だけ鳴らす」という条件は全員に知らせ、過去の二重再生の原因は独立レビューでは伏せられます。

## 共有する仕様と、宛先を指定するメモ

```sh
./carol ai memory set vision '月の欠片を集め、夜空を満月に戻す'
./carol ai memory set rules '最後の欠片でクリア音を一度だけ鳴らす'
./carol ai memory set interfaces 'collect(id) は初回取得時だけ true を返す'

./carol ai memory add task all '最後の欠片を拾ったときの演出を確認する'
./carol ai memory add failure chatgpt '接触中に毎フレーム効果音を再生してしまった'
./carol ai memory add interface chatgpt 'テスト時は sound.play の呼び出しを数える'
./carol ai memory add decision all '取得済みの ID はステージ内で保持する'
./carol ai memory list
```

- `set` は `vision`（目標）、`rules`（ルール）、`interfaces`（共有 API）をそれぞれ上書きします。例として `./carol ai memory clear rules` でルール欄を空にできます。
- `add 種別 宛先 '本文'` はメモを追加し、削除用の番号を返します。種別は `decision`（決定）、`failure`（失敗例）、`interface`（接続仕様）、`task`（作業）。宛先は `all`、`gemini`、`chatgpt`、`claude` または [登録済みの接続名](providers.md) です。接続先を削除しても個別メモは残り、同じ名前を再利用すると以前のメモが適用されるため、不要なメモは削除してください。
- `list` で全項目を確認し、たとえば番号 2 のメモは `./carol ai memory remove 2` で削除します。メモは削除まで残ります。完了した作業も必要に応じて削除してください。

## 送信前に確認する

```sh
./carol ai project chatgpt '最後の欠片の演出を仕上げる'
./carol ai project chatgpt '最後の欠片の演出を仕上げる' --review
./carol ai project gemini '最後の欠片の演出を仕上げる' --review
```

最初の 2 行を比べると、同じ ChatGPT でも通常の指示には二重再生の失敗例が入り、レビュー時には省かれます。呼び出しを数えるための個別の接続仕様はどちらにも入ります。3 行目の Gemini には ChatGPT 宛てのメモは渡りません。`project` はプレビューだけで、担当の指名や外部送信は行いません。

| 渡す情報 | 分担案を作る AI | 通常の作業・修正 | 独立レビュー |
| --- | --- | --- | --- |
| 共通の目標・ルール・共有 API | 〇 | 〇 | 〇 |
| 全員宛ての作業・接続仕様 | 〇 | 〇 | 〇 |
| その AI 宛ての作業・接続仕様 | － | 〇 | 〇 |
| 全員宛てとその AI 宛ての決定・失敗例 | － | 〇 | － |

自分で指名する場合は `./carol ai run '最後の欠片の演出を仕上げる' --manual` で未割り当ての状態から始め、たとえば `./carol ai assign chatgpt review '再生回数を確かめる'` で独立レビューを任せます。先に分担案を作らせる場合は [直列開発の手順](pipeline.md) を参照してください。

メモの宛先は AI 名です。担当を交代しても、前任者宛てのメモが後任に移ることはありません。全員に必要な仕様は共有欄か `all` 宛てに置きましょう。依頼文自体や共有欄に書いた失敗原因はレビュー担当にも見えます。

メモの投影結果は 1 担当あたり最大 24 KiB です。引用符や改行などをエスケープした後のバイト数で判定します。上限を超える変更はエラーになり、直前の内容が残ります。開始時の候補はジョブ開始時に、新しい候補は参加時にメモの内容が固定されます。固定後の変更は次のジョブで反映されます。

## 履歴を読む

```sh
./carol ai history
./carol ai history 1234
./carol ai history 1234 state.json
```

順にジョブ一覧、ファイル一覧、最新のジョブ状態を表示します。`1234` は一覧にある実際のジョブ番号に置き換えます。ほかの記録を読むには `state.json` を一覧にあるファイル名に変えます。ファイルは 1 件 2 MiB、シーンを含む指示は 4 MiB までです。同名ファイルの内容が変わると旧版が `.rev-1`、`.rev-2` の順に残ります。

コーディング CLI や手動の担当が過去の報告を求めて停止したら、`./carol ai request` で質問を確認します。HTTP 接続のモデルは自分から履歴を要求できません。たとえば今回の Gemini の報告を渡すときは `./carol ai provide current gemini.md`、過去のジョブなら `current` をジョブ番号に変えます。`./carol ai deny` で報告を渡さずに進めることもできます。再開前に `./carol ai prompt` で実際の指示を確認できます。

登録内容は `.carol/memory/`、履歴は `.carol/history/<ジョブ番号>/` にローカル保存されます。履歴全体は次のジョブに自動挿入されません。引き継ぎたい内容を選び、`memory add` で登録してください。メモを削除しても過去の履歴は残ります。

宛先はプロンプトに含める情報を選ぶ設定です。ファイルへのアクセス権は制限しません。`--live` では選択された内容が担当の CLI や HTTP 接続先に渡るため、秘密情報を登録しないでください。引き継ぎファイルと GitHub への送信については [直列開発の手順](pipeline.md) を参照してください。

## C++ から使う場合

`src/memory.hpp` の `carol::memory::project()` は通常のメモを Gemini、ChatGPT、Claude の順で返します。この配列の並びは実行順に依存しません。追加した接続先には `project("local-fox")` のように登録名を渡します。`review("gemini")` などで指定した AI の独立レビュー用メモを、`planning()` で分担案を作るための共有情報を取得できます。`archive(job, filename, text)` で履歴を保存し、`lookup(job, filename)` で取り出します。書き込みの排他制御は呼び出し側で行います。
