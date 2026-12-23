// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A product's sections are the top-level groups of its navigation. The site bar names them, and the
// navigation shows the one being read, so both components work out the sections from Starlight's route
// sidebar in one place.
import type { StarlightRouteData } from '@astrojs/starlight/route-data';
import { siteAbsolute } from './links/base-links.mjs';

// The key under which Starlight's `SidebarRestorePoint` (`@astrojs/starlight/components/SidebarRestorePoint.astro`,
// Starlight 0.43.3) keeps its running group index in `Astro.locals`. It is a private key of Starlight's, named here
// once; the saved-state index test in test/product.test.mjs fails when a Starlight release changes it.
export const groupIndexKey = Symbol.for('starlight-sidebar-group-index');

type Entry = StarlightRouteData['sidebar'][number];

export interface Section {
  label: string;
  /** The first page of the section, which the site bar links; undefined when the section holds none. */
  href: string | undefined;
  /** Whether the page being read is in the section, at any depth. */
  current: boolean;
  entries: Entry[];
}

// A site-absolute link is a page of the site, as `checkSections` in src/product.mjs reads site.config.json; an
// external URL is not a place to land.
function firstPage(entries: Entry[]): string | undefined {
  for (const entry of entries) {
    if (entry.type === 'link') {
      if (siteAbsolute(entry.href)) return entry.href;
    } else {
      const href = firstPage(entry.entries);
      if (href) return href;
    }
  }
  return undefined;
}

function holdsCurrent(entries: Entry[]): boolean {
  return entries.some((entry) => (entry.type === 'link' ? entry.isCurrent : holdsCurrent(entry.entries)));
}

/** The groups in the entries, at any depth: each group counts itself and the groups inside it. */
export function countGroups(entries: Entry[]): number {
  return entries.reduce((total, entry) => total + (entry.type === 'group' ? 1 + countGroups(entry.entries) : 0), 0);
}

/**
 * The number of groups, at any depth, that Starlight's own sidebar renders before the section's entries: each
 * top-level group before the section counts itself and its nested groups, and the section's own group counts 1.
 */
export function groupsBefore(sidebar: Entry[], section: Section): number {
  let count = 0;
  for (const entry of sidebar) {
    if (entry.type === 'group' && entry.entries === section.entries) return count + 1;
    count += entry.type === 'group' ? 1 + countGroups(entry.entries) : 0;
  }
  return count;
}

export function sections(sidebar: Entry[]): Section[] {
  return sidebar.flatMap((entry) =>
    entry.type === 'group'
      ? [
          {
            label: entry.label,
            href: firstPage(entry.entries),
            current: holdsCurrent(entry.entries),
            entries: entry.entries,
          },
        ]
      : [],
  );
}
