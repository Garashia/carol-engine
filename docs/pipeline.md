# Gemini → ChatGPT → Claude の直列開発

Carol は 1 件の依頼に対して 3 つの担当を**順番に**実行します。前段の終了コード、シーンの検証、コミットがすべて成功すると次の担当へ進みます。`--push` を指定した場合は、GitHub の専用ブランチを更新して、リモートのコミット ID が一致することも確認します。

| 順序 | 担当 | 初期の役割 | 自動実行に使う CLI |
|---|---|---|---|
| 1 | Gemini | シーン、配色、ビジュアルの制作 | `agy --mode accept-edits -p …` |
| 2 | ChatGPT | 操作やゲームルールの実装 | `codex exec --sandbox workspace-write …` |
| 3 | Claude | 統合レビュー、修正、遊び方の検証 | `claude --permission-mode acceptEdits -p …` |

ChatGPT の工程は OpenAI の Codex CLI で動きます。各 CLI の認証とモデル選択はそれぞれの設定を使用します。Google の Antigravity CLI（agy）で Gemini モデルを選択してください。従来の Gemini CLI を使う場合は、`export CAROL_GEMINI_CLI=gemini` で `gemini --approval-mode auto_edit -p …` に切り替えます。

## 1. 役割と依頼を決める

以下はゲームプロジェクトのルートで実行します。別の場所にある Carol バイナリを使う場合、`./carol` をそのパスに置き換えます。

```sh
./carol ai role gemini '森の奥に発光する欠片を追加して、背景と見分けやすい色を選ぶ'
./carol ai role chatgpt '欠片の取得判定と残り個数の表示を実装する'
./carol ai role claude '二重取得、リスタート、スマホの操作を調べ、問題があれば直す'
./carol ai plan '欠片をすべて集めるとゴールが光る仕組みを作る'
```

`plan` と、実行モードを指定しない `run` は外部へ送信しません。役割は `.carol/role-*` に保存し、ジョブ開始時に固定します。進行中のジョブには後から変更した役割が反映されません。役割はローカル IDE のステータス表示にも使うので、秘密情報を含めないでください。

## 2. 実行方法を選ぶ

Git が初期化され、最初のコミットがあり、作業ツリーがクリーンな状態から開始します。`.gitignore` に `/.carol/` が必要です。Git のユーザー名・メールアドレスも設定してください。

### 手動で 1 工程ずつ試す

```sh
./carol ai run '欠片をすべて集めるとゴールが光る仕組みを作る' --manual
./carol ai status
./carol ai prompt
```

表示された `worktree`（例 `.carol/ai-1234`）で、表示された指示を各担当に渡します。編集結果をそこに置き、`handoff/1234/gemini.md` に変更箇所、実施したテストと未確認事項を記入します。手動の場合もコミットは Carol が行います。元のプロジェクトルートで次を実行してください。

```sh
./carol ai resume --manual
```

次の担当の指示が表示されます。ChatGPT、Claude の順に同じ操作を繰り返すと、最終的に 3 コミットができます。`--manual` では Carol 自身は外部 AI を起動しません。

### 3 つの CLI に自動で渡す

各 CLI をインストールして認証し、信頼できるプロジェクトで実行してください。利用枠の消費や API 課金が発生する場合があります。各プロセスは依頼文やリポジトリ内のコードを各社のサービスに送信できます。外部送信に適さないファイル、トークン、認証情報は事前に除きます。

```sh
# GitHub に push せず、3 工程をローカルの専用ブランチで実行
./carol ai run '欠片をすべて集めるとゴールが光る仕組みを作る' --live
```

GitHub を使う場合は、ゲームのソースを管理するリポジトリを `origin` に設定し、読み書き可能な状態にします。次のコマンドは別ジョブの実行例です。

```sh
git remote -v
./carol ai run 'ゴール時のエフェクトを調整する' --live --push
```

`--push` は各担当の変更と引き継ぎメモ、その親コミットを指定先に送ります。公開リポジトリなら内容も公開されます。手動モードでも指定でき、その場合は開始時と毎回の `resume` に付けてください。ゲームの配信用リポジトリを作る `carol publish` は別の操作です。

## 3. 途中経過と失敗を確認する

```sh
./carol ai status
./carol ai prompt
./carol ai resume --live --push
```

- `status` は `branch`、`worktree`、`phase`、最新の `head` と各工程の状態を JSON で返します。
- `failed` なら、作業ツリーに残った変更とエラーを確認します。`resume --live` は失敗した担当から再実行し、`resume --manual` は手で直した変更を検証して次の担当で停止します。再実行では追加費用が発生する場合があります。
- `pushing` で止まった場合、認証や GitHub の権限を確認します。再開時は同じコミットの push と照合からやり直します。
- 開始時に `--push` を付けたときだけ再開時にも付けます。`ai abandon` は実行中でないジョブの再開を取りやめます。作業ツリー、ブランチ、既に push した変更は残ります。
- ジョブの状態はローカルの `.carol/ai-job` にあります。別の PC での自動再開や GitHub Actions 上の常駐実行には対応していません。1 つのプロジェクトルートでは 1 件ずつ実行してください。

## 4. 差分を確認して取り込む

各担当は同じ専用作業ツリー内の最新コミットを読み、`handoff/<ID>/` の先行メモを引き継ぎます。Carol のコミット対象は `web/`、`extensions/` とその担当のメモです。範囲外の変更、シンボリックリンク、一部の秘密鍵ファイル名、空の引き継ぎメモ、無効なシーン、`git diff --cached --check` のエラーは停止理由になります。これはファイル内容の秘密情報検査や実行環境の隔離を保証するものではありません。CLI の権限設定も確認してください。

完了時は `phase` が `done` です。元のブランチの内容は変わりません。次の例では `1234` を `ai status` の ID に置き換えます。

```sh
git diff carol/ai-1234~3..carol/ai-1234
# GitHub へ送信済みの場合は、任意でプルリクエストを作成
gh pr create --head carol/ai-1234 --fill
```

差分確認とプレイテストの後、GitHub でマージするか、元のブランチで `git merge --ff-only carol/ai-1234` を使います。専用作業ツリーが不要になったら `git worktree remove .carol/ai-1234` で片付けられます。

## 自動テストと仕様

`bash tests/pipeline.sh ./carol` は一時リポジトリ、ローカルの bare リモート、モック CLI を使います。実際の AI サービスへの送信はありません。各社のオプションやログイン手順は各 CLI のバージョンでも確認してください。

- [Gemini CLI のヘッドレス実行](https://geminicli.com/docs/cli/headless/)
- [Antigravity CLI のヘッドレス実行](https://antigravity.google/docs/cli/headless/)
- [Codex CLI](https://developers.openai.com/codex/cli/) と `codex exec --help`
- [Claude Code CLI リファレンス](https://code.claude.com/docs/en/cli-reference)
