// The registry contains the constructors. Only its type is needed here. Selecting a renderer
// must never register a component or pull the entire library into a server or browser bundle.
type Tag = keyof typeof import('./registry').TAGS;

/** Supported first-render paths. A shadow-capable element can always use a normal client upgrade. */
export const SSR = {
  shadow: [
    'pm-accordion', 'pm-accordion-item', 'pm-alert', 'pm-app-bar', 'pm-avatar', 'pm-back-to-top',
    'pm-badge', 'pm-banner', 'pm-breadcrumb', 'pm-breadcrumb-item', 'pm-bulk-bar', 'pm-button', 'pm-button-group',
    'pm-calendar', 'pm-card', 'pm-carousel', 'pm-cascader', 'pm-chat', 'pm-chat-message', 'pm-checkbox',
    'pm-collapsible', 'pm-color-picker', 'pm-compare', 'pm-composer', 'pm-copy-button', 'pm-date-picker',
    'pm-description-item', 'pm-description-list', 'pm-dialog', 'pm-divider', 'pm-drawer', 'pm-empty-state',
    'pm-fab', 'pm-file-upload', 'pm-filter-bar', 'pm-format-number', 'pm-icon', 'pm-image', 'pm-indicator',
    'pm-inline-edit', 'pm-input', 'pm-kanban', 'pm-kbd', 'pm-list', 'pm-marquee',
    'pm-meter', 'pm-notification-center', 'pm-number-input', 'pm-pagination', 'pm-phone-input',
    'pm-pin-input', 'pm-progress', 'pm-pull-refresh', 'pm-qr-code', 'pm-range-slider', 'pm-rating', 'pm-result',
    'pm-scheduler', 'pm-scroll-area', 'pm-segment', 'pm-segmented', 'pm-share-button', 'pm-signature', 'pm-skeleton',
    'pm-slider', 'pm-sparkline', 'pm-spinner', 'pm-splitter', 'pm-stat', 'pm-status', 'pm-steps',
    'pm-switch', 'pm-table', 'pm-tag', 'pm-time-picker', 'pm-timeline', 'pm-timeline-item', 'pm-toggle', 'pm-toggle-group', 'pm-transfer',
    'pm-tree', 'pm-tree-select', 'pm-typewriter', 'pm-wizard-step', 'pm-zoom',
  ],
  light: [
    'pm-app', 'pm-block-editor', 'pm-choice', 'pm-command-item', 'pm-context-menu', 'pm-editor',
    'pm-form', 'pm-menu', 'pm-menubar', 'pm-popover', 'pm-radio', 'pm-sortable', 'pm-tab',
    'pm-tab-panel', 'pm-toaster', 'pm-toolbar', 'pm-tooltip', 'pm-tour',
  ],
  client: [
    'pm-ai-response', 'pm-avatar-group', 'pm-chart', 'pm-checkbox-group',
    'pm-code-block', 'pm-combobox', 'pm-command', 'pm-cookie-consent', 'pm-countdown', 'pm-data-table',
    'pm-list-item', 'pm-nav', 'pm-nav-filter', 'pm-nav-group', 'pm-nav-item',
    'pm-radio-group', 'pm-relative-time', 'pm-select', 'pm-step', 'pm-tabs',
    'pm-textarea', 'pm-theme-settings', 'pm-theme-switch', 'pm-toc', 'pm-tree-item',
    'pm-virtual-list', 'pm-wizard',
  ],
} as const satisfies Record<'shadow' | 'light' | 'client', readonly Tag[]>;

/** An element verified with Lit server rendering and hydration. */
export type ShadowTag = typeof SSR.shadow[number];

// The renderer is supplied by the application. Using its public constructor contract keeps Lit
// Labs optional, even for a strict TypeScript consumer checking this file without it installed.
interface Renderer {
  new (tag: string): { setAttribute(name: string, value: string): void; renderShadow(info: never): unknown };
  matchesClass(ctor: typeof HTMLElement): boolean;
}

/** What one response needs of `shadowRenderer`. */
export interface ShadowRendererOptions {
  /** The nonce in the `style-src` of this response's Content-Security-Policy: the browser takes the styles of each shadow root with it. */
  nonce?: string | undefined;
}

/**
 * Scope LitElementRenderer to the selected tags for one server render. Import their element
 * modules on both sides. Other elements keep their attributes and light DOM.
 */
export function shadowRenderer<T extends Renderer>(base: T, tags: readonly ShadowTag[], options?: ShadowRendererOptions): T;
export function shadowRenderer(base: Renderer, tags: readonly ShadowTag[], { nonce }: ShadowRendererOptions = {}): Renderer {
  if (nonce && /[^\w+/=-]/.test(nonce)) throw new TypeError('A nonce is base64');
  const selected = new Set<string>();
  for (const tag of tags) {
    if (!SSR.shadow.includes(tag)) throw new TypeError(`Unsupported Prismora shadow element: ${tag}`);
    selected.add(tag);
  }
  return class extends base {
    static override matchesClass(ctor: typeof HTMLElement, tag?: string, attributes?: ReadonlyMap<string, string>): boolean {
      return tag !== undefined && selected.has(tag) && !attributes?.has('data-pm-client') && super.matchesClass(ctor);
    }

    constructor(tag: string) {
      super(tag);
      this.setAttribute('data-pm-ssr', '');
    }

    override renderShadow(info: never): unknown {
      const parts = super.renderShadow(info);
      if (nonce && Array.isArray(parts) && parts[0] === '<style>') parts[0] = `<style nonce="${nonce}">`;
      return parts;
    }
  };
}
