# 1058. A Mermaid diagram is drawn when the site is built, as an SVG in the page

- **Status:** Accepted (amended by 1059)
- **Date:** 2027-01-01
- **Deciders:** NCode Group
- **Amends:** 1000

## Context

A page's code block in the `mermaid` language names a language the code blocks highlight, so the build accepts it
and publishes its text as code ([#227](https://github.com/NCodeGroup/docs/issues/227)). GitHub draws the same block
as a diagram, so an author sees a diagram in a pull request that the site's reader never sees. A diagram can be
drawn where the site is built or in the reader's browser.

The `mermaid` package draws a diagram to SVG in Node.js, with no browser and no DOM, and measures its text with
tables of its own typeface's widths (its `README.md`, read 2027-01-01), or with a table of another font's widths
that its `mermaid font-table` command makes from the font's file and `render` takes as `fontTables` (its
`mermaid font-table --help`, read 2027-01-01). Its SVG names its typeface and its colours as CSS custom properties,
`--mermaid-*`, with its config's typeface and its theme's colours as their fallbacks, and the error it raises for a
diagram it cannot read gives the line of the diagram it stopped at.

## Decision

The build draws each `mermaid` code block as an SVG written into the page, with the `mermaid` package that
`package.json` pins: `src/diagrams/mermaid.mjs` is a Sätteri hast plugin that puts a figure in the block's place
before Expressive Code sees it.

1. A diagram Mermaid cannot read stops the build, with a message that names the page's file and the line Mermaid
   stopped at, as a sample the build cannot place does
   ([ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md)).
2. Its text is set in the brand's sans-serif, Instrument Sans, as the page's is: the build makes a table of its
   widths from the brand's font file with `mermaid font-table` and hands it to Mermaid, so the text fits the boxes
   drawn for it, and `src/styles/theme.css` sets `--mermaid-fontFamily` to the brand's sans-serif.
3. Its colours are the brand's: `src/styles/theme.css` sets each `--mermaid-*` property a diagram reads to a colour
   role of the brand, so the diagram follows the page's light or dark theme. Mermaid's base theme reads every
   colour of a sequence diagram and a flowchart from those properties; a series Mermaid draws from a palette of its
   own, such as a timeline's sections, keeps that palette, each fill with its own ink.
4. It is as wide as Mermaid draws it, or as the content column, down to three quarters of its width; a wider one
   scrolls sideways inside its figure, marked `data-scrolls`, as a code block does, so the layout check passes it
   and the page never scrolls sideways
   ([ADR-1053](1053-the-layout-check-loads-a-second-phone-and-fails-a-page-that-scrolls-sideways.md)).
5. Its text alternative is the author's `accTitle` and `accDescr`, which Mermaid writes as the SVG's title and
   description. Without them the SVG is named "Diagram" and described by the diagram's own text, which a `details`
   element under it holds for anyone to open.

This record amends [ADR-1000](1000-library-sites-are-built-with-astro-starlight-core-only.md), which builds library
sites with Astro Starlight's core only: `mermaid` joins the direct dependencies its item 1 lists, because it meets
its item 4, the rule for a package the site is built with: every page of every site may hold a diagram, and drawing
one takes a layout engine, not a few lines of this repository's code.

## Options considered

- **Drawing in the reader's browser**, with Mermaid's script on each page that holds a diagram. Rejected: every
  reader downloads the library, the page moves as the diagram takes the place of its text, a reader without script
  sees the text, and a diagram Mermaid cannot read shows the reader an error instead of stopping the build.
- **Drawing when the site is built, in a headless browser**, as tools that measure text with a browser's DOM do.
  Rejected: every site's build would need a browser where it is built, and the `mermaid` package draws without
  one.
- **Drawing when the site is built, in Node.js.** Chosen: no script ships, the page does not move, and a broken
  diagram stops the build.

## Consequences

- A page writes a diagram as a `mermaid` code block, as on GitHub, and `CONTRACT.md` section 6 says how.
- The diagram types a page can write are the ones the pinned `mermaid` package draws. An update of the package can
  change how a diagram is drawn, which CI's build of each listed site shows
  ([ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md)).
- A diagram's widths come from the font file the brand vendors, so an update of the brand's font changes them with
  it. A character outside the Latin subset that file holds is measured as the mean width of its a to z.
- `site.yml` installs Mermaid's packages with the other production packages.

## References

- [#227](https://github.com/NCodeGroup/docs/issues/227): the issue.
- `src/diagrams/mermaid.mjs`, `src/styles/theme.css`, and `CONTRACT.md` sections 6 and 8.
- [ADR-1000](1000-library-sites-are-built-with-astro-starlight-core-only.md): Library sites are built with Astro
  Starlight core only.
- [ADR-1002](1002-a-page-includes-a-compiled-sample-by-its-key-when-the-site-is-built.md): A page includes a
  compiled sample by its key when the site is built.
- [ADR-1053](1053-the-layout-check-loads-a-second-phone-and-fails-a-page-that-scrolls-sideways.md): The layout check
  loads a second phone and fails a page that scrolls sideways.
- [ADR-1028](1028-ci-builds-every-listed-site-with-a-pull-requests-toolchain.md): CI builds every listed site with
  a pull request's toolchain.
