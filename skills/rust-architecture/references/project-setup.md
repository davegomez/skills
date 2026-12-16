# Project setup

## Generate a project or feature

Run the scripts from the installed skill directory with Python 3.11+, a POSIX shell and rustup. Use a trusted parent directory outside other Cargo workspaces. Confirm `rustc +stable --version` is current before generating. Cargo may contact registries and Git hosts. Set `CARGO_NET_OFFLINE=true` when network access is restricted. Neither script sends source for model review.

1. **Profile.** Read the project brief and existing `rust-architecture.json`, if any. For existing code, confirm package names and targets with `cargo metadata --format-version 1 --no-deps` and read the composition roots. Ask only for missing facts. Never infer data classification or permission to transmit code from dependencies. Keep secrets and personal data out of the profile. Treat absent transmission permission as local-only.
2. **New project.** Run `scripts/scaffold --help` for the JSON shape. Create a directory containing only `rust-architecture.json`. Record the actual project name, first feature, selected surfaces and both privacy decisions. Include `zed_tag` for desktop after checking [the pinned GPUI API](ui-framework.md). Set `cli_concurrency` for concurrent network calls. Above 10 the generator uses Tokio. For storage, include the [six sourced facts](persistence.md) and select the store separately. Run `scripts/scaffold /path/to/project`. Expect a pinned toolchain, manifests, lockfile and one tested example feature. A single surface gets a package with library and binary targets. Independent surface dependencies get a virtual workspace with `crates/core` and `apps/<surface>`.
3. **Additional feature.** On a generated layout, run `scripts/new-feature /path/to/project account-info`. Use a fresh name. Keep each `// rust-architecture:` marker once on its own line. Run one writer at a time. On a layout mismatch, inspect the diff and reconcile the profile with the project. For a feature on only some surfaces, or a project without these markers, wire it by hand using [feature composition](architecture.md). Never regenerate over existing files.
4. **Implement.** The [templates](../template/) demonstrate one disabled-by-default flag through a port, a fake and a pure rule. Follow it from `<feature> status --json`, `GET /<feature>/status` on loopback port 3000 or the labeled GPUI row. Replace the example behavior and assertions with the requested use case. The profile records storage and privacy decisions. It does not provision a database, implement compliance or configure CI. Finish the applicable checklist below.
5. **Verify.** From the project root run `cargo fmt --all --check`, `cargo build --locked -p <package>` separately for each package, `cargo clippy --workspace --locked --all-targets -- -Dwarnings` and `cargo test --workspace --locked`. Exercise the new entry on every intended surface and run the [applicable gates](testing.md). Report any unverified platform or gate.

## Project setup and toolchain

Pin the toolchain, commit `Cargo.lock`, and gate CI on lint, test, and supply-chain checks from the first commit.

**Toolchain**

1. Install Rust with `rustup`.
2. Add `rust-toolchain.toml` at the project root.
3. Set the app's `rust-version` in `[package]` or inherit it from `[workspace.package]` at the same version.
4. Update the pin in a separate pull request.

```toml
# rust-toolchain.toml
[toolchain]
channel = "1.99.1"
components = ["rustfmt", "clippy", "llvm-tools-preview"]
profile = "minimal"
```

**Warning:** Move the pin to a new Rust release only after you read its final release notes. Release notes list compatibility changes, such as type inference changes, that can break the build.

- Build 32-bit Windows binaries from a 64-bit host.
- Use `CARGO_BUILD_WARNINGS=deny` in CI instead of `RUSTFLAGS=-Dwarnings`. This keeps the build cache valid. It applies to `cargo clippy` too.

**Edition, resolver, and MSRV**

- Use the latest stable edition for all crates.
- Set `resolver = "3"` in the virtual workspace manifest, because a virtual manifest has no edition.
- For apps, set `rust-version` equal to the pinned toolchain. For published libraries, support at least the previous 2 stable versions.
- Each crate sets its own MSRV. Check dependency MSRVs before you upgrade.

**Config and dependency policy**

- Load config in this order: defaults, config file, environment variables, CLI flags. Parse it into typed structs at startup. Stop if it is not valid.
- Commit `Cargo.lock` for every application. Put shared Cargo config at the workspace root. Cargo invoked there ignores member-local `.cargo/config.toml` files.
- Keep Cargo features additive. Specify required features in each consuming package. Test supported feature sets separately, including a minimal build when supported.
- Review `build.rs` and procedural macros as code that runs on the build host. Build untrusted changes in isolation without secrets. Declare generator inputs with `cargo::rerun-if-changed` or `cargo::rerun-if-env-changed`. Write generated output under `OUT_DIR` and handle stale outputs on rebuild.
- Add a dependency only after you check maintenance activity, RustSec history, license, and transitive dependency count.
- When the pinned Cargo supports the dependency cooldown (`registry.global-min-publish-age`), turn it on. The default is 0, so a toolchain upgrade alone does not protect you.

```toml
# .cargo/config.toml (needs Cargo 1.100+)
[registry]
global-min-publish-age = "7 days"
```

- A cooldown keeps a malicious release out of your build when the registry removes it before the cooldown ends.
- Cargo keeps versions that are already in `Cargo.lock`. The cooldown does not apply to `cargo install`, or to git and path dependencies.
- For 1 registry only, set `registries.<name>.min-publish-age`.
- For urgent security fixes, override it for 1 command with `CARGO_RESOLVER_INCOMPATIBLE_PUBLISH_AGE=allow`.

**Supply-chain tools**

| Tool | Purpose |
| --- | --- |
| cargo-deny | Checks licenses, bans, duplicates, sources, and advisories. |
| cargo-audit | Checks `Cargo.lock` and binaries (`cargo audit bin`) against RustSec. |
| cargo-vet | Records human audits. Imports audits from Mozilla, Google, and others. |
| cargo-auditable | Embeds the dependency list in the binary. |
| cargo-cyclonedx | Generates CycloneDX SBOMs. |

Use cargo-vet as the trust tool.

**Lints, formatting, and decision records**

- Define lints in `[lints]` for a standalone package. In a workspace define `[workspace.lints]` and inherit with `[lints] workspace = true` in each member except an approved [binding package](ffi.md).
- When the pinned Cargo supports its own lint table (`[lints.cargo]`), set `unused_dependencies` to `"deny"` in the applicable Cargo lint table. It warns by default.
- Store Architecture Decision Records in `docs/adr/NNNN-title.md`. Write 1 record for each choice in [deviations](deviations.md).

## New project checklist

Complete this checklist for the selected surfaces and [package layout](architecture.md).

**Foundation**

- [ ] Set the latest stable edition. In a virtual workspace set `resolver = "3"`
- [ ] Pin the toolchain to the latest stable Rust release, after you read its release notes
- [ ] Set `unsafe_code = "forbid"` and `clippy::unwrap_used = "deny"`
- [ ] Commit `Cargo.lock`. Set `global-min-publish-age` when the pinned Cargo supports it
- [ ] Add `deny.toml`, initialize `cargo vet`, and add `docs/adr/`

**Core**

- [ ] Separate pure rules from effects in modules or crates. Add ports and fakes for the effects the first feature needs
- [ ] Test the domain rules and any state transitions

**Quality gates**

- [ ] CI runs `cargo fmt --check` and clippy with `CARGO_BUILD_WARNINGS=deny`
- [ ] CI runs `cargo nextest run` and `cargo llvm-cov` with a 90% domain gate
- [ ] CI runs `cargo deny check`, `cargo audit`, and `cargo vet` on Linux, macOS, and Windows

**First feature**

- [ ] Parse all input into domain types at the edge
- [ ] For stored data, add a repository trait, a fake, and 1 live adapter
- [ ] Add 1 HTTP route, 1 CLI subcommand, or 1 GPUI view with `id`, `role`, and a label
- [ ] Test accessibility: `NO_COLOR` and `--json` (CLI), screen reader and keyboard (desktop)

**First release**

- [ ] Build with `cargo auditable`. Generate a CycloneDX SBOM
- [ ] Sign and notarize desktop builds. Write a rollback runbook
- [ ] Tag with SemVer and publish a changelog
