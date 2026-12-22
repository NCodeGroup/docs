#!/usr/bin/env node
// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Takes a copy of the cross-reference map Microsoft publishes for .NET, which the API reference's extractor reads to
// link a .NET type or member to its page on learn.microsoft.com (ADR-1047).
//
//   pnpm run update:dotnet-pages
//
// The map is hundreds of megabytes of JSON, so vendor/dotnet/pages.tsv.br keeps what a link needs, compressed with
// Brotli: a line for each namespace, type and member of .NET 5 or later and of the packages documented with it, its
// documentation ID, a tab and its page's address after https://learn.microsoft.com/dotnet/api/, by ID.
// vendor/dotnet/pages.lock.json says which map it was made from, how many lines it holds and its SHA-256. A map this
// cannot read stops it with exit code 1, and nothing is written.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

/** The map learn.microsoft.com serves for the .NET API browser. */
export const SOURCE = 'https://learn.microsoft.com/en-us/dotnet/.xrefmap.json';
/** What every address in the map starts with. */
export const PAGES = 'https://learn.microsoft.com/dotnet/api/';
/** The folder that holds the copy and its lock. */
export const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'dotnet');

/**
 * The lines of the copy. It leaves out what no `cref` can name: a group of overloads, a member that implements an
 * interface explicitly and a member the compiler names.
 * @param {{ references?: object[], moniker_groups?: Record<string, string[]> }} map
 * @returns {string[]}
 * @throws {Error} When the map lacks a part, holds an address outside PAGES or has two addresses for one ID.
 */
export function pagesOf(map) {
  if (!Array.isArray(map?.references)) throw new Error('it has no list of references');
  const pages = new Map();
  for (const { commentId: id, href, monikers, monikerGroup } of map.references) {
    const versions = monikers ?? map.moniker_groups?.[monikerGroup];
    if (typeof id !== 'string' || typeof href !== 'string' || !Array.isArray(versions)) {
      throw new Error(`a reference lacks its ID, its address or its versions: ${JSON.stringify({ id, href })}`);
    }
    if (!versions.some((version) => /^net-\d/.test(version))) continue;
    if (!/^[NTFPME]:/.test(id) || /#(?!c?ctor\b)|\$/.test(id.replace(/\(.*/, ''))) continue;
    if (!href.startsWith(PAGES)) throw new Error(`the page of ${id} is outside ${PAGES}: ${href}`);
    if (pages.has(id)) throw new Error(`${id} has two pages`);
    pages.set(id, href.slice(PAGES.length));
  }
  if (pages.size === 0) throw new Error('it holds no page of .NET 5 or later');
  return [...pages].map((page) => page.join('\t')).sort();
}

/**
 * Reads the map and writes the copy and its lock.
 * @param {{ folder?: string, fetch?: typeof globalThis.fetch }} [options] The tests' folder and answer.
 * @returns {Promise<{ source: string, modified: string | null, pages: number, sha256: string }>} The lock.
 */
export async function updateDotnetPages({ folder = FOLDER, fetch = globalThis.fetch } = {}) {
  let response;
  let lines;
  try {
    response = await fetch(SOURCE);
    if (!response.ok) throw new Error(`it answered ${response.status}`);
    lines = pagesOf(await response.json());
  } catch (error) {
    throw new Error(`${SOURCE} cannot be read: ${error.message}`, { cause: error });
  }
  const text = Buffer.from(`${lines.join('\n')}\n`);
  const copy = brotliCompressSync(text, {
    params: { [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS },
  });
  const lock = {
    source: SOURCE,
    modified: response.headers.get('last-modified'),
    pages: lines.length,
    sha256: createHash('sha256').update(copy).digest('hex'),
  };
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'pages.tsv.br'), copy);
  writeFileSync(join(folder, 'pages.lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
  return lock;
}

// Only the entry point takes the map, so the tests can import the functions above.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { pages, modified } = await updateDotnetPages();
    console.log(`vendor/dotnet/pages.tsv.br holds ${pages} pages of the map of ${modified}.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
