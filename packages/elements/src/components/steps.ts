import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import stepsCss from '../styles/steps';
import { lineIcon, namedIcon } from '../named-icon';
import { CHECK } from '../shapes';

type Status = 'complete' | 'current' | 'upcoming' | 'error';

export interface PmStepsEvents { 'pm-change': { index: number } }

/**
 * Steps (wizard / checkout progress). Steps before `current` are complete.
 * @tag pm-steps
 * @slot - `pm-step` elements.
 * @fires pm-change - A step was chosen (only with `clickable`).
 * @example <pm-steps current="1"><pm-step label="Account"></pm-step><pm-step label="Profile" description="Tell us about you"></pm-step><pm-step label="Done"></pm-step></pm-steps>
 */
export class PmSteps extends PmElement<PmStepsEvents> {
  static override componentName = 'steps';
  static override styles = [...PmElement.styles, stepsCss, css`:host { display: block; } .pm-steps[data-orientation='horizontal'] ::slotted(pm-step) { flex: 1; } .pm-steps ::slotted(pm-step:last-of-type) { flex: none; }`];
  static override properties: PropertyDeclarations = {
    current: { type: Number, reflect: true },
    orientation: { reflect: true },
    clickable: { type: Boolean, reflect: true },
    label: {},
  };
  /** Index (0-based) of the current step. */
  declare current: number;
  declare orientation: 'horizontal' | 'vertical';
  /** Completed steps can be revisited (emits pm-change). */
  declare clickable: boolean;
  declare label: string;
  constructor() { super(); this.current = 0; this.orientation = 'horizontal'; this.clickable = false; this.label = 'Progress'; }

  override render() {
    return html`<div class="pm-steps" part="base" data-orientation=${this.orientation} role="list" aria-label=${defaultMessage(this, 'label', this.label, 'Progress')}>
      <slot @slotchange=${this.#sync} @pm-step-click=${this.#onStep}></slot>
    </div>`;
  }

  protected override updated() { this.#sync(); }

  // Too narrow for every label (about 5.5rem a step): only the current step keeps its label on screen.
  #narrow = false;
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
  /** Narrow or not before the first paint, so no frame is drawn the other way. */
  protected override firstUpdated(changed: PropertyValues<this>): void {
    super.firstUpdated(changed);
    beforePaint(this, this.#fit);
  }
  #fit = () => {
    const narrow = this.clientWidth < this.#steps().length * 88;
    return narrow === this.#narrow ? undefined : () => { this.#narrow = narrow; this.#sync(); };
  };
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); cancelAnimationFrame(this.#frame); }

  #steps() { return [...this.children].filter((e): e is PmStep => e instanceof PmStep); }

  #sync() {
    const steps = this.#steps();
    steps.forEach((s, i) => {
      s.index = i;
      s.last = i === steps.length - 1;
      s.vertical = this.orientation === 'vertical';
      s.compact = this.#narrow && !s.vertical;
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
    if (this.hasUpdated && (changed.has('status') || changed.has('disabled')) && this.parentElement instanceof PmSteps) this.parentElement.requestUpdate();
  }
  protected override updated() {
    this.toggleAttribute('data-last', this.last);
    if (this.computedStatus === 'current') this.setAttribute('aria-current', 'step');
    else this.removeAttribute('aria-current');
  }

  override render() {
    const s = this.computedStatus;
    const words = { complete: 'completed', current: 'current', upcoming: 'not started', error: 'has an error' } as const;
    const hasIcon = !!this.icon || !!this.querySelector('[slot="icon"]');
    const marker = hasIcon ? html`<slot name="icon">${namedIcon(this.icon)}</slot>` : s === 'complete' ? lineIcon(CHECK) : s === 'error' ? '!' : String(this.index + 1);
    return html`<div class="pm-step" part="base" data-status=${s} ?data-vertical=${this.vertical}>
      ${this.interactive ? html`<button type="button" class="pm-step-hit" aria-label=${translate(this, 'Go to step {n}: {label}', { n: this.index + 1, label: this.label ?? '' })}
        @click=${() => this.emit('pm-step-click', { index: this.index })}></button>` : nothing}
      <span class="pm-step-marker" part="marker" aria-hidden="true">${marker}</span>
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
