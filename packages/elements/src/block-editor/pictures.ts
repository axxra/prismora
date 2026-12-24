import { safeUrl } from '../safe-url';

/**
 * The address of a picture the document can keep, or undefined. What `safeUrl` takes; also `//host/…`, which is the
 * https address without its scheme, and what a browser makes from a file: a `blob:` address and an AVIF.
 */
export function pictureUrl(src: string): string | undefined {
  const url = src.trim();
  if (url.startsWith('//')) return safeUrl(`https:${url}`, 'image') && url;
  return safeUrl(url, 'image') ?? (/^(?:blob:|data:image\/(?:avif|jpg);base64,)/i.test(url) ? url : undefined);
}

/** A picture drawn again as a PNG: for the kinds a document cannot keep (an SVG, a BMP). Rejects when the browser cannot show it. */
export async function asPng(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  // An SVG can have no size of its own: then it gets the one a page gives it.
  canvas.width = img.naturalWidth || 300;
  canvas.height = img.naturalHeight || 150;
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL('image/png');
  if (!pictureUrl(png)) throw new Error('The picture cannot be drawn');
  return png;
}
