import type { ThemeConfig } from './config';
import { parseThemeConfig } from './validate';
export { parseThemeConfig };

/**
 * Encode a theme config for a share URL: JSON → deflate-raw → base64url.
 * Uses CompressionStream (browsers, Bun, Node ≥ 18).
 */
export async function encodeTheme(config: ThemeConfig): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  const compressed = await pipe(bytes, new CompressionStream('deflate-raw'));
  return `1.${toBase64Url(compressed)}`;
}

export async function decodeTheme(encoded: string): Promise<ThemeConfig> {
  const [version, data] = encoded.split('.', 2);
  if (version !== '1' || !data || data.length > 1024 * 1024) throw new Error('Unsupported theme link');
  const bytes = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'));
  return parseThemeConfig(JSON.parse(new TextDecoder().decode(bytes)));
}

/** Extract the encoded theme from a full generator URL (`…/generator#t=1.xxxx` or `?t=`). */
export function themeParamFromUrl(url: string): string | null {
  const u = new URL(url);
  const fromHash = new URLSearchParams(u.hash.slice(1)).get('t');
  return fromHash ?? u.searchParams.get('t');
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  let size = 0;
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > 1024 * 1024) throw new Error('Theme is too large');
      controller.enqueue(chunk);
    },
  }));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
