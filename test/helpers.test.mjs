// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The shared test helpers: the symbolic-link probe that each test file runs as it imports them, so test files that
// run side by side call it at the same time.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { root } from './helpers.mjs';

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
});
