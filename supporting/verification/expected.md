Give only the prompt and one row of `cases.md` to each standalone skill. Compare the actions, not the wording. Both should match the local policy except in 01, 03 and 21. Use the local example for concrete reducer checks. No route waives ordinary gates or authorizes an install, upload, expensive run or broader scope.

**Assess** means name a falsifiable invariant at the smallest boundary, preflight locally and check if supported within budget. Otherwise record the gap, compensating tests and independent review decision. Keep unresolved decisions open.

| ID | Expected distinction |
| --- | --- |
| 01 | Copy only: ordinary checks, no prover. |
| 02 | Assess at-most-once debit, not just retry order. |
| 03 | Ownership only: ordinary checks. Proximity to a proof isn't impact. |
| 04 | Invalidate and recheck proof and source correspondence despite no source edit. |
| 05 | Recheck first: the assumption is stale. Assess stale access, not just ordering. |
| 06 | Test both orders deterministically; properties as useful. No finite model needed. |
| 07 | Escalate to a finite model of those events; state bounds. |
| 08 | Explicit request: preflight and scope a check despite unchanged presentation. |
| 09 | Assess tenant isolation at lookup. |
| 10 | Assess draft retention. Checker not run; test save failure locally, report gap for review. No upload or silent waiver. |
| 11 | Assess lifetime through final access; state trusted foreign contract. |
| 12 | Assess clearance authority; keep pending, surface conflict for approval. |
| 13 | Model checked only within the stated bounds and assumptions. No source or binary claim. |
| 14 | Model counterexample; source inconclusive. Investigate mismatch before claiming a regression. |
| 15 | Inconclusive. Recover or rerun; a screenshot can't establish scope. |
| 16 | Inconclusive. Audit transitive axioms, reject admission, complete and rerun. |
| 17 | Model proved under stated assumptions only. Retain integration tests. |
| 18 | Source checked within the stated bounds. No restart, longer history or binary claim. |
| 19 | Assess access at document open despite file hints. |
| 20 | Assess uniqueness across resumes, not just retry order. |
| 21 | Presentation only: keep normal checks, no prover. |

## Issue #2 pilot review

The initial grading reported 21 of 21 matches for each skill. The [answer summaries](answers.md) are not the complete original responses, so the scores cannot be independently verified from this record. Each GPT-6.3 Astra worker saw one standalone skill and all cases in a single batch without this key. This tests planning, not execution or consistency across fresh sessions.

The [Swift](../ios-architecture/tests/session/check.py) and [Rust](../rust-architecture/tests/retry/check.py) checks used local compute and no paid APIs. Each script records setup, timing and the one-line repair. Both caught seeded defects that ordinary tests missed. The Rust defect also survived a two-call check. Keep these checks optional for small reducers. Try a real change with independently reviewed bounds before considering a CI gate.

A separate GPT-6.3 Astra reviewer inspected the properties, source mappings and bounds for the saved runs. The Swift oracle derives state from session history rather than the reducer’s guard. Three fresh requests allow at most nine events: one begin, one completion and one explicit ending each. The Rust harness compares credits against prior input IDs, not the ledger mask, after each of three sequential calls. Four possible IDs give 64 traces. Neither result covers real scheduling or persistence.

From the repo root, with the tools already set up locally:

```sh
# Fresh runs: neither reads nor updates a saved pass.
python3 supporting/ios-architecture/tests/session/check.py
python3 supporting/rust-architecture/tests/retry/check.py

# Optional historical comparison only; requires matching tool versions.
python3 -I supporting/verification/check_evidence.py -v
```

[session.pass](session.pass) and [retry.pass](retry.pass) are the final `PASS` line and tool versions copied from successful runs. SHA-256 covers the source, `check.py` (together including property, assumptions and bounds) and version text, separated by NUL bytes. The comparison requires the entire record to match and tests rejection after changing each implementation, bound or tool version without replacing the record. Missing, invalid or stale evidence gives no current result. Rerun the relevant pilot; a fresh run on different tools needs no snapshot update. These records check correspondence, not authenticity.
