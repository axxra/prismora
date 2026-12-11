/**
 * The messages between a page and the preview in its frame (`/examples/<id>/preview`, `/components/<tag>/preview`):
 * the frame sends the display options and the playground's props, the preview says when it is ready for them. Only
 * same-origin messages from the expected window count, and only ones of these shapes.
 */
import type { IncomingOptions, PreviewOptions, PropValues } from './preview.ts';

export type PreviewMessage =
  | { type: 'pm-preview-options'; options: IncomingOptions }
  | { type: 'pm-preview-props'; props: Record<string, unknown> }
  | { type: 'pm-preview-ready' };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isOptions = (v: unknown): v is IncomingOptions =>
  isRecord(v) && Object.values(v).every((x) => x === undefined || x === null || typeof x === 'string');

/** Whether `data` is one of the preview messages (and its payload has the right shape). */
export function isPreviewMessage(data: unknown): data is PreviewMessage {
  if (!isRecord(data)) return false;
  if (data.type === 'pm-preview-ready') return true;
  if (data.type === 'pm-preview-options') return isOptions(data.options);
  if (data.type === 'pm-preview-props') return isRecord(data.props);
  return false;
}

/** The preview message an event carries, if it came from `from` on this site; otherwise undefined. */
export function previewMessage(e: MessageEvent, from: MessageEventSource | null | undefined): PreviewMessage | undefined {
  return e.origin === location.origin && !!from && e.source === from && isPreviewMessage(e.data) ? e.data : undefined;
}

/** To the preview in a frame: the display options to draw with. */
export function sendOptions(to: Window | null | undefined, options: PreviewOptions): void {
  to?.postMessage({ type: 'pm-preview-options', options: { ...options } } satisfies PreviewMessage, location.origin);
}

/** To the preview in a frame: the playground's props. */
export function sendProps(to: Window | null | undefined, props: PropValues): void {
  to?.postMessage({ type: 'pm-preview-props', props: { ...props } } satisfies PreviewMessage, location.origin);
}

/** On the preview's `<html>` once it is ready: what a page that starts listening after the message reads. */
const READY = 'data-pm-preview-ready';

/**
 * From the preview to the page that framed it: ready for the options (sent again then). The message reaches only a
 * page that is already listening, so the preview also marks its own document, for a page that starts later.
 */
export function sendReady(): void {
  document.documentElement.setAttribute(READY, '');
  parent.postMessage({ type: 'pm-preview-ready' } satisfies PreviewMessage, location.origin);
}

/** Whether the preview in `frame` has already said it is ready. A frame that can't be read has not. */
export function previewReady(frame: HTMLIFrameElement | undefined): boolean {
  try {
    return frame?.contentDocument?.documentElement.hasAttribute(READY) ?? false;
  } catch {
    return false;
  }
}
