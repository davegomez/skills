// `serve`: the page, the state it polls, and the sends it posts. Each send goes to events.jsonl and
// to stdout, and that line wakes the agent.
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http, { type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageHtml, visualHtml } from './assets.ts';
import { listenerOf, stdoutIsRead } from './listener.ts';
import type { Files, Flags } from './session.ts';
import * as session from './session.ts';
import type { Send } from './types.ts';

const { die, now, print, readJson, reason, textOf, warn, writeJson } = session;

const LOOPBACK = ['127.0.0.1', 'localhost', '::1', '::ffff:127.0.0.1'];
const EVERY_INTERFACE = ['0.0.0.0', '::'];
const MAX_BODY = 1024 * 1024; // a Send is a few KB, also with long messages

export type ServerInfo = {
  url: string;
  lanUrl?: string;
  port: number;
  pid: number;
  started: string;
  host: string;
};

/** Global, not in the session: the theme stays when a new grill uses a new port. */
const themeFile = path.join(session.HOME, 'ui.json');
const THEMES = ['system', 'light', 'dark'];
const isTheme = (theme: unknown): theme is string =>
  THEMES.includes(theme as string);
const readTheme = () => {
  const theme = readJson<{ theme?: string }>(themeFile)?.theme;
  return isTheme(theme) ? theme : 'system';
};

export async function serve(flags: Flags) {
  const files = session.sessionOf(flags);
  const host = hostOf(flags);
  const opener = textOf(flags['open-command']);
  if (flags['open-command'] === true)
    die('--open-command needs a program path');
  if (flags.open && opener)
    die('use --open or --open-command <program>, not both');
  // The flags are correct here, so an error in them shows in the foreground.
  if (flags.detach) return serveDetached(files);

  // Beyond loopback, each request needs a secret that is new for each serve. The printed URL has it.
  const token = LOOPBACK.includes(host) ? '' : randomBytes(16).toString('hex');
  const hosts = new Set<string>();
  const answer = answerer(files, token, hosts);
  const server = http.createServer(async (req, res) => {
    const {
      status = 200,
      type = 'application/json',
      body,
      headers,
    } = await answer(req).catch(failure);
    res.writeHead(status, {
      'content-type': type,
      'cache-control': 'no-store',
      ...headers,
    });
    res.end(body);
    if (status === 413) dropRest(req);
  });

  // Without --port, use the port of the last serve, so an open tab connects again. Else use a free one.
  const wanted = textOf(flags.port);
  const last = Number(readJson<ServerInfo>(files.server)?.port);
  let port = wanted
    ? Number(wanted)
    : Number.isInteger(last) && last > 0
      ? last
      : 0;
  server.on('error', (error: NodeJS.ErrnoException) => {
    if (wanted || !port || error.code !== 'EADDRINUSE')
      die(`server error: ${reason(error)}`, 1);
    port = 0;
    server.listen(port, host);
  });
  server.on('listening', () => {
    const { port } = server.address() as AddressInfo;
    const { url, lanUrl } = urlsOf(host, port, token);
    for (const name of ['127.0.0.1', 'localhost', '[::1]'])
      hosts.add(`${name}:${port}`);
    for (const printed of [url, lanUrl])
      if (printed) hosts.add(new URL(printed).host);
    writeJson(files.server, {
      url,
      port,
      pid: process.pid,
      started: now(),
      host,
      lanUrl,
    } satisfies Partial<ServerInfo>);
    print({ type: 'ready', url, session: files.dir, lanUrl });
    if (flags.open || opener) openPage(url, opener);
  });
  server.listen(port, host);
  // server.json stays after the exit: it keeps the port for the next serve.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(signal, () => process.exit(0));
}

// ---- requests ----
type Reply = {
  status?: number;
  type?: string;
  body: string | Buffer;
  headers?: Record<string, string>;
};

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const json = (value: object, status = 200): Reply => ({
  status,
  body: JSON.stringify(value),
});
const html = (body: string, headers?: Record<string, string>): Reply => ({
  type: 'text/html; charset=utf-8',
  body,
  headers,
});
function failure(error: unknown): Reply {
  if (error instanceof HttpError)
    return json({ error: error.message }, error.status);
  warn(`request failed: ${reason(error)}`);
  return json({ error: 'internal error' }, 500);
}

/** `hosts` gets its values when the server listens, because they contain the port. */
function answerer(files: Files, token: string, hosts: Set<string>) {
  let seq = session.lastSeq(files.events);
  let lastState: string | undefined;
  const isListener = stdoutIsRead();

  const routes: Record<
    string,
    (req: IncomingMessage) => Reply | Promise<Reply>
  > = {
    'GET /': () => html(pageHtml(readTheme())),
    'GET /state': () => {
      // A state.json that somebody edits by hand can be half written. Then use the last correct one.
      const state = readJson(files.state);
      if (state) lastState = JSON.stringify(state);
      if (!lastState) throw new HttpError(404, 'no state');
      return { body: lastState };
    },
    'GET /listener': () =>
      json(
        isListener
          ? { listening: true, via: 'serve', at: now(), session: files.dir }
          : listenerOf(files),
      ),
    'GET /events': () => ({
      type: 'application/x-ndjson',
      body: fs.existsSync(files.events) ? fs.readFileSync(files.events) : '',
    }),
    'GET /visual': () => {
      if (!fs.existsSync(files.visual)) throw new HttpError(404, 'no visual');
      // The page shows the visual in a sandboxed iframe. This header does the same in a separate tab,
      // so the scripts of the visual never get the origin of this server.
      return html(visualHtml(files.visual), {
        'content-security-policy': 'sandbox allow-scripts',
      });
    },
    'POST /send': async (req) => {
      const { actions } = await readBody(req);
      if (!Array.isArray(actions) || !actions.length)
        throw new HttpError(400, 'actions must be a non-empty array');
      const send: Send = {
        type: 'send',
        seq: seq + 1,
        at: now(),
        session: files.dir,
        actions,
      };
      fs.appendFileSync(files.events, `${JSON.stringify(send)}\n`);
      seq = send.seq;
      print(send); // this line wakes the agent
      return json({ ok: true, seq });
    },
    'POST /theme': async (req) => {
      const { theme } = await readBody(req);
      if (!isTheme(theme))
        throw new HttpError(400, 'theme must be system, light or dark');
      writeJson(themeFile, { theme });
      return json({ ok: true });
    },
  };

  return async (req: IncomingMessage): Promise<Reply> => {
    if (!URL.canParse(req.url ?? '', 'http://x'))
      throw new HttpError(400, 'bad address');
    const url = new URL(req.url ?? '', 'http://x');
    const hasToken = isSecret(url.searchParams.get('t'), token);
    const isRemote = !LOOPBACK.includes(
      req.socket.remoteAddress ?? '127.0.0.1',
    );

    // DNS rebinding: a web page can point its own hostname at 127.0.0.1, and the browser then calls it
    // "same origin". Its requests still have that hostname in Host, so only the names of this server
    // pass. A remote request with the token can use any Host (http://<name>.local): the token is
    // the proof, and a rebinding page cannot know it. A loopback request never gets that exception.
    if (
      !hosts.has(String(req.headers.host).toLowerCase()) &&
      !(isRemote && hasToken)
    )
      throw new HttpError(403, 'unrecognized Host header');
    if (token && isRemote && !hasToken)
      throw new HttpError(403, 'missing or invalid LAN token');

    // Browsers put Origin on each POST, so another tab cannot send. No Origin (curl, tests) is allowed.
    // "null" is the sandboxed visual: its address has the token too, so the token does not help it.
    const { origin } = req.headers;
    const isOwn =
      origin === undefined ||
      (origin.startsWith('http://') && hosts.has(origin.slice(7)));
    if (req.method === 'POST' && !isOwn && (origin === 'null' || !hasToken))
      throw new HttpError(403, 'cross-origin request rejected');

    const route = routes[`${req.method} ${url.pathname}`];
    if (!route) throw new HttpError(404, 'not found');
    return route(req);
  };
}

function isSecret(given: string | null, secret: string) {
  if (!secret || !given) return false;
  const [a, b] = [Buffer.from(given), Buffer.from(secret)];
  return a.length === b.length && timingSafeEqual(a, b);
}

function readBody(req: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = Number(req.headers['content-length']) || 0;
    const refuse = () =>
      reject(new HttpError(413, 'request body too large (limit 1 MB)'));
    if (size > MAX_BODY) return refuse();
    size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_BODY) return chunks.push(chunk);
      req.removeAllListeners('data');
      refuse();
    });
    req.on('error', reject);
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {});
      } catch {
        reject(new HttpError(400, 'body must be JSON'));
      }
    });
  });
}

/**
 * If the socket closes while the client still writes, the client gets a reset and not the 413. So read
 * the rest, keep nothing, and stop a client that still sends after 2 seconds.
 */
function dropRest(req: IncomingMessage) {
  req.resume();
  setTimeout(() => req.complete || req.socket.destroy(), 2000).unref();
}

// ---- addresses ----
function hostOf(flags: Flags) {
  if (flags.lan && flags.host !== undefined)
    die('use --lan or --host <addr>, not both');
  if (flags.lan && !lanAddress())
    die('--lan needs a LAN IPv4 interface and none was found');
  if (flags.lan) return '0.0.0.0';
  if (flags.host === undefined) return '127.0.0.1';
  return textOf(flags.host) || die('--host needs an address');
}

/** A private address first: with a VPN, the first address can be one that the LAN cannot reach. */
function lanAddress() {
  const all = Object.values(os.networkInterfaces()).flatMap(
    (addresses) => addresses ?? [],
  );
  const lan = all
    .filter((a) => a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  return (
    lan.find((ip) => /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(ip)) ??
    lan[0]
  );
}

function urlsOf(
  host: string,
  port: number,
  token: string,
): { url: string; lanUrl?: string } {
  const query = token && `?t=${token}`;
  if (EVERY_INTERFACE.includes(host)) {
    const lan = lanAddress();
    return {
      url: `http://127.0.0.1:${port}/`,
      lanUrl: lan && `http://${lan}:${port}/${query}`,
    };
  }
  const name = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return { url: `http://${name}:${port}/${query}` };
}

const OPENERS: Partial<Record<NodeJS.Platform, string[]>> = {
  darwin: ['open'],
  win32: ['cmd', '/c', 'start', ''],
  linux: ['xdg-open'],
  freebsd: ['xdg-open'],
  openbsd: ['xdg-open'],
};
/** Best effort: the result is one line on stderr. A failure never stops the server. */
function openPage(url: string, command: string) {
  const [program, ...args] = command
    ? [command]
    : (OPENERS[process.platform] ?? []);
  if (!program)
    return warn(`no browser opener on this platform; open ${url} by hand`);
  let isReported = false;
  const report = (ok: boolean) => {
    if (!isReported)
      warn(
        ok
          ? `opened ${url} in the browser`
          : `could not open ${url} automatically; open it by hand`,
      );
    isReported = true;
  };
  try {
    const child = spawn(program, [...args, url], {
      detached: true,
      stdio: 'ignore',
    });
    child.on('error', () => report(false));
    child.on('exit', (code) => report(code === 0));
    child.unref();
  } catch {
    report(false);
  }
}

// ---- --detach ----
export function isAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** A different program can have the same pid later, so the server must also answer for this session. */
async function runningServer(files: Files) {
  const info = readJson<ServerInfo>(files.server);
  if (!info?.url || !info.pid || !isAlive(info.pid)) return;
  try {
    const probe = new URL(info.url);
    probe.pathname = '/listener'; // the token stays in the query
    const response = await fetch(probe, { signal: AbortSignal.timeout(2000) });
    const { session } = (await response.json()) as { session?: string };
    if (response.ok && session === files.dir) return info;
  } catch {
    // no answer, or not our server
  }
}

/**
 * A server in a harness background task, or after a shell `&`, can hold the agent's turn, so `wait`
 * never runs. This starts the same server with no inherited pipes, and returns when it listens.
 */
async function serveDetached(files: Files) {
  const ready = ({ url, lanUrl, pid }: ServerInfo, already?: true) =>
    print({
      type: 'ready',
      url,
      session: files.dir,
      lanUrl,
      pid,
      log: files.log,
      already,
    });
  const running = await runningServer(files);
  if (running) return ready(running, true);

  const log = fs.openSync(files.log, 'w');
  const script = fileURLToPath(new URL('../server.ts', import.meta.url));
  const args = process.argv.slice(2).filter((arg) => arg !== '--detach');
  const child = spawn(
    process.execPath,
    [...process.execArgv, script, ...args],
    {
      detached: true, // the end of the terminal does not stop it
      stdio: ['ignore', log, log],
      windowsHide: true,
    },
  );
  fs.closeSync(log);
  let exit = '';
  child.on('exit', (code, signal) => (exit = signal ?? `exit ${code}`));
  child.on('error', (error) => (exit = error.message));
  const fail = (why: string) => {
    const last = fs
      .readFileSync(files.log, 'utf8')
      .trim()
      .split('\n')
      .pop()
      ?.replace(/^grill: /, '');
    die(
      `serve --detach: ${session.oneLine([why, last].filter(Boolean).join(': '))}; see ${files.log}`,
      1,
    );
  };

  for (const deadline = Date.now() + 10_000; ; await session.sleep(50)) {
    const info = readJson<ServerInfo>(files.server);
    if (info?.pid === child.pid && info?.url) {
      child.unref();
      return ready(info);
    }
    if (exit) fail(`the server stopped before it was ready (${exit})`);
    if (Date.now() > deadline) {
      child.kill();
      fail('the server did not start within 10s');
    }
  }
}
