import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('external GitHub Actions are pinned to full commit SHAs', () => {
  for (const file of readdirSync('.github/workflows').filter((name) => /\.ya?ml$/.test(name))) {
    const lines = readFileSync(`.github/workflows/${file}`, 'utf8').split('\n');
    for (const [index, line] of lines.entries()) {
      const match = line.match(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/);
      if (!match || match[1].startsWith('./') || match[1].startsWith('docker://')) continue;
      assert.match(match[1], /@[0-9a-f]{40}$/, `${file}:${index + 1}: external action must use a full SHA`);
    }
  }
});
