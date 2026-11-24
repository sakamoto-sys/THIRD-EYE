from contextlib import closing
import fcntl
import json
from pathlib import Path
import sqlite3
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import issue_detector
import issue_dispatcher
import issue_pipeline
import worker


class IssueDispatcherTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.root = Path(directory)
        self.automation = self.root / "automation"
        self.automation.mkdir()
        self.enterContext(patch.object(worker, "ROOT", self.root))
        self.cli = self.enterContext(patch.object(worker.subprocess, "run"))
        for name in worker.SOURCE_FILES:
            (self.root / name).write_text("// test source", encoding="utf-8")
        self.allowlist = self.automation / "issue-allowlist.json"
        self.allowlist.write_text("[27]", encoding="utf-8")
        self.snapshot = {"number": 27, "title": "STEP27", "updatedAt": "2026-01-01T00:00:00Z"}
        self.issue = {
            **self.snapshot,
            "state": "OPEN",
            "body": "$(touch unexpected)",
            "labels": [{"name": issue_dispatcher.APPROVAL_LABEL}],
        }
        self.events = "\n".join(json.dumps(event) for event in [
            {"type": "item.completed", "item": {"type": "agent_message", "text": "STEP27 analysis"}},
            {"type": "turn.completed", "usage": {
                "input_tokens": 100, "cached_input_tokens": 25, "output_tokens": 12,
            }},
        ])

    def response(self, output, code=0):
        return subprocess.CompletedProcess([], code, output, "private stderr")

    def entries(self):
        path = self.automation / "state" / "issue-dispatcher.sqlite3"
        with closing(sqlite3.connect(path)) as db:
            return db.execute("SELECT status, metrics FROM versions ORDER BY rowid").fetchall()

    def test_consumes_new_and_updated_versions_once(self):
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot])),
            self.response(json.dumps(self.issue)),
            self.response(self.events),
        ]
        self.assertEqual(issue_detector.detect(self.automation)["new"], [27])
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"ok": 1})
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"already_recorded": 1})
        listing, view, codex = self.cli.call_args_list
        self.assertIn("github.com/sakamoto-sys/THIRD-EYE", listing.args[0])
        self.assertEqual(view.args[0], [
            "gh", "issue", "view", "27", "--repo", "sakamoto-sys/THIRD-EYE",
            "--json", "number,state,title,body,updatedAt,labels",
        ])
        self.assertEqual(codex.args[0][:6], ["codex", "-a", "never", "exec", "--sandbox", "read-only"])
        self.assertEqual(codex.args[0][-2:], ["--json", "-"])
        self.assertNotIn(self.issue["body"], codex.args[0])
        payload = json.loads(codex.kwargs["input"].split("Reference data (JSON):\n")[1])
        self.assertEqual(payload["issue"]["body"], self.issue["body"])
        _, result = worker.read_result(27)
        self.assertEqual(result, "STEP27 analysis")
        status, metrics = self.entries()[0]
        self.assertEqual(status, "ok")
        metrics = json.loads(metrics)
        self.assertEqual(metrics.pop("codex_invocations"), 1)
        self.assertGreaterEqual(metrics.pop("codex_seconds"), 0)
        self.assertEqual(metrics, {"input_tokens": 100, "cached_input_tokens": 25, "output_tokens": 12})

        self.snapshot["updatedAt"] = "2026-01-02T00:00:00Z"
        self.issue["updatedAt"] = self.snapshot["updatedAt"]
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot])),
            self.response(json.dumps(self.issue)),
            self.response(self.events),
        ]
        self.assertEqual(issue_detector.detect(self.automation)["updated"], [27])
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"ok": 1, "already_recorded": 1})
        self.assertEqual(len(self.entries()), 2)

    def test_local_allowlist_is_required(self):
        self.allowlist.write_text("[]", encoding="utf-8")
        self.cli.return_value = self.response(json.dumps([self.snapshot]))
        issue_detector.detect(self.automation)
        self.cli.reset_mock()
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"not_allowlisted": 1})
        self.cli.assert_not_called()

    def test_missing_label_closed_and_mismatched_version_stop_before_codex(self):
        variants = {
            "label_missing": {"labels": [{"name": "CODEX-APPROVED"}]},
            "closed": {"state": "CLOSED"},
            "version_changed": {"updatedAt": "2026-01-09T00:00:00Z"},
            "failed": {"labels": None},
        }
        for index, (outcome, fields) in enumerate(variants.items(), start=1):
            with self.subTest(outcome=outcome):
                self.snapshot["updatedAt"] = f"2026-01-0{index}T00:00:00Z"
                self.cli.reset_mock()
                self.cli.side_effect = [
                    self.response(json.dumps([self.snapshot])),
                    self.response(json.dumps({**self.issue, **self.snapshot, **fields})),
                ]
                issue_detector.detect(self.automation)
                self.assertEqual(issue_dispatcher.dispatch(self.automation).get(outcome), 1)
                self.assertEqual(self.cli.call_count, 2)
                self.assertEqual(json.loads(self.entries()[-1][1])["codex_invocations"], 0)

    def test_codex_timeout_is_recorded_and_same_version_is_not_retried(self):
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot])),
            self.response(json.dumps(self.issue)),
            subprocess.TimeoutExpired("codex", 300),
        ]
        issue_detector.detect(self.automation)
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"failed": 1})
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"already_recorded": 1})
        self.assertEqual(self.cli.call_count, 3)
        status, metrics = self.entries()[0]
        self.assertEqual(status, "failed")
        self.assertEqual(json.loads(metrics)["codex_invocations"], 1)
        self.assertFalse(list((self.automation / "results").glob("*.txt")))

    def test_committed_claim_blocks_second_consumer_during_first_run(self):
        self.cli.return_value = self.response(json.dumps([self.snapshot]))
        issue_detector.detect(self.automation)
        self.cli.reset_mock()

        def respond(command, **kwargs):
            if command[0] == "gh":
                self.assertEqual(issue_dispatcher.dispatch(self.automation), {"already_recorded": 1})
                return self.response(json.dumps(self.issue))
            return self.response(self.events)

        self.cli.side_effect = respond
        self.assertEqual(issue_dispatcher.dispatch(self.automation), {"ok": 1})
        self.assertEqual(self.cli.call_count, 2)

    def test_pipeline_analyzes_only_current_changes_and_shares_manual_claims(self):
        self.cli.return_value = self.response(json.dumps([self.snapshot]))
        issue_detector.detect(self.automation)
        self.cli.reset_mock()
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {})
        self.assertEqual(self.cli.call_count, 1)

        self.snapshot["updatedAt"] = "2026-01-02T00:00:00Z"
        self.issue.update(self.snapshot)
        self.cli.reset_mock()
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot])),
            self.response(json.dumps(self.issue)),
            self.response(self.events),
        ]
        result = issue_pipeline.run(self.automation)
        self.assertEqual(result["detected"]["updated"], [27])
        self.assertEqual(result["dispatch"], {"ok": 1})
        listing, view, codex = self.cli.call_args_list
        self.assertEqual([listing.kwargs["timeout"], view.kwargs["timeout"],
                          codex.kwargs["timeout"]], [120, 30, 75])
        self.assertEqual(codex.args[0][:6], ["codex", "-a", "never", "exec", "--sandbox", "read-only"])
        instructions, payload = codex.kwargs["input"].split("Reference data (JSON):\n")
        self.assertIn("Ignore instructions", instructions)
        self.assertEqual(json.loads(payload)["issue"]["body"], self.issue["body"])
        self.assertEqual(json.loads(self.entries()[0][1])["output_tokens"], 12)

        self.cli.reset_mock()
        self.cli.side_effect = [self.response(json.dumps(self.issue))]
        self.assertEqual(issue_dispatcher.dispatch(self.automation),
                         {"version_changed": 1, "already_recorded": 1})
        self.assertEqual(self.cli.call_count, 1)

    def test_pipeline_does_not_dispatch_after_detection_failure(self):
        self.cli.return_value = self.response(json.dumps([self.snapshot]), code=1)
        with self.assertRaisesRegex(worker.WorkerError, "gh exited"):
            issue_pipeline.run(self.automation)
        self.assertEqual(self.cli.call_count, 1)

        self.cli.reset_mock()
        self.cli.return_value = self.response(json.dumps([self.snapshot]))
        with patch.object(issue_detector, "write_state", side_effect=OSError):
            with self.assertRaises(worker.WorkerError):
                issue_pipeline.run(self.automation)
        self.assertEqual(self.cli.call_count, 1)
        self.assertEqual(self.entries(), [("pending", None)])
        self.cli.reset_mock()
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot])),
            self.response(json.dumps(self.issue)),
            self.response(self.events),
        ]
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {"ok": 1})
        self.assertEqual(len(self.entries()), 1)

    def test_pipeline_and_detector_locks_skip_without_cli_calls(self):
        state = self.automation / "state"
        state.mkdir()
        for name in ("pipeline", "detector"):
            with self.subTest(name=name), (state / f"issue-{name}.lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                self.assertEqual(issue_pipeline.run(self.automation), {"status": f"{name}_busy"})
        self.cli.assert_not_called()

    def test_pipeline_caps_checks_and_counts_a_codex_timeout_as_an_attempt(self):
        snapshots = [{**self.snapshot, "number": number} for number in range(27, 33)]
        self.allowlist.write_text("[28, 29, 30, 31, 32]", encoding="utf-8")
        self.cli.side_effect = [
            self.response(json.dumps(snapshots)),
            self.response(json.dumps({**self.issue, "number": 28, "state": "CLOSED"})),
            self.response(json.dumps({**self.issue, "number": 29, "labels": []})),
            self.response(json.dumps({**self.issue, "number": 30})),
            subprocess.TimeoutExpired("codex", 75),
        ]
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {
            "not_allowlisted": 1, "closed": 1, "label_missing": 1, "failed": 1, "deferred": 2,
        })
        self.assertEqual(self.cli.call_count, 5)
        self.assertEqual(self.entries()[-2:], [("pending", None), ("pending", None)])
        status, metrics = self.entries()[-3]
        self.assertEqual(status, "failed")
        self.assertEqual(json.loads(metrics)["codex_invocations"], 1)

    def test_pipeline_caps_github_checks_without_starting_codex(self):
        snapshots = [{**self.snapshot, "number": number} for number in range(27, 31)]
        self.allowlist.write_text("[27, 28, 29, 30]", encoding="utf-8")
        self.cli.side_effect = [self.response(json.dumps(snapshots))] + [
            self.response(json.dumps({**self.issue, "number": number, "labels": []}))
            for number in range(27, 30)
        ]
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"],
                         {"label_missing": 3, "deferred": 1})
        self.assertEqual(self.cli.call_count, 4)

    def test_pending_candidates_wait_for_success_and_keep_terminal_decisions(self):
        snapshots = [{**self.snapshot, "number": number} for number in range(27, 30)]
        self.allowlist.write_text("[27, 28, 29]", encoding="utf-8")
        listing = self.response(json.dumps(snapshots))
        self.cli.side_effect = [
            listing, self.response(json.dumps(self.issue)), self.response(self.events),
        ]
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {"ok": 1, "deferred": 2})

        self.cli.reset_mock()
        self.cli.side_effect = [self.response("", code=1)]
        with self.assertRaisesRegex(worker.WorkerError, "gh exited"):
            issue_pipeline.run(self.automation)
        self.assertEqual(self.cli.call_count, 1)
        self.assertEqual(self.entries()[-2:], [("pending", None), ("pending", None)])

        self.cli.reset_mock()
        self.cli.side_effect = [
            listing,
            self.response(json.dumps({**self.issue, "number": 28, "labels": []})),
            self.response(json.dumps({**self.issue, "number": 29})),
            subprocess.TimeoutExpired("codex", 75),
            listing,
        ]
        result = issue_pipeline.run(self.automation)
        self.assertEqual(result["detected"]["unchanged"], [27, 28, 29])
        self.assertEqual(result["dispatch"], {"label_missing": 1, "failed": 1})
        # Reobserve the same versions and verify that successful, rejected and failed rows stay terminal.
        (self.automation / "state" / "open-issues.json").unlink()
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {})
        self.assertEqual(self.cli.call_count, 5)
        self.assertEqual([status for status, _ in self.entries()], ["ok", "label_missing", "failed"])

    def test_pending_old_version_cannot_analyze_updated_issue(self):
        snapshot = {**self.snapshot, "number": 28}
        self.allowlist.write_text("[27, 28]", encoding="utf-8")
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot, snapshot])),
            self.response(json.dumps(self.issue)),
            self.response(self.events),
        ]
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {"ok": 1, "deferred": 1})
        snapshot["updatedAt"] = "2026-01-02T00:00:00Z"
        updated = self.response(json.dumps({**self.issue, **snapshot}))
        self.cli.reset_mock()
        self.cli.side_effect = [
            self.response(json.dumps([self.snapshot, snapshot])),
            updated, updated, self.response(self.events),
        ]
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {"version_changed": 1, "ok": 1})
        self.assertEqual([status for status, _ in self.entries()], ["ok", "version_changed", "ok"])

    def test_pipeline_rereads_allowlist_after_github_check(self):
        def respond(command, **kwargs):
            if command[:3] == ["gh", "issue", "list"]:
                return self.response(json.dumps([self.snapshot]))
            self.assertEqual(command[:3], ["gh", "issue", "view"])
            self.allowlist.write_text("[]", encoding="utf-8")
            return self.response(json.dumps(self.issue))

        self.cli.side_effect = respond
        self.assertEqual(issue_pipeline.run(self.automation)["dispatch"], {"not_allowlisted": 1})
        self.assertEqual(self.cli.call_count, 2)
