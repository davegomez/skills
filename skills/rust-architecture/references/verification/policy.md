# Formal verification

Preflight locally: check the requirement, tools, supported semantics and agreed budget. Get approval before expensive runs, installs, external uploads or scope changes. Respect project data rules even with approval.

## Choose by consequence, highest first

1. **Proof affected:** withdraw the old result. Recheck the artifact and its correspondence to current code. Assess any new risk too.
2. **High consequence or explicit request:** state one falsifiable invariant at the smallest relevant code boundary. Run a focused check if supported within budget.
3. **Ordering alone:** use deterministic and property-based tests. Move to a finite model only if correctness depends on interleavings the tests can't cover.
4. **Routine copy, layout, package ownership or wiring** without an invariant change needs only normal checks, no prover.

Keep compiler checks, tests, accessibility audits, coverage and all other gates. If ordinary tests suffice in 3 or 4, stop here.

## For a focused check

If blocked or inconclusive, record the gap, compensating tests and independent reviewer's decision. Leave unresolved decisions pending.

Derive the property from an approved requirement or decision. State quantifiers, preconditions, postconditions, permitted errors, bounds and exclusions. Separate safety from progress or termination. Have someone other than the proof author review the property, assumptions and source mapping. Never weaken the claim to pass.

Prefer checking the implementation. To select a language-specific method, read the [reducer example](example.md). For a separate model:

- Use [TLA+ with TLC](https://lamport.azurewebsites.net/tla/model-popup.html) for finite protocols or Lean for mathematical lemmas. [Meta's tools](https://github.com/facebookresearch/code-proof) offer Breeze for quick model exploration and Flight for compiler-tested semantics. Check the [covered subset](https://github.com/facebookresearch/code-proof/blob/main/skills/code-proof/semantics/README.md): Swift and Rust semantics are partial. Cert targets C.
- List simplifications and trusted components. Compare model and code on boundary and generated inputs. A proof alone establishes neither user intent nor fidelity to deployed code.

Inject a defect to show the property can fail. Replay witnesses against the implementation; keep confirmed failures as regression tests.

## Report per subject (model or source)

- **Proved under stated assumptions:** complete machine-checked proof under the named semantics.
- **Checked within explicit bounds:** give the actual domain and limits. Neither result proves the production binary.
- **Counterexample:** give the witness. If a model failure doesn't reproduce in code, investigate the mismatch. Report a model counterexample, **inconclusive** for source.
- **Inconclusive:** missing evidence, timeout, unsupported semantics during checking or incomplete proof.
- **Not run:** no attempt, e.g. missing tool or permission. Give the reason.

Record revision or digest, property, assumptions, bounds, pinned tools, command, result, limitations and review evidence. Redact sensitive inputs. Any material change invalidates the result until rechecked.

## Lean example (illustrative)

```lean
def remaining (stock used : Nat) : Nat := stock - used
#eval remaining 3 0  -- 3
theorem untouched : remaining 3 0 = 3 := rfl
theorem bounded : ∀ stock used : Nat, remaining stock used ≤ stock := by
  intro stock used
  exact Nat.sub_le stock used
#print axioms untouched
#print axioms bounded
```

Changing `-` to `+` preserves the example but breaks `bounded` at `(1, 1)`. `Nat` subtraction stops at zero; mathematical `Int` can go negative. Model machine widths, traps and wrapping explicitly. [Audit dependencies](https://lean-lang.org/doc/reference/latest/Axioms/) transitively: reject `sorry`, admitted goals and unapproved axioms, including in imported lemmas.
