// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// site new writes a starter that builds and passes the layout check for each kind, pinned to the toolchain's release,
// and refuses to write over a site.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pinWorkflow, PLACEHOLDER_PIN, releaseOf } from '../src/starter.mjs';
import { fixture, work } from './helpers.mjs';

describe('the release a starter pins', () => {
  const git = (cwd, ...args) => {
    const result = spawnSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const repository = (name) => {
    const folder = join(work, 'starter-git', name);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    git(folder, 'init', '--quiet');
    return folder;
  };

  it('is the newest version tag the checkout holds, by its commit', () => {
    const folder = repository('tagged');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'One');
    git(folder, 'tag', 'v1.2.3');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'Two');
    git(folder, 'tag', 'v1.3.0');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'Three');
    git(folder, 'tag', 'latest');
    assert.deepEqual(releaseOf(folder), { commit: git(folder, 'rev-parse', 'v1.3.0'), version: 'v1.3.0' });
  });

  it('is none in a checkout with no version tag, or outside any checkout', () => {
    const folder = repository('untagged');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'One');
    git(folder, 'tag', 'latest');
    assert.equal(releaseOf(folder), undefined);
    const outside = mkdtempSync(join(tmpdir(), 'ncode-starter-'));
    try {
      assert.equal(releaseOf(outside), undefined);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe('the pinned caller workflow', () => {
  const text = readFileSync(join(fixture, '.github', 'workflows', 'docs.yml'), 'utf8');

  it("sets the fixture's placeholder pin to the release's commit and version", () => {
    const pinned = pinWorkflow(text, { commit: 'a'.repeat(40), version: 'v9.8.7' });
    assert.equal(pinned.includes(PLACEHOLDER_PIN), false);
    assert.match(pinned, /site\.yml@a{40} # v9\.8\.7$/m);
    assert.equal(pinned.split('\n').length, text.split('\n').length);
  });

  it('keeps the placeholder pin without a release', () => {
    assert.equal(pinWorkflow(text, undefined), text);
  });

  it('refuses a workflow without the placeholder pin', () => {
    assert.throws(() => pinWorkflow('jobs: {}\n', undefined), /no placeholder pin/);
  });
});
