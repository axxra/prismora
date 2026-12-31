import { msg as translate } from '../messages';
import { css, html, svg, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { type QrLevel, qrMatrix, qrPath } from '../qr';
import extrasCss from '../styles/extras';
import { showFilled, slotHidden } from '../slot';

/**
 * QR code for a link or short text, drawn as SVG without any dependency.
 *
 * It is always dark on light with a quiet zone, whatever the theme, because scanners need that contrast. Holds up
 * to 213 bytes at the default error-correction level; show the same link as text nearby for people who cannot scan.
 * @tag pm-qr-code
 * @slot - Caption under the code.
 * @csspart svg - The `<svg>` with the code.
 * @csspart caption - The text under the code.
 * @example <pm-qr-code value="https://example.com" label="Open example.com"></pm-qr-code>
 */
export class PmQrCode extends PmElement {
  static override componentName = 'qr-code';
  static override styles = [...PmElement.styles, extrasCss, css`:host { display: inline-block; }`];
  static override properties: PropertyDeclarations = {
    value: {}, label: {}, size: { type: Number }, errorCorrection: { attribute: 'error-correction' }, margin: { type: Number },
  };
  /** The link or text to encode. */
  declare value?: string | undefined;
  /** Accessible name: say where the code leads ("Open the booking page"). */
  declare label?: string | undefined;
  /** Width and height in pixels (default 160). */
  declare size: number;
  /** How much damage the code survives: L (7%), M (15%, default), Q (25%) or H (30%). Higher levels hold less text. */
  declare errorCorrection: QrLevel;
  /** Quiet zone around the code, in modules (default 4, the standard's minimum). */
  declare margin: number;

  constructor() { super(); this.size = 160; this.errorCorrection = 'M'; this.margin = 4; }

  /** The encoded modules (rows of booleans), or null when there is no value or it does not fit. */
  get matrix(): boolean[][] | null {
    if (!this.value) return null;
    try { return qrMatrix(this.value, (['L', 'M', 'Q', 'H'] as const).includes(this.errorCorrection) ? this.errorCorrection : 'M'); } catch { return null; }
  }

  /** The code as a standalone SVG document, for saving or printing. */
  toSvg(): string {
    const m = this.matrix;
    if (!m) return '';
    const n = m.length + this.margin * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${this.size}" height="${this.size}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${qrPath(m, this.margin)}" fill="#000"/></svg>`;
  }

  override render() {
    const m = this.matrix;
    const style = `--_size: ${this.size}px`;
    if (!m) {
      return html`<figure class="pm-qr" part="base" style=${style}><div class="pm-qr-error" role="img" aria-label=${this.value ? translate(this, 'QR code unavailable: the text is too long') : translate(this, 'No QR code')}>${this.value ? translate(this, 'Too much text for a QR code') : translate(this, 'Nothing to encode')}</div></figure>`;
    }
    const n = m.length + this.margin * 2;
    return html`<figure class="pm-qr" part="base" style=${style}>
      <svg part="svg" viewBox="0 0 ${n} ${n}" role="img" aria-label=${this.label ?? translate(this, 'QR code: {value}', { value: this.value ?? '' })} shape-rendering="crispEdges">${svg`<path d=${qrPath(m, this.margin)} fill="currentColor"/>`}</svg>
      <figcaption part="caption" .hidden=${slotHidden(this)}><slot @slotchange=${showFilled}></slot></figcaption>
    </figure>`;
  }
}

defineElement('pm-qr-code', PmQrCode);

declare global {
  interface HTMLElementTagNameMap {
    'pm-qr-code': PmQrCode;
  }
}
