// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The shared test helpers: the symbolic-link probe that each test file runs as it imports them, so test files that
// run side by side call it at the same time.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs, { readdirSync, rmSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { describe, it, mock } from 'node:test';
import { pathToFileURL } from 'node:url';
import { makesLinks, root, work } from './helpers.mjs';

// How many times each process calls `makesLinks()`.
const probesPerProcess = 300;
// How many processes call it at once.
const processes = 6;

/** Calls `makesLinks()` `probesPerProcess` times in a process of its own; resolves to its exit code and output. */
const probeInAProcess = () => {
  const helpers = pathToFileURL(join(root, 'test', 'helpers.mjs')).href;
  const script = `const { makesLinks } = await import(${JSON.stringify(helpers)});\nfor (let i = 0; i < ${probesPerProcess}; i++) makesLinks();`;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--input-type=module', '--eval', script], { cwd: root });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    child.on('close', (code) => resolve({ code, output }));
  });
};

describe('makesLinks', () => {
  it(`probes in ${processes} processes at once without failing`, async () => {
    const runs = await Promise.all(Array.from({ length: processes }, probeInAProcess));
    for (const { code, output } of runs) assert.equal(code, 0, output);
  });

  it('answers when its probe folder cannot be removed', () => {
    // Stands in for Windows, which can refuse to remove the probe folder while other processes probe at once.
    const before = new Set(readdirSync(work));
    const denied = mock.method(fs, 'rmSync', () => {
      throw Object.assign(new Error('EPERM, Permission denied'), { code: 'EPERM' });
    });
    syncBuiltinESMExports();
    try {
      assert.doesNotThrow(() => makesLinks(), 'makesLinks fails when it cannot remove its probe folder');
    } finally {
      denied.mock.restore();
      syncBuiltinESMExports();
      // The folder the stand-in kept makesLinks from removing.
      for (const name of readdirSync(work)) {
        if (name.startsWith('link-probe-') && !before.has(name))
          rmSync(join(work, name), { recursive: true, force: true });
      }
    }
  });
});
