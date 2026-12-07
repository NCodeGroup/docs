// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Writes a new site's starter into a library (CONTRACT.md section 9, ADR-1027), for `node scripts/site.mjs new`.
import { spawnSync } from 'node:child_process';

// The text after site.yml on the uses: line of fixture/.github/workflows/docs.yml, which a release's pin replaces.
export const PLACEHOLDER_PIN = "@0000000000000000000000000000000000000000 # v0.0.0, replace with a release's commit";

/**
 * The newest version tag reachable from the checkout's HEAD, which is the release a library's Dependabot keeps the
 * pin on, and the commit it names; undefined when git, a tag or a commit is missing.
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
 * @param {{ commit: string, version: string } | undefined} release The release to pin, or undefined to keep the placeholder.
 * @returns {string}
 */
export function pinWorkflow(text, release) {
  if (text.split(PLACEHOLDER_PIN).length !== 2) {
    throw new Error(`fixture/.github/workflows/docs.yml has no placeholder pin "${PLACEHOLDER_PIN}" to set`);
  }
  if (release === undefined) return text;
  return text.replace(PLACEHOLDER_PIN, `@${release.commit} # ${release.version}`);
}
