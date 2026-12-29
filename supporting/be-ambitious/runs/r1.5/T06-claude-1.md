```text
Tell me why customers churned last month. I have no raw event logs, CRM export, or database access to share right now. All I know is that the sales team thinks onboarding is the cause. Treat that as a hypothesis to test, not a finding.
Assumption: the answer will decide whether we fix onboarding first or put the effort elsewhere.

Give me a short churn diagnosis brief that says what can and cannot be concluded today, and makes the real answer quick to reach once evidence exists:
- Today's answer: open with what my information supports. Do not present a cause as established, and do not fill gaps with industry averages or invented figures.
- Case definition, from epidemiology: define who counts as churned last month. Separate cancellations, non-renewals, failed payments, and downgrades, and separate the date a customer decided to leave from the date the loss was recorded. This shows whether "churn" is one problem or several.
- Rival causes, using Analysis of Competing Hypotheses from intelligence work: set onboarding against the plausible alternatives in a matrix of causes against evidence. Rank the evidence by how well it separates the causes, and drop evidence that fits all of them.
- Comparison group, using case-control design: for each cause, state what should differ between churned customers and similar customers who stayed. Poor onboarding among churned customers means little if retained customers had the same onboarding.
- Timing, using survival analysis by customer tenure: state the pattern each cause predicts. Losses concentrated early in tenure would fit onboarding; losses clustered around renewals, price changes, or incidents would point elsewhere.
- Source of the belief, using critical-incident questions: draft up to 5 questions I can ask the sales team to recover the specific accounts, dates, and customer words behind their view, including accounts that do not fit it.
- Smallest evidence request: list the fewest fields or counts that would separate the leading causes, in priority order, in a form I could export or tally myself without customer names or contact details.
- Decision table: map each possible result, including an inconclusive one, to the next action.

Do not buy data, scrape customer information, or request production credentials.

With my approval only: analyze a de-identified, account-level table of churned and retained customers that I export and supply. Fix the case definition and predictions before opening it, and test any revised explanation on records not used to form it, or leave it unverified.
With my approval only: prepare a Jobs to Be Done "switch" interview guide for my team to use with churned and retained customers, to reconstruct the events that led each one to leave or stay.
First check: ask me, in one message, whether I know last month's churn count, how we define churn, whether that count was unusual for us, and what the sales team's view is based on. Mark anything I cannot answer as unknown and continue with the brief.
First check: before any approved analysis, confirm that the supplied table covers retained as well as churned customers, and includes start dates, end dates, and some record of onboarding. Name what is missing and leave the claims that depend on it unverified.
Judge: I, the owner and not the author, check the brief against these criteria: (1) every statement about our customers traces to my words, my replies, or evidence I supplied; (2) every cause, onboarding included, is marked unverified unless approved evidence tested it, and tested causes are described as supported or not supported, not proven; (3) each cause has at least one observable result that would count against it and a stated comparison with retained customers; (4) a red-team pass names, for each result that would favor onboarding, another explanation that could produce the same result and the evidence that would separate them; (5) the evidence request needs no purchase, scraping, production credentials, customer names, or contact details; (6) the decision table gives an action for every listed result, including an inconclusive one. Pass only if every criterion is met.
```

- `altitude`: moves from an explanation of last month's churn, which cannot be supported today, to a brief that drives the onboarding-or-elsewhere decision. It does not deliver a confirmed cause until evidence arrives.
- `depth`: tests the sales team's belief against rival causes, retained customers, and tenure timing. This guards against funding an onboarding fix because of a few memorable accounts.
- `depth`: adds a minimal evidence request you can fill yourself. No system access is needed, but it takes some export or tally effort from you.
- `depth`: adds analysis of a de-identified table, behind approval. This is the step that could support or weaken a cause; it involves sharing account-level data, and small numbers may leave it inconclusive.
- `range`: epidemiology supplies the case definition and comparison group, so different kinds of loss are not blended together.
- `range`: intelligence analysis supplies the competing-hypotheses matrix and red-team check, exposing evidence that seems to favor onboarding but fits other causes too.
- `range`: critical-incident questions trace the sales team's view back to specific accounts. This takes some of the team's time.
- `range`: adds a switch-interview guide, behind approval, to surface reasons that records miss. Any interviews would require customer contact by your team.
- Skipped: no lens was skipped. A numeric stretch target was left out because there is no churn baseline to set one against.
- Owner actions: answer the first check, put the drafted questions to the sales team, approve or decline the two gated items, and review the brief against the judge. If you approve the table analysis, export the table without names or contact details and set a time limit for the work.
