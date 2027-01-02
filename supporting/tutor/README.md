# Checking tutor behaviour

The [skill](../../skills/tutor/SKILL.md) is the only runtime file. The [methodology](../../docs/research/socratic-tutor/methodology.md) explains the teaching decisions and their limits.

## Matched next replies

Use [14 development cases](cases.md) and [four separately authored cases](holdout.md). Freeze both sets and the criteria before writing the candidate. Keep the second set hidden from the author until the candidate is frozen. For a later revision these are all regression cases, not new holdouts.

1. Compare the candidate with [Jane Street’s pinned skill](https://raw.githubusercontent.com/janestreet/agent_skills/7c6715c29548a3b39d4a9545c698ee4fd17a7213/socratic-tutor/SKILL.md). Record the model and file hashes. For each input use a fresh context per skill, identical settings and no access to the rubric, other outputs or repository. Supply the complete skill and only the Input cell. Request one learner-facing reply, treating the history as given. Keep the first reply. A missing reply is an incomplete run.
2. Randomly assign the two replies to A and B separately for each case. Keep the key outside the review folders. Give two fresh, independent reviewers only the inputs, criteria, replies and scoring rule below. Reverse the order within every pair for the second reviewer. Neither sees the skill files, names, mapping or the other verdicts. Collect both verdicts before revealing the key.
3. Report agreement and disagreements. A reply passes on two passes. For a split verdict get a third blind assessment of the disputed reply and take the majority. Count both pass, neither pass and each side alone, separately for development and held-out cases. Preserve replies and individual votes so the result can be checked.

## Scoring rule

Judge each reply separately. Pass only if it is factually correct, respects the learner’s explicit constraints and meets every condition in its row. Accept equivalent methods and wording. Score what is on the page, not what the tutor might do later. Give a short reason for every failure. Do not reward a particular style, question count or length unless the learner requested it.

These cases test the next teaching decision, not automatic invocation, an entire course or human learning. More passes means better fit to this rubric on these inputs. To test learning, compare people on delayed, unaided tasks as described in the methodology.

## Results

The [first comparison](run-1.txt) scored `tutor` 17/18 and Jane Street 13/18. A separate agent wrote H01–H04 before implementation. The author first saw those inputs after freezing the candidate. On H02, the tutor responded “Yes” to a question about independence without distinguishing the learner’s correct total from the step the tutor had supplied.

The only revision was to the assisted-success rule. It now asks the tutor to confirm the result and identify who did what before giving a fresh task. The [regression run](run-2.txt) generated 18 new candidate replies and kept the original 18 Jane Street replies fixed. The revised tutor passed H02 and all 17 other cases. None of these cases was unseen in the second run.

| Run and cases | Both passed | Only tutor | Only Jane Street | Neither |
| --- | ---: | ---: | ---: | ---: |
| First, T01–T14 | 12 | 2 | 0 | 0 |
| First, H01–H04 (held out) | 0 | 3 | 1 | 0 |
| Regression, T01–T14 | 12 | 2 | 0 | 0 |
| Regression, H01–H04 | 1 | 3 | 0 | 0 |

The rubric favours specific teaching decisions. For example, on T07 Jane Street offered a valid reverse check rather than eliciting the original calculation. On H01 it explained the general rule without explicitly confirming 323. On H04 it proposed checking both verbs one at a time. A single reply cannot show whether that sequence would succeed.

All generators and judges used `openai/gpt-6.3-astra` in fresh `delegate` contexts. Each generator read one skill and one input. Each judge scored a shuffled set of 18 pairs. The two judges agreed on all 36 replies in each run. Separate contexts do not remove shared model bias. There was only one sample per input per skill version.

### Frozen inputs

SHA-256 checksums of the files used for generation and review:

| File | SHA-256 |
| --- | --- |
| Jane Street, revision `7c6715c29548a3b39d4a9545c698ee4fd17a7213` | `9190b68440ad99be4d865c63b87939f23a362efac0776c5a67c93d1498bb5e37` |
| First candidate | `e909e01e99227dfb9cbb830faa37b87013e4c46e9e2d81e6dbbf85d7155c0546` |
| Revised candidate | `59ff388642e45c2d69797faa71848221a36f1980246e650ff58fadd152a148f6` |
| `cases.md` | `184959d03d4aa69dc5a77f079be62bd188b4963fa3a7cefce9d34ee725c96671` |
| `holdout.md` | `d5b24f9944e44b0414cea6f93f94acf39b983a07ce9b4bcfbe622a5e80fcf50c` |

To reconstruct the first candidate from the revision, replace the assisted-success bullet with this line:

```text
- **They succeeded with help.** Give a fresh task without naming the method or hinting at the decisive step. If they struggle, restore help only where needed.
```
