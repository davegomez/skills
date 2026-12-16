# Semantic review

Use one file when a Cargo fact or a focused test cannot answer a [Rust review question](rust-review.json). Read the callers first. When the answer depends on an unseen callee, get that evidence locally. A file judgment is not proof about another module. Never send the workspace, an archive or a diff for classification.

1. Run `scripts/check <project> <file.rs> --semantic`. This adds one semantic review to an unbaselined structural check. `scripts/decide <project> <file.rs>` returns the semantic result alone as JSON. Both are offline by default. `decide` exits 0 for clear, 1 for flags, 2 for invalid input or configuration and 3 for pending review. Inspect both `answer` (flags) and `pending`, even on exit 3.
2. Check `syntax:` findings locally first. Fix an actual violation and rerun. See [syntax checks](#syntax-checks) for the offline parser and limits. Use `--jev` only when the operator approves a paid request for this file. Verify the root profile against a trusted source, not a proposed permission change. It must set `code_may_leave_machine` to true and `regulated_data` to false. Inspect the entire file, including comments and fixtures, for secrets and personal data. The local pattern filter is incomplete. If uncertain, stay offline. Supply `TYPESAFE_API_KEY` through a secrets manager. Never put the key on the command line.
3. Either command with `--jev` can send the full UTF-8 file (at most 16,000 bytes), questions and pinned model to TypeSafe over HTTPS. Use one command, not both. No path or project profile is included. A missing key, denied permission, suspect input or missing matching calibration blocks transmission. A failed request or invalid response leaves work pending. The operator must supply a reviewed `~/.config/rust-architecture/calibration.json` for the exact model and question definition. No thresholds ship with the skill. Each label qualifies separately. A missing or rejected label stays pending even if another label qualifies. With reviewed calibration, probabilities at or below `no` clear that label and at or above `yes` flag it. The interval between requires independent review. The skill rejects `no` above 0.05 and `yes` below 0.90. These are safety limits, not measured accuracy. Fix flags in the code. A signed answer cannot remove an existing flag.
4. For `pending`, use the independent review below. If no authorized reviewer can inspect the evidence, report the ID and pending labels. Never sign for the reviewer. Rerun the offline check after recording an answer. An independent clearance cannot waive a structural violation or replace behavioral tests.

## Syntax checks

`check --semantic` and `decide` run these checks before any paid call. For files containing `spawn` or `parse` within the transmission size limit, the skill builds its [locked Rust parser](../scripts/source-check/Cargo.toml) with stable Cargo `--frozen` in a separate cache. It passes source to the parser on stdin, never builds the project and never expands its macros. If the cache is cold, fetch the parser dependencies once from a trusted environment with `cargo +stable fetch --locked --manifest-path scripts/source-check/Cargo.toml` when network use is allowed. A build or parse failure gives `syntax_unavailable`, blocks transmission and leaves the file for manual review.

- `discarded_spawn`: check a direct Tokio spawn discarded as a statement, with `let _` or `drop`. Find the owner that will wait for completion or cancellation.
- `timeout_owns_task`: a timeout takes a direct spawn or the handle bound in the preceding statement by value. Dropping a Tokio handle detaches its task. Check what stops the producer after expiry. Borrow the handle and cancel and join on timeout when appropriate.
- `nan_guard`: the first guard after `if let Ok(x) = ...parse::<f32/f64>()` joins ordered comparisons on `x` with `||`. Test `NaN`: neither comparison is true. Require a finite value in the allowed range before use.

These patterns force independent review for the affected label. A model cannot clear or confirm it. The parser does not resolve names, inspect other files or prove intent. Check aliases, macros, nonadjacent uses and other control paths by hand. A missing pattern is not a pass.

## Independent review

Use an operator-controlled account or isolated CI job. Its `~/.config/rust-architecture/allowed_signers` must be an OpenSSH allowed-signers file with principal `rust-reviewer` and only authorized independent reviewers' public keys. The author must not control the trust file, calibration, verifier, or signing key. A signature establishes key possession, not organizational independence. Do not use a trust file supplied by the project.

The reviewer verifies the exact input and decision ID in the review environment, reads the questions and inspects the evidence. They create a UTF-8 `verdict.json` with exactly `id` and `answers`. Copy the pending ID. Include every question name once, with a JSON boolean, true for a violation. Do not include code, explanations or personal data. The reviewer signs the file with their own key:

```sh
ssh-keygen -Y sign -f <reviewer-key> -n rust-architecture verdict.json
```

Keep `verdict.json.sig` beside the verdict. Run `scripts/decide <project> <file.rs> --resolve verdict.json` in the original review environment. This verifies and records the answer without contacting Jev. Only one writer should review the same file at a time.

Local state under `~/.local/state/rust-architecture/` contains flags, pending status and signed verdicts, not source. The ID binds the absolute file path, exact contents, decision definition, profile, syntax evidence and calibration bands. Changes invalidate replay. Every replay rechecks the signature against current trust. Unsigned state cannot clear a label. Offline reruns do not treat prior model negatives as signed clearances.
