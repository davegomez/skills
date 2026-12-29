// grill-with-ui: one command for each step of a grill. It has no dependencies and no build step.
// grill.sh runs it in Bun, or in Node 24 or later. README.md describes the commands and the files.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import tty from 'node:tty';
import { visualHtml } from './lib/assets.ts';
import { beat, HEARTBEAT_MS } from './lib/listener.ts';
import { applyPatch, recordSends } from './lib/patch.ts';
import { isAlive, type ServerInfo, serve } from './lib/serve.ts';
import {
  die,
  type Files,
  type Flags,
  filesOf,
  HOME,
  handledOf,
  lastSeq,
  now,
  oneLine,
  print,
  readJson,
  readSends,
  reason,
  sendsAfter,
  seqOf,
  sessionOf,
  sleep,
  textOf,
  writeJson,
} from './lib/session.ts';
import { isOpen, RULES, type State } from './lib/types.ts';
import {
  isFields,
  PatchError,
  validateAxesChange,
  validateState,
} from './lib/validate.ts';

/** All worktrees of a repository share its root. Outside git, it is the current folder. */
function projectRoot() {
  const cwd = process.cwd();
  try {
    const args = ['rev-parse', '--path-format=absolute', '--git-common-dir'];
    const shared = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return fs.realpathSync(path.dirname(shared.trim()));
  } catch {
    return fs.realpathSync(cwd);
  }
}
const keyOf = (project: string) =>
  project.replace(/^[\\/]+/, '').replace(/[\\/:]+/g, '-');
const sessionsOf = (project: string) =>
  path.join(HOME, 'sessions', keyOf(project));

/** The local time as YYYYMMDD-HHMMSS. */
function stamp() {
  const date = new Date();
  const local = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  ).toISOString();
  return local.slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
}

function newSession(flags: Flags) {
  // Required, so the agent cannot start a grill before it looks for Matt Pocock's skills.
  const rules = RULES.find((name) => name === flags.rules);
  if (!rules)
    die(
      '--rules is required: mattpocock when the grilling and domain-modeling skills are both available, else standalone',
    );
  const project = projectRoot();
  const folder = sessionsOf(project);
  fs.mkdirSync(folder, { recursive: true });
  const first = stamp();
  let id = first;
  for (let n = 2; fs.existsSync(path.join(folder, id)); n++)
    id = `${first}-${n}`;
  const files = filesOf(path.join(folder, id));
  fs.mkdirSync(files.dir);

  const [topic, intent, doc] = [
    textOf(flags.topic),
    textOf(flags.intent),
    textOf(flags.doc),
  ];
  const created = now();
  const agent = { status: 'working', since: created } as const;
  const state: State = {
    topic,
    intent,
    doc,
    rules,
    project,
    created,
    agent,
    terms: [],
    questions: [],
  };
  writeJson(files.state, state);
  fs.writeFileSync(files.events, '');
  print({ session: files.dir, key: keyOf(project), project, id, doc, intent });
}

function sessions(flags: Flags) {
  const folder = sessionsOf(projectRoot());
  if (!fs.existsSync(folder)) return;
  const rows = fs.readdirSync(folder).flatMap((id) => {
    const files = filesOf(path.join(folder, id));
    const state = readJson<State>(files.state);
    if (!state) return [];
    const {
      topic = '',
      intent = '',
      doc = '',
      created = '',
      finished = null,
      questions = [],
    } = state;
    const open = questions.filter(isOpen).length;
    const answered = questions.filter((q) => q.status === 'answered').length;
    const seqs = { handled: handledOf(state), lastSeq: lastSeq(files.events) };
    return [
      {
        session: files.dir,
        id,
        topic,
        intent,
        doc,
        created,
        finished,
        open,
        answered,
        ...seqs,
      },
    ];
  });
  rows.sort(
    (a, b) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id),
  );
  for (const row of rows) if (flags.all || !row.finished) print(row);
}

/** Each new Monitor starts at the last acknowledgement, not the end of the log. */
function pending(flags: Flags) {
  const files = sessionOf(flags);
  const after = handledOf(readJson<State>(files.state));
  if (flags.follow) return listen(files, after);
  const due = sendsAfter(files.events, after);
  for (const { line } of due) process.stdout.write(`${line}\n`);
  const last = due.at(-1);
  if (last) beat(files, seqOf(last.send));
}

/** Waits for a send, for agents without a Monitor tool. Exit 0: it printed a send. Exit 3: no send came. */
function wait(flags: Flags) {
  const files = sessionOf(flags);
  // Without --after, a send that comes while this process starts counts as seen. So wait mode gives it.
  const after = textOf(flags.after)
    ? Number(flags.after)
    : lastSeq(files.events);
  const deadline = Date.now() + Number(textOf(flags.timeout) || 480) * 1000;
  return listen(files, after, deadline);
}

/** `wait` stops at the first send or its deadline. `pending --follow` runs until stopped. */
async function listen(files: Files, start: number, deadline?: number) {
  let after = start;
  for (let nextBeat = 0; ; await sleep(250)) {
    if (Date.now() >= nextBeat) {
      beat(files);
      nextBeat = Date.now() + HEARTBEAT_MS;
    }
    for (const { line, send } of sendsAfter(files.events, after)) {
      after = seqOf(send);
      beat(files, after);
      process.stdout.write(`${line}\n`);
      if (deadline !== undefined) return;
    }
    if (deadline !== undefined && Date.now() >= deadline) process.exit(3);
  }
}

async function url(flags: Flags) {
  const files = sessionOf(flags);
  const deadline = Date.now() + Number(textOf(flags.timeout) || 5) * 1000;
  for (; ; await sleep(100)) {
    const info = readJson<ServerInfo>(files.server);
    if (info?.url && (!info.pid || isAlive(info.pid))) {
      const urls = flags.all ? [info.url, info.lanUrl] : [info.url];
      for (const address of urls)
        if (address) process.stdout.write(`${address}\n`);
      return;
    }
    if (Date.now() >= deadline) die(`no running server for ${files.dir}`, 1);
  }
}

function patch(flags: Flags) {
  const files = sessionOf(flags);
  const upTo = Number(flags.ack);
  const isAck = flags.ack !== undefined;
  if (isAck && !/^[1-9]\d*$/.test(textOf(flags.ack)))
    die('--ack needs the seq of the last send you handled');

  const text = readPatch(flags, isAck) || (isAck ? '{}' : ''); // with --ack, the sends can be the whole change
  if (!text) die('empty patch: send a JSON object shaped like state.json');
  const change = parse(
    text,
    'the patch is not valid JSON (state.json unchanged)',
  );
  if (!fs.existsSync(files.state))
    die(`no state.json in ${files.dir}; \`new\` creates it`);
  const source = fs.readFileSync(files.state, 'utf8');
  const state = parse(
    source,
    `state.json in ${files.dir} is not valid JSON, so it was not patched`,
  ) as State;

  let next: State;
  try {
    const sends = readSends(files.events).map(({ send }) => send);
    const from = isAck ? recordSends(state, sends, upTo) : state;
    const closing = isAck && isFields(change) ? withAck(change, upTo) : change;
    next = validateState(applyPatch(from, closing, now()));
    validateAxesChange(state, next);
  } catch (error) {
    const what =
      error instanceof PatchError
        ? 'patch rejected'
        : 'could not apply the patch';
    die(`${what} (state.json unchanged): ${reason(error)}`);
  }
  let bytes = 0;
  try {
    bytes = writeJson(files.state, next);
  } catch (error) {
    die(`could not write state.json: ${reason(error)}`, 1);
  }
  // Never the state itself: it must stay out of the agent's context.
  const { questions } = next;
  print({
    ok: true,
    questions: questions.length,
    open: questions.filter(isOpen).length,
    handled: handledOf(next),
    bytes,
  });
}
const withAck = (change: Record<string, unknown>, handled: number) => ({
  ...change,
  agent: { status: 'waiting', ...(change.agent as object), handled },
});

function readPatch(flags: Flags, isAck: boolean) {
  const { file } = flags;
  if (file === true) die('--file needs a path');
  // tty.isatty, not process.stdin.isTTY: process.stdin makes the input non-blocking, and the read then
  // fails when the patch is not there yet.
  if (!file && tty.isatty(0)) {
    if (isAck) return '';
    die('no patch: pipe a JSON patch on stdin or pass --file <path>');
  }
  try {
    return fs.readFileSync(file ? path.resolve(file) : 0, 'utf8').trim();
  } catch (error) {
    die(
      `cannot read the patch ${file ? `file ${file}` : 'from stdin'}: ${reason(error)}`,
    );
  }
}
function parse(text: string, message: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    die(`${message}: ${reason(error)}`);
  }
}

function exportVisual(flags: Flags) {
  const files = sessionOf(flags);
  if (!textOf(flags.to)) die('export needs --to <path>');
  if (!fs.existsSync(files.visual)) die(`no visual in ${files.dir}`);
  const to = path.resolve(textOf(flags.to));
  try {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, visualHtml(files.visual));
  } catch (error) {
    die(`could not write ${to}: ${reason(error)}`, 1);
  }
  print({ ok: true, visual: to });
}

function parseFlags(args: string[]) {
  const flags: Flags = {};
  args.forEach((arg, i) => {
    const value = args[i + 1];
    if (arg.startsWith('--'))
      flags[arg.slice(2)] =
        value === undefined || value.startsWith('--') ? true : value;
  });
  return flags;
}

// A Map, because an object also has inherited names such as toString.
const commands = new Map<
  string | undefined,
  (flags: Flags) => void | Promise<void>
>([
  ['new', newSession],
  ['serve', serve],
  ['sessions', sessions],
  ['pending', pending],
  ['wait', wait],
  ['url', url],
  ['patch', patch],
  ['export', exportVisual],
]);
const [name, ...args] = process.argv.slice(2);
const command = commands.get(name);
if (!command)
  die(`usage: grill.sh ${[...commands.keys()].join('|')} [--session DIR] ...`);
try {
  await command(parseFlags(args));
} catch (error) {
  die(oneLine(reason(error)), 1); // one line, never a stack trace
}
