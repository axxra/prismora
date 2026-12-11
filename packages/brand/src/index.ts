/**
 * Prismora brand: the single source of truth for the mark's geometry and colours.
 * Every SVG in this package, the site's static copies and the hero illustration are generated from here
 * (`bun run build:brand`); `test/brand.test.ts` fails if any copy drifts.
 */

/** 64×64 viewBox. Rounded equilateral crystal. */
export const OUTLINE = 'M34.70 9.79 L56.30 48.21 Q59 53 53.50 53.00 L10.50 53.00 Q5 53 7.70 48.21 L29.30 9.79 Q32 5 34.70 9.79Z';
/** Facets meet at the centroid-ish apex point (clipped by OUTLINE). */
export const FACETS = {
  left: 'M32 0 L0 58 L32 39.5 Z',
  right: 'M32 0 L64 58 L32 39.5 Z',
  bottom: 'M0 58 L64 58 L32 39.5 Z',
} as const;
/** Light edges where facets meet. */
export const EDGES = 'M32 39.5 L32 4 M32 39.5 L6 53 M32 39.5 L58 53';
/** Four-point spark (the "light"). */
export const SPARK = 'M51 6 Q51.6 10.4 56 11 Q51.6 11.6 51 16 Q50.4 11.6 46 11 Q50.4 10.4 51 6 Z';

export const COLORS = {
  left: ['#ffe0f1', '#f08bd0', '#b07cff'],
  right: ['#a48bff', '#4a2bd9'],
  bottom: ['#7c5cff', '#3f8dff', '#2fd6e8'],
  spark: '#ffd34d',
  /** Brand seed = the design system's default seed. */
  seed: '#7c5cff',
  appBg: ['#2a1f5c', '#0d0a1f'],
} as const;

/** Full-colour mark. `id` keeps gradient ids unique when several marks share a document. */
export function markSvg({ id = 'pm-mark', title = 'Prismora', spark = true }: { id?: string; title?: string | null; spark?: boolean } = {}): string {
  const stops = (c: readonly string[]) => c.map((col, i) => `<stop offset="${c.length === 1 ? 0 : +(i / (c.length - 1)).toFixed(2)}" stop-color="${col}"/>`).join('');
  const a11y = title ? ` role="img" aria-labelledby="${id}-t"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${a11y}>
  ${title ? `<title id="${id}-t">${title}</title>\n  ` : ''}<defs>
    <clipPath id="${id}-clip"><path d="${OUTLINE}"/></clipPath>
    <linearGradient id="${id}-l" x1="20" y1="10" x2="18" y2="50" gradientUnits="userSpaceOnUse">${stops(COLORS.left)}</linearGradient>
    <linearGradient id="${id}-r" x1="34" y1="8" x2="56" y2="50" gradientUnits="userSpaceOnUse">${stops(COLORS.right)}</linearGradient>
    <linearGradient id="${id}-b" x1="6" y1="53" x2="58" y2="45" gradientUnits="userSpaceOnUse">${stops(COLORS.bottom)}</linearGradient>
  </defs>
  <g clip-path="url(#${id}-clip)">
    <path d="${FACETS.left}" fill="url(#${id}-l)"/>
    <path d="${FACETS.right}" fill="url(#${id}-r)"/>
    <path d="${FACETS.bottom}" fill="url(#${id}-b)"/>
    <path d="${EDGES}" stroke="#fff" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round"/>
  </g>${spark ? `\n  <path d="${SPARK}" fill="${COLORS.spark}"/>` : ''}
</svg>
`;
}

/** Single-colour mark (inherits `currentColor`). */
export function monoSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="pm-mono-t">
  <title id="pm-mono-t">Prismora</title>
  <defs><clipPath id="pm-mono-clip"><path d="${OUTLINE}"/></clipPath></defs>
  <g clip-path="url(#pm-mono-clip)" fill="currentColor">
    <path d="${FACETS.left}" fill-opacity=".55"/>
    <path d="${FACETS.right}"/>
    <path d="${FACETS.bottom}" fill-opacity=".78"/>
  </g>
  <path d="${SPARK}" fill="currentColor"/>
</svg>
`;
}

/** Inner markup of a mark (for embedding inside another SVG). */
export function innerOf(svg: string): string {
  // indexOf, not regexes: linear on any input.
  const open = svg.indexOf('<svg');
  const start = open < 0 ? 0 : svg.indexOf('>', open) + 1;
  const close = svg.lastIndexOf('</svg>');
  let inner = svg.slice(start, close >= start ? close : svg.length);
  const title = inner.indexOf('<title');
  const titleEnd = title < 0 ? -1 : inner.indexOf('</title>', title);
  if (titleEnd >= 0) inner = inner.slice(0, title) + inner.slice(titleEnd + '</title>'.length);
  return inner.trim();
}

export function appIconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="pm-app-bg" cx=".3" cy=".2" r="1"><stop offset="0" stop-color="${COLORS.appBg[0]}"/><stop offset="1" stop-color="${COLORS.appBg[1]}"/></radialGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#pm-app-bg)"/>
  <g transform="translate(64 60) scale(6)">${innerOf(markSvg({ id: 'pm-app', title: null }))}</g>
</svg>
`;
}

export function wordmarkSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 64" role="img" aria-label="Prismora">
  <g>${innerOf(markSvg({ id: 'pm-word', title: null }))}</g>
  <text x="74" y="43" font-family="'Inter Variable', 'Inter', system-ui, sans-serif" font-size="34" font-weight="650" letter-spacing="-0.5" fill="currentColor">prismora</text>
</svg>
`;
}

export const faviconSvg = () => markSvg({ id: 'pm-fav', title: null });

export function webManifest(): string {
  return `${JSON.stringify({
    id: '/',
    name: 'Prismora',
    short_name: 'Prismora',
    description: 'Accessible themes from one colour, web components and five surfaces for every framework.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: COLORS.appBg[1],
    theme_color: COLORS.seed,
    categories: ['developer', 'design', 'productivity'],
    // PNGs are rendered by the site at build time (routes/app-icon-[size].png); some installers ignore SVG icons.
    icons: [
      { src: '/app-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  }, null, 2)}\n`;
}
