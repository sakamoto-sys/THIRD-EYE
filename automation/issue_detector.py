#!/usr/bin/env python3
"""Detect changes in the repository's OPEN issues in one polling run."""
import argparse
from datetime import datetime, timezone
import fcntl
import json
import os
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile

from worker import ROOT, WorkerError, github_env, run_cli


REPOSITORY = "github.com/sakamoto-sys/THIRD-EYE"
ISSUE_LIMIT = 1000
AUTOMATION = Path(__file__).resolve().parent


def parse_issues(raw, source):
    try:
        rows = json.loads(raw)
        if not isinstance(rows, list):
            raise ValueError
        issues = {}
        for row in rows:
            number = row["number"]
            title = row["title"]
            updated_at = row["updatedAt"]
            if (
                type(number) is not int or number < 1 or number in issues
                or not isinstance(title, str) or not isinstance(updated_at, str)
                or datetime.fromisoformat(updated_at).utcoffset() is None
            ):
                raise ValueError
            issues[number] = {"number": number, "title": title, "updatedAt": updated_at}
    except (KeyError, TypeError, ValueError, RecursionError):
        raise WorkerError(f"{source}: invalid issue data") from None
    return issues


def fetch_issues():
    raw = run_cli([
        "gh", "issue", "list", "--repo", REPOSITORY, "--state", "open",
        "--limit", str(ISSUE_LIMIT), "--json", "number,title,updatedAt",
    ], ROOT, 120, env={**github_env(), "GH_PAGER": "cat"})
    issues = parse_issues(raw, "gh")
    if len(issues) >= ISSUE_LIMIT:
        raise WorkerError("gh issue list reached its limit; OPEN issue list may be incomplete")
    return issues


def read_state(path):
    try:
        raw = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return {}
    except UnicodeError:
        raise WorkerError("saved state: invalid text") from None
    return parse_issues(raw, "saved state")


def write_state(path, issues):
    temporary_path = None
    try:
        with NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as stream:
            temporary_path = Path(stream.name)
            json.dump(list(issues.values()), stream)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_path, path)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def log_event(path, **fields):
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps({"at": datetime.now(timezone.utc).isoformat(), **fields}) + "\n")


def detect(automation=AUTOMATION, *, persist_candidates=None):
    state_dir = automation / "state"
    log_path = automation / "logs" / "issue-detector.jsonl"
    state_dir.mkdir(parents=True, exist_ok=True)
    with (state_dir / "issue-detector.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return None

        log_path.parent.mkdir(parents=True, exist_ok=True)
        state_path = state_dir / "open-issues.json"
        try:
            previous = read_state(state_path)
            current = fetch_issues()
            changes = {"new": [], "updated": [], "unchanged": []}
            for number, issue in sorted(current.items()):
                if number not in previous:
                    changes["new"].append(number)
                elif issue != previous[number]:
                    changes["updated"].append(number)
                else:
                    changes["unchanged"].append(number)

            # Record the observation before advancing the comparison baseline.
            candidates = [
                {"number": number, "updatedAt": current[number]["updatedAt"]}
                for kind in ("new", "updated") for number in changes[kind]
            ]
            log_event(log_path, status="observed", candidates=candidates, **changes)
            if persist_candidates is not None and candidates:
                persist_candidates(candidates)
            write_state(state_path, current)
        except (OSError, WorkerError) as exc:
            reason = str(exc) if isinstance(exc, WorkerError) else "local file operation failed"
            try:
                log_event(log_path, status="failed", reason=reason)
            except OSError:
                raise WorkerError(f"{reason}; could not write log") from None
            raise WorkerError(reason) from None
    return changes


def main(argv=None):
    argparse.ArgumentParser(description=__doc__).parse_args(argv)
    try:
        changes = detect()
    except (OSError, WorkerError) as exc:
        reason = str(exc) if isinstance(exc, WorkerError) else "local file operation failed"
        print(f"Issue detection failed: {reason}", file=sys.stderr)
        return 1
    if changes is None:
        print("Issue detection skipped: another run holds the lock")
    else:
        print(json.dumps(changes))
    return 0


if __name__ == "__main__":
    sys.exit(main())
