# Foreign interfaces and unsafe code

Use a maintained safe wrapper when it meets the contract. If a required foreign interface has no suitable safe wrapper, record the [exception](deviations.md) in an ADR. Name the binding package, why it is needed, and who reviews its safety contract. A benchmark or a passing Miri run does not establish soundness.

## Isolate the boundary

- Put raw bindings and generated glue in an isolated `*-ffi` package. Keep application callers on a safe Rust API. Use a local wrapper to own each foreign resource.
- Ordinary members inherit `unsafe_code = "forbid"`. Cargo cannot combine inherited lints with member overrides. Only the approved binding package declares its own lint tables instead. Preserve every other workspace lint, set `unsafe_code = "deny"` and `unsafe_op_in_unsafe_fn = "deny"`, and allow `unsafe_code` only on the binding items or module that require it.
- Document caller obligations under `# Safety` on each public unsafe function. Put `// SAFETY:` at each unsafe block or implementation explaining how this code satisfies those obligations. Review the generator, inputs and regenerated diff for generated bindings.

## Define and test the contract

- Specify ABI, representation, length units, alignment, valid values and nullability. State who allocates, borrows and frees each resource, with which allocator, and on which thread. Tie borrowed views to the owner's lifetime.
- Stop callbacks and wait for in-flight calls before freeing their context. Check thread affinity before sharing a handle. Translate failures at the boundary. Keep Rust panics and foreign exceptions from unwinding through a non-unwinding ABI.
- Run Miri on the Rust-side wrapper tests with a stand-in for unsupported foreign calls. Exercise the real library on supported targets, including error paths, callback shutdown and repeated create/drop cycles. Report an untested ABI separately from a passing Rust test.
