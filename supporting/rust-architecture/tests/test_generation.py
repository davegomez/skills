"""Run with python3 -I supporting/rust-architecture/tests/test_generation.py."""

import json
import os
import runpy
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import tomllib

SCRIPTS = Path(__file__).resolve().parents[3] / "skills/rust-architecture/scripts"
PROFILE = {
    "project_name": "stock-room",
    "surfaces": ["server", "cli"],
    "first_feature": "orders",
    "regulated_data": False,
    "code_may_leave_machine": False,
}


class Generation(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name) / "new project"
        self.root.mkdir()
        self.profile = self.root / "rust-architecture.json"
        self.configure()

    def configure(self, **changes):
        self.profile.write_text(json.dumps(PROFILE | changes))

    def run_command(self, *args, ok=True, env=None):
        result = subprocess.run(
            args, cwd=self.root, capture_output=True, text=True, env=env
        )
        if ok:
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn("Traceback", result.stderr)
        return result.stdout

    def scaffold(self, **options):
        self.run_command(SCRIPTS / "scaffold", self.root, **options)

    def feature(self, name, **options):
        self.run_command(SCRIPTS / "new-feature", self.root, name, **options)

    def snapshot(self):
        return {
            str(p.relative_to(self.root)): p.read_bytes() if p.is_file() else None
            for p in self.root.rglob("*")
            if "target" not in p.parts
        }

    def rejected(self, *names):
        before = self.snapshot()
        if names:
            for name in names:
                self.feature(name, ok=False)
                self.assertEqual(before, self.snapshot())
        else:
            self.scaffold(ok=False)
            self.assertEqual(before, self.snapshot())

    def check(self, *packages):
        self.run_command(SCRIPTS / "check", self.root, "--audit")
        self.run_command("cargo", "fmt", "--all", "--check")
        metadata = json.loads(
            self.run_command(
                "cargo", "metadata", "--format-version", "1", "--no-deps", "--locked"
            )
        )
        self.assertEqual({pkg["name"] for pkg in metadata["packages"]}, set(packages))
        for package in packages:
            self.run_command("cargo", "build", "--locked", "-p", package)
        self.run_command(
            "cargo",
            "clippy",
            "--workspace",
            "--locked",
            "--all-targets",
            "--",
            "-Dwarnings",
        )
        self.run_command("cargo", "test", "--workspace", "--locked")

    def test_invalid_profiles_and_occupied_destination(self):
        for invalid in [
            {"project_name": "../escape"},
            {"project_name": 'bad"'},
            {"first_feature": "help"},
            {"first_feature": "a_b"},
            {"surfaces": []},
            {"surfaces": ["cli", "cli"]},
            {"surfaces": ["other"]},
            {"code_may_leave_machine": 1},
            {"regulated_data": "false"},
            {"cli_concurrency": True},
            {"cli_concurrency": -1},
            {"surfaces": ["server"], "cli_concurrency": 2},
            {"store_profile": {}},
            {"project_name": "build"},
            {"surfaces": ["cli"], "zed_tag": "v1.31.0"},
            {"unknown": True},
            {"surfaces": ["desktop"], "zed_tag": "main"},
        ]:
            with self.subTest(invalid=invalid):
                self.configure(**invalid)
                self.rejected()
        for raw in ("[]", "{", "{}", '{"surfaces":[],"surfaces":["cli"]}'):
            self.profile.write_text(raw)
            self.rejected()
        self.configure()
        (self.root / "Cargo.toml").touch()
        self.rejected()
        self.rejected("orders")

    def test_failure_before_publish(self):
        before = self.snapshot()
        cargo = self.root.parent / "cargo"
        cargo.write_text("#!/bin/sh\nexit 1\n")
        cargo.chmod(0o755)
        self.scaffold(
            ok=False, env=os.environ | {"PATH": f"{cargo.parent}:{os.environ['PATH']}"}
        )
        self.assertEqual(before, self.snapshot())

    def test_rollback_on_second_replace(self):
        self.scaffold()
        before = self.snapshot()
        replace = Path.replace

        def fail_second(source, target):
            if source.name == "1":
                raise OSError("injected write failure")
            return replace(source, target)

        add_feature = runpy.run_path(str(SCRIPTS / "generate.py"))["add_feature"]
        with (
            patch.object(Path, "replace", fail_second),
            self.assertRaisesRegex(OSError, "injected"),
        ):
            add_feature(self.root.resolve(), PROFILE, "billing")
        self.assertEqual(before, self.snapshot())

    def test_sync_cli(self):
        self.configure(surfaces=["cli"], cli_concurrency=10)
        self.scaffold()
        self.rejected()
        self.rejected("orders", "bad/name", "Bad", "a_b", "help", "../escape", "con")
        self.feature("account-info")
        self.feature("billing")
        self.feature("a" * 20)
        self.check("stock-room")
        self.assertNotIn("tokio", (self.root / "Cargo.lock").read_text())
        for noun in ["orders", "account-info", "billing"]:
            out = self.run_command(
                "cargo", "run", "--locked", "-q", "--", noun, "status", "--json"
            )
            self.assertEqual(json.loads(out), {"status": "disabled"})
        self.assertEqual(
            self.run_command(
                "cargo", "run", "--locked", "-q", "--", "orders", "status", "--quiet"
            ),
            "",
        )
        self.run_command(
            "cargo", "run", "--locked", "-q", "--", "missing", "status", ok=False
        )

    def test_server(self):
        self.configure(surfaces=["server"])
        self.scaffold()
        self.feature("billing")
        self.check("stock-room")
        self.assertNotIn("clap", (self.root / "Cargo.lock").read_text())

    def test_shared_core_and_async_cli(self):
        facts = {
            key: {"value": "verified", "source": "deployment plan"}
            for key in (
                "writers",
                "disk",
                "unit_of_work",
                "idle_hours",
                "guarantees",
                "budget",
            )
        }
        self.configure(
            store_profile=facts | {"disk": {"value": "durable", "source": " "}}
        )
        self.rejected()
        self.configure(cli_concurrency=11, regulated_data=True, store_profile=facts)
        original = self.profile.read_bytes()
        self.scaffold()
        path = self.root / "apps/cli/src/main.rs"
        text = path.read_text() + "\n// Local customization\n"
        path.write_bytes(text.replace("\n", "\r\n").encode())
        self.feature("account-info")
        self.assertNotIn(b"\n", path.read_bytes().replace(b"\r\n", b""))
        self.assertTrue(path.read_text().endswith("// Local customization\n"))
        self.assertIn("tokio::main", path.read_text())
        self.assertEqual(original, self.profile.read_bytes())
        self.rejected("account-info")
        self.check("stock-room-cli", "stock-room-server", "stock-room-core")
        for surface in ("server", "cli"):
            manifest = tomllib.loads(
                (self.root / f"apps/{surface}/Cargo.toml").read_text()
            )
            self.assertNotIn("gpui", manifest["dependencies"])
            self.assertNotIn(
                "clap" if surface == "server" else "axum", manifest["dependencies"]
            )
        self.assertNotIn("gpui", (self.root / "Cargo.lock").read_text())

    def test_drift_and_symlinks_do_not_partially_register(self):
        self.scaffold()
        path = self.root / "apps/server/src/main.rs"
        source = path.read_text()
        path.write_text("fn main() {}\n")
        self.rejected("billing")
        path.write_text(source + "\n" + source)
        self.rejected("billing")
        external = self.root.parent / "outside.rs"
        external.write_text(source)
        path.unlink()
        path.symlink_to(external)
        self.rejected("billing")
        self.assertEqual(external.read_text(), source)
        path.unlink()
        path.write_text(source)
        self.configure(surfaces=["cli"])
        self.rejected("billing")
        self.configure(project_name="renamed")
        self.rejected("billing")

    @unittest.skipUnless(os.getenv("ZED_TAG"), "set ZED_TAG to test GPUI")
    def test_desktop(self):
        self.configure(surfaces=["desktop"], zed_tag=os.environ["ZED_TAG"])
        self.scaffold()
        self.feature("account-info")
        self.check("stock-room")

    @unittest.skipUnless(os.getenv("ZED_TAG"), "set ZED_TAG to test GPUI")
    def test_desktop_pairs(self):
        for other in ("cli", "server"):
            with self.subTest(other=other):
                self.root = self.root.parent / other
                self.root.mkdir()
                self.profile = self.root / "rust-architecture.json"
                self.configure(
                    surfaces=["desktop", other], zed_tag=os.environ["ZED_TAG"]
                )
                self.scaffold()
                self.feature("billing")
                self.check(
                    "stock-room-core", "stock-room-desktop", f"stock-room-{other}"
                )

    @unittest.skipUnless(os.getenv("ZED_TAG"), "set ZED_TAG to test GPUI")
    def test_all_surfaces(self):
        self.configure(
            surfaces=["desktop", "server", "cli"], zed_tag=os.environ["ZED_TAG"]
        )
        self.scaffold()
        self.run_command("cargo", "fmt", "--all", "--check")
        self.run_command("cargo", "test", "--workspace", "--locked")
        self.configure()
        self.rejected("billing")
        self.configure(
            surfaces=["desktop", "server", "cli"], zed_tag=os.environ["ZED_TAG"]
        )
        self.feature("billing")
        self.feature("a" * 20)
        self.check(
            "stock-room-cli",
            "stock-room-server",
            "stock-room-desktop",
            "stock-room-core",
        )


if __name__ == "__main__":
    unittest.main()
