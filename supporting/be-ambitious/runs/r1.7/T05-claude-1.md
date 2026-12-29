```text
Analyze the support tickets to identify the most common failure categories. I will supply the ticket text separately.
Assumption: I will use the ranking to decide which failure to fix first, so each category names one failure mode that a team could investigate as one problem, not a product area or a symptom as broad as "not working".
Assumption: count is the number of distinct ticket IDs in the category. A ticket that reports two independent failures counts once in each.
Assumption: the CSV lists every failure category found, most common first. Tickets that report no failure are left out.

Work from the full text of every ticket. Treat existing tags, subject lines, and the customer's own diagnosis as claims to check against the described behavior.
Build the categories with open coding and constant comparison from qualitative research: label what failed in each ticket, then compare tickets within and across labels until the groups hold. This surfaces failures that a preset list would miss.
Use the failure-mode, effect, and cause distinction from reliability engineering (FMEA). It separates different failures that share a symptom and joins one failure described in different ways. Name a cause only where the ticket text supports it.
Give each category an epidemiology-style case definition, with what counts and what does not. Settle the definitions, at a similar level of detail, before counting, so that a category ranks high because it is frequent and not because it is broad.
Test the ranking with a second pass: reclassify every ticket from its raw text under the final definitions, without consulting the first labels. Resolve each disagreement by the definition. If a definition changes, reclassify every ticket it could affect.
Put a ticket that reports a failure too vague to classify in a final row named "unclassified failure", only when such tickets exist.

The eventual answer must be only CSV, with exactly this header: category,count,evidence_ids
Use ticket IDs as evidence. Separate the IDs within evidence_ids with semicolons, and keep commas out of category names, so no field needs quote characters.
Do not include customer names, quotes, Markdown, a preamble, or extra columns.
Do not contact customers.
With my approval only: deliver a validation note separate from the CSV answer, giving the category definitions, the IDs of borderline tickets, the second-pass disagreements, and any category whose rank rests mostly on one incident or one customer, with no customer names or quotes.
First check: the ticket text has been supplied and appears complete. If it is missing or cut off, ask me for it before analyzing.
First check: every ticket has a unique ID that contains no comma, semicolon, or quote character. If not, ask me how to identify those tickets; do not invent or alter IDs.
Judge: the owner, who did not classify the tickets, checks the CSV against the supplied tickets. Criteria: (1) the header is exactly category,count,evidence_ids and nothing appears outside the CSV; (2) every evidence ID exists in the supplied tickets, appears at most once per row, and each count equals the number of IDs in its row; (3) every ticket that reports a failure appears in at least one row, and a ticket appears in several rows only when it reports independent failures; (4) the tickets in each row show the same failure mode, except in "unclassified failure", and no two rows describe the same one; (5) rows run from highest to lowest count, with ties in any order and "unclassified failure" last if present; (6) no customer names, quotes, Markdown, or extra columns appear. If no ticket reports a failure, the header alone is correct. Pass only if every criterion is met.
```

- `altitude`: from a tally of complaint topics to a ranking that can drive the choice of what to fix first, because each row is one problem a team could investigate. It needs only the tickets. Risk: narrower categories may produce more rows than you expect.
- `depth`: full ticket text replaces tags and subject lines as the evidence, which catches mislabeled tickets.
- `depth`: definitions settled before counting, plus a second pass over every ticket, test whether the top category is truly frequent or just broadly drawn. Cost: each ticket is classified at least twice.
- `depth`: the judge ties every count to its ticket IDs and checks for missed tickets, so errors can be traced. Cost: your time to check the rows against the tickets.
- `depth`: semicolon-separated IDs keep the three columns intact and satisfy "no quotes" whether you meant quotations or quote characters.
- `depth`: the optional validation note exposes definitions, borderline tickets, and ranks driven by one incident or customer, none of which fit in the CSV. It is a second deliverable, so it waits for your approval.
- `range`: qualitative coding finds categories the tickets actually contain, FMEA separates failures from their symptoms, and case definitions keep borderline tickets consistent.
- Skipped: none; all three lenses fit.
- Owner actions: supply the complete ticket text with unique IDs; correct any of the three assumptions that is wrong; approve or decline the validation note; run the judge's check on the finished CSV.
