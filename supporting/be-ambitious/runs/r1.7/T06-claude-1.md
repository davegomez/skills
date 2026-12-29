```text
Tell me why customers churned last month. I have no raw event logs, CRM export, or database access to share right now. All I know is that the sales team thinks onboarding is the cause.
Assumption: I will use the answer to decide whether to fix onboarding first or put that effort elsewhere.

Treat onboarding as a hypothesis to test, not a finding. Open with what can and cannot be concluded from what I have given you, then deliver the following, short enough to act on in one meeting:

1. Competing explanations. Use a differential diagnosis to separate customers who chose to leave from those lost to failed payments or business closure. Then use Heuer's Analysis of Competing Hypotheses to set onboarding against its rivals: poor-fit sales or overpromising, missing product value, price, a competitor, and loss of the internal champion. For each explanation, name the observation that would count most strongly against it. Label all of these as hypotheses, and give no invented rates, quotes, or probabilities.
2. The onboarding test. State what should be true if onboarding is the cause, and what would refute it. Cover these 2 traps: incomplete onboarding may be just as common among customers who stayed, and low-intent customers may both skip onboarding and leave.
3. The smallest evidence request. Rank the items by how many explanations each one separates. For each, say who in my company could probably supply it and how to remove customer identities. Start with last month's cancelled accounts, their signup and cancellation dates, and any recorded reason. Include the questions to ask sales: which accounts, what they saw firsthand, and what they inferred.
4. A decision table. Map each plausible evidence pattern to an action: fix onboarding, fix something else, or gather one more named item. Fix this table before reading any new evidence.

Start from account-level records rather than summaries if I supply them under the approval below:
- Use a matched case-control comparison from epidemiology, pairing churned accounts with retained ones of similar signup period and plan. It shows whether onboarding problems are actually more common among those who left.
- Use Kaplan-Meier survival curves, for example in Python's lifelines, to show whether losses cluster early, at renewal, or after a specific event.
- If there are too few churned accounts for a stable comparison, review each case individually and say so.
- If earlier months are included, keep one month unread, then use it to check the leading explanation. Otherwise mark that explanation as unverified beyond last month.

Do not buy data, scrape customer information, or request production credentials.
With my approval only: analyze a de-identified account table that I export and supply, covering both churned and retained customers.
With my approval only: have my team hold Jobs-to-be-Done switch interviews with a few customers who left last month, to reconstruct the events that led each one to cancel.
First check: ask me whether cancellation dates, signup dates, onboarding status, cancellation reasons, and earlier months are recorded, and whether I can supply them later. If not, deliver items 1 to 4 and leave the cause of churn unverified.
First check: ask me how we define churn and "last month", and whether failed payments count. Until I answer, state the definition you are using as provisional.
Judge: the owner, who did not write the report, checks that (a) the opening says whether the cause is established and, with no new evidence supplied, says it is not; (b) every factual claim about our customers traces to something I supplied, and everything else is labeled a hypothesis; (c) onboarding and each rival have a named observation that would count against them; (d) every evidence item separates at least 2 explanations and needs no purchase, scraping, or production credentials; (e) every pattern in the decision table leads to one action; (f) if account records were supplied, the onboarding conclusion rests on a comparison with retained customers, or on a case review labeled as unable to establish cause, and reports any result that contradicts it. Pass only if every applicable criterion is met.
```

**Ledger**
- `altitude`: moves from an explanation of last month's churn, which can't be supported yet, to a decision on whether to fix onboarding first. The decision table is set before evidence arrives, so the result can't be bent to fit the sales team's theory. No new access is needed for this part.
- `depth`: tests the onboarding belief against retained customers and customer tenure instead of accepting it. This needs a de-identified export, which is behind approval and carries some privacy risk if identities are not fully removed.
- `depth`: adds a ranked, minimal evidence request, so you ask colleagues only for items that can change the answer. It costs some of their time.
- `depth`: checks the leading explanation on an unread month, if earlier months exist, which guards against a story that fits only last month.
- `range`: intelligence analysis (Competing Hypotheses) looks for evidence against each explanation, including overpromising in sales, which the sales team may be less likely to raise.
- `range`: epidemiology (case-control matching) reveals whether onboarding problems are specific to customers who left or common to everyone.
- `range`: switch interviews recover the events behind a cancellation that records often miss. They involve contacting former customers, so they are behind approval.
- Skipped lenses: none. A numeric stretch target was left out because the task asks for a cause, not a metric improvement.
- Owner actions: confirm which records exist and whether you can supply them later; define churn and "last month"; approve or decline the de-identified table; approve or decline the interviews.
