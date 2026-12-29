```text
Analyze support tickets to identify the most common failure categories. I will supply the ticket text separately.
Assumption: the ranking will guide which failures get fixed first, so each category should be specific enough for one team to investigate.

Work from the raw ticket text, not from subject lines, queue labels, or summaries. Classify by the failure the ticket describes: what the customer tried to do and what went wrong. Name a cause only when the ticket text establishes it.
Use codebook development with constant comparison, from qualitative research, to define each category with inclusion and exclusion rules. This exposes labels that hide several different failures, and different wordings that describe the same one.
Use a case definition, from epidemiology, to decide what counts as a failure. This keeps how-to questions, feature requests, and other non-failure tickets out of the counts.
Freeze the definitions, then recode every ticket from its raw text without consulting the first-pass labels. Resolve each disagreement by the written rules. If a rule changes, recode all tickets under the new version.

Counting rules:
- Count distinct ticket IDs. A repeated ID counts once per category. Different IDs reporting the same incident each count.
- A ticket describing two independent failures counts in both categories. A symptom and its consequence count as one failure.
- Put failures too vague to classify in a category named "Unclear failure" instead of forcing a fit.

Requirements:
- The eventual answer must be only CSV, with exactly this header: category,count,evidence_ids
- Use ticket IDs as evidence. List every counted ID, separated by semicolons within evidence_ids.
- Order rows by count, highest first, with ties in alphabetical order by category. If no ticket describes a failure, return only the header.
- Keep commas out of category names so that no field needs quotation marks.
- Do not include customer names, quotes, Markdown, a preamble, or extra columns.
- Do not contact customers.

With my approval only: share the ticket text, the category definitions, and the finished CSV with one support-operations reviewer who did not do the classification.
With my approval only: provide a validation note, separate from the CSV answer, giving the judge's result and any unverified categories.
First check: the ticket text has been supplied and every ticket has a unique, readable ID. If the text is missing or a ticket lacks an ID, ask me before producing the CSV.
First check: the support-operations reviewer is available and permitted to see the ticket text. If not, finish the CSV and treat the category assignments as unverified.
Judge: a CSV parser and a support-operations reviewer other than the author check the finished work: the parser confirms the exact header, three fields per row, the specified row order, each count equal to the number of distinct IDs in its row, and every ID present in the supplied tickets; the reviewer reads every ticket against the frozen definitions, tries to overturn its assignment or exclusion, and confirms that no failure is omitted, no category combines failures needing separate investigation, no two categories describe the same failure, no unsupported cause is named, and the answer contains no customer names, quotes, Markdown, preamble, or extra columns. Pass only if every criterion is met; a header-only CSV passes when the reviewer confirms that no ticket describes a failure.
```

- `altitude`: moves from a list of common complaint topics to a ranking of distinct failures that a team can investigate and fix. The output is still the same three-column CSV.
- `depth`: classifies from raw ticket text by the failure described, which tests whether subject lines and customer labels name the real problem.
- `depth`: freezes the definitions and recodes every ticket, which catches inconsistent assignments. This adds a second full pass over the tickets.
- `depth`: sets rules for repeated IDs, tickets with several failures, vague tickets, and ties, so the counts can be reproduced.
- `depth`: separates IDs with semicolons and keeps commas out of category names, so the CSV parses without quotation marks.
- `depth`: adds a judge that checks the CSV mechanically and the classifications independently. The review requires sharing ticket text, so it is behind approval.
- `depth`: offers a separate validation note, behind approval, because the CSV-only answer has no place to report unverified results.
- `range`: borrows codebook development and constant comparison from qualitative research to find categories that should be split or merged.
- `range`: borrows the case definition from epidemiology to keep non-failure tickets from inflating the counts.
- `range`: has the reviewer try to overturn assignments, a red-team check on the ranking before anyone acts on it.
- Skipped: none.
- Owner actions: supply the ticket text with IDs; confirm or remove the "Assumption:" line; name a reviewer and approve sharing the material, or accept unverified category assignments; decide whether you want the separate validation note.
