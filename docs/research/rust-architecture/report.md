# Rust architecture: what the shared outline missed

The original Rust skill inherited the shape of the iOS guide. The repository shows the same editorial structure, not who chose it or why. The most consequential gaps were package and dependency boundaries, ownership across tasks and foreign interfaces, and what Cargo actually checks. A different file count is not a quality target.

## Where the 18 references came from

Baseline: `96ed56d0b4cb9c4e1971cd975bfff8a0c213dd3a`, Rust skill tree `1d9f55e8c99f31376d372070690834bf41d1b09f`. The iOS skill and archive landed in `e64cd23` and `53ca13e`, the Rust versions in `1ed9e92` and `d808565`. The iOS generator and checker came later, in `96f1ac2` and `b1aa897`.

Compare the [iOS guide](../../../supporting/ios-architecture/source/native_ios_application_architecture_guide.md) and [Rust guide](../../../supporting/rust-architecture/source/rust-application-architecture-guide.md). Both number the same broad concerns from 1 through 22. Both [iOS](../../../supporting/ios-architecture/README.md) and [Rust](../../../supporting/rust-architecture/README.md) keep 1 and 2 in `SKILL.md`, merge 5 with 6, and fold 21 into 3. Rust's additional section 23 went into the main process. That leaves 18 references in each. No numbered Rust section disappeared to meet the count. The archives alone cannot tell us whether the original Rust author copied iOS.

The split did lose a useful caveat. The [Rust archive, Caveats](../../../supporting/rust-architecture/source/rust-application-architecture-guide.md#caveats) says the server and CLI samples required stubs and were not run. In the baseline, 414 of 958 reference lines were inside code fences, excluding the fences themselves. A long example is not evidence of a working project. Keep the caveat visible until independently buildable templates replace the samples.

The following decisions distinguish upstream behavior from local policy. Local line numbers refer to the baseline under `skills/rust-architecture/references/`.

## A1. Resolve the contradictions

### Package boundaries

`architecture.md:128` prescribed a virtual workspace. `deviations.md:7` used a second binary or roughly 5,000 lines as the trigger. Neither is a Cargo requirement. A [package can own several binaries and a library](https://doc.rust-lang.org/cargo/guide/project-layout.html). [Workspaces](https://doc.rust-lang.org/cargo/reference/workspaces.html) manage packages together and can have a root package or a virtual root. The [Rust Book](https://doc.rust-lang.org/book/ch12-03-improving-error-handling-and-modularity.html#separating-concerns-in-binary-projects) separates library logic from `main`. [ripgrep's manifest](https://github.com/BurntSushi/ripgrep/blob/master/Cargo.toml) combines a root package, explicit targets and workspace members. A path called `crates/core` is not necessarily a library.

Decision: use modules and a thin binary until separate dependency, lint or release boundaries justify packages. Use a virtual root for new multi-package projects. Keep a valid existing root package. Measure domain coverage by domain files for a mixed package. A Cargo dependency graph cannot establish purity between modules of one package.

### Unsafe and FFI

`security-privacy.md:6` permitted an FFI exception while `deviations.md:13` also allowed a fast path after Miri. The [rustc lint levels](https://doc.rust-lang.org/rustc/lints/levels.html#forbid) disallow lowering `forbid` with a source attribute. [Workspace lints](https://doc.rust-lang.org/cargo/reference/workspaces.html#the-lints-table) are opt-in. The local probe below also rejected mixing inheritance with package overrides. [Miri](https://github.com/rust-lang/miri#readme) checks particular executions, not soundness. The [Rustonomicon](https://doc.rust-lang.org/nomicon/ffi.html) documents callback lifetime and ABI unwinding obligations. The [2024 Edition Guide](https://doc.rust-lang.org/edition-guide/rust-2024/unsafe-op-in-unsafe-fn.html) separates unsafe calls from the function's contract.

Decision: keep the stricter project policy, not a claim that Rust bans other uses. Require a safe wrapper first. Only an approved binding package replaces inherited lints with its own equivalent table, `unsafe_code = "deny"`, narrowly allowed binding code and `unsafe_op_in_unsafe_fn = "deny"`. Check the rest of the lint table for drift. Review ownership, allocation, thread affinity, callback teardown and error translation. Run Rust-side tests and real ABI tests separately. This is a distinct branch of work, hence [one new reference](../../../skills/rust-architecture/references/ffi.md).

### Feature composition

`architecture.md:252–298` coupled clap and axum but composed only routers. `lifecycle.md:81–115` parsed unrelated top-level verbs, contrary to `routing-input.md:6`. [clap's derive example](https://docs.rs/clap/latest/src/03_04_subcommands_derive/03_04_subcommands.rs.html) dispatches a typed enum. [axum](https://docs.rs/axum/latest/axum/routing/struct.Router.html) combines routers, with [compatible state](https://docs.rs/axum/latest/axum/extract/struct.State.html#combining-stateful-routers).

Decision: share use cases, not a framework registry. Each binary composes its own routes, commands or actions. Check actual reachability and duplicate registration, not the presence of a trait. A CLI-only change should not add an HTTP dependency.

### Port ownership and dependencies

`architecture.md:92–124,138–144` placed live generators and fakes in the trait package, allowed only core, yet referenced `uuid`. `persistence.md:67–110` also needed `thiserror` and direct access to application types. The [orphan rules](https://doc.rust-lang.org/reference/items/implementations.html#orphan-rules) explain why an adapter implementing an external port for an external driver generally needs a local wrapper. [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/flexibility.html#caller-decides-where-to-copy-and-place-data-c-caller-control) distinguish borrowing from ownership. The [Rust Reference](https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility) explains why a dispatchable async method cannot directly use `async fn` on a trait object.

Decision: put shared contracts, value types in their signatures and typed errors on the inward side. Put live implementations in adapters, fakes in test support and feature-only ports near their consumer. A synchronous CLI need not adopt an executor just to use a repository. A boxed future that retains a borrowed argument must not outlive it. Use `Arc` for shared ownership and `dyn` for runtime dispatch. Neither implies the other.

## Rust-specific gaps beyond the four conflicts

| Decision the baseline left open | Evidence and rule | Regression to exercise |
| --- | --- | --- |
| Can each surface build without the others? | [Cargo features](https://doc.rust-lang.org/cargo/reference/features.html#feature-unification) can be unified across consumers. [Resolver behavior](https://doc.rust-lang.org/cargo/reference/resolver.html#features) depends on target and dependency kind. Build each supported surface and minimal feature set separately. | A sibling enables a feature missing in the CLI's own manifest. The combined build passes but the isolated CLI fails. |
| Which code runs during the build? | [Build scripts](https://doc.rust-lang.org/cargo/reference/build-scripts.html) run on the host and `OUT_DIR` persists. [Procedural macros](https://doc.rust-lang.org/reference/procedural-macros.html) have compiler-level access. Review both without exposing secrets. [Config discovery](https://doc.rust-lang.org/cargo/reference/config.html#hierarchical-structure) depends on working directory. | Change a generator input, rebuild without cleaning, and compare with a clean build from the workspace root. |
| Who owns a task and partial work? | [Tokio spawning](https://tokio.rs/tokio/tutorial/spawning) requires owned or otherwise valid `Send + 'static` state for `tokio::spawn`. Use [bounded channels](https://tokio.rs/tokio/tutorial/channels). [`select!`](https://docs.rs/tokio/latest/tokio/macro.select.html#cancellation-safety) can discard partial I/O progress and started [`spawn_blocking`](https://docs.rs/tokio/latest/tokio/task/fn.spawn_blocking.html) work cannot be aborted. | Stall a consumer, cancel during a partial write and shut down with a blocking operation in progress. Check for duplicate effects and bounded shutdown. |
| What happens after a window closes? | Dropping a [GPUI task](https://github.com/zed-industries/zed/blob/d62d34e7670e83f6972ce583a54530bab66e8d9e/crates/scheduler/src/executor.rs#L433-L440) cancels it at the inspected revision. Dropping a [Tokio handle](https://docs.rs/tokio/latest/tokio/task/struct.JoinHandle.html) detaches. A [weak entity](https://github.com/zed-industries/zed/blob/d62d34e7670e83f6972ce583a54530bab66e8d9e/crates/gpui/src/app/entity_map.rs#L870-L882) can disappear. Recheck the project's pin. | Close the view or issue a second request before the first finishes. A stale response must not update the current view. |
| Does the CLI handle OS input and failed output? | [OS arguments](https://doc.rust-lang.org/std/env/fn.args_os.html) need not be Unicode. [`println!`](https://doc.rust-lang.org/std/macro.println.html#panics) can panic and [`BufWriter`](https://doc.rust-lang.org/std/io/struct.BufWriter.html) ignores flush errors on drop. | Exercise non-UTF-8 paths where supported, early pipe closure and a writer failing on flush. |
| What is visible without explicit log calls? | [`#[instrument]`](https://docs.rs/tracing/latest/tracing/attr.instrument.html) captures arguments by default. Opt in to safe fields at boundaries. | Add a sensitive argument to an instrumented handler. Assert that a synthetic marker never reaches the captured span or error chain. |
| Do published examples run? | [Cargo's documentation tests](https://doc.rust-lang.org/cargo/commands/cargo-test.html#documentation-tests) are distinct from unit tests. Run them explicitly for library targets. | A passing unit test beside a deliberately broken doctest must fail CI. |

## A4. What to take from the iOS checker

Source: requested Rex brief from the Costo iOS session, 2026-12-15. This is the agent's local verification report, not a claim that a fix has shipped. No application code was used. The checker mistook inherited UI tests for unit tests, shared modules for other features, scaled expressions for constants, fixture resources for translations and generated glue for handwritten code. The agent reported paired pass/fail fixtures plus comparisons for moved lines, changed findings and clean checkouts. Known generated diagnostics stayed visible. Protected findings still blocked. Independent clearance of a low-confidence result was unresolved.

Apply the following acceptance criteria before making Rust checks blocking:

1. Use [Cargo metadata](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html) for workspace membership, manifest paths, targets, package IDs, aliases, dependency kinds and platform filters. File-scoped review still needs workspace context. `--no-deps` gives declarations, not `resolve`. Use full metadata for resolved edges and actual builds for feature combinations. Keep [cargo-deny](https://embarkstudios.github.io/cargo-deny/checks/bans/cfg.html) for configured bans. A failed graph lookup is not a clean check.
2. Distinguish a local change, a PR against an explicit base and a full audit. Test a clean CI checkout, a nested project, shifted lines, an edited violation at the same path, duplicates and an invalid base. Preserve existing diagnostics without hiding new ones. Protected findings cannot be excused by the baseline.
3. Pair every detection with a plausible non-violation. Include custom target paths, shared test harnesses, renamed and target-specific dependencies, optional features and generated bindings beside handwritten wrappers. Report known generated findings separately. Neither a filename nor a generated header grants a blanket exemption.
4. Treat pattern matches as routing hints, not proof of behavior. Cargo metadata cannot prove absence of I/O inside a module, correct cancellation, redaction or accessibility. Use focused behavioral tests and explicit review for these.
5. Before A5, test the full pending, independent review, record, replay and invalidation sequence. Include mixed-confidence labels, changed inputs or rule definitions, no credentials and no permission to send code. A legitimate clearance must survive a rerun. An author cannot self-clear a protected finding. With no permitted reviewer the finding remains pending.

## Verification and limits

Local experiments used temporary projects, Cargo and rustc 1.100.1, nextest 0.9.152 and cached dependencies. No application source was sent to a classifier.

- `cargo build -p model --bins --frozen` built two binaries in one package. A renamed dependency declared as both dev and Windows-only normal retained both kinds in `cargo metadata --format-version 1 --frozen` with and without `--no-deps`. Only the full result contained the resolved graph.
- Lowering inherited `forbid` in source failed with E0453. Cargo rejected `lints.workspace = true` plus a local override. A separate binding policy with an item-level allowance compiled.
- `cargo nextest run` passed the unit test while `cargo test --doc` caught the deliberately failing example.
- In a temporary seven-package workspace, `cargo test --workspace --frozen --lib --bins` passed three tests: empty-order rejection, clap tree validation and axum route assembly. `orders list` succeeded, bare `list` returned 2. Independent checks passed for the ports, system adapter, test support and domain packages. This used clap 4.6.7, placeholder value types and stubs for application-specific dependencies. Only the router fragment of the server was tested. These are smoke checks, not a generated project, a database test or a GPUI build.

For A2 and A3 derive layout from the selected surfaces and real dependency boundaries. Ask for missing facts only, keep the store decision separate from permission to transmit source, and preserve existing projects. For A6 freeze the baseline above and grade behavior independently of the checker. Compare identical tasks and verify that both environments can build before measuring success. No model calibration or paid evaluation was run.
