```text
Prepare the quarterly business review deck for our leadership meeting in two weeks. We want leaders to decide whether to invest in retention or acquisition.

Assumption: the deck succeeds if leaders can commit in the meeting, so it recommends where to invest, states the result that would reverse the recommendation, and names a proposed owner and first step.
Assumption: the fair comparison is the same investment amount in each option, over the same time horizon, measured in contribution margin.

Build from the raw customer and revenue exports, not from existing summaries. Before any analysis, reconcile them to the reported revenue for the quarter, because every later number depends on that.

Find out what is driving the quarter:
- Revenue bridge (new, expansion, contraction, churned): shows which movement explains the quarter's change.
- Cohort retention curves with Kaplan-Meier survival analysis: show when customers leave, without miscounting customers who are still active.
- Cuts by segment, plan, and acquisition source, where the fields exist: show whether an average hides opposite trends.

Test the belief behind the question, that retention and acquisition are separate choices. Check whether churn is concentrated in customers from particular sources, segments, or signup periods. If it is, the real choice may be which customers to acquire, and the deck should say so. Develop this finding and the retention forecast on earlier quarters, freeze both, then check them once against the most recent complete quarter. If the history is too short for that, label them unverified.

Compare the investments as a decision under uncertainty:
- Marginal return: estimate what the next unit of spend buys, not the historical average, which usually flatters acquisition.
- Break-even analysis: calculate how much churn reduction, or what acquisition cost, makes the two options equal. This stays useful when the effect of a retention program is unknown.
- Tornado sensitivity chart: shows which assumptions could reverse the recommendation.
- Pre-mortem: assume the recommended investment failed a year later, find the likeliest causes, and put the most serious one in the deck with its early warning sign.

Separate observed facts, estimates, and assumptions. Do not present a correlation in the exports as proof that a program will work. If the evidence cannot separate the options, say so and name the one missing fact that would.

Write each slide title as the conclusion that slide supports. Open with the decision and recommendation, cover the quarter's performance, then give the comparison, the risks, and the decision requested.

Requirements:
- The deck is required and must be at most 12 slides, including any appendix.
- It must be ready for the leadership meeting in two weeks.
- Use the raw customer and revenue exports, which I can provide but have not shared yet.
- Use existing staff and tools.
- Do not change our operating cadence or contact customers.

With my approval only: obtain acquisition and retention spend from existing internal records, if the exports do not contain it.
With my approval only: share the draft deck, the raw exports, and the calculations with one finance or analytics colleague on existing staff, who did not prepare the deck, for review.

First check: the raw customer and revenue exports have been shared. Until they are, prepare only the storyline, slide outline, and analysis plan, with no invented figures.
First check: the exports share a customer identifier and contain start dates, end dates, and revenue by period. Record how many quarters they cover, and whether they include segment, plan, and acquisition source.
First check: a reported revenue total for the quarter is available for the reconciliation, along with gross margin or variable cost data. Without cost data, compare the options on revenue and label the result that way.
First check: acquisition and retention spend are available. Without them, present break-even thresholds instead of returns.
First check: ask me whether the limits on staff, tools, cadence, and customer contact also apply to the investments the deck may recommend. Until I answer, flag any option that would breach them.
First check: the finance or analytics reviewer is available before the meeting and permitted to see the customer and revenue data. Otherwise, leave the review criteria unverified.

Judge: a finance or analytics reviewer on existing staff, other than the author, checks the deck against the raw exports and calculations. Pass only if every criterion is met: the deck has at most 12 slides; its quarterly revenue matches the reported total or every difference is explained; the reviewer can reproduce each figure behind the recommendation from the exports or a cited source; both options use the same investment amount, horizon, and value measure, or the deck states which missing data prevents this; the frozen finding and forecast are shown with their result on the most recent complete quarter, or labeled unverified; estimates and assumptions are labeled as such; the deck states a recommendation and what would reverse it, or states that the evidence cannot separate the options and names the missing fact; the strongest argument the reviewer can make against the conclusion is answered or disclosed in the deck; and preparing the deck involved no customer contact and no change to the operating cadence.
```

**Ledger**

- `altitude`: from a quarterly review deck to a decision leaders can commit to in the meeting, with a recommendation, reversal point, proposed owner, and first step. This stays within the 12 slides.
- `depth`: rebuilds the quarter from reconciled raw exports using a revenue bridge and survival curves, so the deck explains causes rather than repeating summaries. It requires access to customer-level data.
- `depth`: tests whether retention and acquisition are really separate choices, then checks the finding on a quarter not used to develop it. The risk is that short history leaves it unverified.
- `depth`: adds an independent review of figures and reasoning. It takes a colleague's time and shares customer and revenue data, so it needs your approval.
- `range`: decision analysis and investment appraisal add marginal returns, break-even points, and sensitivity, showing what would change the answer. Spend data may need newly approved access.
- `range`: a pre-mortem exposes the likeliest way the recommendation fails, along with its warning sign.
- `range`: conclusion-style slide titles and a decision-first order help leaders follow the argument quickly.
- Skipped lenses: none.
- Owner actions: share the exports; provide the reported revenue total and any margin data; confirm the investment amount and time horizon to compare; say whether your limits also apply to the recommended investments; approve or decline access to spend data; name a reviewer, confirm they may see the data, and approve sharing it.
