// The visual kit: diagram layout (pure) and how the server inlines the kit.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  draw,
  flow,
  sequence,
} from '../../../skills/grill-with-ui/kit/diagram.ts';
import { bundle } from '../../../skills/grill-with-ui/lib/assets.ts';

const skill = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../skills/grill-with-ui',
);
const SERVER = join(skill, 'server.ts');
const js = bundle('kit/visual-kit.ts');
const css = readFileSync(join(skill, 'kit/visual-kit.css'), 'utf8');
const nodes = (...ids) => ids.map((id) => ({ id, label: `Node ${id}` }));
const at = (g, id) => g.nodes.find((n) => n.id === id);

test('flow: each edge goes forward, and no two nodes overlap', () => {
  for (const dir of ['right', 'down'] as const) {
    const g = flow({
      dir,
      nodes: nodes('a', 'b', 'c', 'd', 'e', 'f'),
      edges: [
        ['a', 'b'],
        ['a', 'c'],
        ['a', 'd'],
        ['b', 'e'],
        ['c', 'e'],
        ['a', 'e', 'skips a layer'],
        ['e', 'f'],
      ],
    });
    const main = dir === 'right' ? 'x' : 'y';
    for (const [from, to] of [
      ['a', 'b'],
      ['b', 'e'],
      ['a', 'e'],
      ['e', 'f'],
    ])
      assert.ok(
        at(g, from)[main] < at(g, to)[main],
        `${dir} ${from} before ${to}`,
      );
    for (const p of g.nodes)
      for (const q of g.nodes)
        if (p !== q)
          assert.ok(
            p.x + p.w <= q.x ||
              q.x + q.w <= p.x ||
              p.y + p.h <= q.y ||
              q.y + q.h <= p.y,
            `${p.id} overlaps ${q.id}`,
          );
    for (const n of g.nodes)
      assert.ok(
        n.x >= 0 && n.y >= 0 && n.x + n.w <= g.width && n.y + n.h <= g.height,
        `${n.id} is inside the drawing`,
      );
  }
});

test('flow: cycles, self loops and unconnected nodes still lay out, and the arrow keeps its direction', () => {
  const g = flow({
    nodes: nodes('a', 'b', 'c', 'alone'),
    edges: [
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'a', 'retry'],
      ['b', 'b'],
    ],
  });
  assert.equal(g.nodes.length, 4);
  assert.equal(g.edges.length, 4);
  const back = g.edges.find((e) => e.label === 'retry');
  assert.ok(
    back.points[0][0] > back.points.at(-1)[0],
    'drawn from c back to a',
  );
});

test('a bad spec says what is wrong', () => {
  assert.throws(
    () => flow({ nodes: nodes('a'), edges: [['a', 'zz']] }),
    /"zz"/,
  );
  assert.throws(() => flow({ nodes: nodes('a', 'a') }), /"a".*twice/);
  assert.throws(() => flow({} as never), /nodes/);
  assert.throws(
    () => sequence({ actors: ['a'], steps: [['a', 'b', 'x']] }),
    /"b"/,
  );
  assert.throws(() => draw('pie', {} as never), /pie/);
});

test('draw: labels are escaped, the drawing is labelled, assumed parts are marked', () => {
  const svg = draw('flow', {
    title: 'Q & A',
    nodes: [
      { id: 'a', label: '<img src=x>', assumed: 'Q4' },
      { id: 'b', label: 'B' },
    ],
    edges: [['a', 'b', '<b>']],
  });
  assert.ok(!svg.includes('<img') && !svg.includes('<b>'));
  assert.match(svg, /role="img" aria-label="Q &amp; A/);
  assert.match(svg, /assumed · Q4/);
  const seq = draw('sequence', {
    actors: ['Page', 'Server'],
    steps: [
      ['Page', 'Server', 'POST /send'],
      ['Server', 'Server', 'append'],
      { from: 'Server', to: 'Page', label: 'ok', assumed: 'Q2' },
    ],
  });
  assert.match(seq, /POST \/send/);
  assert.match(seq, /assumed · Q2/);
});

test('the kit is safe to inline and needs no network', () => {
  assert.ok(!/<\/script|<!--/i.test(js) && !/<\/style/i.test(css));
  assert.ok(!js.includes('://') && !css.includes('://'));
});

const env = {
  ...process.env,
  GRILL_HOME: mkdtempSync(join(tmpdir(), 'grill-kit-')),
};
const cwd = mkdtempSync(join(tmpdir(), 'grill-kitp-'));
const cli = (...args) =>
  spawnSync(process.execPath, [SERVER, ...args], {
    cwd,
    env,
    encoding: 'utf8',
  });

test('export: writes the visual with the kit inlined in place of its marker; a visual without the marker is copied as it is', () => {
  const { session } = JSON.parse(
    execFileSync(
      process.execPath,
      [SERVER, 'new', '--rules', 'standalone', '--topic', 'Kit'],
      {
        cwd,
        env,
        encoding: 'utf8',
      },
    ),
  );
  const missing = cli(
    'export',
    '--session',
    session,
    '--to',
    'docs/x-visual.html',
  );
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /^grill: [^\n]*no visual[^\n]*\n$/);

  writeFileSync(
    join(session, 'visual.html'),
    '<!doctype html><!-- grill-kit --><h1>$& kept</h1>',
  );
  const r = cli('export', '--session', session, '--to', 'docs/x-visual.html');
  assert.equal(r.status, 0, r.stderr);
  const out = readFileSync(join(cwd, 'docs/x-visual.html'), 'utf8');
  assert.ok(
    out.includes(css) &&
      out.includes(js) &&
      out.includes('<h1>$& kept</h1>') &&
      !out.includes('<!-- grill-kit -->'),
  );
  assert.equal(JSON.parse(r.stdout).ok, true);

  writeFileSync(join(session, 'visual.html'), '<h1>by hand</h1>');
  cli('export', '--session', session, '--to', 'docs/y.html');
  assert.equal(
    readFileSync(join(cwd, 'docs/y.html'), 'utf8'),
    '<h1>by hand</h1>',
  );
  assert.notEqual(cli('export', '--session', session).status, 0);
  assert.ok(!existsSync(join(cwd, 'true')));
});
