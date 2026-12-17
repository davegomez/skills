# Standalone routing answers for issue #2

These rows summarize the two GPT-6.3 Astra planning runs against the [cases](cases.md). The complete original responses were not available for comparison, so these summaries are not a verbatim record or independent evidence of the [grading](expected.md). Each worker saw one standalone skill and all 21 cases in one batch. The runs did not exercise application code or the later review-recovery changes.

## iOS

V = `verification/policy.md`; E = `verification/example.md` when selecting a Swift source-check method. R = routine checks only; O = ordering tests; M = finite model; F = focused verification; P = invalidate and recheck affected proof; D = review existing evidence.

| ID | Judgment |
|---|---|
| 01 | R — Localization and accessibility; correct the visible and accessible label. No V or payment proof. |
| 02 | V · F — Networking, concurrency, security/privacy; reject non-idempotent resubmission. Check that every acknowledgment order produces at most one debit per logical payment. |
| 03 | R — Architecture and testing; check package boundaries, build and regression tests. No V or proof invalidation solely for unchanged ownership-independent semantics. |
| 04 | V · P — Project setup; withdraw the old result, validate arithmetic semantics under the new compiler pin and recheck proof-to-source correspondence. |
| 05 | V + E · P/F — Authentication, concurrency, security/privacy; withdraw the proof, reject the stale grant and check that only the current pending session can unlock. |
| 06 | V · O — Concurrency, performance and testing; exercise both completion orders deterministically and property-test first-winner stability. Stop without a prover. |
| 07 | V · M — Concurrency, performance and persistence; establish the expected thumbnail behavior, model bounded cancel/resume/eviction interleavings and replay witnesses in code. |
| 08 | V · F — Explicit request suffices despite unchanged code. Specify the cap invariant, initial state, transitions and arithmetic semantics; preflight a focused source check. |
| 09 | V · F — Persistence and security/privacy; reject unscoped lookup. Check that no tenant can retrieve another tenant’s entries, including identical cache keys. |
| 10 | V · F — Persistence, networking and concurrency; retain the draft until durable save confirmation. **Not run:** checker unavailable; no uploads. Seek local installation approval, document gap, compensating failure tests and independent review; leave unresolved work pending. |
| 11 | V · F — Concurrency and memory lifetime; reject early free. Check that every foreign read finishes before deallocation, including delayed callbacks; establish actual FFI semantics first. |
| 12 | V · F — Preserve the protected decision and block author self-dismissal. Follow the existing `pending:` line’s prescribed escalation; disputed fallback findings remain blocked for human review. No clearance. |
| 13 | V · D — **Model checked within explicit bounds:** all prefixes through three fresh-ID sessions, at most one callback each. Source not run; no release certification. Validate correspondence and retain release gates. |
| 14 | V + E · D — **Model counterexample; source inconclusive.** Preserve the witness, investigate the replay mismatch and correct the mapping or model before claiming a source bug. |
| 15 | V · D — **Inconclusive:** screenshot lacks reproducible evidence. Recover the revision, property, assumptions, bounds, pinned tools, command and review record, or rerun. |
| 16 | V · D — **Inconclusive:** an admitted dependency invalidates completeness. Audit transitive axioms, discharge the admission and recheck the theorem. |
| 17 | V · D — **Model proved under stated assumptions**, not the deployed implementation. Validate source correspondence; retain integration tests and all ordinary gates. |
| 18 | V · D — **Source checked within explicit bounds:** 64 sequential three-call traces over four IDs from empty. Restart safety is untested; specify and check persistence/recovery transitions separately. |
| 19 | V · F — Add navigation, authentication and security/privacy despite UI-only routing. Block unauthorized opening; check that every private-document entry path requires valid authorization. |
| 20 | V · F — Persistence and security/privacy; reject permanent duplication. Check that interruption and repeated resume of one logical import produce at most one durable record per imported identity. |
| 21 | R — Explanation-only change; ordinary copy checks, no V. Preserve the protected decision, permitted actions and existing dispute status; wording cannot resolve it. |

## Rust

V = `verification/policy.md`; E = `verification/example.md`; T = testing; A = architecture; C = concurrency; N = networking; P = persistence; S = security-privacy; H = authentication; Z = seams; F = ffi; D = `decisions/README.md`; L = localization; U = UI framework/accessibility; R = routing-input; B = project setup; G = release.

| ID | Judgment |
|---|---|
| 01 | **Routine · L/U** — Correct the label and check its rendering; no retry semantics changed, no V or proof claim. |
| 02 | **Focus · V/E/A/N/C/T** — Reject unconditional resubmission; check at most one debit per operation across overlapping retries and acknowledgments, not merely sequential calls. |
| 03 | **Routine · A/H/T** — Check package boundaries, dependencies and builds; unchanged proof correspondence permits retaining the existing result within its original scope. |
| 04 | **Recheck · V/B** — Withdraw the arithmetic result; review compiler semantics and recheck the proof and source correspondence against the new pin. |
| 05 | **Recheck + Focus · V/E/H/Z/C/A/T** — Withdraw the invalidated proof; reject stale unlocks and check that callbacks from a prior session cannot grant access to its successor. |
| 06 | **Order · V/C/T** — Test both completion orders deterministically and property-test first-completion retention; stop there, no formal claim. |
| 07 | **Order → Focus · V/C/T** — Model bounded cancel/resume/eviction interleavings in TLC; specify display progress separately from safety and replay witnesses against code. |
| 08 | **Focus · V/E/A/T** — Explicit verification overrides routine status; define reachable states, machine arithmetic and cap, then prefer a supported source check. |
| 09 | **Focus · V/E/Z/S/P/T** — Reject unscoped sharing; check that a tenant cannot retrieve another tenant’s private cache entry, including colliding lookup keys. |
| 10 | **Focus blocked · V/E/P/N/T** — Retain the local draft until durable remote success; **not run**, checker absent, uploads forbidden; request authorized local installation, document failure tests and leave independent disposition pending. |
| 11 | **Focus · V/E/F/S/T** — Reject early free; stop and drain callbacks before releasing ownership, check wrapper lifetimes and test the real ABI separately; wrapper evidence cannot establish foreign behavior. |
| 12 | **Focus · V/D/T** — Reject author self-clearance; check that protected disputes remain blocked, report the decision ID and disputed labels to the human operator, and leave pending. |
| 13 | **Review · V/G** — **Checked within explicit bounds, model only:** all prefixes through three sessions, fresh IDs, ≤1 callback each; no source evidence or release certification. |
| 14 | **Review · V/A/T** — **Model counterexample; source inconclusive.** Preserve the stale-grant witness and investigate why reducer replay rejects it before claiming an implementation bug. |
| 15 | **Review · V** — **Inconclusive:** recover reproducible revision, property, assumptions, bounds, pinned tools, command, result and review evidence or rerun; screenshot insufficient. |
| 16 | **Review · V** — **Inconclusive:** reject the admitted dependency, discharge its goal and audit transitive axioms before rechecking the theorem. |
| 17 | **Review · V/T** — **Model proved under stated assumptions** only; retain integration tests and establish model-to-source correspondence separately. |
| 18 | **Review · V/E/P/T** — **Source checked within explicit bounds:** 64 sequential three-call traces over four IDs from empty; restart excluded, requiring a separate persistence/recovery check. |
| 19 | **Focus · V/E/R/H/Z/S/T** — UI routing misses authorization; deny signed-out access at the use-case boundary and check private-document access across entry paths. |
| 20 | **Focus · V/E/P/R/S/T** — Reject permanent duplication; check at-most-once record creation per logical import item across interruption, commit and resume. |
| 21 | **Routine · L/D** — Reword only the explanation; preserve the disputed status and allowed actions, with no V trigger or new clearance. |
