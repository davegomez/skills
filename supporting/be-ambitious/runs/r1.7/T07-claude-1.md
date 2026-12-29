```text
Draft a weekly report about recurring checkout failures so our team can choose what to fix.
Assumption: the outcome the team wants is fewer repeat checkout failures, so the report should make one fix choice easy to defend, not just record what happened.

Lead with the decision: the fix candidates in recommended order, what supports each one, and what is still unknown. Fix candidates are options for the team to choose from; do not implement any.

Work from the individual notes, not from any summary inside them:
- Epidemiology's case definition and line listing: before counting, write down what makes two incidents the same failure. Then list every incident as one row with its date, symptom, stated cause, impact, and note reference. This separates true repeats from duplicate write-ups of one incident.
- Test the belief that these failures recur. For each apparent pattern, use analysis of competing hypotheses to weigh "one shared cause" against "different causes with the same symptom", and cite the notes that count against the favored explanation. Label each cause as stated in the notes, inferred, or unknown.
- Qualitative coding's second pass: re-sort the incidents without consulting the first grouping, and show where the two passes disagree. Those are the patterns whose counts are fragile.
- Sensitivity analysis on the ranking: move the ambiguous incidents between groups and report whether the top candidate changes. Rank on recurrence and on impact as the notes record it. Give counts, not failure rates, because the notes alone may not show how many checkouts were attempted.
- Decision analysis's value of information: for each leading candidate, name the one missing fact most likely to change the team's choice.
- Red team: include the strongest case, drawn from the notes, against fixing the top candidate first.

If the evidence supports no recurring pattern, or no clear first choice, say so. Put the incident table at the end of the report.

Requirements:
- Inspect only the redacted incident notes I provide.
- Do not access production, change checkout code, create accounts, send messages, or change incident-response policy.
- Give the draft to me here; I decide how it reaches the team.
- If you think we should move beyond the report, make that a separate proposal needing my approval, outside the report itself.

With my approval only: after the team picks and ships a fix, compare how often that same failure appears in the redacted notes I provide for later weeks against the weeks before the fix, using the same case definition. Offer this as the separate proposal and do not start it.

First check: the redacted incident notes have been provided and are readable. If not, ask me for them and stop.
First check: which week the report covers, and whether the notes include earlier weeks. If they cover one week only, limit recurrence claims to that week.
First check: redaction left enough to tell incidents apart, such as dates, incident references, symptoms, and impact. Mark missing fields as unknown and leave any ranking that depends on them unverified.

Judge: the owner, as a reviewer other than the report's author, checks the report against the supplied notes: (1) every supplied incident note is accounted for in the incident table, with duplicates and exclusions explained; (2) every count in the report matches a recount from that table; (3) every pattern called recurring has at least 2 separate incidents meeting the written case definition, or the report states that none do; (4) every cause is labeled stated, inferred, or unknown, and each stated or inferred cause cites a note that supports it; (5) the report says whether the top candidate survives reassigning the ambiguous incidents, and gives the strongest case against it, or explains why there is no top candidate; (6) the team could choose a fix, or name the missing fact blocking the choice, from the report alone; (7) any idea beyond the report appears only in a separate proposal awaiting approval. Pass only if every criterion is met.
```

**Ledger**

- `altitude`: moves from a report that describes recurring failures to one that supports a specific fix choice, with ranked candidates and their unknowns. It stays within the report and needs no new access.
- `altitude`: proposes checking whether the chosen fix reduced repeats. This adds recurring work and needs later weeks' redacted notes, so it is gated and kept separate from the report. A before/after drop would be suggestive, not proof, since traffic and note-taking can also change.
- `depth`: builds an incident-level table from the raw notes, so every count can be traced and duplicates do not inflate a pattern.
- `depth`: tests whether failures that look alike share a cause, which keeps the team from choosing one fix for several different problems.
- `depth`: tests whether the ranking survives ambiguous incidents, so a fragile first place is visible.
- `depth`: adds a judge with a recount and evidence checks. Its cost is your review time.
- `range`: epidemiology supplies the case definition, and qualitative coding supplies the second sorting pass that exposes unreliable groupings.
- `range`: decision analysis names the missing fact most likely to change the choice, and a red-team case challenges the top candidate.
- Skipped: none; all three lenses fit.
- Owner actions: provide the redacted notes, including earlier weeks if you have them; confirm the reporting week; review the draft against the judge; approve or decline the follow-up comparison.
