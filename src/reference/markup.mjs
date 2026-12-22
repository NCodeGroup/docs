// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The names, declarations and sentences of the API reference as HTML, for the classes of the brand's
// css/reference.css (ADR-1045). They are strings, not components, because white space counts in them: a declaration
// is code, and a type stands against the punctuation of its sentence.
import { escapeHtml } from '../html.mjs';
import { breakWords, LONGEST } from '../word-breaks.mjs';
import { textOf } from './pages.mjs';

/** The class of each kind of part in a declaration, a listing's own; what has none is the listing's text. */
const PART_CLASSES = { keyword: 'tk-k', name: 'tk-t', literal: 'tk-n' };

/** The .NET type each keyword of C# names, so `int` links the page `Int32` has. */
const KEYWORD_TYPES = {
  bool: 'Boolean',
  byte: 'Byte',
  char: 'Char',
  decimal: 'Decimal',
  double: 'Double',
  float: 'Single',
  int: 'Int32',
  long: 'Int64',
  nint: 'IntPtr',
  nuint: 'UIntPtr',
  object: 'Object',
  sbyte: 'SByte',
  short: 'Int16',
  string: 'String',
  uint: 'UInt32',
  ulong: 'UInt64',
  ushort: 'UInt16',
};

/**
 * Where a word of a long name starts: after a `.`, `_`, `:`, `-` or `/` that follows a letter or digit, after an opening
 * bracket, where a lowercase letter or a digit meets a capital, and before the capital that starts a word after an
 * acronym. One capital alone is no acronym, so the `I` of `IConfiguration` stays with its name.
 */
const WORD_START =
  /(?<=[\p{L}\p{N}][._:/-]+)(?=[^\s._:/-])|(?<=[(<[])(?=[\p{L}\p{N}])|(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu}{2})(?=\p{Lu}\p{Ll})/u;

/**
 * Text as HTML that fits a narrow column: a run of it with no space in it, longer than a column has to be, gets a
 * `<wbr>` between its words. To a browser `AddKeyProvider(IConfiguration)` is one word, which it runs past the column
 * or breaks at any letter. A run of `whole` characters or fewer stays whole, so a table never squeezes a short name
 * (ADR-1052).
 * @param {string} text
 * @param {number} [whole]
 * @returns {string}
 */
export const breakableHtml = (text, whole = LONGEST) =>
  text
    .split(/(?<=\s)(?=\S)/)
    .map((run) => (run.trimEnd().length > whole ? breakWords(run, WORD_START) : [run]).map(escapeHtml).join('<wbr>'))
    .join('');

/** The first words of a value's description that start it in lowercase once it follows its type and a colon. */
const SENTENCE_START = /^(?:A|An|The|Whether|How|What|When|Where|Which)\b/;

/** Whether a sentence holds a link already, inside which another cannot stand. */
const hasLink = (nodes) =>
  nodes.some((node) => node.kind === 'link' || node.kind === 'see' || (node.content && hasLink(node.content)));

/**
 * The words of a link, where each reference and each link is its own words, or its name in code or its address when
 * it has no words: one link cannot hold another.
 */
const unlinked = (nodes) =>
  nodes.flatMap((node) => {
    if (node.kind === 'see') return node.content ? unlinked(node.content) : { kind: 'code', text: node.target.name };
    if (node.kind === 'link') return node.content ? unlinked(node.content) : { kind: 'text', text: node.href };
    return node.content ? { ...node, content: unlinked(node.content) } : node;
  });

/**
 * The page of a .NET type on learn.microsoft.com, by its documentation ID, or undefined for a type of another library.
 * @param {string} id
 */
export const dotnetPage = (id) =>
  /^T:System\./.test(id)
    ? `https://learn.microsoft.com/dotnet/api/${id.slice('T:'.length).toLowerCase().replaceAll('`', '-')}`
    : undefined;

/**
 * @param {object} site
 * @param {(id: string) => string | undefined} site.entryPage The address of a type's page in the reference, or of a
 *   member on its type's page, with the base path, by its documentation ID.
 * @param {(id: string) => string | undefined} site.learnPage The address on learn.microsoft.com of a .NET type or
 *   member the model names, by its documentation ID: the model's `links`.
 * @param {(link: { href: string, text: string | undefined, whole: boolean }) => string} site.link A link's markup: its
 *   `text` is markup already and undefined when its author gave none, and `whole` says that it is all its paragraph
 *   holds.
 */
export function referenceMarkup({ entryPage, learnPage, link }) {
  /**
   * The page of what a documentation ID names, as an attribute's value, or undefined without one: a type's page in the
   * reference, a member's anchor on its type's page, a page the model's `links` gives, or, for any other type of the
   * `System` namespace, such as the one a C# keyword names, the page its name forms.
   */
  const pageOf = (id) => {
    const page = id && (entryPage(id) ?? learnPage(id) ?? dotnetPage(id));
    return page && escapeHtml(page);
  };

  /** One line of a declaration, each type it names a link to its page. */
  const declarationLine = (line) =>
    line
      .map((part) => {
        const name = PART_CLASSES[part.kind]
          ? `<span class="${PART_CLASSES[part.kind]}">${escapeHtml(part.text)}</span>`
          : escapeHtml(part.text);
        const page = pageOf(part.id);
        return page ? `<a href="${page}">${name}</a>` : name;
      })
      .join('');

  /** A type in a table or a sentence: one link when it names one page, else a link for each name that has one. */
  const type = (line) => {
    const linked = line.map((part) => ({ ...part, page: pageOf(part.id) }));
    if (!linked.some(({ page }) => page)) {
      const [keyword, ...rest] = linked.filter(({ kind, text }) => kind === 'keyword' && KEYWORD_TYPES[text]);
      if (keyword && rest.length === 0) keyword.page = pageOf(`T:System.${KEYWORD_TYPES[keyword.text]}`);
    }
    const pages = linked.filter(({ page }) => page);
    const name = textOf(line);
    if (pages.length === 0) return `<code>${breakableHtml(name)}</code>`;
    if (pages.length === 1) return `<a href="${pages[0].page}">${breakableHtml(name)}</a>`;
    // The names stand against each other, so a long type may also break after the bracket or the dot between two.
    const long = name.split(/\s/).some((run) => run.length > LONGEST);
    return linked
      .map(({ page, text }) => {
        if (page) return `<a href="${page}">${breakableHtml(text)}</a>`;
        return `${breakableHtml(text)}${long && /[(<[.]$/.test(text) ? '<wbr>' : ''}`;
      })
      .join('');
  };

  const inline = (node, whole) => {
    switch (node.kind) {
      case 'text':
        return breakableHtml(node.text);
      case 'code':
      case 'keyword':
        return `<code>${breakableHtml(node.text)}</code>`;
      case 'paramref':
      case 'typeparamref':
        return `<code>${breakableHtml(node.name)}</code>`;
      case 'strong':
        return `<strong>${inlines(node.content)}</strong>`;
      case 'emphasis':
        return `<em>${inlines(node.content)}</em>`;
      case 'break':
        return '<br>';
      case 'link':
        return link({ href: node.href, text: node.content && inlines(unlinked(node.content)), whole });
      case 'see':
        return node.content ? words(node.target, node.content) : symbol(node.target);
      default:
        throw new Error(`The API reference draws no ${node.kind} in a sentence.`);
    }
  };
  const inlines = (nodes) => nodes.map((node) => inline(node, nodes.length === 1)).join('');
  /** The words an author gave a reference, in a link to the page of what it names when it has one. */
  const words = ({ id }, content) => {
    const page = pageOf(id);
    const text = inlines(content);
    return page && !hasLink(content) ? `<a href="${page}">${text}</a>` : text;
  };
  /**
   * What a reference names: its name as C# writes it, in code, and a link to its page when it has one. `whole` is
   * `breakableHtml`'s.
   */
  const symbol = ({ id, name }, whole) => {
    const page = pageOf(id);
    const code = `<code>${breakableHtml(name, whole)}</code>`;
    return page ? `<a href="${page}">${code}</a>` : code;
  };

  /** What a `<seealso>` names: its own words, a symbol, or a page's address. */
  const seeAlso = ({ target, href, content }) =>
    href === undefined
      ? content
        ? words(target, content)
        : symbol(target)
      : link({ href, text: content && inlines(unlinked(content)), whole: true });

  /** The sentence of a value: its type, then what its documentation says first. */
  const result = ({ type: line, documentation }) => {
    const [first] = documentation ?? [];
    if (first?.kind !== 'paragraph') return type(line);
    const [start, ...rest] = first.content;
    const lowered =
      start.kind === 'text' && SENTENCE_START.test(start.text)
        ? { ...start, text: start.text[0].toLowerCase() + start.text.slice(1) }
        : start;
    return `${type(line)}: ${inlines([lowered, ...rest])}`;
  };

  return { declarationLine, type, inlines, symbol, seeAlso, result };
}

/**
 * The markers of an obsolete or experimental entry, after its name: each a word, since a colour never says a state
 * alone.
 */
export const marks = ({ obsolete, experimental }) =>
  (obsolete ? ' <span class="refmark refmark--obsolete">Obsolete</span>' : '') +
  (experimental ? ' <span class="refmark refmark--experimental">Experimental</span>' : '');

/** What a marker means for code that uses the entry, as paragraphs of documentation. */
export function meaning({ obsolete, experimental }) {
  const text = (words) => ({ kind: 'text', text: words });
  const paragraphs = [];
  if (obsolete) {
    const effect = obsolete.error ? "doesn't compile" : 'gets a warning';
    paragraphs.push([
      text(`It is obsolete, and code that uses it ${effect}${obsolete.message ? `: ${obsolete.message}` : '.'}`),
    ]);
  }
  if (experimental) {
    paragraphs.push([
      text('It is experimental, and code that uses it gets the diagnostic '),
      { kind: 'code', text: experimental.diagnosticId },
      text(` until it suppresses it${experimental.message ? `: ${experimental.message}` : '.'}`),
    ]);
  }
  return paragraphs.map((content) => ({ kind: 'paragraph', content }));
}

/** The sentence that says what the members of an extension block are called on: a value, the type itself, or either. */
export function calledOn({ receiver, members }) {
  const name = textOf(receiver.type);
  const code = `<code>${breakableHtml(name)}</code>`;
  if (!receiver.name) return `Each member below is called on the type ${code}.`;
  const onType = members.some((member) => member.static || member.kind === 'operator');
  return `Each member below is called on ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${code}${onType ? ', or on the type for a static member' : ''}.`;
}

/** The words for an entry's kind after its name: "static class", "property". */
export const kindOf = (entry) => `${entry.static && entry.kind !== 'operator' ? 'static ' : ''}${entry.kind}`;

/** A paragraph's words with no markup, for a page's description. */
export const plainText = (nodes) =>
  nodes
    .map((node) => {
      if (node.kind === 'break') return ' ';
      return (
        node.text ?? node.name ?? (node.content ? plainText(node.content) : node.target ? node.target.name : node.href)
      );
    })
    .join('');
