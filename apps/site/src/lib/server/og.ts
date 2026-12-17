/**
 * Social preview images (1200 × 630 PNG) rendered at build time: satori lays out the card, resvg rasterises it.
 * Text is laid out with static Inter / JetBrains Mono files (the renderer cannot read the variable woff2 fonts).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { clip } from '#lib/md.ts';
import { SITE_URL } from '@prismora/elements/version';

export interface OgCard {
  /** Small label above the heading ("Component · Forms"). */
  section: string;
  heading: string;
  description: string;
  /** Optional code line (a tag, a command). */
  code?: string | undefined;
  /** Path shown in the footer. */
  path: string;
}

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

const require = createRequire(join(process.cwd(), 'package.json'));
const file = (spec: string) => readFileSync(require.resolve(spec));
let fonts: { name: string; data: Buffer; weight: 400 | 600 | 700 | 800; style: 'normal' }[] | undefined;
const loadFonts = () => (fonts ??= [
  { name: 'Inter', data: file('@fontsource/inter/files/inter-latin-400-normal.woff'), weight: 400, style: 'normal' },
  { name: 'Inter', data: file('@fontsource/inter/files/inter-latin-600-normal.woff'), weight: 600, style: 'normal' },
  { name: 'Inter', data: file('@fontsource/inter/files/inter-latin-800-normal.woff'), weight: 800, style: 'normal' },
  { name: 'Mono', data: file('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff'), weight: 600, style: 'normal' },
]);
let mark: string | undefined;
const markUri = () => (mark ??= `data:image/svg+xml;base64,${Buffer.from(file('@prismora/brand/mark.svg')).toString('base64')}`);

type Child = Node | string | false | undefined;
/** An element as satori reads it (React's element shape: type, props and a key). */
interface Node { type: string; key: null; props: Record<string, unknown> & { children?: Child | Child[] } }
const h = (type: string, style: Record<string, unknown>, ...children: Child[]): Node =>
  ({ type, key: null, props: { style, children: children.filter((c) => c !== false && c !== undefined) } });
const img = (props: Record<string, unknown>): Node => ({ type: 'img', key: null, props });

const SPECTRUM = 'linear-gradient(90deg, #ff6b9a, #ffb84d, #f7e463, #4fd1a5, #3f8dff, #7c5cff)';

function card(c: OgCard): Node {
  const size = c.heading.length > 34 ? 60 : c.heading.length > 22 ? 72 : 84;
  return h('div', {
    width: OG_WIDTH, height: OG_HEIGHT, display: 'flex', flexDirection: 'column', position: 'relative', fontFamily: 'Inter', color: '#fff',
    backgroundColor: '#0d0b1c',
    backgroundImage: 'radial-gradient(circle at 88% 12%, rgba(124, 92, 255, 0.55), rgba(124, 92, 255, 0) 46%), radial-gradient(circle at 100% 100%, rgba(47, 214, 232, 0.32), rgba(47, 214, 232, 0) 42%), radial-gradient(circle at 0% 100%, rgba(240, 139, 208, 0.22), rgba(240, 139, 208, 0) 40%)',
  },
    img({ src: markUri(), width: 430, height: 430, style: { position: 'absolute', right: -40, top: 120, opacity: 0.16 } }),
    h('div', { display: 'flex', flexDirection: 'column', flexGrow: 1, padding: '64px 72px 0' },
      h('div', { display: 'flex', alignItems: 'center', gap: 16 },
        img({ src: markUri(), width: 54, height: 54 }),
        h('span', { fontSize: 36, fontWeight: 800, letterSpacing: -1 }, 'prismora'),
      ),
      h('div', { display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: 'center', gap: 22, maxWidth: 940 },
        h('span', { fontSize: 24, fontWeight: 600, letterSpacing: 3, textTransform: 'uppercase', color: '#b9a8ff' }, c.section),
        h('span', { fontSize: size, fontWeight: 800, lineHeight: 1.04, letterSpacing: -2 }, clip(c.heading, 70)),
        h('span', { fontSize: 29, lineHeight: 1.4, color: '#cfcbe4' }, clip(c.description, 135)),
        c.code ? h('div', { display: 'flex' },
          h('span', { fontFamily: 'Mono', fontSize: 25, fontWeight: 600, color: '#e4dcff', padding: '10px 18px', borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)' }, clip(c.code, 60))) : false,
      ),
      h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 0 34px', fontSize: 24, color: '#a7a2c4' },
        h('span', { fontWeight: 600, color: '#fff' }, new URL(SITE_URL).host),
        h('span', {}, c.path === '/' ? 'Design system for every framework' : c.path),
      ),
    ),
    h('div', { display: 'flex', height: 10, backgroundImage: SPECTRUM }),
  );
}

/** Render one preview card to PNG bytes. */
export async function renderOg(c: OgCard): Promise<Uint8Array> {
  const svg = await satori(card(c), { width: OG_WIDTH, height: OG_HEIGHT, fonts: loadFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH }, font: { loadSystemFonts: false } }).render().asPng();
}

/**
 * Full-bleed square PNG of an app icon SVG (iOS and Android mask the corners themselves; rounded corners baked into
 * the artwork would show as black or white edges).
 */
export function renderIcon(spec: string, size: number): Uint8Array {
  const svg = file(spec).toString().replace(/(<rect\b[^>]*?)\srx="[\d.]+"/, '$1');
  return new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } }).render().asPng();
}
