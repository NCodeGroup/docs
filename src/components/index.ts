// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// What a page imports from '@ncodegroup/docs/components': Starlight's components, and the ones every
// NCode site shares, with the text helpers `inline` and `sitePath` that a site's own drawings use. A library's own
// components come from '@site/components/<file>'.
export {
  Aside,
  Badge,
  Card,
  CardGrid,
  Code,
  FileTree,
  Icon,
  LinkButton,
  LinkCard,
  Steps,
  TabItem,
  Tabs,
} from '@astrojs/starlight/components';
export { default as ApiMap } from './ApiMap.astro';
export { default as Badges } from './Badges.astro';
export { default as Braces } from './Braces.astro';
export { default as Pitfalls } from './Pitfalls.astro';
export { default as Readout } from './Readout.astro';
export { default as Situations } from './Situations.astro';
export { default as Status } from './Status.astro';
export { inline, sitePath } from './text';
