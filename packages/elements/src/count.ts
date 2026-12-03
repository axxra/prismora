/** Count display shared by `<pm-indicator>`, tab and nav item counts. */

/** "7", or "99+" above `max`; empty for missing or negative counts. */
export function formatCount(count: number | undefined | null, max = 99): string {
  if (count == null || !Number.isFinite(count) || count < 0) return '';
  const n = Math.floor(count);
  return max > 0 && n > max ? `${max}+` : String(n);
}

/** Fill `{count}` in a label template ("{count} unread" → "3 unread"); the template itself if it has no placeholder. */
export function countLabel(template: string, count: number | undefined | null, max = 99): string {
  return template.replace(/\{count\}/g, formatCount(count, max)).trim();
}
