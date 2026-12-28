// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// site new writes a starter that builds and passes the layout check for each kind, pinned to the toolchain's release,
// and refuses to write over a site.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { chromium } from 'playwright-core';
import { listFiles } from '../src/library.mjs';
import { pinWorkflow, PLACEHOLDER_PIN, releaseOf, writeStarter } from '../src/starter.mjs';
import { build, fixture, root, withLinks, work } from './helpers.mjs';

// The layout check needs the headless Chromium that the locked playwright-core names ("pnpm run browser" installs it);
// where it is missing the check is skipped and says so, and DOCS_REQUIRE_BROWSER=1 makes that a failure, as CI sets it.
let executable;
let missing;
try {
  const server = await chromium.launchServer();
  executable = server.process().spawnfile;
  await server.close();
} catch (error) {
  if (process.env.DOCS_REQUIRE_BROWSER)
    throw new Error(
      `DOCS_REQUIRE_BROWSER is set, but the browser did not start. Run "pnpm run browser" first.\n${error.message}`,
    );
  missing = `the browser did not start, and "pnpm run browser" installs it: ${error.message.split('\n')[0]}`;
}

// The command runs without the variables pnpm and CI set, so a test's result does not depend on the shell it runs in;
// `extra` holds the variables a test sets on purpose.
const { INIT_CWD: _initCwd, SITE_URL: _siteUrl, ...env } = process.env;
const run = (args, cwd = root, extra = {}) =>
  spawnSync(process.execPath, [join(root, 'scripts', 'site.mjs'), ...args], {
    cwd,
    env: { ...env, ...extra },
    encoding: 'utf8',
  });

describe('the release a starter pins', () => {
  const git = (cwd, ...args) => {
    const result = spawnSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.test',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'tag.gpgsign=false',
        ...args,
      ],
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

  it('is the nearest version tag reachable from HEAD, by its commit', () => {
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

  it('is none when the nearest version tag is not a plain version', () => {
    const folder = repository('pre-release-tag');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'One');
    git(folder, 'tag', 'v1.2.3-rc.1');
    assert.equal(git(folder, 'describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*.[0-9]*.[0-9]*'), 'v1.2.3-rc.1');
    assert.equal(releaseOf(folder), undefined);
  });

  it('is none when git cannot list the commit its tag names', () => {
    const folder = repository('broken-name');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'One');
    git(folder, 'tag', 'v1.2.3');
    // refs/v1.2.3 comes before refs/tags/v1.2.3 when git reads the name, so rev-list meets an object that is not there,
    // while describe, which reads only tags, still finds v1.2.3.
    writeFileSync(join(folder, '.git', 'refs', 'v1.2.3'), `${'1'.repeat(40)}\n`);
    assert.equal(git(folder, 'describe', '--tags', '--abbrev=0'), 'v1.2.3');
    assert.equal(releaseOf(folder), undefined);
  });

  it('is none when the commit is not a 40-character object name', () => {
    const folder = join(work, 'starter-git', 'sha256');
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    git(folder, 'init', '--quiet', '--object-format=sha256');
    git(folder, 'commit', '--quiet', '--allow-empty', '--message', 'One');
    git(folder, 'tag', 'v1.2.3');
    assert.match(git(folder, 'rev-parse', 'v1.2.3'), /^[0-9a-f]{64}$/);
    assert.equal(releaseOf(folder), undefined);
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
    const { files, projects } = writeStarter(folder);
    assert.deepEqual(files, [
      '.github/workflows/docs.yml',
      'build/site.mjs',
      'docs/site/guides/first-guide.mdx',
      'docs/site/index.mdx',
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
    // The reference shows the project package.project names by default, and fills the group Reference (ADR-1044).
    assert.deepEqual(config.apiReference, { projects: ['src/NCode.Widgets/NCode.Widgets.csproj'] });
    assert.deepEqual(projects, config.apiReference.projects);
    assert.deepEqual(config.sidebar.at(-1), { label: 'Reference', items: [] });
    assert.ok(readFileSync(join(folder, 'build', 'site.mjs')).equals(readFileSync(join(fixture, 'build', 'site.mjs'))));
    const texts = textOf(folder);
    for (const text of Object.values(texts)) assert.doesNotMatch(text, /\{\{(product|package|repository|siteUrl)\}\}/);
    assert.match(texts['docs/site/start/quick-start.mdx'], /^dotnet add package NCode\.Widgets$/m);
  });

  it('writes the product starter, with a package only when one is given, and an API map', () => {
    const gadgets = folderFor('Gadgets');
    const product = writeStarter(gadgets, { kind: 'product' });
    assert.equal(product.kind, 'product');
    assert.deepEqual(product.projects, []);
    assert.ok(product.files.includes('docs/site/_components/data/api-map.json'));
    assert.ok(product.files.includes('docs/site/reference/api-map.mdx'));
    assert.equal(configOf(gadgets).apiReference, undefined);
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

  it('counts a symbolic link that points nowhere as a file in the way', withLinks, () => {
    const folder = folderFor('Linked');
    mkdirSync(join(folder, 'docs'), { recursive: true });
    mkdirSync(join(folder, 'build'), { recursive: true });
    symlinkSync(join(folder, 'nowhere'), join(folder, 'docs', 'site'));
    symlinkSync(join(folder, 'elsewhere.mjs'), join(folder, 'build', 'site.mjs'));
    assert.equal(existsSync(join(folder, 'docs', 'site')), false);
    assert.throws(
      () => writeStarter(folder),
      (error) =>
        error.message.includes(join(folder, 'docs', 'site')) &&
        error.message.includes(join(folder, 'build', 'site.mjs')) &&
        /Nothing was written/.test(error.message),
    );
    assert.equal(existsSync(join(folder, 'nowhere')), false);
    assert.equal(existsSync(join(folder, 'elsewhere.mjs')), false);
    assert.equal(existsSync(join(folder, '.github')), false);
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

  it('names a token of the starter it has no value for, and writes nothing', () => {
    const toolchain = join(work, 'starter-toolchain', 'unknown-token');
    rmSync(toolchain, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    for (const part of ['shared', 'library']) {
      mkdirSync(join(toolchain, 'starter', part, 'docs', 'site'), { recursive: true });
    }
    writeFileSync(join(toolchain, 'starter', 'shared', 'docs', 'site', 'page.mdx'), 'Version {{version}}\n');
    const folder = folderFor('Unknown');
    assert.throws(
      () => writeStarter(folder, { toolchain }),
      /starter\/shared\/docs\/site\/page\.mdx names \{\{version\}\}, which site new has no value for/,
    );
    assert.equal(existsSync(join(folder, 'docs')), false);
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
    assert.match(result.stdout, /The site's API reference is read from src\/NCode\.Typed\/NCode\.Typed\.csproj/);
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

  it('asks for a library folder when none is given', () => {
    const result = run(['new']);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /No library folder given\./);
  });

  it('takes the site address from --site-url, never from SITE_URL', () => {
    const folder = join(work, 'starter', 'Addressed');
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    const result = run(['new', folder, '--site-url', 'https://addressed.example.test'], root, {
      SITE_URL: 'https://ignored.example.test',
    });
    assert.equal(result.status, 0, result.stderr);
    const config = JSON.parse(readFileSync(join(folder, 'docs', 'site', 'site.config.json'), 'utf8'));
    assert.equal(config.site.url, 'https://addressed.example.test');
  });

  it('keeps the placeholder pin, and says so, where git names no release', () => {
    const folder = join(work, 'starter', 'Unpinned');
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    const noRepository = join(work, 'starter-git', 'no-repository');
    rmSync(noRepository, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(noRepository, { recursive: true });
    // GIT_DIR names a folder that holds no repository, so every git call fails, as for a toolchain outside a checkout.
    const result = run(['new', folder], root, { GIT_DIR: noRepository, SITE_URL: 'https://ignored.example.test' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /keeps its placeholder pin/);
    assert.equal(
      readFileSync(join(folder, '.github', 'workflows', 'docs.yml'), 'utf8'),
      readFileSync(join(fixture, '.github', 'workflows', 'docs.yml'), 'utf8'),
    );
    const config = JSON.parse(readFileSync(join(folder, 'docs', 'site', 'site.config.json'), 'utf8'));
    assert.equal(config.site.url, 'https://unpinned.ncode.io');
  });
});

/** Writes the project the library starter's reference names: the fixture's own, which documents its public API. */
function writeProject(folder, name) {
  const from = join(fixture, 'src', 'NCode.Fixture');
  const project = join(folder, 'src', name);
  mkdirSync(project, { recursive: true });
  for (const file of readdirSync(from)) {
    if (file.endsWith('.csproj')) copyFileSync(join(from, file), join(project, `${name}.csproj`));
    // The page of the fixture that explains a vault is no page of a new site.
    else if (file.endsWith('.cs'))
      writeFileSync(
        join(project, file),
        readFileSync(join(from, file), 'utf8').replace('/concepts/how-sealing-works/', '/guides/first-guide/'),
      );
    else if (file.endsWith('.txt')) copyFileSync(join(from, file), join(project, file));
  }
}

for (const [kind, name, args, pages] of [
  ['library', 'Sprockets', [], ['reference/api/index.html', 'reference/api/ncode-fixture/vault/index.html']],
  ['product', 'Widgetry', ['--kind', 'product'], ['reference/api-map/index.html']],
]) {
  describe(`a ${kind} site`, () => {
    const folder = join(work, 'starter', name);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    mkdirSync(folder, { recursive: true });
    if (kind === 'library') writeProject(folder, `NCode.${name}`);
    const written = run(['new', folder, ...args]);
    const result = written.status === 0 ? build(`starter-${kind}`, { library: folder, extract: true }) : undefined;

    it('writes the launcher byte for byte and the workflow pinned to the release', () => {
      assert.equal(written.status, 0, written.stderr);
      assert.ok(
        readFileSync(join(folder, 'build', 'site.mjs')).equals(readFileSync(join(fixture, 'build', 'site.mjs'))),
      );
      assert.equal(
        readFileSync(join(folder, '.github', 'workflows', 'docs.yml'), 'utf8'),
        pinWorkflow(readFileSync(join(fixture, '.github', 'workflows', 'docs.yml'), 'utf8'), releaseOf(root)),
      );
    });

    it('builds, with its reference pages', () => {
      assert.equal(result?.code, 0, result?.output);
      for (const page of ['index.html', 'start/quick-start/index.html', 'guides/first-guide/index.html', ...pages])
        assert.equal(existsSync(join(result.out, ...page.split('/'))), true, page);
    });

    it('passes the layout check as written', { skip: executable ? false : missing }, () => {
      const checked = run(['check', folder, '--out', result.out, '--browser', executable]);
      assert.equal(checked.status, 0, checked.stderr);
      assert.match(checked.stdout, /fits their content columns/);
    });
  });
}
