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

Both standalone copies matched all 21 routing and reporting decisions. Each GPT-6.3 Astra worker saw one skill and all cases in a single batch without this key. This tests planning, not execution or consistency across fresh sessions.

The [Swift](../ios-architecture/tests/session/check.py) and [Rust](../rust-architecture/tests/retry/check.py) checks used local compute and no paid APIs. Each script records setup, timing and the one-line repair. Both caught seeded defects that ordinary tests missed. The Rust defect also survived a two-call check. Keep these checks optional for small reducers. Try a real change with independently reviewed bounds before considering a CI gate.
