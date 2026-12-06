// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A product's sections are the top-level groups of its navigation. The site bar names them, and the
// navigation shows the one being read, so both components work out the sections from Starlight's route
// sidebar in one place.
import type { StarlightRouteData } from '@astrojs/starlight/route-data';

type Entry = StarlightRouteData['sidebar'][number];

export interface Section {
  label: string;
  /** The first page of the section, which the site bar links; undefined when the section holds none. */
  href: string | undefined;
  /** Whether the page being read is in the section, at any depth. */
  current: boolean;
  entries: Entry[];
}

// A link whose href starts with `/` is a page of the site; an external URL is not a place to land.
function firstPage(entries: Entry[]): string | undefined {
  for (const entry of entries) {
    if (entry.type === 'link') {
      if (entry.href.startsWith('/')) return entry.href;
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
