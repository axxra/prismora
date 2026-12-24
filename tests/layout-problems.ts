/**
 * What is wrong with where things are on a page: rows of cards or of choices left half empty, controls of two heights in
 * one filter bar, texts that are printed over each other, run out of their box or are cut where nothing shows the rest,
 * and tables with columns out of sight on a wide window. While something is open over the page, a dialog or a menu, only
 * what is in it. For the suites of the page templates.
 */
import type { Page } from 'playwright-core';

export const layoutProblems = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = [];
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? (e.parentNode instanceof ShadowRoot ? e.parentNode.host : null);
  const around = (e: Element, test: (x: Element) => boolean) => { for (let x: Element | null = e; x; x = up(x)) if (test(x)) return x; return null; };
  const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const words = (e: Element) => (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const name = (e: Element) => { const host = around(e, (x) => x instanceof HTMLElement && !!x.dataset['ref']); return `${e.localName}${host instanceof HTMLElement ? ` in ${host.dataset['ref']}` : ''} "${words(e)}"`; };
  const drawn = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0;
  const everything = all(document.body);
  const layer = everything.filter((e) => e.matches('dialog[open], [popover]:popover-open:not(.pm-toast)')).at(-1) ?? document.body;

  // Rows of cards, and of choices drawn as cards. A row is what starts at the same height.
  for (const grid of everything.filter((e) => e.matches('.pm-bento, .pm-choice-grid') && drawn(e))) {
    const width = grid.getBoundingClientRect().width;
    const rows = new Map<number, number>();
    for (const card of [...grid.children].filter(drawn)) {
      const box = card.getBoundingClientRect();
      rows.set(Math.round(box.top), (rows.get(Math.round(box.top)) ?? 0) + box.width);
    }
    for (const filled of rows.values()) if (rows.size && filled < width * 0.7) out.push(`a row of ${grid.matches('.pm-bento') ? 'cards' : 'choices'} is ${Math.round((filled / width) * 100)}% full (${Math.round(width)}px)`);
  }

  // Rows of a name and its value, such as the sums of an order: the values stand below each other.
  for (const value of everything.filter((e) => e.matches('.pm-justify-between > dd') && drawn(e))) {
    const off = Math.round((value.parentElement?.getBoundingClientRect().right ?? 0) - value.getBoundingClientRect().right);
    if (Math.abs(off) > 1) out.push(`the value ${name(value)} is ${off}px off the end of its row`);
  }

  // A number, a sum or a time in a line of text stays in one piece: "27 Nov" is not "27" at the end of a line and "Nov" on the next.
  for (const number of everything.filter((e) => e.matches('.pm-tabular') && drawn(e) && getComputedStyle(e).display === 'inline')) {
    const range = document.createRange();
    range.selectNodeContents(number);
    const tops = [...range.getClientRects()].filter((line) => line.width > 1).map((line) => Math.round(line.top));
    if (Math.max(...tops) - Math.min(...tops) > 8) out.push(`${name(number)} is broken over two lines`);
  }

  // The controls of a filter bar stand beside each other: one height for all of them.
  for (const bar of everything.filter((e) => e.matches('.pm-filter-bar') && drawn(e))) {
    const controls = everything.filter((e) => e.matches('.pm-input, .pm-select, .pm-segmented, .pm-button') && drawn(e) && around(e, (x) => x === bar));
    const heights = [...new Set(controls.map((e) => Math.round(e.getBoundingClientRect().height)))];
    if (heights.length > 1) out.push(`the controls of a filter bar are ${heights.join(' and ')}px high`);
  }

  // Text: every line that is drawn, cut to what the boxes around it show. Not drawn: what is there for a screen reader
  // only (a box of one pixel, or a title drawn as a line), a closed answer, and the actions that lie under a row until it is swiped.
  const HIDDEN = 'svg, canvas, [aria-hidden="true"], pm-chart, pm-map, pm-sparkline, dialog:not([open]), [popover]:not(:popover-open), details:not([open]) > :not(summary), [slot^="swipe-"]';
  const lines: { of: Element; text: string; box: { left: number; top: number; right: number; bottom: number } }[] = [];
  const within = (e: Element, test: (x: Element) => boolean) => { for (let x: Element | null = e; x !== layer; x = up(x)) if (!x || test(x)) return true; return false; };
  const unseen = (e: Element) => within(e, (x) => x.matches(HIDDEN) || x.clientWidth === 1 || x.clientHeight === 1);
  /** A bar that stays while the page scrolls under it. */
  const stays = (e: Element) => within(e, (x) => /fixed|sticky/.test(getComputedStyle(x).position));
  for (const e of everything) {
    if (!drawn(e)) continue;
    // On a narrow window a table scrolls sideways; a wide one shows every column.
    const place = innerWidth >= 1280 && e.localName === 'table' && !unseen(e) && !stays(e) ? around(e, (x) => /auto|scroll/.test(getComputedStyle(x).overflowX)) : null;
    if (place && place.scrollWidth > place.clientWidth + 1) out.push(`a table is ${place.scrollWidth - place.clientWidth}px wider than its place (${place.clientWidth}px)`);
    // A text directly in an element with a shadow root is drawn where its slot is.
    const texts = [...e.childNodes].filter((n): n is Text => n instanceof Text && !!n.data.trim() && !unseen(n.assignedSlot ?? e));
    if (!texts.length) continue;
    const style = getComputedStyle(e);
    const cut = /hidden|clip/.test(style.overflowX) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0;
    // Cut text is fine where a press shows all of it, or a title says it: the page's own, for the last part of its trail.
    const opens = around(e, (x) => x.matches('a[href], button, summary, [role="option"], [role="button"], [title], [aria-current="page"], [interactive], tr[tabindex], td[tabindex], [row-clickable]'));
    if (cut && !opens) out.push(`cut: ${name(e)}, ${e.clientWidth} of ${e.scrollWidth}px`);
    // A single character is a sign, such as the cross of a tag, which stands in the middle of its button.
    if (!cut && words(e).length > 1 && style.overflowX === 'visible' && style.display !== 'inline' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && !around(e, (x) => /auto|scroll/.test(getComputedStyle(x).overflowX))) out.push(`runs out of its box: ${name(e)}, ${e.clientWidth} of ${e.scrollWidth}px`);
    // A link or button that is narrower than its words prints them over what is beside it.
    const control = around(e, (x) => x.matches('a[href], button') && getComputedStyle(x).display !== 'inline' && drawn(x))?.getBoundingClientRect();
    const bar = stays(e);
    for (const text of texts) {
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        const box = { left: line.left, top: line.top, right: line.right, bottom: line.bottom };
        for (let x: Element | null = text.assignedSlot ?? e; x && x !== document.body; x = x === layer ? null : up(x)) {
          const { overflowX, overflowY } = getComputedStyle(x);
          if (overflowX === 'visible' && overflowY === 'visible') continue;
          const clip = x.getBoundingClientRect();
          if (overflowX !== 'visible') { box.left = Math.max(box.left, clip.left); box.right = Math.min(box.right, clip.right); }
          if (overflowY !== 'visible') { box.top = Math.max(box.top, clip.top); box.bottom = Math.min(box.bottom, clip.bottom); }
        }
        if (box.right - box.left <= 2 || box.bottom - box.top <= 2) continue;
        if (!bar) lines.push({ of: e, text: words(e), box });
        const over = control ? Math.round(Math.max(control.left - box.left, box.right - control.right)) : 0;
        if (over > 1) out.push(`${name(e)} leaves its link or button by ${over}px`);
      }
    }
  }
  // Line boxes touch where the line height is small, so an overlap is a third of a line's height.
  lines.sort((a, b) => a.box.top - b.box.top);
  const seen = new Set<string>();
  lines.forEach((a, i) => {
    for (let j = i + 1; j < lines.length; j++) {
      const b = lines[j];
      if (!b || b.box.top >= a.box.bottom) break;
      const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const high = Math.min(a.box.bottom, b.box.bottom) - b.box.top;
      if (a.of === b.of || wide < 3 || high < Math.min(a.box.bottom - a.box.top, b.box.bottom - b.box.top) / 3) continue;
      const pair = `"${a.text}" and "${b.text}" are printed over each other`;
      if (!seen.has(pair)) { seen.add(pair); out.push(pair); }
    }
  });
  return [...new Set(out)];
});
