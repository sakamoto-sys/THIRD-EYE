# THIRD EYE Worker v0.1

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

## 保存済みの分析結果をIssueに報告する

```sh
python3 -B automation/worker.py 27 --report
```

指定Issueの保存結果から、UTC時刻が最新のファイルを読み込みます。同じ秒の結果はファイル名順で最後のものを選びます。APIキーやトークン、メールアドレス・電話番号などの個人情報、スプレッドシートIDの候補、端末の制御文字を規則で検査します。該当する場合は本文の表示と投稿を停止します。検査は既知の形式に基づくため、承認前に表示された本文も確認してください。

対話端末に投稿先と本文を表示します。`y` を入力すると、表示した本文を `sakamoto-sys/THIRD-EYE` の指定Issueへ `gh issue comment` で送信します。Enterのみの入力や非対話実行は拒否されます。

投稿試行は `automation/logs/report-issue-<Issue番号>-<本文のSHA-256>.jsonl` に記録します。ログにはUTC日時、Issue番号、結果ファイル名、状態、取得できた場合のコメントURLが入ります。同じIssueと本文の組み合わせは、ファイル名が変わっても再送しません。タイムアウトなどで投稿の成否が不明な場合は、ログとIssue上のコメントを確認してください。重複防止は同じローカルログを共有する実行に適用されます。

## 単体テスト

単体テストはGitHubとCodexのCLI呼び出しをモックします。

```sh
python3 -B -m unittest discover -s automation -v
```
