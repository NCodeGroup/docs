// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A run of the browser check whose --test-name-pattern matches no test ends. Such a run loads the file and runs none
// of its hooks, so a browser the file opened as it loaded, for a hook to close, would keep the run open for good.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { root } from './helpers.mjs';

// Generous, since such a run only loads the file and runs no test. The limit is here so that a run that never ends
// fails the test instead of hanging it.
const SECONDS = 60;

describe('a run of test/browser.test.mjs with a name filter', () => {
  it('ends when the filter matches no test', () => {
    const env = { ...process.env };
    // The runner sets this for each file it runs, and a `node --test` that finds it runs no file.
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(
      process.execPath,
      ['--test', '--test-reporter=tap', '--test-name-pattern', 'a name that no test has', 'test/browser.test.mjs'],
      { cwd: root, env, encoding: 'utf8', timeout: SECONDS * 1000 },
    );
    assert.notEqual(result.error?.code, 'ETIMEDOUT', `the run did not end in ${SECONDS} s`);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.equal(result.status, 0, output);
    assert.match(result.stdout, /^# suites 0$/m, `the filter matched a test:\n${output}`);
  });
});
