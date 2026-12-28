// The shape of state.json and events.jsonl, for the server and the page. SKILL.md describes it to the agent.
export const RULES = ['mattpocock', 'standalone'] as const;
export const STATUSES = ['open', 'answered', 'deferred', 'reopened'] as const;
export const ANSWER_KINDS = ['accept', 'option', 'text'] as const;
export const LEVELS = ['skim', 'check', 'careful', 'yours'] as const;
export const RATINGS = ['good', 'mixed', 'poor', 'na'] as const;

export type Level = (typeof LEVELS)[number];
export type Rating = (typeof RATINGS)[number];
export type Axis = { key: string; name: string };

/** One option, a set of options (a multiple choice), or free text. */
export type Choice = { option?: string; options?: string[]; text?: string };
export type Answer = Choice & { kind: (typeof ANSWER_KINDS)[number] };
export type OptionData = {
  k: string;
  text?: string;
  ratings?: Record<string, Rating>;
};
export type MessageData = { who: 'user' | 'agent'; text: string; at?: string };
export type TermData = { term: string; def?: string; avoid?: string[] };

export type QuestionData = {
  id: string;
  round: number;
  title: string;
  body?: string;
  status: (typeof STATUSES)[number];
  deps?: string[];
  options?: OptionData[];
  multi?: boolean;
  level?: Level;
  levelReason?: string;
  rec: Choice & { why?: string };
  answer?: Answer;
  explore?: {
    at?: string;
    rows: { option?: string; pros?: string[]; cons?: string[] }[];
  };
  thread?: MessageData[];
  durable?: boolean;
  updated?: boolean;
};

export type VisualData = {
  kind: 'prototype' | 'diagram';
  version: number; // 0 while the first draw runs
  at?: string;
  note?: string;
  stale?: boolean;
  drawing?: { since?: string; seq?: number };
  queued?: string[];
  thread?: MessageData[];
};

export type State = {
  topic?: string;
  intent?: string;
  doc?: string;
  rules?: (typeof RULES)[number];
  project?: string;
  created?: string;
  note?: string;
  agent?: { status?: 'waiting' | 'working'; since?: string; handled?: number };
  terms?: TermData[];
  axes?: Axis[];
  questions: QuestionData[];
  visual?: VisualData;
  finished?: { doc?: string; visual?: string; at?: string };
};

export type Action = Choice & {
  type:
    | 'answer'
    | 'defer'
    | 'reopen'
    | 'thread'
    | 'explore'
    | 'visualize'
    | 'visual-feedback'
    | 'finish';
  q?: string;
  kind?: Answer['kind'];
  subagent?: boolean;
};
export type Send = {
  type: 'send';
  seq: number;
  at: string;
  session: string;
  actions: Action[];
};

/** GET /listener: did an agent show a sign of life lately? */
export type Listener = {
  listening: boolean;
  via: 'serve' | 'wait' | 'patch' | null;
  at: string | null;
  session: string;
};

export const DEFAULT_AXES: Axis[] = [
  { key: 'ux', name: 'User experience' },
  { key: 'correct', name: 'Technical correctness' },
  { key: 'risk', name: 'Risk' },
  { key: 'cost', name: 'Cost' },
];
export const isOpen = (q: QuestionData) =>
  q.status === 'open' || q.status === 'reopened';
