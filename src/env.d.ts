// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

declare module 'virtual:ncode-docs/site' {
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
  };
}
