# NCode.FixtureProduct

A stand-in for a product's repository, for the documentation toolchain's own build and tests. Its site is laid out on
the product master page, `"kind": "product"` in `docs/site/site.config.json`, with three sections, Start here, Server
and Clients, each a top-level group of its navigation: Server holds a nested group, and Clients a folder of pages and
a link to another site. It has no samples, no components and no `package.json`. `test/product.test.mjs` builds it,
checks it in a browser and breaks copies of it.
