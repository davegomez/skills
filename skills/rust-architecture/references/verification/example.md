# Rust: retry after acknowledgment

Each operation earns one credit. Check the pure `Ledger::credit` source with [Kani](https://model-checking.github.io/kani/); consider [Verus](https://verus-lang.github.io/verus/guide/) for deductive proofs over supported Rust.

- Start empty. Pass the owned ledger through 3 sequential calls, each acknowledged on return. Choose an arbitrary `[u8; 3]` with IDs `0..=3` (64 traces). Each ID denotes one operation. With a `u8` mask and total, shifts are at most 3 and credits at most 3.
- After each call assert the total rose by 1 iff the ID was absent from the earlier slice, otherwise by 0. Use `#[kani::unwind(4)]` for the 3 iterations; require all [unwinding checks](https://model-checking.github.io/kani/tutorial-loop-unwinding.html) to pass.
- Change `acknowledged |= bit` to `acknowledged = bit`. Two calls miss the fault. Replay `2, 3, 2`: expect 2 credits, not 3. Restore `|=` and rerun.

This excludes longer histories, persistence and concurrent calls. State trusted `unsafe` and FFI contracts separately: checking a safe wrapper doesn't establish foreign behavior.
