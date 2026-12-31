import { endless } from '../attribute-properties';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { childrenState } from '../slot';
import stepsCss from '../styles/steps';
import { lineIcon, namedIcon } from '../named-icon';
import { CHECK } from '../shapes';

type Status = 'complete' | 'current' | 'upcoming' | 'error';

export interface PmStepsEvents { 'pm-change': { index: number } }

/** The width a step lacks for the longest word of its label that breaks in it. */
function lacks(step: PmStep): number {
  // A step that still waits for the page to be read has what the server drew, or nothing.
  const label = [...step.shadowRoot?.querySelector('.pm-step-label')?.childNodes ?? []].find((n): n is Text => n instanceof Text);
  if (!label) return 0;
  const range = document.createRange();
  const words = /\S+/g;
  let widest = 0;
  for (let word = words.exec(label.data); word; word = words.exec(label.data)) {
    range.setStart(label, word.index);
    range.setEnd(label, words.lastIndex);
    const lines = [...range.getClientRects()];
    if (lines.length > 1) widest = Math.max(widest, lines.reduce((sum, line) => sum + line.width, 0));
  }
  // And the gap after the text, with what is rounded off.
  return widest && widest + 16 - step.clientWidth;
}

/**
 * Steps (wizard / checkout progress). Steps before `current` are complete.
 * @tag pm-steps
 * @slot - `pm-step` elements.
 * @fires pm-change - A step was chosen (only with `clickable`).
 * @example <pm-steps current="1"><pm-step label="Account"></pm-step><pm-step label="Profile" description="Tell us about you"></pm-step><pm-step label="Done"></pm-step></pm-steps>
 */
export class PmSteps extends PmElement<PmStepsEvents> {
  static override componentName = 'steps';
  // The last step is as wide as its text, but never wider than the others. In the short form the markers (2rem) have
  // their room first, then the text of the last step. A label before it goes on under the markers that follow
  // (`--_after`: how many).
  static override styles = [...PmElement.styles, stepsCss, css`
    :host { display: block; min-inline-size: 0; }
    .pm-steps[data-orientation='horizontal'] ::slotted(pm-step) { flex: 1; }
    .pm-steps ::slotted(pm-step:last-of-type) { max-inline-size: max-content; }
    .pm-steps[data-compact] ::slotted(pm-step) { flex: 1 1 2rem; --_after: 3; }
    .pm-steps[data-compact] ::slotted(pm-step:nth-last-of-type(3)) { --_after: 2; }
    .pm-steps[data-compact] ::slotted(pm-step:nth-last-of-type(2)) { --_after: 1; }
    .pm-steps[data-compact] ::slotted(pm-step:last-of-type) { flex: 0 99 auto; min-inline-size: 2rem; --_after: 0; }
  `];
  static override properties: PropertyDeclarations = {
    current: { type: Number, converter: endless, reflect: true },
    orientation: { reflect: true },
    clickable: { type: Boolean, reflect: true },
    label: {},
    _narrow: { state: true },
  };
  /** Index (0-based) of the current step. */
  declare current: number;
  declare orientation: 'horizontal' | 'vertical';
  /** Completed steps can be revisited (emits pm-change). */
  declare clickable: boolean;
  declare label: string;
  /** Too narrow for every label (about 5.5rem a step in the reader's text size, or a word that would break): only the current step keeps its label on screen. */
  declare _narrow: boolean;
  /** The width at which no word breaks, as last seen with every label on screen. */
  #need = 0;
  constructor() { super(); this.current = 0; this.orientation = 'horizontal'; this.clickable = false; this.label = 'Progress'; this._narrow = false; }

  get #compact() { return this._narrow && this.orientation !== 'vertical'; }

  override render() {
    const children = childrenState(this);
    return html`<div class="pm-steps" part="base" data-orientation=${this.orientation} ?data-compact=${this.#compact} role="list" aria-label=${defaultMessage(this, 'label', this.label, 'Progress')}>
      <slot @slotchange=${children.changed} @pm-step-click=${this.#onStep}></slot>
    </div>`;
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Steps came or went, or one has said something new about itself (a longer label, it may be): is there room for
    // every label now?
    if (!changed.size) { this.#need = 0; this._narrow = false; }
  }
  protected override updated(changed: PropertyValues<this>) {
    this.#sync();
    // Narrow or not before the paint, so no frame is drawn the other way: each time that every label comes on screen.
    if (!changed.size || (changed.has('_narrow') && !this._narrow)) beforePaint(this, this.#fit);
  }

  #resize?: ResizeObserver | undefined;
  #frame = 0;
  override connectedCallback() {
    super.connectedCallback();
    // A change of width is drawn in the next frame, never in the one its size was reported in: steps without their
    // descriptions are shorter, and a height changed there, seen by an observer of anything around them (a router's
    // of <html>), is a "ResizeObserver loop" error, which error monitors record.
    this.#resize = new ResizeObserver(() => {
      cancelAnimationFrame(this.#frame);
      this.#frame = requestAnimationFrame(() => this.#fit()?.());
    });
    this.#resize.observe(this);
  }
  #fit = () => {
    const width = this.clientWidth;
    const steps = this.#steps();
    const n = steps.length;
    // The last one has a share of the row at most; what the row gains otherwise goes to those before it.
    if (width && !this.#compact) this.#need = width + Math.max(0, ...steps.map((s) => lacks(s) * (s.last ? n : n - 1)));
    const narrow = width < Math.max(this.#need, n * 5.5 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
    return () => { this._narrow = narrow; };
  };
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); cancelAnimationFrame(this.#frame); }

  #steps() { return [...this.children].filter((e): e is PmStep => e instanceof PmStep); }

  #sync() {
    const steps = this.#steps();
    steps.forEach((s, i) => {
      s.index = i;
      s.last = i === steps.length - 1;
      s.vertical = this.orientation === 'vertical';
      s.compact = this.#compact;
      s.computedStatus = s.status ?? (i < this.current ? 'complete' : i === this.current ? 'current' : 'upcoming');
      s.interactive = this.clickable && !s.disabled && i !== this.current && (i < this.current || s.status === 'complete');
    });
  }

  #onStep(e: CustomEvent<{ index: number }>) {
    e.stopPropagation();
    this.current = e.detail.index;
    this.emit('pm-change', { index: e.detail.index });
  }
}

/** Not part of the API: `pm-steps` listens and stops it. */
type StepSignals = { 'pm-step-click': { index: number } };

/**
 * One step in a `<pm-steps>` progress indicator.
 * @tag pm-step
 * @slot icon - Replaces the number in the marker.
 * @csspart marker - The circle with the number, tick or icon.
 * @example <pm-step label="Shipping" description="Address and method"></pm-step>
 */
export class PmStep extends PmElement<StepSignals> {
  static override componentName = 'step';
  static override styles = [...PmElement.styles, stepsCss, css`
    :host { display: block; min-inline-size: 0; }
    .pm-step::after { display: block; }
    :host([data-last]) .pm-step::after { display: none; }
    :host([data-last]) .pm-step { padding-block-end: 0; }
    .pm-step[data-vertical] { padding-block-end: var(--pm-space-6); }
    :host([data-last]) .pm-step[data-vertical] { padding-block-end: 0; }
    .pm-step[data-compact] { grid-template-columns: minmax(0, 1fr); }
    .pm-step[data-compact] .pm-step-text:not(.pm-visually-hidden) { inline-size: max-content; max-inline-size: max(100%, 100% * var(--_after) + var(--_dot)); }
  `];
  static override properties: PropertyDeclarations = { icon: { reflect: true },
    label: {}, description: {}, status: { reflect: true }, disabled: { type: Boolean, reflect: true },
    index: { attribute: false }, computedStatus: { attribute: false }, interactive: { type: Boolean, attribute: false }, last: { type: Boolean, attribute: false }, vertical: { type: Boolean, attribute: false }, compact: { type: Boolean, attribute: false },
  };
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  declare label?: string | undefined;
  declare description?: string | undefined;
  /** Override the derived status (e.g. `error`). */
  declare status?: Status | undefined;
  declare disabled: boolean;
  declare index: number;
  declare computedStatus: Status;
  declare interactive: boolean;
  declare last: boolean;
  declare vertical: boolean;
  /** Set by `pm-steps` when there is no room for every label: the label stays for screen readers only, unless the step is the current one. */
  declare compact: boolean;
  constructor() { super(); this.disabled = false; this.index = 0; this.computedStatus = 'upcoming'; this.interactive = false; this.last = false; this.vertical = false; this.compact = false; }
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'listitem'); }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // The list works out what every step shows: it does so again when a step says something new about itself.
    const news = changed.has('status') || changed.has('disabled') || changed.has('label') || changed.has('description');
    if (this.hasUpdated && news && this.parentElement instanceof PmSteps) this.parentElement.requestUpdate();
  }
  protected override updated() {
    this.toggleAttribute('data-last', this.last);
    if (this.computedStatus === 'current') this.setAttribute('aria-current', 'step');
    else this.removeAttribute('aria-current');
  }

  override render() {
    const s = this.computedStatus;
    const words = { complete: 'completed', current: 'current', upcoming: 'not started', error: 'has an error' } as const;
    const marker = this.icon ? namedIcon(this.icon) : s === 'complete' ? lineIcon(CHECK) : s === 'error' ? '!' : String(this.index + 1);
    return html`<div class="pm-step" part="base" data-status=${s} ?data-vertical=${this.vertical} ?data-compact=${this.compact}>
      ${this.interactive ? html`<button type="button" class="pm-step-hit" aria-label=${translate(this, 'Go to step {n}: {label}', { n: this.index + 1, label: this.label ?? '' })}
        @click=${() => this.emit('pm-step-click', { index: this.index })}></button>` : nothing}
      <span class="pm-step-marker" part="marker" aria-hidden="true"><slot name="icon">${marker}</slot></span>
      <span class=${this.compact && s !== 'current' ? 'pm-step-text pm-visually-hidden' : 'pm-step-text'}>
        <span class="pm-step-label" part="label">${this.label}<span class="pm-visually-hidden">, ${translate(this, words[s])}</span></span>
        ${this.description ? html`<span class="pm-step-description" part="description">${this.description}</span>` : nothing}
      </span>
    </div>`;
  }
}

defineElement('pm-steps', PmSteps);
defineElement('pm-step', PmStep);

declare global {
  interface HTMLElementTagNameMap {
    'pm-steps': PmSteps;
    'pm-step': PmStep;
  }
}
