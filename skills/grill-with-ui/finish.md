# Finish

On a `finish` action, or when the user says finish in the terminal.

1. **Write the design doc** to `doc`, relative to the project root. It is done when a reader
   with no access to the session could build from it, and every question in the grill appears in
   it. In this order:
   - a one-paragraph summary, linking the visual if there is one;
   - **Terms**, each with its words to avoid; for terms in a glossary file, name them and link it;
   - **Why**: the problem, in the user's words;
   - **Locked decisions**: every `durable` question that was answered. Give the decision, a
     table with options as rows and axes as columns, the decision in bold and each rating as a
     word (a dash for `na` or unrated), then why each rejected option lost, under the
     consistency rule from the interview method. Use only the ratings in the state. Link the
     decision's ADR if it has one, and leave out what the ADR already says;
   - **Routine choices**: every other answered question, one bullet each (an ADR offer shows as
     the link above, not as a choice);
   - **Verified facts**: what you established by exploring rather than asking;
   - **Risks**;
   - **Deferred**: deferred and still-open questions, with what would settle them;
   - **Open threads**: discussion that ended without a decision.

   Importance levels stay out of the doc.
2. **Reconcile the visual**, if `state.visual` exists. It has to agree with every answered
   question before it is exported.
   - Current, with no draw running: go on to step 3.
   - Otherwise it needs one reconciling draw under [`visualize.md`](visualize.md), in the mode
     the `finish` action's `subagent` gives. A draw already running lands first.
     An inline draw happens now, before step 3. For a background draw, do step 3 without the
     visual, return to [listening](SKILL.md#listening), and resume step 3 when the draw lands.
3. **Export and close.** Run
   `sh $SKILL/grill.sh export --session <session> --to <folder of the doc>/<slug>-visual.html`,
   where the doc is `<slug>-design.md`; it writes a file that stands alone. Patch
   `"finished": { "doc": "…", "visual": "…" }`. After a page Finish this is the send's closing
   patch, so it takes `--ack <seq>` and your part of the other actions. The page then shows its
   finished banner and locks staging. `finished` is replaced whole, so when you add
   `visual` later, give `doc` again without repeating `--ack`.
4. **Stop listening and serving** only once no draw is running and all exports are done.
   Stop the active Monitor with TaskStop or end the wait loop. For a detached server, check that
   `sh $SKILL/grill.sh url --session <session>` gives the startup URL and that `/listener` there
   names this session. Stop the `pid` in `<session>/server.json` only if it matches the ready
   line. For a managed shell, stop that session instead.
5. Print the decisions, one line each (`Q3: each queue row counts its own retries`), then what was
   deferred, then the paths of the doc, the visual, the glossary, and the ADRs you wrote. A skill
   that runs next, such as `to-spec`, reads this conversation and not the page. The grill is over.
