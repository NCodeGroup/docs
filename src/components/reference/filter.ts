// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// The script of the API reference's filter (ADR-1056), which src/components/reference/Rail.astro loads on each page of
// the reference. It shows the filter, which stays hidden without it, and loads the filter's index when the field is
// first focused. As the reader types, the tree keeps only the types whose names match and a row for each member
// whose name matches, under its type, each in its branches, opened, with the match marked; when nothing matches, the
// tree is hidden and the note says what to do; clearing the field gives the tree back as it was. `/` focuses the
// field, and Escape cuts again a name that a hovered or focused row lets out, until the pointer or the focus leaves it
// or the pointer comes into a row.
import { filterNote, matchFilter } from '../../reference/tree.mjs';

interface Index {
  types: { name: string; path: string }[];
  members: { type: number; name: string; anchor: string }[];
}

const filter = document.querySelector<HTMLElement>('.ncode-rail .reffilter');
const tree = document.querySelector<HTMLElement>('.ncode-rail .reftree');

if (filter && tree) {
  const field = filter.querySelector<HTMLInputElement>('.reffilter__field')!;
  const clear = filter.querySelector<HTMLButtonElement>('.reffilter__clear')!;
  const note = filter.querySelector<HTMLElement>('.reffilter__note')!;
  const base = filter.dataset.base!;
  /** Each link of the tree, by the address it holds. */
  const links = new Map(
    [...tree.querySelectorAll<HTMLAnchorElement>('a.reftree__link')].map((link) => [link.getAttribute('href'), link]),
  );
  let index: Index | undefined;
  let loading = false;
  /** Whether each branch was open before the filter opened it, which clearing the filter gives back. */
  let before: Map<HTMLDetailsElement, boolean> | undefined;

  /** Marks the part of a label that matches. */
  const mark = (label: HTMLElement, start: number, length: number) => {
    const text = label.textContent ?? '';
    const match = document.createElement('mark');
    match.className = 'reftree__match';
    match.textContent = text.slice(start, start + length);
    label.replaceChildren(text.slice(0, start), match, text.slice(start + length));
  };

  /** Shows a row of the tree, and opens each branch that holds it. */
  const show = (row: HTMLElement) => {
    for (let at: HTMLElement | null = row; at && at !== tree; at = at.parentElement) {
      if (at instanceof HTMLLIElement) at.hidden = false;
      if (at instanceof HTMLDetailsElement) at.open = true;
    }
  };

  const apply = () => {
    for (const row of tree.querySelectorAll('li[data-member]')) row.remove();
    for (const match of tree.querySelectorAll('mark.reftree__match')) {
      const label = match.parentElement!;
      match.replaceWith(match.textContent ?? '');
      label.normalize();
    }
    const typed = field.value;
    if (typed.trim() === '') {
      for (const row of tree.querySelectorAll('li')) row.hidden = false;
      for (const [branch, open] of before ?? []) branch.open = open;
      before = undefined;
      tree.hidden = false;
      note.textContent = '';
      return;
    }
    if (!index) {
      load();
      return;
    }
    const { types, members } = index;
    before ??= new Map([...tree.querySelectorAll('details')].map((branch) => [branch, branch.open]));
    for (const row of tree.querySelectorAll('li')) row.hidden = true;
    const found = matchFilter(index, typed);
    const linkOf = (type: number) => links.get(`${base}${types[type].path.slice(1)}`);
    for (const { type, start } of found.types) {
      const link = linkOf(type);
      if (!link) continue;
      mark(link.querySelector<HTMLElement>('.reftree__label')!, start, found.length);
      show(link.parentElement!);
    }
    // A type's member rows stand under it, in the index's order.
    const last = new Map<HTMLElement, HTMLElement>();
    for (const { member, start } of found.members) {
      const { type, name, anchor } = members[member];
      const link = linkOf(type);
      if (!link) continue;
      const owner = link.parentElement!;
      const label = document.createElement('span');
      label.className = 'reftree__label';
      label.textContent = `${types[type].name}.${name}`;
      mark(label, types[type].name.length + 1 + start, found.length);
      const target = document.createElement('a');
      target.className = 'reftree__link';
      target.href = `${link.getAttribute('href')}#${anchor}`;
      target.append(label);
      const row = document.createElement('li');
      row.dataset.member = '';
      row.append(target);
      (last.get(owner) ?? owner).after(row);
      last.set(owner, row);
      show(owner);
    }
    tree.hidden = found.types.length + found.members.length === 0;
    note.textContent = filterNote(found, typed);
  };

  const load = () => {
    if (loading) return;
    loading = true;
    fetch(filter.dataset.index!)
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.json();
      })
      .then(
        (loaded: Index) => {
          index = loaded;
          apply();
        },
        // Only a failed load ends here: an error that apply() throws is its own, and the browser reports it as one.
        (error: unknown) => {
          loading = false;
          console.error("The filter's index did not load:", error);
          note.textContent = 'The filter could not load its index: type to try again.';
        },
      );
  };

  filter.hidden = false;
  field.addEventListener('focus', load);
  field.addEventListener('input', apply);
  clear.addEventListener('click', () => {
    field.value = '';
    apply();
    field.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    // In a phone's window the rail is a menu, and its field is out of reach until the menu opens.
    if (field.getClientRects().length === 0) return;
    event.preventDefault();
    field.focus();
  });
  // A row lets its whole name out while it is hovered or focused; Escape cuts it again until the reader leaves the row,
  // or until the pointer comes into a row: one that enters from outside the tree leaves no row on its way.
  const rowOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest('.reftree__row, .reftree__link') : null;
  const leave = (event: FocusEvent | PointerEvent) => {
    const row = rowOf(event.target);
    if (row && !(event.relatedTarget instanceof Node && row.contains(event.relatedTarget)))
      tree.classList.remove('reftree--cut');
  };
  // The document hears Escape, so it reaches a row the pointer is on while the focus is elsewhere.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const inTree = event.target instanceof Node && tree.contains(event.target);
    if (inTree || tree.querySelector('.reftree__row:hover, .reftree__link:hover')) tree.classList.add('reftree--cut');
  });
  tree.addEventListener('focusout', leave);
  tree.addEventListener('pointerout', leave);
  tree.addEventListener('pointerover', leave);
}
