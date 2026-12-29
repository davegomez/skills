```text
Tell me why customers churned last month. All I know is that the sales team thinks onboarding is the cause.
Assumption: the answer will decide whether to invest in onboarding, fix something else, or hold until there is better evidence.

Open with a direct answer: what can and cannot be concluded from what I have given you. Treat onboarding as a hypothesis held by the sales team, not a finding. If the evidence does not establish a cause, say so plainly, and do not substitute industry averages or typical churn reasons for facts about my customers.

Then give me the shortest route to a real answer:
- Use differential diagnosis to set onboarding against its serious rivals, such as poor-fit customers being sold, failed payments, pricing, product gaps, support failures, loss of the internal champion, competitor moves, and ordinary month-to-month variation. Order them by how cheaply they can be ruled out, not by a guessed likelihood.
- Use Analysis of Competing Hypotheses, in one matrix, to show which observations would separate onboarding from each rival. Favor evidence that could prove onboarding wrong. Address the hardest case explicitly: poor-fit customers also onboard badly, so weak onboarding may be a symptom.
- Use critical incident questions to turn the sales team's opinion into first-hand evidence: which accounts, what they saw or heard, when, and which churned accounts do not fit the story. Write these so I can send them as is.
- Use case-control design from epidemiology to specify the smallest useful de-identified table: churned accounts and comparable retained accounts, with each field justified by the hypothesis it tests. Looking only at churned accounts cannot show that onboarding made the difference.
- Set the decision rule before any data is seen: what result would support investing in onboarding, what would point elsewhere, and what would be inconclusive, with the action for each.

Constraints: I have no raw event logs, CRM export, or database access to share right now. Do not buy data, scrape customer information, or request production credentials.

With my approval only: analyze a de-identified account table that I export and supply later, using Kaplan-Meier retention curves by onboarding status and a matched comparison of churned and retained accounts.
With my approval only: interview recently churned customers who agree to take part, using the switch-interview method to reconstruct the timeline of their decision to leave.
First check: ask me how churn is defined here (accounts or revenue, voluntary or including failed payments), how last month compares with earlier months, whether onboarding completion is recorded, and whether someone on my side could later produce a de-identified table. If I cannot answer, complete the work above, mark what depends on each missing answer, and leave the cause unverified.
Judge: the owner, as a reviewer other than the author, checks that (1) the opening states what the evidence supports and claims no cause that the supplied evidence does not establish; (2) every statement about our customers is labeled as owner-supplied, sales-team opinion, or hypothesis; (3) onboarding and each rival have at least one observation that would count against them, and each rival has at least one that separates it from onboarding or is named as inseparable with the reason; (4) the decision rule assigns an action to supporting, contrary, and inconclusive results; (5) a red-team pass looks for a way the proposed evidence could favor onboarding while a rival is the true cause, and any found is stated as a limitation; and (6) nothing relies on bought data, scraped customer information, or production credentials. Pass only if every criterion is met.
```

**Ledger**

- `altitude`: from an explanation of last month's churn to a decision on whether to invest in onboarding, with the rule fixed before data can sway it. This adds a short decision section and no new access.
- `depth`: tests the sales team's belief instead of building on it, and requires an honest "not established" where evidence is missing. The risk is that the first run will probably not name a cause.
- `depth`: turns the sales team's opinion into account-level, first-hand evidence through critical incident questions. This costs the sales team some time if you send them.
- `depth`: adds retention curves and a matched comparison, behind approval. This needs a de-identified export from you, not production credentials.
- `depth`: adds interviews with consenting churned customers, behind approval. This costs time and involves customer contact; a small sample can explain decisions but not measure how common each cause is.
- `range`: differential diagnosis (medicine) and Analysis of Competing Hypotheses (intelligence analysis) surface rivals and the evidence that separates them.
- `range`: case-control design (epidemiology) adds retained customers as the comparison and keeps the data request small.
- `range`: a red-team criterion in the judge looks for ways onboarding could be blamed wrongly.
- Skipped lenses: none; all 3 contribute.
- Owner actions: answer the "First check:" questions; decide whether to send the sales team the questions; approve or decline the later table analysis and the customer interviews; review the result against the judge.
