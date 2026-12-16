"""Offline fixture validation by default. --live sends only these synthetic snippets."""

import argparse
import http.client
import importlib
import json
import os
import sys
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[3] / "skills/rust-architecture/scripts")
)
semantic = importlib.import_module("semantic")


def fixtures(spec):
    cases = []
    for filename, splits in [
        ("calibration.json", ("tune", "holdout")),
        ("validation.json", ("validation",)),
    ]:
        path = Path(__file__).with_name(filename)
        if path.is_symlink():
            raise ValueError("expected local fixtures")
        rows = json.loads(
            path.read_text(encoding="utf-8"), object_pairs_hook=semantic.unique_keys
        )
        if not isinstance(rows, list) or any(c["split"] not in splits for c in rows):
            raise ValueError("unexpected calibration split")
        cases.extend(rows)
    labels = spec["questions"].keys()
    ids = set()
    evidence = set()
    for case in cases:
        text = case["rust"]
        if (
            not text.strip()
            or text in evidence
            or case["id"] in ids
            or not isinstance(case["labels"], list)
            or len(set(case["labels"])) != len(case["labels"])
            or not set(case["labels"]) <= labels
            or semantic.SENSITIVE.search(text)
            or len(text.encode()) > semantic.LIMIT
        ):
            raise ValueError("invalid, sensitive or duplicate fixture")
        ids.add(case["id"])
        evidence.add(text)
        signals = semantic.syntax_evidence(
            text, Path.home() / ".local/state/rust-architecture"
        )
        if signals is None:
            raise ValueError("syntax preflight unavailable")
        case["syntax"] = signals
    for split in ("tune", "holdout", "validation"):
        for label in labels:
            truth = [
                label in c["labels"]
                for c in cases
                if c["split"] == split and label not in c["syntax"]
            ]
            if min(truth.count(True), truth.count(False)) < 3:
                raise ValueError(
                    "each split needs at least three examples of each class per label"
                )
    return cases


def report(spec, cases, scores):
    result = {
        "definition": semantic.digest(semantic.question_spec(spec)),
        "model": spec["model"],
        "fixtures": semantic.digest(cases),
        "scores": scores,
    }
    bands = {}
    for label in spec["questions"]:
        tune = [
            (label in c["labels"], scores[c["id"]][label])
            for c in cases
            if c["split"] == "tune" and label not in c["syntax"]
        ]
        # Leave half the distance to the nearest opposing example as a safety margin.
        lowest_positive = min(p for truth, p in tune if truth)
        highest_negative = max(p for truth, p in tune if not truth)
        bands[label] = {
            "no": min(semantic.MAX_CLEAR, lowest_positive / 2),
            "yes": max(semantic.MIN_FLAG, (1 + highest_negative) / 2),
        }
    failures = {}
    deferred = {}
    for split in ("tune", "holdout", "validation"):
        counts = {label: [0, 0] for label in bands}
        for case in cases:
            if case["split"] != split:
                continue
            key = case["id"]
            enabled = {k: v for k, v in bands.items() if k not in case["syntax"]}
            flags, pending = semantic.classify(scores[key], enabled)
            deferred[key] = sorted(pending)
            for label in bands.keys() - pending:
                truth = label in case["labels"]
                if (label in flags) != truth:
                    failures.setdefault(label, []).append(
                        f"{split}/{key}: incorrect automatic answer"
                    )
                else:
                    counts[label][int(truth)] += 1
        for label, correct in counts.items():
            if min(correct) < 3:
                failures.setdefault(label, []).append(
                    f"{split}: fewer than three correct automatic answers in either class"
                )
    result["syntax"] = {c["id"]: c["syntax"] for c in cases if c["syntax"]}
    result["deferred"] = deferred
    result["thresholds"] = {k: v for k, v in bands.items() if k not in failures}
    if failures:
        result["failures"] = failures
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument(
        "--live",
        action="store_true",
        help="one paid API call per fixture, no automatic installation",
    )
    args = parser.parse_args()
    spec = semantic.definition()
    try:
        cases = fixtures(spec)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, RecursionError):
        parser.error(
            "check calibration fixtures and offline parser dependencies, no requests sent"
        )
    if not args.live:
        print(
            f"{len(cases)} synthetic Rust fixtures, {len(spec['questions'])} labels, 0 requests"
        )
        return 0
    key = os.environ.get("TYPESAFE_API_KEY")
    if not key:
        parser.error("TYPESAFE_API_KEY is required for --live")
    try:
        scores = {c["id"]: semantic.score(spec, c["rust"], key) for c in cases}
    except (
        OSError,
        ValueError,
        KeyError,
        TypeError,
        http.client.HTTPException,
        RecursionError,
    ):
        parser.error("calibration failed, no partial report")
    result = report(spec, cases, scores)
    print(json.dumps(result, indent=2, sort_keys=True))
    return 1 if "failures" in result else 0


if __name__ == "__main__":
    sys.exit(main())
