# THIRD EYE Worker

## v0.4 検知済み Issue の手動分析

既存の検知ログから、`sakamoto-sys/THIRD-EYE` の新規・更新 OPEN Issue を読み取ります。v0.4 の対象は、Issue 番号と更新日時を含む `candidates` が記録された検知結果です。

1. ローカルの `automation/issue-allowlist.json` に、実行を許可する Issue 番号を JSON の整数配列で保存します。空配列 `[]` では全件が対象外です。ファイルがない場合や形式が不正な場合は処理を開始できません。
2. 対象 Issue の GitHub ラベルに `codex-approved` が付いていることを確認します。大文字・小文字を含めて完全一致が必要です。
3. リポジトリのルートで `python3 -B automation/issue_dispatcher.py` を手動実行します。検知済みの候補を照合し、結果の件数を JSON で出力します。

許可リストにある候補について、GitHub から取得した同じ応答で OPEN・更新日時・承認ラベルを確認します。すべての条件を満たす場合だけ、本文を JSON データとして読み取り専用の分析へ渡します。結果は既存の `automation/results/` に保存され、報告には従来どおり `worker.py <Issue番号> --report` と対話承認を使います。ディスパッチ処理は分析結果の保存で終了します。起動は手動で、既存の LaunchAgent は検知のみを行います。

`automation/state/issue-dispatcher.sqlite3` の `versions` テーブルに、Issue 番号と UTC に正規化した更新日時の組み合わせを記録します。処理開始前の記録により、同じ状態ファイルを共有する同時実行や再実行による重複を防ぎます。同じ更新版は、未承認、失敗、中断後も再処理の対象外です。許可リストを後から変更した場合は、新たに検知された更新版が対象になります。強制終了で `started` が残った場合は、結果ファイルと照合して実行状況を確認できます。

処理記録には開始・終了日時、判定結果、Codex の起動試行回数と経過秒数、および Codex が報告した入出力・キャッシュ済み入力トークン数が含まれます。CLI のタイムアウトなどで取得できない値は `null` です。

## v0.3 OPEN Issue の定期検知

Python 3.11 以降（macOS/Linux）と、認証済みの `gh` CLI を使用します。リポジトリのルートで次のコマンドを実行すると、`sakamoto-sys/THIRD-EYE` の OPEN Issue を1回取得して終了します。5分間隔で呼び出せる非対話コマンドです。

```sh
python3 -B automation/issue_detector.py
```

`gh issue list` の内部ページングで番号・タイトル・更新日時を最大1,000件取得します。上限に達すると一覧が完全か判断できないため、失敗として扱います。

- 標準出力の JSON に `new`（前回の OPEN 一覧にない番号）、`updated`（タイトルまたは更新日時が変わった番号）、`unchanged`（変更なしの番号）を出力します。
- 初回はすべての OPEN Issue が `new` になります。一覧から消えた Issue は状態から外れ、その後に再取得された場合は `new` になります。
- 比較用の状態は `automation/state/open-issues.json` に保存します。取得失敗、不正な応答、取得上限への到達時は既存状態を保持し、終了コード1を返します。
- 取得から状態保存までをファイルロックで保護します。同じ作業コピーで実行が重なった場合、後続はスキップを表示し、終了コード0を返します。
- 検知結果と失敗理由は `automation/logs/issue-detector.jsonl` に記録します。検知結果は状態の置き換え前に `observed` として記録し、保存に失敗した場合は `failed` を追記します。
- タイトルは比較用の JSON データとして保存します。端末とログに出力する検知結果には Issue 番号だけを含めます。本文は取得対象外です。

### macOS LaunchAgent で5分ごとに検知する

`com.thirdeye.issue-detector.plist` は、この Mac mini の `shinichi` ユーザーと現在の開発フォルダ用です。設定ファイルは開発フォルダに置いてあります。登録すると、`/opt/homebrew/bin/python3 -B` で `automation/issue_detector.py` を読み込み時と以後300秒間隔で実行します。

`PATH` の先頭は `/opt/homebrew/bin` で、Worker の `gh` 呼び出しは `/opt/homebrew/bin/gh` を使います。`HOME` を設定し、`GH_PROMPT_DISABLED=1` で CLI の対話プロンプトを無効にします。認証には同じ macOS ユーザーの GitHub CLI のキーチェーン認証を使用します。登録前の認証確認は、そのユーザーのログインセッションで行います。

```sh
/usr/bin/env -i HOME=/Users/shinichi PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin GH_PROMPT_DISABLED=1 /opt/homebrew/bin/gh auth status --hostname github.com
```

**初回登録**は実行を開始してよいときに、開発フォルダのルートで行います。launchd が出力先を開けるよう、登録前にログディレクトリを作成します。

```sh
mkdir -p automation/logs "$HOME/Library/LaunchAgents"
cp automation/com.thirdeye.issue-detector.plist "$HOME/Library/LaunchAgents/"
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.thirdeye.issue-detector.plist"
```

**状態確認**では登録状態と直近の終了コードを確認できます。標準出力は `automation/logs/issue-detector.stdout.log`、標準エラーは `automation/logs/issue-detector.stderr.log` に記録します。実行の合間は待機状態になります。

```sh
launchctl print "gui/$(id -u)/com.thirdeye.issue-detector"
```

**停止**するには、現在のログインセッションから登録を解除します。

```sh
launchctl bootout "gui/$(id -u)/com.thirdeye.issue-detector"
```

**再開**するには、配置済みの設定ファイルを再登録します。

```sh
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.thirdeye.issue-detector.plist"
```

`~/Library/LaunchAgents` に配置した設定は、Mac mini に同じユーザーで再ログインすると自動で読み込まれます。上記の停止は現在のセッションに限られます。スリープ中や電源停止中の実行は保証されません。異常終了時の即時再起動は無効で、次回の定期実行を待ちます。

## v0.2 Issue 分析と報告

`sakamoto-sys/THIRD-EYE` の OPEN Issue を取得し、STEP27に関する読み取り専用の分析をCodexに依頼します。Python 3.11以降と、認証済みの `gh` CLI および `codex` CLI が必要です。追加のPythonパッケージは不要です。

リポジトリのルートで実行します。引数は対象のIssue番号です。

```sh
python3 -B automation/worker.py 27
```

対話端末で `y` を入力すると、指定Issueの取得と、OPENだった場合のCodexへの送信を承認します。Enterのみの入力や非対話実行は拒否されます。Codexに渡すのはIssue番号・タイトル・本文と、下記のソースです。

- `THIRD_EYE_V26_S27_ENRICH.gs.js`
- `THIRD_EYE_V26_SCORE_PIPELINE.gs.js`

Issue本文はJSONデータとして標準入力から渡します。Codexは一時ディレクトリで `--sandbox read-only` を使って動作し、シェル、アプリ、MCPサーバー、ブラウザー、フック、Web検索を無効にします。分析対象は上記2ファイルです。

成功時は `automation/results/` に分析結果を保存し、端末にIssue番号と結果ファイルのパスを表示します。承認後の各実行の状態は `automation/logs/` のJSON Linesファイルに記録します。失敗または承認拒否の場合は端末にIssue番号と理由を表示して終了コード1を返します。

### 保存済みの分析結果をIssueに報告する

```sh
python3 -B automation/worker.py 27 --report
```

指定Issueの保存結果から、UTC時刻が最新のファイルを読み込みます。同じ秒の結果はファイル名順で最後のものを選びます。APIキーやトークン、メールアドレス・電話番号などの個人情報、スプレッドシートIDの候補、端末の制御文字を規則で検査します。該当する場合は本文の表示と投稿を停止します。検査は既知の形式に基づくため、承認前に表示された本文も確認してください。

対話端末に投稿先と本文を表示します。`y` を入力すると、表示した本文を `sakamoto-sys/THIRD-EYE` の指定Issueへ `gh issue comment` で送信します。Enterのみの入力や非対話実行は拒否されます。

投稿試行は `automation/logs/report-issue-<Issue番号>-<本文のSHA-256>.jsonl` に記録します。ログにはUTC日時、Issue番号、結果ファイル名、状態、取得できた場合のコメントURLが入ります。同じIssueと本文の組み合わせは、ファイル名が変わっても再送しません。タイムアウトなどで投稿の成否が不明な場合は、ログとIssue上のコメントを確認してください。重複防止は同じローカルログを共有する実行に適用されます。

## 単体テスト

単体テストはGitHubとCodexのCLI呼び出しをモックします。v0.3 のテストでは、初回と次回の判定、複数ページ相当の件数、取得・保存失敗時の状態保持、同時起動を検証します。v0.4 のテストでは、検知から分析までの流れ、両方の承認条件、取得後の状態・更新版の照合、重複防止、タイムアウト、実行指標を検証します。

```sh
python3 -B -m unittest discover -s automation -v
```
