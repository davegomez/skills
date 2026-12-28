# Wait mode

For harnesses with no persistent Monitor. A running server or background process does not wake a
finished turn, so you hold the turn open and collect each send with `wait`.

## Start the server

In place of the Monitor in Start step 4, run
`node $SKILL/server.mjs serve --session <session> --detach --open`, leaving out `--open` on
resume and with `--lan`. It puts the server in the background, prints its ready line, and exits.
A server already running for the session is reported (`"already": true`) and reused. Output goes
to `<session>/serve.log`.

Use `--detach` rather than a harness background task or a shell `&`, which can hold your turn so
that `wait` never runs. If `url` then finds no server because the harness kills detached
children, run `serve` in a managed shell session that lets you keep calling tools.

## The loop

1. On entry, drain `pending` as in Resume step 3.
2. Run `node $SKILL/server.mjs wait --session <session> --after <agent.handled>`, with the last
   seq you closed with `--ack`. It exits the moment a send lands.
   - Exit 0: handle the send, then wait again with the new `handled`.
   - Exit 3: idle timeout. Wait again.
   - Anything else: find out why. If you cannot recover, tell the user that nobody is listening.
3. When a background draw completes, record it as in [`visualize.md`](visualize.md), then
   resume the wait.

Go straight back to `wait` after each step: the page warns the user when nobody is listening. A
published round or a landed visual is not the end of the grill.

**Long waits.** `--timeout` (480 seconds by default) limits how long the process sits idle; it
does not delay a send. If your shell tool returns a process or session id while `wait` still
runs, poll that same process in steps of 60 seconds or less, so that terminal input and finished
draws are also noticed. Keep one waiter per session. If the harness cannot keep a process
between calls, pass a `--timeout` that fits inside one call.

## Stop the server

When [`finish.md`](finish.md) says to stop, stop the process whose `pid` is in
`<session>/server.json`, once `url` confirms that server is this session's.
