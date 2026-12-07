#!/usr/bin/env node
// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Reads consumers.json, the NCode sites CI builds with each pull request's toolchain (ADR-1028), and prints the
// matrix of ci.yml's site job.
//
//   node scripts/consumers.mjs [file]
//
// It checks the file against schema/consumers.schema.json and that it lists each repository once, as GitHub compares
// names, ignoring case, and prints {"include":[{"repository":"<owner/name>","content":"<folder>"},...]} on one line,
// with each site's content folder, docs/site when the entry names none. A file it cannot use stops it with exit code
// 1 and a message that names the file and each problem. [file] is for the tests; CI reads consumers.json.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../src/json-schema.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** The list of sites at the repository's root. */
export const CONSUMERS = join(root, 'consumers.json');
/** The content folder of a site whose entry names none, the default of site.yml's content-path input. */
export const DEFAULT_CONTENT = 'docs/site';
const schema = JSON.parse(readFileSync(join(root, 'schema', 'consumers.schema.json'), 'utf8'));

/**
 * The sites a list file names, checked.
 * @param {string} [file] The list, consumers.json at the repository's root unless a test names another.
 * @returns {{ repository: string, content: string }[]} In the file's order, each with its content folder.
 * @throws {Error} When the file is missing, is not JSON, does not match the schema or lists a repository twice.
 */
export function readConsumers(file = CONSUMERS) {
  const name = file === CONSUMERS ? 'consumers.json' : file;
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${name} could not be read as JSON: ${error.message}`);
  }
  const problems = validate(data, schema);
  if (problems.length === 0) {
    // GitHub's repository names ignore case, so NCodeGroup/Buffers and ncodegroup/buffers are one site.
    const first = new Map();
    data.sites.forEach((site, index) => {
      const key = site.repository.toLowerCase();
      if (first.has(key)) {
        problems.push(`sites[${index}] lists ${site.repository}, which sites[${first.get(key)}] lists already`);
      } else first.set(key, index);
    });
  }
  if (problems.length > 0) {
    throw new Error(`${name} is not a valid list of sites (schema/consumers.schema.json):\n  ${problems.join('\n  ')}`);
  }
  return data.sites.map((site) => ({ repository: site.repository, content: site.content ?? DEFAULT_CONTENT }));
}

/**
 * The matrix of ci.yml's site job: one entry per site.
 * @param {{ repository: string, content: string }[]} sites
 * @returns {{ include: { repository: string, content: string }[] }}
 */
export function consumersMatrix(sites) {
  return { include: sites };
}

// Only the entry point prints the matrix, so the tests can import the functions above.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const file = process.argv[2] ? resolve(process.argv[2]) : CONSUMERS;
    console.log(JSON.stringify(consumersMatrix(readConsumers(file))));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
