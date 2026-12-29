```text
Prepare the quarterly business review deck for our leadership meeting in two weeks. We want leaders to decide whether to invest in retention or acquisition.
Assumption: leaders should be able to decide in the meeting and leave with a proposed owner from existing staff, a first action, and the result that would reverse the decision, checked at a review already on the calendar.

Work from the raw customer and revenue exports, not from summary tables. Label each claim in the deck as observed, estimated, or assumed.

Find where growth is won and lost:
- Revenue bridge in SQL or a spreadsheet: splits the revenue change into new, expansion, contraction, and churned, to show which one drove the quarter.
- Cohort retention curves and Kaplan-Meier survival analysis in an existing statistics tool: show when customers leave and whether newer cohorts keep better or worse, without miscounting customers who are still active.
- Mix-shift decomposition: separates a real change in retention from a change in the kind of customer acquired.

Test the belief behind the question, that retention and acquisition are separate choices. Weak retention may come from which customers are acquired, in which case the better investment is a different acquisition mix. Before exploring segments or cohorts, set aside a random sample of customers. Develop the main finding on the rest, then test it once on the set-aside customers. Report the result either way, and label the finding unverified if it does not hold or the sample is too small to tell.

Compare the two options for the same investment amount:
- Break-even analysis: the churn reduction at which retention matches acquisition, and the cost per new customer at which acquisition matches retention. Compare each break-even with the range seen in our own history.
- Tornado chart: ranks the assumptions by how much each moves the answer, and marks any that flips it.
- Treat differences between customer groups as associations. The exports alone cannot show what a retention program would cause.

Borrow from other fields:
- Intelligence analysis, analysis of competing hypotheses: scores each piece of evidence against "retention", "acquisition", and "change who we acquire", to expose evidence that fits all three and so decides nothing.
- Decision analysis, value of information: identifies the one unknown most worth resolving, and whether resolving it could change the choice.
- Editorial practice, the Minto pyramid and assertion-evidence slides: put the decision first, and give each slide one claim as its title and the evidence for it as its body.

Recommend one option, with the strongest case against it. If the evidence does not separate the options, say so and name the smallest piece of evidence that would. Leaders make the decision.

Requirements:
- The deck is required and must be at most 12 slides, counting title and appendix slides.
- It serves as the quarterly business review, so it reports the quarter's results as well as the decision.
- It is ready for the leadership meeting in two weeks.
- Use existing staff and tools.
- Do not change our operating cadence.
- Do not contact customers.

With my approval only: use existing acquisition-spend records to replace the break-even cost per new customer with our actual cost.
With my approval only: use existing gross-margin records to compare the options on margin instead of revenue.
With my approval only: share the draft deck, the calculations, and the exports with customer names and contact details removed with one finance or analytics colleague on existing staff who did not work on the deck, for the review in "Judge:".

First check: I have shared the raw customer and revenue exports. Until then, prepare only the storyline and the analysis plan, with no figures or findings.
First check: the exports share a customer identifier, include start, end, and revenue dates, cover enough history for cohort comparison, and agree with the reported revenue total for the quarter. Explain any gap before analysis, and drop any method the data cannot support.
First check: the investment amount, the time horizon, and the definitions of "customer" and "churned" are confirmed with me. If the amount is not set, show results per unit of spend.
First check: the available tools can run the survival analysis. If not, use cohort retention tables and state the limitation.
First check: a finance or analytics colleague who did not work on the deck is available before the meeting and permitted to see the material. If not, leave the review result unverified and tell me.

Judge: a finance or analytics colleague who did not work on the deck checks that (1) the deck has at most 12 slides, reports the quarter's results, and asks for the retention-or-acquisition decision; (2) every figure on the slides can be recomputed from the exports or approved records, or is labeled as an assumption; (3) the main finding is reported with its result on the set-aside customers, or is labeled unverified; (4) the break-evens and any assumption that flips the answer are shown; (5) the recommendation, or the statement that the evidence does not separate the options, follows from the evidence shown; and (6) in a red-team reading that argues for the option not recommended, or for each option if none is, every material objection is answered or disclosed in the deck. Pass only if every criterion is met.
```

**Ledger**

- `altitude`: moves from a deck that informs the choice to one that lets leaders commit in the meeting, with a proposed owner, a first action, and a reversal condition. It uses an existing review, so your cadence does not change.
- `depth`: starts from the raw exports, using a revenue bridge, survival analysis, and mix-shift decomposition. This shows what drives growth, but it depends on the quality and history of the exports.
- `depth`: tests whether retention and acquisition are really separate choices, and confirms the finding on set-aside customers. The risk is that a small customer base may leave it unverified.
- `depth`: adds break-even and tornado analysis, so leaders can compare the options even if acquisition cost is unknown.
- `depth`: adds acquisition-spend records, behind approval. They replace a break-even with your actual cost and require new data access.
- `depth`: adds gross-margin records, behind approval. They prevent revenue from overstating either option and require new data access.
- `depth`: adds an independent review with a pass condition, behind approval. It takes a colleague's time and gives them access to customer-level data with names and contact details removed.
- `range`: intelligence analysis exposes evidence that does not discriminate between the options, and adds a third explanation: who you acquire.
- `range`: decision analysis identifies the one unknown most worth resolving.
- `range`: editorial methods put the decision first and limit each slide to one claim, which helps with the 12-slide limit.
- `range`: a red-team reading in the judge tests the recommendation before leaders do.
- Skipped: none; all three lenses fit.
- Owner actions: share the exports; confirm the investment amount, time horizon, and definitions of "customer" and "churned"; confirm that the 12-slide limit includes title and appendix slides; approve or decline the spend records, margin records, and reviewer access; name the reviewer.
