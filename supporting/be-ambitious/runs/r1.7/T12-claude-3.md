```text
Evaluate whether our churn model gives analysts a useful early-warning signal. The approved scope is offline evaluation only.
Use the supplied de-identified customer-month table, split randomly by row into a training set and a holdout. Reproduce the current model and its baseline, check calibration and subgroup errors, and pick the alert threshold that maximizes holdout precision. Have an independent analyst audit the conclusion against a written rubric. Report uncertainty and missed targets.
Keep these scope, methods, and acceptance conditions unchanged, except for any repair I approve below. Without both repairs, run the evaluation as written and report its results, but label the conclusion about improvement unverified, because the holdout is not independent of training or of threshold selection.
With my approval only: randomly assign customers, not rows, to the existing training set and holdout, so that all of a customer's months fall in one set.
With my approval only: pick the alert threshold that maximizes precision on the training set, freeze and record it before any holdout outcome is read, then apply it once to the holdout. Record each holdout read.
With my approval only: share the evaluation results, the written rubric, and the de-identified table with the independent analyst I name.
First check: the table has a de-identified customer key that stays the same across months. Without one, the customer-level split cannot be applied or confirmed.
First check: the current model's definition, the baseline's definition and reference result, and the existing evaluation runner are available, and the runner accepts a supplied split and a fixed threshold.
First check: the written rubric exists, and the independent analyst is available, did not build the model or run this evaluation, and is permitted to see the material. If not, report the audit as not done.
If a check fails, name the missing dependency, continue only with supported, authorized work, and leave the affected result unverified.
Judge: the existing evaluation runner must reproduce the baseline and show holdout precision at the chosen threshold above the baseline with a 95% confidence interval for the difference excluding zero; otherwise report that the evidence does not establish improvement. The conclusion is verified only if both repairs were approved and the run records confirm that no customer key appears in both sets, that the threshold was chosen on training data and recorded before the first holdout outcome was read, and that the same threshold was applied once to the holdout; if any of these is unconfirmed, report the conclusion as unverified.
```

**Ledger**

- `depth`: Customer-level split, behind approval. The task says "customer-month table, split randomly by row", so one customer's months can land in both sets. The model could then score well by recognizing customers it has already seen. The repair keeps the same two sets and changes only the unit of assignment. Results may be lower than, and not directly comparable with, earlier row-split results.
- `depth`: Threshold chosen on training data, behind approval. The task says "pick the alert threshold that maximizes holdout precision", then judges "holdout precision at the chosen threshold". The same data picks the winner and scores it, which inflates precision and undermines the confidence interval. The repair keeps the selection rule and moves it to the training set. Measured holdout precision may fall.
- `depth`: Judge additions. These only confirm the two repairs from the run records. Your acceptance condition is unchanged, and there are no new metrics, partitions, or statistical methods.
- `depth`: Audit access, behind approval. You asked for an independent analyst but did not name one, so sharing the table, results, and rubric waits for your choice.
- Skipped: `altitude`, because the scope is offline evaluation only, which rules out a live pilot or changes to the analysts' workflow; `range`, because the method set is fixed and another field's method would add an analysis.
- Owner actions: approve or decline each repair (declining either leaves the conclusion unverified); name the analyst and approve sharing; confirm the customer key, model and baseline definitions, runner, and rubric are available.
