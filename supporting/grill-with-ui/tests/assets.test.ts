// The browser scripts: joined and without types, they must stay valid JavaScript in 1 shared scope.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { bundle } from '../../../skills/grill-with-ui/lib/assets.ts';

for (const entry of ['page/page.ts', 'kit/visual-kit.ts'])
  test(`${entry}: no name is used twice, no import is left, and the script cannot close its element`, () => {
    const script = bundle(entry);
    // It only parses the script. A name that 2 modules declare is a syntax error.
    assert.doesNotThrow(() => new vm.Script(`(async () => {${script}\n})`));
    assert.doesNotMatch(script, /^(import|export) /m);
    assert.doesNotMatch(script, /<\/script|<!--/i);
  });
