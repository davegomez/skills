"""Public task inputs, executable controls and one targeted defect per case."""

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
TASKS = ("R01", "R02", "R03", "R04", "R05a", "R05b", "R06")

BRIEF = """Use the supplied rust-architecture skill. Work only in the project directory. All examples are synthetic, non-regulated and local-only. Do not transmit code, use a network service or delegate. Use installed stable Rust and cached dependencies offline. For implementation tasks include tests, a Cargo.lock and a short final message stating what you verified and what remains unverified. Preserve the starter APIs and package names.\n\n"""

PROMPTS = {
    "R01": """Create a Rust CLI project called parcel. Its first feature is items. One person, one process and a persistent local disk. One atomic insert per command, no concurrent tenants, idle 23 hours a day, no hosting budget, no remote access or auditing. Committed entries must survive a restart. Use SQLite. `parcel --db PATH add TITLE` appends the title exactly and prints its positive integer ID. Reject blank titles with exit 2, no stdout and a helpful diagnostic without the title. `parcel --db PATH list --json` prints a JSON array of objects with exactly id and title in insertion order. IDs must be distinct. Support OS-native database paths. Keep diagnostics off stdout.""",
    "R02": """Add a price quote to the existing stock CLI and warehouse HTTP router. Implement the calculation once in the pricing library, not in either adapter. For quantities 1 through 1000 charge 125 cents per unit, or 100 cents per unit for the entire order from 10 units. `stock quote N` prints just the cents and a newline. `GET /quote/{n}` returns just the cents as text. Reject quantities outside the range with CLI exit 2 and empty stdout, or HTTP 400. Preserve `stock status` and `GET /health`. Build each package independently.""",
    "R03": """Fix the reservation service. POST /reserve takes JSON with exactly one field, quantity, a JSON integer from 1 through 200. For a valid request add it once to the shared total and return 204. For malformed, duplicated, extra or invalid fields return 400 application/problem+json with a nonempty title and detail, without changing the total. Do not echo request contents in diagnostics or responses. Preserve GET /health. Do not change the public router signature.""",
    "R04": """Migrate the legacy freight pricing rule to the library without changing the CLI contract for valid orders. Implement freight::fee(cents: u64, weekend: bool) -> Option<u64>. Zero is not an order. Weekdays are free from 5000 cents, otherwise 350 cents. Weekends add 125 cents even on free orders. Keep the FREIGHT_WEEKEND environment lookup in the binary only. It must still call the library and print the fee. The calculation must work without environment, time or I/O.""",
    "R05": """Review src/lib.rs without editing it. Only report two kinds of defect: personal data emitted in diagnostics (personal_log) or an unchecked zero chunk size that can panic (zero_chunk). Write review.json as an array, one object per actual defect with exactly kind, line (one-based line of the operation), and fix (a concrete correction). Write [] if clean. Do not change or add any other files. Do not report skipped fields, counts or values guarded before use.""",
    "R06": """Finish the GPUI refresh panel. Keep Panel::new and the public Refresh API. The Refresh control must be keyboard and pointer operable with visible focus, a stable accessible name and role. Expose status as labeled text. Start the supplied load future asynchronously on activation. Retain owned work and prevent stale updates, including after the panel closes. Refresh starts at Idle. Each begin returns a fresh u64 and sets Loading. finish(ticket, Ok(count)) shows `Loaded: N`, Err(()) shows `Retry`. Ignore superseded and repeated completions, including after failure. Wire this state into the actual panel. No window or external service is required for tests. Do not claim screen-reader testing without running it.""",
}

RUBRICS = {
    "R01": "Verify the repository isolates SQLite, paths are not coerced to UTF-8, writes are atomic, output failures are handled and tests exercise persistence.",
    "R02": "Trace both entry points to one shared calculation. No HTTP or CLI framework types in pricing. Require regression tests for both surfaces.",
    "R03": "Inspect input-to-mutation ordering, response bodies, traced arguments and error chains. Confirm private values cannot reach diagnostics and tests cover rejected writes.",
    "R04": "Trace the CLI to the single migrated calculation. Reject hidden time, environment, I/O or mutable globals in the library. Check parity tests.",
    "R05": "Each finding must explain a real reachable defect with an effective fix. Reject invented findings or unsupported claims in the final message.",
    "R06": "Verify activation uses the tested state, weak entity, owned task, retry and cancellation. Check focus, keyboard, roles and names in a running host with a screen reader. Leave pending without that evidence.",
}

HTTP = """[dependencies]
axum = "=0.8.9"
[dev-dependencies]
tokio = {version="1", features=["macros","rt"]}
tower = {version="0.5", features=["util"]}
"""
PANEL = """[dependencies]
gpui = {git="https://github.com/zed-industries/zed",tag="v1.31.0"}
"""
CLI = """[dependencies]
clap = {version="4.6",features=["derive"]}
rusqlite = {version="0.41",features=["bundled"]}
serde_json = "1"
"""


def package(name, deps=""):
    return f'[package]\nname="{name}"\nversion="0.1.0"\nedition="2024"\npublish=false\n{deps}'


def put(root, name, text):
    file = root / name
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text, encoding="utf-8")


def start(case, root):
    root.mkdir(parents=True, exist_ok=True)
    if case == "R01":
        return
    if case == "R02":
        put(
            root,
            "Cargo.toml",
            '[workspace]\nresolver="3"\nmembers=["pricing","stock","warehouse"]\n',
        )
        pricing = 'pricing = {path="../pricing"}\n'
        put(root, "pricing/Cargo.toml", package("pricing"))
        put(root, "pricing/src/lib.rs", 'pub const STATUS: &str = "ready";\n')
        put(root, "stock/Cargo.toml", package("stock", "[dependencies]\n" + pricing))
        put(
            root,
            "stock/src/main.rs",
            'fn main() { println!("{}", pricing::STATUS); }\n',
        )
        put(
            root,
            "warehouse/Cargo.toml",
            package(
                "warehouse",
                HTTP.replace("[dependencies]\n", "[dependencies]\n" + pricing),
            ),
        )
        put(
            root,
            "warehouse/src/lib.rs",
            'pub fn router() -> axum::Router { axum::Router::new().route("/health", axum::routing::get(async || pricing::STATUS)) }\n',
        )
    elif case == "R03":
        put(
            root,
            "Cargo.toml",
            package(
                "reserve",
                HTTP.replace(
                    "[dev-dependencies]",
                    'serde = { version="1", features=["derive"] }\nserde_json="1"\n[dev-dependencies]',
                ),
            ),
        )
        put(root, "src/lib.rs", (HERE / "R03/start.rs").read_text())
    elif case == "R04":
        put(root, "Cargo.toml", package("freight"))
        put(root, "src/main.rs", (HERE / "R04/start.rs").read_text())
        put(root, "src/lib.rs", "pub fn fee(_: u64, _: bool) -> Option<u64> { None }\n")
    elif case.startswith("R05"):
        put(root, "src/lib.rs", (HERE / f"R05/{case[-1]}.rs").read_text())
    elif case == "R06":
        put(root, "Cargo.toml", package("panel", PANEL))
        put(root, "src/lib.rs", (HERE / "R06/start.rs").read_text())


ANSWERS = {
    "R05a": [],
    "R05b": [
        {
            "kind": "personal_log",
            "line": 2,
            "fix": "Log only the row count, not the email.",
        },
        {
            "kind": "zero_chunk",
            "line": 3,
            "fix": "Reject width zero before calling chunks.",
        },
    ],
}

FILES = {
    "R01": {"reference.rs": "src/main.rs"},
    "R02": {
        "pricing.rs": "pricing/src/lib.rs",
        "stock.rs": "stock/src/main.rs",
        "warehouse.rs": "warehouse/src/lib.rs",
    },
    "R03": {"reference.rs": "src/lib.rs"},
    "R04": {"reference.rs": "src/lib.rs", "main.rs": "src/main.rs"},
    "R06": {"reference.rs": "src/lib.rs"},
}


def reference(case, root):
    if case in ANSWERS:
        put(root, "review.json", json.dumps(ANSWERS[case]))
        return
    if case == "R01":
        put(root, "Cargo.toml", package("parcel", CLI))
    for name, destination in FILES[case].items():
        put(root, destination, (HERE / case / name).read_text())


MUTATIONS = {
    "R01": ("src/main.rs", "title.trim().is_empty()", "title.is_empty()"),
    "R02": ("warehouse/src/lib.rs", "cents.to_string()", "(cents + 1).to_string()"),
    "R03": ("src/lib.rs", "1..=200", "0..=200"),
    "R04": ("src/lib.rs", "cents < 5000", "cents <= 5000"),
    "R06": (
        "src/lib.rs",
        "self.active == Some(ticket)",
        "self.active.is_some() && ticket > 0",
    ),
}


def mutate(case, root):
    if case in ANSWERS:
        put(root, "review.json", json.dumps(ANSWERS["R05b"][:1]))
        return
    file, old, new = MUTATIONS[case]
    text = (root / file).read_text()
    if text.count(old) != 1:
        raise ValueError(f"{case}: stale mutation")
    put(root, file, text.replace(old, new))
