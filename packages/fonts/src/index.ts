/**
 * @prismora/fonts — self-hosted variable fonts (SIL Open Font License 1.1, via Fontsource) and the pairings that use
 * them. Import only what you use; each file loads just the character subsets a page needs (unicode-range).
 *
 *   import '@prismora/fonts/pairing-inter.css';    // every font of a pairing
 *   import '@prismora/fonts/fraunces';          // or a single font
 *   <html data-font="inter">                    // apply a pairing (or set typography.font in your theme)
 */
import { FONT_PAIRINGS, type FontPairingId, type FontRole } from '@prismora/elements/tokens';

export { FONT_PAIRINGS, SYSTEM_STACKS, fontStack, pairingDeclarations, type FontPairing, type FontPairingId, type FontRole } from '@prismora/elements/tokens';

export interface FontInfo {
  /** CSS font-family name the files register. */
  family: string;
  category: 'sans' | 'serif' | 'display' | 'mono';
  /** Ships a true italic (otherwise browsers slant the upright). */
  italic: boolean;
  /** Variable weight range. */
  weights: [number, number];
  license: 'OFL-1.1';
}

/** Every bundled font, by import name (`@prismora/fonts/<name>`). */
export const FONTS = {
  inter: { family: 'Inter Variable', category: 'sans', italic: true, weights: [100, 900], license: 'OFL-1.1' },
  figtree: { family: 'Figtree Variable', category: 'sans', italic: true, weights: [300, 900], license: 'OFL-1.1' },
  'plus-jakarta-sans': { family: 'Plus Jakarta Sans Variable', category: 'sans', italic: true, weights: [200, 800], license: 'OFL-1.1' },
  manrope: { family: 'Manrope Variable', category: 'sans', italic: false, weights: [200, 800], license: 'OFL-1.1' },
  'dm-sans': { family: 'DM Sans Variable', category: 'sans', italic: true, weights: [100, 1000], license: 'OFL-1.1' },
  nunito: { family: 'Nunito Variable', category: 'sans', italic: true, weights: [200, 1000], license: 'OFL-1.1' },
  'space-grotesk': { family: 'Space Grotesk Variable', category: 'display', italic: false, weights: [300, 700], license: 'OFL-1.1' },
  fraunces: { family: 'Fraunces Variable', category: 'display', italic: true, weights: [100, 900], license: 'OFL-1.1' },
  'source-serif-4': { family: 'Source Serif 4 Variable', category: 'serif', italic: true, weights: [200, 900], license: 'OFL-1.1' },
  lora: { family: 'Lora Variable', category: 'serif', italic: true, weights: [400, 700], license: 'OFL-1.1' },
  'jetbrains-mono': { family: 'JetBrains Mono Variable', category: 'mono', italic: true, weights: [100, 800], license: 'OFL-1.1' },
  'fira-code': { family: 'Fira Code Variable', category: 'mono', italic: false, weights: [300, 700], license: 'OFL-1.1' },
} as const satisfies Record<string, FontInfo>;
export type FontName = keyof typeof FONTS;

/** Font import names a pairing needs (none for `system`). */
export function pairingFonts(id: FontPairingId): FontName[] {
  const byFamily = new Map(Object.entries(FONTS).map(([k, v]) => [v.family as string, k as FontName]));
  const fams = Object.values(FONT_PAIRINGS[id].families as Record<FontRole, string | null>).filter((f): f is string => !!f);
  return [...new Set(fams.map((f) => byFamily.get(f)!).filter(Boolean))];
}

/** Module specifiers to import for a pairing, e.g. for a code snippet or a dynamic import. */
export const pairingImport = (id: FontPairingId) => `@prismora/fonts/pairing-${id}.css`;
