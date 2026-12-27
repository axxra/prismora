/** A list written as JSON in an attribute. `fallback` when there is none: no attribute, no JSON, or JSON that is no list. */
export function jsonList<T, F>(text: string | null, fallback: F): T[] | F {
  try { const read: unknown = JSON.parse(text ?? ''); return Array.isArray(read) ? read : fallback; } catch { return fallback; }
}
