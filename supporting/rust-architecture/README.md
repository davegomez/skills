# Rust architecture development archive

`skills/rust-architecture` is the source of truth. [`source/rust-application-architecture-guide.md`](source/rust-application-architecture-guide.md) is the original guide, archived on 2026-11-11. Edit the skill, not the archive.

## Add the skill to a Rust project

A skill description does not make sure that an agent invokes the skill every time. Add this line to the `AGENTS.md` file of each Rust project:

```markdown
Rust architecture: invoke the `rust-architecture` skill before you read or edit Rust code, and start every subagent prompt for Rust work with the same instruction.
```

## Test the generators

From the repository root, run `python3 -I supporting/rust-architecture/tests/test_generation.py -v` with Python 3.11+, a POSIX shell, rustup stable, rustfmt and Clippy. Set `ZED_TAG` to a reviewed release such as `v1.31.0` to include GPUI. Install the host's GPUI build prerequisites first. Without the tag the desktop cases are skipped. Set an absolute temporary `CARGO_TARGET_DIR` to reuse builds across test directories. Set `CARGO_NET_OFFLINE=true` only with a populated Cargo cache.

The tests generate temporary projects, build packages separately, run rustfmt, Clippy and Rust tests, execute CLI commands, and check that rejected writes preserve existing files. The server tests exercise the router in-process. Desktop builds do not test a running window or a screen reader. Edit the [installed templates](../../skills/rust-architecture/template/) and [generator](../../skills/rust-architecture/scripts/generate.py), not generated fixtures.

## Test routing and checks

Run `python3 -I supporting/rust-architecture/tests/test_review.py -v`. The fixtures use Git and Cargo with local path dependencies only. They exercise nested projects, custom targets, staged and untracked files, deleted files, clean PR comparisons, protected rules, graph failures and generated code hints. The generator suite also runs `check --audit` on its surface combinations. Keep every new blocking rule paired with a plausible passing case.

## Test semantic decisions and calibrate Jev

Run `python3 -I supporting/rust-architecture/tests/test_decisions.py -v` with OpenSSH `ssh-keygen` supporting `-Y sign` and `-Y verify`. It creates temporary keys and mocks the network. Run `python3 -I supporting/rust-architecture/tests/calibrate.py` to validate the [synthetic fixtures](tests/calibration.json) offline. The [runtime protocol](../../skills/rust-architecture/decisions/README.md) describes consent, trust and signed replay.

The pilot uses [System One](https://docs.typesafe.ai/api/system-one) with four independent [Noul questions](https://docs.typesafe.ai/primitives/noul) in one request, following the [verification cookbook](https://docs.typesafe.ai/cookbooks/verify_llm_outputs). No Swift scores or thresholds are reused. Only `sensitive_log` qualified in revision 2. Its thresholds ship in the [Rust decision file](../../skills/rust-architecture/decisions/rust-review.json).

Revision 2 uses the original 50 tuning cases to fit the limits. The 50 previously scored holdout cases now catch regressions. The [40 new validation cases](tests/validation.json) have 8 positives per label and are separate from both. Never fit limits on either evaluation split. Keep paired variants together. After changing questions in response to validation errors, retain those cases for regression and collect fresh validation evidence. The snippets are not complete crates. Cache the [locked parser dependencies](../../skills/rust-architecture/decisions/README.md#syntax-checks) before running offline tests.

A live run costs one request per fixture. Get fresh approval for the count printed by the offline run. Review the fixture text and inject `TYPESAFE_API_KEY` through a secrets manager. Run `python3 -I supporting/rust-architecture/tests/calibrate.py --live` and capture stdout outside the repository. Each fixture sends only its synthetic Rust text and the same questions as production. Labels and splits stay local. The report records model, definition and fixture hashes, raw probabilities and held-out deferrals.

Fit each label separately. Exclude syntax-forced deferrals from fitting and automatic counts. The clear limit is half the lowest positive tuning score, capped at 0.05. The flag limit is halfway from the highest negative tuning score to 1, floored at 0.90. These are conservative project rules, not TypeSafe defaults. Scores can overlap in the review interval. Any wrong automatic answer or fewer than three correct automatic answers of either class on any split withholds that label only. Inspect `failures`, `syntax` and `deferred` before accepting any of the surviving `thresholds`. Exit 1 means at least one label failed. Exit 2 means incomplete analysis, not a usable report.

A passing sample does not prove production accuracy. After reviewing the report, copy its `definition` into `calibrated_definition` and its qualifying `thresholds` into the decision file. Do not commit the full report. No local installation is needed. The fingerprint covers the model, revision and questions, not the thresholds. A mismatch disables automatic judgments. Repeat calibration after model or question changes. Previous model scores cannot validate revised questions.

## Compare skill versions

Run the [paired evaluation](eval/README.md) to compare the original skill with the current working tree on identical Rust tasks. `python3 -IB supporting/rust-architecture/eval/suite.py pilot` checks the build environment and graders offline. It does not measure model performance.

## Section map

Sections 1, 2, and 23 of the guide are the invariants, the platform baseline, the priority order, and the out-of-bounds step in `SKILL.md`. Each other numbered section is in 1 reference file. The "Caveats" and "Sources" sections are only in the archive.

The reference text is an edit of the guide, not a copy:

- Version numbers are only in the code examples, where they show the format. The baseline line of `SKILL.md` names the latest stable releases, not version numbers. The guide's version columns are gone.
- Dated status, release news, incident reports, and open issue numbers are durable rules, or they are gone.
- Notes that Cargo, the compiler, or the supply-chain gates already report are gone, for example renamed crate features and fixed RustSec advisories.
- The citation markers are gone. Each "section N" reference is a link to its file.
- The [Rust architecture review](../../docs/research/rust-architecture/report.md) explains changes to package boundaries, port examples and surface composition. `ffi.md` adds the binding contract beyond the original section map.
- `persistence.md` selects the store and the PostgreSQL host from a store profile of the project. The guide gives 1 store for each app type. `deviations.md` has the thresholds that change the selection.

| Guide section | Reference file |
| --- | --- |
| 1. Summary | `SKILL.md` |
| 2. Priority order for trade-offs | `SKILL.md` |
| 3. Project setup and toolchain | `project-setup.md` |
| 4. UI framework | `ui-framework.md` |
| 5. Application architecture pattern | `architecture.md` |
| 6. Modularization with a Cargo workspace | `architecture.md` |
| 7. Routing, navigation, and input | `routing-input.md` |
| 8. Networking | `networking.md` |
| 9. Authentication and identity | `authentication.md` |
| 10. Persistence | `persistence.md` |
| 11. Security and privacy | `security-privacy.md` |
| 12. Concurrency and reliability | `concurrency.md` |
| 13. Process lifecycle, background work, and platform integration | `lifecycle.md` |
| 14. Accessibility | `accessibility.md` |
| 15. Localization | `localization.md` |
| 16. Testing | `testing.md` |
| 17. Observability and performance | `observability-performance.md` |
| 18. Cross-cutting seams | `seams.md` |
| 19. Release engineering and distribution | `release.md` |
| 20. Migrating an existing project to Rust | `migration.md` |
| 21. New project checklist | `project-setup.md` |
| 22. Trade-offs and thresholds | `deviations.md` |
| 23. When a tool in this guide does not cover a need | `SKILL.md` |
