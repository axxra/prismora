/**
 * @prismora/icons — 24×24 stroke icons (drawn by Lucide). Each icon is a named export, so your bundle contains only
 * the icons you import:
 *
 *   import { icon, check, trash } from '@prismora/icons';
 *   el.innerHTML = icon(trash, { label: 'Delete' });
 *
 * Other entries:
 * - `@prismora/icons/brands`: brand marks (`github`, `stripe`, `visa`…), same shape, also one export each.
 * - `@prismora/icons/all`: lookup by name for CMS content and icon pickers (`iconByName`; ships the whole set).
 * - `@prismora/icons/meta`: categories and search words.
 * Icons inherit `currentColor` and read `--pm-icon-stroke` (default 2). With the elements' CSS they are on its icon
 * scale (`--pm-icon-size`, the small step by default); without it they are `1em`.
 */
import type { IconData } from './types';

export * from './icons';
export type { IconData };

export interface IconOptions {
  /** CSS size. Default: the icon scale with the elements' CSS, `1em` without it. */
  size?: string | number;
  /** Accessible name. Omit for decorative icons (aria-hidden). */
  label?: string;
  /** Extra class names. */
  class?: string;
  /** Stroke width override. */
  strokeWidth?: number;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ENTITIES[c] ?? c);

/** SVG markup for an icon (safe for innerHTML / SSR). */
export function icon(data: IconData, opts: IconOptions = {}): string {
  if (!data?.body) throw new Error('icon(): pass icon data, e.g. icon(check). For names use iconByName from @prismora/icons/all.');
  const size = typeof opts.size === 'number' ? `${opts.size}px` : (opts.size ?? '1em');
  const a11y = opts.label ? `role="img" aria-label="${esc(opts.label)}"` : 'aria-hidden="true" focusable="false"';
  const sw = opts.strokeWidth ?? 'var(--pm-icon-stroke, 2)';
  // A size asked for holds over the icon scale, which a stylesheet would otherwise give the svg over its attributes.
  const scale = opts.size === undefined ? '' : `--pm-icon-size:${esc(size)};`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${esc(size)}" height="${esc(size)}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" class="pm-icon${opts.class ? ` ${esc(opts.class)}` : ''}" data-icon="${esc(String(data.name))}" style="${scale}stroke-width:${esc(String(sw))};flex:none" ${a11y}>${data.body}</svg>`;
}

const SVG = 'http://www.w3.org/2000/svg';
const PLAIN: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };

/** Same as `icon()` but returns an SVGElement (browser only). */
export function iconElement(data: IconData, opts: IconOptions = {}): SVGSVGElement {
  const markup = icon(data, opts);
  // Every icon of this package is a flat row of closed shapes. Those become nodes: a page with Trusted Types takes no
  // markup in a string. A drawing of your own can have groups and text, so the browser reads it.
  if (!/^(<\w+( [\w-]+="[^"<>&]*")*\s*\/>)*$/.test(data.body)) {
    const t = document.createElement('template');
    t.innerHTML = markup;
    const drawn = t.content.querySelector('svg');
    if (drawn) return drawn;
  }
  const svg = document.createElementNS(SVG, 'svg');
  for (const [, tag = '', attributes = ''] of markup.matchAll(/<(\w+)\b([^<>]*)>/g)) {
    const el = tag === 'svg' ? svg : svg.appendChild(document.createElementNS(SVG, tag));
    for (const [, name = '', value = ''] of attributes.matchAll(/ ([\w-]+)="([^"]*)"/g)) {
      el.setAttributeNS(name === 'xmlns' ? 'http://www.w3.org/2000/xmlns/' : null, name, value.replace(/&\w+;/g, (c) => PLAIN[c] ?? c));
    }
  }
  return svg;
}

/** CSS `mask-image` value, for icons in pure CSS (e.g. `mask: var(--x) center / contain no-repeat`). */
export function iconDataUrl(data: IconData, strokeWidth = 2): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${data.body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
export { VERSION } from './version';
