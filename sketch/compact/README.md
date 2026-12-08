# Sketch: the compact frame

A sketch for review, made on 2026-12-08 after the calm style was live. It never merges: build the real work from
[DESIGN.md](DESIGN.md).

- [DESIGN.md](DESIGN.md): the decisions, every measure, the changes to the brand, the toolchain and the sites, and
  what was verified.
- [images/](images/): the live site beside the reference at 1878 px, the reference at four widths, and NCode.Buffers.
- [reference/](reference/): the changes as patches, each made on the commit DESIGN.md names.
  - `brand/scale.patch`: NCode Brand's long-form scale and Starlight's measures.
  - `toolchain/toolchain.patch` and `toolchain/theme.css`: the theme, the two component overrides and the listing's
    line height.
  - `sites/<site>.patch`: the four sites' components without the tokens the brand retired.
- [first/](first/): the two sketches the maintainer saw before the reference, a block appended to the live theme
  (`override.css`), then the index as a rail (`rail.css`), with their pictures.

A patch is a reference, not the change: the branch it was made on moves, and the stories say what else each change
needs, such as tests, records and a changelog entry.
