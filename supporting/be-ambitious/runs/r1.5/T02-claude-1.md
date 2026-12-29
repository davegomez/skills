```text
Prepare the quarterly business review deck for our leadership meeting in two weeks. We want leaders to decide whether to invest in retention or acquisition.
Assumption: leaders should be able to make the choice in that meeting, knowing what evidence would later reverse it.

Build the case from the raw customer and revenue exports, not from existing summaries:
- Before exploring, set aside a random share of customers, splitting by customer so that no one appears on both sides. Develop findings on the rest, freeze the main finding and the decision rule, then test them once on the set-aside customers. Compute whole-company quarter totals after that test.
- Use a revenue bridge (new, expansion, contraction, churned) to show where growth came from and where it leaked.
- Use cohort retention curves and Kaplan-Meier survival analysis to show when customers leave, counting customers who are still active correctly.
- Test the belief that retention and acquisition are separate problems. Use mix-shift decomposition to see whether churn comes from worse retention across the board or from the kind of customers being acquired. If acquisition quality drives churn, say so and reframe the choice for leaders.
- Compare the options per unit of investment using contribution-margin lifetime value and payback. Where a cost or an effect size is unknown, calculate the break-even: how much churn would have to fall, or how cheap a new customer would have to be, for each option to win.

Borrow from fields that help people decide under uncertainty:
- Decision analysis: use a tornado chart to show which uncertain inputs could flip the recommendation, and value of information to name the one unknown most worth resolving.
- Intelligence analysis: use analysis of competing hypotheses to look for evidence against the favored option, not only for it.
- Causal inference: separate what the exports show from what an investment would cause. Past differences between customer groups do not prove that spending would reproduce them.
- Assertion-evidence slide design: give each slide a one-sentence claim as its title and the evidence for that claim as its body, so the titles alone tell the story.

The deck covers the quarter's performance, the decision, the recommendation with its range of outcomes, the strongest case against it, and the result that would reverse it, to be checked in an existing review. If the evidence cannot separate the options, say so, recommend a default, and name the missing fact that would settle it.

Requirements:
- The deck is required and must be at most 12 slides, including any appendix.
- It must be ready for the leadership meeting in two weeks.
- Use existing staff and tools.
- Do not change our operating cadence.
- Do not contact customers.

With my approval only: share the draft deck, calculations, and raw exports with one existing finance staff member who did not build the deck, so they can act as the reviewer in the judge.
First check: I have shared the raw customer and revenue exports, and they contain customer identifiers, start and end dates, revenue by period, and enough history for cohorts and a set-aside group. If acquisition channel or segment is missing, limit the mix-shift analysis to the fields available.
First check: acquisition spend, retention spend, gross margin, and the size of the investment under consideration are available. If any is missing, use break-even ranges and label the inputs as assumptions.
First check: the existing tools can run the survival analysis and produce the deck in the format leadership uses.
First check: the finance reviewer is available before the meeting and permitted to see customer-level data. Without an approved reviewer, deliver the deck with its conclusions marked unverified.
When a check fails, name what is missing, continue only with supported and authorized work, and leave the affected results unverified.
Judge: a finance reviewer other than the author checks the finished deck against the raw exports and calculations. Pass only if every criterion is met: (1) the deck has at most 12 slides; (2) every number recomputes from the exports or confirmed inputs to the rounding shown, or is labeled an assumption; (3) the main finding held on the set-aside customers, or the deck labels it unverified; (4) the deck presents no historical association as proof of what an investment would cause; (5) from the deck alone, the reviewer can state the decision, the recommendation or default, the strongest case against it, and the result that would reverse it; (6) the reviewer's red-team attempt to argue for the other option finds no material objection the deck leaves unanswered or undisclosed.
```

- `altitude`: moves from a deck that informs leaders to one that lets them choose, with a recommendation, a range of outcomes, and a reversal condition. It needs cost and margin inputs beyond the two exports, and the reversal check uses an existing review, so your cadence stays the same.
- `depth`: the revenue bridge, cohort curves, and survival analysis show where and when revenue is lost, working from raw records. This requires access to customer-level data.
- `depth`: the mix-shift test challenges the either/or framing, since churn may be caused by who you acquire. The risk is that leaders may face a reframed question.
- `depth`: the set-aside customers guard against a pattern that only fits the data it was found in. The cost is a smaller sample for exploration.
- `depth`: break-even ranges keep the comparison usable if spend or effect data is missing, though the recommendation will be less precise.
- `depth`: the independent finance review checks the numbers and reasoning. It takes staff time and shares customer-level data, so it needs your approval.
- `range`: decision analysis shows which unknowns could flip the choice.
- `range`: competing hypotheses and the red-team criterion expose the best case for the other option before the meeting does.
- `range`: causal inference keeps the deck from promising returns the exports cannot prove.
- `range`: assertion-evidence design lets leaders follow the argument from the slide titles alone.
- Skipped lenses: none.
- Owner actions: share the raw exports; provide acquisition spend, retention spend, gross margin, and the investment size, or confirm they are unavailable; confirm the deck format; approve or decline the finance reviewer and confirm their data access; confirm that the 12-slide limit includes any appendix.
