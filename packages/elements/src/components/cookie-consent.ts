import { jsonList } from '../attribute-properties';
import type { On } from '../listener';
import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { persisted } from '../utils/storage';
import { isRecord } from '../utils/validate';
import buttonCss from '../styles/button';
import switchCss from '../styles/switch';
import consentCss from '../styles/cookie-consent';

export interface ConsentCategory {
  /** Key in the stored choice, e.g. `analytics`. */
  id: string;
  label: string;
  description?: string | undefined;
  /** Always on and not switchable (strictly necessary cookies). */
  required?: boolean | undefined;
}
/** The stored choice: one boolean per category id. */
export type Consent = Record<string, boolean>;

const defaults = (el: Element): ConsentCategory[] => [
  { id: 'necessary', label: translate(el, 'Necessary'), description: translate(el, 'Needed for the site to work: sign-in, security and your choices here.'), required: true },
  { id: 'analytics', label: translate(el, 'Analytics'), description: translate(el, 'Tell us which pages are used, so we can improve them.') },
  { id: 'marketing', label: translate(el, 'Marketing'), description: translate(el, 'Show you relevant offers on other sites.') },
];
const json = { fromAttribute: (v: string | null): ConsentCategory[] | undefined => jsonList(v, undefined) };

/** The choice stored by `<pm-cookie-consent storage-key="…">`, or `null` when the visitor has not chosen yet. */
export function readConsent(storageKey = 'consent', version = '1'): Consent | null {
  const saved = stored(storageKey).get();
  return saved && saved.v === version ? saved.choice : null;
}

/** What is kept: the version of the categories the visitor saw, the choice, and when. */
interface SavedConsent { v: string; choice: Consent; at?: string | undefined }
const isSavedConsent = (v: unknown): v is SavedConsent => isRecord(v) && typeof v['v'] === 'string' && isRecord(v['choice']) && Object.values(v['choice']).every((x) => typeof x === 'boolean');
const stored = (storageKey: string) => persisted<SavedConsent | null>(`pm-consent:${storageKey}`, null, { validate: isSavedConsent, sync: false });

export interface PmCookieConsentEvents { 'pm-consent': { choice: Consent; action: 'accept' | 'reject' | 'save' } }

/**
 * Cookie consent: asks the visitor which optional cookies they allow, remembers the answer and tells your code.
 *
 * It shows until the visitor chooses, then stays away (the choice is kept in `localStorage`; change `version` to
 * ask everyone again after your cookies change). "Accept all" and "Reject all" look the same and sit side by side,
 * nothing optional is switched on beforehand, and the page stays usable while it is shown. Load analytics or
 * marketing scripts only after `pm-consent` says so, or read the choice with `readConsent()` on later visits.
 * `show()` opens it again, for a "Cookie settings" link in the footer.
 * @tag pm-cookie-consent
 * @slot - The explanation, instead of `description`. Link to your privacy policy here.
 * @fires pm-consent - The visitor chose. `detail.choice` has one boolean per category; `detail.action` is `accept`, `reject` or `save`.
 * @csspart base - The notice.
 * @example <pm-cookie-consent heading="We use cookies" description="We use cookies to keep you signed in and, if you agree, to measure how the site is used."></pm-cookie-consent>
 */
export class PmCookieConsent extends PmElement<PmCookieConsentEvents> {
  static override componentName = 'cookie-consent';
  static override styles = [...PmElement.styles, toneCss, buttonCss, switchCss, consentCss];
  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true }, heading: {}, description: {}, categories: { type: Array, converter: json },
    storageKey: { attribute: 'storage-key' }, version: {}, position: { reflect: true }, inline: { type: Boolean, reflect: true },
    acceptLabel: { attribute: 'accept-label' }, rejectLabel: { attribute: 'reject-label' }, customizeLabel: { attribute: 'customize-label' }, saveLabel: { attribute: 'save-label' },
    _custom: { state: true }, _draft: { state: true },
  };
  /** Shown. Set by the element: open until a choice is stored. */
  declare open: boolean;
  /** Title of the notice (default "Cookies"). */
  declare heading?: string | undefined;
  /** One or two sentences on what the cookies are for. */
  declare description?: string | undefined;
  /** The choices: `[{ id, label, description?, required? }]`. Default: necessary, analytics, marketing. */
  declare categories?: ConsentCategory[] | undefined;
  /** Name of the stored choice (default `consent`). Use the same key on every page of a site. */
  declare storageKey?: string | undefined;
  /** Version of your cookie list (default `1`). A stored choice of another version is asked again. */
  declare version?: string | undefined;
  /** Corner of the screen: `start` (default), `center` or `end`. */
  declare position?: 'start' | 'center' | 'end' | undefined;
  /** Stay in the flow of the page instead of floating (for a settings page). */
  declare inline: boolean;
  /** Text of the accept button (default "Accept all"). */
  declare acceptLabel?: string | undefined;
  /** Text of the reject button (default "Reject all"). */
  declare rejectLabel?: string | undefined;
  /** Text of the button that shows the choices (default "Customize"). */
  declare customizeLabel?: string | undefined;
  /** Text of the button that stores the chosen switches (default "Save choices"). */
  declare saveLabel?: string | undefined;
  declare _custom: boolean;
  /** What the visitor switched and has not stored yet. */
  declare _draft: Consent;

  constructor() {
    super();
    this.open = false; this.inline = false; this._custom = false; this._draft = {};
  }

  get #list(): ConsentCategory[] { return this.categories?.length ? this.categories : defaults(this); }
  /** The stored choice, or `null` when the visitor has not chosen. */
  get consent(): Consent | null { return readConsent(this.storageKey, this.version); }

  /** Show the notice again, with the stored choice in the switches. */
  show() { this._custom = this.consent !== null; this._draft = {}; this.open = true; }
  /** Forget the stored choice and ask again. */
  reset() {
    stored(this.storageKey ?? 'consent').clear();
    this._custom = false; this._draft = {}; this.open = true;
  }

  /** Whether a category is on: as the visitor switched it, else as it is stored. */
  #on(c: ConsentCategory): boolean { return Boolean(c.required || (this._draft[c.id] ?? this.consent?.[c.id])); }

  override connectedCallback() {
    super.connectedCallback();
    if (this.consent === null || this.inline) this.open = true;
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Another question starts over. The same list set again (an app that renders) does not touch what was switched.
    if (changed.has('storageKey') || changed.has('version')) this._draft = {};
    if ((changed.has('categories') || changed.has('storageKey') || changed.has('version')) && this.consent === null) this.open = true;
    if (this.inline) { this._custom = true; if (changed.has('inline')) this.open = true; }
    else if (changed.get('inline')) this._custom = false;
  }

  #store(action: 'accept' | 'reject' | 'save') {
    const choice: Consent = Object.fromEntries(this.#list.map((c) => [c.id, action === 'save' ? this.#on(c) : Boolean(c.required) || action === 'accept']));
    stored(this.storageKey ?? 'consent').set({ v: this.version ?? '1', choice, at: new Date().toISOString() });
    this._draft = choice;
    if (!this.inline) this.open = false;
    this.emit('pm-consent', { choice, action });
  }

  override render() {
    if (!this.open) return nothing;
    const button = (label: string, action: 'accept' | 'reject' | 'save', variant = 'outline') => html`<button type="button" class="pm-button" data-variant=${variant} data-tone=${variant === 'solid' ? nothing : 'neutral'} data-action=${action} @click=${() => this.#store(action)}>${label}</button>`;
    return html`<section class="pm-consent" part="base" aria-labelledby="title">
      <div class="pm-consent-head">
        <h2 class="pm-consent-title" id="title">${this.heading ?? translate(this, 'Cookies')}</h2>
        <p class="pm-consent-text"><slot>${this.description ?? translate(this, 'We use cookies that the site needs to work and, if you agree, cookies that help us improve it.')}</slot></p>
      </div>
      ${this._custom ? html`<ul class="pm-consent-list">${this.#list.map((c) => html`<li class="pm-consent-item">
        <label for=${`c-${c.id}`}>${c.label}</label>
        <input type="checkbox" role="switch" class="pm-switch" id=${`c-${c.id}`} aria-describedby=${c.description ? `d-${c.id}` : nothing}
          .checked=${this.#on(c)} ?disabled=${Boolean(c.required)}
          @change=${(e: On<HTMLInputElement>) => { this._draft = { ...this._draft, [c.id]: e.currentTarget.checked }; }} />
        ${c.description ? html`<p id=${`d-${c.id}`}>${c.description}</p>` : nothing}
      </li>`)}</ul>` : nothing}
      <div class="pm-consent-actions">
        ${button(this.rejectLabel ?? translate(this, 'Reject all'), 'reject')}
        ${button(this.acceptLabel ?? translate(this, 'Accept all'), 'accept')}
        ${this._custom
          ? button(this.saveLabel ?? translate(this, 'Save choices'), 'save', 'solid')
          : html`<button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-action="customize" aria-expanded="false" @click=${() => { this._custom = true; }}>${this.customizeLabel ?? translate(this, 'Customize')}</button>`}
      </div>
    </section>`;
  }
}

defineElement('pm-cookie-consent', PmCookieConsent, [consentCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-cookie-consent': PmCookieConsent;
  }
}
