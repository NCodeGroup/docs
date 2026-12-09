// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// @ts-check
// Code blocks are quiet listings: the brand's code surface with a hairline, in the page's own theme, light or dark.
// Expressive Code reads this file by itself, here and for the <Code> component, because a grammar and a theme are
// objects an Astro config cannot carry.
import code from './vendor/brand/syntax/instrument-code.json' with { type: 'json' };
import { defineEcConfig } from '@astrojs/starlight/expressive-code';
import csharp from 'shiki/langs/csharp.mjs';
import { withExtensionBlocks } from './src/highlighting/csharp-extension-blocks.mjs';

// The syntax theme is the brand's, vendored: each of its colours is a token of vendor/brand/tokens/tokens.css,
// written as a CSS variable, and so is each colour of the frame below. Expressive Code passes a colour through to
// the page as it is, so the brand's stylesheet decides it, and a brand release recolours every code block with no
// change here. The theme names the code-* roles as CSS variables, so one theme serves both page themes. The
// contrast correction is off below because it needs colours it can compute with, and the brand's gate holds each
// code-* ink at 4.5 to 1 on code-surface.
const token = (name) => `var(--nc-color-${name})`;

export default defineEcConfig({
  themes: [code],
  // One theme for both modes, so there is nothing for Starlight's theme switch to choose between,
  // and the frame takes its colours from the overrides below, not from Starlight's page colours.
  useStarlightDarkModeSwitch: false,
  useStarlightUiThemeColors: false,
  minSyntaxHighlightingColorContrast: 0,
  useThemedScrollbars: false,
  shiki: {
    // Shiki's bundled C# grammar has no rule for C# 14 extension blocks, and neither does its
    // upstream: this adds one. The patched grammar also answers to `cs` and `c#`.
    langs: withExtensionBlocks(csharp),
  },
  styleOverrides: {
    borderRadius: 'var(--nc-radius-panel)',
    borderWidth: 'var(--nc-border-hair)',
    borderColor: token('code-border'),
    codeBackground: token('code-surface'),
    codeForeground: token('code-text'),
    codeFontFamily: 'var(--nc-font-mono)',
    codeFontSize: 'var(--sl-text-code)',
    // The line height of the brand's code role, written out: the role is a font shorthand, which cannot hand its
    // line height to Expressive Code. test/vendor.test.mjs fails when the two differ.
    codeLineHeight: '1.6154',
    codePaddingBlock: '1.125rem',
    codePaddingInline: '1.375rem',
    codeSelectionBackground: token('code-mark'),
    uiFontFamily: 'var(--nc-font-mono)',
    uiFontSize: 'var(--sl-text-2xs)',
    uiSelectionBackground: token('code-mark'),
    uiSelectionForeground: token('code-name'),
    focusBorder: token('focus'),
    scrollbarThumbColor: token('code-border'),
    scrollbarThumbHoverColor: token('code-text'),
    frames: {
      shadowColor: 'transparent',
      frameBoxShadowCssValue: 'none',
      editorBackground: token('code-surface'),
      editorTabBarBackground: token('code-surface'),
      editorTabBarBorderColor: 'transparent',
      editorTabBarBorderBottomColor: token('code-border'),
      editorActiveTabBackground: 'transparent',
      editorActiveTabForeground: token('code-name'),
      editorActiveTabBorderColor: 'transparent',
      editorActiveTabIndicatorTopColor: 'transparent',
      editorActiveTabIndicatorBottomColor: 'transparent',
      editorTabBorderRadius: '0px',
      terminalBackground: token('code-surface'),
      terminalTitlebarBackground: token('code-surface'),
      terminalTitlebarForeground: token('text-muted'),
      terminalTitlebarBorderBottomColor: token('code-border'),
      terminalTitlebarDotsOpacity: '0',
      inlineButtonBackground: token('code-name'),
      inlineButtonForeground: token('code-text'),
      inlineButtonBorder: 'transparent',
      tooltipSuccessBackground: token('primary'),
      tooltipSuccessForeground: token('on-primary'),
    },
    textMarkers: {
      lineMarkerAccentWidth: '3px',
      lineMarkerAccentMargin: '0px',
      markBackground: token('code-mark'),
      markBorderColor: token('code-keyword'),
      // An inserted or deleted line takes the success or danger colour's wash and mark.
      insBackground: token('success-subtle'),
      insBorderColor: token('success-mark'),
      delBackground: token('danger-subtle'),
      delBorderColor: token('danger-mark'),
    },
  },
});
