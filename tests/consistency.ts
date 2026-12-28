/**
 * What the consistency suite measures: every visible part of a page, shadow roots included, sorted into the roles the
 * design system gives it (surface, control, inner control, chip, label, heading, arrow, icon, inline code, card), with the computed
 * value each role is allowed to have. `collect` runs in the page (it is passed to `page.evaluate`), so it holds no
 * reference to anything outside its own body.
 */

/** The selectors of each role. A part matches the first role whose selector it matches. */
export const ROLES = {
  /** Cards of every size, panels, overlays, code blocks, table wrappers and media frames: `--pm-radius-surface`. */
  surface: [
    '.pm-card', '.pm-surface', '.pm-accordion', '.pm-alert', '.pm-cta', '.pm-code', '.pm-dialog', '.pm-popover', '.pm-menu',
    '.pm-command', '.pm-table-wrap', '.pm-hero-media', '.pm-toast', '.pm-details', '.pm-listbox-popup', '.pm-nav-flyout',
    '.pm-dropzone', '.pm-empty-state[data-bordered]', '.pm-list[data-bordered]', '.pm-scheduler', '.pm-splitter', '.pm-image',
    '.pm-carousel-track', '.pm-compare', '.pm-bulk-bar', '.pm-consent', '.pm-tour-card', '.pm-dt-pop', '.pm-transfer-pane',
    '.pm-kanban-column', '.pm-kanban-card', '.pm-form-summary', '.pm-prose pre', '.pm-prose details',
  ].join(', '),
  /** Buttons, fields, triggers, pagination and list items, and the box of a group of them: `--pm-radius-control` or full. */
  control: [
    '.pm-button', '.pm-input', 'select.pm-select', '.pm-search-trigger', '.pm-toggle', '.pm-segmented', '.pm-tablist[data-variant="pills"]',
    '.pm-toolbar', '.pm-menubar', '.pm-page-btn', '.pm-nav-link', '.pm-option', '.pm-list-item', '.pm-skip-link', '.pm-shell-command',
    '.pm-collapsible-trigger', '.pm-site-nav a', '.pm-tree-row', '.pm-composer', '.pm-editor-box', '.pm-be', '.pm-signature',
    '.pm-menu [role="menuitem"]', '.pm-menu [role="menuitemcheckbox"]', '.pm-menu [role="menuitemradio"]',
  ].join(', '),
  /** A part inside a control's box (a segment, a pill tab, a toolbar button): the box's radius less the space around it, never under the chip radius. */
  inner: ['.pm-segment', '.pm-tablist[data-variant="pills"] [role="tab"]', '.pm-tablist[data-variant="pills"] pm-tab', '.pm-toolbar > .pm-button', '.pm-menubar > button'].join(', '),
  /** Keys, small tags, tooltips, inline code: `--pm-radius-chip`. Badges are pills by design. */
  chip: ['.pm-kbd', 'kbd', '.pm-tag', '.pm-tooltip', '.pm-stat-delta', '.pm-chart-tip', 'code:not(pre code, .pm-shell-command code)'].join(', '),
  /** The small headings of a nav, a footer column or a group of fields, and eyebrows: the label size. */
  label: '.pm-nav-heading, .pm-eyebrow, .pm-site-footer :is(h2, h3, h4), nav :is(h2, h3, h4), [role="navigation"] :is(h2, h3, h4)',
  heading: 'h1, h2, h3, h4, .pm-display, .pm-heading, .pm-page-title, .pm-card-title, .pm-section-title',
  /** The arrow of what opens (recipes.css): as large as the text beside it. */
  arrow: [
    '.pm-nav-chevron', '.pm-collapsible-chevron', '.pm-calendar-title > svg', '.pm-combobox-icon > svg', '.pm-dt-expand > svg',
    '.pm-dt-group-toggle > svg', '.pm-phone-country > svg', '.pm-toc-toggle > svg', '.pm-tree-toggle > svg',
  ].join(', '),
  icon: 'pm-icon, .pm-icon, svg[viewBox="0 0 24 24"]',
  tile: '.pm-feature-icon',
  code: 'code:not(pre code, .pm-shell-command code)',
  card: '.pm-card',
} as const;

export type Role = keyof typeof ROLES;

/** One part as measured. */
export interface Part {
  role: Role;
  /** A short selector that finds it: tag, id, the first classes, and the host it is inside. */
  where: string;
  /** Pixels: the largest corner (surfaces, controls, chips), the font size (headings, code), the icon's size. */
  value: number;
  /** Headings: the weight; inline code: its size over its parent's; inner parts: what their box allows. */
  extra?: number;
  /** Headings: h1…h4 or the class that styles it. */
  level?: string;
  /**
   * What the value may be, from the tokens where the part is (a section can be tuned on its own): radii, sizes,
   * paddings in pixels, the code ratio. A role that allows a round corner says so in the test.
   */
  allowed: number[];
  /** Headings and labels: the weight the token gives. */
  weight?: number;
}

/** The token values of the page, read from its root. */
export interface Tokens {
  surface: number;
  control: number;
  chip: number;
  headingWeight: number;
  icons: number[];
  tile: number;
  cardPad: number[];
  /** Heading sizes by role (`--pm-font-size-<role>`). */
  sizes: Record<'hero' | 'section' | 'title' | 'h2' | 'h3' | 'h4' | 'label', number>;
  /** The inline code size over its text's (`--pm-code-size`). */
  code: number;
}

/**
 * Measures the page. Runs in the browser: everything it needs is inside it. Parts inside an element marked
 * `data-specimen` are left out (a page that shows each step of a scale on purpose: the tokens reference, a preview
 * that is tuned on its own).
 */
export function collect(roles: Record<Role, string>): { parts: Part[]; tokens: Tokens } {
  const px = (v: string) => Number.parseFloat(v) || 0;
  const probe = (decl: string, prop: string) => {
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;visibility:hidden;${decl}`;
    document.body.append(el);
    const value = getComputedStyle(el).getPropertyValue(prop);
    el.remove();
    return value;
  };
  const radius = (token: string) => px(probe(`border-top-left-radius:var(${token})`, 'border-top-left-radius'));
  const size = (token: string) => px(probe(`inline-size:var(${token})`, 'inline-size'));
  const tokens: Tokens = {
    surface: radius('--pm-radius-surface'),
    control: radius('--pm-radius-control'),
    chip: radius('--pm-radius-chip'),
    headingWeight: Number(probe('font-weight:var(--pm-font-weight-heading)', 'font-weight')),
    icons: ['--pm-icon-sm', '--pm-icon-md', '--pm-icon-lg'].map(size),
    tile: size('--pm-icon-tile'),
    cardPad: [
      px(probe('padding-top:calc(var(--pm-space-6) * var(--pm-density, 1))', 'padding-top')),
      px(probe('padding-top:calc(var(--pm-space-4) * var(--pm-density, 1))', 'padding-top')),
    ],
    sizes: { hero: 0, section: 0, title: 0, h2: 0, h3: 0, h4: 0, label: 0 },
    code: px(probe('font-size:100px;inline-size:calc(var(--pm-code-size, 0.9em) * 1)', 'inline-size')) / 100,
  };
  for (const k of Object.keys(tokens.sizes) as (keyof Tokens['sizes'])[]) tokens.sizes[k] = px(probe(`font-size:var(--pm-font-size-${k})`, 'font-size'));

  const all: Element[] = [];
  const walk = (root: Document | ShadowRoot) => {
    for (const el of root.querySelectorAll('*')) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);

  const hostOf = (el: Element): Element | null => {
    const root = el.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
  };
  /** Closest across shadow boundaries. */
  const closest = (el: Element, sel: string): Element | null => {
    let node: Element | null = el;
    while (node) {
      const hit = node.closest(sel);
      if (hit) return hit;
      node = hostOf(node);
    }
    return null;
  };
  const name = (el: Element) => {
    const own = el.localName + (el.id ? `#${el.id}` : '') + [...el.classList].slice(0, 2).map((c) => `.${c}`).join('');
    const host = hostOf(el);
    return host ? `${host.localName}${host.id ? `#${host.id}` : ''} >> ${own}` : own;
  };
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return false;
    return !closest(el, '[data-specimen], [hidden], [inert]');
  };
  const corner = (cs: CSSStyleDeclaration) =>
    Math.max(...[cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomLeftRadius, cs.borderBottomRightRadius].map(px));

  /**
   * A token's value where an element is, in pixels (or as a number for a ratio). Custom properties compute to their
   * text with every var() in it filled in, so the text is the key: each distinct one is measured once.
   */
  const cache = new Map<string, number>();
  const at = (el: Element, expr: string, prop: string) => {
    const cs = getComputedStyle(el);
    const filled = expr.replace(/var\((--[\w-]+)(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_m, name: string, fb?: string) => cs.getPropertyValue(name).trim() || (fb ?? '').trim());
    const key = `${prop}|${filled}`;
    let v = cache.get(key);
    if (v === undefined) { v = px(probe(`${prop}:${filled}`, prop)); cache.set(key, v); }
    return v;
  };
  const radiusAt = (el: Element, role: string) => at(el, `var(--pm-radius-${role})`, 'border-top-left-radius');
  const sizeAt = (el: Element, step: string) => at(el, `var(--pm-font-size-${step})`, 'font-size');
  const weightAt = (el: Element) => at(el, 'var(--pm-font-weight-heading)', 'font-weight');
  const iconAt = (el: Element, k: string) => at(el, `var(--pm-icon-${k})`, 'inline-size');
  const HEADING_SIZES: Record<string, string[]> = {
    h1: ['title', 'hero'], h2: ['h2', 'section'], h3: ['h3'], h4: ['h4'],
    'pm-display': ['hero'], 'pm-page-title': ['title'], 'pm-card-title': ['h3'], 'pm-section-title': ['h3'],
  };

  const parts: Part[] = [];
  const seen = new Set<Element>();
  for (const role of ['surface', 'control', 'inner', 'chip'] as const) {
    for (const el of all) {
      if (seen.has(el) || !el.matches(roles[role]) || !visible(el)) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      const allowed = role === 'inner' ? [] : [radiusAt(el, role)];
      // A box that cuts what passes its edge ends its corner before the text in it: at three times its padding.
      if (role === 'surface') allowed.push(...['--pm-space-12', '--pm-space-10'].map((space) => Math.min(allowed[0]!, size(space))));
      // No rounder than its last bar ("Show all") can follow.
      if (el.matches('.pm-code')) allowed.push(Math.min(radiusAt(el, role), size('--pm-space-8')));
      if (role === 'chip' && el.matches('.pm-scheduler-event')) allowed.push(Math.min(allowed[0]!, size('--pm-space-4')));
      const part: Part = { role, where: name(el), value: corner(cs), allowed };
      if (role === 'inner') {
        // The box it is drawn in, along the flat tree (a slotted segment's box is in its group's shadow root).
        let node: Element | null = el.assignedSlot ?? el.parentElement ?? hostOf(el);
        while (node && !node.matches('.pm-segmented, .pm-tablist, .pm-toolbar, .pm-menubar, .pm-scheduler-views')) node = node.assignedSlot ?? node.parentElement ?? hostOf(node);
        if (node) {
          const b = getComputedStyle(node);
          // Concentric with its box, and never under the theme's chip corner (or the box's own, if that is smaller):
          // a 4 px inset in an 8 px box would leave a 3 px corner, square beside every other control.
          const box = corner(b);
          part.extra = Math.max(Math.min(radiusAt(el, 'chip'), box), box - px(b.paddingInlineStart) - px(b.borderInlineStartWidth));
        }
      }
      parts.push(part);
    }
  }
  for (const el of all) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    if (el.matches(roles.label) && !hostOf(el)) {
      parts.push({ role: 'label', where: name(el), value: px(cs.fontSize), extra: Number(cs.fontWeight), level: 'label', allowed: [sizeAt(el, 'label')], weight: weightAt(el) });
    } else if (el.matches(roles.heading) && !hostOf(el)) {
      const level = ['pm-display', 'pm-heading', 'pm-page-title', 'pm-card-title', 'pm-section-title'].find((c) => el.classList.contains(c)) ?? el.localName;
      parts.push({ role: 'heading', where: name(el), value: px(cs.fontSize), extra: Number(cs.fontWeight), level, allowed: (HEADING_SIZES[level] ?? []).map((k) => sizeAt(el, k)), weight: weightAt(el) });
    }
    if (el.matches(roles.tile)) parts.push({ role: 'tile', where: name(el), value: Math.round(el.getBoundingClientRect().width * 10) / 10, allowed: [iconAt(el, 'tile')] });
    else if (el.matches(roles.arrow)) parts.push({ role: 'arrow', where: name(el), value: el.getBoundingClientRect().width, allowed: [px(cs.fontSize)] });
    else if (el.matches(roles.icon) && !closest(el.parentElement ?? el, 'pm-icon') && !el.closest('.pm-icon > svg, .pm-icon svg')) {
      const r = el.getBoundingClientRect();
      parts.push({ role: 'icon', where: name(el), value: Math.round(Math.max(r.width, r.height) * 10) / 10, allowed: ['sm', 'md', 'lg'].map((k) => iconAt(el, k)) });
    }
    if (el.matches(roles.code)) {
      const parent = el.parentElement ?? hostOf(el);
      if (parent) {
        const ratio = Math.round((px(cs.fontSize) / px(getComputedStyle(parent).fontSize)) * 1000) / 1000;
        parts.push({ role: 'code', where: name(el), value: px(cs.fontSize), extra: ratio, allowed: [Number.parseFloat(cs.getPropertyValue('--pm-code-size')) || 0.9] });
      }
    }
    if (el.matches(roles.card)) {
      parts.push({ role: 'card', where: name(el), value: px(cs.paddingTop), allowed: ['6', '4'].map((k) => at(el, `calc(var(--pm-space-${k}) * var(--pm-density, 1))`, 'padding-top')) });
    }
  }
  return { parts, tokens };
}
