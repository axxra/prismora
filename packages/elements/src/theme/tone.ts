/** Keys of the inherited tone context (`--pm-tone-*`) consumed by every component. */
export const TONE_KEYS = ['mark', 'solid', 'solid-hover', 'on-solid', 'soft', 'soft-hover', 'soft-active', 'border', 'border-strong', 'text', 'text-strong'] as const;

/** The neutral tone has no colour of its own: its soft fills are the surface's, so they show on every surface. */
const NEUTRAL_FILLS: Partial<Record<(typeof TONE_KEYS)[number], string>> = { soft: 'var(--pm-sf-neutral)', 'soft-hover': 'var(--pm-sf-hover)', 'soft-active': 'var(--pm-sf-active)' };

const value = (role: string, key: (typeof TONE_KEYS)[number]) =>
  (role === 'neutral' && NEUTRAL_FILLS[key]) || `var(--pm-color-${role}-${key})`;

/** The `--pm-tone-*` colours of one role. */
export function toneColorDeclarations(role = 'accent'): string[] {
  return TONE_KEYS.map((key) => `--pm-tone-${key}: ${value(role, key)};`);
}

/** The same colours in a compact shadow rule for one of the built-in roles. */
export function toneRule(role: string): string {
  const declarations = TONE_KEYS.map((key) => `--pm-tone-${key}:${value(role, key)}`);
  return `:where([data-tone=${role}]){${declarations.join(';')}}`;
}
