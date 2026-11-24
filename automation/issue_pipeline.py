#!/usr/bin/env python3
"""Poll OPEN issues and analyze pending approved changes after a successful poll."""
import argparse
import fcntl
import json
import sqlite3
import sys

from issue_detector import AUTOMATION, detect
from issue_dispatcher import dispatch, enqueue
from worker import WorkerError


MAX_ISSUE_CHECKS = 3
CODEX_TIMEOUT_SECONDS = 75


def run(automation=AUTOMATION):
    state_dir = automation / "state"
    state_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (state_dir / "issue-pipeline.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return {"status": "pipeline_busy"}

        changes = detect(automation, persist_candidates=lambda rows: enqueue(automation, rows))
        if changes is None:
            return {"status": "detector_busy"}
        counts = dispatch(automation, automatic=True, max_checks=MAX_ISSUE_CHECKS,
                          codex_timeout=CODEX_TIMEOUT_SECONDS)
        return {"status": "completed", "detected": changes, "dispatch": counts}


def main(argv=None):
    argparse.ArgumentParser(description=__doc__).parse_args(argv)
    try:
        result = run()
    except (OSError, sqlite3.Error, WorkerError, ValueError, OverflowError) as exc:
        reason = str(exc) if isinstance(exc, WorkerError) else "invalid data or local operation failed"
        print(f"Issue pipeline failed: {reason}", file=sys.stderr)
        return 1
    print(json.dumps(result))
    return int("failed" in result.get("dispatch", {}))


if __name__ == "__main__":
    sys.exit(main())
