# Gemini → ChatGPT → Claude の直列開発

Carol は、前の担当が作ったゲームを次の担当に渡します。各担当が最初に受け取るのは、**その時点のゲーム、共通の目的とルール、自分の役割と関連メモ**です。先行担当の報告はローカルに記録し、担当者からの要請があれば開発者が 1 件を選んで渡せます。

| 順序 | 担当 | 標準の作業 | 自動実行に使う CLI |
|---|---|---|---|
| 1 | Gemini | シーン、配色、ビジュアルの制作 | `agy --mode accept-edits -p …` |
| 2 | ChatGPT | 操作やゲームルールの実装 | `codex exec --sandbox workspace-write …` |
| 3 | Claude | ゲームを変更せず、問題と検証結果を報告 | `claude --permission-mode acceptEdits -p …` |

初回の Claude は独立してレビューします。`--revise` を付けると、その報告を保存してから別の作業フォルダで Claude が修正に入ります。この場合も Git のコミットは合計 3 件です。

> **0.1 からの更新時**　進行中の 0.1 のジョブは自動変換されません。0.1 で完了するか、`./carol ai abandon` で再開を取りやめてから新しいジョブを始めてください。

## 1. 各担当に何を渡すか確認する

コマンドはすべて元のゲームプロジェクトのルートで実行します。`./carol` が別の場所にある場合はパスを置き換えてください。

```sh
./carol ai role gemini '森の奥に発光する欠片を配置する'
./carol ai role chatgpt '欠片の取得判定と残り個数の表示を実装する'
./carol ai role claude '二重取得、リスタート、タッチ操作を調べ、問題の再現手順を報告する'

./carol ai memory set vision '夜の森で欠片を集める短い冒険'
./carol ai memory set rules 'タッチ操作だけでもクリアできること'
./carol ai memory set interfaces '欠片の種類は shard とする'
./carol ai memory add task gemini '欠片には白い輪郭線を付ける'
./carol ai memory add failure chatgpt '以前、再スタート後も取得数が残った'

task='欠片をすべて集めるとゴールが光る仕組みを作る'
./carol ai plan "$task"
./carol ai project gemini "$task"
./carol ai project chatgpt "$task"
./carol ai project claude "$task"
```

`plan` は全体の順番と役割、`project` は指定した担当への初回の指示を表示します。どちらも AI を起動しません。実行モードを省いた `ai run` もプレビューです。

- 上の例では全員が共通の目標、ルール、`shard` の仕様を受け取ります。輪郭線の依頼は Gemini、過去の取得数の不具合は ChatGPT にだけ届きます。
- `decision` と `failure` のメモは、宛先が `all` や `claude` でも Claude の初回レビューから除きます。前の担当の見立てを伏せたい場合、共通の依頼文や役割にもその見立てを書かないでください。
- 役割とメモはジョブ開始時に固定します。途中で設定を変えても、再開時には元の内容を使います。役割は IDE の状態表示にも使います。秘密情報は書かないでください。

メモの一覧、変更、削除については [プロジェクトのメモと履歴](memory.md) を参照してください。

### 変更してよいファイルを指定する

ゲームのコードを読む範囲は全員共通です。変更を受け付ける場所は担当ごとに指定できます。

```sh
./carol ai scope gemini web/scene.json web/assets/
./carol ai scope chatgpt web/game.js web/modules/
./carol ai scope claude web/game.js
```

ファイルは完全一致、末尾に `/` を付けたフォルダは配下の全ファイルが対象です。ワイルドカードには対応しません。上の指定では Gemini が `web/game.js` を変更するとコミット前に停止します。Claude の設定は `--revise` の修正時だけ有効で、初回レビューは常に読み取り専用です。

設定は次のジョブから適用されます。`./carol ai scope gemini --reset` で Gemini の変更範囲を既定の `web/` と `extensions/` に戻せます。編集できる場所は IDE の **AI Pipeline** で各担当を選んでも確認できます。

## 2. 手動または自動で実行する

最初のコミットがあり、未コミットの変更がない Git リポジトリで始めます。`.gitignore` に `/.carol/` が必要です。Git のユーザー名とメールアドレスも設定してください。

### 手動で試す

```sh
./carol ai run '欠片をすべて集めるとゴールが光る仕組みを作る' --manual
./carol ai status
./carol ai prompt
```

1. `status` の `worktree` を開きます。例は `.carol/views-1234/gemini` です。`checkout` は Carol がコミットを管理する場所なので編集しません。
2. `prompt` の指示に従い、このフォルダの `web/` または `extensions/` に変更を加えます。直下の **`REPORT.md`** に変更点、実施したテスト、未確認事項を 16 KiB 以内で記入します。Claude の初回はゲームを変更せず、検証結果を記入します。
3. 元のプロジェクトルートで `./carol ai resume --manual` を実行します。Carol が検証してコミットし、次の担当の指示を表示します。`worktree` は担当ごとに変わるので、毎回確認してください。
4. `phase` が `done` になるまで繰り返します。`waiting` で止まったら次節の手順で履歴の要請に回答します。

`--manual` では Carol は外部 AI を起動しません。手動で修正工程も試す場合は、最初の `run` に `--revise` を追加します。Claude の初回報告を提出すると、新しい作業フォルダに移ります。

### 自動で進める

各 CLI をインストールして認証し、信頼できるプロジェクトで実行してください。ChatGPT の工程には OpenAI の Codex CLI を使います。Google の Antigravity CLI（agy）では Gemini モデルを選択します。従来の Gemini CLI を使うには `export CAROL_GEMINI_CLI=gemini` で `gemini --approval-mode auto_edit -p …` に切り替えます。

```sh
# ローカルの専用ブランチで 3 工程を実行
./carol ai run '欠片をすべて集めるとゴールが光る仕組みを作る' --live
```

別のジョブで、Claude に修正まで任せ、各工程を GitHub に送る例です。`origin` は読み書きできるゲーム開発用リポジトリに設定してください。

```sh
git remote -v
./carol ai run 'ゴール時のエフェクトを調整する' --live --revise --push
```

- `--live` は外部サービスに指示やコードを送信できます。通常は 3 回の呼び出しです。`--revise` は Claude の初回報告に続けて、本人の報告と Claude 向けメモを渡す修正工程を自動で追加します。追加呼び出し、再開や再試行には利用枠の消費や課金が発生する場合があります。
- `--push` は各工程のゲームの変更と報告、親コミットを `origin` の専用ブランチへ送信します。リモートのコミット ID が一致したら次に進みます。公開リポジトリなら内容も公開されます。手動でも指定でき、開始時に付けた場合は毎回の `resume` にも付けます。ゲーム配信用の `carol publish` は別の操作です。

## 3. 履歴が必要になったとき

各担当は初回に、作業フォルダ直下の `REQUEST.txt` に必要な情報と理由を 4 KiB 以内で記して、1 回だけ履歴を要請できます。Gemini と ChatGPT はこの時点で `REPORT.md` を後回しにできます。**Claude の初回は要請と一緒に独立レビューの `REPORT.md` を提出します。** Carol はこの時点のレビューを保存します。

`phase` が `waiting` になったら、開発者が要請と渡す候補の報告を確認します。`1234` は `status` の `id` に置き換えてください。

```sh
./carol ai status
./carol ai request
./carol ai history 1234
./carol ai history 1234 gemini.md
```

次のいずれか **1 つ** を実行します。

| 選択 | コマンド |
|---|---|
| 今回の Gemini の報告だけ渡す | `./carol ai provide current gemini.md` |
| 過去のジョブ 1234 の ChatGPT の報告だけ渡す | `./carol ai provide 1234 chatgpt.md` |
| 履歴を渡さずに続ける | `./carol ai deny` |

指定できる報告は保存済みの `gemini.md`、`chatgpt.md`、`claude.md`、`claude-review.md` です。`provide` と `deny` では AI を起動しません。`./carol ai prompt` で内容を確認したら、自動なら `./carol ai resume --live`、手動なら現在の `worktree` で作業と報告を終えて `./carol ai resume --manual` を実行します。`--push` の設定は開始時と合わせます。`--revise` は再指定しません。

Claude が初回に要請した場合は、新しい作業フォルダ `claude-followup` で自分の初回報告と開発者の回答を受け取ります。開始時に `--revise` を指定しなければ、引き続きゲームの変更はできず、`decision` と `failure` のメモも省いたままです。

## 4. 保存先と停止時の対応

| 場所 | 内容 |
|---|---|
| `.carol/views-1234/` | 各担当の作業フォルダ。Git 管理下の `web/` と `extensions/` から作成。各フォルダには開始時点のスナップショットを示す 1 コミットだけがあり、リモート設定はありません |
| `.carol/ai-1234` | Carol が変更と報告を Git に記録する作業ツリー |
| `.carol/history/1234/` | ローカルの依頼、担当別の指示、報告、要請、状態やエラーの記録。外部 CLI との会話全文は収録しません |
| `handoff/1234/` | 専用ブランチ上に置く `gemini.md`、`chatgpt.md`、`claude.md`。Claude の追加工程がある場合は `claude-review.md` に初回報告を残します |

`./carol ai history` でジョブの一覧、`./carol ai history 1234` でそのジョブの記録名、末尾にファイル名を付けると内容を読めます。`.carol/` 内のローカル記録そのものはコミットしません。報告は Git に残るため、公開したくない情報を含めないでください。

**担当別フォルダは OS のサンドボックスではありません。** 外部 CLI の権限によってはフォルダ外へのアクセスも可能です。事前に CLI の権限と送信内容を確認してください。Carol は範囲外の変更、シンボリックリンク、一部の秘密鍵のファイル名、空の報告、無効なシーン、`git diff --cached --check` のエラーなどで停止します。ファイルの内容に秘密情報がないことまでは保証しません。

`./carol ai status` は `id`、`branch`、`worktree`、`checkout`、`phase`、最新の `head` と各工程の状態を JSON で返します。

- `failed` なら、エラーと作業フォルダに残った変更を確認します。`resume --live` は失敗した担当から再実行し、`resume --manual` は手で直した変更を検証して次の担当で停止します。
- `pushing` で止まった場合、認証や GitHub の権限を確認します。再開時は同じコミットの push と照合からやり直します。
- `ai abandon` は停止中のジョブの再開を取りやめます。作業ツリー、ブランチ、既に push した変更は残ります。
- ジョブの状態はローカルの `.carol/ai-job` にあります。別の PC での自動再開や GitHub Actions 上の常駐実行には対応していません。1 つのプロジェクトルートでは 1 件ずつ実行してください。

## 5. 差分を確認して取り込む

完了時は `phase` が `done` です。元のブランチの内容は変わりません。次の例では `1234` を `ai status` の ID に置き換えます。

```sh
git diff carol/ai-1234~3..carol/ai-1234
# GitHub へ送信済みの場合は、任意でプルリクエストを作成
gh pr create --head carol/ai-1234 --fill
```

差分確認とプレイテストの後、GitHub でマージするか、元のブランチで `git merge --ff-only carol/ai-1234` を使います。専用作業ツリーが不要になったら `git worktree remove .carol/ai-1234` で片付けられます。担当別の作業フォルダとローカル履歴は別に残ります。

## 自動テストと仕様

`bash tests/pipeline.sh ./carol` は一時リポジトリ、ローカルの bare リモート、モック CLI を使います。実際の AI サービスへの送信はありません。各社のオプションやログイン手順は各 CLI のバージョンでも確認してください。

- [Gemini CLI のヘッドレス実行](https://geminicli.com/docs/cli/headless/)
- [Antigravity CLI のヘッドレス実行](https://antigravity.google/docs/cli/headless/)
- [Codex CLI](https://developers.openai.com/codex/cli/) と `codex exec --help`
- [Claude Code CLI リファレンス](https://code.claude.com/docs/en/cli-reference)
