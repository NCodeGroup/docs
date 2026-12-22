// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Shared by the tests: build a library's site into a folder of its own, make a changed copy of the
// fixture library, read the built pages, serve a built site the way GitHub Pages does, and load a page
// off the network.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BADGE_STAND_IN } from '../src/layout/browser.mjs';

export { siteAbsoluteUrls } from '../src/links/built-links.mjs';
export { serve } from '../src/layout/serve.mjs';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const fixture = join(root, 'fixture');
export const productFixture = join(root, 'fixture-product');
/** The reference model of the fixture's packages, which the extractor's test holds the extractor to. */
export const fixtureModel = join(root, 'test', 'expected', 'fixture-api.json');
/** Everything the tests write, ignored by git. */
export const work = join(root, '.work');

/**
 * Removes a symbolic-link probe's folder. Windows can refuse to remove it for a moment while other processes probe at
 * once: Node retries, and a folder it still cannot remove stays in .work, which git ignores, since no answer needs it
 * gone.
 */
function removeProbe(probe) {
  try {
    rmSync(probe, { recursive: true, force: true, maxRetries: 5 });
  } catch (error) {
    if (!['EPERM', 'EBUSY', 'ENOTEMPTY'].includes(error.code)) throw error;
  }
}

/**
 * Whether this system makes symbolic links. Windows makes one only in Developer Mode or for an
 * administrator, so there a test that needs one is skipped, and says why.
 */
export function makesLinks() {
  mkdirSync(work, { recursive: true });
  const probe = mkdtempSync(join(work, 'link-probe-'));
  try {
    symlinkSync('.', join(probe, 'link'));
    return true;
  } catch (error) {
    if (error.code === 'EPERM') return false;
    throw error;
  } finally {
    removeProbe(probe);
  }
}
export const withLinks = {
  skip: makesLinks()
    ? false
    : 'needs a symbolic link, which Windows makes only in Developer Mode or for an administrator',
};

/** The configuration of a library whose content folder is docs/site. */
const configFile = (library) => join(library, 'docs', 'site', 'site.config.json');

/**
 * The environment of a build that draws the fixture's checked-in model, for a library that turns its API reference on:
 * the extractor takes about 15 seconds, and test/extract.test.mjs builds with it. Empty for any other library.
 */
export function withFixtureModel(library) {
  const file = configFile(library);
  const on = existsSync(file) && readFileSync(file, 'utf8').includes('"apiReference"');
  return on ? { DOCS_REFERENCE: fixtureModel } : {};
}

/**
 * Runs `node scripts/site.mjs build` for a library.
 * @param {string} name The output goes to .work/out/<name>.
 * @param {{ library?: string, args?: string[], env?: Record<string, string>, extract?: boolean }} [options] `env` adds
 *   to the environment. `extract` has the build run the extractor, as it does outside the tests.
 * @returns {{ code: number, output: string, out: string }} The exit code, everything printed, the output folder.
 */
export function build(name, { library = fixture, args = [], env = {}, extract = false } = {}) {
  const out = join(work, 'out', name);
  rmSync(out, { recursive: true, force: true });
  const environment = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' };
  // A site URL or a library in the environment of whoever runs the tests is not the tests' input.
  for (const key of ['SITE_URL', 'DOCS_LIBRARY', 'DOCS_CONTENT', 'DOCS_OUT', 'DOCS_REFERENCE', 'INIT_CWD'])
    delete environment[key];
  const result = spawnSync(
    process.execPath,
    [join(root, 'scripts', 'site.mjs'), 'build', library, '--out', out, ...args],
    {
      cwd: root,
      env: { ...environment, ...(extract ? {} : withFixtureModel(library)), ...env },
      encoding: 'utf8',
      timeout: 180_000,
    },
  );
  return { code: result.status ?? 1, output: `${result.stdout}\n${result.stderr}`, out };
}

/**
 * A copy of a fixture library, for a test to break.
 * @param {string} name The copy is .work/libraries/<name>.
 * @param {string} [from] The library to copy: the fixture, or `productFixture`.
 * @returns {string} Its folder.
 */
export function copyOfFixture(name, from = fixture) {
  const copy = join(work, 'libraries', name);
  rmSync(copy, { recursive: true, force: true });
  mkdirSync(join(work, 'libraries'), { recursive: true });
  // bin and obj hold what a build of the fixture's projects, such as another test's, is writing.
  cpSync(from, copy, { recursive: true, filter: (path) => !['bin', 'obj'].includes(basename(path)) });
  return copy;
}

/**
 * A copy of the fixture with the API map of test/api-map/, and the page that draws it, in place of the API reference: a
 * site has one or the other (ADR-1044).
 * @param {string} name The copy is .work/libraries/<name>.
 * @returns {string} Its folder.
 */
export function copyWithApiMap(name) {
  const copy = copyOfFixture(name);
  const config = JSON.parse(readFileSync(configFile(copy), 'utf8'));
  delete config.apiReference;
  config.sidebar.at(-1).items.push('reference/api-map');
  writeFileSync(configFile(copy), JSON.stringify(config, null, 2));
  for (const [from, to] of [
    ['api-map.json', '_components/data/api-map.json'],
    ['api-map.mdx', 'reference/api-map.mdx'],
  ]) {
    const file = join(copy, 'docs', 'site', ...to.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    copyFileSync(join(root, 'test', 'api-map', from), file);
  }
  return copy;
}

/**
 * Builds a copy of a fixture after `change` has edited it, and expects the build to fail.
 * @param {string} name The copy is .work/libraries/<name>.
 * @param {(library: string) => void} change Edits the copy, given its folder.
 * @param {string} [from] The library to copy: the fixture, or `productFixture`.
 * @returns {string} Everything the build printed.
 */
export function failingBuild(name, change, from = fixture) {
  const library = copyOfFixture(name, from);
  change(library);
  const result = build(name, { library });
  assert.notEqual(result.code, 0, `the build should have failed:\n${result.output}`);
  return result.output;
}

export const page = (body) => `---\ntitle: A broken page\n---\n\n${body}\n`;

/** Every built page under `out`: its path with forward slashes, and its HTML. */
export function pages(out) {
  const found = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.html'))
        found.push({
          file: path
            .slice(out.length + 1)
            .split(sep)
            .join('/'),
          html: readFileSync(path, 'utf8'),
        });
    }
  };
  walk(out);
  return found;
}

/** The origin each tab's latest `visit` went to, which its route lets through. */
const origins = new WeakMap();
/**
 * Loads `url` in a Playwright tab until the network is idle, answering each request to an origin other than the one
 * the tab's latest `visit` went to with a blank 80 by 20 px image, the size of a badge, so a test never waits on
 * another host (ADR-1029).
 */
export async function visit(tab, url) {
  const { origin } = new URL(url);
  if (!origins.has(tab)) {
    await tab.route('**/*', (route) =>
      new URL(route.request().url()).origin === origins.get(tab)
        ? route.continue()
        : route.fulfill({ contentType: 'image/svg+xml', body: BADGE_STAND_IN }),
    );
  }
  // Set after the route call and before the goto, so the route always reads the origin of the visit in progress.
  origins.set(tab, origin);
  return tab.goto(url, { waitUntil: 'networkidle' });
}
