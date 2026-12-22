// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The navigation's one shape (CONTRACT.md section 2, "sidebar"; ADR-1026): every site starts with the group "Start",
// whose first entry is the landing page labelled Overview and whose second is the quick start; a library also has a
// group "Guides", ends with the group "Reference" and keeps its top-level groups open. No group is empty but the
// last one of a site with an API reference, which the toolchain adds to it (ADR-1044). A top-level entry that is not a
// group fails the configuration's schema before this check runs.

const QUICK_START = 'start/quick-start';

/** Each group of a list of entries, at any depth, with its place in the configuration. */
const groupsOf = (entries, place) =>
  entries.flatMap((entry, index) =>
    entry.items ? [{ entry, at: `${place}[${index}]` }, ...groupsOf(entry.items, `${place}[${index}].items`)] : [],
  );

/**
 * Checks a configuration's sidebar against the navigation's shape.
 * @param {{ configName: string, config: { sidebar: object[], kind: 'library' | 'product', apiReference?: object } }} site
 *   `configName` is the configuration file as its author knows it.
 * @returns {void}
 * @throws {Error} One message that lists every rule the sidebar breaks.
 */
export function checkSidebar({ configName, config }) {
  const { sidebar, kind, apiReference } = config;
  const problems = [];

  const start = sidebar[0];
  if (start.label !== 'Start')
    problems.push(`its first group is "${start.label}" (sidebar[0]): the navigation starts with the group "Start"`);
  const [first, second] = start.items;
  if (typeof first !== 'object' || first.slug !== 'index' || first.label !== 'Overview')
    problems.push(
      `the first entry of "${start.label}" (sidebar[0].items[0]) is not the landing page labelled Overview: write { "slug": "index", "label": "Overview" }`,
    );
  const secondSlug = typeof second === 'string' ? second : second?.slug;
  if (secondSlug !== QUICK_START)
    problems.push(
      `the second entry of "${start.label}" (sidebar[0].items[1]) is not the quick start: write "${QUICK_START}"`,
    );

  const filled = apiReference ? sidebar.at(-1) : undefined;
  for (const { entry, at } of groupsOf(sidebar, 'sidebar')) {
    if (entry.items.length === 0 && entry !== filled)
      problems.push(`the group "${entry.label}" (${at}) has no entry: list its pages, or remove it`);
  }

  if (kind === 'library') {
    if (!sidebar.some((group) => group.label === 'Guides'))
      problems.push(`it has no group "Guides": a library's guides stand in a group of that name`);
    const last = sidebar.length - 1;
    if (sidebar[last].label !== 'Reference')
      problems.push(
        `its last group is "${sidebar[last].label}" (sidebar[${last}]): the navigation ends with the group "Reference"`,
      );
    sidebar.forEach((group, index) => {
      if (group.collapsed === true)
        problems.push(
          `the group "${group.label}" (sidebar[${index}]) is collapsed: a library's top-level groups stay open, so remove "collapsed"`,
        );
    });
  }

  if (problems.length === 0) return;
  throw new Error(
    `${configName}: its sidebar does not have the navigation's shape (CONTRACT.md section 2, "sidebar"):\n  ${problems.join('\n  ')}`,
  );
}
