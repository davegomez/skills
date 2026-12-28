# Rules from Matt Pocock's skills

Call the Skill tool twice, for `grilling` and `domain-modeling` (without a Skill tool, read their
`SKILL.md` files). If either does not load, use [`standalone.md`](standalone.md) and its `rules`
value instead.

Those skills decide what to ask, when the tree is walked, and what to write in the glossary and
ADRs. This skill decides where it happens: on the page. Where they meet:

- **Questions** take the page's shape and its limit of three per round, in place of the chat
  format and the whole frontier. The rest of the frontier waits for a later round. **Accept** is
  the user's "yes".
- **Before round 1**, read the glossary and the ADRs that touch the topic. Seed `terms` with the
  glossary terms the grill will use. What an ADR settles is a fact, not a question; to reopen
  one, name the ADR in the `body`. A project that still has the older `CONTEXT.md` or
  `CONTEXT-MAP.md` keeps its glossary there: read and update that file rather than start a second
  one.
- **Challenges** go on the page: a term that conflicts with the glossary, a fuzzy term, or a claim
  the code contradicts is a question of its own, or a reply when it came up in a thread.
- **A settled term** goes into the glossary file and `terms` while you handle the send that
  settled it, before the closing patch.
- **An ADR offer** is a question in the round after a `durable` decision is answered: level
  `skim`, `deps` naming the decision, no ratings, options such as "**Record it as an ADR.**" and
  "**Leave it in the design doc.**". One question covers all the decisions that one send settled.
  Write the ADR while you handle the send that accepts it. The tree is walked once every offer is
  answered.
- **Finish** is the user's confirmation of a shared understanding. Until then, the glossary and
  the ADRs are the only project files you change.
