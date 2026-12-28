// Each field that the page reads has the type that the page expects, or the patch is rejected.
// Fields that an older session does not have stay optional.
import {
  ANSWER_KINDS,
  DEFAULT_AXES,
  LEVELS,
  RATINGS,
  RULES,
  STATUSES,
  type State,
} from './types.ts';

export type Fields = Record<string, unknown>;
export const isFields = (value: unknown): value is Fields =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** An error that the agent can correct. Its message goes to the agent. */
export class PatchError extends Error {}
export function bad(message: string): never {
  throw new PatchError(message);
}

type Check = { is: string; ok: (value: unknown) => boolean };
const isText = (value: unknown): value is string => typeof value === 'string';
const isFilled = (value: unknown) => isText(value) && value.trim() !== '';
const text: Check = { is: 'a string', ok: isText };
const time: Check = { is: 'an ISO time string', ok: isText };
const texts: Check = {
  is: 'an array of strings',
  ok: (v) => Array.isArray(v) && v.every(isText),
};
const flag: Check = { is: 'true or false', ok: (v) => typeof v === 'boolean' };
const number: Check = { is: 'a number', ok: Number.isFinite };
const count: Check = {
  is: 'a whole number',
  ok: (v) => Number.isInteger(v) && Number(v) >= 0,
};
const oneOf = (values: readonly string[]): Check => ({
  is: `one of ${values.join('|')}`,
  ok: (v) => values.includes(v as string),
});
const options: Check = {
  is: 'an array of {"k","text"} with string k and text',
  ok: (v) =>
    Array.isArray(v) &&
    v.every(
      (o) => isFields(o) && isText(o.k) && (!('text' in o) || isText(o.text)),
    ),
};
const messages: Check = {
  is: 'an array of {"who":"user"|"agent","text":"…","at":"ISO"}',
  ok: (v) =>
    Array.isArray(v) &&
    v.every(
      (m) =>
        isFields(m) &&
        ['user', 'agent'].includes(m.who as string) &&
        isText(m.text) &&
        isText(m.at ?? ''),
    ),
};

/** Checks the fields that are there. */
function check(
  fields: Fields | undefined,
  where: string,
  checks: Record<string, Check>,
) {
  for (const [key, { is, ok }] of Object.entries(checks))
    if (fields && key in fields && !ok(fields[key]))
      bad(`${where}${key} must be ${is}`);
}
/** Checks the same way, and rejects a field that is not there. */
function need(fields: Fields, where: string, checks: Record<string, Check>) {
  check(
    {
      ...Object.fromEntries(Object.keys(checks).map((key) => [key, undefined])),
      ...fields,
    },
    where,
    checks,
  );
}
function part(owner: Fields, key: string, where = key): Fields | undefined {
  if (!(key in owner)) return;
  const value = owner[key];
  return isFields(value) ? value : bad(`${where} must be an object`);
}
function items(owner: Fields, key: string): unknown[] {
  const value = owner[key] ?? [];
  return Array.isArray(value) ? value : bad(`${key} must be an array`);
}

export function validateState(state: Fields): State {
  check(state, '', {
    topic: text,
    intent: text,
    doc: text,
    project: text,
    created: text,
    note: text,
  });
  check(state, '', { rules: oneOf(RULES) });
  check(part(state, 'finished'), 'finished.', {
    doc: text,
    visual: text,
    at: text,
  });
  check(part(state, 'agent'), 'agent.', {
    status: oneOf(['waiting', 'working']),
    since: time,
    handled: count,
  });

  items(state, 'terms').forEach((term, i) => {
    if (!isFields(term) || !isText(term.term))
      bad(`terms[${i}] needs a string term`);
    check(term, `term ${JSON.stringify(term.term)}: `, {
      def: text,
      avoid: texts,
    });
  });

  const axes = validateAxes(state);
  if (!Array.isArray(state.questions)) bad('questions must be an array');
  const ids = new Set<string>();
  state.questions.forEach((question, i) => {
    if (!isFields(question) || !isText(question.id) || !question.id)
      bad(`questions[${i}] needs a string id`);
    if (ids.has(question.id)) bad(`question id ${question.id} appears twice`);
    ids.add(question.id);
    validateQuestion(question, question.id, axes);
  });

  const visual = part(state, 'visual');
  check(visual, 'visual.', {
    kind: oneOf(['prototype', 'diagram']),
    version: count,
    stale: flag,
  });
  check(visual, 'visual.', {
    note: text,
    at: text,
    queued: texts,
    thread: messages,
  });
  if (visual && !('kind' in visual && 'version' in visual))
    bad(
      'visual needs kind and version; the first Visualize draw creates it (version 0)',
    );
  if (visual)
    check(part(visual, 'drawing', 'visual.drawing'), 'visual.drawing.', {
      since: time,
    });
  return state as State;
}

function validateAxes(state: Fields): string[] {
  if (!('axes' in state)) return DEFAULT_AXES.map((axis) => axis.key);
  if (!Array.isArray(state.axes) || !state.axes.length)
    bad(
      'axes must be a non-empty array of {"key","name"}; leave it out (patch null) for the default four',
    );
  const keys: string[] = [];
  state.axes.forEach((axis, i) => {
    if (!isFields(axis) || !isFilled(axis.key) || !isFilled(axis.name))
      bad(
        `axes[${i}] must be {"key","name"} with a non-empty string key and name`,
      );
    if (keys.includes(axis.key as string))
      bad(`axis key ${axis.key} appears twice in axes`);
    keys.push(axis.key as string);
  });
  return keys;
}

function validateQuestion(question: Fields, id: string, axes: string[]) {
  const where = `${id}.`;
  need(question, where, {
    round: number,
    title: text,
    status: oneOf(STATUSES),
  });
  check(question, where, {
    body: text,
    deps: texts,
    options,
    multi: flag,
    durable: flag,
    updated: flag,
  });
  check(question, where, {
    level: oneOf(LEVELS),
    levelReason: text,
    thread: messages,
  });
  if ('level' in question && !isFilled(question.levelReason))
    bad(
      `${id}.levelReason is required with a level: a short line saying what drove it ("high stakes, close call")`,
    );

  const rec = part(question, 'rec', `${id}.rec`);
  if (!rec)
    bad(
      `${id}.rec must be an object ({"option","why"}, {"options","why"} or {"text","why"})`,
    );
  check(rec, `${id}.rec.`, { option: text, options: texts, text, why: text });

  const answer = part(question, 'answer', `${id}.answer`);
  if (answer) need(answer, `${id}.answer.`, { kind: oneOf(ANSWER_KINDS) });
  check(answer, `${id}.answer.`, { option: text, options: texts, text });

  const explore = part(question, 'explore', `${id}.explore`);
  if (explore && !Array.isArray(explore.rows))
    bad(`${id}.explore must be {"at","rows":[…]}`);
  check(explore, `${id}.explore.`, { at: time });
  ((explore?.rows ?? []) as unknown[]).forEach((row, i) => {
    if (!isFields(row))
      bad(`${id}.explore.rows[${i}] must be {"option","pros":[…],"cons":[…]}`);
    check(row, `${id}.explore.rows[${i}].`, {
      option: text,
      pros: texts,
      cons: texts,
    });
  });

  ((question.options ?? []) as Fields[]).forEach((option, i) => {
    if (!('ratings' in option)) return;
    const at = `${id}.options[${i}].ratings`;
    // With "yours" the axes do not separate the options, so ratings there are noise.
    if (question.level === 'yours')
      bad(
        `${id} is a Your-call question (level "yours"), so its options carry no ratings: drop ${at}`,
      );
    const ratings = part(option, 'ratings', at) ?? {};
    for (const key of Object.keys(ratings)) {
      if (!axes.includes(key))
        bad(
          `${at}: ${key} is not an axis of this grill (axes: ${axes.join(', ')})`,
        );
      check(ratings, `${at}.`, { [key]: oneOf(RATINGS) });
    }
  });
}

/** The ratings lose their meaning when the axes change under them. */
export function validateAxesChange(previous: State, next: State) {
  const isRated = (state: State) =>
    items(state, 'questions').some(
      (q) =>
        isFields(q) &&
        Array.isArray(q.options) &&
        q.options.some(
          (o) => isFields(o?.ratings) && Object.keys(o.ratings).length > 0,
        ),
    );
  const axesOf = (state: State) =>
    JSON.stringify(
      (state.axes ?? DEFAULT_AXES).map(({ key, name }) => [key, name]),
    );
  if (isRated(previous) && isRated(next) && axesOf(previous) !== axesOf(next))
    bad(
      'axes cannot change while ratings remain; choose axes before rating options',
    );
}
