// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

declare namespace App {
  interface Locals {
    /**
     * Set by src/pages/reference.astro for a page of the API reference: the components of its head and of its rail,
     * and the page.
     */
    ncodeReference?: {
      Head: typeof import('./components/reference/Head.astro').default;
      Rail: typeof import('./components/reference/Rail.astro').default;
      page: { kind: 'index' | 'namespace' | 'type'; path: string; name: string };
    };
  }
}

/** Only a site with an API reference has this module (src/integration.mjs), and only the reference's pages read it. */
declare module 'virtual:ncode-docs/reference' {
  /** The reference model, as schema/api-reference.schema.json describes it and src/reference/model.mjs checks it. */
  export const model: { version: number; packages: object[] };
  /** The commit the site is built from, which source links name; without one they name the branch. */
  export const commit: string | undefined;
}

declare module 'virtual:ncode-docs/site' {
  /** One entry of the site's API map, as src/api-map.mjs checks it: the optional keys are all there or all absent. */
  interface ApiMapEntry {
    id: string;
    group: string;
    type: string;
    member: string | null;
    signatures: string[];
    summary: string;
    page: string;
    constraint?: string | null;
    throws?: string | null;
    source?: { label: string; href: string };
  }

  /** The settings of the library the build is for: astro.config.mjs builds them, and src/integration.mjs adds the mount. */
  export const site: {
    title: string;
    /** The site's description: the landing page's line when its hero has no tagline. */
    description: string;
    product: string;
    mark: 'ncode' | 'ncode-identity';
    /** The master page: a library shows its whole navigation, a product one section of it at a time. */
    kind: 'library' | 'product';
    /** The package the site documents, its defaults filled in by src/library.mjs; undefined without one. */
    package?: { id: string; project: string; workflow: string; coverage: boolean; bestPractices?: string };
    version?: string;
    repository: { url: string; branch: string };
    social: { label: string; href: string }[];
    contentPath: string;
    /** The library's folder, which holds docs/decisions/: `inline` reads a decision record's title there (ADR-1036). */
    root: string;
    /** The library's own 404 page, 404.mdx or 404.md, when it has one (src/library.mjs). */
    notFoundPage?: string;
    /**
     * The folder Starlight reads pages from, as a page's filePath starts: src/content/docs/ of the run's folder
     * (src/runs.mjs).
     */
    mount: string;
    editLinks: boolean;
    lastUpdated: boolean;
    lastUpdatedByFile: Record<string, number>;
    /**
     * The site's API map for <ApiMap /> (src/api-map.mjs): its data file as its author knows it, and the checked map,
     * absent when the site has no data file. `columns` lists the optional keys the entries carry.
     */
    apiMap: {
      file: string;
      map?: {
        groups: { id: string; title: string }[];
        entries: ApiMapEntry[];
        columns: ('constraint' | 'throws' | 'source')[];
      };
    };
  };
}
