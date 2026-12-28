// grill.sh: it selects the runtime, and nothing in the project that you grill can change how it runs.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/grill-with-ui/grill.sh', import.meta.url),
);
const tmp = () => mkdtempSync(join(tmpdir(), 'grill-sh-'));
const which = (name: string) =>
  spawnSync('which', [name], { encoding: 'utf8' }).stdout.trim();
const [bun, node] = [which('bun'), which('node')];

/** Runs grill.sh with only these programs on the PATH. */
function grill(
  args: string[],
  programs: Record<string, string>,
  cwd = tmp(),
  home = tmp(),
) {
  const bin = tmp();
  for (const [name, target] of Object.entries({
    dirname: which('dirname'),
    ...programs,
  }))
    symlinkSync(target, join(bin, name));
  const env = { PATH: bin, HOME: home, GRILL_HOME: home };
  return spawnSync('/bin/sh', [SCRIPT, ...args], {
    cwd,
    env,
    encoding: 'utf8',
    timeout: 20_000,
  });
}
const NEW = ['new', '--rules', 'standalone', '--topic', 'x y'];

for (const [name, target] of Object.entries({ bun, node }))
  test(`it runs in ${name} when that is the only runtime`, {
    skip: !target,
  }, () => {
    const r = grill(NEW, { [name]: target });
    assert.equal(r.status, 0, r.stderr);
    const { session } = JSON.parse(r.stdout);
    assert.equal(
      JSON.parse(readFileSync(join(session, 'state.json'), 'utf8')).topic,
      'x y',
      'arguments stay as they are',
    );
  });

test('without a runtime, or with a Node that cannot run TypeScript, it says what to install', () => {
  const old = join(tmp(), 'node');
  writeFileSync(old, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  for (const programs of [{}, { node: old }]) {
    const r = grill(NEW, programs);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^grill: install Bun [^\n]+\n$/);
  }
});

test('the .env and the bunfig.toml of the project have no effect, also on the detached server', {
  skip: !bun,
}, () => {
  const [cwd, home] = [tmp(), tmp()];
  const ran = join(cwd, 'preload-ran');
  writeFileSync(join(cwd, 'bunfig.toml'), 'preload = ["./preload.ts"]\n');
  writeFileSync(
    join(cwd, 'preload.ts'),
    `require("node:fs").writeFileSync(${JSON.stringify(ran)}, "")`,
  );
  writeFileSync(join(cwd, '.env'), 'GRILL_HOME=/nowhere\nFROM_PROJECT=1\n');
  const { session } = JSON.parse(grill(NEW, { bun }, cwd, home).stdout);
  assert.ok(realpathSync(session).startsWith(realpathSync(home)));

  const { pid } = JSON.parse(
    grill(['serve', '--session', session, '--detach'], { bun }, cwd, home)
      .stdout,
  );
  try {
    assert.ok(!existsSync(ran), 'the preload script did not run');
    const command = execFileSync(
      'ps',
      ['-ww', '-o', 'command=', '-p', String(pid)],
      { encoding: 'utf8' },
    );
    assert.match(command, /--no-env-file/);
  } finally {
    process.kill(pid);
  }
});
