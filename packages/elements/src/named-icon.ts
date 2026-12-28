/**
 * Icons by name for the `icon`, `icon-start` and `icon-end` attributes. Rendered as the fallback content of the
 * matching slot, so slotted markup still wins. Icons are decorative: the host's label or text is the accessible name.
 * Names must be registered with `registerIcons()` from `@prismora/elements/icon`, which also defines `<pm-icon>`;
 * so this helper does not import it, and components that never show a named icon do not bundle the icon element.
 */
import { html, nothing } from 'lit';
import { DOWN } from './shapes';

/** An icon the elements draw themselves (a path of shapes.ts): as large as the icons of the control it stands in, and decorative. */
export const lineIcon = (path: string) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${path}></path></svg>`;

/** One that is filled in: the triangle that plays, the dots of a menu. */
export const solidIcon = (path: string) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d=${path}></path></svg>`;

/** The arrow of what opens something: as large as the text it stands beside (recipes.css, Arrows). */
export const arrowIcon = (path = DOWN, name = '') => html`<svg class=${name || nothing} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${path}></path></svg>`;

export const namedIcon = (name: string | undefined) => (name ? html`<pm-icon name=${name}></pm-icon>` : nothing);
