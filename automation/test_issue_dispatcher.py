from contextlib import closing
import json
from pathlib import Path
import sqlite3
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import issue_detector
import issue_dispatcher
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
