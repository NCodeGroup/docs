// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// consumers.json lists the NCode sites CI builds with each pull request's toolchain (ADR-1028): it matches
// schema/consumers.schema.json, names each repository once as owner/name, and is the one source of ci.yml's site
// matrix, which scripts/consumers.mjs prints from it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CONSUMERS, consumersMatrix, DEFAULT_CONTENT, readConsumers } from '../scripts/consumers.mjs';
import { root, work } from './helpers.mjs';

const SITES = ['NCodeGroup/Coordination', 'NCodeGroup/Identity', 'NCodeGroup/Registration'];

/** A list file under .work/consumers/ holding `data`, written as JSON unless it is a string. */
function listFile(name, data) {
  const folder = join(work, 'consumers');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${name}.json`);
  writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  return file;
}

const script = (...args) =>
  spawnSync(process.execPath, [join(root, 'scripts', 'consumers.mjs'), ...args], { cwd: root, encoding: 'utf8' });

// ci.yml is read as text, without a YAML package (ADR-1000), as test/workflow.test.mjs reads site.yml: a job is the
// lines from its key to the next key at its indent or less, without comment lines.
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
function job(name) {
  const lines = ci.split(/\r?\n/);
  const start = lines.indexOf(`  ${name}:`);
  assert.ok(start >= 0, `.github/workflows/ci.yml has no job ${name}`);
  const end = lines.findIndex((line, index) => index > start && /^ {0,2}\S/.test(line));
  return lines
    .slice(start, end < 0 ? undefined : end)
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');
}

describe('consumers.json', () => {
  it('matches its schema and lists the NCode sites, each once, at docs/site', () => {
    const sites = readConsumers();
    assert.deepEqual(
      sites.map((site) => site.repository),
      SITES,
    );
    for (const site of sites) assert.equal(site.content, DEFAULT_CONTENT);
    assert.equal(JSON.parse(readFileSync(CONSUMERS, 'utf8')).$schema, './schema/consumers.schema.json');
  });

  it('names each repository as owner/name', () => {
    for (const repository of ['Buffers', 'NCodeGroup/', '/Buffers', '-NCodeGroup/Buffers', 'NCodeGroup/..', 'a/b/c']) {
      const file = listFile('not-owner-name', { sites: [{ repository }] });
      assert.throws(() => readConsumers(file), /sites\[0\]\.repository .* does not have the form/, repository);
    }
  });

  it('lists a repository once, ignoring case', () => {
    const file = listFile('twice', {
      sites: [{ repository: 'NCodeGroup/Buffers' }, { repository: 'ncodegroup/buffers' }],
    });
    assert.throws(() => readConsumers(file), /sites\[1\] lists ncodegroup\/buffers, which sites\[0\] lists already/);
  });

  it('takes a content folder inside the repository, docs/site when an entry names none', () => {
    const file = listFile('content', { sites: [{ repository: 'a/b' }, { repository: 'a/c', content: 'site/pages' }] });
    assert.deepEqual(readConsumers(file), [
      { repository: 'a/b', content: 'docs/site' },
      { repository: 'a/c', content: 'site/pages' },
    ]);
    for (const content of ['../docs/site', '/docs/site', 'docs/../site', 'docs\\site', '']) {
      const outside = listFile('content-outside', { sites: [{ repository: 'a/b', content }] });
      assert.throws(() => readConsumers(outside), /sites\[0\]\.content/, content);
    }
  });

  it('refuses a file that is not JSON, an unknown key and an empty list, naming the file', () => {
    const notJson = listFile('not-json', 'not json');
    assert.throws(() => readConsumers(notJson), /not-json\.json could not be read as JSON/);
    const unknown = listFile('unknown', { sites: [{ repository: 'a/b', branch: 'main' }] });
    assert.throws(() => readConsumers(unknown), /sites\[0\] has an unknown key "branch"/);
    const empty = listFile('empty', { sites: [] });
    assert.throws(() => readConsumers(empty), /sites must have at least 1 entry/);
  });
});

describe("ci.yml's site matrix", () => {
  it('is what scripts/consumers.mjs prints from consumers.json', () => {
    const result = script();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), consumersMatrix(readConsumers()));
    assert.deepEqual(
      JSON.parse(result.stdout).include.map((site) => site.repository),
      SITES,
    );
  });

  it('is not printed from a list the script cannot use', () => {
    const result = script(listFile('cli-twice', { sites: [{ repository: 'a/b' }, { repository: 'A/B' }] }));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /cli-twice\.json is not a valid list of sites/);
  });

  it('comes from consumers.json alone, through the consumers job', () => {
    const consumers = job('consumers');
    assert.match(consumers, /^ {10}matrix=\$\(node scripts\/consumers\.mjs\)$/m);
    assert.match(consumers, /^ {6}matrix: \$\{\{ steps\.list\.outputs\.matrix \}\}$/m);
    const site = job('site');
    assert.match(site, /^ {4}needs: consumers$/m);
    assert.match(site, /^ {6}matrix: \$\{\{ fromJSON\(needs\.consumers\.outputs\.matrix\) \}\}$/m);
    assert.match(site, /^ {6}fail-fast: false$/m);
    // A repository written into the workflow would be a second list that consumers.json does not govern.
    for (const repository of SITES) assert.ok(!ci.includes(repository), `ci.yml names ${repository}`);
  });

  it('builds and checks each site as site.yml does, with no write permission, kept credential or cache', () => {
    for (const name of ['consumers', 'site', 'sites']) {
      const text = job(name);
      assert.doesNotMatch(text, /: write$/m, name);
      assert.doesNotMatch(text, /actions\/cache@|cache-mode|^ +cache: /m, name);
      for (const uses of text.match(/uses: \S+/g) ?? []) assert.match(uses, /@[0-9a-f]{40}$/, `${name}: ${uses}`);
      const checkouts = (text.match(/uses: actions\/checkout@/g) ?? []).length;
      assert.equal((text.match(/^ +persist-credentials: false$/gm) ?? []).length, checkouts, name);
      const nodes = (text.match(/uses: actions\/setup-node@/g) ?? []).length;
      assert.equal((text.match(/^ +package-manager-cache: false$/gm) ?? []).length, nodes, name);
    }
    const site = job('site');
    assert.match(site, /^ {10}repository: \$\{\{ matrix\.repository \}\}$/m);
    assert.doesNotMatch(site, /token:/);
    assert.match(site, /^ {8}run: pnpm install --frozen-lockfile --prod --ignore-scripts$/m);
    // The SDKs of a site with an API reference, as site.yml installs them.
    assert.match(site, /^ {8}run: node scripts\/reference-sdks\.mjs >> "\$GITHUB_OUTPUT"$/m);
    for (const sdk of ['library', 'extractor']) {
      assert.ok(site.includes(`        if: steps.sdks.outputs.${sdk} != ''\n        uses: actions/setup-dotnet@`), sdk);
      assert.ok(site.includes(`          global-json-file: \${{ steps.sdks.outputs.${sdk} }}`), sdk);
    }
    // The build step and the check step take the library, the content folder and the output folder from the job's
    // env, which sets each once, before the steps, so no step can set a value of its own.
    const jobEnv = [
      / {4}env:/,
      / {6}DOCS_LIBRARY: \$\{\{ github\.workspace \}\}\/library/,
      / {6}DOCS_CONTENT: \$\{\{ matrix\.content \}\}/,
      / {6}DOCS_OUT: \$\{\{ github\.workspace \}\}\/site/,
      / {4}steps:/,
    ];
    assert.match(site, new RegExp(`^${jobEnv.map((line) => line.source).join('\n')}$`, 'm'));
    for (const name of ['DOCS_LIBRARY', 'DOCS_CONTENT', 'DOCS_OUT']) {
      assert.equal((site.match(new RegExp(`^ +${name}:`, 'gm')) ?? []).length, 1, `${name} is set once`);
    }
    assert.match(site, /^ {8}run: pnpm run site build$/m);
    assert.match(site, /^ {8}run: pnpm run site check$/m);
    // A matrix value reaches a command only through env.
    assert.doesNotMatch(site, /run: .*\$\{\{/);
  });

  it('reports every site in one check, which fails unless each site job passed', () => {
    const sites = job('sites');
    assert.match(sites, /^ {4}name: Every NCode site builds$/m);
    assert.match(sites, /^ {4}needs: \[consumers, site\]$/m);
    assert.match(sites, /^ {4}if: \$\{\{ !cancelled\(\) \}\}$/m);
    assert.match(sites, /^ {10}RESULT: \$\{\{ needs\.site\.result \}\}$/m);
    // needs.site.result is skipped or cancelled when the consumers job fails, so only success passes.
    assert.match(sites, /^ {10}if \[ "\$RESULT" != "success" \]; then$/m);
    assert.match(sites, /^ {12}exit 1$/m);
  });
});
