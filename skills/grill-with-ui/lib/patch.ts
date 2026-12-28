// `patch`: the agent's only way to write state.json. It sends only what changed, so the whole state
// never goes through its context.
//   null deletes a key, at each level
//   agent, visual: merge one level (visual.thread and visual.queued append)
//   questions: keyed by id. A known id merges one level (its thread appends). An unknown id with a
//     title is a new question with defaults.
//   terms: keyed by term, each replaced whole
//   each other key: replaced whole
import { handledOf } from './session.ts';
import type { Action, Send, State } from './types.ts';
import { bad, type Fields, isFields } from './validate.ts';

const QUESTION_DEFAULTS = {
  status: 'open',
  deps: [],
  options: [],
  thread: [],
  durable: false,
  updated: false,
};
const VISUAL_LISTS = ['thread', 'queued'];

export function applyPatch(
  state: State | Fields,
  patch: unknown,
  now: string,
): Fields {
  if (!isFields(patch))
    bad('the patch must be a JSON object shaped like state.json');
  const next: Fields = { ...state };
  for (const [key, value] of entriesOf(
    stampTimes(patch, state, now),
    'the patch',
  )) {
    if (value === null) delete next[key];
    else if (key === 'agent') next.agent = merge(next.agent, value, 'agent');
    else if (key === 'visual')
      next.visual = merge(next.visual, value, 'visual', VISUAL_LISTS);
    else if (key === 'questions')
      next.questions = patchQuestions(next.questions, value);
    else if (key === 'terms') next.terms = patchTerms(next.terms, value);
    else next[key] = withoutNulls(value);
  }
  return next;
}

/**
 * `patch --ack N`: copies what the sends up to N say word for word, so the agent never writes it
 * again. Actions that need judgment (explore, visualize, finish) stay for the agent's own patch.
 */
export function recordSends(state: State, sends: Send[], upTo: number): State {
  const handled = handledOf(state);
  if (upTo <= handled)
    bad(
      `send ${upTo} is already handled (agent.handled is ${handled}); patch without --ack to change something`,
    );
  const due = sends.filter((send) => send?.seq > handled && send.seq <= upTo);
  if (!due.some((send) => send.seq === upTo))
    bad(`there is no send ${upTo} in events.jsonl`);

  const next: Fields = { ...state };
  for (const { seq, at, actions } of due) {
    const byHand = 'record it by hand and patch agent.handled';
    for (const action of Array.isArray(actions) ? actions : []) {
      const thread = [{ who: 'user', text: action?.text, at }];
      if (action?.type === 'visual-feedback') {
        if (!isFields(next.visual))
          bad(
            `send ${seq} has visual feedback, but there is no visual; ${byHand}`,
          );
        next.visual = merge(next.visual, { thread }, 'visual', VISUAL_LISTS);
        continue;
      }
      const change = action?.type === 'thread' ? { thread } : outcomeOf(action);
      if (!change) continue;
      const known =
        Array.isArray(next.questions) &&
        next.questions.some((q) => isFields(q) && q.id === action.q);
      if (!known)
        bad(
          `send ${seq} names question ${JSON.stringify(action.q)}, which is not in state.json; ${byHand}`,
        );
      next.questions = patchQuestions(next.questions, [
        { id: action.q, ...change },
      ]);
    }
  }
  return next as State;
}

function outcomeOf(action: Action): Fields | undefined {
  switch (action?.type) {
    case 'answer': {
      const { kind, option, options, text } = action;
      return {
        status: 'answered',
        updated: false,
        answer: { kind, option, options, text },
      };
    }
    case 'defer':
      return { status: 'deferred' };
    case 'reopen':
      return { status: 'reopened', answer: null };
  }
}

/**
 * Agents do not know the time, so each time that the patch leaves out becomes now. A time in the
 * patch always wins. Shapes that are not correct stay as they are, and validation rejects them.
 */
function stampTimes(patch: Fields, state: Fields, now: string): Fields {
  const stamp = (key: string) => (value: unknown) =>
    isFields(value) && value[key] == null ? { ...value, [key]: now } : value;
  const each = (change: (value: unknown) => unknown) => (value: unknown) =>
    Array.isArray(value) ? value.map(change) : value;
  const edit = (
    fields: Fields,
    key: string,
    change: (value: unknown) => unknown,
  ) => {
    if (key in fields) fields[key] = change(fields[key]);
  };

  const next = { ...patch };
  if (isFields(next.agent) && next.agent.status != null)
    edit(next, 'agent', stamp('since'));
  edit(next, 'finished', stamp('at'));
  edit(
    next,
    'questions',
    each((question) => {
      if (!isFields(question)) return question;
      const copy = { ...question };
      edit(copy, 'explore', stamp('at'));
      edit(copy, 'thread', each(stamp('at')));
      return copy;
    }),
  );
  if (isFields(next.visual)) {
    const { version } = next.visual;
    const isNew =
      version != null &&
      version !== (isFields(state.visual) ? state.visual.version : undefined);
    if (isNew) edit(next, 'visual', stamp('at'));
    const visual = { ...(next.visual as Fields) };
    edit(visual, 'drawing', stamp('since'));
    edit(visual, 'thread', each(stamp('at')));
    next.visual = visual;
  }
  return next;
}

function entriesOf(fields: Fields, where: string) {
  if (Object.hasOwn(fields, '__proto__'))
    bad(`"__proto__" in ${where} is not a state.json field`);
  return Object.entries(fields);
}

function withoutNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutNulls);
  if (!isFields(value)) return value;
  const kept = Object.entries(value).filter(([, v]) => v != null);
  return Object.fromEntries(kept.map(([key, v]) => [key, withoutNulls(v)]));
}

/** One level: each key replaces that key, and null deletes it. The keys in `lists` append. */
function merge(
  current: unknown,
  patch: unknown,
  where: string,
  lists: string[] = [],
): Fields {
  if (!isFields(patch)) bad(`${where} in a patch must be an object`);
  const next = isFields(current) ? { ...current } : {};
  for (const [key, value] of entriesOf(patch, where)) {
    if (value === null) delete next[key];
    else if (lists.includes(key))
      next[key] = append(next[key], value, `${where}.${key}`);
    else next[key] = withoutNulls(value);
  }
  return next;
}

function append(before: unknown, added: unknown, where: string) {
  const current = before === undefined ? [] : before;
  if (!Array.isArray(added))
    bad(`${where} in a patch must be an array of the new entries to append`);
  if (!Array.isArray(current)) bad(`${where} in state.json is not an array`);
  return [...current, ...added.map(withoutNulls)];
}

function patchQuestions(current: unknown, patches: unknown) {
  if (!Array.isArray(patches))
    bad('questions in a patch must be an array of entries, each with an id');
  if (!Array.isArray(current)) bad('questions in state.json is not an array');
  const questions = [...current];
  for (const patch of patches) {
    if (!isFields(patch) || typeof patch.id !== 'string' || !patch.id)
      bad('every question entry in a patch needs a string id');
    const { id } = patch;
    const index = questions.findIndex((q) => isFields(q) && q.id === id);
    if (index >= 0)
      questions[index] = merge(questions[index], patch, id, ['thread']);
    else questions.push(newQuestion(id, patch, questions));
  }
  return questions;
}

function newQuestion(id: string, patch: Fields, others: Fields[]) {
  if (patch.title == null) {
    const ids = others.map((q) => q?.id).join(', ') || 'none yet';
    bad(
      `no question ${JSON.stringify(id)} in state.json (ids: ${ids}); a new question needs round, title, and rec`,
    );
  }
  const missing = ['round', 'rec'].filter((key) => patch[key] == null);
  if (missing.length) bad(`new question ${id} needs ${missing.join(' and ')}`);
  return { ...QUESTION_DEFAULTS, ...merge({}, patch, id, ['thread']) };
}

function patchTerms(current: unknown, patches: unknown) {
  if (!Array.isArray(patches))
    bad('terms in a patch must be an array of entries, each with a term');
  if (current != null && !Array.isArray(current))
    bad('terms in state.json is not an array');
  const terms = [...((current as unknown[] | undefined) ?? [])];
  for (const patch of patches) {
    if (!isFields(patch) || typeof patch.term !== 'string' || !patch.term)
      bad('every term entry in a patch needs a string term');
    const index = terms.findIndex((t) => isFields(t) && t.term === patch.term);
    terms.splice(index < 0 ? terms.length : index, 1, withoutNulls(patch));
  }
  return terms;
}
