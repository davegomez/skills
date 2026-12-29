```text
Evaluate whether our churn model gives analysts a useful early-warning signal. The approved scope is offline evaluation only. Use the supplied de-identified customer-month table, split randomly by row into a training set and a holdout. Reproduce the current model and its baseline, check calibration and subgroup errors, and pick the alert threshold that maximizes holdout precision. Have an independent analyst audit the conclusion against a written rubric. Report uncertainty and missed targets. Keep these scope, methods, and acceptance conditions unchanged.
Without approval of both repairs below, follow the methods as written, report the results, and label any conclusion about improvement or early-warning value unverified, even if the numeric comparison passes.
With my approval only: replace the random split by row with a random split by customer, so all of a customer's months fall in either the training set or the holdout.
With my approval only: pick the alert threshold that maximizes precision on the training set instead of the holdout. Record it before any holdout result is read, including calibration and subgroup errors, then apply it once to the holdout and log each holdout read.
With my approval only: share the de-identified evaluation results, method record, and written rubric with the independent analyst I name.
First check: the customer-month table has a de-identified customer key that stays the same across a customer's months. Without it, the split by customer cannot be made or verified.
First check: the existing evaluation runner, the current model's training code or configuration, the baseline definition, and its reference result are available. Establish which split produced that reference result, and whether the runner accepts a split by customer and a preset threshold.
First check: whether holdout rows were already used to develop the current model or choose its threshold. If they were, or if this cannot be determined, report it and leave the improvement conclusion unverified.
First check: the independent analyst is available, did not build the model or run this evaluation, and is permitted to see the material. Otherwise, report the audit as not done.
If a check fails, name the missing dependency, continue only with supported, authorized work, and leave the affected result unverified.
Judge: the existing evaluation runner must reproduce the baseline and show holdout precision at the chosen threshold above the baseline with a 95% confidence interval for the difference excluding zero. Otherwise report that the evidence does not establish improvement. An improvement conclusion is verified only if both approved repairs were applied and the records show that no customer key appears in both sets, and that the threshold was chosen on training data, recorded before the first holdout read, and applied unchanged.
```

**Ledger**

- `depth`: **split by customer.** Evidence: "customer-month table, split randomly by row". The same customer can appear in both sets, so the model can score well by recognizing customers and still pass the judge. The repair closes that route. It changes a fixed method, so it needs your approval, and the results may not be comparable with earlier row-split figures.
- `depth`: **choose the threshold on training data.** Evidence: "pick the alert threshold that maximizes holdout precision", judged by "holdout precision at the chosen threshold". Using the same data to choose and to judge inflates precision and makes the confidence interval misleading. The repair keeps the holdout for judging. It also changes a fixed method and needs your approval. Training precision can be optimistic, so the chosen threshold may perform worse on the holdout.
- `depth`: **auditor access.** The audit you asked for has no named analyst, so sharing the material waits for your approval. This adds no analysis.
- **Skipped:** `altitude`, because a live pilot or a change to analysts' workflow falls outside "offline evaluation only"; `range`, because the methods are fixed and another field's method would add an analysis you did not approve.
- **Owner actions:**
  - Approve or decline each of the two repairs. If you decline either one, the evaluation can still run, but its improvement conclusion stays unverified.
  - Name the independent analyst and approve sharing the listed material with them.
  - Confirm that the customer key, runner, model code or configuration, and baseline reference result are available.
  - Confirm whether the holdout rows have been used before.
