// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { root } from './helpers.mjs';

// R1 to R3 of docs/assurance-case.md rest on site.yml and pnpm-workspace.yaml as written. The workflow runs in other
// repositories, where nothing else would notice a weakened permission, pin or install, so the tests read both as text.
const workflow = readFileSync(join(root, '.github/workflows/site.yml'), 'utf8');
const fixtureSite = readFileSync(join(root, '.github/workflows/fixture-site.yml'), 'utf8');
const workspace = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');

// The workflow is read as text, without a YAML package (ADR-1000), so a job is the lines from its key to the next
// key at its indent or less; comment lines are dropped so a comment can't satisfy or break an assertion.
function job(name) {
  const lines = workflow.split(/\r?\n/);
  const start = lines.indexOf(`  ${name}:`);
  assert.ok(start >= 0, `.github/workflows/site.yml has no job ${name}`);
  const end = lines.findIndex((line, index) => index > start && /^ {0,2}\S/.test(line));
  return lines
    .slice(start, end < 0 ? undefined : end)
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');
}

describe('the site workflow and the pnpm settings', () => {
  it('give the build job no write permission and keep no credentials (R1)', () => {
    assert.match(workflow, /^permissions: \{\}$/m);
    const build = job('build');
    assert.match(build, /^ {6}contents: read$/m);
    assert.match(build, /^ {6}pages: read$/m);
    assert.doesNotMatch(build, /: write$/m);
    const checkouts = build.match(/uses: actions\/checkout@/g) ?? [];
    assert.ok(checkouts.length > 0, 'the build job checks out nothing');
    assert.equal((build.match(/^ +persist-credentials: false$/gm) ?? []).length, checkouts.length);
  });

  it('give the deploy job only the Pages and OIDC write permissions it needs (R2)', () => {
    const deploy = job('deploy');
    const writes = (deploy.match(/^[ \t]+[\w-]+: write(-all)?$/gm) ?? []).map((line) => line.trim()).sort();
    assert.deepEqual(writes, ['id-token: write', 'pages: write']);
  });

  it('deploy only from the default branch, running nothing of the library or the toolchain (R2)', () => {
    const deploy = job('deploy');
    assert.match(
      deploy,
      /^ {4}if: inputs\.deploy && github\.ref == format\('refs\/heads\/\{0\}', github\.event\.repository\.default_branch\)$/m,
    );
    assert.match(deploy, /^ {6}name: github-pages$/m);
    assert.doesNotMatch(deploy, /actions\/checkout@|^[ \t]*(- )?run:/m);
  });

  it('check the toolchain out at the pinned commit, and stop a run that knows no commit (R3)', () => {
    const build = job('build');
    assert.match(build, /^ {10}ref: \$\{\{ inputs\.toolchain-ref \|\| job\.workflow_sha \}\}$/m);
    assert.match(build, /^ {8}if: inputs\.toolchain-ref == '' && !job\.workflow_sha$/m);
    assert.match(build, /^ {10}exit 1$/m);
  });

  it('pin every action by commit and install the locked packages without scripts or a cache (R3)', () => {
    const uses = [...workflow.matchAll(/^[ \t]*(?:- )?uses: (\S+)/gm)].map((match) => match[1]);
    assert.ok(uses.length > 0, '.github/workflows/site.yml uses no action');
    assert.deepEqual(
      uses.filter((use) => !/@[0-9a-f]{40}$/.test(use)),
      [],
    );
    assert.match(workflow, /^cache-mode: none$/m);
    assert.match(workflow, /^ +package-manager-cache: false$/m);
    assert.match(workflow, /^ +run: pnpm install --frozen-lockfile --prod --ignore-scripts$/m);
    assert.match(workflow, /^ +package_json_file: toolchain\/package\.json$/m);
    assert.doesNotMatch(workflow, /actions\/cache@/);
  });

  it('upload the site for GitHub Pages only once the layout check has passed, and a failing site under its own name', () => {
    // A step is the lines from its "- " at the build job's step indent to the next one.
    const steps = job('build').split(/^ {6}- /m);
    const check = steps.findIndex((step) => /^ +run: node scripts\/site\.mjs check$/m.test(step));
    assert.ok(check >= 0, "the build job does not check the layout in the runner's browser");
    assert.match(steps[check], /^ {8}id: layout$/m);
    const uploads = steps.filter((step) => step.includes('actions/upload-pages-artifact@'));
    assert.equal(
      uploads.length,
      2,
      'the build job does not upload the site once to publish and once on a failed check',
    );
    assert.ok(steps.indexOf(uploads[0]) > check, 'the build job uploads the site before the layout check');
    assert.doesNotMatch(uploads[0], /^ {8}if:|^ {10}name:/m);
    assert.match(uploads[1], /^ {8}if: failure\(\) && steps\.layout\.outcome == 'failure'$/m);
    assert.match(uploads[1], /^ {10}name: site-failing-layout-check-\$\{\{ github\.run_attempt \}\}$/m);
  });

  it('install the .NET SDKs the API reference needs before the build, and none for a site without one', () => {
    const steps = job('build').split(/^ {6}- /m);
    const at = (pattern) => steps.findIndex((step) => pattern.test(step));
    const find = at(/^ +run: node scripts\/reference-sdks\.mjs >> "\$GITHUB_OUTPUT"$/m);
    assert.ok(find >= 0, 'the build job does not look for the SDKs');
    assert.match(steps[find], /^ {8}id: sdks$/m);
    for (const sdk of ['library', 'extractor']) {
      const install = at(new RegExp(`^ {10}global-json-file: \\$\\{\\{ steps\\.sdks\\.outputs\\.${sdk} \\}\\}$`, 'm'));
      assert.ok(install > find && install < at(/^ +run: node scripts\/site\.mjs build$/m), sdk);
      assert.match(steps[install], new RegExp(`^ {8}if: steps\\.sdks\\.outputs\\.${sdk} != ''$`, 'm'));
      assert.match(steps[install], /^ {8}uses: actions\/setup-dotnet@/m);
    }
  });

  it("take the library and its content folder once, from the job's environment, and no value in a command", () => {
    const build = job('build');
    const environment = [
      '    env:',
      '      DOCS_LIBRARY: ${{ github.workspace }}/library/${{ inputs.library-path }}',
      '      DOCS_CONTENT: ${{ inputs.content-path }}',
      '    steps:',
    ];
    assert.ok(build.includes(`\n${environment.join('\n')}\n`), "the build job's env does not name the site");
    for (const name of ['DOCS_LIBRARY', 'DOCS_CONTENT'])
      assert.equal((build.match(new RegExp(`^ +${name}:`, 'gm')) ?? []).length, 1, `${name} is set once`);
    assert.doesNotMatch(build, /^ +run: .*\$\{\{/m);
  });

  it('build the fixture as a library does, in a workflow of its own that deploys nothing', () => {
    assert.match(fixtureSite, /^permissions: \{\}$/m);
    assert.match(
      fixtureSite,
      /^ {4}uses: \.\/\.github\/workflows\/site\.yml\n {4}with:\n {6}library-path: fixture\n$/m,
    );
    assert.doesNotMatch(fixtureSite, /deploy: /);
    // CodeQL reports cache poisoning in site.yml where a workflow of this repository calls it on this event.
    assert.doesNotMatch(fixtureSite, /^ *workflow_dispatch:/m);
    assert.match(fixtureSite, /reference\/api\/ncode-fixture\/vault\/index\.html/);
    const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
    assert.doesNotMatch(ci, /: write$|workflows\/site\.yml\n/m);
  });

  it('fail the fixture whose uploaded site lacks a page of the reference, naming the page', (t) => {
    if (spawnSync('bash', ['--version']).status !== 0) return t.skip('there is no bash on PATH');
    // The loop of the job's script, run as GitHub runs a step, on a listing of the site's files the test writes.
    const loop = /^ {10}for page in [^\n]+\n[\s\S]*?^ {10}done$/m.exec(fixtureSite)?.[0];
    assert.ok(loop, '.github/workflows/fixture-site.yml has no loop over the pages');
    const folder = mkdtempSync(join(tmpdir(), 'ncode-fixture-site-'));
    // WSL's bash.exe, the bash on PATH on many Windows machines, holds the folder a moment after it ends.
    t.after(() => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
    const look = (...files) => {
      writeFileSync(join(folder, 'files.txt'), files.map((file) => `${file}\n`).join(''));
      // On stdin, since WSL's bash.exe expands the variables of a -c script before bash runs it.
      const { status, stdout } = spawnSync('bash', ['-e', '-s'], { cwd: folder, encoding: 'utf8', input: loop });
      return { status, stdout };
    };
    const lacks = (page) => ({
      status: 1,
      stdout: `::error::The site site.yml built from fixture/ has no ${page}.\n`,
    });
    const index = 'reference/api/index.html';
    const type = 'reference/api/ncode-fixture/vault/index.html';
    // tar --list prints each file of the artifact after ./
    assert.deepEqual(look('./index.html', `./${index}`, `./${type}`), { status: 0, stdout: '' });
    assert.deepEqual(look('./index.html', `./${type}`), lacks(index));
    assert.deepEqual(look('./index.html', `./${index}`), lacks(type));
    assert.deepEqual(look(index, type), lacks(index));
  });

  it("check the layout in the runner's Google Chrome, installing no browser through playwright or npx", () => {
    assert.doesNotMatch(job('build'), /playwright|npx /);
  });

  it('take only releases at least three days old, and run no unreviewed build script (R3)', () => {
    assert.match(workspace, /^minimumReleaseAge: 4320$/m);
    assert.match(workspace, /^strictDepBuilds: true$/m);
    assert.match(workspace, /^publicHoistPattern:\n {2}- '@bruits\/satteri-\*'$/m);
    assert.match(workspace, /^saveExact: true$/m);
    assert.match(workspace, /^allowBuilds:\n(?: {2}#.*\n)* {2}fsevents: false$/m);
  });

  it('lock one version of @astrojs/markdown-satteri, the one package.json names (ADR-1000)', () => {
    // Each locked version is a `  '@astrojs/markdown-satteri@<version>':` key of pnpm-lock.yaml.
    const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
    const versions = [...lock.matchAll(/^ {2}'@astrojs\/markdown-satteri@(\d[^'(]*)/gm)].map((match) => match[1]);
    const { dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    assert.deepEqual(
      [...new Set(versions)],
      [dependencies['@astrojs/markdown-satteri']],
      'astro, Starlight and package.json do not share one version of @astrojs/markdown-satteri',
    );
  });
});
