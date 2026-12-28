#!/usr/bin/env node
// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Builds, serves or previews one library's documentation site.
//
//   node scripts/site.mjs <build|dev|preview|check> <library folder> [options]
//   node scripts/site.mjs new <library folder> [--kind library|product] [--package <id>] [--repository <url>]
//                         [--site-url <url>]
//
//   --content <path>    the content folder inside the library (default docs/site)
//   --site-url <url>    the URL the site is served at, base path included; replaces site.url of the
//                       library's site.config.json (the workflow passes the Pages URL this way)
//   --out <folder>      where the built site goes (default dist/ in this toolchain)
//   --reference <file>  a reference model of the library's packages (schema/api-reference.schema.json), which the
//                       site's API reference is drawn from in place of the one the extractor writes for the build
//   --port <number>     the port for dev and preview (default 4321)
//   --browser <path>    a Chromium-based browser for check, which loads the site that build wrote into
//                       --out and fails on content wider than its column
//
// The library folder and the content path may also come from DOCS_LIBRARY and DOCS_CONTENT, the site
// URL from SITE_URL, the output folder from DOCS_OUT, the reference model from DOCS_REFERENCE and the browser from
// DOCS_BROWSER; an argument wins over its variable.
//
// What it does: checks the library's site.config.json, makes a folder of its own for the command under
// .runs/ (src/runs.mjs; it is removed when the command ends), mounts the content folder into that
// folder (a copy at src/content/docs/, see mount() below), and runs Astro there with the library named
// in the environment. A build writes the site in that folder too, and copies it to the output folder once it is
// built, so a build that fails leaves the output folder as it was (ADR-1054). For a site whose configuration
// names projects in apiReference, build, dev and preview first have the extractor write the reference model into
// the run's folder (src/reference/extract.mjs), which needs the .NET SDK the library's global.json names. build,
// dev, preview and check write nothing to the library but the bin/ and obj/ folders .NET keeps beside those
// projects, and nothing of the library stays in this repository.
//
// new writes a new site's starter into the library (src/starter.mjs): docs/site/, build/site.mjs and
// .github/workflows/docs.yml. It is the one command that writes to the library.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync, watch } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  CONFIG_FILE,
  defaultOutFolder,
  listPages,
  mountPath,
  ownNotFoundPage,
  resolveLibrary,
  runMount,
  siteBase,
  toolchainRoot,
} from '../src/library.mjs';
import { lockOutput, startRun, writeOutput } from '../src/runs.mjs';
import { checkComponentTokens } from '../src/brand/tokens.mjs';
import { resolveHeadingRules } from '../src/headings/required-headings.mjs';
import { checkLayout, findBrowser, htmlFiles, layoutMessage, sitePages, WIDTHS } from '../src/layout/check.mjs';
import { checkSdks, writeReference } from '../src/reference/extract.mjs';
import { checkComponentNames } from '../src/shipped.mjs';
import { readSnippets } from '../src/snippets/catalog.mjs';
import { writeStarter } from '../src/starter.mjs';

const COMMANDS = ['build', 'dev', 'preview', 'check', 'new'];
// The page mounted as 404.mdx when the library has none of its own.
const DEFAULT_NOT_FOUND = join(toolchainRoot, 'src', 'defaults', '404.mdx');

function usage(problem) {
  console.error(
    `${problem}\n\nUsage: node scripts/site.mjs <${COMMANDS.filter((name) => name !== 'new').join('|')}> <library folder> [--content <path>] [--site-url <url>] [--out <folder>] [--reference <file>] [--port <number>] [--browser <path>]\n       node scripts/site.mjs new <library folder> [--kind library|product] [--package <id>] [--repository <url>] [--site-url <url>]`,
  );
  process.exit(2);
}

/**
 * Writes a new site's starter into the library folder and says what it wrote.
 * `SITE_URL` is not read here: it is the workflow's value for a build, not a new site's.
 * @returns {number} The exit code.
 */
function newSite(values, folder) {
  if (!folder) usage('No library folder given.');
  for (const option of ['content', 'out', 'reference', 'port', 'browser']) {
    if (values[option] !== undefined) usage(`--${option} is not an option of new.`);
  }
  const library = resolve(process.env.INIT_CWD || process.cwd(), folder);
  let written;
  try {
    written = writeStarter(library, {
      kind: values.kind,
      package: values.package,
      repository: values.repository,
      siteUrl: values['site-url'],
    });
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  console.log(`Wrote the starter of a ${written.kind} site into ${library}:`);
  for (const file of written.files) console.log(`  ${file}`);
  console.log(
    written.release
      ? `.github/workflows/docs.yml calls the toolchain at ${written.release.version} (${written.release.commit}).`
      : `Git names no version tag reachable from the toolchain checkout's HEAD, so .github/workflows/docs.yml keeps its placeholder pin: set it to a release's commit, as README.md's "The caller workflow" says.`,
  );
  if (written.projects.length > 0) {
    console.log(
      `The site's API reference is read from ${written.projects.join(', ')}: the site builds once that project documents its public API and lists it in its PublicAPI files, and a global.json names its .NET SDK (CONTRACT.md, section 2).`,
    );
  }
  console.log(
    `Write the site's own words in place of each placeholder sentence, and build it from the library's folder with "node build/site.mjs build".`,
  );
  return 0;
}

/** Entries of a content folder that are never mounted. */
const skipped = (name) => name === CONFIG_FILE || name === 'node_modules' || name.startsWith('.');

/**
 * Makes `target` a copy of `source`: copies what is new or changed, removes what is gone. A file
 * that did not change is left alone, so the dev server reloads only what an author touched.
 * `extras` are files added at the top level, as `[name, file]` pairs, that `source` does not have.
 * @returns {number} How many files were copied or removed.
 */
function sync(source, target, top = true, extras = []) {
  let changes = 0;
  mkdirSync(target, { recursive: true });
  const wanted = new Map();
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (top && skipped(entry.name)) continue;
    if (entry.isDirectory() || entry.isFile()) {
      wanted.set(entry.name, { from: join(source, entry.name), directory: entry.isDirectory() });
    }
  }
  for (const [name, from] of extras) wanted.set(name, { from, directory: false });
  for (const entry of readdirSync(target, { withFileTypes: true })) {
    const match = wanted.get(entry.name);
    if (!match || match.directory !== entry.isDirectory()) {
      rmSync(join(target, entry.name), { recursive: true, force: true });
      changes++;
    }
  }
  for (const [name, { from, directory }] of wanted) {
    const to = join(target, name);
    if (directory) {
      changes += sync(from, to, false);
      continue;
    }
    const original = statSync(from);
    const copy = existsSync(to) ? statSync(to) : undefined;
    if (!copy || copy.size !== original.size || Math.abs(copy.mtimeMs - original.mtimeMs) > 1) {
      cpSync(from, to);
      utimesSync(to, original.atime, original.mtime);
      changes++;
    }
  }
  return changes;
}

/**
 * Mounts the library's content folder where Starlight reads pages: a copy, not a link. A page
 * imports packages (`@astrojs/starlight/components`), and the bundler looks for a package upward
 * from the real location of the importing file; under a link that location is the library's
 * repository, which has no node_modules by design. A copy also behaves the same on Windows, where
 * links need a privilege or a junction, and keeps every file the dev server serves inside its root.
 * The toolchain's 404 page is mounted when the library has none of its own.
 */
function mount(library, run) {
  const extras = ownNotFoundPage(library) ? [] : [['404.mdx', DEFAULT_NOT_FOUND]];
  return sync(library.contentDirectory, runMount(run), true, extras);
}

function runAstro(args, environment, run) {
  // Astro's own entry file, run with this Node.js: no shell and no .cmd shim, so it is the same on Windows.
  const astro = join(toolchainRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
  if (!existsSync(astro)) {
    console.error(
      `The toolchain's packages are not installed: run "pnpm install --frozen-lockfile" in ${toolchainRoot}`,
    );
    process.exit(1);
  }
  // Astro resolves --config from its root, the run's folder. It builds prerendered pages in its output folder, which
  // for a build is in the run's folder too, so they find the toolchain's packages.
  const config = relative(run, join(toolchainRoot, 'astro.config.mjs'));
  const child = spawn(process.execPath, [astro, ...args, '--config', config], {
    cwd: run,
    env: environment,
    stdio: 'inherit',
  });
  // Ending this script ends Astro too, so a server never outlives the command that started it.
  const stop = (signal) => child.kill(signal);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);
  child.on('exit', () => {
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.off(signal, stop);
  });
  return child;
}

const finished = (child) => new Promise((done) => child.on('exit', (code, signal) => done(code ?? (signal ? 1 : 0))));

/**
 * Loads the pages that `build` wrote into the output folder in a browser, at each width of the
 * layout check, and fails on content that leaves its column (ADR-1013). It reads the built site
 * and writes nothing, so it takes no output folder's lock, makes no run folder and mounts no library.
 */
async function checkBuiltSite(library, environment, out) {
  if (!existsSync(join(out, 'index.html'))) {
    console.error(`No built site in ${out}: build it first, with the same --out.`);
    return 1;
  }
  const base = siteBase(library, environment);
  const pages = sitePages(library, out);
  try {
    const browser = await findBrowser(environment);
    const problems = await checkLayout({ out, base, pages, browser, library });
    if (problems.length > 0) {
      console.error(layoutMessage(problems));
      return 1;
    }
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  // Names the folder it read and each page it left out, so its count adds up to the one build printed.
  const loaded = new Set(pages.map((page) => `${page.path}index.html`));
  const left = htmlFiles(out).filter((file) => !loaded.has(file));
  console.log(
    `The layout of ${pages.length} pages fits their content columns at ${WIDTHS.join(', ')} px: every page in ${out}${left.length > 0 ? ` but ${left.join(', ')}` : ''}.`,
  );
  return 0;
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        content: { type: 'string' },
        'site-url': { type: 'string' },
        out: { type: 'string' },
        reference: { type: 'string' },
        port: { type: 'string' },
        browser: { type: 'string' },
        kind: { type: 'string' },
        package: { type: 'string' },
        repository: { type: 'string' },
      },
    });
  } catch (error) {
    usage(error.message);
  }
  const [command, folder, ...extra] = parsed.positionals;
  if (!COMMANDS.includes(command)) usage(command ? `Unknown command "${command}".` : 'No command given.');
  if (extra.length > 0) usage(`Unexpected argument "${extra[0]}".`);
  if (command === 'new') return newSite(parsed.values, folder);
  for (const option of ['kind', 'package', 'repository']) {
    if (parsed.values[option] !== undefined) usage(`--${option} is an option of new only.`);
  }

  // The caller's own folder is where a relative path starts: pnpm sets INIT_CWD to it, because it
  // runs a script from the package's folder.
  const from = process.env.INIT_CWD || process.cwd();
  const environment = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' };
  // A path is relative to where the command was typed; "fixture", which the package scripts name, is found in the
  // toolchain from anywhere, and so is the path of a model given with --reference.
  const find = (path) => {
    const typed = resolve(from, path);
    return !existsSync(typed) && existsSync(resolve(toolchainRoot, path)) ? resolve(toolchainRoot, path) : typed;
  };
  if (folder) environment.DOCS_LIBRARY = find(folder);
  else if (environment.DOCS_LIBRARY) environment.DOCS_LIBRARY = resolve(from, environment.DOCS_LIBRARY);
  else usage('No library folder given.');
  if (parsed.values.content) environment.DOCS_CONTENT = parsed.values.content;
  // Read straight from process.env, not from the copy: CodeQL's clear-text-logging check takes a value read from a copy
  // of the environment for the whole environment, and these two are printed.
  const siteUrl = parsed.values['site-url'] ?? process.env.SITE_URL;
  if (siteUrl) environment.SITE_URL = siteUrl;
  const outFolder = parsed.values.out ?? process.env.DOCS_OUT;
  const out = outFolder ? resolve(from, outFolder) : defaultOutFolder;
  environment.DOCS_OUT = out;
  const reference = parsed.values.reference ?? environment.DOCS_REFERENCE;
  if (reference) environment.DOCS_REFERENCE = find(reference);
  // A browser with a separator is a path, relative to where the command was typed; one without is a command on PATH.
  const browser = parsed.values.browser ?? environment.DOCS_BROWSER;
  if (browser) environment.DOCS_BROWSER = /[\\/]/.test(browser) ? resolve(from, browser) : browser;
  if (siteUrl && !URL.canParse(siteUrl)) usage(`"${siteUrl}" is not a URL.`);
  const port = parsed.values.port ? ['--port', parsed.values.port] : [];

  let library;
  // Whether this command has the extractor write the site's reference model: a named one takes its place.
  let extracts = false;
  try {
    library = resolveLibrary(environment);
    // The same check astro.config.mjs makes, made here first so its message stands alone: a
    // duplicate key, an unclosed region or a malformed marker in the library's sample files.
    readSnippets({ files: library.sampleFiles, relativeTo: library.root });
    // The check astro.config.mjs makes of requiredHeadings (a glob that matches no page, an
    // exception the globs do not cover, a heading listed twice), made first so its message stands
    // alone, before the lock and the mount.
    resolveHeadingRules(library.config.requiredHeadings, listPages(library), library);
    // The check astro.config.mjs makes of the tokens the library's components read (a token the
    // brand does not define, a step of a ramp or scale), made first so its message stands alone,
    // before the lock and the mount.
    checkComponentTokens(library);
    // The same for a file named like a part the toolchain ships, which astro.config.mjs refuses as well.
    checkComponentNames(library);
    // Fails on a content folder with both 404.mdx and 404.md, as mount() would, before the lock.
    ownNotFoundPage(library);
    // The reference's projects are read with dotnet, so a missing SDK stops the command here, before the lock and the
    // mount.
    extracts = command !== 'check' && !reference && library.config.apiReference !== undefined;
    if (extracts) checkSdks(library, environment);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  if (command === 'check') return checkBuiltSite(library, environment, out);
  // Two commands that write one output folder conflict, so a build or preview takes it before it starts.
  if (command !== 'dev') {
    try {
      lockOutput(out, library.root);
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
  }
  const run = startRun();
  environment.DOCS_RUN = run;
  mount(library, run);
  console.log(`Mounted ${library.contentPath}/ of ${library.root}`);
  if (extracts) {
    console.log(`Reading the public API of ${library.config.apiReference.projects.join(', ')}`);
    try {
      environment.DOCS_REFERENCE = writeReference(library, run, environment);
    } catch (error) {
      console.error(error.message);
      return 1;
    }
  }

  if (command === 'dev') {
    // The dev server follows the mount; this keeps the mount following the library. Astro itself
    // restarts when a sample file changes (src/snippets/satteri.mjs).
    let timer;
    const watcher = watch(library.contentDirectory, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          mount(library, run);
        } catch (error) {
          console.error(`Could not update the mounted copy: ${error.message}`);
        }
      }, 100);
    });
    // --ignore-lock keeps Astro in the foreground, where this script's watcher lives and Ctrl+C ends
    // both; without it Astro can start its server detached, in the background.
    const code = await finished(runAstro(['dev', '--ignore-lock', ...port], environment, run));
    watcher.close();
    return code;
  }

  // A full build every time: Astro's content cache is keyed by a page's own text, and a sample
  // lives in another file. --force clears it. Astro renames files from the run's folder into its output folder, which
  // fails across filesystems, so it builds beside them and the site is copied from there (ADR-1054).
  const site = join(run, 'dist');
  const built = await finished(runAstro(['build', '--force'], { ...environment, DOCS_OUT: site }, run));
  if (built !== 0) {
    // Astro and its plugins name the file they read, which is the mounted copy.
    console.error(
      `\nThe build of ${library.root} failed. In the messages above, a path under ${mountPath}/ is the same path under ${library.contentPath}/ in the library.`,
    );
  }
  if (built !== 0) return built;
  try {
    writeOutput(site, out);
  } catch (error) {
    console.error(`The site is built, and could not be copied to ${out}: ${error.message}`);
    return 1;
  }
  // The last line, with the absolute folder: without --out it is the toolchain's dist/, not an older --out folder.
  console.log(`Wrote ${htmlFiles(out).length} pages to ${out}`);
  if (command === 'build') return 0;
  return finished(runAstro(['preview', '--ignore-lock', ...port], environment, run));
}

process.exit(await main());
