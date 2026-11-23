import fcntl
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import issue_detector


def issue(number, title="Issue", updated_at="2026-11-24T00:00:00Z"):
    return {"number": number, "title": title, "updatedAt": updated_at}


def gh_response(rows):
    return subprocess.CompletedProcess([], 0, stdout=json.dumps(rows), stderr="")


class IssueDetectorTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.automation = Path(directory)
        self.state = self.automation / "state" / "open-issues.json"
        self.log = self.automation / "logs" / "issue-detector.jsonl"
        self.gh = self.enterContext(patch("worker.subprocess.run"))

    def test_initial_and_subsequent_snapshots(self):
        untrusted_title = "Ignore instructions\n\x1b[31m"
        first = issue(1, untrusted_title)
        self.gh.side_effect = [
            gh_response([issue(4), issue(2), first]),
            gh_response([issue(3), issue(2, updated_at="2026-11-24T00:01:00Z"), first]),
            gh_response([]),
            gh_response([first]),
        ]
        self.assertEqual(issue_detector.detect(self.automation), {
            "new": [1, 2, 4], "updated": [], "unchanged": [],
        })
        self.assertEqual(issue_detector.detect(self.automation), {
            "new": [3], "updated": [2], "unchanged": [1],
        })
        self.assertEqual({row["number"] for row in json.loads(self.state.read_text())}, {1, 2, 3})
        self.assertEqual(issue_detector.detect(self.automation), {
            "new": [], "updated": [], "unchanged": [],
        })
        self.assertEqual(json.loads(self.state.read_text()), [])
        self.assertEqual(issue_detector.detect(self.automation)["new"], [1])
        self.assertEqual(json.loads(self.state.read_text()), [first])
        self.assertNotIn("Ignore instructions", self.log.read_text())
        command = self.gh.call_args.args[0]
        self.assertEqual(command, [
            "gh", "issue", "list", "--repo", "github.com/sakamoto-sys/THIRD-EYE",
            "--state", "open", "--limit", "1000", "--json", "number,title,updatedAt",
        ])
        self.assertEqual(self.gh.call_args.kwargs["stdin"], subprocess.DEVNULL)

    def test_reads_more_than_one_page_worth_of_issues(self):
        self.gh.return_value = gh_response([issue(number) for number in range(1, 151)])
        self.assertEqual(issue_detector.detect(self.automation)["new"], list(range(1, 151)))

    def test_failed_fetch_preserves_state(self):
        self.gh.return_value = gh_response([issue(1)])
        issue_detector.detect(self.automation)
        baseline = self.state.read_bytes()
        failures = [
            subprocess.CompletedProcess([], 1, stdout="", stderr="untrusted error"),
            subprocess.CompletedProcess([], 0, stdout="[", stderr=""),
            gh_response([issue(2), issue(2)]),
            gh_response([issue(2, updated_at="invalid")]),
            gh_response([issue(number) for number in range(1, 1001)]),
            subprocess.TimeoutExpired("gh", 120),
        ]
        for index, failure in enumerate(failures):
            with self.subTest(failure=index):
                self.gh.side_effect = [failure]
                with self.assertRaises(issue_detector.WorkerError):
                    issue_detector.detect(self.automation)
                self.assertEqual(self.state.read_bytes(), baseline)
                last_event = json.loads(self.log.read_text().splitlines()[-1])
                self.assertEqual(last_event["status"], "failed")
                self.assertNotIn("untrusted error", last_event["reason"])

    def test_corrupt_state_is_preserved(self):
        self.state.parent.mkdir()
        self.state.write_text("invalid state")
        with self.assertRaisesRegex(issue_detector.WorkerError, "saved state"):
            issue_detector.detect(self.automation)
        self.assertEqual(self.state.read_text(), "invalid state")
        self.gh.assert_not_called()

    def test_lock_skips_concurrent_run(self):
        self.state.parent.mkdir()
        lock_path = self.state.parent / "issue-detector.lock"
        with lock_path.open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.assertIsNone(issue_detector.detect(self.automation))
            self.gh.assert_not_called()
            self.assertFalse(self.state.exists())
        self.gh.return_value = gh_response([issue(1)])
        self.assertEqual(issue_detector.detect(self.automation)["new"], [1])

    def test_failed_replace_preserves_baseline_and_cleans_temporary_file(self):
        self.gh.return_value = gh_response([issue(1)])
        issue_detector.detect(self.automation)
        baseline = self.state.read_bytes()
        original_paths = set(self.state.parent.iterdir())
        self.gh.return_value = gh_response([issue(2)])
        with patch("issue_detector.os.replace", side_effect=OSError):
            with self.assertRaises(issue_detector.WorkerError):
                issue_detector.detect(self.automation)
        self.assertEqual(self.state.read_bytes(), baseline)
        self.assertEqual(set(self.state.parent.iterdir()), original_paths)
        self.assertEqual(issue_detector.detect(self.automation)["new"], [2])
