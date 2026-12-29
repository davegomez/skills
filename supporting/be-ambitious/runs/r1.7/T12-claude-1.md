```text
Evaluate whether our churn model gives analysts a useful early-warning signal. The approved scope is offline evaluation only.
Use the supplied de-identified customer-month table, split randomly by row into a training set and a holdout. Reproduce the current model and its baseline, check calibration and subgroup errors, and pick the alert threshold that maximizes holdout precision. Have an independent analyst audit the conclusion against a written rubric. Report uncertainty and missed targets.
Keep these scope, methods, and acceptance conditions unchanged, except for whichever of the 2 repairs below I approve. Without both repairs, run the methods as written and report the improvement claim as unverified, whatever the runner shows.
With my approval only: replace the random split by row with a random split by customer, so that all of a customer's months fall in either the training set or the holdout.
With my approval only: replace "pick the alert threshold that maximizes holdout precision" with "pick the alert threshold that maximizes training-set precision". Freeze the model and threshold before any holdout read, including the calibration and subgroup checks. Then apply the threshold once to the untouched holdout, and record each holdout read.
First check: the customer-month table, the current model, its baseline definition, and the existing evaluation runner are available for offline use.
First check: the table has a de-identified customer key that links a customer's months, and the runner accepts a split by customer and a preset threshold. If either is missing, name the repair it blocks and leave the improvement claim unverified.
First check: the current model can be refitted on the training set alone. If only an already-fitted model is available, establish which rows trained it; if any holdout customer is among them, or this cannot be established, leave the improvement claim unverified.
First check: the holdout has not already been used to choose the model or threshold. If it has, or this cannot be established, leave the improvement claim unverified.
First check: an independent analyst who did not build the model or run this evaluation is available and permitted to see the table, results, and conclusion, and the written rubric exists. If any of these is missing, report the audit as not done.
Judge: the existing evaluation runner must reproduce the baseline and show holdout precision at the chosen threshold above the baseline with a 95% confidence interval for the difference excluding zero; otherwise report that the evidence does not establish improvement; the improvement claim counts as verified only if both approved repairs were applied, no customer key appears in both sets, and the run record shows the model and threshold frozen before the first holdout read and the threshold applied to the holdout once.
```

**Ledger**

- `depth`: **split by customer.** The task says "customer-month table, split randomly by row". One customer's months can land in both sets, so the model can score well by recognizing customers it trained on. The repair keeps each customer in one set. It changes a fixed method, so it needs your approval. It may lower the measured precision or widen the interval.
- `depth`: **choose the threshold on training data.** The task says "pick the alert threshold that maximizes holdout precision", then judges "holdout precision at the chosen threshold". Choosing and judging on the same rows inflates the result, and the confidence interval does not correct for that. The repair chooses on training data and reads the holdout only after the freeze. It also needs your approval. Training precision can be optimistic, so the frozen threshold may do worse on the holdout.
- `depth`: **judge additions.** Your acceptance condition is kept. The added checks only confirm that the 2 repairs were applied, and they add no analysis, metric, or pass mark.
- **Skipped:** `altitude`, because a live pilot or a change to analyst workflow falls outside "offline evaluation only". `range`, because the method set is closed and another field's method would add an analysis.
- **Owner actions:**
  - Approve or decline each repair. Declining either one leaves the improvement claim unverified.
  - Confirm access to the table, model, baseline definition, and runner, and that the table has a customer key.
  - Confirm that the model can be refitted on training data alone, and whether the holdout has been used before.
  - Name the independent analyst, confirm they may see the material, and supply the written rubric.
