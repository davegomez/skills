"""Offline integration tests with real Git and Cargo workspaces."""

import os
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[3] / "skills/rust-architecture/scripts"
ROOT = """[workspace]
resolver = "3"
members = ["crates/*", "apps/*"]
[workspace.package]
edition = "2024"
rust-version = "1.85.0"
[workspace.lints.rust]
unsafe_code = "forbid"
[workspace.lints.clippy]
unwrap_used = "deny"
"""
MEMBER = """[package]
name = "{}"
version = "0.1.0"
edition.workspace = true
rust-version.workspace = true
[lints]
workspace = true
"""
DOMAIN = "crates/orders-domain/Cargo.toml"
EDGE = (
    'driver = { package = "adapter-data", path = "../adapter-data", optional = true }\n'
)
WINDOWS = (
    """[target.'cfg(windows)'.dependencies]
"""
    + EDGE
)


class Review(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name).resolve()
        self.root = self.repo / "nested project"
        self.root.mkdir()
        self.cmd("git", "init", "-q", str(self.repo))
        self.write("Cargo.toml", ROOT)
        self.write("rust-toolchain.toml", '[toolchain]\nchannel="1.85.0"\n')
        self.write(".gitignore", "/target/\n")
        for package in ["orders-domain", "adapter-data", "testing", "core"]:
            self.write(f"crates/{package}/Cargo.toml", MEMBER.format(package))
            self.write(f"crates/{package}/src/lib.rs", "")
        self.write(
            "apps/cli/Cargo.toml",
            MEMBER.format("stock-cli")
            + '[[bin]]\nname="stock"\npath="launch/start.rs"\n',
        )
        self.write("apps/cli/launch/start.rs", "fn main() {}")
        self.lock()

    def write(self, path, text):
        path = self.root / path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def cmd(self, *args, code=0):
        result = subprocess.run(
            args,
            cwd=self.root,
            capture_output=True,
            text=True,
            env=os.environ
            | {"CARGO_NET_OFFLINE": "true", "GIT_CONFIG_GLOBAL": os.devnull},
        )
        out = result.stdout + result.stderr
        self.assertEqual(result.returncode, code, out)
        self.assertNotIn("Traceback", out)
        if code == 2:
            self.assertNotIn("0 violations", out)
        return out

    def lock(self):
        self.cmd("cargo", "+stable", "generate-lockfile", "--offline")

    def commit(self):
        self.cmd("git", "add", ".")
        self.cmd(
            "git",
            "-c",
            "user.name=fixture",
            "-c",
            "user.email=test@example.invalid",
            "commit",
            "-qm",
            "fixture",
        )

    def check(self, *args, code=0):
        return self.cmd(SCRIPTS / "check", self.root, *args, code=code)

    def route(self, *args, code=0):
        return self.cmd(SCRIPTS / "route", self.root, *args, code=code)

    def test_routing_planned_files_custom_targets_and_unsafe_hints(self):
        out = self.route(
            "apps/cli/launch/start.rs", "src/new/auth.rs", "migrations/add.sql"
        )
        for ref in [
            "lifecycle",
            "accessibility",
            "authentication",
            "security-privacy",
            "persistence",
            "testing",
        ]:
            self.assertIn(f"references/{ref}.md", out)
        self.assertNotIn("ffi.md", out)
        self.write("src/glue.rs", '// @generated\nunsafe extern "C" { fn raw(); }')
        self.write("src/api.rs", "// unsafe is only a comment\nfn wrapper() {}")
        out = self.route("--audit")
        self.assertIn("references/ffi.md", out)
        self.assertIn("generated: src/glue.rs", out)
        self.assertNotIn("generated: src/api.rs", out)
        self.assertNotIn("violation", out)
        self.check("--audit")
        self.route("../outside.rs", code=2)
        (self.root / "bad.rs").symlink_to(self.repo / "outside.rs")
        self.route("bad.rs", code=2)

    def test_ordinary_unsafe_policy_is_not_an_ffi_boundary(self):
        out = self.route("Cargo.toml")
        self.assertIn("security-privacy.md", out)
        self.assertNotIn("ffi.md", out)
        self.write("src/abi.rs", "unsafe fn acquire() {}")
        self.assertIn("ffi.md", self.route("src/abi.rs"))

    def test_new_standalone_app_and_profile_before_scaffolding(self):
        self.commit()
        self.root = self.repo / "another app"
        self.root.mkdir()
        self.write(
            "rust-architecture.json",
            """{"project_name":"stock", "first_feature":"orders",
        "surfaces":["cli"], "code_may_leave_machine":false, "regulated_data":true}""",
        )
        self.assertIn("ui-framework.md", self.route("rust-architecture.json"))
        self.write(
            "Cargo.toml",
            """[package]
name="stock"
version="0.1.0"
edition="2024"
rust-version="1.85.0"
[lints.rust]
unsafe_code={level="forbid"}
[lints.clippy]
unwrap_used="deny"
""",
        )
        self.write("src/main.rs", "fn main() {}")
        self.write("rust-toolchain.toml", '[toolchain]\nchannel="1.85.0"\n')
        self.lock()
        self.commit()
        self.assertIn("module isolation", self.check("--pr", "HEAD~1"))
        self.write(
            "Cargo.toml", (self.root / "Cargo.toml").read_text().replace("2024", "2021")
        )
        self.assertIn("edition 2021", self.check("--change", code=1))

    def test_every_reference_has_a_route(self):
        self.write(
            "src/main.rs",
            """use gpui::App; use axum::Router; use tokio::sync;
        fn main() { tracing::info!("hi"); } // jwt migration unsafe feature_flags locale
        """,
        )
        self.write("docs/adr/0001-storage.md", "")
        self.write("release.yml", "")
        self.write("src/db.sql", "")
        out = self.route("--audit")
        for path in (SCRIPTS.parent / "references").glob("*.md"):
            self.assertEqual(out.count(f"references/{path.name}"), 1, path)

    def test_local_changes_clean_staged_untracked_and_deleted(self):
        self.assertIn("references/testing.md", self.route("--change"))
        self.commit()
        self.assertIn("0 files", self.route())
        (self.repo / "unrelated.rs").write_text("unsafe {}")
        self.write("src/new.rs", 'fn f() { tracing::info!("private-marker"); }')
        self.write("src/token.rs", "")
        self.cmd("git", "add", "src/token.rs")
        (self.root / "rust-toolchain.toml").unlink()
        out = self.route("--change")
        self.assertIn("3 files", out)
        self.assertIn("observability-performance.md", out)
        self.assertIn("project-setup.md", out)
        self.assertNotIn("ffi.md", out)
        self.assertNotIn("private-marker", out)
        self.assertIn("toolchain", self.check("--change", code=1))

    def test_declaration_kind_and_resolved_target_identity(self):
        good = (
            MEMBER.format("orders-domain")
            + """[dev-dependencies]
driver = {package="adapter-data",path="../adapter-data"}
harness = {package="testing",path="../testing"}
[build-dependencies]
builder = {package="core",path="../core"}
"""
        )
        self.write(DOMAIN, good)
        self.lock()
        self.check("--audit")
        self.write(DOMAIN, good + WINDOWS)
        self.lock()
        out = self.check("apps/cli/launch/start.rs", code=1)
        for label in [
            "boundary",
            DOMAIN,
            "driver",
            "cfg(windows)",
            "adapter-data",
            "optional",
        ]:
            self.assertIn(label, out)
        self.assertEqual(out.count("violation: boundary"), 1)
        self.write(
            DOMAIN,
            good + '[dependencies]\nharness={package="testing",path="../testing"}\n',
        )
        self.lock()
        self.assertIn("testing", self.check("--audit", code=1))

    def test_domain_randomness_uses_declared_not_unified_features(self):
        for name in ("uuid", "rand"):
            self.write(
                f"crates/{name}/Cargo.toml", MEMBER.format(name) + "[features]\nv4=[]\n"
            )
            self.write(f"crates/{name}/src/lib.rs", "")
        value = 'ids={package="uuid",path="../uuid"}\n'
        generate = 'ids={package="uuid",path="../uuid",features=["v4"]}\n'
        rng = 'random={package="rand",path="../rand"}\n'
        self.write(
            "crates/adapter-data/Cargo.toml",
            MEMBER.format("adapter-data") + "[dependencies]\n" + generate + rng,
        )
        base = MEMBER.format("orders-domain") + "[dependencies]\n"
        self.write(DOMAIN, base + value + "[dev-dependencies]\n" + rng)
        self.lock()
        self.check("--audit")
        self.write(DOMAIN, base + generate + rng)
        self.lock()
        out = self.check("--audit", code=1)
        self.assertEqual(out.count("violation: boundary"), 2)
        self.assertIn("uuid as ids", out)
        self.assertIn("rand as random", out)

    def test_pr_multiset_comparison_and_clean_checkout(self):
        base = MEMBER.format("orders-domain") + WINDOWS
        self.write(DOMAIN, base)
        self.lock()
        self.commit()
        self.assertIn("existing: boundary", self.check("--change"))
        self.write(DOMAIN, "\n\n" + base)
        self.commit()
        self.assertIn("existing: boundary", self.check("--pr", "HEAD~1"))
        self.assertIn("architecture.md", self.route("--pr", "HEAD~1"))
        self.write(DOMAIN, base + WINDOWS.replace("windows", "unix"))
        self.commit()
        out = self.check("--pr", "HEAD~1", code=1)
        self.assertIn("existing: boundary", out)
        self.assertIn("violation: boundary", out)
        self.assertIn("cfg(unix)", out)
        self.write(DOMAIN, base.replace("driver =", "other ="))
        self.lock()
        self.commit()
        self.assertIn("violation: boundary", self.check("--pr", "HEAD~1", code=1))
        self.check("--pr", "unknown", code=2)
        self.route("--pr", "unknown", code=2)
        self.check("--pr", "", code=2)
        self.check("typo.rs", code=2)
        self.assertEqual(self.cmd("git", "status", "--porcelain"), "")

    def test_changed_lint_value_and_invalid_scope(self):
        self.write("Cargo.toml", ROOT.replace('"deny"', '"warn"'))
        self.commit()
        self.write("Cargo.toml", ROOT.replace('"deny"', '"allow"'))
        self.check("--pr", "HEAD", code=2)
        self.assertIn("violation: lint-policy", self.check("--change", code=1))
        self.assertIn("violation: lint-policy", self.check("--audit", code=1))
        self.route("--change", "Cargo.toml", code=2)

    def test_build_target_and_manual_routing(self):
        self.write(
            DOMAIN,
            MEMBER.format("orders-domain").replace(
                "[package]", '[package]\nbuild="tools/emit.rs"'
            ),
        )
        self.write("crates/orders-domain/tools/emit.rs", "fn main() {}")
        out = self.route("crates/orders-domain/tools/emit.rs", "notes.txt")
        self.assertIn("project-setup.md", out)
        self.assertIn("security-privacy.md", out)
        self.assertIn("manual: notes.txt", out)
        self.assertIn("gpui-source", self.cmd(SCRIPTS / "check", "--rules"))

    def test_surface_and_gpui_source_are_independent_rules(self):
        self.write("crates/gpui/Cargo.toml", MEMBER.format("gpui"))
        self.write("crates/gpui/src/lib.rs", "")
        cli = "apps/cli/Cargo.toml"
        original = (self.root / cli).read_text()
        self.write(
            cli,
            original + '[dependencies]\nui={package="gpui",path="../../crates/gpui"}\n',
        )
        self.lock()
        self.commit()
        out = self.check("--change", code=1)
        self.assertIn("existing: boundary", out)
        self.assertIn("violation: gpui-source", out)
        self.write(cli, original)
        self.lock()
        self.check("--audit")

    def test_profile_surface_drift(self):
        self.write(
            "rust-architecture.json",
            """{"project_name":"stock", "first_feature":"orders",
        "surfaces":["server","cli"], "code_may_leave_machine":false, "regulated_data":true}""",
        )
        self.assertIn("profile", self.check("--audit", code=1))

    def test_protected_lint_is_never_baselined(self):
        self.write("Cargo.toml", ROOT.replace("forbid", "allow"))
        self.commit()
        out = self.check("--pr", "HEAD", code=1)
        self.assertIn("violation: unsafe-policy", out)
        self.assertNotIn("existing: unsafe-policy", out)
        self.write(
            "Cargo.toml",
            ROOT.replace('resolver = "3"', 'resolver = "2"')
            .replace("1.85.0", "1.86.0")
            .replace('unwrap_used = "deny"', 'unwrap_used = "warn"'),
        )
        out = self.check("--audit", code=1)
        for rule in ["resolver", "toolchain", "lint-policy"]:
            self.assertIn("violation: " + rule, out)

    def test_ffi_contract_not_granted_by_header(self):
        self.write("crates/bridge-ffi/src/lib.rs", "// @generated\n")
        path = "crates/bridge-ffi/Cargo.toml"
        ffi = (
            MEMBER.format("bridge-ffi").split("[lints]")[0]
            + """[lints.rust]
unsafe_code = "deny"
unsafe_op_in_unsafe_fn = "deny"
[lints.clippy]
unwrap_used = "deny"
"""
        )
        self.write(path, ffi)
        self.lock()
        self.assertIn("review: ffi", self.check("--audit"))
        self.write(path, ffi.replace('unsafe_op_in_unsafe_fn = "deny"', ""))
        self.assertIn("unsafe-policy", self.check("--audit", code=1))
        self.write(path, ffi.replace("bridge-ffi", "ordinary"))
        self.lock()
        self.assertIn("unsafe-policy", self.check("--audit", code=1))

    def test_profile_and_graph_fail_closed(self):
        self.write("rust-architecture.json", '{"code_may_leave_machine":"yes"}')
        self.check("--audit", code=2)
        (self.root / "rust-architecture.json").unlink()
        (self.root / "Cargo.lock").unlink()
        self.check("--audit", code=2)
        self.assertFalse((self.root / "Cargo.lock").exists())
        self.write(DOMAIN, "[invalid")
        self.check("--audit", code=2)
        self.route("--audit", code=2)

    def test_missing_baseline_graph_cannot_clear_a_violation(self):
        (self.root / "Cargo.lock").unlink()
        self.commit()
        self.write(DOMAIN, MEMBER.format("orders-domain") + WINDOWS)
        self.lock()
        self.commit()
        self.check("--pr", "HEAD~1", code=2)


if __name__ == "__main__":
    unittest.main()
