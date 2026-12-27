import type { On } from '../listener';
import toneCss from '../styles/tone';
import utilityCss from '../styles/utilities';
import { announce, modalAround } from '../announce';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { defineElement } from '../base';
import { byteSize } from '../byte-size';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import { elementLocale } from '../locale';
import { pressInside } from '../page-label';
import {
  centredView, cropRect, frameSize, moveBy, outputSize, outputType, parseRatio, scaleAt, zoomLevel, zoomTo,
  type CropView, type Size,
} from '../file-upload/crop';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import cropCss from '../styles/crop';
import dialogCss from '../styles/dialog';
import fieldCss from '../styles/field';
import fileCss from '../styles/file-upload';
import overlayCss from '../styles/overlay';
import { takeTransition } from '../floating';
import sliderCss from '../styles/slider';
import type { TransitionName } from '../transition';
import { lineIcon } from '../named-icon';
import { CLOSE } from '../shapes';
import { openModal } from '../top-layer';

/** Text of the crop step; override any of it with the `strings` property (e.g. for translations). `{name}` is filled in. */
export const CROP_STRINGS = {
  title: 'Crop picture',
  frame: 'Picture inside the frame',
  hint: 'Drag the picture, or use the arrow keys, to move it. Zoom with the slider, the wheel, a pinch, or + and −.',
  zoom: 'Zoom',
  apply: 'Apply',
  cancel: 'Cancel',
  edit: 'Crop {name}',
} as const;
export type CropStrings = Record<keyof typeof CROP_STRINGS, string>;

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
  'pm-reject': { file: File; reason: 'type' | 'size' | 'count' | 'unreadable' };
  'pm-crop': { file: File; original: File };
}

interface UploadState { progress?: number | undefined; status: 'uploading' | 'done' | 'error'; message?: string | undefined }

/** A picture a canvas can crop (an SVG is drawn at any size already, and may not be read back). */
const croppable = (f: File) => f.type.startsWith('image/') && f.type !== 'image/svg+xml';

/**
 * File upload: drag-and-drop zone, file picker and paste (Ctrl/⌘+V on the focused zone), with type/size/count
 * checks, image previews and a removable file list.
 *
 * Show upload progress per file with `setProgress(file, %)` and `setStatus(file, 'done' | 'error', message)`.
 * `capture` opens the camera on phones. Form-associated: submits the chosen files under `name`.
 *
 * `crop` adds a crop step for pictures: each one opens in a dialog with a frame of the shape asked for (`crop="1"`
 * square, `"16/9"`, `"4:3"`; empty for the picture's own shape). The picture is dragged, zoomed (slider, wheel,
 * pinch) and moved with the arrow keys under the frame; Apply keeps the cropped picture (drawn on a canvas, in the
 * picture's own type) instead of the original, Cancel leaves it out. A cropped picture in the list can be cropped
 * again from the original. A picture that the browser cannot open (some formats of a camera, a damaged file, a policy
 * without `blob:` in `img-src`) is refused, so no picture comes in uncropped. The dialog's text is in `strings`
 * (`CROP_STRINGS`).
 * @tag pm-file-upload
 * @slot - Custom drop-zone text.
 * @csspart crop - The crop dialog.
 * @fires pm-change - Files added or removed.
 * @fires pm-reject - A file was refused: wrong type, too large, more files than allowed, or (`unreadable`) a picture for the crop step that the browser cannot open.
 * @fires pm-crop - A picture was cropped: the cropped `file` and the `original`.
 * @example <pm-file-upload label="Attachments" accept="image/*,.pdf" multiple max-size="5242880"></pm-file-upload>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its crop dialog opens and closes (default scale).
 */
export class PmFileUpload extends PmFieldElement<PmFileUploadEvents> {
  static override componentName = 'file-upload';
  static override styles = [...PmFieldElement.styles, toneCss, utilityCss, transitionSheet, fieldCss, fileCss, buttonCss, overlayCss, dialogCss, sliderCss, cropCss, css`:host { display: block; } input[type=file] { display: none; }`];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    name: { reflect: true }, label: {}, hint: {}, error: {}, accept: {}, multiple: { type: Boolean }, maxSize: { type: Number, attribute: 'max-size' },
    maxFiles: { type: Number, attribute: 'max-files' }, disabled: { type: Boolean, reflect: true }, required: { type: Boolean, reflect: true },
    files: { attribute: false }, capture: {}, hideLabel: { type: Boolean, attribute: 'hide-label' }, _dragging: { state: true }, _rejections: { state: true },
    crop: {}, strings: { attribute: false }, _crop: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Crop pictures before they are added: the frame's shape (`"1"`, `"16/9"`, `"4:3"`), or empty for the picture's own. */
  declare crop?: string | undefined;
  /** Text of the crop step; see `CROP_STRINGS`. */
  declare strings: Partial<CropStrings>;
  /** The picture being cropped: its file, the file it replaces (when cropped again), its address, sizes and view. */
  declare _crop: { file: File; replaces?: File | undefined; url: string; img: Size; frame: Size; view: CropView } | null;
  /** Pictures waiting for their crop step. */
  #queue: File[] = [];
  /** The original of each cropped picture, to crop it again from the whole picture. */
  #originals = new WeakMap<File, File>();
  #pointers = new Map<number, { x: number; y: number }>();
  #image?: HTMLImageElement | undefined;
  /** Phones: open the camera directly (`user` front, `environment` back). */
  declare capture?: 'user' | 'environment' | undefined;
  #state = new Map<File, UploadState>();
  /** Upload progress 0–100 for a file (shows a bar; 100 marks it done). */
  setProgress(file: File, percent: number) {
    const p = Math.max(0, Math.min(100, percent));
    this.#mark(file, { ...this.#state.get(file), progress: p, status: p >= 100 ? 'done' : 'uploading' });
  }
  /** Mark a file done or failed (with a message shown under it). */
  setStatus(file: File, status: 'uploading' | 'done' | 'error', message?: string) {
    this.#mark(file, { ...this.#state.get(file), status, message });
  }
  /** How uploads ended since the last draw: a screen reader is told, once for each. */
  #news: string[] = [];
  #mark(file: File, state: UploadState) {
    const before = this.#ended(this.#state.get(file));
    this.#state.set(file, state);
    const now = this.#ended(state);
    if (now && now !== before && this.files.includes(file)) this.#news.push(`${file.name}: ${now}`);
    this.requestUpdate();
  }
  #ended(state?: UploadState) { return state?.status === 'done' ? translate(this, 'Uploaded') : state?.status === 'error' ? state.message ?? translate(this, 'Upload failed') : ''; }
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (this.#news.length) announce(modalAround(this) ?? document.body, this.#news.splice(0).join('. '));
  }
  #onPaste = (e: ClipboardEvent) => {
    const files = [...(e.clipboardData?.files ?? [])];
    if (!files.length || this.off || this.readonly) return;
    e.preventDefault();
    this.addFiles(files);
  };
  /** Form field name: the files are submitted under it (default "files"). */
  declare name?: string | undefined;
  /** Visible label (use `hide-label` to hide it visually). */
  declare label?: string | undefined;
  /** Help text under the drop zone, linked to it for screen readers. */
  declare hint?: string | undefined;
  /** Allowed types, like the native attribute: ".pdf,image/*". */
  declare accept?: string | undefined;
  /** Accept more than one file. */
  declare multiple: boolean;
  /** Maximum size per file, in bytes. */
  declare maxSize?: number | undefined;
  /** Most files accepted when `multiple` is set. */
  declare maxFiles?: number | undefined;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  /** Custom error message (such as the server's refusal). It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** The form cannot be submitted until a file is chosen. */
  declare required: boolean;
  /** Selected files. */
  declare files: File[];
  declare _dragging: boolean;
  declare _rejections: { name: string; reason: PmFileUploadEvents['pm-reject']['reason']; limit: number }[];
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.files.length && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please choose a file.'), anchor: () => this.renderRoot.querySelector<HTMLElement>('.pm-dropzone'),
  });
  #id = 'file';
  /** A size as text, in the language around the element. */
  #size(n: number) { return byteSize(n, elementLocale(this)); }
  #urls = new Map<File, string>();

  constructor() { super(); pressInside(this, () => this.#browse()); this.multiple = false; this.disabled = false; this.required = false; this.hideLabel = false; this.files = []; this._dragging = false; this._rejections = []; this.strings = {}; this._crop = null; }

  formResetCallback() { this.files = []; this.resetDone(); }
  override disconnectedCallback() {
    super.disconnectedCallback();
    for (const u of this.#urls.values()) URL.revokeObjectURL(u);
    this.#urls.clear();
    if (this._crop) URL.revokeObjectURL(this._crop.url);
    this._crop = null;
    this.#image = undefined;
    this.#queue = [];
  }

  #t(key: keyof CropStrings, name = '') { return (this.strings?.[key] ?? translate(this, CROP_STRINGS[key])).replace(/\{name\}/g, () => name); }
  get #cropping() { return this.crop != null; }
  get #dialog() { return this.renderRoot.querySelector<HTMLDialogElement>('.pm-crop'); }

  /** Open the crop step for the next picture waiting for it. */
  async #cropNext(replaces?: File, source?: File) {
    // Keep the queue intact during decode. Disconnect clears the image, even if the host returns before decode ends.
    if (this.#image) return;
    const file = source ?? this.#queue.shift();
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    this.#image = img;
    img.src = url;
    try { await img.decode(); } catch {
      URL.revokeObjectURL(url);
      if (this.#image !== img) return;
      this.#image = undefined;
      // It cannot be cropped, so it does not come in as if it had been. One that is in the list stays as it is.
      this._rejections = [...this._rejections, { name: file.name, reason: 'unreadable', limit: 0 }];
      if (!replaces) this.emit('pm-reject', { file, reason: 'unreadable' });
      void this.#cropNext();
      return;
    }
    if (this.#image !== img) { URL.revokeObjectURL(url); return; }
    const natural = { w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
    this._crop = { file, replaces, url, img: natural, frame: { w: 1, h: 1 }, view: { scale: 1, x: 0, y: 0 } };
    await this.updateComplete;
    const dialog = this.#dialog;
    if (!dialog?.isConnected || this.#image !== img) return;
    takeTransition(dialog);
    if (!dialog.open) openModal(dialog);
    this.#fit();
    dialog.querySelector<HTMLElement>('.pm-crop-frame')?.focus();
  }

  /** The frame as large as the dialog allows, in the shape asked for, with the picture covering it. */
  #fit() {
    const c = this._crop;
    const stage = this.renderRoot.querySelector<HTMLElement>('.pm-crop-stage');
    if (!c || !stage) return;
    const ratio = parseRatio(this.crop) ?? c.img.w / c.img.h;
    const room = { w: Math.max(120, stage.clientWidth), h: Math.max(120, Math.min(innerHeight * 0.5, 22 * 16)) };
    const frame = frameSize(ratio, room);
    this._crop = { ...c, frame, view: centredView(c.img, frame) };
  }

  #setView(view: CropView) { if (this._crop) this._crop = { ...this._crop, view }; }

  #finishCrop(apply: boolean) {
    const c = this._crop;
    if (!c) return;
    const done = (file?: File) => {
      if (this._crop?.url !== c.url) return;
      URL.revokeObjectURL(c.url);
      this._crop = null;
      this.#image = undefined;
      const dialog = this.#dialog;
      if (dialog?.open) dialog.close();
      if (file) {
        const original = this.#originals.get(c.file) ?? c.file;
        this.#originals.set(file, original);
        if (c.replaces) {
          this.files = this.files.map((f) => (f === c.replaces ? file : f));
          this.emit('pm-change', { files: this.files });
        } else this.#add([file]);
        this.emit('pm-crop', { file, original });
      }
      if (this.#queue.length) void this.#cropNext();
      else this.renderRoot.querySelector<HTMLElement>('.pm-dropzone')?.focus();
    };
    if (!apply || !this.#image) { done(); return; }
    const rect = cropRect(c.view, c.img, c.frame);
    const size = outputSize(rect);
    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    canvas.getContext('2d')?.drawImage(this.#image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, size.w, size.h);
    const type = outputType(c.file.type);
    canvas.toBlob((blob) => {
      if (!blob) { done(); return; }
      const name = type === c.file.type ? c.file.name : c.file.name.replace(/\.[^.]+$/, '') + '.png';
      done(new File([blob], name, { type, lastModified: Date.now() }));
    }, type, 0.92);
  }

  #onCropKey(e: KeyboardEvent) {
    const c = this._crop;
    if (!c) return;
    const step = e.shiftKey ? 50 : 10;
    // The keys move the frame over the picture: Right shows more of the right, so the picture moves left.
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const move = moves[e.key];
    if (move) { e.preventDefault(); this.#setView(moveBy(c.view, move[0], move[1], c.img, c.frame)); return; }
    const level = zoomLevel(c.view, c.img, c.frame);
    if (e.key === '+' || e.key === '=') { e.preventDefault(); this.#setView(zoomTo(c.view, scaleAt(level + 0.1, c.img, c.frame), c.img, c.frame)); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); this.#setView(zoomTo(c.view, scaleAt(level - 0.1, c.img, c.frame), c.img, c.frame)); }
    else if (e.key === '0') { e.preventDefault(); this.#setView(centredView(c.img, c.frame)); }
    else if (e.key === 'Enter') { e.preventDefault(); this.#finishCrop(true); }
  }

  #onPointerDown(e: On<HTMLElement, PointerEvent>) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  #onPointerMove(e: On<HTMLElement, PointerEvent>) {
    const c = this._crop;
    const last = this.#pointers.get(e.pointerId);
    if (!c || !last) return;
    const [o, ...more] = [...this.#pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    if (o && !more.length) {
      // Two fingers: the distance between them zooms, about the point between them.
      const before = Math.hypot(last.x - o.x, last.y - o.y);
      const after = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      const box = e.currentTarget.getBoundingClientRect();
      if (before > 0) this.#setView(zoomTo(c.view, c.view.scale * (after / before), c.img, c.frame, { x: (e.clientX + o.x) / 2 - box.left, y: (e.clientY + o.y) / 2 - box.top }));
    } else this.#setView(moveBy(c.view, e.clientX - last.x, e.clientY - last.y, c.img, c.frame));
    this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  #onPointerUp(e: PointerEvent) { this.#pointers.delete(e.pointerId); }
  #onWheel = {
    handleEvent: (e: On<HTMLElement, WheelEvent>) => {
      const c = this._crop;
      if (!c) return;
      e.preventDefault();
      const box = e.currentTarget.getBoundingClientRect();
      this.#setView(zoomTo(c.view, c.view.scale * Math.exp(-e.deltaY / 500), c.img, c.frame, { x: e.clientX - box.left, y: e.clientY - box.top }));
    },
    passive: false,
  };

  #renderCrop() {
    const c = this._crop;
    const v = c?.view;
    // The slider's fill follows the zoom (a plain .pm-slider paints its fill up to --pm-value).
    const level = c && v ? zoomLevel(v, c.img, c.frame) : 0;
    return html`<dialog class="pm-dialog pm-crop" part="crop" aria-labelledby=${`${this.#id}-ct`}
      @cancel=${(e: Event) => { e.preventDefault(); this.#finishCrop(false); }}>
      <header><h2 id=${`${this.#id}-ct`}>${this.#t('title')}</h2></header>
      <div class="pm-dialog-body">
        <div class="pm-crop-stage">
          ${c && v ? html`<div class="pm-crop-frame" tabindex="0" role="group" aria-roledescription=${translate(this, 'crop frame')} aria-label=${this.#t('frame')} aria-describedby=${`${this.#id}-ch`}
            style=${`inline-size:${c.frame.w}px;block-size:${c.frame.h}px`}
            @keydown=${this.#onCropKey} @pointerdown=${this.#onPointerDown} @pointermove=${this.#onPointerMove} @pointerup=${this.#onPointerUp} @pointercancel=${this.#onPointerUp} @wheel=${this.#onWheel}>
            <img class="pm-crop-img" src=${c.url} alt="" draggable="false"
              style=${`inline-size:${c.img.w}px;block-size:${c.img.h}px;transform:translate(${v.x}px, ${v.y}px) scale(${v.scale})`} />
            <span class="pm-crop-grid" aria-hidden="true"></span>
          </div>` : nothing}
        </div>
        <label class="pm-crop-zoom"><span>${this.#t('zoom')}</span>
          <input type="range" class="pm-slider" min="0" max="1" step="0.01" .value=${String(level)} style=${`--pm-value: ${level * 100}%`}
            @input=${(e: On<HTMLInputElement>) => { const cc = this._crop; if (cc) this.#setView(zoomTo(cc.view, scaleAt(Number(e.currentTarget.value), cc.img, cc.frame), cc.img, cc.frame)); }} /></label>
        <p class="pm-crop-hint" id=${`${this.#id}-ch`}>${this.#t('hint')}</p>
      </div>
      <footer>
        <button type="button" class="pm-button" data-variant="outline" data-tone="neutral" @click=${() => this.#finishCrop(false)}>${this.#t('cancel')}</button>
        <button type="button" class="pm-button" @click=${() => this.#finishCrop(true)}>${this.#t('apply')}</button>
      </footer>
    </dialog>`;
  }

  protected override syncFormValue() {
    const data = new FormData();
    if (this.name) for (const f of this.files) data.append(this.name, f);
    this.internals.setFormValue(this.name && this.files.length ? data : null, null);
  }

  /** Add files (validated); returns the accepted ones. Works while `readonly` (code may add files). */
  addFiles(list: Iterable<File>): File[] {
    const accepted: File[] = [];
    const reasons: typeof this._rejections = [];
    for (const file of list) {
      const max = this.multiple ? (this.maxFiles ?? Infinity) : 1;
      let reason: 'type' | 'size' | 'count' | undefined;
      if (!acceptsFile(file, this.accept)) reason = 'type';
      else if (this.maxSize && file.size > this.maxSize) reason = 'size';
      else if (this.multiple && this.files.length + accepted.length >= max) reason = 'count';
      if (reason) {
        // Keep only text and limits, so a locale change can relabel a rejection without retaining a File.
        reasons.push({ name: file.name, reason, limit: reason === 'size' ? this.maxSize ?? 0 : max });
        this.emit('pm-reject', { file, reason });
        continue;
      }
      accepted.push(file);
      if (!this.multiple) break;
    }
    // Pictures take their crop step first, one after another; the rest are added at once.
    const later = this.#cropping ? accepted.filter(croppable) : [];
    this.#add(accepted.filter((f) => !later.includes(f)));
    this._rejections = reasons;
    if (later.length) { this.#queue.push(...later); void this.#cropNext(); }
    return accepted;
  }

  #add(list: File[]) {
    if (!list.length) return;
    this.files = this.multiple ? [...this.files, ...list] : list.slice(0, 1);
    this.emit('pm-change', { files: this.files });
  }

  /** Remove a chosen file. */
  removeFile(file: File) {
    this.files = this.files.filter((f) => f !== file);
    this.#state.delete(file);
    const u = this.#urls.get(file);
    if (u) { URL.revokeObjectURL(u); this.#urls.delete(file); }
    this.emit('pm-change', { files: this.files });
  }

  #browse() { if (!this.off && !this.readonly) this.renderRoot.querySelector<HTMLInputElement>('input[type=file]')?.click(); }
  #onPick(e: On<HTMLInputElement>) { const i = e.currentTarget; if (i.files) this.addFiles(i.files); i.value = ''; }
  #onDrop(e: DragEvent) {
    e.preventDefault();
    this._dragging = false;
    if (!this.off && !this.readonly && e.dataTransfer?.files) this.addFiles(e.dataTransfer.files);
  }
  #onDrag(e: DragEvent, on: boolean) {
    e.preventDefault();
    if (!this.off && !this.readonly) this._dragging = on;
  }

  #thumb(f: File) {
    if (!f.type.startsWith('image/')) return html`<span class="pm-file-thumb" aria-hidden="true">${f.name.split('.').pop()?.slice(0, 4).toUpperCase()}</span>`;
    let u = this.#urls.get(f);
    if (!u) { u = URL.createObjectURL(f); this.#urls.set(f, u); }
    return html`<img class="pm-file-thumb" src=${u} alt="" />`;
  }

  override render() {
    // One error line: validation (custom error / required) first, else the last rejected-file message.
    const error = this.field.message || this._rejections.map(({ name, reason, limit }) => reason === 'type'
      ? translate(this, '{name}: file type not allowed', { name })
      : reason === 'size' ? translate(this, '{name}: larger than {size}', { name, size: this.#size(limit) })
      : reason === 'unreadable' ? translate(this, '{name}: this picture cannot be opened', { name })
      : translate(this, '{name}: limit of {n} files', { name, n: limit })).join('. ');
    const [label, own] = this.named(this.label);
    return html`<div class="pm-field" part="field">
      ${label ? html`<span class=${this.hideLabel || !own ? 'pm-visually-hidden' : 'pm-label'} id=${`${this.#id}-l`} ?data-required=${this.required}>${label}</span>` : nothing}
      <div class="pm-dropzone" part="dropzone" role="button" tabindex=${this.off ? -1 : 0} ?data-dragging=${this._dragging} ?data-disabled=${this.off} ?data-readonly=${this.readonly}
        aria-labelledby=${[label ? `${this.#id}-l` : '', `${this.#id}-z`, this.accept || this.maxSize ? `${this.#id}-a` : ''].filter(Boolean).join(' ')} aria-describedby=${[this.hint ? this.field.hintId : '', error ? this.field.errorId : ''].filter(Boolean).join(' ') || nothing} aria-invalid=${this.field.invalid ? 'true' : nothing} aria-disabled=${this.off ? 'true' : nothing}
        @click=${this.#browse} @paste=${this.#onPaste} @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.#browse(); } }}
        @dragenter=${(e: DragEvent) => this.#onDrag(e, true)} @dragover=${(e: DragEvent) => this.#onDrag(e, true)} @dragleave=${(e: DragEvent) => this.#onDrag(e, false)} @drop=${this.#onDrop}>
        <span class="pm-dropzone-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg></span>
        <span id=${`${this.#id}-z`}><slot>${translate(this, this.multiple ? 'Choose files or drag them here' : 'Choose a file or drag it here')}</slot></span>
        ${this.accept || this.maxSize ? html`<span class="pm-text-xs" id=${`${this.#id}-a`}>${[this.accept?.replace(/,/g, ', '), this.maxSize ? translate(this, 'up to {size}', { size: this.#size(this.maxSize) }) : ''].filter(Boolean).join(' · ')}</span>` : nothing}
      </div>
      <input type="file" accept=${this.accept ?? nothing} capture=${this.capture ?? nothing} ?multiple=${this.multiple} ?disabled=${this.off} tabindex="-1" aria-hidden="true" @change=${this.#onPick} />
      ${this.hint ? html`<span class="pm-hint" id=${this.field.hintId} part="hint">${this.hint}</span>` : nothing}
      <span class="pm-error" id=${this.field.errorId} part="error" role="alert" ?hidden=${!error}>${error}</span>
      ${this.files.length ? html`<ul class="pm-file-list" part="list" aria-label=${translate(this, 'Selected files')}>
        ${this.files.map((f) => { const st = this.#state.get(f); return html`<li class="pm-file" part="file" data-status=${st?.status ?? nothing}>${this.#thumb(f)}
          <span style="min-inline-size: 0; display: grid; gap: var(--pm-space-0-5)"><span class="pm-file-name">${f.name}</span>
            <span class="pm-file-meta">${this.#size(f.size)}${st?.status === 'done' ? ` · ${this.#ended(st)}` : st?.status === 'error' ? html` · <span class="pm-file-error">${this.#ended(st)}</span>` : st?.progress !== undefined ? ` · ${Math.round(st.progress)}%` : ''}</span>
            ${st?.status === 'uploading' && st.progress !== undefined ? html`<span class="pm-file-progress" role="progressbar" aria-label=${translate(this, 'Uploading {name}', { name: f.name })} aria-valuenow=${Math.round(st.progress)} aria-valuemin="0" aria-valuemax="100"><span style=${`inline-size:${st.progress}%`}></span></span>` : nothing}</span>
          ${this.readonly ? nothing : html`${this.#cropping && croppable(f) ? html`<button type="button" class="pm-button pm-file-crop" ?disabled=${this.off} data-variant="ghost" data-tone="neutral" data-size="sm"
            aria-label=${this.#t('edit', f.name)} title=${this.#t('edit', f.name)} @click=${() => void this.#cropNext(f, this.#originals.get(f) ?? f)}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"></path><path d="M18 22V8a2 2 0 0 0-2-2H2"></path></svg></button>` : nothing}<button type="button" class="pm-input-action" ?disabled=${this.off} style="inline-size: var(--pm-control-height-sm); block-size: var(--pm-control-height-sm)"
            aria-label=${translate(this, 'Remove {label}', { label: f.name })} @click=${() => this.removeFile(f)}>${lineIcon(CLOSE)}</button>`}</li>`; })}
      </ul>` : nothing}
      ${this.#cropping ? this.#renderCrop() : nothing}
    </div>`;
  }
}

defineElement('pm-file-upload', PmFileUpload);

declare global {
  interface HTMLElementTagNameMap {
    'pm-file-upload': PmFileUpload;
  }
}
