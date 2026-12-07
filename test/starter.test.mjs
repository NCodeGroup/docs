// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// site new writes a starter that builds and passes the layout check for each kind, pinned to the toolchain's release,
// and refuses to write over a site.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { listFiles } from '../src/library.mjs';
import { pinWorkflow, PLACEHOLDER_PIN, releaseOf, writeStarter } from '../src/starter.mjs';
import { fixture, root, work } from './helpers.mjs';

// The command runs without the variables pnpm and CI set, so a test's result does not depend on the shell it runs in.
const { INIT_CWD: _initCwd, SITE_URL: _siteUrl, ...env } = process.env;
const run = (args, cwd = root) =>
  spawnSync(process.execPath, [join(root, 'scripts', 'site.mjs'), ...args], { cwd, env, encoding: 'utf8' });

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

describe('the starter site new writes', () => {
  const folderFor = (name) => {
    const folder = join(work, 'starter', name);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    return folder;
  };
  const textOf = (folder) => {
    const texts = {};
    const files = [
      ...listFiles(join(folder, 'docs', 'site')).map(({ path }) => `docs/site/${path}`),
      'build/site.mjs',
      '.github/workflows/docs.yml',
    ];
    for (const path of files) texts[path] = readFileSync(join(folder, ...path.split('/')), 'utf8');
    return texts;
  };
  const configOf = (folder) => JSON.parse(readFileSync(join(folder, 'docs', 'site', 'site.config.json'), 'utf8'));

  it('writes the library starter, filled with the names its folder gives', () => {
    const folder = folderFor('Widgets');
    const { files } = writeStarter(folder);
    assert.deepEqual(files, [
      '.github/workflows/docs.yml',
      'build/site.mjs',
      'docs/site/_components/data/api-map.json',
      'docs/site/guides/first-guide.mdx',
      'docs/site/index.mdx',
      'docs/site/reference/api-map.mdx',
      'docs/site/site.config.json',
      'docs/site/start/quick-start.mdx',
    ]);
    const config = configOf(folder);
    assert.equal(config.title, 'NCode.Widgets');
    assert.equal(config.product, 'Widgets');
    assert.deepEqual(config.package, { id: 'NCode.Widgets' });
    assert.equal(config.repository.url, 'https://github.com/NCodeGroup/Widgets');
    assert.equal(config.site.url, 'https://widgets.ncode.io');
    assert.equal(config.kind, undefined);
    assert.ok(readFileSync(join(folder, 'build', 'site.mjs')).equals(readFileSync(join(fixture, 'build', 'site.mjs'))));
    const texts = textOf(folder);
    for (const text of Object.values(texts)) assert.doesNotMatch(text, /\{\{(product|package|repository|siteUrl)\}\}/);
    assert.match(texts['docs/site/start/quick-start.mdx'], /^dotnet add package NCode\.Widgets$/m);
  });

  it('writes the product starter, with a package only when one is given', () => {
    const gadgets = folderFor('Gadgets');
    assert.equal(writeStarter(gadgets, { kind: 'product' }).kind, 'product');
    const plain = configOf(gadgets);
    assert.equal(plain.kind, 'product');
    assert.equal(plain.title, 'Gadgets');
    assert.equal(plain.package, undefined);
    const gizmos = folderFor('Gizmos');
    writeStarter(gizmos, { kind: 'product', package: 'NCode.Gizmos.Core' });
    assert.deepEqual(configOf(gizmos).package, { id: 'NCode.Gizmos.Core' });
  });

  it('takes the package, repository and site address it is given', () => {
    const folder = folderFor('Thing');
    writeStarter(folder, {
      package: 'Example.Thing',
      repository: 'https://github.com/Example/Thing',
      siteUrl: 'https://thing.example.test',
    });
    const config = configOf(folder);
    assert.deepEqual(config.package, { id: 'Example.Thing' });
    assert.equal(config.repository.url, 'https://github.com/Example/Thing');
    assert.equal(config.site.url, 'https://thing.example.test');
  });

  it('refuses to write over a site, naming each file it found, and writes nothing', () => {
    const site = folderFor('HasSite');
    mkdirSync(join(site, 'docs', 'site'), { recursive: true });
    writeFileSync(join(site, 'docs', 'site', 'index.mdx'), 'mine');
    assert.throws(
      () => writeStarter(site),
      (error) => error.message.includes(join(site, 'docs', 'site')) && /Nothing was written/.test(error.message),
    );
    assert.equal(readFileSync(join(site, 'docs', 'site', 'index.mdx'), 'utf8'), 'mine');
    assert.equal(existsSync(join(site, 'build')), false);

    const parts = folderFor('HasParts');
    mkdirSync(join(parts, 'build'), { recursive: true });
    mkdirSync(join(parts, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(parts, 'build', 'site.mjs'), 'mine');
    writeFileSync(join(parts, '.github', 'workflows', 'docs.yml'), 'mine');
    assert.throws(
      () => writeStarter(parts),
      (error) =>
        error.message.includes(join(parts, 'build', 'site.mjs')) &&
        error.message.includes(join(parts, '.github', 'workflows', 'docs.yml')),
    );
    assert.equal(existsSync(join(parts, 'docs')), false);
  });

  it('refuses a missing folder, an unknown kind, a folder name and values the configuration cannot hold', () => {
    assert.throws(() => writeStarter(join(work, 'starter', 'missing-folder')), /No folder at/);
    const tool = folderFor('Tool');
    assert.throws(() => writeStarter(tool, { kind: 'tool' }), /--kind is library or product/);
    const bad = folderFor('bad name');
    assert.throws(() => writeStarter(bad), /cannot name the product/);
    const package_ = folderFor('BadPackage');
    assert.throws(() => writeStarter(package_, { package: 'not a package!' }), /package\.id/);
    const url = folderFor('BadUrl');
    assert.throws(() => writeStarter(url, { siteUrl: 'ftp://x' }), /site\.url/);
    for (const folder of [tool, bad, package_, url]) assert.equal(existsSync(join(folder, 'docs')), false);
  });
});

describe('the site new command', () => {
  it('writes a starter into a folder named from where it is typed', () => {
    const parent = join(work, 'starter');
    const folder = join(parent, 'Typed');
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    const result = run(['new', 'Typed'], parent);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Wrote the starter of a library site/);
    assert.match(result.stdout, /build\/site\.mjs/);
    assert.equal(existsSync(join(folder, 'docs', 'site', 'site.config.json')), true);
  });

  it('refuses options of the other commands, and new options on them', () => {
    const other = run(['new', 'X', '--out', 'y']);
    assert.equal(other.status, 2);
    assert.match(other.stderr, /--out is not an option of new/);
    const kind = run(['build', 'fixture', '--kind', 'product']);
    assert.equal(kind.status, 2);
    assert.match(kind.stderr, /--kind is an option of new only/);
  });

  it('exits 1 with the message of a starter it cannot write', () => {
    const result = run(['new', join(work, 'starter', 'missing')]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No folder at/);
  });
});
