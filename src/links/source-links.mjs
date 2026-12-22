// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The one address of a file of the library on GitHub, at the commit the site is built from: a file a page includes
// links it in its caption (src/includes/code-block.mjs), and the API reference links each entry's declaration.

/**
 * @param {{ repository: { url: string, branch: string }, commit?: string }} source The repository, and the commit the
 *   site is built from; without one the link names the branch.
 * @param {string} path The file, from the repository's root with forward slashes.
 * @param {{ first: number, last: number }} [lines] The lines to mark; none marks no line.
 * @returns {string}
 */
export function sourceUrl({ repository, commit }, path, lines) {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  const fragment = !lines ? '' : lines.first === lines.last ? `#L${lines.first}` : `#L${lines.first}-L${lines.last}`;
  return `${repository.url}/blob/${commit ?? repository.branch}/${encoded}${fragment}`;
}
