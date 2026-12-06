// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { root } from './helpers.mjs';

// pnpm passes every argument after a script's name to the script, so a documented pnpm command writes no `--`
// separator, and a contributor or workflow runs no npm command but the one that installs pnpm (ADR-1022).
// Template-owned files are skipped because template updates replace them, and so are the project's decision records
// that keep their npm text: the ones ADR-1022 amends, and ADR-1022, which names what they say.
const SKIPPED = [
  'vendor/',
  '.template/',
  '.github/skills/',
  '.github/prompts/',
  '.github/agents/',
  '.github/instructions/project-template.instructions.md',
  '.claude/',
  'docs/decisions/project-template/',
  'docs/decisions/1001-the-toolchain-lives-in-this-repository-and-a-library-calls-it-by-one-pinned-commit.md',
  'docs/decisions/1005-biome-lints-astro-components-without-formatting-them.md',
  'docs/decisions/1008-the-brand-is-vendored-from-an-attested-release-and-the-theme-restyles-only-starlights-markup.md',
  'docs/decisions/1009-brands-vendoring-script-is-vendored-and-pinned-in-the-brand-lock.md',
  'docs/decisions/1011-a-site-can-require-headings-on-the-pages-a-glob-names-and-the-build-fails-a-page-without-them.md',
  'docs/decisions/1012-the-build-fails-a-library-component-that-reads-a-token-the-brand-does-not-offer.md',
  'docs/decisions/1013-the-site-workflow-loads-each-page-in-a-browser-and-fails-an-element-that-leaves-its-content-column.md',
  'docs/decisions/1022-the-toolchain-installs-with-pnpm-and-the-site-workflow-installs-its-production-packages-without-scripts.md',
  'docs/best-practices-criteria.md',
  'CLAUDE.md',
];
// The patterns are built from pieces so this file's own lines never match the scan.
const NPM = 'npm';
const SEPARATOR = /\bpnpm run [\w:-]+ '?--'?(?=[\s`"]|$)/;
const NPM_COMMAND = new RegExp(`\\b${NPM} (?:ci|run|install)\\b(?! --global pnpm\\b)`);
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((file) => /\.(md|mdx|mjs|astro|ya?ml)$/.test(file) && !SKIPPED.some((path) => file.startsWith(path)));

function scan(pattern) {
  const found = [];
  for (const file of files) {
    for (const [index, line] of readFileSync(join(root, file), 'utf8').split(/\r?\n/).entries()) {
      if (pattern.test(line)) {
        found.push(`${file}:${index + 1}`);
      }
    }
  }
  return found;
}

describe('the documented pnpm commands', () => {
  it('write no separator after the script', () => {
    const found = scan(SEPARATOR);
    assert.deepEqual(
      found,
      [],
      `pnpm passes the arguments after a script's name to it; write no -- separator in:\n${found.join('\n')}`,
    );
  });

  it('run no npm command but the install of pnpm', () => {
    const found = scan(NPM_COMMAND);
    assert.deepEqual(found, [], `Run pnpm, not npm, in:\n${found.join('\n')}`);
  });

  it('find a separator and an npm command, and pass pnpm commands', () => {
    const BARE = '--';
    const QUOTED = `'${BARE}'`;
    for (const line of [`pnpm run dev ${BARE} ../Buffers`, `pnpm run site ${QUOTED} build .`]) {
      assert.ok(SEPARATOR.test(line), line);
    }
    for (const line of ['pnpm run browser --with-deps', 'pnpm install --frozen-lockfile']) {
      assert.ok(!SEPARATOR.test(line), line);
    }
    for (const line of [`${NPM} run build`, `${NPM} ci --ignore-scripts`]) {
      assert.ok(NPM_COMMAND.test(line), line);
    }
    for (const line of [`${NPM} install --global pnpm`, 'pnpm run build']) {
      assert.ok(!NPM_COMMAND.test(line), line);
    }
  });

  it('scan the documents that hold the commands', () => {
    for (const file of [
      'README.md',
      'AGENTS.md',
      'CONTRIBUTING.md',
      'CHANGELOG.md',
      '.github/workflows/ci.yml',
      '.github/workflows/site.yml',
      'scripts/site.mjs',
      'src/library.mjs',
    ]) {
      assert.ok(files.includes(file), file);
    }
  });
});
