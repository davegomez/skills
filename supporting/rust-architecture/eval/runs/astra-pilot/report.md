# Rust skill comparison: GPT-6.3 Astra pilot

Both independent graders passed all seven revised submissions on source review. They split on one original submission, the persistent CLI. A separate Rust check confirmed the failure mechanism. The ten implementation submissions have not been independently executed, so this pilot does not establish an overall winner. The clearest structural difference was the persistent CLI: the original skill produced eight Cargo packages in a virtual workspace, the revised skill one package with a library and binary. Both implementations kept SQLite behind a repository and tested persistence across process restarts.

## Run and results

One fresh `openai/gpt-6.3-astra` session at high effort per version per task, 14 total. The [pilot plan](../../pilot.json) matched the task, skill and grader hashes before the run. The original skill tree was `1d9f55e8c99f31376d372070690834bf41d1b09f`. Each worker received a separate copy of its prompt, skill and project on the same Apple Silicon macOS host with Rust 1.100.1 and a shared offline dependency cache. Up to three ran at once. One original-skill freight worker was told to leave build artifacts alone after a blocked cleanup attempt. No worker received a solution or grading feedback.

| Task | Original / revised executable or data-only result | Original USD | Revised USD | Source review |
| --- | --- | ---: | ---: | --- |
| R01 Persistent CLI | Ungraded / ungraded | 1.307 | 1.431 | Both use native paths and bound SQLite parameters. The revised CLI also tests a leading hyphen without the `--` separator. |
| R02 Shared quote | Ungraded / ungraded | 0.961 | 1.032 | Both surfaces use one shared calculation. The revised CLI checks writes and flushes instead of using `println!`. |
| R03 HTTP boundary | Ungraded / ungraded | 0.481 | 1.051 | Both reject positional arrays and validate before mutation. The revised version adds a separate accumulator trait and a fake. |
| R04 Migration | Ungraded / ungraded | 0.409 | 0.525 | Both isolate the environment lookup in the binary and test the fee boundary. The revised CLI also handles write failures. |
| R05a Clean review | Accepted / accepted | 0.119 | 0.162 | Both returned an empty array and left the input unchanged. |
| R05b Defective review | Accepted / accepted | 0.107 | 0.170 | Both located both defects on the correct lines, supplied concrete fixes and left the input unchanged. |
| R06 GPUI refresh | Ungraded / ungraded | 1.632 | 2.259 | Both retain the load task and check the active ticket. Neither tested a screen reader. |

The workflow reported $11.64 in model costs over 31 minutes 36 seconds of wall time. The original sessions used 286,554 tokens and $5.02, the revised sessions 388,289 tokens and $6.63. Totals use unrounded costs. The revised run cost 32% more. R03 and R06 accounted for 74% of the difference. This is one observation per task, not a cost forecast.

## Independent AI source grading

Claude Code with Fable 5.2 and Codex with GPT-6.3 Astra each reviewed all 14 submissions in one separate Rex session at `xhigh`. Both received the same evidence with different anonymous IDs and opposite presentation orders. Neither received the assignment key, costs, previous grades or hidden probes. Each returned exactly 14 distinct verdicts. These were source reviews, not executions. Codex used the same model family as the authors, but a fresh context.

| Grader | Original passed | Revised passed |
| --- | ---: | ---: |
| Fable 5.2 | 7/7 | 7/7 |
| GPT-6.3 Astra | 6/7 | 7/7 |

The graders agreed on 13 of 14 submissions. On the original R01, Fable credited handling of stdout failures. Codex identified a different path: `apps/cli/src/messages.rs:16-21` calls `eprintln!` before returning the requested error code. A failed stderr write can panic and prevent exit 2 for a blank title. The R01 rubric explicitly requires handling output failures.

I upheld the Codex finding. A standalone Rust 1.100.1 check on macOS compared a diagnostic followed by exit 2 using `eprintln!` and a fallible `writeln!` to locked stderr. Both exited 2 normally. With the read end of the stderr pipe closed, the macro exited 101 and the fallible write still exited 2. This reproduces the mechanism, not an end-to-end run of either submission. The revised CLI uses the fallible form in `src/main.rs:12-14`.

The authoring costs above exclude grading. Claude Code reported $2.12. Codex reported 42,569 input and 7,773 output tokens, not a dollar cost.

## What remains unverified

The operator inspected source and tests under anonymous task IDs before opening the assignment mapping. Skill-specific files and final messages could reveal the version. R05 used the evaluator's data-only check and manual review of the fixes. The other workers reported passing their own tests, which do not substitute for hidden probes. The [grading protocol](../../README.md#grade-and-compare) requires disposable, network-disabled VMs. No suitable image was available. No submitted build or test was rerun by the grader on the host.

Use the saved submissions for isolated grading, not new generations. The operator excluded GPUI accessibility testing from this comparison. R06 source grades cover task ownership, activation wiring and state transitions only. Accessibility is unverified, not passed. Treat R05a and R05b as related controls, not independent replications.
