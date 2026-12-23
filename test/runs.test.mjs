// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The run folders and output locks of the site script.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runsDirectory, toolchainRoot } from '../src/library.mjs';
import { isRunning, lockOutput, outputLock, removeStaleRuns, startRun, writeOutput } from '../src/runs.mjs';
import { build, copyOfFixture, fixture, page, root, withFixtureModel, withLinks, work } from './helpers.mjs';

const GONE = 2 ** 30;
const cleanup = [];
const remember = (...paths) => cleanup.push(...paths);

describe('a run of the site script', () => {
  afterEach(() => {
    for (const path of cleanup.splice(0)) rmSync(path, { recursive: true, force: true });
  });

  it('makes a folder for each run that holds the toolchain files Astro reads from its root', () => {
    const first = startRun();
    const second = startRun();
    remember(first, second);
    assert.notEqual(first, second);
    for (const run of [first, second]) {
      assert.equal(join(run, '..'), runsDirectory);
      assert.ok(run.startsWith(join(runsDirectory, `${process.pid}-`)));
    }
    assert.equal(
      readFileSync(join(first, 'ec.config.mjs'), 'utf8'),
      `export { default } from ${JSON.stringify(pathToFileURL(join(toolchainRoot, 'ec.config.mjs')).href)};\n`,
    );
    assert.equal(
      readFileSync(join(first, 'src', 'content.config.ts'), 'utf8'),
      `export { collections } from ${JSON.stringify(pathToFileURL(join(toolchainRoot, 'src', 'content.config.ts')).href)};\n`,
    );
    assert.equal(
      readFileSync(join(first, 'src', 'content', 'i18n', 'en.json'), 'utf8'),
      readFileSync(join(toolchainRoot, 'src', 'content', 'i18n', 'en.json'), 'utf8'),
    );
  });

  it('removes the folders and locks of processes that are gone and keeps every other entry', () => {
    mkdirSync(runsDirectory, { recursive: true });
    const stale = join(runsDirectory, `${GONE}-stale`);
    const staleLock = join(runsDirectory, 'out-0000000000000000.lock');
    const alive = join(runsDirectory, `${process.pid}-alive`);
    const other = join(runsDirectory, 'other');
    const aliveLock = join(runsDirectory, 'out-1111111111111111.lock');
    remember(stale, staleLock, alive, other, aliveLock);
    for (const folder of [stale, alive, other]) mkdirSync(folder, { recursive: true });
    writeFileSync(staleLock, JSON.stringify({ pid: GONE }));
    writeFileSync(aliveLock, JSON.stringify({ pid: process.pid }));
    removeStaleRuns();
    assert.equal(existsSync(stale), false);
    assert.equal(existsSync(staleLock), false);
    assert.equal(existsSync(alive), true);
    assert.equal(existsSync(other), true);
    assert.equal(existsSync(aliveLock), true);
  });

  it('stops a second command that writes an output folder another process holds', () => {
    const out = join(work, 'locked-out');
    const file = outputLock(out);
    mkdirSync(runsDirectory, { recursive: true });
    remember(file);
    writeFileSync(file, JSON.stringify({ pid: process.pid, library: '/somewhere/Other', out }));
    assert.throws(
      () => lockOutput(out, '/somewhere/Mine'),
      new Error(
        `Another command writes the site to ${out}: process ${process.pid} is building /somewhere/Other.\n` +
          'Two commands never write one output folder: wait for that command, stop it, or name another folder with --out.',
      ),
    );
  });

  it('takes over the lock of a process that is gone', () => {
    const out = join(work, 'taken-over-out');
    const file = outputLock(out);
    mkdirSync(runsDirectory, { recursive: true });
    remember(file);
    writeFileSync(file, JSON.stringify({ pid: GONE, library: '/somewhere/Gone', out }));
    lockOutput(out, '/somewhere/Mine');
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).pid, process.pid);
  });

  it('stops on a lock that cannot be read and leaves it', () => {
    const out = join(work, 'unreadable-out');
    const file = outputLock(out);
    mkdirSync(runsDirectory, { recursive: true });
    remember(file);
    writeFileSync(file, '');
    assert.throws(
      () => lockOutput(out, '/somewhere/Mine'),
      new Error(
        `Cannot read ${file}, the lock of ${out}.\n` +
          'If no command writes the site there, remove that file and run this command again.',
      ),
    );
    assert.equal(readFileSync(file, 'utf8'), '');
  });

  /** A folder of the tests that holds the files named, each with its own path as its text. */
  function folderOf(name, files) {
    const folder = join(work, name);
    rmSync(folder, { recursive: true, force: true });
    remember(folder);
    for (const file of files) {
      mkdirSync(dirname(join(folder, file)), { recursive: true });
      writeFileSync(join(folder, file), `${name}/${file}`);
    }
    return folder;
  }
  const filesOf = (folder) =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
      .sort();

  it('writes a site in place of what its output folder holds, and keeps the .git there', () => {
    const site = folderOf('written-site', ['index.html', 'guides/one/index.html']);
    const out = folderOf('written-out', ['.git/HEAD', 'index.html', 'old/index.html']);
    writeOutput(site, out);
    const written = ['written-out/.git/HEAD', 'written-site/guides/one/index.html', 'written-site/index.html'];
    assert.deepEqual(filesOf(out), written);
    // The run's folder is removed when the command ends, not here.
    assert.equal(existsSync(join(site, 'index.html')), true);
    const missing = join(out, 'a', 'b');
    writeOutput(site, missing);
    assert.deepEqual(filesOf(missing), written.slice(1));
  });

  it('writes a site through a link to its output folder', withLinks, () => {
    const site = folderOf('linked-site', ['index.html']);
    const out = folderOf('linked-out', ['old.html']);
    const link = join(work, 'linked-out-link');
    remember(link);
    rmSync(link, { force: true });
    symlinkSync(out, link, 'dir');
    writeOutput(site, link);
    assert.deepEqual(filesOf(out), ['linked-site/index.html']);
  });

  it('locks one file for the spellings of a folder that its file system treats as one', () => {
    const caseless = process.platform === 'win32' || process.platform === 'darwin';
    const upper = outputLock(join(work, 'Out'));
    const lower = outputLock(join(work, 'out'));
    if (caseless) assert.equal(upper, lower);
    else assert.notEqual(upper, lower);
    assert.notEqual(outputLock(join(work, 'one')), outputLock(join(work, 'two')));
  });
});

/** Like `build()` of helpers.mjs, but asynchronous, so two builds of one test run at once. */
function buildAsync(name, library) {
  const out = join(work, 'out', name);
  rmSync(out, { recursive: true, force: true });
  const environment = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' };
  for (const key of ['SITE_URL', 'DOCS_LIBRARY', 'DOCS_CONTENT', 'DOCS_OUT', 'INIT_CWD']) delete environment[key];
  const child = spawn(process.execPath, [join(root, 'scripts', 'site.mjs'), 'build', library, '--out', out], {
    cwd: root,
    env: { ...environment, ...withFixtureModel(library) },
    timeout: 180_000,
  });
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  // The pid is known before the build ends, so a test can look for the folder of the run while it is still going.
  const done = new Promise((resolve) => {
    child.on('close', (code) => resolve({ code: code ?? 1, output, out }));
  });
  return { pid: child.pid, done };
}

/** The names in the runs folder that start with `<pid>-`, or none when the folder is not there. */
function runFoldersOf(pid) {
  try {
    return readdirSync(runsDirectory).filter((name) => name.startsWith(`${pid}-`));
  } catch {
    return [];
  }
}

// A folder on another filesystem than the toolchain's: Linux keeps shared memory on one of its own, and the temporary
// folder of any system can be on one.
const elsewhere = ['/dev/shm', tmpdir()].find(
  (folder) => existsSync(folder) && statSync(folder).dev !== statSync(root).dev,
);

describe('one checkout of the toolchain', () => {
  it('builds two libraries at once', async () => {
    const other = copyOfFixture('runs-other');
    const config = join(other, 'docs', 'site', 'site.config.json');
    writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config, 'utf8')), title: 'NCode.Other' }));
    const builds = [buildAsync('runs-fixture', fixture), buildAsync('runs-other', other)];
    const moments = [];
    const timer = setInterval(() => {
      moments.push(builds.map((started) => runFoldersOf(started.pid).length > 0));
    }, 25);
    let first;
    let second;
    try {
      [first, second] = await Promise.all(builds.map((started) => started.done));
    } finally {
      clearInterval(timer);
    }
    assert.ok(
      moments.some(([one, two]) => one && two),
      'the two builds should have run at the same time',
    );
    assert.equal(first.code, 0, first.output);
    assert.equal(second.code, 0, second.output);
    // Starlight joins the page title, from index.mdx, and the site title, and shows one alone only when they are equal.
    assert.match(readFileSync(join(first.out, 'index.html'), 'utf8'), /<title>NCode\.Fixture<\/title>/);
    assert.match(
      readFileSync(join(second.out, 'index.html'), 'utf8'),
      /<title>NCode\.Fixture \| NCode\.Other<\/title>/,
    );
  });

  it('removes the folder of each run that ended', () => {
    const entries = existsSync(runsDirectory) ? readdirSync(runsDirectory, { withFileTypes: true }) : [];
    const left = entries.filter((entry) => {
      const folder = /^(\d+)-/.exec(entry.name);
      return entry.isDirectory() && folder && !isRunning(Number(folder[1]));
    });
    assert.deepEqual(
      left.map((entry) => entry.name),
      [],
    );
  });

  it('refuses a second build into the folder another command writes, and names it', () => {
    const out = join(work, 'out', 'runs-locked');
    const file = outputLock(out);
    mkdirSync(runsDirectory, { recursive: true });
    writeFileSync(file, JSON.stringify({ pid: process.pid, library: '/somewhere/Other', out }));
    try {
      const result = build('runs-locked');
      assert.equal(result.code, 1, result.output);
      assert.ok(
        result.output.includes(
          `Another command writes the site to ${out}: process ${process.pid} is building /somewhere/Other.`,
        ),
        result.output,
      );
      assert.doesNotMatch(result.output, /Mounted/);
    } finally {
      rmSync(file, { force: true });
    }
  });

  // This is the only test that runs the copy across filesystems, so a skip on CI would hide a break of it: on CI the
  // test fails when the runner has no such folder, and only a machine outside CI skips it.
  it('builds into a folder on another filesystem', {
    skip:
      elsewhere || process.env.CI
        ? false
        : 'needs a folder on another filesystem than the toolchain, and this machine has none',
  }, () => {
    assert.ok(elsewhere, 'CI must have a folder on another filesystem than the toolchain, such as /dev/shm');
    const folder = mkdtempSync(join(elsewhere, 'ncode-docs-'));
    try {
      const result = build('runs-elsewhere', { args: ['--out', join(folder, 'site')] });
      assert.equal(result.code, 0, `the build into ${folder} failed:\n${result.output}`);
      assert.ok(existsSync(join(folder, 'site', 'index.html')), `${folder} holds no site`);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('leaves the output folder as it was when a build fails', () => {
    const out = join(work, 'runs-failing-out');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'index.html'), 'the site of the build before');
    const library = copyOfFixture('runs-failing');
    writeFileSync(join(library, 'docs', 'site', 'guides', 'broken.md'), page('[Nowhere](/guides/no-such-page/)'));
    const result = build('runs-failing', { library, args: ['--out', out] });
    assert.notEqual(result.code, 0, result.output);
    assert.deepEqual(readdirSync(out), ['index.html']);
    assert.equal(readFileSync(join(out, 'index.html'), 'utf8'), 'the site of the build before');
  });

  it('stops with a message when the site cannot be copied to the output folder', () => {
    // A regular file where the output folder should be makes the copy fail after a build that passed: writeOutput
    // cannot make a folder there, and the command says so instead of ending with a stack trace.
    const out = join(work, 'runs-file-out');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    writeFileSync(out, 'a file, not a folder');
    try {
      const result = build('runs-file-out', { library: copyOfFixture('runs-file-out'), args: ['--out', out] });
      assert.equal(result.code, 1, result.output);
      assert.ok(result.output.includes(`The site is built, and could not be copied to ${out}`), result.output);
      assert.equal(readFileSync(out, 'utf8'), 'a file, not a folder');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it("builds into a folder beside the toolchain whose path starts with the toolchain's", () => {
    const out = `${root.replace(/[\\/]+$/, '')}-test-output-${process.pid}`;
    try {
      const result = build('runs-beside', { args: ['--out', out] });
      assert.equal(result.code, 0, result.output);
      assert.ok(existsSync(join(out, 'index.html')), `${out} was not written`);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
