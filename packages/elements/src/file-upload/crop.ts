/**
 * The crop step of `<pm-file-upload crop>`: a frame of a fixed shape over the picture, which is moved and zoomed
 * under it. DOM-free: the numbers only. Sizes are in CSS pixels of the frame; the picture's top-left corner sits at
 * (`x`, `y`) from the frame's, drawn `scale` times its natural size.
 */

export interface Size { w: number; h: number }
export interface CropView { scale: number; x: number; y: number }
export interface CropRect { sx: number; sy: number; sw: number; sh: number }

/** How far in the picture can be zoomed past the size that just covers the frame. */
export const MAX_ZOOM = 8;

/**
 * The shape asked for: `"1"`, `"16/9"`, `"4:3"`, `"1.5"`. Empty, `"auto"` or text that is not a ratio means the
 * picture's own shape (`null`).
 */
export function parseRatio(value: string | null | undefined): number | null {
  const v = (value ?? '').trim();
  if (!v || v === 'auto') return null;
  const m = /^(\d+(?:\.\d+)?)\s*(?:[/:x]\s*(\d+(?:\.\d+)?))?$/.exec(v);
  if (!m) return null;
  const r = Number(m[1]) / (m[2] ? Number(m[2]) : 1);
  return Number.isFinite(r) && r > 0 ? r : null;
}

/** The frame: the shape `ratio`, as large as fits in `room`. */
export function frameSize(ratio: number, room: Size): Size {
  const w = Math.min(room.w, room.h * ratio);
  return { w: Math.round(w), h: Math.round(w / ratio) };
}

/** The scale at which the picture just covers the frame (no gap on any side). */
export const coverScale = (img: Size, frame: Size) => Math.max(frame.w / img.w, frame.h / img.h);

/** The view kept inside its limits: zoom between covering the frame and `MAX_ZOOM` times that, no gap at an edge. */
export function clampView(view: CropView, img: Size, frame: Size): CropView {
  const min = coverScale(img, frame);
  const scale = Math.min(Math.max(view.scale, min), min * MAX_ZOOM);
  const x = Math.min(0, Math.max(frame.w - img.w * scale, view.x));
  const y = Math.min(0, Math.max(frame.h - img.h * scale, view.y));
  return { scale, x, y };
}

/** The picture covering the frame, centred. */
export const centredView = (img: Size, frame: Size): CropView => {
  const scale = coverScale(img, frame);
  return clampView({ scale, x: (frame.w - img.w * scale) / 2, y: (frame.h - img.h * scale) / 2 }, img, frame);
};

/** Zoom to `scale`, keeping the point `at` of the frame (default its centre) over the same spot of the picture. */
export function zoomTo(view: CropView, scale: number, img: Size, frame: Size, at: { x: number; y: number } = { x: frame.w / 2, y: frame.h / 2 }): CropView {
  const k = scale / view.scale;
  return clampView({ scale, x: at.x - (at.x - view.x) * k, y: at.y - (at.y - view.y) * k }, img, frame);
}

/** Move the picture by (`dx`, `dy`) frame pixels. */
export const moveBy = (view: CropView, dx: number, dy: number, img: Size, frame: Size): CropView => clampView({ ...view, x: view.x + dx, y: view.y + dy }, img, frame);

/** How far zoomed in, from 0 (covering the frame) to 1 (`MAX_ZOOM`): what the zoom slider shows. */
export const zoomLevel = (view: CropView, img: Size, frame: Size) => {
  const min = coverScale(img, frame);
  return Math.log(view.scale / min) / Math.log(MAX_ZOOM);
};
/** The scale for a zoom level from 0 to 1. */
export const scaleAt = (level: number, img: Size, frame: Size) => coverScale(img, frame) * MAX_ZOOM ** Math.min(1, Math.max(0, level));

/** The part of the picture inside the frame, in the picture's own pixels. */
export function cropRect(view: CropView, img: Size, frame: Size): CropRect {
  const sx = Math.max(0, -view.x / view.scale);
  const sy = Math.max(0, -view.y / view.scale);
  return { sx, sy, sw: Math.min(img.w - sx, frame.w / view.scale), sh: Math.min(img.h - sy, frame.h / view.scale) };
}

/** The size of the cropped file: the crop at its own resolution, no side longer than `max`. */
export function outputSize(rect: CropRect, max = 4096): Size {
  const k = Math.min(1, max / Math.max(rect.sw, rect.sh));
  return { w: Math.max(1, Math.round(rect.sw * k)), h: Math.max(1, Math.round(rect.sh * k)) };
}

/** The file type to write: the picture's own when a canvas can write it, PNG otherwise. */
export const outputType = (type: string) => (['image/jpeg', 'image/png', 'image/webp'].includes(type) ? type : 'image/png');
