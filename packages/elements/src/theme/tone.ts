/** Keys of the inherited tone context (`--pm-tone-*`) consumed by every component. */
export const TONE_KEYS = ['mark', 'solid', 'solid-hover', 'on-solid', 'soft', 'soft-hover', 'soft-active', 'border', 'border-strong', 'text', 'text-strong'] as const;

/**
 * The neutral tone has no colour of its own: its soft fill, its text and its line are the surface's, so they show on every
 * surface. Under the mouse and pressed the fill goes a step towards the text each time: the surface's fill for a row
 * without a ground (`--pm-sf-hover`) is weaker than this one where a surface draws its fills as veils. Written as a
 * compact sheet has it.
 */
const step = (share: number) => `color-mix(in oklab,var(--pm-sf-neutral),var(--pm-color-fg) ${share}%)`;
const NEUTRAL: Partial<Record<(typeof TONE_KEYS)[number], string>> = {
  soft: 'var(--pm-sf-neutral)', 'soft-hover': step(5), 'soft-active': step(9), text: 'var(--pm-color-fg-muted)', 'border-strong': 'var(--pm-sf-control-border)',
};

/** A colour's strong line is mixed with the text colour as far as the surface asks for, as the neutral one is there. */
function value(role: string, key: (typeof TONE_KEYS)[number]): string {
  const own = `var(--pm-color-${role}-${key})`;
  if (role === 'neutral') return NEUTRAL[key] ?? own;
  return key === 'border-strong' ? `color-mix(in oklab,${own} var(--pm-sf-tone-line,100%),var(--pm-color-fg))` : own;
}

/** The `--pm-tone-*` colours of one role. */
export function toneColorDeclarations(role = 'accent'): string[] {
  return TONE_KEYS.map((key) => `--pm-tone-${key}: ${value(role, key)};`);
}

/** The same colours in a compact shadow rule for one of the built-in roles. */
export function toneRule(role: string): string {
  const declarations = TONE_KEYS.map((key) => `--pm-tone-${key}:${value(role, key)}`);
  return `:where([data-tone=${role}]){${declarations.join(';')}}`;
}
