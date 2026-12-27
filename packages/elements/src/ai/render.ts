/**
 * Draws an AI answer: Markdown and catalogue components become Prismora elements and plain HTML elements.
 *
 * Everything is built with `createElement` and text nodes from checked data. No HTML string from the answer ever
 * reaches the page, an attribute is only ever one the catalogue names, and addresses pass `safeUrl` first.
 * The document is touched only inside these functions, so the module can be imported on a server.
 */
import { type UiNode, type UiType } from './catalog';
// Its tag's type (the HTMLElementTagNameMap entry), for an app that type-checks this module alone; nothing at run time.
import type {} from '../components/code-block';
import { msg as translate } from '../messages';
import { isRecord } from '../utils/validate';
import { type UiLimits, allowedUrl, checkUi, isOpen } from './check';
import { type MdBlock, type MdInline, failed, inlineText, parseInline, parseMarkdown } from './markdown';
import { parsePartial } from './partial';

/** What a button, a suggestion or a form of an answer reports. */
export interface UiActionDetail {
  /** The action's name, as the app declared it to the model (`reply` for a suggestion). */
  action: string;
  /** The data the model attached to the action. */
  params?: Record<string, unknown> | undefined;
  /** A form's values by field name. */
  values?: Record<string, unknown> | undefined;
  /** The text of the button or suggestion, or of the form's send button. */
  label: string;
  /** A sentence to send to the model as the next user message. */
  text: string;
}

export interface UiRenderOptions extends UiLimits {
  /** Called with the tag of every custom element used, so it can be loaded (`pm-ai-response` imports it). */
  need?: ((tag: string) => void) | undefined;
  /** Heading level of a `#` heading in Markdown (default 3: an answer sits under the page's own headings). */
  headingLevel?: number | undefined;
  /** Elements drawn before, by position and the JSON of their component: one that is unchanged is used again instead of rebuilt. */
  reuse?: Map<string, HTMLElement> | undefined;
  /** Filled with what this drawing built, to pass as `reuse` next time. */
  built?: Map<string, HTMLElement> | undefined;
  /** What was left out of the answer and why is added here: a component, a prop, an address, a part that could not be drawn. */
  problems?: string[] | undefined;
}

type Attr = string | number | boolean | undefined | null;
type Attrs = Record<string, Attr>;

// A checked component's props have the kinds its catalogue entry declares (`checkUi`); these read them as such.
const attr = (v: unknown): Attr => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : undefined);
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const records = (v: unknown) => list(v).filter(isRecord);
/** The text fields of an item (a list row, a step, an option). */
const texts = (r: Record<string, unknown>): Record<string, string | undefined> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, str(v)]));
type Kid = Node | string | undefined | null | false;

/**
 * What was left out of a part, with that of the components in it. A component keeps its own list for as long as it is
 * used, so what is found in it later (an element that fails as it draws itself) is in every drawing that has it.
 */
export type Notes = (string | Notes)[];
export const noted = (notes: Notes): string[] => notes.flatMap((note) => (typeof note === 'string' ? note : noted(note)));
/** The list of each component that was drawn. */
const NOTES = new WeakMap<Element, Notes>();

interface Stored { action: string; params?: Record<string, unknown> | undefined; label: string }
const ACTIONS = new WeakMap<Element, Stored>();

/**
 * What the name of every field starts with in the page. A form has its fields as properties under their names, and
 * these come before its own: a field called `submit` or `parentElement` would take the place of what the form needs.
 * No property of a form starts like this. What the form reports has the names the answer gave.
 */
const FIELD = 'ui.';
const fieldName = (name: unknown) => (typeof name === 'string' && name ? `${FIELD}${name}` : undefined);
const ownName = (name: string | null) => (name?.startsWith(FIELD) ? name.slice(FIELD.length) : name ?? '');

/** Elements that failed to draw themselves, with the text that is shown in their place. */
const FAILED = new WeakMap<Element, HTMLElement>();

/** What stands in the page for an element that was drawn: itself, or its text when it failed. */
export const standing = (el: HTMLElement): HTMLElement => FAILED.get(el) ?? el;
/** What is shown when an element fails. The last drawing of an element that grows is the one that answers for it. */
const WATCHED = new WeakMap<Element, { source: string | UiNode }>();

/** The attributes an element was drawn with. What a reader, the app or the element itself changed since then is theirs. */
const DRAWN = new WeakMap<Element, Attrs>();
const given = (value: Attr) => value !== undefined && value !== null && value !== false;
const write = (el: Element, name: string, value: Attr) => {
  if (given(value)) el.setAttribute(name, value === true ? '' : String(value)); else el.removeAttribute(name);
};
/** What can grow in place: the page's own elements, and those of ours that leave their children to the page. */
const GROWS = /^(?:[a-z]+\d?|pm-(?:accordion|accordion-item|alert|button|card|code-block|tab|tab-panel|tabs))$/;
/** Two parts of one kind are the same part, drawn when less and when more of it had arrived. */
const kind = (node: Node): string => {
  const drawn = node instanceof Element ? DRAWN.get(node) : undefined;
  return `${node.nodeName} ${drawn?.['data-ui'] ?? ''} ${drawn?.['role'] ?? ''}`;
};

/** The built-in checks plus the page's own origin: an address of another site opens in a new tab. */
const isExternal = (url: string) => /^https?:/i.test(url) && (typeof location === 'undefined' || !url.startsWith(`${location.origin}/`));


const LANGS: Record<string, string> = {
  js: 'js', jsx: 'js', ts: 'js', tsx: 'js', mjs: 'js', cjs: 'js', javascript: 'js', typescript: 'js',
  html: 'markup', xml: 'markup', svg: 'markup', vue: 'markup', svelte: 'markup', markup: 'markup',
  css: 'css', scss: 'css', less: 'css',
  sh: 'shell', bash: 'shell', zsh: 'shell', shell: 'shell', console: 'shell', terminal: 'shell',
  json: 'json', jsonc: 'json', json5: 'json', text: 'text', txt: 'text', plaintext: 'text',
};

// Inline Markdown is checked while drawing, so a change to its policy must invalidate cached nodes.
const policies = new WeakMap<Map<string, HTMLElement>, Pick<UiRenderOptions, 'images' | 'allowUrl' | 'headingLevel'>>();
class Renderer {
  private blockIndex = 0;
  private readonly reuse?: Map<string, HTMLElement> | undefined;
  constructor(readonly o: UiRenderOptions, readonly insideUi = false, readonly host: Element = document.documentElement, private notes: Notes = []) {
    const { images, allowUrl, headingLevel, built, reuse } = o;
    const previous = reuse && policies.get(reuse);
    if (previous && previous.images === images && previous.allowUrl === allowUrl && previous.headingLevel === headingLevel) this.reuse = reuse;
    if (built) policies.set(built, { images, allowUrl, headingLevel });
  }

  h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...kids: Kid[]): HTMLElementTagNameMap[K];
  h(tag: string, attrs?: Attrs, ...kids: Kid[]): HTMLElement;
  h(tag: string, attrs: Attrs = {}, ...kids: Kid[]): HTMLElement {
    const el = document.createElement(tag);
    if (tag.startsWith('pm-')) this.o.need?.(tag);
    for (const [name, value] of Object.entries(attrs)) if (given(value)) write(el, name, value);
    DRAWN.set(el, attrs);
    el.append(...kids.filter((k): k is Node | string => k !== undefined && k !== null && k !== false));
    return el;
  }
  /** Adds to what was left out: of the component that is drawn now, or of `notes`. */
  note(problem: string, notes = this.notes): void {
    notes.push(problem);
    this.o.problems?.push(problem);
  }
  /** An address in Markdown. (Those of components were checked, and reported, by `checkUi`.) */
  url(value: string, kind: 'link' | 'image' = 'link'): string | undefined {
    const url = allowedUrl(value, kind, this.o);
    if (!url) this.note(`markdown: ${kind} address not allowed`);
    return url;
  }

  /** What cannot be drawn is shown as it was written, in its own place: one bad part never hides the rest of an answer. */
  plain(source: string | UiNode, error: unknown, notes?: Notes): HTMLElement {
    this.note(`could not be drawn: ${error instanceof Error ? error.message : String(error)}`, notes);
    failed(error);
    return this.h('p', { class: 'pm-ai-plain' }, typeof source === 'string' ? source : JSON.stringify(source));
  }
  /** The same for an element that fails when it draws itself: a moment later, or once its module has loaded. */
  watch(el: HTMLElement, source: string | UiNode, notes = this.notes): HTMLElement {
    const watched = { source };
    WATCHED.set(el, watched);
    // Without a loader an element that is not defined may never be: nothing waits for it.
    if (el.localName.startsWith('pm-') && (this.o.need || customElements.get(el.localName))) {
      customElements.whenDefined(el.localName).then(() => ('updateComplete' in el ? el.updateComplete : undefined)).catch((error: unknown) => {
        if (WATCHED.get(el) !== watched) return;
        const text = this.plain(source, error, notes);
        FAILED.set(el, text);
        el.replaceWith(text);
      });
    }
    return el;
  }

  /* ---- Markdown ---- */

  inline(nodes: MdInline[]): Node[] {
    return nodes.map((n): Node => {
      if (typeof n === 'string') return document.createTextNode(n);
      switch (n.t) {
        case 'b': return this.h('strong', {}, ...this.inline(n.c));
        case 'i': return this.h('em', {}, ...this.inline(n.c));
        case 's': return this.h('del', {}, ...this.inline(n.c));
        case 'code': return this.h('code', {}, n.text);
        case 'br': return this.h('br');
        case 'a': {
          const href = this.url(n.href);
          if (!href) return this.h('span', {}, ...this.inline(n.c));
          return this.h('a', { href, ...(isExternal(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, ...this.inline(n.c));
        }
        case 'img': {
          const src = this.url(n.src, 'image');
          return src ? this.h('img', { src, alt: n.alt, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }) : document.createTextNode(n.alt);
        }
      }
    });
  }
  text(source: string): Node[] { return this.inline(parseInline(source)); }

  /** A code block. Models name any language; the highlighter knows six, and the others are shown as text under their own name. */
  code(text: string, lang = '', label?: string): HTMLElement {
    const name = lang.toLowerCase();
    const known = Object.hasOwn(LANGS, name) ? LANGS[name] : undefined;
    const el = this.h('pm-code-block', { language: known ?? (name ? 'text' : undefined), label: label ?? (known || !name ? undefined : lang) });
    el.code = text;
    return el;
  }

  /** A top-level block, or its source when it cannot be drawn. */
  whole(b: MdBlock): HTMLElement { try { return this.block(b); } catch (error) { return this.plain('text' in b ? b.text : b.raw ?? '', error); } }

  /** In a drawing that is there to be compared with the last one: what stands for each element that is used again, and the key of each new one. */
  private places?: Map<HTMLElement, HTMLElement>;
  private readonly keys = new Map<HTMLElement, string>();
  private kept = new Set<Node>();

  /** A block in the place of `was`, which was drawn when less of it had arrived. */
  grown(b: MdBlock, was: HTMLElement): HTMLElement {
    const old = standing(was);
    const places = new Map<HTMLElement, HTMLElement>();
    this.places = places;
    const fresh = this.whole(b);
    this.kept = new Set(places.values());
    if (this.grow(old, fresh, places) === old) return old;
    old.replaceWith(fresh);
    return fresh;
  }
  /**
   * Changes `old` into what `fresh` is, and gives back what is to stand there. What both have stays the same node: the
   * field somebody types in, the words they selected, the section they opened. Only what is new is put in.
   */
  private grow(old: Node | undefined, fresh: Node, places: Map<HTMLElement, HTMLElement>): Node {
    if (!(old instanceof HTMLElement && fresh instanceof HTMLElement && kind(old) === kind(fresh) && GROWS.test(old.localName) && !('sent' in old.dataset))) {
      // What is used again goes to its place in the new part.
      for (const [place, el] of places) {
        if (place === fresh) return el;
        if (fresh.contains(place)) place.replaceWith(el);
      }
      return fresh;
    }
    const [was, now] = [DRAWN.get(old) ?? {}, DRAWN.get(fresh) ?? {}];
    for (const name of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[name] !== now[name]) write(old, name, now[name]);
    DRAWN.set(old, now);
    if (old.localName === 'pm-code-block' && 'code' in fresh) Object.assign(old, { code: fresh.code });
    const [action, watched, key, notes] = [ACTIONS.get(fresh), WATCHED.get(fresh), this.keys.get(fresh), NOTES.get(fresh)];
    if (action) ACTIONS.set(old, action); else ACTIONS.delete(old);
    if (notes) NOTES.set(old, notes);
    if (watched) this.watch(old, watched.source, notes);
    // The next drawing finds it as what this one built.
    if (key) this.o.built?.set(key, old);

    const before = [...old.childNodes];
    let from = 0;
    const after = Array.from(fresh.childNodes, (kid): Node => {
      const same = kind(kid);
      let twin: Node | undefined;
      for (let at = from; !twin && at < before.length; at++) {
        const node = before[at];
        if (node && !this.kept.has(node) && kind(node) === same) [twin, from] = [node, at + 1];
      }
      if (!(twin instanceof Text && kid instanceof Text)) return this.grow(twin, kid, places);
      const [a, b] = [twin.data, kid.data];
      let n = 0;
      while (n < a.length && a[n] === b[n]) n++;
      // Only its end is written: a selection in what stays is not touched.
      if (a !== b) twin.replaceData(n, a.length - n, b.slice(n));
      return twin;
    });
    // What goes leaves first. What stays is not moved then: an element that is moved loses the focus.
    const stays = new Set(after);
    for (const node of before) if (!stays.has(node)) node.remove();
    let next = old.firstChild;
    for (const node of after) if (node === next) next = next.nextSibling; else old.insertBefore(node, next);
    return old;
  }

  block(b: MdBlock): HTMLElement {
    switch (b.t) {
      case 'p': return this.h('p', {}, ...this.inline(b.c));
      case 'h': return this.h(`h${Math.max(1, Math.min(6, b.level + Math.trunc(this.o.headingLevel || 3) - 1))}`, {}, ...this.inline(b.c));
      case 'hr': return this.h('hr');
      case 'code': return this.watch(this.code(b.text, b.lang), b.text);
      // Nested fences inside a component stay text. They cannot start a second tree outside the block's limits.
      case 'ui': return this.insideUi ? this.code(b.text, 'json') : this.uiBlock(b.text, b.open);
      case 'list': {
        const list = this.h(b.ordered ? 'ol' : 'ul', { start: b.ordered && b.start !== 1 ? b.start : undefined, class: b.items.some((i) => i.task !== undefined) ? 'pm-ai-tasks' : undefined });
        for (const item of b.items) {
          const first = item.blocks[0];
          const only = item.blocks.length === 1 && first?.t === 'p' ? first : undefined;
          const li = this.h('li', {}, item.task !== undefined && this.h('input', { type: 'checkbox', disabled: true, checked: item.task, 'aria-label': translate(this.host, item.task ? 'Done' : 'To do') }));
          li.append(...(only ? this.inline(only.c) : item.blocks.map((x, n) => (n === 0 && x.t === 'p' ? this.h('span', {}, ...this.inline(x.c)) : this.block(x)))));
          list.append(li);
        }
        return list;
      }
      case 'quote': {
        if (!b.note) return this.h('blockquote', {}, ...b.blocks.map((x) => this.block(x)));
        const tone = { note: 'info', tip: 'success', important: 'accent', warning: 'warning', caution: 'danger' }[b.note];
        return this.h('pm-alert', { tone, heading: b.note.charAt(0).toUpperCase() + b.note.slice(1) }, this.h('div', { class: 'pm-stack pm-gap-2' }, ...b.blocks.map((x) => this.block(x))));
      }
      case 'table': {
        const align = (n: number) => ({ start: undefined, center: 'pm-text-center', end: 'pm-text-end' }[b.align[n] ?? 'start']);
        const head = this.h('tr', {}, ...b.head.map((c, n) => this.h('th', { scope: 'col', class: align(n) }, ...this.inline(c))));
        // One empty cell fills a row that ends early: a wide head over many short rows stays a small table.
        const rows = b.rows.map((row) => this.h('tr', {}, ...row.map((c, n) => this.h('td', { class: align(n) }, ...this.inline(c))), row.length < b.head.length && this.h('td', { colspan: b.head.length - row.length })));
        // A keyboard reader can scroll a table that is wider than the answer.
        return this.h('div', { class: 'pm-scroll-x', tabindex: 0, role: 'group', 'aria-label': `${translate(this.host, 'Table')}: ${b.head.map(inlineText).join(', ')}` }, this.h('table', {}, this.h('thead', {}, head), this.h('tbody', {}, ...rows)));
      }
    }
  }
  markdown(source: string): Node[] { return parseMarkdown(source).map((b) => this.whole(b)); }

  /* ---- Components ---- */

  /** One ```ui block: its JSON (whole or still arriving) as components. */
  uiBlock(json: string, open = false): HTMLElement {
    const box = this.h('div', { class: 'pm-ai-ui' });
    const parsed = parsePartial(json);
    const check = checkUi(parsed.value ?? [], this.o);
    const block = this.blockIndex++;
    box.append(...check.nodes.map((n, i) => this.node(n, `${block}.${i}`)));
    if (open) box.append(this.h('div', { class: 'pm-ai-pending', role: 'status' }, this.h('span', { class: 'pm-visually-hidden' }, translate(this.host, 'Preparing'))));
    else {
      if (!parsed.done) check.problems.unshift('The JSON of this block is not complete.');
      for (const problem of check.problems) this.note(problem);
      // Whole JSON of which nothing could be drawn stays readable as source instead of disappearing.
      // JSON that was cut off (a stopped answer) is left out: half a block of source helps no reader.
      if (!check.nodes.length && parsed.done && json.trim()) box.append(this.block({ t: 'code', lang: 'json', text: json, open: false }));
    }
    return box;
  }

  kids(n: UiNode, path: string): Node[] { return (n.children ?? []).flatMap((kid, i) => (typeof kid === 'string' ? [this.h('p', {}, ...this.text(kid))] : [this.node(kid, `${path}.${i}`)])); }

  /** A checked component as an element; an unchanged one from the last drawing is used again. */
  node(n: UiNode, path: string): HTMLElement {
    // Identical inputs in separate forms must keep their own user-edited state.
    const { reuse } = this;
    const { built } = this.o;
    const key = isOpen(n) || (!reuse && !built) ? undefined : `${path}:${JSON.stringify(n)}`;
    const kept = key ? reuse?.get(key) : undefined;
    if (key && kept && reuse) {
      reuse.delete(key);
      built?.set(key, kept);
      const own = NOTES.get(kept) ?? [];
      this.notes.push(own);
      this.o.problems?.push(...noted(own));
      // If the parent changes in a later drawing, its unchanged children can still be reused.
      if (built && n.children?.length) {
        const prefix = `${path}.`;
        for (const [k, child] of reuse) if (k.startsWith(prefix)) built.set(k, child);
      }
      for (const el of [kept, ...kept.querySelectorAll('*')]) if (el.localName.startsWith('pm-')) this.o.need?.(el.localName);
      if (!this.places) return standing(kept);
      const place = document.createElement('template');
      this.places.set(place, standing(kept));
      return place;
    }
    const { notes } = this;
    const own: Notes = this.notes = [];
    notes.push(own);
    let el: HTMLElement;
    try { el = this.watch(this.build(n, path), n); } catch (error) { el = this.plain(n, error, own); }
    this.notes = notes;
    NOTES.set(el, own);
    el.dataset['ui'] = n.type;
    DRAWN.set(el, { ...DRAWN.get(el), 'data-ui': n.type });
    if (key) { this.o.built?.set(key, el); this.keys.set(el, key); }
    return el;
  }

  act(el: HTMLElement, action: unknown, params: unknown, label: string): HTMLElement {
    if (typeof action === 'string' && action) ACTIONS.set(el, { action, ...(isRecord(params) ? { params } : {}), label });
    return el;
  }

  build(n: UiNode, path: string): HTMLElement {
    // The props were checked against the catalogue (`checkUi`): each has the kind its component declares.
    const p = (key: string) => attr(n[key]);
    const gap = { xs: 'pm-gap-1', sm: 'pm-gap-2', md: 'pm-gap-4', lg: 'pm-gap-6' }[str(n['gap']) ?? ''] ?? '';
    const type: UiType = n.type;
    switch (type) {
      case 'stack': return this.h('div', { class: `pm-stack ${gap}`.trim() }, ...this.kids(n, path));
      case 'row': return this.h('div', { class: `pm-cluster ${gap} ${{ center: 'pm-justify-center', end: 'pm-justify-end', between: 'pm-justify-between' }[str(n['align']) ?? ''] ?? ''}`.replace(/\s+/g, ' ').trim() }, ...this.kids(n, path));
      case 'grid': return this.h('div', { class: 'pm-grid', 'data-fit': true, 'data-min': p('min') === 'md' ? undefined : p('min') }, ...this.kids(n, path));
      case 'card': return this.h('pm-card', { heading: p('heading'), description: p('description'), 'heading-level': 3 }, this.h('div', { class: 'pm-stack' }, ...this.kids(n, path)));
      case 'tabs': {
        const tabs = (n.children ?? []).filter((k): k is UiNode => typeof k !== 'string' && k.type === 'tab');
        return this.h('pm-tabs', { label: p('label') }, ...tabs.map((t) => this.h('pm-tab', {}, String(t['label']))), ...tabs.map((t, i) => this.h('pm-tab-panel', { 'data-ui': 'tab' }, this.h('div', { class: 'pm-stack' }, ...this.kids(t, `${path}.${i}`)))));
      }
      case 'tab': return this.h('div', { class: 'pm-stack' }, ...this.kids(n, path));
      case 'accordion': return this.h('pm-accordion', { single: p('single') }, ...this.kids(n, path));
      case 'section': return this.h('pm-accordion-item', { heading: p('heading'), open: p('open') }, this.h('div', { class: 'pm-stack' }, ...this.kids(n, path)));
      case 'divider': return this.h('pm-divider');

      case 'heading': {
        const level = Math.min(4, Math.max(2, Math.trunc(Number(p('level'))) || 2));
        return this.h(`h${level + 1}`, { class: `pm-heading ${level === 2 ? 'pm-text-lg' : level === 3 ? 'pm-text-md' : 'pm-text-sm'}` }, String(p('text')));
      }
      case 'text': return this.h('p', { class: `${{ sm: 'pm-text-sm', lg: 'pm-text-lg' }[str(n['size']) ?? ''] ?? ''} ${p('muted') ? 'pm-muted' : ''}`.trim() || undefined }, ...this.text(String(p('text'))));
      case 'markdown': return this.h('div', { class: 'pm-prose', 'data-size': 'sm' }, ...new Renderer(this.o, true, this.host, this.notes).markdown(String(p('text'))));
      case 'badge': return this.h('pm-badge', { tone: p('tone'), variant: p('variant') }, String(p('text')));
      case 'status': return this.h('pm-status', { tone: p('tone'), pulse: p('pulse') }, String(p('text')));
      case 'alert': return this.h('pm-alert', { tone: p('tone'), heading: p('heading') }, this.h('div', { class: 'pm-stack pm-gap-2' }, p('text') ? this.h('p', {}, ...this.text(String(p('text')))) : undefined, ...this.kids(n, path)));
      case 'code': return this.code(String(p('code')), str(n['language']), str(n['label']));

      case 'stat': return this.h('pm-stat', { label: p('label'), value: p('value'), delta: p('delta'), trend: p('trend'), description: p('description'), icon: p('icon') });
      case 'table': return Object.assign(this.h('pm-table', { label: p('label'), striped: p('striped') }), { columns: n['columns'], rows: n['rows'] });
      case 'chart': return Object.assign(this.h('pm-chart', { type: p('kind'), label: p('label'), stacked: p('stacked'), min: p('min'), max: p('max'), height: p('height'), 'value-prefix': p('valuePrefix'), 'value-suffix': p('valueSuffix') }),
        { labels: n['labels'], ...(n['series'] ? { series: n['series'] } : {}), ...(n['values'] ? { values: n['values'] } : {}) });
      case 'progress': return this.h('pm-progress', { label: p('label'), value: p('value'), max: p('max'), 'show-value': p('showValue'), variant: p('variant') });
      case 'rating': return this.h('pm-rating', { label: p('label'), value: p('value'), max: p('max'), name: fieldName(n['name']), readonly: !p('name') });
      case 'details': return this.h('pm-description-list', { layout: p('layout'), columns: p('columns'), divided: true },
        ...records(n['items']).map((i) => this.h('pm-description-item', { label: str(i['label']) }, ...this.text(str(i['value']) ?? ''))));
      case 'list': return this.h('pm-list', { label: p('label'), divided: p('divided') }, ...records(n['items']).map((r) => {
        const i = texts(r);
        const href = i['href'];
        const item = this.h('pm-list-item', { heading: i['heading'], description: i['description'], 'icon-start': i['icon'], href, target: href && isExternal(href) ? '_blank' : undefined, interactive: !href && !!i['action'] },
          i['end'] && this.h('span', { slot: 'end', class: 'pm-text-sm pm-muted' }, i['end']));
        return this.act(item, href ? undefined : r['action'], r['params'], i['heading'] ?? '');
      }));
      case 'steps': {
        const items = records(n['items']).map(texts);
        return this.h('pm-steps', { current: p('current'), orientation: p('orientation'), label: p('label') ?? translate(this.host, 'Steps') }, ...items.map((i) => this.h('pm-step', { label: i['label'], description: i['description'], status: i['status'] })));
      }
      case 'timeline': return this.h('pm-timeline', { label: p('label') }, ...records(n['items']).map(texts).map((i) =>
        this.h('pm-timeline-item', { heading: i['heading'], time: i['time'], icon: i['icon'] }, ...(i['text'] ? this.text(i['text']) : []))));
      case 'image': return this.h('figure', { class: 'pm-ai-figure' }, this.h('pm-image', { src: p('src'), alt: p('alt'), ratio: p('ratio') }), p('caption') ? this.h('figcaption', {}, String(p('caption'))) : undefined);
      case 'avatar': return this.h('pm-avatar', { name: p('name'), src: p('src'), size: p('size') });
      case 'result': return this.h('pm-result', { status: p('status'), heading: p('heading'), description: p('description'), 'heading-level': 3 }, ...this.kids(n, path));

      case 'button': {
        const href = str(n['href']);
        const button = this.h('pm-button', { variant: p('variant'), tone: p('tone'), size: p('size'), 'icon-start': p('icon'), href, target: href && isExternal(href) ? '_blank' : undefined }, String(p('label')));
        return this.act(button, href ? undefined : n['action'], n['params'], String(p('label')));
      }
      case 'suggestions': return this.h('div', { class: 'pm-cluster pm-gap-2', role: 'group', 'aria-label': translate(this.host, 'Suggested replies') },
        ...list(n['items']).filter((s): s is string => typeof s === 'string' && s !== '').map((s) => this.act(this.h('pm-button', { variant: 'outline', tone: 'neutral', size: 'sm' }, s), 'reply', undefined, s)));

      case 'form': {
        const label = String(p('submit') ?? translate(this.host, 'Send'));
        const form = this.h('form', { class: 'pm-stack' }, ...this.kids(n, path), this.h('div', { class: 'pm-cluster' }, this.h('pm-button', { type: 'submit' }, label)));
        // It is there to report its action. It never sends its fields to the page's own address, whoever listens.
        form.onsubmit = () => false;
        return this.act(form, n['action'], n['params'], label);
      }
      case 'input': return this.h('pm-input', { ...this.field(n), type: p('kind'), placeholder: p('placeholder'), value: p('value') });
      case 'textarea': return this.h('pm-textarea', { ...this.field(n), placeholder: p('placeholder'), value: p('value'), rows: p('rows') });
      case 'select': return Object.assign(this.h('pm-select', { ...this.field(n), placeholder: p('placeholder'), value: p('value') }), { options: n['options'] });
      case 'choice': return this.h('pm-radio-group', { ...this.field(n), value: p('value'), variant: p('layout') },
        ...records(n['options']).map(texts).map((o) => this.h('pm-radio', { value: o['value'], description: o['description'] }, o['label'] ?? o['value'])));
      case 'checkbox': case 'switch': return this.h(`pm-${type}`, { name: fieldName(n['name']), label: p('label'), hint: p('hint'), checked: p('checked') });
      case 'slider': return this.h('pm-slider', { ...this.field(n), min: p('min'), max: p('max'), step: p('step'), value: p('value'), unit: p('unit'), 'show-value': true });
      case 'date': return this.h('pm-date-picker', { ...this.field(n), value: p('value'), min: p('min'), max: p('max'), range: p('range') });
    }
  }
  field(n: UiNode): Attrs { return { name: fieldName(n['name']), label: str(n['label']), hint: str(n['hint']), required: n['required'] === true }; }
}

/** Markdown (with ```ui blocks) as elements. */
export function renderMarkdown(source: string, options: UiRenderOptions = {}): DocumentFragment {
  const out = document.createDocumentFragment();
  out.append(...new Renderer(options).markdown(source));
  return out;
}

/** One Markdown block as an element (the element uses it to redraw only what changed). */
export const renderBlock = (block: MdBlock, options: UiRenderOptions = {}): Node => new Renderer(options).whole(block);

/** For the element: a block in place of `was`, its drawing when less of it had arrived, or a new one. The words of ours are in the language of `host`, and `notes` gets what was left out. */
export const drawBlock = (block: MdBlock, options: UiRenderOptions, host: Element, notes: Notes, was?: HTMLElement): HTMLElement => {
  const renderer = new Renderer(options, false, host, notes);
  return was ? renderer.grown(block, was) : renderer.whole(block);
};

/**
 * Components as elements: what a model returned from the `show_ui` tool, or wrote in a ```ui block.
 * The input is checked first; what is not in the catalogue is left out and listed in `options.problems`.
 */
export function renderUi(ui: unknown, options: UiRenderOptions = {}): DocumentFragment {
  const check = checkUi(ui ?? [], options);
  options.problems?.push(...check.problems);
  const renderer = new Renderer(options);
  const out = document.createDocumentFragment();
  out.append(...check.nodes.map((n, i) => renderer.node(n, String(i))));
  return out;
}

/**
 * Report the actions used inside `root`: a button or list item with an action, a suggestion, or a sent form.
 * A form is checked first (required fields) and its values are collected by field name.
 * Returns the function that stops listening.
 */
export function watchActions(root: HTMLElement, report: (detail: UiActionDetail, source: HTMLElement) => void): () => void {
  const onClick = (e: Event) => {
    for (const target of e.composedPath()) {
      if (target === root) return;
      const stored = target instanceof HTMLElement && target.localName !== 'form' ? ACTIONS.get(target) : undefined;
      if (!stored || !(target instanceof HTMLElement)) continue;
      if (target.hasAttribute('disabled')) return;
      report({ action: stored.action, ...(stored.params ? { params: stored.params } : {}), label: stored.label, text: stored.label }, target);
      return;
    }
  };
  const onSubmit = (e: Event) => {
    const form = e.target;
    const stored = form instanceof HTMLFormElement ? ACTIONS.get(form) : undefined;
    if (!stored || !(form instanceof HTMLFormElement)) return;
    e.preventDefault();
    const values: Record<string, unknown> = Object.create(null);
    for (const [key, value] of new FormData(form)) {
      if (typeof value !== 'string') continue;
      const name = ownName(key);
      values[name] = Object.hasOwn(values, name) ? [values[name], value].flat() : value;
    }
    const nameOf = (el: Element) => ownName(el.getAttribute('name'));
    // A box that is not ticked is not in the form's data: say "false" instead of saying nothing. Numbers stay numbers.
    for (const box of form.querySelectorAll('pm-checkbox[name], pm-switch[name]')) values[nameOf(box)] = 'checked' in box && box.checked === true;
    for (const el of form.querySelectorAll('pm-slider[name], pm-rating[name], pm-input[type="number"][name]')) {
      const name = nameOf(el);
      if (typeof values[name] === 'string' && values[name] !== '' && Number.isFinite(Number(values[name]))) values[name] = Number(values[name]);
    }
    // In the order of the form, whatever kind of field reported the value.
    const order = [...form.querySelectorAll('[name]')].map(nameOf);
    const sorted = Object.fromEntries(Object.entries(values).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)));
    const lines = Object.entries(sorted).map(([name, value]) => `${name}: ${Array.isArray(value) ? value.join(', ') : String(value)}`);
    report({ action: stored.action, ...(stored.params ? { params: stored.params } : {}), values: sorted, label: stored.label, text: [stored.label, ...lines].join('\n') }, form);
  };
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  return () => { root.removeEventListener('click', onClick); root.removeEventListener('submit', onSubmit); };
}
