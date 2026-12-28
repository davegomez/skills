// The files of a grill session, and the small helpers that every command shares.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Send, State } from './types.ts';

export const HOME =
  process.env.GRILL_HOME || path.join(os.homedir(), '.grill-with-ui');

/** Command line flags. A flag without a value is true. */
export type Flags = Record<string, string | true | undefined>;
export const textOf = (flag: unknown) => (typeof flag === 'string' ? flag : '');

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));
export const now = () => new Date().toISOString();
export const oneLine = (value: unknown) =>
  String(value).replace(/\s+/g, ' ').trim();
export const reason = (error: unknown) => {
  const { code, message } = (error ?? {}) as NodeJS.ErrnoException;
  return code ?? oneLine(message ?? error);
};

export const print = (value: object) =>
  void process.stdout.write(`${JSON.stringify(value)}\n`);
export const warn = (message: string) =>
  void process.stderr.write(`grill: ${message}\n`);
export function die(message: string, code = 2): never {
  warn(message);
  process.exit(code);
}

export const filesOf = (dir: string) => ({
  dir,
  state: path.join(dir, 'state.json'),
  events: path.join(dir, 'events.jsonl'),
  visual: path.join(dir, 'visual.html'),
  server: path.join(dir, 'server.json'),
  listener: path.join(dir, 'listener.json'),
  log: path.join(dir, 'serve.log'),
});
export type Files = ReturnType<typeof filesOf>;

export function sessionOf(flags: Flags): Files {
  if (!textOf(flags.session)) die('--session <dir> is required');
  const dir = path.resolve(textOf(flags.session));
  if (!fs.existsSync(dir)) die(`no such session folder: ${dir}`);
  return filesOf(dir);
}

/** null when the file is missing, half written, or not JSON. */
export function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Atomic: a temporary file in the same folder, then a rename, so a reader never sees half a file. */
export function writeJson(file: string, value: object) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, text);
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
  return Buffer.byteLength(text);
}

export const seqOf = (send: Send | null) => Number(send?.seq) || 0;
export const handledOf = (state: State | null) =>
  Number(state?.agent?.handled) || 0;

export function readSends(file: string): { line: string; send: Send }[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line) => {
      try {
        return [{ line, send: JSON.parse(line) }];
      } catch {
        return []; // blank, or not completely written
      }
    });
}
export const lastSeq = (file: string) =>
  Math.max(0, ...readSends(file).map(({ send }) => seqOf(send)));
export const sendsAfter = (file: string, seq: number) =>
  readSends(file).filter(({ send }) => seqOf(send) > seq);
