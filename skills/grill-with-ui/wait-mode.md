# Wait mode

For harnesses where nothing wakes a finished turn. After [Start](SKILL.md#start) step 6,
hold the turn open and collect each send with `wait`.

## The loop

1. On entry, run `sh $SKILL/grill.sh pending --session <session>` and handle any queued sends
   as in [Resume](SKILL.md#resume) step 3.
2. Run `sh $SKILL/grill.sh wait --session <session> --after <agent.handled>`, with the last
   seq you closed with `--ack` (0 before the first). It exits the moment a send lands.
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
