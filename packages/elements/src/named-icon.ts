/**
 * Icons by name for the `icon`, `icon-start` and `icon-end` attributes. Rendered as the fallback content of the
 * matching slot, so slotted markup still wins. Icons are decorative: the host's label or text is the accessible name.
 * Names must be registered with `registerIcons()` from `@prismora/elements/icon`, which also defines `<pm-icon>`;
 * so this helper does not import it, and components that never show a named icon do not bundle the icon element.
 */
import { html, nothing } from 'lit';

export const namedIcon = (name: string | undefined) => (name ? html`<pm-icon name=${name}></pm-icon>` : nothing);
