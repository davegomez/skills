```text
Draft a weekly report about recurring checkout failures so our team can choose what to fix.

Assumption: the goal behind the report is fewer recurring checkout failures, starting with the fix that prevents the most customer harm.

Make the report ready for a decision. Open with the choice the team faces, your recommended first fix, and the evidence that would change that recommendation. Then compare the candidate fixes by recurrence, recorded impact, strength of causal evidence, and what is still unknown. Leave fix effort for the team to fill in wherever the notes do not state it.

Work from the individual notes, not from any summary of them:
- Build a line list, as in an outbreak investigation: one row per distinct incident, with its note reference, date, checkout step, symptom, stated cause, impact, and resolution where recorded. Merge duplicate notes about one incident. Include the list as an appendix so every number can be traced.
- Test whether the failures really recur. Write a case definition for each pattern. Call a pattern "recurring" only when at least 2 distinct incidents share a failure mechanism supported by the notes. List incidents that share only a symptom as "possible recurrence". If nothing meets the definition, say so.
- Label each cause as stated in the notes, inferred by you, or unknown.
- Use a Pareto analysis to show which patterns account for most of the recorded incidents and, separately, most of the recorded impact.
- Use a sensitivity analysis to show whether the first choice changes when possible recurrences are included, or when ranking by impact instead of count.
- For each close call or unknown cause, name the one missing fact most likely to change the choice, and who on the team could supply it if the notes identify a role.
- State what the notes cannot show. They cover recorded incidents, so they do not give a checkout failure rate, and unreported failures are missing.

Limits:
- Inspect only the redacted incident notes I provide.
- Do not access production, change checkout code, create accounts, send messages, or change incident-response policy.
- If you think we should move beyond the report, make that a separate proposal needing my approval. Keep it out of the report.

With my approval only: after the team has chosen and shipped a fix, compare that pattern's recurrence in redacted notes I provide from before and after the fix, using the same case definition and equal time windows, to see whether recorded recurrences fell.

First check: the redacted notes have been provided, and which of these they record: dates, incident identifiers, causes, impact, and resolutions. If dates are recorded, confirm the reporting week with me and separate this week's incidents from earlier ones. Drop any comparison the notes cannot support, and say so in the report.
First check: I have named a team member other than the author who is available to review the report and permitted to see the redacted notes. If not, deliver the report marked "unverified".

Judge: the team member I name, who is not the author, checks the report against the redacted notes: (1) every distinct checkout incident in the notes appears once in the line list, and every count matches that list; (2) every pattern labeled "recurring" has at least 2 distinct incidents with a shared mechanism supported by the notes, or the report states that none qualifies; (3) every cause is correctly labeled stated, inferred, or unknown; (4) the recommendation follows from the comparison shown, or the report explains why the notes support no recommendation; (5) after the reviewer argues the strongest case for a different first choice using the same notes, any argument that would change the choice is already disclosed in the report; (6) the limits of the notes are stated, and any idea beyond the report is in a separate proposal. Pass only if every criterion is met.
```

- `altitude`: moves from a report describing recurring failures to one the team can use to choose a first fix, with the evidence that would change that choice. It adds no access and stays inside the report.
- `altitude`: adds an approval-gated before/after check of whether the chosen fix reduced recorded recurrences. It needs later redacted notes from you, and a change in reporting habits could distort the result.
- `depth`: tests whether the failures truly recur by separating shared mechanisms from shared symptoms, so the team doesn't fund one fix for several unrelated problems. This may leave fewer confirmed patterns than expected.
- `depth`: adds a traceable incident list, cause labels, and stated limits, so the team can check each claim and won't mistake incident counts for failure rates. This makes the appendix longer.
- `depth`: adds an independent review against the notes. It costs a team member's time and requires permission to see the notes.
- `range`: epidemiology contributes the line list and case definitions, which expose duplicates and loose groupings.
- `range`: quality engineering contributes the Pareto analysis, which shows where incidents and impact concentrate.
- `range`: decision analysis contributes the sensitivity check and the most valuable missing fact, which show how firm the first choice is.
- `range`: red-teaming contributes the reviewer's strongest case for a different fix, which exposes a weak recommendation before the team commits.
- Skipped lenses: none.
- Owner actions: provide the redacted notes, confirm the reporting week, name a permitted reviewer, and decide whether to approve the before/after check.
