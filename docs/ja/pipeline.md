# AI の担当を決めて、1 工程ずつ引き継ぐ

[English](../pipeline.md) · **日本語**

[マニュアル](README.md) · [モデルの接続](providers.md) · [メモと履歴](memory.md) · [AI コマンド](cli.md#ai)

Carol 0.4.0 の新規ジョブは、役割も順番も未割り当てです。組み込みのコーディング CLI と [ローカル LLM・クラウド API](providers.md) の登録名を **任意の順番** で使えます。担当を決めるタイミングは選べます。

| 進め方 | 開始時の指定 | 次の担当を決める人 |
| --- | --- | --- |
| 出来具合を見てから決める | 担当の指定なし | 開発者が `ai assign` でその都度指名 |
| 最初の AI に相談する | `--lead PROVIDER` | AI が提案し、開発者が採用または指名 |
| 手順が決まっている | `--step PROVIDER MODE ROLE` を工程数まで | 開発者が書いた順。残りは後で指名 |

各工程で `edit`（ゲームを編集）または `review`（独立レビュー）を選び、続けて今回の仕事を自由に書きます。**レビューは任意です。** 配置、実装、検証などの肩書で編集権限は決まりません。

## 工程数と候補を選ぶ

既定は3工程です。例えば1人に頼むときは `--stages 1`、4人に渡す場合は4つ以上の候補を用意して `--stages 4` を開始時に付けます。既定では1つの名前を本作業に1回だけ使えます。計画担当とレビュー後の修正は工程数に含めません。以降の例は3工程です。

`--local-only` は分担案の候補と実行先を `ollama` と `openai-local` に限定します。候補が3名未満なら、その人数が既定の工程数です。ローカルサーバー側の外部転送や、別途指定した Git の `--push` までは止めません。開始時の候補はその時点の設定と編集範囲を維持します。途中参加させるには**新しい名前**で接続先を登録し、空き工程で `ai assign`、完了後は `ai handoff` で指名します。以下の例ではローカルサーバーに導入済みのモデル名を指定してください。

```sh
./carol ai provider add extra ollama llama3.2
./carol ai scope extra web/world.json
./carol ai handoff extra review 'カメラの参照を確認'
./carol ai prompt
```

計画担当が分担案を作成中なら `./carol ai enroll extra` で候補を追加できます。AIの提案だけでは候補を追加できません。`ai status` の `roster` で候補を確認できます。途中参加のAIには参加時の編集範囲、担当用メモ、独立レビュー用メモが個別に保存されます。既存の担当の設定は維持されます。ローカル限定ジョブにクラウドのAIは参加できません。同じ登録名でモデル、接続先、ドライバー、鍵の環境変数名を変更すると外部呼び出しは停止します。異なる設定には別名を使用してください。

> 進行中の 0.2・0.3 のジョブでは元の役割と順番を維持します。0.1 のジョブは 0.1 で完了するか、`./carol ai abandon` で再開を取りやめてから新しいジョブを始めてください。

## 1人から始めて別のAIに引き継ぐ

`--agent` で1工程の編集を依頼できます。実行モードを省略すると手元でプレビューできます。以下は外部CLIを実行し、事前に取得したテスト結果を渡す例です。ファイル名を手元のものに置き換えるか、不要なら evidence の行を省略します。

```sh
./carol ai run '追従カメラの位置を調整' --agent claude --live
./carol ai evidence .carol/runs/chase/report.json
./carol ai handoff chatgpt review '壁際でのめり込みを確認'
./carol ai prompt
./carol ai resume --live
./carol ai handoff claude edit 'カメラの距離を微調整'
./carol ai resume --live
```

`handoff` は新しい作業場所を準備し、モデルの呼び出しは再開時まで待ちます。完了後に使うと同じブランチと依頼に1工程を追加します。割り当ての変更が可能な状態では、最後にコミットした内容から現在の担当を交代します。未完の変更は元の作業場所に残ります。既存の候補と編集範囲、ローカル限定設定、push の有無は維持され、`ai status` で確認できます。最大99工程です。

同じAIを複数回指名するには、`ai plan` または `ai run` に `--repeat` を付けます。工程を列挙すると、その数が既定の工程数になります。未割当の枠を残すときは `--stages N` で総数を指定できます。計画担当の提案でも同じAIを複数回指名できます。

```sh
./carol ai plan '移動を調整' --repeat \
  --step gemini edit '加速度を変更' \
  --step claude review 'タッチ操作を確認' \
  --step gemini edit '調整後の移動を比較'
```

初回の報告書は担当名、同じ担当の2回目以降は工程番号を付けた名前（例 `3-gemini.md`）で保存します。各工程のコミットIDとGitの変更統計はローカルの `NAME.changes.txt` に記録され、`ai history JOB NAME.changes.txt` で読めます。以前の報告書を渡すときは引き続き明示的に指定します。

`ai evidence FILE` は64 KiBまでのJSONオブジェクト1つを読み込み、現在の添付を置き換えます。手動、失敗、未割当の工程、または完了後の次の引き継ぎに使えます。レビュー担当にも最初から渡すため、共有してよいデータだけを含めてください。次のモデル呼び出しにはファイル名を含むJSONを送信します。記載した画像の中身は読み込みません。同一工程内の再試行や修正には引き続き添付し、工程が進むか担当を交代すると解除されます。再開前に解除する場合は `ai evidence --clear` を使います。添付時点の内容やプロンプトはローカル履歴に残ります。Carolは添付自体をコミットしませんが、受け取った担当が公開報告書に引用する可能性があります。

## 1. まず手動で 1 工程ずつ試す

初期コミットがある Git リポジトリを使い、ユーザー名とメールアドレスを設定します。`.gitignore` には `/.carol/` が必要です。`git status --short` が空であることを確認してください。以下のコマンドはすべて**元のプロジェクト直下**で実行します。

<details>
<summary>「carol new」で複製したゲームに初期コミットを作る</summary>

複製先のフォルダで実行します。すでに Git で管理しているプロジェクトはこの手順を省きます。

```sh
git init -b main
git add .gitignore Makefile README.md LICENSE src docs examples web tests
git diff --cached --stat
```

対象ファイルを確認し、秘密情報や公開できない素材が含まれていなければ、ローカルに記録します。

```sh
git commit -m 'Record the initial game'
git status --short
```

ローカルでの作業には GitHub への接続は不要です。`--push` を使う場合は、別途送信先の `origin` を設定します。

</details>

```sh
./carol ai run '月夜のステージで足場の端を見分けやすくする' --manual
./carol ai status
```

`phase` が `unassigned` なら、次の担当を待っています。まだ担当の作業フォルダはありません。`--live` で始めても担当の指定がなければ外部 AI は起動しません。

```sh
./carol ai assign claude edit '暗い背景でも見えるように足場の色を調整する'
./carol ai status
./carol ai prompt
```

1. `status` の **`worktree`** を開きます。`checkout` は Carol がコミットを管理する場所です。そこは編集しません。
2. 手作業では `prompt` の指示に従って `worktree` 内で編集します。直下の **`REPORT.md`** に変更点、実施したテスト、未確認事項を 16 KiB 以内で書きます。
3. `./carol ai resume --manual` を実行すると、Carol が検証してコミットします。外部 AI は起動しません。
4. 次の工程が `unassigned` になったら、結果に合わせて次の担当を指名します。

例えば、足場の色を実際のプレイで確認してから、必要な修正に取りかかる場合の続きです。

```sh
./carol ai assign gemini review '走りながら次の足場を見分けられるか検証する'
./carol ai status
# 新しい worktree の REPORT.md に検証結果を書く
./carol ai resume --manual

./carol ai assign chatgpt edit '足場の端に輪郭を追加し、視認性を確認する'
./carol ai status
# 新しい worktree で編集し、REPORT.md を書く
./carol ai resume --manual
./carol ai status
```

各工程の作業場所は毎回 `status` で確認します。手で編集する代わりに認証済みの外部 CLI で作業を開始するときは `./carol ai resume --live` を使います。

### 考えが変わったら

`manual` または `failed` で停止中の作業は、`ai assign` で交代できます。例えば次の 2 行は、同じ工程を Claude から Gemini へ引き継ぐ例です。

```sh
./carol ai assign claude edit '色を調整する'
./carol ai assign gemini review 'まず色を変える前の画面を点検する'
```

交代すると新しい作業場所が用意され、元の未コミットの編集は別に保管されます。新担当は確定済みのゲームから開始します。後の工程に予定していた AI を先に指名すると、入れ替わった側の役割は未割り当てに戻ります。完了済みの担当は再指名できません。

## 2. 最初の AI に分担案を頼む

以下は独立したジョブの例です。1 つのプロジェクトで同時に実行できるジョブは 1 件です。

```sh
./carol ai run '落下後も集めた結晶の数を保持する' --live --lead chatgpt --pause
./carol ai proposal
```

ここでは ChatGPT が、依頼・共有メモ・ゲームを読んで `PLAN.txt` を作ります。ゲームの変更は受け付けません。この計画作業は 3 工程の外にあり、分担案を出した AI 自身も任意の順番で実作業を担当できます。

```text
gemini review 落下と復帰の手順を確認し、結晶数が変わる条件を報告する
claude edit チェックポイント復帰時に結晶数を維持する
chatgpt review 復帰と最初からの再プレイで挙動が異なることを確認する
```

`PLAN.txt` は **1 行に AI 名・モード・作業内容** を空白で区切り、--repeat を使わない限り同じ登録名を重複させず、1行から指定した工程数まで書きます。残りの工程は後で指名できます。手動で試すなら `--live` を `--manual` に替え、`planning` の `worktree` 直下に上の例を保存して `./carol ai resume --manual` を実行します。

`proposed` で停止したら、`./carol ai proposal` で分担案の内容を読みます。次のいずれかを選びます。

- **採用する**　`./carol ai approve` で先頭の作業場所を準備します。
- **採用しない**　`./carol ai assign claude edit '復帰処理を直す'` のように指名すると案を破棄します。

どちらも外部 AI は起動しません。`./carol ai prompt` で次の指示を確認し、`./carol ai resume --live` で起動するか、手作業で進めます。`--pause` を付けたため、次の担当が決まっていても工程の区切りで停止します。このとき `ai assign` で担当を見直せます。

### 次の担当を決める前に動きを確かめる

Ember Vale のシーン調整なら、`--pause` で工程が止まったときに `./carol ai status` の `checkout` を確認します。下の例では `.carol/ai-1234` をその値に置き換えてください。

```sh
./carol playtest checkpoint --scene .carol/ai-1234/web/scene.json --json
```

Node.js 22 以降が必要です。終了コードは成功が 0、期待値との不一致が 1、入力エラーが 2 です。`--scene` で切り替わるのは JSON だけです。ゲームコードはコマンドを実行したプロジェクトのものを使い、描画とプラグインは省きます。[プレイテストの仕様](playtest.md) も確認してください。

## 3. 事前に手順を組む

`--step` を書いた順に進みます。`ai role` は繰り返し使いたい指示を保存する任意の設定です。`--step` や `ai assign` で役割を `@saved` と指定したときに使います。

```sh
./carol ai role gemini '操作と当たり判定を実装する'
./carol ai run '着地した足場を短時間だけ光らせる' --manual \
  --step chatgpt edit '足場の配置を調整する' \
  --step gemini edit @saved \
  --step claude review 'ジャンプ直後と着地直後の見え方を検証する'
```

`--lead` と `--step` は併用しません。`--manual` を `--live` に替えると外部 CLI に渡します。事前に認証を済ませ、信頼できるプロジェクトで使ってください。`./carol doctor` で実行ファイルの場所を確認できます。

| AI 名 | 使用する CLI |
| --- | --- |
| `gemini` | Antigravity CLI の `agy` で Gemini を選択。従来の Gemini CLI は `export CAROL_GEMINI_CLI=gemini` で選択 |
| `chatgpt` | OpenAI の Codex CLI |
| `claude` | Claude Code |

- **`--live`** ではコードと指示が外部サービスに送られることがあります。計画、修正、再試行も利用枠の消費や課金につながります。
- **`--revise`** を開始時に追加すると、各 `review` の初回報告を保存した後で、同じ AI が別の作業場所で修正できます。計画・修正があっても完了時のコミット数は指定した工程数です。
- **`--push`** は各工程の変更と報告、親コミットを `origin` の専用ブランチに送ります。リモートのコミット ID が一致すると次へ進みます。公開リポジトリなら報告も公開されます。[ゲームの配信](publish.md) は別の操作です。
- **再開時** は `--manual` か `--live` を選びます。開始時に `--push` を付けた場合だけ毎回の `resume` にも付けます。他の開始オプションは再指定しません。

## 4. 指示と編集範囲を確かめる

```sh
./carol ai memory set rules 'タッチだけでもクリアできること'
./carol ai memory add failure gemini '以前、復帰時に取得済みの結晶が再出現した'
./carol ai scope gemini web/game.js web/modules/
./carol ai plan '結晶の取得処理を調整する'
./carol ai project gemini '結晶の取得処理を調整する'
./carol ai project gemini '結晶の取得処理を調整する' --review
```

`plan`、`project`、実行モードを省いた `run` は外部に送信しません。`project` の 2 つの例を比べると、独立レビューで `failure` と `decision` が除かれることを確認できます。前の担当の判断を伏せる場合、共通の依頼や役割にもその判断を書かないでください。

メモと編集範囲は各AIの参加時に固定されます。`scope` は AI ごとに設定し、ファイル名は完全一致、末尾が `/` のフォルダは配下が対象です。上の例では Gemini の編集は `web/game.js` と `web/modules/` に限定されます。初回の独立レビューは編集範囲にかかわらずゲームを変更できません。`./carol ai scope gemini --reset` で次のジョブから既定の `web/` と `extensions/` に戻ります。

IDE の **AI Pipeline** でも役割と範囲を確認できます。役割に秘密情報を含めないでください。[担当別のメモと履歴](memory.md) も参照してください。

## 5. 履歴が必要になったとき

コーディング CLI や手動の担当は初回に、作業フォルダ直下の `REQUEST.txt` に必要な情報と理由を 4 KiB 以内で記して、1 回だけ履歴を要請できます。`edit` ではこの時点で `REPORT.md` を後回しにできます。**`review` では要請と一緒に独立レビューの `REPORT.md` を提出します。** Carol はこの時点のレビューを保存します。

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

指定できる報告は保存済みの `gemini.md`、`chatgpt.md`、`claude.md` のような担当名の報告と、`gemini-review.md` などの初回レビューです。HTTP 経由のモデルは自ら履歴を要求できません。`provide` と `deny` では AI を起動しません。`./carol ai prompt` で内容を確認したら、自動なら `./carol ai resume --live`、手動なら現在の `worktree` で作業と報告を終えて `./carol ai resume --manual` を実行します。`--push` の設定は開始時と合わせます。`--revise` は再指定しません。

レビュー担当が要請した場合は、別の作業フォルダで自分の初回報告と開発者の回答を受け取ります。開始時に `--revise` を指定しなければ、引き続きゲームの変更はできず、`decision` と `failure` のメモも省いたままです。

## 6. 保存先と停止時の対応

| 場所 | 内容 |
|---|---|
| `.carol/views-1234/` | 各担当の作業フォルダ。Git 管理下の `web/` と `extensions/` から作成。各フォルダには開始時点のスナップショットを示す 1 コミットだけがあり、リモート設定はありません |
| `.carol/ai-1234` | Carol が変更と報告を Git に記録する作業ツリー |
| `.carol/history/1234/` | ローカルの依頼、担当別の指示、報告、要請、状態やエラーの記録。外部 CLI との会話全文は収録しません |
| `handoff/1234/` | 専用ブランチ上に置く登録名ごとの報告（例 `local-fox.md`）。レビューの追加工程がある場合は `AI名-review.md` に初回報告を残します |

`./carol ai history` でジョブの一覧、`./carol ai history 1234` でそのジョブの記録名、末尾にファイル名を付けると内容を読めます。`.carol/` 内のローカル記録そのものはコミットしません。報告は Git に残るため、公開したくない情報を含めないでください。

**担当別フォルダは OS のサンドボックスではありません。** 外部 CLI の権限によってはフォルダ外へのアクセスも可能です。事前に CLI の権限と送信内容を確認してください。Carol は範囲外の変更、シンボリックリンク、一部の秘密鍵のファイル名、空の報告、無効なシーン、`git diff --cached --check` のエラーなどで停止します。ファイルの内容に秘密情報がないことまでは保証しません。

`./carol ai status` は `id`、`branch`、`worktree`、`checkout`、`phase`、最新の `head` と各工程の状態を JSON で返します。`stages` は工程数、`steps` は各工程、`alternatives` は指定工程数に収まらない追加の候補です。

- `failed` なら、エラーと作業フォルダに残った変更を確認します。`resume --live` は失敗した担当から再実行し、`resume --manual` は手で直した変更を検証して次の工程で停止します。
- `pushing` で止まった場合、認証や GitHub の権限を確認します。再開時は同じコミットの push と照合からやり直します。
- `ai abandon` は停止中のジョブの再開を取りやめます。作業ツリー、ブランチ、既に push した変更は残ります。
- ジョブの状態はローカルの `.carol/ai-job` にあります。別の PC での自動再開や GitHub Actions 上の常駐実行には対応していません。

## 7. 差分を確認して取り込む

完了時は `phase` が `done` です。元のブランチの内容は変わりません。次の例では `1234` を `ai status` の ID、`~3` の 3 を完了した工程数に置き換えます。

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
