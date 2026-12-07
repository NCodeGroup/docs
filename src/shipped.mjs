// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The names a site's own components may not use (CONTRACT.md section 7, ADR-1026): a part the toolchain ships is
// imported from '@ncodegroup/docs/components', never copied into a site, and the landing page's parts are the
// toolchain's. The list is read from the toolchain's components, so a component added later is covered with no list
// to edit.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles, toolchainRoot } from './library.mjs';

/**
 * The parts the toolchain ships: the `.astro` files directly in `src/components/`, not those in `overrides/`.
 * @returns {string[]} Their names without `.astro`, sorted.
 */
export function shippedComponents() {
  return readdirSync(join(toolchainRoot, 'src', 'components'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.astro'))
    .map((entry) => entry.name.slice(0, -'.astro'.length))
    .sort();
}

/**
 * Stops on a file under the library's `_components/`, at any depth, that is named like a part the toolchain ships or
 * like one of the landing page's parts.
 * @param {{ contentDirectory: string, contentPath: string }} library
 * @param {string[]} [shipped] The names the toolchain ships.
 * @returns {void}
 * @throws {Error} Naming each file, in path order.
 */
export function checkComponentNames(library, shipped = shippedComponents()) {
  const directory = join(library.contentDirectory, '_components');
  if (!existsSync(directory)) return;
  const problems = [];
  for (const { path } of listFiles(directory)) {
    const file = path.slice(path.lastIndexOf('/') + 1);
    // The name is what comes before the first dot, so `Pitfalls.test.ts` is named like `Pitfalls`.
    const name = file.slice(0, file.includes('.') ? file.indexOf('.') : file.length);
    const where = `${library.contentPath}/_components/${path}`;
    if (shipped.includes(name))
      problems.push(
        `${where} has the name of a part the toolchain ships: remove it, and write import { ${name} } from '@ncodegroup/docs/components'`,
      );
    if (name.startsWith('Landing') || name.startsWith('Hero'))
      problems.push(
        `${where} has a name the landing page's parts keep: remove it; the toolchain draws the landing page's hero from its frontmatter, and its sections import Badges and Situations from '@ncodegroup/docs/components' (CONTRACT.md section 3)`,
      );
  }
  if (problems.length)
    throw new Error(
      `A site's _components/ cannot hold a part the toolchain ships (CONTRACT.md section 7, ADR-1026):\n  ${problems.join('\n  ')}`,
    );
}
