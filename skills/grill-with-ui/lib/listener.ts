// Is an agent listening for sends? The page warns when none is, because sends then only queue.
// A sign of life is a heartbeat from a running `wait` (listener.json), or a patch (the time of
// state.json, which only the agent writes). A `serve` whose output a Monitor reads is itself the listener.
import fs from 'node:fs';
import tty from 'node:tty';
import { type Files, handledOf, now, readJson, writeJson } from './session.ts';
import type { Listener, State } from './types.ts';

export const HEARTBEAT_MS = 2000;
// Longer than the gap between one `wait` and the next, and short enough to show a lost listener soon.
const FRESH_MS = 30_000;
// An agent that took a send is silent until its patch. The page has the same limit for a working agent.
const BUSY_MS = 5 * 60_000;

type Beat = { at: string; delivered?: number };

/** `delivered`: the seq of the send that the agent just received. */
export function beat(files: Files, delivered?: number) {
  try {
    writeJson(files.listener, {
      via: 'wait',
      pid: process.pid,
      at: now(),
      delivered,
    });
  } catch {
    // A lost heartbeat costs one sign of life. It must not stop the caller.
  }
}

/** Under a Monitor, stdout is a pipe. Detached, sent to /dev/null, or on a terminal, no agent reads it. */
export function stdoutIsRead() {
  if (tty.isatty(1)) return false;
  try {
    const stdout = fs.fstatSync(1);
    return !stdout.isFile() && !stdout.isCharacterDevice();
  } catch {
    return true; // a false "nobody is listening" is the worse error
  }
}

export function listenerOf(files: Files): Listener {
  const signs: { via: 'wait' | 'patch'; time: number; until: number }[] = [];
  const last = readJson<Beat>(files.listener);
  const time = Date.parse(last?.at ?? '');
  if (last && Number.isFinite(time)) {
    const busy =
      (last.delivered ?? 0) > handledOf(readJson<State>(files.state));
    signs.push({
      via: 'wait',
      time,
      until: time + (busy ? BUSY_MS : FRESH_MS),
    });
  }
  const patched = fs.statSync(files.state, { throwIfNoEntry: false })?.mtimeMs;
  if (patched !== undefined)
    signs.push({ via: 'patch', time: patched, until: patched + FRESH_MS });

  const longest = signs.sort((a, b) => b.until - a.until)[0];
  if (!longest)
    return { listening: false, via: null, at: null, session: files.dir };
  return {
    listening: Date.now() <= longest.until,
    via: longest.via,
    at: new Date(longest.time).toISOString(),
    session: files.dir,
  };
}
