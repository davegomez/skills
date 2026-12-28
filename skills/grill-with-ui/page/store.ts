// What the page knows: the grill from the server, and what you did that the agent did not record yet.
import {
  type Action,
  type Answer,
  type Choice,
  isOpen,
  type Listener,
  type QuestionData,
  type State,
  type VisualData,
} from '../lib/types.ts';

const MINUTE = 60_000;
const WORKING_LIMIT = 5 * MINUTE; // after this, it is possible that the agent stopped
const DRAWING_LIMIT = 10 * MINUTE;
const GONE_AFTER = 3000;

/** The id of the visual in the places that also hold question ids. */
export const VISUAL = '__visual';

type Staged = {
  answer?: Answer;
  defer?: boolean;
  reopen?: boolean;
  thread?: string[];
};
type Draft = { free?: string; thread?: string };
/** Kept in localStorage for each grill. */
type Local = {
  staged: Record<string, Staged>;
  pending: { seq: number; at: string; actions: Action[] }[]; // sent, and not recorded by the agent
  drafts: Record<string, Draft>;
  at: string; // the id of the question on the screen
  read?: Record<string, number>; // how many messages of each question you saw
  view: 'questions' | 'visualize';
  seen: number; // the last version of the visual that you saw
  vfeedback: string[];
  subagent: boolean;
};
const emptyLocal = (): Local => ({
  staged: {},
  pending: [],
  drafts: {},
  at: '',
  view: 'questions',
  seen: 0,
  vfeedback: [],
  subagent: true,
});

export let state: State = { questions: [] };
export let local = emptyLocal();
export let grillKey = ''; // empty until the first answer from the server
export let isGone = false;
export let isBadLink = false;
export let isSending = false;
export let sendError = '';
let listener: Listener | null = null; // null: not known, so the page does not warn
let lastText = '';
let lastContact = Date.now();

/** What is on the screen now. A reload forgets it. */
export const screen = {
  confirmsFinish: false,
  allMessages: new Set<string>(),
};
/** page.ts puts the real function here. */
export const hooks = { render() {} };

export const save = () => {
  try {
    localStorage.setItem(grillKey, JSON.stringify(local));
  } catch {
    // no storage: the page works until the reload
  }
};
export const commit = () => {
  save();
  hooks.render();
};

// ---- the server ----
/** In LAN mode the address of the page has a token, and each request must carry it. */
const token = new URLSearchParams(location.search).get('t');
export const withToken = (path: string) =>
  token
    ? `${path}${path.includes('?') ? '&' : '?'}t=${encodeURIComponent(token)}`
    : path;
export const postJson = (path: string, value: object) =>
  fetch(withToken(path), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
  });

export async function refresh() {
  try {
    const response = await fetch(withToken('/state'), { cache: 'no-store' });
    isBadLink = response.status === 403;
    if (!response.ok) throw new Error(String(response.status));
    const text = await response.text();
    lastContact = Date.now();
    isGone = false;
    listener = await fetch(withToken('/listener'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (text !== lastText) receive(text);
  } catch {
    isGone ||= Date.now() - lastContact > GONE_AFTER;
  }
}

function receive(text: string) {
  lastText = text;
  state = JSON.parse(text);
  state.questions ??= [];
  const key = `grill:${state.project ?? ''}:${state.created ?? ''}`;
  if (key !== grillKey) {
    grillKey = key;
    local = emptyLocal();
    try {
      Object.assign(local, JSON.parse(localStorage.getItem(key) ?? '{}'));
    } catch {
      // not readable: start with nothing staged
    }
    // A browser that opens this grill for the first time has nothing new to report.
    local.read ??= Object.fromEntries(
      state.questions.map((q) => [q.id, q.thread?.length ?? 0]),
    );
  }
  const handled = state.agent?.handled ?? 0;
  const waiting = local.pending.filter((sent) => sent.seq > handled);
  if (waiting.length === local.pending.length) return;
  local.pending = waiting;
  save();
}

// ---- the grill ----
export const questionOf = (id: string) =>
  state.questions.find((q) => q.id === id);
/** The agent answered in a discussion that is not on the screen. */
export const hasNewReply = ({ id, thread = [] }: QuestionData) =>
  thread.at(-1)?.who === 'agent' &&
  thread.length > (local.read?.[id] ?? 0) &&
  (id !== local.at || showsVisual());
export function markRead() {
  const { id, thread = [] } = questionOf(local.at) ?? {};
  if (!id || showsVisual() || local.read?.[id] === thread.length) return;
  local.read = { ...local.read, [id]: thread.length };
  save();
}
export const currentRound = () =>
  Math.max(0, ...state.questions.map((q) => q.round));
export const isLocked = () => Boolean(state.finished);
export const isAllSettled = () =>
  state.questions.length > 0 && !state.questions.some(isOpen);

/** The letters of an answer or a recommendation. A multiple choice has `options`, and the others `option`. */
export const keysOf = (choice?: Choice | null): string[] =>
  choice?.options ?? (choice?.option ? [choice.option] : []);
const isSameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((key) => b.includes(key));

/** Version 0 means that the first draw still runs, so there is nothing to show. */
export const drawnVisual = (): VisualData | undefined =>
  state.visual?.version ? state.visual : undefined;
export const showsVisual = () =>
  local.view === 'visualize' && Boolean(drawnVisual());
export const isNewVisual = () => (state.visual?.version ?? 0) > local.seen;
const age = (iso?: string) => Date.now() - (Date.parse(iso ?? '') || 0);
export const isDrawingStuck = () =>
  Boolean(state.visual?.drawing) &&
  age(state.visual?.drawing?.since) > DRAWING_LIMIT;

// ---- sent, and not recorded by the agent ----
export const pendingActions = () =>
  local.pending.flatMap((sent) => sent.actions);
export const pendingOn = (id: string) =>
  pendingActions().filter((action) => action.q === id);
/** The last answer, defer or reopen that you sent on a question. */
export const lastSent = (id: string) =>
  pendingOn(id).findLast(
    ({ type }) => type === 'answer' || type === 'defer' || type === 'reopen',
  );
const isPending = (type: Action['type']) =>
  pendingActions().some((action) => action.type === type);
export const isExploring = (id: string) =>
  pendingOn(id).some((action) => action.type === 'explore');
export const isVisualizing = () =>
  isPending('visualize') ||
  (Boolean(state.visual?.drawing) && !isDrawingStuck());
export const isFinishing = () => isPending('finish');

// ---- the agent ----
/** No agent listens. A send still works, but it waits in the queue. */
export const isUnheard = () =>
  !state.finished &&
  !isGone &&
  listener?.listening === false &&
  state.agent?.status !== 'working';
/**
 * The milliseconds since the agent started, or null. An agent does not say that it took a send, so a
 * send that it did not record also counts.
 */
export function workingTime(): number | null {
  if (state.agent?.status === 'working') return age(state.agent.since);
  const last = local.pending.at(-1);
  return last && !isUnheard() ? age(last.at) : null;
}
export function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

/** isOff: the page cannot send now. why: it can, but the agent is silent for a long time. */
export function sendGate({ needsItems }: { needsItems: boolean }): {
  isOff: boolean;
  why: string;
} {
  const off = { isOff: true, why: '' };
  if (
    !grillKey ||
    isLocked() ||
    isGone ||
    isSending ||
    (needsItems && !stagedCount())
  )
    return off;
  const isWorking = state.agent?.status === 'working';
  const last = local.pending.at(-1);
  if (!isWorking && !last) return { isOff: false, why: '' };
  // One send at a time: the agent has not answered the last one.
  const silent = age(isWorking ? state.agent?.since : last?.at);
  if (silent <= WORKING_LIMIT) return off;
  const what = isWorking
    ? `The agent has worked for ${duration(silent)}.`
    : `The agent did not answer your last Send for ${duration(silent)}.`;
  return { isOff: false, why: `${what} It is possible that it stopped.` };
}
export const canAct = () => !sendGate({ needsItems: false }).isOff;

// ---- staging ----
const setOutcome = (
  id: string,
  outcome: Pick<Staged, 'answer' | 'defer' | 'reopen'>,
) => {
  local.staged[id] = { thread: local.staged[id]?.thread, ...outcome };
  commit();
};
export const stageDefer = (id: string) => setOutcome(id, { defer: true });
export const stageReopen = (id: string) => setOutcome(id, { reopen: true });

/** What you sent last, else what the agent recorded. */
function lastAnswer(q: QuestionData): Answer | Action | undefined {
  const sent = lastSent(q.id);
  if (sent) return sent.type === 'answer' ? sent : undefined;
  return q.status === 'answered' ? q.answer : undefined;
}
/** The answer that you gave before is no change, so it stages nothing. */
function stageKeys(q: QuestionData, answer: Answer) {
  if (isSameSet(keysOf(answer), keysOf(lastAnswer(q)))) dropOutcome(q.id);
  else setOutcome(q.id, { answer });
}

export function pick(q: QuestionData, key: string) {
  if (q.multi) toggle(q, key);
  else
    stageKeys(q, {
      kind: key === q.rec.option ? 'accept' : 'option',
      option: key,
    });
}
/** Starts from what is staged, else from your last answer, so a change edits the set. */
export function toggle(q: QuestionData, key: string) {
  const staged = local.staged[q.id]?.answer;
  const from = keysOf(staged ?? lastAnswer(q));
  const keys = from.includes(key)
    ? from.filter((k) => k !== key)
    : [...from, key];
  if (keys.length) stageSet(q, keys);
  else clearStaged(q.id);
}
function stageSet(q: QuestionData, keys: string[]) {
  const options = (q.options ?? [])
    .map(({ k }) => k)
    .filter((k) => keys.includes(k));
  stageKeys(q, {
    kind: isSameSet(options, keysOf(q.rec)) ? 'accept' : 'option',
    options,
  });
}
export function accept(q: QuestionData) {
  const keys = keysOf(q.rec);
  if (!keys.length)
    setOutcome(q.id, { answer: { kind: 'text', text: q.rec.text } });
  else if (q.multi) stageSet(q, keys);
  else stageKeys(q, { kind: 'accept', option: keys[0] });
}
function dropOutcome(id: string) {
  const { thread } = local.staged[id] ?? {};
  if (thread?.length) local.staged[id] = { thread };
  else delete local.staged[id];
  commit();
}
export function clearStaged(id: string) {
  const { answer } = local.staged[id] ?? {};
  // Your own words go back to the field, so Clear loses nothing.
  const isOwn =
    answer?.kind === 'text' && answer.text !== questionOf(id)?.rec.text;
  if (isOwn && !local.drafts[id]?.free)
    saveDraft(id, 'free', answer.text ?? '');
  dropOutcome(id);
}

const addNote = (id: string, text: string) => {
  if (id === VISUAL) local.vfeedback.push(text);
  else
    local.staged[id] = {
      ...local.staged[id],
      thread: [...(local.staged[id]?.thread ?? []), text],
    };
};
export function removeNote(id: string, index: number) {
  if (id === VISUAL) local.vfeedback.splice(index, 1);
  else {
    local.staged[id]?.thread?.splice(index, 1);
    if (
      !Object.values(local.staged[id] ?? {}).some((v) =>
        Array.isArray(v) ? v.length : v,
      )
    )
      delete local.staged[id];
  }
  commit();
}

// ---- typed text ----
export const saveDraft = (id: string, field: keyof Draft, text: string) => {
  local.drafts[id] = { ...local.drafts[id], [field]: text };
};
export const draftOf = (id: string, field: keyof Draft) =>
  (local.drafts[id]?.[field] ?? '').trim();
export function stageDraft(id: string, field: keyof Draft) {
  const text = draftOf(id, field);
  if (!text) return false;
  delete local.drafts[id]![field];
  if (field === 'free') setOutcome(id, { answer: { kind: 'text', text } });
  else addNote(id, text);
  commit();
  return true;
}
/** Messages that you typed and did not add. A Send includes them, because a message decides nothing. */
export const typedNotes = () =>
  Object.keys(local.drafts).filter(
    (id) =>
      draftOf(id, 'thread') && (id === VISUAL ? drawnVisual() : questionOf(id)),
  );
/** Answers that you typed and did not stage. A Send does not include them, and the bar says so. */
export const typedAnswers = () =>
  Object.keys(local.drafts).filter(
    (id) => draftOf(id, 'free') && questionOf(id),
  );

export function stagedCount() {
  const onQuestions = Object.values(local.staged).map(
    ({ answer, defer, reopen, thread = [] }) =>
      (answer || defer || reopen ? 1 : 0) + thread.length,
  );
  return onQuestions.reduce(
    (sum, n) => sum + n,
    local.vfeedback.length + typedNotes().length,
  );
}

// ---- sending ----
function stagedActions(): Action[] {
  const onQuestions = Object.entries(local.staged).flatMap(
    ([q, { answer, defer, reopen, thread = [] }]) => {
      const actions: Action[] = thread.map((text) => ({
        q,
        type: 'thread',
        text,
      }));
      if (answer) actions.unshift({ q, type: 'answer', ...answer });
      if (defer) actions.unshift({ q, type: 'defer' });
      if (reopen) actions.unshift({ q, type: 'reopen' });
      return actions;
    },
  );
  const { subagent } = local;
  return [
    ...onQuestions,
    ...local.vfeedback.map(
      (text): Action => ({ type: 'visual-feedback', text, subagent }),
    ),
  ];
}

async function post(actions: Action[]) {
  isSending = true;
  sendError = '';
  hooks.render();
  let answer: { ok?: boolean; seq?: number; error?: string } = {};
  try {
    const response = await postJson('/send', { actions });
    answer = await response
      .json()
      .catch(() => ({ error: String(response.status) }));
  } catch {
    answer = { error: 'no server' };
  }
  isSending = false;
  if (answer.ok)
    local.pending.push({
      seq: answer.seq!,
      at: new Date().toISOString(),
      actions,
    });
  else sendError = answer.error ?? 'no server';
  commit();
  return Boolean(answer.ok);
}
async function sendStaged(...more: Action[]) {
  for (const id of typedNotes()) stageDraft(id, 'thread');
  if (await post([...stagedActions(), ...more])) {
    local.staged = {};
    local.vfeedback = [];
  }
  screen.confirmsFinish = false;
  commit();
}
export async function send() {
  if (!sendGate({ needsItems: true }).isOff) await sendStaged();
}
// These 3 are not staged: 1 click sends at once. `subagent` tells the agent how to draw.
export async function finish() {
  const { subagent } = local;
  if (canAct() && !isFinishing())
    await sendStaged(
      state.visual ? { type: 'finish', subagent } : { type: 'finish' },
    );
}
export async function visualize() {
  if (canAct() && !isVisualizing())
    await post([{ type: 'visualize', subagent: local.subagent }]);
}
export async function explore(id: string) {
  if (canAct() && !isExploring(id)) await post([{ q: id, type: 'explore' }]);
}
