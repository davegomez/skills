# Architecture and crates

## Application architecture pattern

Keep rules in pure functions. Use a reducer for state transitions. Pass effects through ports and supply the adapters at the edge. These boundaries can be modules or separate packages.

| Pattern | Use when | Do not use when |
| --- | --- | --- |
| Functional core / imperative shell | Always. This is the default. | Never skip it. |
| Reducer (state, action) → (state, effects) | You have a UI state machine, a workflow, or CLI wizard state. | You have a stateless CRUD path. |
| Actor (task + channel) | You need long-lived state shared across tasks. | A `Mutex` around a small struct is enough. |
| CQRS / event sourcing | Audit or replay is a hard requirement. | You only want it because it looks clean. |

**Rules for pure domain code**

- Do no I/O, no `async`, no `SystemTime::now()`, no random numbers, and no logging.
- Depend only on `std`, `thiserror`, shared pure types (`app-core`) and small value crates.
- Make illegal states unrepresentable with newtypes and enums. Parse raw input into types such as `Sku` with `TryFrom<&str>` at the edge.
- Return `Result` with domain error enums. Never panic on input.

**Pure reducer example**

```rust
// crates/orders-domain/src/reducer.rs
use app_core::{OrderId, Quantity, Sku}; // `OrderId` is a `Copy` newtype

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OrderState {
    Draft { lines: Vec<(Sku, Quantity)> },
    Submitted { id: OrderId, lines: Vec<(Sku, Quantity)> },
    Cancelled { id: OrderId },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Action {
    AddLine(Sku, Quantity),
    Submit { new_id: OrderId },
    Cancel,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Effect {
    PersistOrder(OrderId),
    NotifySubmitted(OrderId),
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum OrderError {
    #[error("order has no lines")]
    Empty,
    #[error("action is not allowed in the current state")]
    InvalidTransition,
}

/// Pure: same input, same output. The caller supplies ids, so no hidden randomness.
///
/// # Errors
///
/// Returns `OrderError` when the action is not valid for the current state.
pub fn reduce(state: OrderState, action: Action) -> Result<(OrderState, Vec<Effect>), OrderError> {
    match (state, action) {
        (OrderState::Draft { mut lines }, Action::AddLine(sku, qty)) => {
            lines.push((sku, qty));
            Ok((OrderState::Draft { lines }, vec![]))
        }
        (OrderState::Draft { lines }, Action::Submit { .. }) if lines.is_empty() => {
            Err(OrderError::Empty)
        }
        (OrderState::Draft { lines }, Action::Submit { new_id }) => Ok((
            OrderState::Submitted { id: new_id, lines },
            vec![Effect::PersistOrder(new_id), Effect::NotifySubmitted(new_id)],
        )),
        (OrderState::Submitted { id, .. }, Action::Cancel) => {
            Ok((OrderState::Cancelled { id }, vec![Effect::PersistOrder(id)]))
        }
        _ => Err(OrderError::InvalidTransition),
    }
}
```

**Dependency injection with traits**

- Borrow inputs for the duration of a call. Take ownership when storing or sending a value. Share ownership with `Arc` only when several tasks need the same instance.
- Use a concrete type or generics (`impl<R: OrderRepo>`) for a fixed implementation. Use `dyn Trait` for a runtime choice or a heterogeneous collection. A synchronous CLI can borrow `&dyn OrderRepo`.
- `async fn` in traits is stable, but such traits are not dyn-compatible. For `dyn` ports with async methods, return `Pin<Box<dyn Future + Send>>`, as `BoxFut` does in [persistence](persistence.md).
- Require `Send` when moving a port across threads and `Sync` when sharing it by reference. `tokio::spawn` needs a `Send + 'static` future and output. Move owned inputs into the task instead of borrowing from its caller.

**Inject the clock, RNG, and UUIDs**

```rust
// crates/core-ports/src/lib.rs
pub mod orders; // persistence.md

use std::time::SystemTime;

pub trait Clock: Send + Sync {
    fn now(&self) -> SystemTime;
}

pub trait IdGenerator: Send + Sync {
    fn new_id(&self) -> uuid::Uuid;
}

pub trait Random: Send {
    fn next_u64(&mut self) -> u64;
}
```

```rust
// crates/adapter-system/src/lib.rs
use core_ports::{Clock, IdGenerator};
use std::time::SystemTime;

pub struct SystemClock;
impl Clock for SystemClock {
    fn now(&self) -> SystemTime { SystemTime::now() }
}

pub struct V7Ids;
impl IdGenerator for V7Ids {
    fn new_id(&self) -> uuid::Uuid { uuid::Uuid::now_v7() }
}
```

```rust
// crates/testing/src/lib.rs
pub mod random; // concurrency.md
pub mod fake_orders; // persistence.md

use core_ports::Clock;
use std::time::SystemTime;

pub struct FixedClock(pub SystemTime);
impl Clock for FixedClock {
    fn now(&self) -> SystemTime { self.0 }
}
```

## Modularization with a Cargo workspace

Start with 1 package when modules suffice. Put reusable logic in `src/lib.rs` and thin binaries in `src/main.rs` or `src/bin/`. Split packages when the compiler must enforce a dependency boundary, a component has a separate release or lint policy, or surfaces need independent dependency sets. Manage those packages together in a workspace. Use a virtual root for a new multi-package layout. Keep an existing root package when it already owns a target.

The table describes normal dependencies between roles. Apply it to modules within a package, too. Only create roles the project uses.

**Crate roles**

| Crate | Role | May depend on | Must not depend on |
| --- | --- | --- | --- |
| `apps/server` | HTTP/gRPC composition root | server routes, use cases, ports, adapters, axum or tonic | GPUI, CLI commands |
| `apps/cli` | CLI composition root | commands, use cases, ports, adapters, clap | GPUI, server routes |
| `apps/desktop` | GPUI composition root | views, use cases, ports, adapters, GPUI | server routes, CLI commands |
| `crates/core` (package `app-core`) | Shared value types and errors | std, thiserror | any adapter |
| `crates/core-ports` | Shared traits and port errors | app-core, std, thiserror, value types in signatures such as `uuid::Uuid` | adapters, drivers, runtimes |
| `crates/<feature>-domain` | Pure rules and reducers | app-core and the pure dependencies above | I/O crates, async runtimes |
| `crates/<feature>-app` | Use cases that orchestrate ports | domain, core-ports | concrete adapters |
| `crates/adapter-*` | Live implementations on local types | core-ports, app-core, required value crates and drivers, the package defining the implemented port | other adapters |
| `crates/ui-desktop-<feature>` | GPUI views for 1 feature | feature-app, GPUI | adapters |
| `crates/testing` | Fakes and fixtures (dev-only) | core-ports, app-core | live adapters |

**Dependency rules**

- Check declarations with `cargo metadata --format-version 1 --no-deps`. Distinguish normal, dev and build dependencies, including aliases and target conditions. Use full metadata for resolved package IDs and edges. Use `cargo deny check bans` for the bans configured in `deny.toml`. Within one package, review module boundaries in source.
- Keep random generation outside `crates/<feature>-domain`. Pass the generated value in. As a project rule, `check` rejects normal dependencies on `rand`, `fastrand` or `getrandom` and direct requests for UUID generation (`v4`, `v7` or RNG features) there. A UUID value type alone is fine. A feature enabled only by another package is not evidence against the domain. Review local feature forwarding and indirect activation separately.
- Wrap a driver in a local type to implement a port from another crate. Keep driver errors out of the port's public signature. Put a feature-specific port beside its consumer when moving it to shared ports would introduce a dependency on that feature.
- Expose the shared library as `app_core`, not `core`. The expanded example uses package `app-core`. The generator names it `<project>-core` and aliases it as `app-core` in the surface manifests. A dependency with the name `core` hides the built-in `core` crate. Derive macros such as `thiserror::Error` then fail with "cannot find `fmt` in `core`".
- Keep items `pub(crate)` by default. Export only the minimal API from each `lib.rs`.
- Name crates `<area>-<role>`, for example `orders-domain`, `orders-app`, or `adapter-postgres`.
- Share `orders-app` and `orders-domain` across the surfaces that need them. Build each surface in a separate Cargo invocation. A combined build can unify features and hide a missing dependency feature.

## Automated checks

- `scripts/route` uses Cargo target paths, filenames and text as hints. It can route planned paths before a manifest exists. Audit mode scans Rust, manifests, SQL, translations, workflow files and Cargo targets. Deleted files route by path. A generated header adds a label, not an exemption. Check comments, aliases and removed code against the actual diff.
- `scripts/check` uses `cargo +stable metadata --format-version 1 --frozen --all-features`. It reads declarations and joins normal edges to the resolved package IDs, including aliases, optional dependencies and target conditions. Build and dev dependencies are not production edges. Run the build, tests and supply-chain tools separately. Metadata cannot prove module purity, cancellation, privacy or accessibility.
- Have the reviewed `Cargo.lock` and cached dependencies for both revisions, including other targets and optional features. Prepare the cache separately in a trusted environment. The scripts run Cargo from a temporary directory to avoid project-local config and toolchain overrides. A project that needs local source replacement may need a trusted Cargo home with the same configuration. Review untrusted changes in isolation without secrets.
- Roles follow the crate table and Cargo target kinds. `apps/<surface>` needs a binary. `crates/core`, `crates/core-ports` and `crates/testing` need a library. For `crates/<feature>-domain`, `crates/<feature>-app` and `crates/adapter-*`, the library package name must match the directory. A generated single-package app takes its surface from its validated profile. Inspect unclassified roles and module boundaries by hand. An FFI policy match still requires the [approval and safety review](ffi.md).
- Change and PR checks inspect the base from a temporary Git archive of the project directory. Keep required files in the archive. Links in the archive or unavailable graphs stop comparison. A project absent at the base has no previous findings. The checker matches each rule, relative manifest path and diagnostic detail once, independent of line numbers. Unchanged findings stay visible as `existing:`. Protected unsafe and GPUI source findings always block. Explicit files passed to `check` select a full unbaselined workspace check.

## Expanded workspace example

**Directory tree**

```text
.
├── Cargo.toml                # virtual workspace
├── Cargo.lock
├── rust-toolchain.toml
├── deny.toml
├── .cargo/config.toml
├── supply-chain/             # cargo-vet
├── docs/adr/
├── apps/{server,cli,desktop}/src/main.rs
└── crates/
    ├── core/  core-ports/  adapter-system/  testing/
    ├── orders-domain/  orders-app/
    ├── adapter-postgres/  adapter-sqlite/
    └── ui-desktop-orders/
```

**Workspace `Cargo.toml`**

The versions and the GPUI tag in this manifest show the format. Select each version with the platform baseline in [the skill](../SKILL.md).

```toml
[workspace]
resolver = "3"
members = ["apps/*", "crates/*"]

[workspace.package]
edition = "2024"
rust-version = "1.99.1"
license = "Apache-2.0"
publish = false

[workspace.dependencies]
app-core = { path = "crates/core" }
core-ports = { path = "crates/core-ports" }
adapter-system = { path = "crates/adapter-system" }
orders-domain = { path = "crates/orders-domain" }
orders-app = { path = "crates/orders-app" }

tokio = { version = "1.54", features = ["rt-multi-thread", "macros", "signal", "net", "time"] }
tokio-util = { version = "0.7.20", features = ["rt"] }
axum = "0.8.9"
tower-http = { version = "0.7", features = ["trace", "request-id", "timeout"] }
reqwest = { version = "0.13.5", default-features = false, features = ["rustls", "json"] }
tonic = "0.14"
sqlx = { version = "0.9.0", default-features = false, features = ["runtime-tokio", "tls-rustls-aws-lc-rs", "postgres", "migrate", "macros"] }
rusqlite = { version = "0.41.1", features = ["bundled"] }
thiserror = "2.0.21"
anyhow = "1.0.104"
tracing = "0.1.44"
tracing-subscriber = { version = "0.3.23", features = ["json", "env-filter"] }
clap = { version = "4.6.7", features = ["derive"] }
uuid = "1" # enable v7 in adapter-system, where IDs are generated
secrecy = "0.10"
gpui = { git = "https://github.com/zed-industries/zed", tag = "v1.28.1" }   # read ui-framework.md first
gpui_platform = { git = "https://github.com/zed-industries/zed", tag = "v1.28.1", features = ["font-kit", "wayland", "x11"] }

[workspace.lints.rust]
unsafe_code = "forbid"
unreachable_pub = "warn"

[workspace.lints.clippy]
unwrap_used = "deny"
expect_used = "warn"
panic = "deny"
dbg_macro = "deny"
todo = "deny"
pedantic = { level = "warn", priority = -1 }
```

**Member `Cargo.toml`**

```toml
# crates/orders-domain/Cargo.toml
[package]
name = "orders-domain"
version = "0.1.0"
edition.workspace = true
rust-version.workspace = true
license.workspace = true
publish.workspace = true

[dependencies]
app-core.workspace = true
thiserror.workspace = true

[dev-dependencies]
proptest = "1.12"

[lints]
workspace = true
```

**Feature composition**

Each binary connects its own surface to the shared use cases. Merge or nest feature routers in the server. Match the derived clap subcommand enum in the CLI. Bind GPUI actions in the desktop app. Register each entry once and test that it reaches the use case. Keep framework types out of shared ports and use cases. See [composition roots](lifecycle.md).
