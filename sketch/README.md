# Sketch: the calm style and the two master pages

A sketch for review. It never merges: build the real work from [DESIGN.md](DESIGN.md).

- [DESIGN.md](DESIGN.md): the design, with every measure and rule.
- [images/](images/): before and after, the two master pages, and two whole pages.
- [examples/](examples/): the landing page and `site.config.json` of NCode.LiveCollections and NCode.Buffers as the
  sketch builds them. They are examples of the shape, not text to copy.
- `src/`, `ec.config.mjs`, `schema/` and `astro.config.mjs` on this branch: the sketch itself.

To build a site with it, from this branch: `pnpm install --frozen-lockfile`, replace the site's `docs/site/index.mdx`
and `site.config.json` with its files from `examples/`, then `pnpm run site build <library folder> --out <folder>`.
