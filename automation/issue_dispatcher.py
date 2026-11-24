#!/usr/bin/env python3
"""Consume recorded OPEN issue changes and run locally approved analyses once."""
import argparse
from contextlib import closing, contextmanager
from datetime import datetime, timezone
import json
import sqlite3
import sys
from tempfile import TemporaryDirectory

from issue_detector import AUTOMATION
from worker import (
    REPOSITORY, WorkerError, analysis_run_id, analyze_issue, fetch_issue,
    output_path, write_output,
)


APPROVAL_LABEL = "codex-approved"


def version(value):
    if not isinstance(value, str):
        raise ValueError
    date = datetime.fromisoformat(value)
    if date.utcoffset() is None:
        raise ValueError
    return date.astimezone(timezone.utc).isoformat()


def read_allowlist(path):
    try:
        numbers = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(numbers, list) or any(type(n) is not int or n < 1 for n in numbers):
            raise ValueError
        return set(numbers)
    except (ValueError, RecursionError):
        raise WorkerError("invalid local issue allowlist") from None


def read_candidates(path):
    candidates = {}
    try:
        with path.open(encoding="utf-8") as stream:
            for line in stream:
                if not line.endswith("\n"):
                    break  # An append may still be in progress.
                event = json.loads(line)
                if event["status"] != "observed" or "candidates" not in event:
                    continue
                changed = set(event["new"]) | set(event["updated"])
                observed = {}
                for item in event["candidates"]:
                    number = item["number"]
                    if type(number) is not int or not 1 <= number < 2**63 or number in observed:
                        raise ValueError
                    observed[number] = version(item["updatedAt"])
                if observed.keys() != changed:
                    raise ValueError
                for number, updated_at in observed.items():
                    candidates[number, updated_at] = None
    except (KeyError, TypeError, ValueError, OverflowError, RecursionError):
        raise WorkerError("invalid detector log") from None
    return candidates


def check_github(issue, updated_at):
    if issue["state"] != "OPEN":
        return "closed"
    try:
        if version(issue.get("updatedAt")) != updated_at:
            return "version_changed"
        labels = issue["labels"]
        if not isinstance(labels, list) or any(not isinstance(row["name"], str) for row in labels):
            raise ValueError
    except (KeyError, TypeError, ValueError, OverflowError):
        raise WorkerError("gh returned invalid approval metadata") from None
    if not any(row["name"] == APPROVAL_LABEL for row in labels):
        return "label_missing"
    return None


def process(number, updated_at, allowlist, metrics, *, codex_timeout=300, allowlist_path=None):
    if number not in allowlist:
        return "not_allowlisted", None
    with TemporaryDirectory(prefix="third-eye-worker-") as cwd:
        issue = fetch_issue(number, cwd, with_metadata=True)
        reason = check_github(issue, updated_at)
        if reason:
            return reason, None
        if allowlist_path is not None and number not in read_allowlist(allowlist_path):
            return "not_allowlisted", None
        result = output_path("results", analysis_run_id(number) + ".txt")
        analysis = analyze_issue({key: issue[key] for key in ("number", "title", "body")}, cwd,
                                 metrics=metrics, timeout=codex_timeout)
    write_output(result, analysis)
    return "ok", result.name


@contextmanager
def open_ledger(automation):
    state_dir = automation / "state"
    state_dir.mkdir(mode=0o700, exist_ok=True)
    with closing(sqlite3.connect(state_dir / "issue-dispatcher.sqlite3")) as db:
        db.execute("PRAGMA synchronous = FULL")
        db.execute("""
            CREATE TABLE IF NOT EXISTS versions (
                issue INTEGER NOT NULL, updated_at TEXT NOT NULL,
                started_at TEXT NOT NULL, finished_at TEXT,
                status TEXT NOT NULL, detail TEXT, metrics TEXT,
                PRIMARY KEY (issue, updated_at)
            )
        """)
        yield db


def enqueue(automation, rows):
    try:
        with open_ledger(automation) as db, db:
            db.executemany("""
                INSERT INTO versions (issue, updated_at, started_at, status)
                VALUES (?, ?, ?, 'pending')
                ON CONFLICT (issue, updated_at) DO NOTHING
            """, ((row["number"], version(row["updatedAt"]), datetime.now(timezone.utc).isoformat())
                  for row in rows))
    except (sqlite3.Error, OverflowError, ValueError):
        raise WorkerError("could not persist issue candidates") from None


def dispatch(automation=AUTOMATION, *, automatic=False, max_checks=3, codex_timeout=300):
    allowlist_path = automation / "issue-allowlist.json"
    counts = {}
    checks = 0
    invocations = 0
    with open_ledger(automation) as db:
        if automatic:
            candidates = db.execute("""
                SELECT issue, updated_at FROM versions WHERE status = 'pending' ORDER BY rowid
            """).fetchall()
            if not candidates:
                return counts
        else:
            candidates = read_candidates(automation / "logs" / "issue-detector.jsonl")
        allowlist = read_allowlist(allowlist_path)
        for number, updated_at in candidates:
            if automatic and (invocations or checks >= max_checks):
                counts["deferred"] = counts.get("deferred", 0) + 1
                continue
            # A committed claim survives failures and excludes concurrent consumers.
            with db:
                claim = db.execute("""
                    INSERT INTO versions (issue, updated_at, started_at, status)
                    VALUES (?, ?, ?, 'started')
                    ON CONFLICT (issue, updated_at) DO UPDATE
                    SET status = 'started', started_at = excluded.started_at
                    WHERE versions.status = 'pending'
                """, (number, updated_at, datetime.now(timezone.utc).isoformat()))
            if claim.rowcount == 0:
                counts["already_recorded"] = counts.get("already_recorded", 0) + 1
                continue

            metrics = {
                "codex_invocations": 0, "codex_seconds": None,
                "input_tokens": None, "cached_input_tokens": None, "output_tokens": None,
            }
            interrupted = False
            try:
                if automatic:
                    allowlist = read_allowlist(allowlist_path)
                checks += int(number in allowlist)
                status, detail = process(
                    number, updated_at, allowlist, metrics, codex_timeout=codex_timeout,
                    allowlist_path=allowlist_path if automatic else None,
                )
            except WorkerError as exc:
                status, detail = "failed", str(exc)
            except (OSError, UnicodeError):
                status, detail = "failed", "local input or output failed"
            except KeyboardInterrupt:
                interrupted = True
                status, detail = "failed", "interrupted"

            with db:
                db.execute("""
                    UPDATE versions SET status = ?, detail = ?, metrics = ?, finished_at = ?
                    WHERE issue = ? AND updated_at = ?
                """, (status, detail, json.dumps(metrics), datetime.now(timezone.utc).isoformat(),
                      number, updated_at))
            counts[status] = counts.get(status, 0) + 1
            invocations += metrics["codex_invocations"]
            if interrupted:
                break
    return counts


def main(argv=None):
    argparse.ArgumentParser(description=__doc__).parse_args(argv)
    try:
        counts = dispatch()
    except (OSError, sqlite3.Error, WorkerError) as exc:
        reason = str(exc) if isinstance(exc, WorkerError) else "local file or database operation failed"
        print(f"Issue dispatch failed: {reason}", file=sys.stderr)
        return 1
    print(json.dumps({"repository": REPOSITORY, **counts}))
    return int("failed" in counts)


if __name__ == "__main__":
    sys.exit(main())
