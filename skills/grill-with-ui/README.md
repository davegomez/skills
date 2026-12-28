# grill-with-ui

A skill for coding agents that moves a "grilling" design interview out of the terminal and
onto a local browser page. The agent asks its questions on one page, each with lettered options
and a marked recommendation. You answer them in any order, defer or reopen them, discuss
any single one in its own thread without losing the rest of the session, and press one
button, **Send to Agent**, to ship everything you staged as a single turn. At the end the
agent writes an exhaustive design doc for the topic.

Under the hood it is small on purpose: TypeScript that runs as it is, one HTML page with its
design system and a small visual kit, no dependencies, no build step. The agent owns
`state.json` and changes it only through `sh grill.sh patch`, sending just what changed as a
small JSON patch that the script merges, validates, and writes atomically; a whole-file rewrite would put
the entire state (60 KB by the end of a long grill) into the agent's context on every turn. The page appends
one line per Send to `events.jsonl`; the server that serves the page is also the process
whose output a persistent Monitor delivers to the agent. In wait mode the agent must keep
its foreground listener active; a page server alone cannot wake an ended agent turn.
Submissions made while the agent is not listening remain queued for resume.

## Install

```sh
npx skills add davegomez/skills --skill grill-with-ui
```

Add `-g` to install it for all your projects. `npx skills update grill-with-ui` gets a new version.

The skill is a plain [Agent Skills](https://agentskills.io) folder (`SKILL.md` plus
its scripts and one page), so you can also install it by hand: put this folder where your
agent looks for skills, under the name `grill-with-ui`. A symlink keeps `git pull` as the
update path; copying the folder works too. [Bun](https://bun.sh) is the only
requirement, and Node 24 or newer works in its place.

```sh
git clone https://github.com/davegomez/skills ~/Projects/davegomez-skills
ln -s ~/Projects/davegomez-skills/skills/grill-with-ui ~/.claude/skills/grill-with-ui   # Claude Code (Cursor reads it too)
ln -s ~/Projects/davegomez-skills/skills/grill-with-ui ~/.agents/skills/grill-with-ui   # Codex, Gemini CLI, Cursor, Copilot
```

If a `grill-with-ui` folder is already there, remove it first: `ln` puts the link inside an
existing folder.

Where each agent looks, and how to start a grill once it is there:

| Agent | User-level folder | Project-level folder | Start a grill |
|---|---|---|---|
| Claude Code | `~/.claude/skills/` | `.claude/skills/` | `/grill-with-ui <topic>` |
| Codex (CLI, IDE) | `~/.agents/skills/` | `.agents/skills/` | `$grill-with-ui <topic>` |
| Gemini CLI | `~/.gemini/skills/` or `~/.agents/skills/` | `.gemini/skills/` or `.agents/skills/` | say "grill with ui: <topic>"; accept the activation prompt |
| Cursor | `~/.cursor/skills/` or `~/.agents/skills/` (also `~/.claude/skills/`) | `.cursor/skills/` or `.agents/skills/` | `/grill-with-ui <topic>` in Agent chat |
| GitHub Copilot (CLI, VS Code, JetBrains) | `~/.copilot/skills/` or `~/.agents/skills/` | `.github/skills/`, `.claude/skills/`, or `.agents/skills/` | say "grill with ui: <topic>" |
| Any other agent that reads `SKILL.md` | its skills folder | | say "grill with ui: <topic>" |

Paths are from each product's documentation as of September 2026; `/skills` (Codex,
Gemini CLI) or the agent's skill picker will show whether the install landed. The skill's
description names the phrase "grill with ui", so plain language works on every agent.

What the agent needs at run time:

- **A shell tool, and Bun or Node 24+.** Claude Code is woken per Send by its persistent Monitor
  tool. Agents without one use **wait mode**: `serve --detach` starts the page server,
  and a foreground `wait` loop receives sends. Follow [Wait mode](wait-mode.md)
  for startup, harness fallback, and turn-boundary requirements.
- **Optionally a subagent tool**, for Visualize. See [Use](#use) for the drawing modes;
  without a subagent tool, the agent draws inline.

### With Matt Pocock's skills

When the `grilling` and `domain-modeling` skills from
[`mattpocock/skills`](https://github.com/mattpocock/skills) are both available to the agent, the
grill follows them, as Matt's `grill-with-docs` does. You can keep that skill installed and use
either one. This grill reads your glossary and ADRs before round 1, writes each settled term to
the glossary during the grill, and offers an ADR for each durable decision as a question on the
page. Without them, the grill is standalone and writes only the design doc. **Terms**
says which of the two is in use. A round has at most three questions in both.

## Use

In any project:

```
/grill-with-ui <topic you want grilled>
```

The agent opens the page in your browser and prints its URL too, in case no browser
could be opened (a headless or remote machine).

The page shows one question at a time, with everything about it on one screen. The list on the
left has each question, its state, and the letter of your answer. The question is in the
middle, with its options and the recommendation. Its pros and cons and its discussion are on the
right. On a small window the discussion moves below the question, and on a phone **Question 4 of
8** opens the list.

Each state has its own color in the list: teal is staged, yellow is sent, green is decided, grey
is deferred, and red is reopened. An open question has no color. The option that you select
has the color of its question.

- **Answer** with an option or in your own words. "Select 1 or more" marks a question that
  takes a set. **Accept** takes the recommendation; a question to decide carefully with single-choice
  options has no Accept, so you select the option yourself. Your own words are staged only when you press
  **Stage text** (or ⌘↩ in the field); until then the bar names the question and Send leaves the
  text in its field.
- **Next open question** goes to the next one that waits for you, and stays in the same place.
- **Discuss** a question in the field on the right, **Defer** it, or **Reopen** a settled one.
  The list says **New reply** when the agent answers on a question that is not on the screen.
- **Explore deeper** goes to the agent at once. The pros and cons of each option appear above
  the discussion.
- **Send N to Agent** (⌘↩) ships everything that is staged in one turn, with the text left in
  any discussion or feedback field. If it fails, everything stays staged.

Staged items and typed text survive a reload. You can read and stage while the agent works;
the next Send waits until it is ready. The bar says what the agent does, and when no agent
listens.

Each question has an **importance level** (Decide carefully, Your call, Check, or Skim) and a
short reason. Select the level to read what the levels mean. The list names the first two, and
one button accepts all the low-stakes answers together. At the bottom of each
option, small labels name the axes (user experience, technical correctness, risk, and cost). The
circle beside each one is full for good, half for mixed, and empty for poor. A short line means that
the axis does not apply. The agent sets its own axes at the start when
those do not fit the topic. A Your call question is taste, so it shows **My lean** and no ratings.

**Visualize** asks the agent for one picture of the design so far: an interactive HTML
prototype when the topic is a UI, an architecture or flow diagram otherwise. When the topic is
a change to an existing app, the prototype is drawn inside the real page it changes, with the
app's own look. The page tells you when the visual is ready, and **Open the visual** at the top shows it
with its own feedback. Undecided parts are drawn from the recommendations and marked "assumed".
Feedback ships with your next Send and redraws the visual; a note that contradicts an answered
question reopens that question rather than silently changing your answer. Ordinary answers do
not redraw it. When decisions change what it shows, the page says that it is older than your
last decisions, and **Draw it again** requests a new version.

**Use subagent**, joined to **Visualize**, is on by default: the
agent briefs a subagent, so the markup stays out of the interview's context and the interview
goes on while it is drawn. Set it to off at the end of the grill for a faster visual, drawn in
the agent's own turn; Send then waits until it is done. The choice is kept per grill and is read
when the request is sent. Finish copies the final visual next to the design doc as
`docs/<topic>-visual.html`.

The button at the end of the header changes the theme: system, light, or dark. Every grill uses
the same theme.

**Finish grill** asks once, then sends everything that is staged; the agent writes the design
doc to the path shown beside the topic (default `docs/<topic>-design.md` in your
project) and stops.

To pick up an unfinished grill, in the same project:

```
/grill-with-ui resume
```

If the agent crashed or was closed, sends you made in the meantime are replayed on resume,
and the page tab you still have open reconnects on its own. Resume does not open a second
tab; if you closed yours, open the URL the agent prints.

An unfinished, reachable page shows **No agent is listening · sends will queue until it
resumes** with a hollow amber dot when listener information confirms inactivity and the
agent is not marked as working. A send then reads **Sent #N · queued until an agent listens**.
The warning is hidden when listener information is unavailable; its absence alone does not
guarantee that an agent is listening.

## Files

Session state lives outside your repo, so there is nothing to gitignore:

```
~/.grill-with-ui/
  ui.json        global UI prefs shared by every grill (theme)
  sessions/<project-key>/<YYYYMMDD-HHMMSS>/
    state.json     written only by the agent, through `patch` (questions, recommendations, threads, status)
    events.jsonl   appended only by the page, one line per Send
    server.json    url, port and pid of the running server
    listener.json  heartbeat written by a running `wait`
    serve.log      server output from `serve --detach`
    visual.html    the prototype or diagram, served at /visual
```

`<project-key>` is the git common root of the project with slashes turned into dashes, so
every worktree of a repo sees the same sessions; outside git it is the working directory.

In this folder: `grill.sh` (starts the CLI in Bun or Node), `server.ts` (the CLI) with `lib/`
(sessions, patches, validation, the server), `page/` (the page: its state, views, components, styles and fonts, inlined by the server), `kit/`
(the look, interactions and diagram layout of a visual, inlined by the server),
`visual-brief.md` (how the visual is drawn), and `SKILL.md` with `mattpocock.md`, `standalone.md`,
`visualize.md`, `wait-mode.md` and `finish.md` (the prompt the agent follows).

## Server commands

`grill.sh` runs `server.ts` in Bun, or in Node 24 or newer when Bun is not installed. It starts Bun
without the `.env` and the `bunfig.toml` of your project, because a `preload` there is code that
Bun would run. Node prints an ExperimentalWarning on stderr when it serves the page or exports a
visual. It is harmless.

```
sh grill.sh new      --rules mattpocock|standalone --topic T [--intent I] [--doc P]
                                                          create a session, print its folder
sh grill.sh serve    --session DIR [--port N] [--host ADDR | --lan] [--open | --open-command P] [--detach]
                                                          serve the page; print one line per Send
                                                          (--detach: in the background, output in serve.log)
sh grill.sh sessions [--all]                               list this project's sessions
sh grill.sh pending  --session DIR                         print sends past agent.handled
sh grill.sh wait     --session DIR [--after N] [--timeout S]  block until the next send (exit 3 on timeout)
sh grill.sh url      --session DIR [--timeout S] [--all]   print the running server's url (--all adds the LAN URL)
sh grill.sh patch    --session DIR [--file P] [--ack N]    apply a JSON patch (stdin or P) to state.json
sh grill.sh export   --session DIR --to PATH               write the visual as one standalone file
```

Loopback is the default. Pass `--lan` when you answer from a second machine on the
same network: the server listens on the LAN interface and `url` prints the LAN address
next to localhost. Without `--lan` no LAN socket opens and no LAN URL prints, so a grill
never reaches beyond its own machine by accident. LAN mode mints a random per-serve
token and puts it in the LAN URL (`http://<ip>:<port>/?t=<token>`); every request from a
non-loopback address needs it, including `/`, `/state`, `/visual`, `/events`, and `/send`,
while loopback requests work exactly as before. Treat the LAN URL like a password: anyone
with it can read the session and send to the agent, so share it only with the answering
machine. The token is fresh on every serve.

`--open` opens the live page in a browser once the server is listening. The skill passes it
when it starts a grill, not on resume (your open tab reconnects) and not with `--lan` (you
answer from the other machine). It is best effort: without a usable opener a one-line note
goes to stderr, the server keeps running, and stdout carries the same ready-then-sends
lines as ever. `--open-command P` runs `P` with the URL as its argument instead of the OS
opener.

`--detach` runs the same server in the background with its output in `serve.log`, prints
its ready line (with `lanUrl` under `--lan`) once it listens, and exits. Every other flag
goes to the background server, so `--open` opens the page once, from it. A server already
running for the session is reported with `"already": true` instead of doubled, and opens
nothing.

`patch` merges by the rules in `SKILL.md` ("Patching state.json"). With `--ack N` it first copies
the answers, defers, reopens and messages of every send up to N out of `events.jsonl`, so the
agent never writes them out again. A bad patch exits
non-zero and leaves the file untouched; a good one prints one short summary line, never the
state.

By default `serve` listens on 127.0.0.1. Every route requires a Host header matching
`127.0.0.1:<port>`, `localhost:<port>` or `[::1]:<port>` (case-insensitive), or the host of
a URL the server printed (the LAN URL, or the `--host` address); other values receive 403.
The IPv6 spelling is accepted as a header, but the server does not listen on `::1`. This
prevents a web page that points its hostname at your machine (DNS rebinding) from reading
the session. In LAN mode a request from a non-loopback address that carries a valid token
may use any Host, so the page also works opened as `http://<name>.local:<port>/?t=<token>`;
a loopback request never gets that pass. The port is required: avoid `--port 80`, since
browsers omit that default port from Host and are refused. Local clients such as curl
remain trusted: POSTs without an Origin header are allowed after the Host check.

`/visual` is sent with `Content-Security-Policy: sandbox allow-scripts`: its scripts run
with an opaque origin, even when opened in a separate tab. They cannot read the grill's
session responses or submit an accepted Send. This sandbox does not disable networking;
the [visual brief](visual-brief.md#the-file) defines the artifact's offline requirements.
POST bodies over 1 MB on `/send` and `/theme` are refused with 413.

`GRILL_HOME` overrides `~/.grill-with-ui`.
