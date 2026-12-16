"""One Rust file, one batch of independent judgments. No model-selected actions."""

import hashlib
import http.client
import json
import os
import re
import subprocess
import tempfile
from functools import cache
from pathlib import Path

from generate import PROFILE, read_profile, require, unique_keys

SPEC = Path(__file__).resolve().parents[1] / "decisions/rust-review.json"
LIMIT = 16000
# House limits, not measured thresholds. Calibration may only narrow the automatic bands.
MAX_CLEAR = 0.05
MIN_FLAG = 0.90
SYNTAX = {
    "nan_guard": "raw_input",
    "timeout_owns_task": "unowned_task",
    "discarded_spawn": "unowned_task",
}
SENSITIVE = re.compile(
    r"-----BEGIN [^\n]*PRIVATE KEY-----|[\w.+-]+@[\w.-]+\.[a-z]{2,}|"
    r'(?:password|passwd|token|secret|api[_-]?key|credential)\w*\s*(?::[^=\n]*)?=[^;\n]*["\']|'
    r"\b(?:bearer|basic)\s+[a-z0-9._~+/=-]{8,}|\b(?:gh[pousr]_|sk[-_]|AKIA|eyJ)[\w.-]{12,}|://[^/\s]+:[^/\s]+@",
    re.I,
)


def child_env():
    return {k: v for k, v in os.environ.items() if k != "TYPESAFE_API_KEY"}


def digest(obj):
    return hashlib.sha256(
        json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def load(path):
    require(
        path.is_file() and not path.is_symlink() and path.stat().st_size <= 65536,
        "expected a small regular JSON file",
    )
    try:
        value = json.loads(path.read_bytes(), object_pairs_hook=unique_keys)
    except (ValueError, UnicodeError) as exc:
        raise ValueError("invalid review JSON") from exc
    require(isinstance(value, dict), "expected a JSON object")
    return value


def definition():
    spec = load(SPEC)
    require(
        spec.get("model") == "jev-1.14.0"
        and set(spec["questions"])
        == {"domain_effect", "sensitive_log", "raw_input", "unowned_task"}
        and all(
            q["type"] == "noul" and q["instructions"]
            for q in spec["questions"].values()
        ),
        "invalid Rust decision definition",
    )
    return spec


def post(body, key):
    # HTTPSConnection never follows redirects. Keep the key out of argv and diagnostics.
    connection = http.client.HTTPSConnection("api.typesafe.ai", timeout=20)
    try:
        connection.request(
            "POST",
            "/v1/systemone",
            json.dumps(body).encode(),
            {"Authorization": "Bearer " + key, "Content-Type": "application/json"},
        )
        response = connection.getresponse()
        require(response.status == 200, "Jev request failed")
        return json.loads(response.read(65536), object_pairs_hook=unique_keys)
    finally:
        connection.close()


def probability(value):
    return type(value) in (int, float) and 0 <= value <= 1


def score(spec, code, key):
    require(
        len(code.encode()) <= LIMIT and not SENSITIVE.search(code), "restricted input"
    )
    require(re.fullmatch(r"[a-zA-Z0-9._~+/=-]+", key), "invalid credential")
    result = post(
        {
            "model": spec["model"],
            "state": {"rust": code},
            "questions": spec["questions"],
        },
        key,
    )
    require(
        isinstance(result, dict) and result.get("model") == spec["model"],
        "unexpected model",
    )
    answers = result["answers"]
    require(
        isinstance(answers, dict) and answers.keys() == spec["questions"].keys(),
        "incomplete response",
    )
    scores = {}
    for name, item in answers.items():
        require(
            isinstance(item, dict)
            and item.get("type") == "noul"
            and probability(item.get("noul")),
            "invalid probability",
        )
        scores[name] = item["noul"]
    return scores


def thresholds(config, spec):
    path = config / "calibration.json"
    if not path.exists():
        return None
    report = load(path)
    if report.get("definition") != digest(spec) or report.get("model") != spec["model"]:
        return None
    bands = report.get("thresholds")
    require(
        isinstance(bands, dict)
        and bands.keys() <= spec["questions"].keys()
        and isinstance(report.get("failures", {}), dict)
        and not set(bands).intersection(report.get("failures", {})),
        "invalid calibration labels",
    )
    for band in bands.values():
        require(
            isinstance(band, dict)
            and probability(band.get("no"))
            and probability(band.get("yes"))
            and band["no"] <= MAX_CLEAR
            and band["yes"] >= MIN_FLAG,
            "invalid calibration",
        )
    return bands


def classify(scores, bands):
    flags = {k for k, p in scores.items() if k in bands and p >= bands[k]["yes"]}
    pending = {
        k
        for k, p in scores.items()
        if k not in bands or bands[k]["no"] < p < bands[k]["yes"]
    }
    return flags, pending


@cache
def build_parser(store):
    # Build once per calibration run, outside any reviewed workspace or project config.
    manifest = Path(__file__).resolve().parent / "source-check/Cargo.toml"
    target = store / "parser"
    require(target.resolve() == target, "untrusted parser cache")
    store.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as cwd:
        subprocess.run(
            [
                "cargo",
                "+stable",
                "build",
                "--frozen",
                "--manifest-path",
                str(manifest),
                "--target-dir",
                str(target),
            ],
            cwd=cwd,
            env=child_env(),
            stdin=subprocess.DEVNULL,
            capture_output=True,
            check=True,
            timeout=90,
        )
    return target / "debug/rust-architecture-source-check"


def syntax_evidence(code, store):
    if len(code.encode()) > LIMIT or ("spawn" not in code and "parse" not in code):
        return {}
    try:
        with tempfile.TemporaryDirectory() as cwd:
            result = subprocess.run(
                [build_parser(store)],
                input=code.encode(),
                env=child_env(),
                cwd=cwd,
                capture_output=True,
                check=True,
                timeout=5,
            )
        evidence = {}
        for finding in result.stdout.decode().splitlines():
            evidence.setdefault(SYNTAX[finding], []).append(finding)
        return evidence
    except (OSError, subprocess.SubprocessError, KeyError, UnicodeError):
        return None


def evaluate(profile, code, spec, bands, jev):
    if not jev:
        return {}, "offline"
    if (
        not profile
        or not profile["code_may_leave_machine"]
        or profile["regulated_data"]
    ):
        return {}, "local_only"
    if len(code.encode()) > LIMIT or SENSITIVE.search(code):
        return {}, "restricted_input"
    key = os.environ.get("TYPESAFE_API_KEY", "")
    if not key:
        return {}, "no_api_key"
    if not bands:
        return {}, "uncalibrated"
    try:
        scores = score(spec, code, key)
    except (
        OSError,
        ValueError,
        KeyError,
        TypeError,
        http.client.HTTPException,
        RecursionError,
    ):
        return {}, "jev_unavailable"
    return scores, "uncertain"


def verify(config, signed, identity, labels, flags):
    trust = config / "allowed_signers"
    require(
        trust.is_file() and not trust.is_symlink(),
        "independent reviewer trust unavailable",
    )
    body = signed["body"].encode()
    try:
        verdict = json.loads(body, object_pairs_hook=unique_keys)
    except ValueError as exc:
        raise ValueError("invalid signed review JSON") from exc
    require(
        isinstance(verdict, dict)
        and verdict.keys() == {"id", "answers"}
        and verdict["id"] == identity,
        "invalid or stale review",
    )
    answers = verdict["answers"]
    require(
        isinstance(answers, dict)
        and answers.keys() == labels
        and all(type(value) is bool for value in answers.values()),
        "answer each label with a boolean",
    )
    yes = {name for name, value in answers.items() if value}
    require(flags <= yes, "cannot drop an existing flag")
    with tempfile.NamedTemporaryFile() as sig:
        sig.write(signed["signature"].encode())
        sig.flush()
        result = subprocess.run(
            [
                "ssh-keygen",
                "-Y",
                "verify",
                "-f",
                str(trust),
                "-I",
                "rust-reviewer",
                "-n",
                "rust-architecture",
                "-s",
                sig.name,
            ],
            input=body,
            env=child_env(),
            capture_output=True,
            timeout=10,
        )
    require(result.returncode == 0, "invalid independent reviewer signature")
    return yes


def save(path, record):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as directory:
        tmp = Path(directory) / "record"
        tmp.write_text(json.dumps(record), encoding="utf-8")
        tmp.chmod(0o600)
        tmp.replace(path)


def decide(root, relative, *, jev=False, resolve=None):
    file = root / relative
    require(
        not relative.is_absolute()
        and ".." not in relative.parts
        and file.suffix == ".rs"
        and file.resolve() == file
        and file.is_file()
        and file.stat().st_nlink == 1,
        "expected a regular project-relative Rust file",
    )
    spec = definition()
    labels = spec["questions"].keys()
    profile = read_profile(root) if (root / PROFILE).exists() else None
    config = Path.home() / ".config/rust-architecture"
    store = Path.home() / ".local/state/rust-architecture"
    for folder in (config, store):
        require(
            folder.resolve() == folder and not folder.is_relative_to(root),
            "review configuration and state must be trusted and outside the project",
        )
    bands = thresholds(config, spec)
    code = file.read_bytes().decode("utf-8")
    evidence = syntax_evidence(code, store)
    identity = digest([str(file), code, spec, profile, bands, evidence])
    path = store / (identity + ".json")
    record = load(path) if path.exists() else {}
    flags = set(record.get("flags", []))
    require(flags <= labels, "invalid saved flags")
    if resolve:
        require(record.get("pending") is True, "no matching pending review")
        signature = Path(str(resolve) + ".sig")
        require(
            all(
                p.is_file() and not p.is_symlink() and p.stat().st_size <= 4096
                for p in (resolve, signature)
            ),
            "expected small regular review and signature files",
        )
        signed = {
            "body": resolve.read_bytes().decode(),
            "signature": signature.read_bytes().decode(),
        }
        accepted = verify(config, signed, identity, labels, flags)
        save(path, {"flags": sorted(accepted), "signed": signed})
        return {
            "id": identity,
            "source": "independent",
            "answer": sorted(accepted),
            "pending": [],
        }
    enabled = {k: v for k, v in (bands or {}).items() if k not in (evidence or {})}
    if "signed" in record:
        try:
            accepted = verify(config, record["signed"], identity, labels, flags)
        except (OSError, ValueError, subprocess.TimeoutExpired, KeyError, TypeError):
            scores, reason = {}, "review_unverified"
        else:
            return {
                "id": identity,
                "source": "independent",
                "answer": sorted(accepted),
                "pending": [],
            }
    elif evidence is None:
        scores, reason = {}, "syntax_unavailable"
    else:
        # Syntax proves a pattern, not intent. Only a signed review can settle that label.
        scores, reason = evaluate(profile, code, spec, enabled, jev)
    pending = set(labels)
    if scores:
        flagged, pending = classify(scores, enabled)
        flags.update(flagged)
    pending.difference_update(flags)
    save(path, record | {"flags": sorted(flags), "pending": bool(pending)})
    result = {
        "id": identity,
        "source": "jev" if scores else "local",
        "evidence": evidence,
        "probabilities": scores,
        "answer": sorted(flags),
        "pending": sorted(pending),
    }
    if pending:
        if (
            evidence
            and pending.intersection(evidence)
            and reason != "review_unverified"
        ):
            reason = "syntax_review"
        result.update(reason=reason, escalate="independent")
    return result
