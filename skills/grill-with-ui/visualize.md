# Visualize

The **visual** is one artifact for the whole grill, at `<session>/visual.html`: a **prototype**
when the topic is a user interface, a **diagram** otherwise. Set which in `visual.kind` and
switch when feedback asks. It is derived from the questions, which stay the source of truth.
[`visual-brief.md`](visual-brief.md) holds the rules for the file itself; whoever draws reads it.

## When to draw

Draw for a `visualize` action (the first click, or Draw it again), a `visual-feedback` action, or
the reconcile in [`finish.md`](finish.md). Each draw covers every decision since the last
version, and one send is at most one draw.

For `visual-feedback`, also append your reply to `visual.thread`; `--ack` records the note. If the note contradicts an **answered** question, the visual follows the note
and the recorded answer stays until the user changes it: set that question to
`status: "reopened"` with `updated: true`, append the quoted note to its `thread`, and make its
`rec` what the note implies.

**One draw at a time**, because two would write the same file. While `visual.drawing` is set,
add a new request to `visual.queued` as one bullet and say so in your reply.

## Who draws

Each draw request, and a `finish` when a visual exists, carries `subagent`, the page's **Use
subagent** checkbox. Missing means `true`.

- `true`: a [background draw](#background-draw). A subagent keeps the markup and any app code it reads
  out of your context, and leaves the user free to go on.
- `false`: an [inline draw](#inline-draw). The user chose speed.

Draw inline too when you have no subagent tool, or are a subagent yourself: a subagent's
background tasks are dropped when its turn ends.

## Background draw

1. Note the modification time of `visual.html`, if it exists. The file's content stays out of
   your context.
2. Launch one general-purpose subagent in the background. Its brief gives:
   - the absolute path of `visual-brief.md`, to read first and follow;
   - the session folder, the project root, and the kind;
   - the context: a change to an existing app (which route, page, or component it lands in), a
     new UI, a diagram of existing code (which modules), or a diagram of a new system;
   - for a first draw, that it works from the questions in `state.json`; for a redraw, the list
     of changes, such as "Q3 answered B: the discussion panel moves to the right third" or
     "feedback: make the sidebar collapsible".
3. Finish the send as usual, with the draw in its closing patch:
   - first draw: `"visual": { "kind": …, "version": 0, "thread": [], "stale": false, "drawing": { "seq": <seq> } }`
   - redraw: `"visual": { "stale": false, "drawing": { "seq": <seq> } }`

   The page shows that a draw is running and Send stays enabled. Handle sends normally
   meanwhile; one that changes what the visual shows sets `stale` as usual, because the running
   draw did not see it.
4. When the completion notice arrives, check that the file is newer than in step 1, then patch
   `"visual": { "version": <version + 1>, "note": "…", "drawing": null }`. The note is the
   subagent's one-line reply. The page reloads the visual only when `version` changes, so a new
   file and a new version always go together. Leave `stale` as it is.
5. Start the [queued draw](#queued-requests) if there is one. Print one line
   (`grill: visual v3 landed`) and return to listening.

**If the draw failed or the file is not newer**, keep the version and tell the user they can
retry. First draw: patch `"visual": null` and a top-level `note`. Redraw: patch
`"drawing": null` and an agent message in `visual.thread`.

## Inline draw

1. Patch `visual` as in step 3 above, on its own and without `--ack`, so the page shows the draw.
2. Read `visual-brief.md` and write `visual.html`.
3. Add `"version": <version + 1>`, the `note`, and `"drawing": null` to the send's closing patch.

## Queued requests

When a draw lands and `visual.queued` is not empty, those bullets are the next change list, and
the newest queued request decides who draws (its `subagent` is in `events.jsonl`). In the patch
that records the landed version, give `"queued": null` and
`"drawing": { "seq": <last handled seq> }` instead of `null`.

For an inline draw also set `agent.status` to `working` in that patch, and back to `waiting` in
the one that records the new version. Leave `handled` alone: those sends are already
acknowledged.

## The visual field

```jsonc
"visual": {
  "kind": "prototype|diagram",
  "version": 3,                                          // 0 until the first draw lands
  "note": "v3: discussion panel moved to the right per Q3",
  "stale": false,
  "drawing": { "seq": 12 },                              // only while a draw runs
  "queued": ["feedback: make the sidebar collapsible"],
  "thread": [{ "who": "user|agent", "text": "…", "at": "ISO" }]
}
```
