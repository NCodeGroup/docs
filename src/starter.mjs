// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Writes a new site's starter into a library (CONTRACT.md section 9, ADR-1027), for `node scripts/site.mjs new`.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { validate } from './json-schema.mjs';
import { listFiles, toolchainRoot } from './library.mjs';

const siteSchema = JSON.parse(readFileSync(join(toolchainRoot, 'schema', 'site.config.schema.json'), 'utf8'));
const KINDS = ['library', 'product'];
// What a site owns in a library: new writes none of it over a file that is there.
const TARGETS = ['docs/site', 'build/site.mjs', '.github/workflows/docs.yml'];

/**
 * Whether anything is at a path, a symbolic link that points nowhere included: existsSync follows a link and says no,
 * but a write would follow it out of the library.
 * @param {string} path
 * @returns {boolean}
 */
function taken(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

// The text after site.yml on the uses: line of fixture/.github/workflows/docs.yml; pinWorkflow sets a release there.
export const PLACEHOLDER_PIN = "@0000000000000000000000000000000000000000 # v0.0.0, replace with a release's commit";

/**
 * The nearest version tag reachable from the checkout's HEAD, the release `git describe` finds, and the commit it
 * names; undefined when git, a tag or a commit is missing.
 * @param {string} toolchain The toolchain's folder.
 * @returns {{ commit: string, version: string } | undefined}
 */
export function releaseOf(toolchain) {
  const described = spawnSync(
    'git',
    ['-C', toolchain, 'describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*.[0-9]*.[0-9]*'],
    { encoding: 'utf8' },
  );
  if (described.error || described.status !== 0) return undefined;
  const version = described.stdout.trim();
  if (!/^v\d+\.\d+\.\d+$/.test(version)) return undefined;
  const listed = spawnSync('git', ['-C', toolchain, 'rev-list', '-n', '1', version], { encoding: 'utf8' });
  if (listed.error || listed.status !== 0) return undefined;
  const commit = listed.stdout.trim();
  return /^[0-9a-f]{40}$/.test(commit) ? { commit, version } : undefined;
}

/**
 * Sets the caller workflow's placeholder pin to a release.
 * @param {string} text The fixture's caller workflow.
 * @param {{ commit: string, version: string } | undefined} release The release to pin, or undefined to keep the
 *   placeholder.
 * @returns {string}
 */
export function pinWorkflow(text, release) {
  if (text.split(PLACEHOLDER_PIN).length !== 2) {
    throw new Error(`fixture/.github/workflows/docs.yml has no placeholder pin "${PLACEHOLDER_PIN}" to set`);
  }
  if (release === undefined) return text;
  return text.replace(PLACEHOLDER_PIN, `@${release.commit} # ${release.version}`);
}

/**
 * Writes a new site's starter into a library: the content folder from `starter/`, the launcher and the caller
 * workflow from `fixture/`. Every file is computed and every check made before the first write, so a refusal writes
 * nothing.
 * `toolchain` is the folder that holds `starter/` and `fixture/`, this checkout unless a test names another to give
 * the starter a file this checkout does not have.
 * @param {string} library The library's folder, absolute; its name is the product's name.
 * @param {{ kind?: string, package?: string, repository?: string, siteUrl?: string, toolchain?: string }} [options]
 * @returns {{ kind: string, files: string[], projects: string[], release: { commit: string, version: string } |
 *   undefined }} `projects` are the ones the site's API reference is read from.
 */
export function writeStarter(
  library,
  { kind = 'library', package: packageId, repository, siteUrl, toolchain = toolchainRoot } = {},
) {
  if (!existsSync(library) || !statSync(library).isDirectory()) {
    throw new Error(
      `No folder at ${library}: site new writes into a library's repository, so clone or create it first.`,
    );
  }
  if (!KINDS.includes(kind)) throw new Error(`--kind is library or product, not "${kind}".`);
  const name = basename(library);
  // The name goes into page frontmatter and URLs, so it holds only characters that need no quoting there.
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    throw new Error(
      `The folder name "${name}" cannot name the product: start the site in a folder named after it, such as Buffers.`,
    );
  }
  const values = {
    product: name,
    package: packageId ?? `NCode.${name}`,
    repository: repository ?? `https://github.com/NCodeGroup/${name}`,
    siteUrl: siteUrl ?? `https://${name.toLowerCase()}.ncode.io`,
  };
  const found = TARGETS.map((target) => join(library, ...target.split('/'))).filter(taken);
  if (found.length > 0) {
    throw new Error(
      `Nothing was written, because site new never writes over a site: ${found.join(', ')} ${found.length === 1 ? 'exists' : 'exist'}. Move ${found.length === 1 ? 'it' : 'them'} aside, or start the site in another folder.`,
    );
  }

  const outputs = new Map();
  for (const part of ['shared', kind]) {
    for (const { file, path } of listFiles(join(toolchain, 'starter', part))) {
      const text = readFileSync(file, 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => {
        if (!Object.hasOwn(values, key)) {
          throw new Error(`starter/${part}/${path} names {{${key}}}, which site new has no value for`);
        }
        // A value inside a JSON string is escaped; elsewhere it is written as it is.
        return path.endsWith('.json') ? JSON.stringify(values[key]).slice(1, -1) : values[key];
      });
      outputs.set(path, text);
    }
  }

  const config = JSON.parse(outputs.get('docs/site/site.config.json'));
  if (kind === 'product' && packageId !== undefined) {
    config.package = { id: packageId };
    outputs.set('docs/site/site.config.json', `${JSON.stringify(config, null, 2)}\n`);
  }
  const problems = validate(config, siteSchema);
  if (problems.length > 0) {
    throw new Error(
      `The starter's docs/site/site.config.json would not be valid, so nothing was written:\n  ${problems.join('\n  ')}\nGive other values with --package, --repository or --site-url.`,
    );
  }

  // The launcher keeps its bytes; the workflow gets the release's pin.
  const release = releaseOf(toolchain);
  outputs.set('build/site.mjs', readFileSync(join(toolchain, 'fixture', 'build', 'site.mjs')));
  outputs.set(
    '.github/workflows/docs.yml',
    pinWorkflow(readFileSync(join(toolchain, 'fixture', '.github', 'workflows', 'docs.yml'), 'utf8'), release),
  );

  for (const [path, content] of outputs) {
    const target = join(library, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { kind, files: [...outputs.keys()].sort(), projects: config.apiReference?.projects ?? [], release };
}
