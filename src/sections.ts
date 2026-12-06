// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// A product's sections: the top-level groups of its navigation. The site bar names them, and the navigation shows the
// entries of the one being read.
import type { StarlightRouteData } from '@astrojs/starlight/route-data';

type Entry = StarlightRouteData['sidebar'][number];
export interface Section {
  label: string;
  href: string | undefined;
  current: boolean;
  entries: Entry[];
}

const firstLink = (entries: Entry[]): string | undefined => {
  for (const entry of entries) {
    const href = entry.type === 'link' ? entry.href : firstLink(entry.entries);
    if (href) return href;
  }
  return undefined;
};
const holdsCurrent = (entries: Entry[]): boolean =>
  entries.some((entry) => (entry.type === 'link' ? entry.isCurrent : holdsCurrent(entry.entries)));

/** The sections of a navigation: each top-level group, where its first page is, and whether the current page is in it. */
export function sections(sidebar: Entry[]): Section[] {
  return sidebar.flatMap((entry) =>
    entry.type === 'group'
      ? [
          {
            label: entry.label,
            href: firstLink(entry.entries),
            current: holdsCurrent(entry.entries),
            entries: entry.entries,
          },
        ]
      : [],
  );
}
