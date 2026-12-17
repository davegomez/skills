# Semantic review

Choose one target file when a Cargo fact or a focused test cannot answer a [Rust review question](rust-review.json). Read the callers, callees and tests. Select the smallest set needed to trace the behavior.

1. Check `rust-architecture.json` against a trusted source, not a proposed permission change. With `code_may_leave_machine: true`, `regulated_data: false` and `TYPESAFE_API_KEY` set, semantic review automatically makes a paid Jev request for eligible files without a saved result. Inspect all selected files for secrets and personal data, including comments and fixtures. The filter is incomplete. If uncertain, omit the key and keep the review local. Never put a key on the command line.
2. Run `scripts/check <project> <file.rs> --semantic` for an unbaselined structural check plus semantic review, or `scripts/decide <project> <file.rs>` for semantic JSON alone. Use one command, not both. Add `--context <path.rs>` once per caller, callee or test, up to four. Use regular project-relative UTF-8 Rust files without links. Jev receives only the target, four questions and pinned model. Restricted input or a file over 16,000 bytes blocks transmission.
3. Inspect `syntax:` findings, flags and pending labels. The [decision file](rust-review.json) ships thresholds only for `sensitive_log`. A probability at or below 0.05 clears it. At or above 0.90 it is flagged. Intermediate scores and the other three labels require fallback review. `decide` exits 0 for clear, 1 for flags, 2 for invalid input or configuration and 3 for pending review, even if there are flags. `check` exits 1 for flags or pending work. A semantic clearance cannot waive a structural violation or replace tests.

## Fallback review

Use the current host's subagent capability. No reviewer account, external CLI or signing key is required. The scripts never launch a reviewer. The agent enforces independence. The source label records who answered but does not prove their identity.

1. Take the JSON after `fallback:` from `check`, or the `request` object from `decide` when `escalate` is `fallback`. Keep the decision ID. Do not call Jev again to get the request.
2. Check delegation permission and data policy first. When `local_only` is true, use only an authorized on-device reviewer. An agent running in a local terminal with a cloud model is not local. If no permitted reviewer is available, leave the decision pending and report why.
3. Start a fresh read-only subagent that did not write the code, using the medium tier of your model family. Set its working directory to the project root. Start its prompt with `Invoke the rust-architecture skill before you read or edit code.` Then give it only the request, not the parent conversation, author reasoning or prior findings. The reviewer reads the named files, answers all four questions about the target and returns a JSON array of flagged labels, `[]` for clear or `null` for insufficient evidence. It must not edit files, run project code, delegate or resolve its own review.
4. Submit the exact array with the original target, context and ID, even if it conflicts with Jev or a retained flag. For `null`, report the missing evidence or add the missing context and start a new review. Never reroll an answer. Example for a clear answer:

   ```sh
   scripts/decide /path/to/project src/lib.rs --context tests/cli.rs \
     --resolve "$id" --source fallback --answer '[]'
   ```

5. If accepted, rerun the original check and fix flagged labels. On disagreement, stop and hand off below.

## Disagreement

**Agents:** Report the original ID, flags, pending and disputed labels and the fallback answer to the human operator. Never run `--adjudicate`. An open dispute blocks all contexts for this target path, bytes and decision definition. Legacy disputes without the opposing answer stay blocked.

**Human operator only:** Review both answers and the evidence. Close the dispute with the original ID and a full final array, keeping every uncontested flag from either answer. The CLI checks scope and format, not human identity. The original context need not be reconstructed. Example:

```sh
scripts/decide /path/to/project src/lib.rs --adjudicate "$id" \
  --answer '["raw_input"]' --rationale 'Input reaches parser without validation' \
  --evidence 'tests/cli.rs:42'
```

Use a nonblank rationale and evidence reference, each 1–240 printable characters. Keep secrets, personal data, source and absolute paths out of both. Rerun the check: final flags still block it.

## Local replay

- **Decision ID:** Includes the target path and bytes, definition, context paths and bytes, profile and syntax evidence. `check --semantic` and `decide` replay a final answer or the first successful scores and fallback request, even without a key. An unscored pending review can retry Jev when eligible. Replay, open disputes, `--resolve` and `--adjudicate` never call Jev.
- **Same target and definition:** Jev flags apply immediately, even while other labels are pending. Changing context, profile or syntax evidence permits independent review but cannot remove Jev or accepted flags, even on older pending or clear IDs. A carried flag needs confirmation unless this ID also scored it positive. Dropping a flag disputes it. Human clearance covers older scores and answers; a new positive raises the flag again. Editing the target or definition starts fresh.
- **One local writer:** `~/.local/state/rust-architecture/` holds IDs, labels, scores, both sides of disputes and human dispositions including the two notes, not source, keys or requests. Older scores and accepted answers gain cross-context protection on exact replay. State does not follow a checkout to another machine. A paid retry retires the old unscored request first. On a storage error report any flags shown, restore access to the same state and rerun. Unsaved scores may cost another call.

## Syntax checks

`check --semantic` and `decide` run these checks before any paid call. For targets containing `spawn` or `parse` within the transmission size limit, the skill builds its [locked Rust parser](../scripts/source-check/Cargo.toml) with stable Cargo `--frozen` in a separate cache. It passes source to the parser on stdin, never builds the project and never expands its macros. If the cache is cold, fetch the parser dependencies once from a trusted environment with `cargo +stable fetch --locked --manifest-path scripts/source-check/Cargo.toml` when network use is allowed. A build or parse failure gives `syntax_unavailable`, blocks transmission and leaves the file for local review.

- `discarded_spawn`: check a direct Tokio spawn discarded as a statement, with `let _` or `drop`. Find the owner that will wait for completion or cancellation.
- `timeout_owns_task`: a timeout takes a direct spawn or the handle bound in the preceding statement by value. Dropping a Tokio handle detaches its task. Check what stops the producer after expiry. Borrow the handle and cancel and join on timeout when appropriate.
- `nan_guard`: the first guard after `if let Ok(x) = ...parse::<f32/f64>()` joins ordered comparisons on `x` with `||`. Test `NaN`: neither comparison is true. Require a finite value in the allowed range before use.

These patterns force fallback review for the affected label. Jev cannot clear or confirm it. The parser does not resolve names, inspect other files or prove intent. Check aliases, macros, nonadjacent uses and other control paths by hand. A missing pattern is not a pass.
