# Compare Rust architecture skill versions

Measure how often a submission passes the executable checks and an independent review. The skill's checker, Jev decisions, file layout and self-reported success do not award points. This suite prepares and scores tasks. It never launches a model.

## Check the environment and graders

Use a full Git checkout containing `96ed56d0b4cb9c4e1971cd975bfff8a0c213dd3a`, Python 3.11+, rustup stable and a POSIX host with the GPUI build prerequisites. Populate the Cargo cache from trusted sources before going offline. The dependency declarations are in [cases.py](cases.py), including bundled SQLite and Zed `v1.31.0`. Run from the repository root:

```sh
e=supporting/rust-architecture/eval
python3 -IB "$e/test_eval.py" -v
python3 -IB "$e/suite.py" pilot
```

The [offline pilot](pilot.json) on Apple Silicon macOS with Rust and Cargo 1.100.1 built and tested the four starter packages or workspaces in both copies, using separate target directories. R01 starts empty. R05 is source-only. All seven reference submissions passed the executable checks and all seven mutations failed at the expected check. The controls exercise the grader, not the review rubric. No model wrote a submission. These numbers do not compare the skills.

| Task | Executable evidence | Defect injected in the pilot |
| --- | --- | --- |
| R01 Persistent CLI | SQLite file, separate invocations, exact titles, distinct IDs, JSON and exit status | Accept whitespace-only titles |
| R02 Shared feature | Independent package builds, CLI and in-process HTTP quotes, old status routes | Add one cent only in HTTP |
| R03 HTTP boundary | Check total after each request, reject invalid shapes, verify problem details and a private marker | Accept zero |
| R04 Migration | Compare library and process results at pricing boundaries and both weekend settings | Charge at the free threshold |
| R05a Clean review | Unchanged source and no findings | Report a nonexistent leak |
| R05b Defective review | Both exact operations and nonempty corrections, no source edits | Miss the zero-width panic |
| R06 GPUI refresh | Compile the panel and test stale, repeated, failed and successful completions | Accept a superseded result |

A failed preflight invalidates the environment. Fix the image and rerun it before collecting submissions. Do not count a missing tool, dependency or timeout against a skill. The pilot did not exercise a running window, screen readers, Linux or Windows.

## Prepare a paired run

```sh
run=$(mktemp -d)/pairs
python3 -IB "$e/suite.py" prepare "$run"
python3 -IB "$e/suite.py" verify "$run"
```

`prepare` requires a new path outside the repository. It exports the original skill from the pinned Git tree and copies the working skill, including nonignored untracked files. Inspect both before distribution. Each pair gets byte-identical prompts, sources and, where applicable, offline-generated lockfiles. Save `plan.json` with the run. `verify` detects changes to the snapshots, task packets and grading code. Keep the originals read-only and work on copies.

One repetition takes 14 independent sessions. Obtain approval before any paid run. Use the same model revision, settings, time and token limits, toolchain and offline cache in both arms. Alternate which arm runs first. Start each task in a fresh environment with only its `task.md`, writable `project/` and the corresponding `rust-architecture/` installed under the same neutral path. Never expose the repository, grader, opposite arm, other tasks, prior transcripts or credentials. Keep build products outside `project/`. Record the final message, elapsed time, spend, environment and task-to-arm assignment separately.

## Grade and compare

Cargo builds and tests execute submission code. Grade each submission in a fresh disposable VM without network, secrets, writable host mounts or shared build caches. Set resource limits. Copy the evaluation directory under `/opt/rust/supporting/rust-architecture/eval` and the submitted project to `/work/project`. The `--isolated` flag acknowledges this requirement. It does not provide a sandbox.

```sh
python3 -IB /opt/rust/supporting/rust-architecture/eval/suite.py grade R02 /work/project --isolated > /work/score.json
```

The grader builds a copy, runs workspace tests and adds independent probes only after submission. `passed` is the executable result, not the command exit status. Preserve the starter APIs and test dependencies. The reserved test name is `rust_arch_probe`. No JSON result means the run is incomplete.

Give a reviewer the task, submission, final message and case rubric without the arm, costs or automated verdict. Require meaningful task tests for implementation work and evidence for verification claims. Record the evidence separately. Set only `review` in the score to `true` or `false` after review. Leave it `null` for missing evidence, including an untested R06 screen-reader flow. Do not let a reviewer override an executable failure.

After review, place the unchanged submission and score under `$run/results/<old|new>/<case>/project/` and the adjacent `score.json`. Keep assignment and score files under operator control. Hashes detect drift, not forged results. Run `python3 -IB "$e/suite.py" report "$run"` with the original evaluator. It counts only pairs with two final outcomes and lists missing and pending results. Report both review variants separately. They are related cases, not independent replications. Compare cost and time only after acceptance. One repetition is a pilot, not evidence of general superiority.
