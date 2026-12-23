// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The pages of a library's API reference, worked out from its reference model (schema/api-reference.schema.json,
// ADR-1041): which pages there are, at which address (ADR-1042), and what stands on each, in the order the brand's
// guidelines give (ADR-1045). It reads no file and knows no markup, so astro.config.mjs, the page's route and the tests
// use the same functions: src/reference/model.mjs reads the model, src/reference/markup.mjs writes a name or a
// sentence as HTML, and src/components/reference/ draws the parts.

/** The folder of the reference's pages, from the site's root, as a page's slug starts. */
export const REFERENCE_FOLDER = 'reference/api';
/** The address of the reference's index, from the site's root. */
export const REFERENCE_PATH = `/${REFERENCE_FOLDER}/`;
/**
 * The attribute that marks a namespace's entry in the navigation, whose label may wrap (ADR-1052). A stylesheet can't
 * import it, so src/styles/reference.css repeats it, and test/reference-pages.test.mjs holds that copy to this one.
 */
export const WRAPS_ATTRIBUTE = 'data-wraps';

/** The sections of a namespace's page: each heading, and the kinds of type under it. */
const TYPE_SECTIONS = [
  { title: 'Classes', kinds: ['class', 'record'] },
  { title: 'Structs', kinds: ['struct', 'record struct'] },
  { title: 'Interfaces', kinds: ['interface'] },
  { title: 'Enums', kinds: ['enum'] },
  { title: 'Delegates', kinds: ['delegate'] },
];

/** The sections of a type's members: each heading, and the kind of member under it. */
const MEMBER_SECTIONS = [
  { title: 'Constructors', kind: 'constructor' },
  { title: 'Fields', kind: 'field' },
  { title: 'Properties', kind: 'property' },
  { title: 'Indexers', kind: 'indexer' },
  { title: 'Methods', kind: 'method' },
  { title: 'Events', kind: 'event' },
  { title: 'Operators', kind: 'operator' },
];

/** The words of a parameter's modifier that a call writes, so a member's name shows them; `this` or `params` it doesn't. */
const CALLED_WITH = new Set(['ref', 'out', 'in', 'readonly']);

/** The parts of a line joined, as text. */
export const textOf = (line) => line.map((part) => part.text).join('');

/** A name as an anchor: its letters and digits in lowercase, each run of anything else one hyphen. */
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

/** Gives each text an anchor of its own on one page: a second one with the same letters ends in `-2`. */
function anchors() {
  const taken = new Set();
  return (text) => {
    const wanted = slug(text);
    let id = wanted;
    for (let number = 2; taken.has(id); number++) id = `${wanted}-${number}`;
    taken.add(id);
    return id;
  };
}

/** By name, ignoring case, then as written, so the order is the same on every machine. */
const byText = (textOfEntry) => (a, b) => {
  const [left, right] = [textOfEntry(a), textOfEntry(b)];
  const [lowerLeft, lowerRight] = [left.toLowerCase(), right.toLowerCase()];
  if (lowerLeft !== lowerRight) return lowerLeft < lowerRight ? -1 : 1;
  return left < right ? -1 : left > right ? 1 : 0;
};

const generics = (entry) =>
  entry.typeParameters ? `<${entry.typeParameters.map((parameter) => parameter.name).join(', ')}>` : '';

/** The types a call gives an entry, with the modifiers it writes: `int, out Span<byte>`. */
const parameterTypes = (parameters = []) =>
  parameters
    .map(({ modifier = '', type }) =>
      [...modifier.split(' ').filter((word) => CALLED_WITH.has(word)), textOf(type)].join(' '),
    )
    .join(', ');

/** A member as C# calls it: `Rent(int, out Span<byte>)`, `this[int]`, `Length`. */
export function memberName(member) {
  const types = parameterTypes(member.parameters);
  if (member.kind === 'indexer') return `${member.name}[${types}]`;
  if (['constructor', 'method', 'operator'].includes(member.kind)) return `${member.name}${generics(member)}(${types})`;
  return member.name;
}

/** The text a member's anchor is made from: an operator's symbol has no letters, so its documentation ID names it. */
const anchorText = (member) =>
  member.kind === 'operator'
    ? `operator ${/\.op_(\w+)/.exec(member.id)?.[1] ?? member.name} ${parameterTypes(member.parameters)}`
    : memberName(member);

/** Overloads together, where the first of them stands, in the order of their parameter count. */
function overloadsTogether(members) {
  const groups = new Map();
  for (const member of members) {
    const key = `${member.kind} ${member.name}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(member);
  }
  return [...groups.values()].flatMap((group) =>
    group.toSorted((a, b) => (a.parameters?.length ?? 0) - (b.parameters?.length ?? 0)),
  );
}

/**
 * The documentation ID of the type a line names, such as `Span<byte>?`'s `T:System.Span`1`, or undefined for an
 * array, a pointer, a tuple and a type parameter. A nested type's line names its containing types first.
 */
export function namedType(line) {
  let depth = 0;
  let id;
  for (const part of line) {
    if (part.kind === 'text') {
      for (const character of part.text) {
        if (depth === 0 && '[*('.includes(character)) return undefined;
        if ('<('.includes(character)) depth++;
        if ('>)'.includes(character)) depth--;
      }
    } else if (depth === 0) id = part.id;
  }
  return id;
}

/** The page's address in its namespace: a type's documentation ID without its namespace, as ADR-1042 writes a name. */
const addressOf = (name) => name.toLowerCase().replace(/[.`]/g, '-');

/**
 * The reference as its pages show it.
 * @param {object} model A model `readReference` (src/reference/model.mjs) has checked.
 * @returns {{ pages: object[], types: Map<string, object>, members: Map<string, string>, navigation: object }} `pages`
 *   holds the index, then each namespace with its types, each page with its `kind`, `path`, `name`, `sections` and
 *   `anchors`; `types` finds a type's page by its documentation ID, and `members` the address of a member, its type's
 *   page and its anchor there; `navigation` is the group the sidebar gets.
 * @throws {Error} When two entries get one address, naming both.
 */
export function referencePages(model) {
  const namespaces = new Map();
  const types = new Map();
  for (const { name: packageName, project, namespaces: held } of model.packages) {
    for (const namespace of held) {
      if (!namespaces.has(namespace.name)) {
        namespaces.set(namespace.name, {
          kind: 'namespace',
          name: namespace.name === '' ? 'Global namespace' : namespace.name,
          global: namespace.name === '',
          path: `${REFERENCE_PATH}${addressOf(namespace.name) || 'global'}/`,
          packages: [],
          types: [],
        });
      }
      const page = namespaces.get(namespace.name);
      page.packages.push({ name: packageName, project });
      for (const type of namespace.types) {
        const start = namespace.name === '' ? 'T:' : `T:${namespace.name}.`;
        const entry = {
          kind: 'type',
          type,
          namespace: page,
          packageName,
          path: `${page.path}${addressOf(type.id.slice(start.length))}/`,
        };
        page.types.push(entry);
        types.set(type.id, entry);
      }
    }
  }
  const index = { kind: 'index', name: 'API reference', path: REFERENCE_PATH };
  const ordered = [...namespaces.values()].sort(byText((page) => page.name));
  for (const page of types.values()) page.name = typeName(page, types);
  for (const page of ordered) page.types.sort(byText((type) => type.name));

  const pages = [index, ...ordered.flatMap((page) => [page, ...page.types])];
  checkAddresses(pages);

  index.sections = model.packages.map((entry) => ({
    ...entry,
    title: entry.name,
    namespaces: entry.namespaces
      .map(({ name, types: held }) => ({ page: namespaces.get(name), count: held.length }))
      .sort(byText(({ page }) => page.name)),
  }));
  const givePackageId = anchors();
  for (const section of index.sections) section.id = givePackageId(section.title);
  for (const page of ordered) {
    page.sections = TYPE_SECTIONS.map(({ title, kinds }) => ({
      id: slug(title),
      title,
      types: page.types.filter(({ type }) => kinds.includes(type.kind)),
    })).filter((section) => section.types.length > 0);
  }
  for (const page of types.values()) describeType(page, types);
  for (const page of types.values()) addExtensions(page);
  for (const page of pages) page.anchors = anchorsOf(page);
  const members = memberAddresses(types);

  const navigation = { label: 'API', items: [{ label: 'Overview', link: index.path }, ...namespaceEntries(ordered)] };
  return { pages, types, members, navigation };
}

/**
 * The navigation's entry for each namespace. A library can't give one a shorter label, so a namespace under another of
 * the reference's is labelled with the rest of its name after the outermost one's, whose entry stands above it, and a
 * label still too long for the rail wraps after a dot: `WRAPS_ATTRIBUTE` hands both to src/styles/reference.css and
 * the layout check, and `title` holds the whole name (ADR-1052).
 */
function namespaceEntries(namespaces) {
  return namespaces.map(({ name, path }) => {
    const outermost = namespaces.find((other) => name.startsWith(`${other.name}.`));
    const label = outermost ? name.slice(outermost.name.length + 1) : name;
    // Starlight writes a label as text, so a line may break at a zero-width space, not at a <wbr>.
    return { label: label.replaceAll('.', '.\u200b'), link: path, attrs: { title: name, [WRAPS_ATTRIBUTE]: true } };
  });
}

/** The address of each member by its documentation ID, an extension block's members and an enum's values among them. */
function memberAddresses(types) {
  const addresses = new Map();
  for (const { path, sections } of types.values()) {
    for (const { members = [] } of sections) {
      for (const { member, id } of members) addresses.set(member.id, `${path}#${id}`);
    }
  }
  return addresses;
}

/** A type's name with its containing types and its type parameters: `Vault<T>.Lease`. */
function typeName({ type }, types) {
  const container = types.get(type.containingType);
  return `${container ? `${typeName(container, types)}.` : ''}${type.name}${generics(type)}`;
}

/** Two entries that get one address would be one page, so the build stops and names both (ADR-1042). */
function checkAddresses(pages) {
  const taken = new Map();
  const described = (page) => (page.kind === 'type' ? page.type.id : `the namespace ${page.name}`);
  for (const page of pages) {
    const other = taken.get(page.path);
    if (other)
      throw new Error(
        `The API reference gives one address, ${page.path}, to ${described(other)} and to ${described(page)}: rename one of them, since an address ignores case (ADR-1042).`,
      );
    taken.set(page.path, page);
  }
}

/** What stands on a type's page, section by section, each section and each member with its anchor. */
function describeType(page, types) {
  const { type } = page;
  const giveId = anchors();
  const sections = [];
  const add = (title, part, content = {}) => sections.push({ id: giveId(title), title, part, ...content });

  add('Declaration', 'declaration');
  if (type.typeParameters) add('Type parameters', 'typeParameters');
  if (type.documentation.remarks) add('Remarks', 'remarks');
  if (type.documentation.examples) add(type.documentation.examples.length > 1 ? 'Examples' : 'Example', 'examples');
  if (type.kind === 'enum') {
    if (type.members) add('Values', 'values', { members: type.members });
  } else {
    for (const { title, kind } of MEMBER_SECTIONS) {
      const members = (type.members ?? []).filter((member) => member.kind === kind);
      if (members.length > 0) add(title, 'members', { members: overloadsTogether(members) });
    }
  }
  for (const block of type.extensions ?? []) {
    add(`Extensions for ${textOf(block.receiver.type)}`, 'extensionBlock', {
      block,
      receiver: types.get(namedType(block.receiver.type)),
      members: overloadsTogether(block.members),
    });
  }
  const declaredForIt = declaredExtensions(type.id, types);
  if (declaredForIt.length > 0) add('Extensions', 'extensions', { entries: declaredForIt });
  if (seeAlso(type.documentation).length > 0) add('See also', 'seeAlso');

  // The sections took their anchors first, so a member named as one of them is the one that gets a number.
  for (const section of sections) {
    section.members = section.members?.map((member) => ({
      member,
      name: memberName(member),
      id: giveId(anchorText(member)),
    }));
  }
  page.sections = sections;
}

/** The members other types declare for a type: in extension blocks, and as methods whose first parameter is `this`. */
function declaredExtensions(id, types) {
  const found = [];
  for (const page of types.values()) {
    for (const block of page.type.extensions ?? []) {
      if (namedType(block.receiver.type) !== id) continue;
      for (const member of block.members) found.push({ page, member });
    }
    for (const member of page.type.members ?? []) {
      const [first] = member.parameters ?? [];
      if (first?.modifier?.split(' ').includes('this') && namedType(first.type) === id) found.push({ page, member });
    }
  }
  return found;
}

/** Points each extension a type's page lists at the member's section, once every page has its anchors. */
function addExtensions(page) {
  for (const section of page.sections) {
    if (section.part !== 'extensions') continue;
    section.entries = section.entries
      .map(({ page: from, member }) => {
        const held = from.sections.flatMap(({ members = [] }) => members).find((entry) => entry.member === member);
        return { from, member, name: held.name, path: `${from.path}#${held.id}` };
      })
      .sort(byText((entry) => `${entry.name} ${entry.from.name}`));
  }
}

const fromSiteRoot = (href) => href?.startsWith('/') ?? false;

/** The pages of the site that explain an entry: each `<seealso href="/…/"/>` of its documentation (ADR-1042). */
export const guides = (documentation) => (documentation.seealso ?? []).filter(({ href }) => fromSiteRoot(href));

/** The rest of an entry's `<seealso>`s: a symbol, or a page elsewhere. */
export const seeAlso = (documentation) => (documentation.seealso ?? []).filter(({ href }) => !fromSiteRoot(href));

/** Each anchor of a page, which a link to it may name. */
function anchorsOf(page) {
  return new Set([
    '_top',
    ...page.sections.flatMap(({ id, members = [] }) => [id, ...members.map((member) => member.id)]),
  ]);
}
