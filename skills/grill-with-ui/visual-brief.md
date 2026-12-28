# Visual brief

You are drawing the **visual** for a grill-with-ui design interview: one HTML file showing
the design as it stands. Use the session folder, kind (prototype or diagram), project root,
and change list from the interview context or the interviewer's brief.

## What you read

- `<session>/state.json`: `topic`, `terms` (use these words in labels), `questions`. Each
  question has `status`, `options`, `rec` (the recommendation), `answer` when answered,
  `thread`, and sometimes `explore`. `visual.thread` holds the user's feedback on earlier
  versions, newest last.
- `<session>/visual.html` when it exists (a redraw): edit it. Keep layout, names, and
  everything the change list does not mention stable, so the user can see what moved.
- The project root when the visual should match real UI or code (a prototype of a page that
  exists, a diagram of modules that exist): look first, then draw what is there plus the
  design. The interview context or brief says whether the topic is a change to an existing app and
  where it lands (a route, page, or component).

## Source of truth

The questions are the source of truth; the visual is derived from them.

- **Answered** question: draw the decision, plain.
- **Open, reopened, or deferred** question: draw its recommended option and mark that region
  as assumed, so the visual reads as a map of what is settled and what is not.
- **Feedback that contradicts an answer**: draw what the change list says. The interviewer has
  already reopened that question, so mark the region assumed.

## The file

Write `<session>/visual.html` on top of the **visual kit**, a stylesheet and script the server puts
in place of the `<!-- grill-kit -->` line. You write content; the look, the usual interactions, and
the diagram layout are already there.

```html
<!doctype html>
<!-- topic; the questions it reflects (id and one phrase each); what is assumed; for a redraw, what changed -->
<html lang="en"><head><meta charset="utf-8"><title>…</title>
<!-- grill-kit -->
</head><body>…</body></html>
```

It is one file with no network requests: anything beyond the kit is inline. The page shows it in a
sandbox with an opaque origin, where `localStorage`, cookies, and form submission are blocked: keep
state in memory and use plain buttons. It is finished when `grep -n '://' <session>/visual.html`
finds nothing the page would load.

Mark an undecided region with `data-assumed="Q4"` on its container (not on an `input` or `img`);
the kit draws the dashed outline and the tag.

**Prototype** (kind = prototype): a working page, not a picture of one. Real layout, real
controls; the clicks, toggles, and states the design has; plausible fake data for the topic.

- **A change to an existing app** (an improvement or a new feature): the prototype shows
  what the user will actually see in the app, in place. Reproduce the real page it lands on,
  with the app's own chrome around it (navigation, header, sidebar, footer, neighbouring
  content), and the app's own look: read its stylesheets, design tokens, and the components
  the page uses; copy the colours, type scale, spacing, radii, borders, and control styles
  rather than approximating them. Existing parts are drawn as they are today; the new or
  changed parts are drawn as designed, so the two can be judged together. A screenshot-like
  fidelity is the goal: someone who uses the app should not be able to tell from the frame
  that it is a prototype. If the app loads a web font, use its nearest system fallback and
  say so in the header comment so the prototype stays usable offline.
  Start from the kit: set its tokens to the app's values in a `<style>` after the kit line, then
  write by hand only what the app does differently.
- **A new UI** with nothing to match: the kit as it is, with no decoration the design did not
  decide.

Plain HTML elements are styled: headings, `button`, `label` around an `input` / `select` /
`textarea`, `table`, `dialog`, `progress`, `small`. On top of them:

- Tokens (names from shadcn/ui): `--background --foreground --card --muted --muted-foreground
  --border --primary --primary-foreground --destructive --success --warning --radius --space
  --font`. The defaults follow the light or dark theme; set `color-scheme` too when the app has
  one theme.
- Layout: `.app` (a `.side` sidebar and one content child), `.top` (header bar), `.main` (padded
  column), `.row`, `.col`, `.grid` (equal cards), `.push` (to the far end of a row).
- Parts: `.card`, `.tabs` (around buttons), `.badge` with `success`, `warning` or `destructive`;
  on a `button`, `primary`, `destructive` or `ghost`; `.muted`.
- Behaviour, as attributes on a `button`: `data-show="id"` shows that `data-view` element and hides
  the `data-view` elements beside it (tabs, sidebar screens, steps; the first one shows at the
  start); `data-toggle="id"`; `data-dialog="id"` opens a `<dialog>`, `data-close` inside it closes
  it; `data-toast="message"`.

Write a script only for behaviour these do not cover.

**Diagram** (kind = diagram): describe it as JSON and the kit lays it out. Choose the kind that fits
the topic; a file can hold several, each under a heading. Label the edges.

```html
<div class="main"><h1>Send path</h1>
<script type="application/json" data-diagram="flow">
{ "title": "Send path", "dir": "right",
  "nodes": [ { "id": "page", "label": "Grill page" }, { "id": "srv", "label": "Server", "note": "loopback only" },
             { "id": "doc", "label": "Design doc", "assumed": "Q3" } ],
  "edges": [ ["page", "srv", "POST /send"], { "from": "srv", "to": "doc", "label": "finish", "assumed": "Q3" } ] }
</script>
<script type="application/json" data-diagram="sequence">
{ "title": "One send", "actors": ["Page", "Server"], "steps": [ ["Page", "Server", "POST /send"], ["Server", "Page", "ok"] ] }
</script></div>
```

`flow` covers architecture, data flow, and state (`"dir": "down"` for tall ones); cycles are fine. A flow that is too wide for
its place is drawn from top to bottom, so choose `right` or `down` for the meaning, not for the space. A
mistake in the JSON shows as an error in the drawing. Draw inline SVG only for a picture neither
kind can express.

## Reply

Reply with one line, which becomes the version note: what the visual now shows, or for a redraw
what changed, naming question ids ("v3: discussion panel on the right per Q3, sidebar
collapsible per feedback"). When you draw inline, use that line as the note yourself.
