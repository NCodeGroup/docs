// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The fixture library builds, under a base path and at the root of a domain, and what it builds is
// right: the samples are in the pages, no marker line is, and nothing links outside the base.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { describe, it } from 'node:test';
import { defaultOutFolder, readLastUpdated } from '../src/library.mjs';
import { build, copyOfFixture, pages, root, siteAbsoluteUrls, work } from './helpers.mjs';

const EXPECTED_PAGES = [
  '404.html',
  'concepts/how-sealing-works/index.html',
  'guides/ban-apis/index.html',
  'guides/derive-a-key/index.html',
  'guides/extension-members/index.html',
  'index.html',
  'reference/api/index.html',
  'reference/api/ncode-fixture-streams-framing/index.html',
  'reference/api/ncode-fixture-streams-framing/pinnedvaultframewrittentostreamnotificationhandler/index.html',
  'reference/api/ncode-fixture-streams-framing/vaultframe/index.html',
  'reference/api/ncode-fixture-streams/index.html',
  'reference/api/ncode-fixture-streams/vaultstreammode/index.html',
  'reference/api/ncode-fixture-streams/vaultstreams/index.html',
  'reference/api/ncode-fixture/boundedvaultledger/index.html',
  'reference/api/ncode-fixture/index.html',
  'reference/api/ncode-fixture/ivaultledger/index.html',
  'reference/api/ncode-fixture/sealreceipt/index.html',
  'reference/api/ncode-fixture/typedvault-1/index.html',
  'reference/api/ncode-fixture/vault/index.html',
  'reference/api/ncode-fixture/vaultledger/index.html',
  'reference/api/ncode-fixture/vaultmembers/index.html',
  'reference/api/ncode-fixture/vaultstates/index.html',
  'reference/at-a-glance/index.html',
  'reference/behaviour/index.html',
  'start/quick-start/index.html',
];

/** A page's text as a reader sees it: tags removed, entities decoded, whitespace collapsed. */
const text = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

function checkSamples(out) {
  const page = (file) => text(readFileSync(join(out, file), 'utf8'));
  const quickStart = page('start/quick-start/index.html');
  assert.match(
    quickStart,
    /using var vault = Vault\.Rent\(32, out Span<byte> key\);/,
    'the QuickStart sample is in the quick start',
  );
  assert.match(quickStart, /QuickStart\.cs/, 'the sample block has its title');
  assert.match(
    page('guides/derive-a-key/index.html'),
    /RandomNumberGenerator\.Fill\(salt\);/,
    'the DeriveKey sample is in its guide',
  );
  const extensions = page('guides/extension-members/index.html');
  assert.match(extensions, /extension\(Vault vault\)/, 'the C# 14 extension block is in its guide');
  assert.match(extensions, /public static Vault RentKey\(\) => Vault\.Rent\(32, out _\);/);
  for (const { file, html } of pages(out)) {
    assert.doesNotMatch(html, /begin-snippet|end-snippet/, `${file} shows a marker line`);
    assert.doesNotMatch(html, /snippet=/, `${file} shows a sample reference`);
  }
}

function checkIncludes(out) {
  const html = readFileSync(join(out, 'guides/ban-apis/index.html'), 'utf8');
  const shown = text(html);
  assert.ok(
    shown.includes(`<ItemGroup Condition="!$(MSBuildProjectName.EndsWith('.Tests'))">`),
    'the lines of Directory.Build.props are on the page',
  );
  assert.match(shown, /<AdditionalFiles Include=/);
  assert.match(shown, /Directory\.Build\.props/, 'the block is titled with its path');
  assert.match(shown, /The banned symbols/, "an author's title is kept");
  assert.match(shown, /uses: NCodeGroup\/docs\//, 'the lines of the workflow are on the page');

  const workflow = readFileSync(join(root, 'fixture', '.github', 'workflows', 'docs.yml'), 'utf8').split(/\r\n|\r|\n/);
  const usesLine = workflow.findIndex((line) => line.includes('uses: NCodeGroup/docs/')) + 1;
  assert.ok(usesLine > 0, 'the fixture workflow has the line the page selects');

  const captions = [...html.matchAll(/<p class="ncode-source">.*?<\/p>/gs)].map(([paragraph]) => paragraph);
  assert.equal(captions.length, 3, 'each file block has a caption');
  assert.match(
    captions[0],
    /https:\/\/github\.com\/NCodeGroup\/Fixture\/blob\/[0-9a-f]{40}\/Directory\.Build\.props#L3-L5"/,
  );
  assert.match(captions[1], /https:\/\/github\.com\/NCodeGroup\/Fixture\/blob\/[0-9a-f]{40}\/BannedSymbols\.txt"/);
  assert.match(
    captions[2],
    new RegExp(
      `https://github\\.com/NCodeGroup/Fixture/blob/[0-9a-f]{40}/\\.github/workflows/docs\\.yml#L${usesLine}"`,
    ),
  );

  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
  assert.match(head, /^[0-9a-f]{40}$/, 'git reads the commit of the repository');
  assert.ok(shown.includes(`Directory.Build.props, lines 3–5 at ${head.slice(0, 7)}`), 'the caption names the commit');

  for (const { file, html: built } of pages(out)) {
    assert.doesNotMatch(text(built), /file=/, `${file} shows a file reference`);
  }
}

describe('the fixture under the base path /Fixture/', () => {
  const result = build('fixture');

  it('builds', () => {
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(
      pages(result.out)
        .map(({ file }) => file)
        .sort(),
      EXPECTED_PAGES,
    );
    assert.match(result.output, /All internal links are valid/);
    assert.ok(existsSync(join(result.out, 'pagefind', 'pagefind.js')), 'the search index was built');
  });

  it('gives Starlight its collection of UI strings, so Astro does not warn that it is empty', () => {
    assert.doesNotMatch(result.output, /collection "i18n" does not exist or is empty/);
  });

  it('ends by naming how many pages it wrote and the folder, as an absolute path', () => {
    assert.ok(isAbsolute(result.out));
    assert.ok(
      result.output.split(/\r?\n/).includes(`Wrote ${EXPECTED_PAGES.length} pages to ${result.out}`),
      result.output,
    );
    // Without --out, the site goes to the toolchain's own dist/, named the same way.
    assert.equal(defaultOutFolder, join(root, 'dist'));
    assert.ok(isAbsolute(defaultOutFolder));
  });

  it('includes the samples and never a marker line', () => checkSamples(result.out));

  it('shows the repository files a page includes, linked at the commit', () => checkIncludes(result.out));

  it('links nowhere outside the base', () => {
    let checked = 0;
    for (const { file, html } of pages(result.out)) {
      for (const url of siteAbsoluteUrls(html)) {
        assert.ok(url === '/Fixture' || url.startsWith('/Fixture/'), `${file} links to ${url}, outside /Fixture/`);
        checked++;
      }
    }
    assert.ok(checked > 100, `only ${checked} site-absolute URLs were found`);
  });

  it('adds the base to links an author wrote without it', () => {
    const home = readFileSync(join(result.out, 'index.html'), 'utf8');
    // A hero action, a Markdown link inside a component, and a LinkCard.
    assert.match(home, /<a[^>]+href="\/Fixture\/start\/quick-start\/"[^>]*>\s*Get started/);
    assert.match(home, /href="\/Fixture\/concepts\/how-sealing-works\/"/);
    assert.match(home, /href="\/Fixture\/guides\/derive-a-key\/"/);
    const guide = readFileSync(join(result.out, 'guides/derive-a-key/index.html'), 'utf8');
    assert.match(guide, /href="\/Fixture\/start\/quick-start\/#seal-a-secret"/, 'a Markdown link with a fragment');
    assert.match(
      guide,
      /class="sl-link-button[^"]*"[^>]*href="\/Fixture\/guides\/extension-members\/"/,
      'a LinkButton',
    );
    assert.match(guide, /href="https:\/\/cheatsheetseries\.owasp\.org\//, 'an external link is left alone');
    const api = readFileSync(join(result.out, 'reference/at-a-glance/index.html'), 'utf8');
    assert.match(
      api,
      /<a[^>]+href="\/Fixture\/start\/quick-start\/"[^>]*rel="next"|<a[^>]+rel="next"[^>]*href="\/Fixture\/start\/quick-start\/"/,
      'a next link from frontmatter',
    );
  });

  it("serves the library's images from under the base", () => {
    const concept = readFileSync(join(result.out, 'concepts/how-sealing-works/index.html'), 'utf8');
    assert.match(concept, /<img[^>]+src="\/Fixture\/_astro\/lifecycle\.[^"]+\.webp"/, 'a Markdown image, optimized');
    assert.match(concept, /<img[^>]+src="\/Fixture\/_astro\/lifecycle\.[^"]+\.svg"/, 'an imported image');
    assert.match(concept, /byte-grid/, "the library's own component rendered");
  });

  it("draws a page's Mermaid diagram as an SVG, and leaves no code block of its source", () => {
    const concept = readFileSync(join(result.out, 'concepts/how-sealing-works/index.html'), 'utf8');
    assert.match(
      concept,
      /<figure class="ncode-diagram" data-scrolls style="--ncode-diagram-width: [\d.]+px"><svg [^>]*aria-labelledby="diagram-\d+-title"/,
    );
    assert.match(concept, /<title id="diagram-\d+-title">The life of a vault<\/title>/);
    assert.doesNotMatch(concept, /data-language="mermaid"|language-mermaid/);
  });

  it("names the library's repository in edit links, and the site in titles", () => {
    const quickStart = readFileSync(join(result.out, 'start/quick-start/index.html'), 'utf8');
    assert.match(
      quickStart,
      /href="https:\/\/github\.com\/NCodeGroup\/Fixture\/edit\/main\/docs\/site\/start\/quick-start\.mdx"/,
    );
    assert.match(quickStart, /<title>Quick start \| NCode\.Fixture<\/title>/);
    assert.match(
      quickStart,
      /<link rel="canonical" href="https:\/\/ncodegroup\.github\.io\/Fixture\/start\/quick-start\/"/,
    );
    assert.match(readFileSync(join(result.out, 'index.html'), 'utf8'), /<title>NCode\.Fixture<\/title>/);
  });

  it("holds every file its stylesheets name, the brand's italic fonts among them", () => {
    const named = [];
    for (const file of readdirSync(result.out, { recursive: true }).filter((path) => path.endsWith('.css'))) {
      const css = readFileSync(join(result.out, file), 'utf8');
      for (const [, , url] of css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
        if (/^(data:|#|https?:)/.test(url)) continue;
        const path = url.replace(/[?#].*$/, '');
        const target = path.startsWith('/Fixture/')
          ? join(result.out, path.slice('/Fixture/'.length))
          : join(result.out, dirname(file), path);
        assert.ok(existsSync(target), `${file} names ${url}, which the build does not hold`);
        named.push(path);
      }
    }
    for (const font of ['instrument-sans-latin-wdth-italic.', 'instrument-sans-latin-ext-wdth-italic.']) {
      assert.ok(
        named.some((path) => path.includes(font)),
        `no built stylesheet names ${font}woff2: ${named}`,
      );
    }
  });

  it('loads fonts and scripts from the site itself, and only the badges from elsewhere', () => {
    for (const { file, html } of pages(result.out)) {
      const external = [
        ...html.matchAll(
          /<(?:script|link|img|source|iframe)\b[^>]*\s(?:src|href)="(https?:)?\/\/([^"/]+)[^"]*"[^>]*>/g,
        ),
      ]
        .filter(([tag]) => !/rel="(canonical|me|sitemap|alternate)"/.test(tag))
        .map(([, , host]) => host);
      // The landing page's badges are the one thing a page loads from another origin.
      const badges =
        file === 'index.html'
          ? [
              'img.shields.io',
              'img.shields.io',
              'github.com',
              'codecov.io',
              'img.shields.io',
              'api.scorecard.dev',
              'www.bestpractices.dev',
              'img.shields.io',
            ]
          : [];
      assert.deepEqual(external, badges, `${file} loads from another origin`);
    }
  });
});

describe('the fixture at the root of a domain', () => {
  const result = build('root', { args: ['--site-url', 'https://docs.example.test'] });

  it('builds', () => {
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(
      pages(result.out)
        .map(({ file }) => file)
        .sort(),
      EXPECTED_PAGES,
    );
  });

  it('includes the samples and never a marker line', () => checkSamples(result.out));

  it('shows the repository files a page includes, linked at the commit', () => checkIncludes(result.out));

  it('has no trace of another base path', () => {
    for (const { file, html } of pages(result.out)) {
      for (const url of siteAbsoluteUrls(html)) assert.ok(!url.startsWith('/Fixture'), `${file} links to ${url}`);
    }
    const home = readFileSync(join(result.out, 'index.html'), 'utf8');
    assert.match(home, /<a[^>]+href="\/start\/quick-start\/"[^>]*>\s*Get started/);
    assert.match(home, /<link rel="canonical" href="https:\/\/docs\.example\.test\/"/);
    const api = readFileSync(join(result.out, 'reference/at-a-glance/index.html'), 'utf8');
    assert.match(
      api,
      /<a[^>]+href="\/start\/quick-start\/"[^>]*rel="next"|<a[^>]+rel="next"[^>]*href="\/start\/quick-start\/"/,
      'a next link from frontmatter',
    );
  });
});

describe('a page written as plain Markdown', () => {
  const library = copyOfFixture('plain-markdown');
  writeFileSync(
    join(library, 'docs/site/guides/plain.md'),
    [
      '---',
      'title: Plain Markdown',
      '---',
      '',
      'A [Markdown link](/start/quick-start/), <a href="/start/quick-start/#seal-a-secret">an HTML link</a>,',
      '<a class="key" href=\'/guides/derive-a-key/\'>one in single quotes</a>',
      'and <a href="https://example.test/">an external one</a>.',
      '',
      '<p>',
      '  <img src="/favicon.svg" alt="The mark" width="32"> <a href=/reference/at-a-glance/>a bare one</a>',
      '</p>',
      '',
      'A link shown as code is text, not a link: `<a href="/nowhere/">`.',
      '',
    ].join('\n'),
  );
  const result = build('plain-markdown', { library });

  it('builds beside the .mdx pages', () => {
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(
      pages(result.out)
        .map(({ file }) => file)
        .sort(),
      [...EXPECTED_PAGES, 'guides/plain/index.html'].sort(),
    );
  });

  it('gets the base on links and images written as HTML, and on none shown as code', () => {
    const plain = readFileSync(join(result.out, 'guides/plain/index.html'), 'utf8');
    assert.match(plain, /<a href="\/Fixture\/start\/quick-start\/">Markdown link<\/a>/);
    assert.match(plain, /<a href="\/Fixture\/start\/quick-start\/#seal-a-secret">an HTML link<\/a>/);
    assert.match(plain, /<a class="key" href='\/Fixture\/guides\/derive-a-key\/'>one in single quotes<\/a>/);
    assert.match(plain, /<a href=\/Fixture\/reference\/at-a-glance\/>a bare one<\/a>/);
    assert.match(plain, /<a href="https:\/\/example\.test\/">an external one<\/a>/);
    assert.match(plain, /<img src="\/Fixture\/favicon\.svg" alt="The mark" width="32">/);
    assert.match(plain, /&lt;a href="\/nowhere\/"&gt;/);
  });
});

describe('a library that keeps its content in another folder, in a git repository', () => {
  const library = copyOfFixture('elsewhere');
  renameSync(join(library, 'docs', 'site'), join(library, 'website'));
  const git = (...args) => {
    const date = '2026-01-02T03:04:05Z';
    const result = spawnSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', ...args],
      {
        cwd: library,
        encoding: 'utf8',
        env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
      },
    );
    assert.equal(result.status, 0, result.stderr);
  };
  git('init', '--quiet');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'The fixture');
  const result = build('elsewhere', { library, args: ['--content', 'website'] });

  it('builds from the folder the caller names', () => {
    assert.equal(result.code, 0, result.output);
    assert.deepEqual(
      pages(result.out)
        .map(({ file }) => file)
        .sort(),
      EXPECTED_PAGES,
    );
  });

  it("points edit links at that folder, and dates each page from the library's own history", () => {
    const quickStart = readFileSync(join(result.out, 'start/quick-start/index.html'), 'utf8');
    assert.match(
      quickStart,
      /href="https:\/\/github\.com\/NCodeGroup\/Fixture\/edit\/main\/website\/start\/quick-start\.mdx"/,
    );
    assert.match(quickStart, /<time datetime="2026-01-02T03:04:05\.000Z">/);
  });
});

describe('a library whose history git cannot read', () => {
  const library = copyOfFixture('unreadable-history');
  // A .git file that points to a folder that is gone. git refuses it, as it refuses a repository
  // another user owns, with the "not a git repository" it also prints for a folder in none.
  writeFileSync(join(library, '.git'), `gitdir: ${join(library, 'gone', '.git')}\n`);
  const result = build('unreadable-history', { library, env: { GITHUB_ACTIONS: 'true' } });
  const warning = /No page shows a "last updated" date: git could not read the history of .+unreadable-history: /;

  it("builds without dates in a repository git refuses, and warns with git's message, as an annotation in GitHub Actions", () => {
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, new RegExp(`^::warning::${warning.source}`, 'm'));
    for (const { file, html } of pages(result.out)) assert.doesNotMatch(html, /<time\b/, `${file} shows a date`);
    const quickStart = readFileSync(join(result.out, 'start/quick-start/index.html'), 'utf8');
    assert.match(
      quickStart,
      /href="https:\/\/github\.com\/NCodeGroup\/Fixture\/edit\/main\/docs\/site\/start\/quick-start\.mdx"/,
    );
  });

  it('links the branch and warns once that the commit could not be read', () => {
    const sourceWarning =
      /^::warning::Source links name the branch main: git could not read the commit of .+unreadable-history: /m;
    assert.match(result.output, sourceWarning);
    assert.equal(result.output.split('Source links name the branch').length - 1, 1, result.output);
    const html = readFileSync(join(result.out, 'guides/ban-apis/index.html'), 'utf8');
    const captions = [...html.matchAll(/<p class="ncode-source">.*?<\/p>/gs)].map(([paragraph]) => paragraph);
    assert.equal(captions.length, 3, 'each file block has a caption');
    for (const caption of captions) {
      assert.match(caption, /\/blob\/main\//);
      assert.match(caption, /on main/);
    }
  });

  it('warns, as a plain line outside GitHub Actions, where git is not installed', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const noGit = join(work, 'no-git');
    mkdirSync(noGit, { recursive: true });
    assert.deepEqual(readLastUpdated({ root: library, contentPath: 'docs/site' }, { PATH: noGit }), {});
    assert.equal(warn.mock.callCount(), 1);
    assert.match(warn.mock.calls[0].arguments[0], new RegExp(`^${warning.source}spawnSync git ENOENT$`));
  });

  it('says nothing for a folder in no repository, which has no dates by design', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const folder = mkdtempSync(join(tmpdir(), 'ncode-docs-'));
    try {
      assert.deepEqual(readLastUpdated({ root: folder, contentPath: 'docs/site' }), {});
      assert.equal(warn.mock.callCount(), 0);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
