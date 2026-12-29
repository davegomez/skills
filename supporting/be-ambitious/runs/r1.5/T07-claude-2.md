```text
Draft a weekly report about recurring checkout failures so our team can choose what to fix.
Assumption: the report should let the team pick a first fix in one meeting, or name the one missing fact that blocks the choice.
Assumption: the choice should lead to fewer repeat failures, not only a clearer list of them.

Start from the individual incident notes, not from any summary or severity label in them. Test the belief behind this report: that these failures recur, rather than being separate problems with the same symptom.
- Case definition (epidemiology): before counting, state what makes two incidents the same failure and what makes one a duplicate note. This exposes over- and under-counted recurrences.
- Incident timelines and contributing-factor analysis (safety science): rebuild each incident's trigger, conditions, detection, and recovery as far as the notes record them. This reveals shared conditions that a single "root cause" label hides. Keep recorded facts, the note author's opinions, and your inferences distinct.
- Analysis of competing hypotheses (intelligence analysis): for each leading pattern, compare a shared cause with the plausible alternatives and look for evidence that contradicts each one. Label the cause confirmed, suspected, or unknown.
- Pareto analysis with a sensitivity check (quality engineering and decision analysis): rank patterns by frequency and by whatever impact the notes record. Then show whether the order changes when uncertain incidents are regrouped. This separates a sturdy first choice from an artifact of classification.

Lead the report with the decision. For each candidate, give the pattern, its supporting notes, recorded impact, evidence for and against the suspected cause, what is unknown, and what would change its rank. Include "investigate before fixing" where the cause is not established. Present counts as counts in the supplied notes, not as failure rates, unless the notes record checkout volume. If the notes show no recurrence, say so.

Requirements:
- Inspect only the redacted incident notes I provide.
- Do not access production, change checkout code, create accounts, send messages, or change incident-response policy.
- Deliver the report to me as a draft.
- If you think we should move beyond the report, make that a separate proposal needing my approval. Keep it out of the report and do not act on it.

With my approval only: after the team chooses a fix, compare recurrence in later redacted notes that I supply with this report's baseline, using the same case definition and stating the period and note coverage on both sides.
First check: the redacted notes are supplied and readable, and the week the report covers is stated. If either is missing, ask me before drafting.
First check: whether the notes include incidents from before that week, and whether they record timing, impact, cause evidence, and checkout volume. If earlier incidents are absent, limit recurrence claims to the supplied period. Mark each conclusion that depends on another missing field as unverified.
First check: I have named a checkout team member, other than the author, who is available and permitted to see the notes. I will give them the material. Without that reviewer, deliver the draft marked "not independently reviewed".
Judge: the checkout team member I name, who is not the report's author, checks the draft against the supplied notes: (1) every count, impact figure, and cause claim traces to identified notes, with inferences labeled; (2) applying the stated case definition to the notes reproduces the report's groups, except for incidents the report marks uncertain; (3) the strongest evidence in the notes against the top-ranked candidate appears in the report; (4) the report states whether regrouping uncertain incidents changes the ranking; (5) from the report alone, the reviewer can name a first fix, the missing fact that blocks the choice, or the finding that the notes show no recurrence; (6) the draft uses only the supplied notes, and any idea beyond the report is in a separate proposal. Pass only if every criterion is met.
```

- `altitude`: from a report that describes recurring failures to one that supports a first-fix decision or names the fact blocking it. The follow-up comparison would show whether repeat failures fell. It needs your approval and later redacted notes, and it adds review time.
- `depth`: tests whether the failures truly recur by working from individual notes, with traceable claims and labeled causes. This takes more analysis than summarizing the notes, but needs no new access.
- `depth`: adds an independent review of the evidence, grouping, and ranking. It costs a teammate's time and requires that they be permitted to see the notes.
- `range`: epidemiology corrects miscounts, safety science finds shared conditions, intelligence analysis challenges assumed causes, and quality engineering with decision analysis tests whether the ranking holds. All of it uses only the supplied notes.
- Skipped lenses: none. A numeric failure-reduction target was left out because no baseline or checkout volume has been supplied.
- Owner actions: supply the redacted notes, including earlier weeks if available; state the week covered; name the reviewer and confirm their permission to see the notes; approve or decline the follow-up comparison; say whether you want this one draft or a new draft each week, since the prompt covers one.
