import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { defineElement, nextId } from '../base';
import { byteSize } from '../byte-size';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import { elementLocale } from '../locale';
import fieldCss from '../styles/field';
import fileCss from '../styles/file-upload';

/** Does a file match an `accept` list (".pdf,image/*")? */
export function acceptsFile(file: File, accept?: string): boolean {
  if (!accept) return true;
  return accept.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean).some((a) => {
    if (a.startsWith('.')) return file.name.toLowerCase().endsWith(a);
    if (a.endsWith('/*')) return file.type.toLowerCase().startsWith(a.slice(0, -1));
    return file.type.toLowerCase() === a;
  });
}

export interface PmFileUploadEvents {
  'pm-change': { files: File[] };
  'pm-reject': { file: File; reason: 'type' | 'size' | 'count' };
}

/**
 * File upload: drag-and-drop zone, file picker and paste (Ctrl/⌘+V on the focused zone), with type/size/count
 * checks, image previews and a removable file list.
 *
 * Show upload progress per file with `setProgress(file, %)` and `setStatus(file, 'done' | 'error', message)`.
 * `capture` opens the camera on phones. Form-associated: submits the chosen files under `name`.
 * @tag pm-file-upload
 * @slot - Custom drop-zone text.
 * @fires pm-change - Files added or removed.
 * @fires pm-reject - A file was refused: wrong type, too large, or more files than allowed.
 * @example <pm-file-upload label="Attachments" accept="image/*,.pdf" multiple max-size="5242880"></pm-file-upload>
 */
export class PmFileUpload extends PmFieldElement<PmFileUploadEvents> {
  static override componentName = 'file-upload';
  static override styles = [...PmFieldElement.styles, fieldCss, fileCss, css`:host { display: block; } :host([hidden]) { display: none; } input[type=file] { display: none; }`];
  static override properties: PropertyDeclarations = {
    name: { reflect: true }, label: {}, hint: {}, error: {}, accept: {}, multiple: { type: Boolean }, maxSize: { type: Number, attribute: 'max-size' },
    maxFiles: { type: Number, attribute: 'max-files' }, disabled: { type: Boolean, reflect: true }, required: { type: Boolean, reflect: true },
    files: { attribute: false }, capture: {}, hideLabel: { type: Boolean, attribute: 'hide-label' }, _dragging: { state: true }, _message: { state: true },
  };
  /** Phones: open the camera directly (`user` front, `environment` back). */
  declare capture?: 'user' | 'environment';
  #state = new Map<File, { progress?: number; status?: 'uploading' | 'done' | 'error'; message?: string }>();
  /** Upload progress 0–100 for a file (shows a bar; 100 marks it done). */
  setProgress(file: File, percent: number) {
    const p = Math.max(0, Math.min(100, percent));
    this.#state.set(file, { ...this.#state.get(file), progress: p, status: p >= 100 ? 'done' : 'uploading' });
    this.requestUpdate();
  }
  /** Mark a file done or failed (with a message shown under it). */
  setStatus(file: File, status: 'uploading' | 'done' | 'error', message?: string) {
    this.#state.set(file, { ...this.#state.get(file), status, message });
    this.requestUpdate();
  }
  #onPaste = (e: ClipboardEvent) => {
    const files = [...(e.clipboardData?.files ?? [])];
    if (!files.length || this.disabled || this.readonly) return;
    e.preventDefault();
    this.addFiles(files);
  };
  /** Form field name: the files are submitted under it (default "files"). */
  declare name?: string;
  /** Visible label (use `hide-label` to hide it visually). */
  declare label?: string;
  /** Help text under the drop zone, linked to it for screen readers. */
  declare hint?: string;
  /** Allowed types, like the native attribute: ".pdf,image/*". */
  declare accept?: string;
  /** Accept more than one file. */
  declare multiple: boolean;
  /** Maximum size per file, in bytes. */
  declare maxSize?: number;
  /** Most files accepted when `multiple` is set. */
  declare maxFiles?: number;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  /** Custom error message (e.g. a server-side rejection). Setting it marks the field invalid. */
  declare error?: string;
  /** The form cannot be submitted until a file is chosen. */
  declare required: boolean;
  /** Selected files. */
  declare files: File[];
  declare _dragging: boolean;
  declare _message: string;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.files.length && !this.disabled && !this.readonly,
    missingMessage: 'Please choose a file.', anchor: () => this.renderRoot.querySelector<HTMLElement>('.pm-dropzone'),
  });
  #id = nextId('file');
  /** A size as text, in the language around the element. */
  #size(n: number) { return byteSize(n, elementLocale(this)); }
  #urls = new Map<File, string>();

  constructor() { super(); this.multiple = false; this.disabled = false; this.required = false; this.hideLabel = false; this.files = []; this._dragging = false; this._message = ''; }

  formResetCallback() { this.files = []; this.field.reset(); }
  formDisabledCallback(d: boolean) { this.disabled = d; }
  override disconnectedCallback() { super.disconnectedCallback(); for (const u of this.#urls.values()) URL.revokeObjectURL(u); this.#urls.clear(); }

  protected override updated() {
    const data = new FormData();
    for (const f of this.files) data.append(this.name ?? 'files', f);
    this.internals.setFormValue(this.files.length ? data : null);
  }

  /** Add files (validated); returns the accepted ones. Works while `readonly` (code may add files). */
  addFiles(list: Iterable<File>): File[] {
    const accepted: File[] = [];
    const reasons: string[] = [];
    for (const file of list) {
      const max = this.multiple ? (this.maxFiles ?? Infinity) : 1;
      let reason: 'type' | 'size' | 'count' | undefined;
      if (!acceptsFile(file, this.accept)) reason = 'type';
      else if (this.maxSize && file.size > this.maxSize) reason = 'size';
      else if (this.multiple && this.files.length + accepted.length >= max) reason = 'count';
      if (reason) {
        reasons.push(`${file.name}: ${reason === 'type' ? 'file type not allowed' : reason === 'size' ? `larger than ${this.#size(this.maxSize!)}` : `limit of ${max} files`}`);
        this.emit('pm-reject', { file, reason });
        continue;
      }
      accepted.push(file);
      if (!this.multiple) break;
    }
    if (accepted.length) {
      this.files = this.multiple ? [...this.files, ...accepted] : accepted.slice(0, 1);
      this.emit('pm-change', { files: this.files });
    }
    this._message = reasons.join('. ');
    return accepted;
  }

  /** Remove a chosen file. */
  removeFile(file: File) {
    this.files = this.files.filter((f) => f !== file);
    this.#state.delete(file);
    const u = this.#urls.get(file);
    if (u) { URL.revokeObjectURL(u); this.#urls.delete(file); }
    this.emit('pm-change', { files: this.files });
  }

  #browse() { if (!this.disabled && !this.readonly) this.renderRoot.querySelector<HTMLInputElement>('input[type=file]')?.click(); }
  #onPick(e: Event) { const i = e.target as HTMLInputElement; if (i.files) this.addFiles(i.files); i.value = ''; }
  #onDrop(e: DragEvent) {
    e.preventDefault();
    this._dragging = false;
    if (!this.disabled && !this.readonly && e.dataTransfer?.files) this.addFiles(e.dataTransfer.files);
  }
  #onDrag(e: DragEvent, on: boolean) {
    e.preventDefault();
    if (!this.disabled && !this.readonly) this._dragging = on;
  }

  #thumb(f: File) {
    if (!f.type.startsWith('image/')) return html`<span class="pm-file-thumb" aria-hidden="true">${f.name.split('.').pop()?.slice(0, 4).toUpperCase()}</span>`;
    let u = this.#urls.get(f);
    if (!u) { u = URL.createObjectURL(f); this.#urls.set(f, u); }
    return html`<img class="pm-file-thumb" src=${u} alt="" />`;
  }

  override render() {
    const hasCustom = this.childElementCount > 0 || !!this.textContent?.trim();
    // One error line: validation (custom error / required) first, else the last rejected-file message.
    const error = this.field.message || this._message;
    return html`<div class="pm-field" part="field">
      ${this.label ? html`<span class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} id=${`${this.#id}-l`} ?data-required=${this.required}>${this.label}</span>` : nothing}
      <div class="pm-dropzone" part="dropzone" role="button" tabindex=${this.disabled ? -1 : 0} ?data-dragging=${this._dragging} ?data-disabled=${this.disabled} ?data-readonly=${this.readonly}
        aria-labelledby=${[this.label ? `${this.#id}-l` : '', `${this.#id}-z`, this.accept || this.maxSize ? `${this.#id}-a` : ''].filter(Boolean).join(' ')} aria-describedby=${[this.hint ? this.field.hintId : '', error ? this.field.errorId : ''].filter(Boolean).join(' ') || nothing} aria-invalid=${this.field.invalid ? 'true' : nothing} aria-disabled=${this.disabled ? 'true' : nothing}
        @click=${this.#browse} @paste=${this.#onPaste} @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.#browse(); } }}
        @dragenter=${(e: DragEvent) => this.#onDrag(e, true)} @dragover=${(e: DragEvent) => this.#onDrag(e, true)} @dragleave=${(e: DragEvent) => this.#onDrag(e, false)} @drop=${this.#onDrop}>
        <span class="pm-dropzone-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg></span>
        <span id=${`${this.#id}-z`}>${hasCustom ? html`<slot></slot>` : html`<strong>Choose ${this.multiple ? 'files' : 'a file'}</strong> or drag ${this.multiple ? 'them' : 'it'} here`}</span>
        ${this.accept || this.maxSize ? html`<span class="pm-text-xs" id=${`${this.#id}-a`}>${[this.accept?.replace(/,/g, ', '), this.maxSize ? `up to ${this.#size(this.maxSize)}` : ''].filter(Boolean).join(' · ')}</span>` : nothing}
      </div>
      <input type="file" accept=${this.accept ?? nothing} capture=${this.capture ?? nothing} ?multiple=${this.multiple} ?disabled=${this.disabled} tabindex="-1" aria-hidden="true" @change=${this.#onPick} />
      ${this.hint ? html`<span class="pm-hint" id=${this.field.hintId} part="hint">${this.hint}</span>` : nothing}
      <span class="pm-error" id=${this.field.errorId} part="error" role="alert" ?hidden=${!error}>${error}</span>
      ${this.files.length ? html`<ul class="pm-file-list" part="list" aria-label="Selected files">
        ${this.files.map((f) => { const st = this.#state.get(f); return html`<li class="pm-file" part="file" data-status=${st?.status ?? nothing}>${this.#thumb(f)}
          <span style="min-inline-size: 0; display: grid; gap: 2px"><span class="pm-file-name">${f.name}</span>
            <span class="pm-file-meta">${this.#size(f.size)}${st?.status === 'done' ? ' · Uploaded' : st?.status === 'error' ? html` · <span class="pm-file-error">${st.message ?? 'Upload failed'}</span>` : st?.progress !== undefined ? ` · ${Math.round(st.progress)}%` : ''}</span>
            ${st?.status === 'uploading' && st.progress !== undefined ? html`<span class="pm-file-progress" role="progressbar" aria-label=${`Uploading ${f.name}`} aria-valuenow=${Math.round(st.progress)} aria-valuemin="0" aria-valuemax="100"><span style=${`inline-size:${st.progress}%`}></span></span>` : nothing}</span>
          ${this.readonly ? nothing : html`<button type="button" class="pm-input-action pm-tag-remove" style="position: static; margin: 0; inline-size: 2rem; block-size: 2rem; border: 0; background: none; color: inherit; cursor: pointer; border-radius: var(--pm-radius-sm)"
            aria-label=${`Remove ${f.name}`} @click=${() => this.removeFile(f)}>✕</button>`}</li>`; })}
      </ul>` : nothing}
    </div>`;
  }
}

defineElement('pm-file-upload', PmFileUpload);

declare global {
  interface HTMLElementTagNameMap {
    'pm-file-upload': PmFileUpload;
  }
}
