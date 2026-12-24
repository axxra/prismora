import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright-core';
import { eventually, rendering, updated } from '../serve';

/**
 * What a visitor's browser has of its own: the server knows none of it. `alone`: without `@prismora/elements/hydrate`.
 * `policy`: the page comes with the Content-Security-Policy of the guide, which refuses the styles in the markup.
 */
export interface Visitor { lang: string; timezoneId?: string; now?: Date; alone?: boolean; policy?: boolean }

/** Every demo as it stands on the page: elements, attributes and text, through every shadow root, a line for each. */
function drawn(): Record<string, string[]> {
  // The server's own marks, and what it writes for a property (a control's state is read from its properties).
  const marks = new Set(['data-pm-ssr', 'data-pm-client', 'defer-hydration']);
  const state = (el: Element): string[] => {
    if (el instanceof HTMLInputElement) return [`.value=${el.value}`, `.checked=${el.checked}`, `.indeterminate=${el.indeterminate}`];
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return [`.value=${el.value}`];
    return [];
  };
  const attribute = ({ name, value }: Attr) => {
    // Ids are counted per page, and what refers to one follows it. The order of declarations says nothing.
    if (/^(id|for|list|headers|form|popovertarget|commandfor|aria-(controls|labelledby|describedby|activedescendant|owns))$/.test(name)) return `${name}=${value.replace(/\d+/g, 'N')}`;
    return `${name}=${name === 'style' ? value.split(';').map((part) => part.trim()).filter(Boolean).sort().join('; ') : value.trim()}`;
  };
  const box = (el: Element) => { const { width, height } = el.getBoundingClientRect(); return `${getComputedStyle(el).display} ${Math.round(width)}x${Math.round(height)}`; };
  const lines = (parent: ParentNode, depth: string): string[] => [...parent.childNodes].filter((node) => node.nodeType !== Node.COMMENT_NODE).flatMap((node, i, all) => {
    if (node instanceof Text) {
      if (all[i - 1] instanceof Text) return [];
      let text = node.data;
      for (let next = i + 1; all[next] instanceof Text; next++) text += all[next]?.textContent;
      return text.trim() ? [`${depth}"${text.trim().replace(/\s+/g, ' ')}"`] : [];
    }
    if (!(node instanceof Element) || node.localName === 'style') return [];
    const control = node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement;
    const attributes = [...node.attributes].filter(({ name }) => !marks.has(name) && !(control && (name === 'value' || name === 'checked'))).map(attribute).sort();
    return [
      `${depth}<${[node.localName, ...attributes, ...state(node)].join(' ')}>`,
      ...(node.shadowRoot ? [`${depth}  #shadow ${box(node)}`, ...lines(node.shadowRoot, `${depth}    `)] : []),
      ...lines(node, `${depth}  `),
    ];
  });
  return Object.fromEntries([...document.querySelectorAll('section')].map((section) => [section.id, lines(section, '')]));
}

async function open(browser: Browser, url: string, { lang, timezoneId, now, alone, policy }: Visitor): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const context = await browser.newContext({ locale: lang, ...(timezoneId ? { timezoneId } : {}) });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // The demos name pictures that are not here.
  const expected = policy ? /^Failed to load resource|Content.Security.Policy/ : /^Failed to load resource/;
  page.on('console', (message) => { if (message.type() === 'error' && !expected.test(message.text())) errors.push(message.text()); });
  await page.clock.setFixedTime(now ?? new Date());
  await page.goto(`${url}?lang=${lang}${alone ? '&alone' : ''}${policy ? '&policy' : ''}`);
  await page.addScriptTag({ type: 'module', url: '/catalog-client.js' });
  await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
  // A picture far down is fetched when it comes near, which may be never.
  const pictures = page.locator('pm-image');
  for (const picture of await pictures.all()) await picture.scrollIntoViewIfNeeded();
  await eventually(async () => assert.ok(await pictures.evaluateAll((all) => all.every((el) => el.shadowRoot?.querySelector('img')?.complete !== false))));
  await page.evaluate(() => { scrollTo(0, 0); });
  // A table says on itself that the page scrolls, from the next frame until a moment after.
  await rendering(page, 2);
  await eventually(async () => assert.equal(await page.locator('[data-scrolling]').count(), 0));
  await updated(page);
  return { page, errors, close: () => context.close() };
}

/** What one drawing has and the other has not: nothing when they are the same, line for line. */
function difference(a: string[], b: string[]): string[] {
  if (a.join('\n') === b.join('\n')) return [];
  const only = (from: string[], other: string[], sign: string) => from.filter((line) => !other.includes(line)).map((line) => `${sign} ${line.trim()}`);
  const found = [...only(a, b, '-'), ...only(b, a, '+')];
  return found.length ? found : ['the same lines in another order or number'];
}

/**
 * After hydration nothing on the page may tell that a server drew it first: what only the browser knows (the children,
 * the element around it, the theme, the language, the clock) has reached every attribute and every text.
 */
export async function compareCatalog(browser: Browser, server: string, visitor: Visitor): Promise<void> {
  const hydrated = await open(browser, `${server}catalog`, visitor);
  const plain = await open(browser, `${server}plain`, visitor);
  try {
    assert.deepEqual(hydrated.errors, []);
    const [ours, theirs] = [await hydrated.page.evaluate(drawn), await plain.page.evaluate(drawn)];
    assert.deepEqual(Object.keys(ours), Object.keys(theirs));
    const different = Object.entries(ours).flatMap(([id, lines]) => {
      const found = difference(lines, theirs[id] ?? []);
      return found.length ? [`${id}\n  ${found.slice(0, 24).join('\n  ')}`] : [];
    });
    assert.equal(different.join('\n'), '', `hydrated (-) and drawn in the browser alone (+), as seen by ${JSON.stringify(visitor)}`);
  } finally {
    await hydrated.close();
    await plain.close();
  }
}
