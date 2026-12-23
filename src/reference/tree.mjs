// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The navigation of a site's API reference (ADR-1056): the tree of its namespaces and types that the rail shows on
// each of its pages, the breadcrumb above a page's title, and the index the rail's filter searches. It reads the pages
// src/reference/pages.mjs works out and knows no markup: src/components/reference/ draws them, in the markup of the
// brand's css/reference.css. It imports nothing, so the filter's script in the browser uses it too.

/** Two names in the order the reference's index and a namespace's page give them: ignoring case, then as written. */
export function alphabetical(a, b) {
  const [lowerA, lowerB] = [a.toLowerCase(), b.toLowerCase()];
  if (lowerA !== lowerB) return lowerA < lowerB ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The brand's mark of each kind of type (NCodeGroup/brand ADR-1034). */
const GLYPHS = {
  class: 'class',
  record: 'record',
  'record struct': 'record',
  struct: 'struct',
  interface: 'interface',
  enum: 'enum',
  delegate: 'delegate',
};

/** The mark a type's row shows: a class that declares extension blocks is `extensions`. */
export const glyphOf = (type) => ((type.extensions?.length ?? 0) > 0 ? 'extensions' : GLYPHS[type.kind]);

/** The longest start, in whole segments, that every name shares: `NCode.Secrets` of `NCode.Secrets.A` and `NCode.Secrets.B.C`. */
function commonStart(names) {
  const [first, ...rest] = names.map((name) => name.split('.'));
  let length = first.length;
  for (const segments of rest) {
    let same = 0;
    while (same < length && segments[same] === first[same]) same++;
    length = same;
  }
  return first.slice(0, length).join('.');
}

/** A namespace's node: its page, the namespaces under it and its types, each type with the mark of its kind. */
const namespaceNode = (page) => ({
  name: page.name,
  label: page.name,
  path: page.path,
  namespaces: [],
  types: page.types
    .map(({ name, path, type }) => ({ name, label: name, path, glyph: glyphOf(type) }))
    .sort((a, b) => alphabetical(a.label, b.label)),
});

/** Puts each namespace's namespaces in the order of their labels, at every depth. */
function sortNamespaces(nodes) {
  nodes.sort((a, b) => alphabetical(a.label, b.label));
  for (const node of nodes) sortNamespaces(node.namespaces);
  return nodes;
}

/**
 * The tree of the reference's namespaces and types (ADR-1056). A namespace stands under the longest other namespace
 * whose name it extends, labelled with the rest of its name. The namespaces under no other stand under their longest
 * common start, a node labelled with it in full that has no page; without one, each of them is a node of the top,
 * labelled in full. A namespace's namespaces come before its types, each in the order of their labels, and the global
 * namespace is last.
 * @param {object[]} pages The pages `referencePages` (src/reference/pages.mjs) works out.
 * @returns {{ name: string, label: string, path?: string, namespaces: object[], types: { name: string, label: string,
 *   path: string, glyph: string }[] }[]} The nodes of the top. A node without `path` has no page.
 */
export function referenceTree(pages) {
  const all = pages.filter((page) => page.kind === 'namespace');
  const named = all.filter((page) => !page.global);
  const nodes = new Map(named.map((page) => [page.name, namespaceNode(page)]));
  const roots = [];
  for (const page of named) {
    const node = nodes.get(page.name);
    const parent = named
      .filter((other) => page.name.startsWith(`${other.name}.`))
      .reduce((longest, other) => (longest && longest.name.length > other.name.length ? longest : other), undefined);
    if (parent) {
      node.label = page.name.slice(parent.name.length + 1);
      nodes.get(parent.name).namespaces.push(node);
    } else roots.push(node);
  }
  const start = roots.length > 1 ? commonStart(roots.map((node) => node.name)) : '';
  let top = roots;
  if (start !== '') {
    for (const node of roots) node.label = node.name.slice(start.length + 1);
    top = [{ name: start, label: start, namespaces: roots, types: [] }];
  }
  sortNamespaces(top);
  const global = all.find((page) => page.global);
  return global ? [...top, namespaceNode(global)] : top;
}

/** The pages of the tree, each once, in the order the tree shows them: a namespace's own page, its namespaces, its types. */
export function treeOrder(tree) {
  return tree.flatMap((node) => [
    ...(node.path ? [{ name: node.name, path: node.path }] : []),
    ...treeOrder(node.namespaces),
    ...node.types.map(({ name, path }) => ({ name, path })),
  ]);
}

/**
 * The breadcrumb of a page of the reference (ADR-1056): its package, its namespace and, on a type's page, the type,
 * each with the address it leads to. A package leads to its section of the reference's index, and a namespace that
 * several packages declare names each of them. The index has none.
 * @param {object} page A page `referencePages` works out.
 * @param {object[]} pages Every page it works out, the index first.
 * @returns {{ packages: { name: string, path: string }[], namespace: { name: string, path: string }, type?: string }
 *   | undefined}
 */
export function breadcrumbOf(page, pages) {
  if (page.kind === 'index') return undefined;
  const index = pages.find((entry) => entry.kind === 'index');
  const section = (name) => `${index.path}#${index.sections.find((entry) => entry.name === name).id}`;
  const namespace = page.kind === 'type' ? page.namespace : page;
  const names = page.kind === 'type' ? [page.packageName] : page.packages.map(({ name }) => name);
  return {
    packages: names.map((name) => ({ name, path: section(name) })),
    namespace: { name: namespace.name, path: namespace.path },
    ...(page.kind === 'type' ? { type: page.name } : {}),
  };
}

/**
 * What the rail's filter searches (ADR-1056): each type in the order the tree shows it, and each of its members with
 * the anchor of the member on the type's page. The build writes it beside the reference's pages.
 * @param {object[]} pages The pages `referencePages` works out.
 * @returns {{ types: { name: string, path: string }[], members: { type: number, name: string, anchor: string }[] }}
 *   A member's `type` is its type's place in `types`.
 */
export function filterIndex(pages) {
  const byPath = new Map(pages.map((page) => [page.path, page]));
  const types = [];
  const members = [];
  for (const { name, path } of treeOrder(referenceTree(pages))) {
    const page = byPath.get(path);
    if (page.kind !== 'type') continue;
    const type = types.push({ name, path }) - 1;
    for (const section of page.sections) {
      for (const member of section.members ?? []) members.push({ type, name: member.name, anchor: member.id });
    }
  }
  return { types, members };
}

/**
 * What the filter keeps for what a reader typed: each type and each member whose name holds it, ignoring case, with
 * where in the name it starts. Text that is only white space keeps nothing.
 * @param {ReturnType<typeof filterIndex>} index
 * @param {string} typed
 * @returns {{ length: number, types: { type: number, start: number }[], members: { member: number, start: number }[] }}
 *   `length` is the length of the text looked for; `type` and `member` are places in the index's lists.
 */
export function matchFilter(index, typed) {
  const wanted = typed.trim().toLowerCase();
  const found = (entries, key) =>
    wanted === ''
      ? []
      : entries.flatMap((entry, at) => {
          const start = entry.name.toLowerCase().indexOf(wanted);
          return start < 0 ? [] : [{ [key]: at, start }];
        });
  return { length: wanted.length, types: found(index.types, 'type'), members: found(index.members, 'member') };
}

/** The note under the filter, which says how many types and members match, or that none does and what to do. */
export function filterNote(found, typed) {
  const wanted = typed.trim();
  if (wanted === '') return '';
  const counted = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;
  const parts = [
    ...(found.types.length > 0 ? [counted(found.types.length, 'type')] : []),
    ...(found.members.length > 0 ? [counted(found.members.length, 'member')] : []),
  ];
  if (parts.length === 0) return `No type or member matches “${wanted}”. Clear the filter to see every type.`;
  const one = found.types.length + found.members.length === 1;
  return `${parts.join(' and ')} ${one ? 'matches' : 'match'} “${wanted}”.`;
}
