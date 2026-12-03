import { describe, expect, test } from 'bun:test';
import { check, icon, iconDataUrl, trash, x } from '../src';
import { ICONS, ICON_NAMES, iconByName } from '../src/all';

describe('icons', () => {
  test('every icon body uses only simple, closed SVG primitives', () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(100);
    for (const [name, { body, name: n }] of Object.entries(ICONS)) {
      expect(n).toBe(name);
      const tags = [...body.matchAll(/<(\w+)/g)].map((m) => m[1]);
      expect({ name, ok: tags.every((t) => ['path', 'circle', 'rect', 'ellipse'].includes(t!)) }).toEqual({ name, ok: true });
      expect({ name, selfClosed: (body.match(/<\w+/g) ?? []).length === (body.match(/\/>/g) ?? []).length }).toEqual({ name, selfClosed: true });
      for (const d of body.matchAll(/d="([^"]+)"/g)) expect(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d[1]!)).toBe(true);
    }
  });

  test('decorative by default, labelled on request, escapes input', () => {
    expect(icon(check)).toContain('aria-hidden="true"');
    expect(icon(check)).toContain('data-icon="check"');
    const labelled = icon(trash, { label: 'Delete "all"', size: 20 });
    expect(labelled).toContain('role="img"');
    expect(labelled).toContain('aria-label="Delete &quot;all&quot;"');
    expect(labelled).toContain('width="20px"');
    expect(() => icon(undefined as never)).toThrow();
    expect(() => iconByName('nope')).toThrow();
    expect(iconByName('x')).toBe(x);
    expect(iconDataUrl(x)).toStartWith('url("data:image/svg+xml,');
  });
});
