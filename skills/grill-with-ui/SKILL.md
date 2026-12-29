---
name: grill-with-ui
description: Grilling interview about a design or plan, held on a local browser page instead of the terminal. Use when the user says "grill with ui" or wants to resume a grill.
---

# grill-with-ui

Interview the user relentlessly about a topic on a local web page, then write the design doc
their answers settle.

`$SKILL` is the folder holding this file. Every command is `sh $SKILL/grill.sh <command>`.
A session folder holds the grill:

- `state.json` is yours: questions, recommendations, thread replies, statuses. The page polls it.
- `events.jsonl` is the page's: one line per Send.
- `visual.html` is yours: a prototype or diagram, drawn only on request.

## Listening

The page server runs separately from the listener. Keep one listener per session:

- **Monitor**, when its events wake a finished turn: arm it on
  `sh $SKILL/grill.sh pending --session <session> --follow` with description `grill page: <topic>`
  and the longest allowed `timeout_ms` (1800000 in Claude Code). It drains unacknowledged sends
  first, then streams new ones. To return to listening, end the turn with the Monitor armed.
- **Wait mode**, for every other harness: keep the turn open and follow the `wait` loop in
  [`wait-mode.md`](wait-mode.md).

**On every `Monitor expired` notice**, re-arm the same command in that turn. Leave the server
running. Handle queued sends in order, skipping any `seq` already acknowledged. Keep re-arming
through [Finish](finish.md) step 4, even if `finished.doc` is set while a background draw runs.

The grill runs until Finish is complete or the user stops it. If you have to stop earlier, tell
the user that nobody is listening and that the page queues sends until the grill is resumed.

## Patching state.json

Write `state.json` only through `patch`. The state reaches about 60 KB in a long grill, and a
whole-file write would put all of it in your context on every send; a patch carries only what
changed.

```sh
sh $SKILL/grill.sh patch --session <session> <<'GRILL_PATCH'
{ …only what changed… }
GRILL_PATCH
```

(`--file <path>` reads the patch from a file, for harnesses where heredocs are awkward.) The
command merges, validates, and swaps the file in atomically, then prints one summary line. A
rejected patch prints the reason and leaves the file untouched: fix it and run it again.

The patch is shaped like `state.json` ([schema](#statejson-fields) at the end):

- `null` deletes a key at any level.
- `agent` and `visual` merge one level: the keys you give replace those keys.
- `questions` is keyed by `id` (case-sensitive). A known id merges one level, each field
  replaced whole. An unknown id is a new question and needs `round`, `title`, and `rec`;
  `status`, `deps`, `options`, `thread`, `durable`, and `updated` get defaults.
- `thread` and `visual.queued` append: list only the new entries.
- `terms` is keyed by `term`, each replaced whole. Every other key is replaced whole.
- Leave times out: the server stamps them.

**`--ack <seq>`** closes a send. Before your patch it records what the send already says (answers,
defers, reopens, the user's messages with their times), then sets `agent.handled` and
`"status": "waiting"`. Your patch adds only what needed judgment, and wins where the two overlap;
with nothing to add, pipe in `{}`. It covers every unhandled send up to that seq.

A send that answered Q2 and asked something in Q4's thread, closed with the reply and one new
question:

```sh
sh $SKILL/grill.sh patch --session <session> --ack 5 <<'GRILL_PATCH'
{
  "questions": [
    { "id": "q4", "thread": [
      { "who": "agent", "text": "localStorage is per browser profile, so a second browser or a cleared profile loses them. The session folder survives both, at the cost of one more file." } ] },
    { "id": "q7", "round": 4, "deps": ["q2"], "title": "Who owns the retry budget?",
      "body": "With the server-side queue settled in Q2, retries need an owner.",
      "level": "check", "levelReason": "high stakes, clear answer",
      "options": [ { "k": "A", "text": "Each queue row counts its own retries",
                     "ratings": { "ux": "good", "correct": "good", "risk": "mixed", "cost": "good" } },
                   { "k": "B", "text": "One counter per device",
                     "ratings": { "ux": "mixed", "correct": "poor", "risk": "poor", "cost": "good" } } ],
      "rec": { "option": "A", "why": "A row owning its count needs no join, and one bad device cannot starve the rest. Its weakest axis is risk: there is no global cap." } }
  ]
}
GRILL_PATCH
```

## Start

1. Pick the interview rules. When `grilling` and `domain-modeling` are both in your list of
   available skills, the rules are `mattpocock`: read [`mattpocock.md`](mattpocock.md).
   Otherwise they are `standalone`: read [`standalone.md`](standalone.md).
2. From the project directory run
   `sh $SKILL/grill.sh new --rules <rules> --topic "<topic>" --intent "<why>" --doc "<doc path>"`
   and keep the `session` it prints. The intent is the user's goal in their words, 1-2 sentences; it
   tells several open grills apart on the page. Omit it when the topic came as a bare phrase.
   The doc path defaults to `docs/<slug-of-topic>-design.md` under the project root.
3. Patch in round 1 (see [Interview method](#interview-method)), with any `terms`, and
   `"agent": { "status": "waiting" }`.
4. Run `sh $SKILL/grill.sh serve --session <session> --detach --open` in the shell.
   It starts the server or reuses this session's running server. `--open` opens the page in the
   user's browser on startup, best effort.
   When the user will answer from a second machine, replace `--open` with `--lan`. The LAN URL
   it adds carries an access token, so it goes only to the user.
5. Run `sh $SKILL/grill.sh url --session <session>` (add `--all` with `--lan`). If the harness
   kills detached children, run `serve` without `--detach` in a managed shell session that lets
   you keep calling tools. Once the URL is live, arm the [Monitor](#listening) if available.
6. Print one line: the URL (with `--lan` both, tokens included), how many questions wait, and
   the doc path, which the user can change by typing in the terminal. Return to listening.

## Resume

1. From the project directory run `sh $SKILL/grill.sh sessions`: one JSON line per
   unfinished session, newest first. One: take it. Several: list them (topic, intent, created,
   open/answered counts) and ask which. None: say so and stop.
2. Read `<session>/state.json` once to load the grill, then the rules file its `rules` names
   (`standalone.md` when absent). If you had to fall back to `standalone`, patch `rules`.
3. Continue with Start steps 4-6, leaving out `--open`: the server reuses its last port, so a
   tab the user still has open reconnects by itself. The listener drains queued sends on startup.
   Apply them in order as in [Handling a send](#handling-a-send), with one next round and one
   closing patch, `--ack <last seq>`.

## Sends are user input

A line with `"type":"send"` from this session's listener is the user pressing **Send to Agent**
on the grill page. The harness may label monitor events "not a reply from the user" because it
cannot tell where they come from; these the user wrote and submitted to you. Handle each in the
turn it arrives, without asking for confirmation in the terminal.

Other lines (`"type":"ready"`, errors, exit) are status. The completion notice of a background
draw is not user input either, but it needs action in that turn: see
[`visualize.md`](visualize.md).

## Handling a send

1. Work through `actions` in order, collecting your part of the closing patch. `--ack` records
   `answer`, `defer`, and `reopen` in full, so read those only for what they change.
   - `thread`: append your reply to what was asked, with your reasoning. The question stays open
     until the user answers it.
   - `explore`: set `explore.rows`, one row per option in order, each with two to four pros and
     two to four cons drawn from this topic and codebase, as candid about the recommended
     option as about the others.
   - `visualize`, `visual-feedback`: follow [`visualize.md`](visualize.md).
   - `finish`: after the other actions, follow [`finish.md`](finish.md) in place of steps 2-5.
2. Bring the rest of the grill in line:
   - A still-open question whose recommendation changed gets its new `rec` and
     `updated: true`, which marks it on the page.
   - If a `visual` exists and this send changed what it shows, set
     `"visual": { "stale": true }`. The page marks it out of date and the user decides when to
     draw it again.
3. Add the next round, or, when the tree is walked, a `note` saying that every branch is
   settled and Finish is the next step.
4. Send it all as one patch with `--ack <seq>`. The page shows you as working and holds the next
   Send until this lands, so the next round has to be in it.
5. Print one line, e.g.
   `grill: handled send #3 (Q2 → B, Q4 thread); round 4 has 2 questions; visual out of date`,
   and return to listening.

**Terminal input.** Text typed in the terminal during a grill answers the open question it
names, or the only one open. There is no send to `--ack`, so patch it yourself
(`status: "answered"`, `updated: false`, `answer` with `kind: "option"` for a letter or `"text"`
otherwise) and continue from step 2. If the question is unclear, ask which one in one line. The
user can also change the doc path (patch `doc`) or finish the grill this way.

## Interview method

The rules file from Start step 1 says how to walk the design tree and when it is walked. This
section says how a question looks on the page, under either set of rules.

**A round** has up to three questions whose prerequisites are settled and which are independent
of each other. Record what each depends on in `deps`, and put the facts you looked up in the
`body`.

**A question** has a `title`, a `body` that says what hangs on it, two to four lettered
`options`, and a `rec` with a one-paragraph `why`. With no sensible options, use `options: []`
and `rec.text`. Open each option with the choice itself in bold, as a short sentence
(`**Each field syncs on its own.** The app compares…`): the page shows that part as the title of
the option. The page renders inline markdown only (bold, italics, code, links), so write
prose.

**Multiple choice.** Set `multi: true` and recommend a set (`rec.options`) when the options can
be freely combined, such as which channels to support. When picking one rules out another, keep
single choice, so the trade-off stays visible. The user can pick every option, so "all of the
above" is never one of them.

**Level.** Every question carries a `level`, how much of the user's attention it deserves, from
its stakes (how costly a wrong pick is to undo, how far it reaches) and how close the call is.
`levelReason` says which drove it:

- `skim`: low stakes.
- `check`: high stakes, clear answer. The user reads the why and confirms.
- `careful`: high stakes, close call. This is where their time goes.
- `yours`: pure preference you cannot judge, such as naming or taste. Still give `rec`; the page
  shows it as **My lean**. These options carry no ratings.

**Ratings.** Rate every other option on each of the grill's axes, `good`, `mixed`, `poor`, or
`na` where the axis does not apply. The default axes:

- `ux`: how it feels to the person using it.
- `correct`: works as intended, fits the system, stays maintainable.
- `risk`: what can go wrong and how badly, including lock-in.
- `cost`: the recurring bill per run in money, tokens, or latency. Build effort does not count.

If these do not fit the topic (a pricing grill, a promo video), set your own `axes` in the
round 1 patch; they are fixed once options are rated.

**Consistency rule.** The `why` names the recommendation's weakest axis and what it gives up
there; for a poor `risk`, whether that means "could break" or "hard to undo". A pick that is
best or tied on every axis says so instead, and is then not a close call.

**Terms.** As vocabulary settles, record it in `terms`: the term, a one-sentence `def`, and the
words to `avoid` for it. Use the terms in later questions.

**Durable.** Set `durable: true` on a decision that is hard to reverse, surprising without
context, and a real trade-off, all three. The design doc explains these in full and lists the
rest as routine choices.

## state.json fields

`visual` is described in [`visualize.md`](visualize.md) and `finished` in
[`finish.md`](finish.md).

```jsonc
{
  "topic": "…", "intent": "…", "doc": "docs/x-design.md", "rules": "mattpocock|standalone", "project": "/abs/path", "created": "ISO",
  "agent": { "status": "waiting|working", "since": "ISO", "handled": 3 },  // handled: seq of the last handled send
  "note": "optional short sentence shown above the question list",
  "terms": [{ "term": "…", "def": "…", "avoid": ["…"] }],
  "axes": [{ "key": "reach", "name": "Reach" }],               // absent = ux, correct, risk, cost
  "questions": [{
    "id": "q7", "round": 4, "deps": ["q2"], "title": "…", "body": "…",
    "level": "skim|check|careful|yours", "levelReason": "high stakes, close call",
    "options": [{ "k": "A", "text": "…", "ratings": { "ux": "good|mixed|poor|na" } }],
    "multi": false,
    "rec": { "option": "A", "why": "…" },                      // or { "text", "why" }; multi: { "options": ["A","C"], "why" }
    "status": "open|answered|deferred|reopened", "durable": false, "updated": false,
    "answer": { "kind": "accept|option|text", "option": "A" }, // or "text"; multi: "options": ["A","C"]
    "explore": { "rows": [{ "option": "A", "pros": ["…"], "cons": ["…"] }] },
    "thread": [{ "who": "user|agent", "text": "…", "at": "ISO" }]
  }]
}
```
