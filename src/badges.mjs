// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The package's badges: one list that Badges.astro draws and the build checks the built landing page against
// (ADR-1025), so every NCode site shows the same badges in the same order.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openingTags } from './links/built-links.mjs';

/** The services whose images are badges. */
export const BADGE_HOSTS = new Set(['img.shields.io', 'api.scorecard.dev', 'codecov.io', 'www.bestpractices.dev']);
/** A GitHub Actions workflow's status badge, which lives on the repository's own host. */
const WORKFLOW_BADGE = /\/actions\/workflows\/[^/]+\/badge\.svg$/;
/**
 * An address with a host, written with http:, https: or protocol-relative; any other address is the site's own, or a
 * data: image, and no badge.
 */
const ABSOLUTE = /^(?:https?:)?\/\//i;
/** Resolves a protocol-relative address to its host; an address with a scheme ignores it. */
const RESOLVE_BASE = 'https://localhost/';
/** What an attribute value written by Astro escapes. */
const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };

/**
 * @param {{ id: string, project: string, workflow: string, coverage: boolean, bestPractices?: string } | undefined} pkg
 *   The site's package, its defaults filled in.
 * @param {{ url: string, branch: string }} repository The site's repository, a GitHub one with LICENSE.txt at its root.
 * @returns {{ alt: string, src: string, href: string }[]} The badges in the order they are drawn; none without a package.
 */
export function badges(pkg, repository) {
  if (pkg === undefined) return [];
  const slug = new URL(repository.url).pathname.slice(1);
  const { branch } = repository;
  const page = `https://www.nuget.org/packages/${pkg.id}`;
  return [
    { alt: 'NuGet version', src: `https://img.shields.io/nuget/v/${pkg.id}?logo=nuget`, href: `${page}/` },
    { alt: 'NuGet downloads', src: `https://img.shields.io/nuget/dt/${pkg.id}?logo=nuget`, href: `${page}/` },
    {
      alt: 'CI',
      src: `${repository.url}/actions/workflows/${pkg.workflow}/badge.svg?branch=${encodeURIComponent(branch)}`,
      href: `${repository.url}/actions/workflows/${pkg.workflow}?query=${encodeURIComponent(`branch:${branch}`)}`,
    },
    ...(pkg.coverage
      ? [
          {
            alt: 'Coverage',
            src: `https://codecov.io/gh/${slug}/branch/${branch}/graph/badge.svg`,
            href: `https://codecov.io/gh/${slug}`,
          },
        ]
      : []),
    {
      alt: 'Target framework',
      src:
        `https://img.shields.io/badge/dynamic/xml?url=${encodeURIComponent(`https://raw.githubusercontent.com/${slug}/${branch}/${pkg.project}`)}` +
        `&query=${encodeURIComponent('//TargetFramework | //TargetFrameworks')}&label=target&logo=dotnet`,
      href: `${page}#supportedframeworks-body-tab`,
    },
    {
      alt: 'OpenSSF Scorecard',
      src: `https://api.scorecard.dev/projects/github.com/${slug}/badge`,
      href: `https://scorecard.dev/viewer/?uri=github.com/${slug}`,
    },
    ...(pkg.bestPractices
      ? [
          {
            alt: 'OpenSSF Best Practices',
            src: `https://www.bestpractices.dev/projects/${pkg.bestPractices}/badge`,
            href: `https://www.bestpractices.dev/projects/${pkg.bestPractices}`,
          },
        ]
      : []),
    {
      alt: 'License',
      src: `https://img.shields.io/github/license/${slug}`,
      href: `${repository.url}/blob/${branch}/LICENSE.txt`,
    },
  ];
}

/**
 * An Astro integration: fails the build when the built landing page shows a badge image that <Badges /> does not
 * draw, or an image whose address has a host that cannot be read. It reads the built HTML, since a site's own
 * component can draw an image too.
 * @param {{ page: string, allowed: string[] }} options The landing page as its author knows it, and the image
 *   sources <Badges /> draws.
 */
export function checkBadgeImages({ page, allowed }) {
  return {
    name: 'ncode-check-badge-images',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const file = join(fileURLToPath(dir), 'index.html');
        // A draft landing page is not built.
        if (!existsSync(file)) return;
        const drawn = new Set(allowed);
        const stray = [];
        const unreadable = [];
        for (const { name, attributes } of openingTags(readFileSync(file, 'utf8'))) {
          if (name !== 'img') continue;
          const raw = attributes.find(([attribute]) => attribute.toLowerCase() === 'src')?.[1];
          if (raw === undefined) continue;
          // One pass: a chain of replaces would decode "&amp;lt;" twice.
          const src = raw.replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity]);
          if (!ABSOLUTE.test(src)) continue;
          if (!URL.canParse(src, RESOLVE_BASE)) {
            unreadable.push(src);
            continue;
          }
          const url = new URL(src, RESOLVE_BASE);
          if (!BADGE_HOSTS.has(url.host) && !WORKFLOW_BADGE.test(url.pathname)) continue;
          if (!drawn.has(src)) stray.push(src);
        }
        const problems = [];
        if (stray.length > 0) {
          problems.push(
            `${page} shows ${stray.length === 1 ? 'a badge image' : `${stray.length} badge images`} outside <Badges />:\n  ${stray.join('\n  ')}\n` +
              'The landing page shows the package\'s badges once, in one row: <Badges /> under "## In the package" draws them from package and repository in site.config.json.',
          );
        }
        if (unreadable.length > 0) {
          problems.push(
            `${page} shows ${unreadable.length === 1 ? 'an image whose address' : `${unreadable.length} images whose addresses`} cannot be read, so the build cannot tell whether it is a badge:\n  ${unreadable.join('\n  ')}\n` +
              "Write each image's address whole, with its scheme and host.",
          );
        }
        if (problems.length > 0) throw new Error(problems.join('\n'));
      },
    },
  };
}
