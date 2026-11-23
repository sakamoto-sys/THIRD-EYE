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

単体テストはGitHubとCodexのCLI呼び出しをモックします。

```sh
python3 -B -m unittest discover -s automation -v
```
