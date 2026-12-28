import { describe, expect, test } from 'bun:test';
import { MOTION_LEVELS, STYLE_CONTROLS, SURFACES, THEME_TRANSITIONS } from '@prismora/elements/theme';
import { DENSITY_PRESETS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import { CHOICES, LISTED, THEME_ATTRS, THEME_SETTINGS, THEME_TUNES, sameSettings } from '../src/theme-options';

describe('pm-theme-settings choices', () => {
  test('are the ones the theme and tokens define, so the settings never offer a value the CSS does not know', () => {
    expect([...THEME_SETTINGS.surface]).toEqual([...SURFACES]);
    expect<string[]>([...THEME_SETTINGS.radius]).toEqual(Object.keys(RADIUS_PRESETS));
    expect<string[]>([...THEME_SETTINGS.density]).toEqual(Object.keys(DENSITY_PRESETS));
    // Shown from the most motion to none; the theme lists them the other way.
    expect([...THEME_SETTINGS.motion].sort()).toEqual([...MOTION_LEVELS].sort());
    expect([...THEME_SETTINGS.transition]).toEqual([...THEME_TRANSITIONS]);
  });
  test('the sliders are style controls: the same range, step, unit and default', () => {
    for (const t of THEME_TUNES) {
      const c = STYLE_CONTROLS.find((x) => x.token === t.token);
      expect(c, t.token).toBeDefined();
      expect<Record<string, unknown>>({ min: t.min, max: t.max, step: t.step, unit: t.unit, default: t.default }).toEqual({ min: c!.min, max: c!.max, step: c!.step, unit: c!.unit, default: c!.default });
    }
  });
  test('write the root attributes the no-flash script reads', async () => {
    const { noFlashScript } = await import('@prismora/elements/theme');
    for (const attr of Object.values(THEME_ATTRS)) expect(noFlashScript).toContain(`"${attr}"`);
  });
});

describe('pm-theme-settings draws again only for a choice it shows', () => {
  // What a ThemeController holds for a visitor who saved nothing, and what the element reads from an untouched page.
  const untouched = { mode: 'system', theme: null, font: null, surface: null, radius: null, density: null, motion: null, textSize: null, transition: null, mobile: null, tune: null };
  test('a controller that holds what the page shows is no change', () => {
    expect(sameSettings({}, untouched)).toBe(true);
    expect(sameSettings({ mode: 'system', theme: null }, untouched)).toBe(true);
    expect(sameSettings({ mode: 'dark', theme: 'ocean', surface: 'glass' }, { ...untouched, mode: 'dark', theme: 'ocean', surface: 'glass' })).toBe(true);
    // An empty choice is the default, as the selects read it.
    expect(sameSettings({ surface: '' }, { surface: null })).toBe(true);
  });
  test('the mode, the theme and every setting count', () => {
    expect(sameSettings({ mode: 'dark' }, untouched)).toBe(false);
    expect(sameSettings({}, { mode: 'light' })).toBe(false);
    for (const key of LISTED) expect(sameSettings({}, { [key]: 'x' }), key).toBe(false);
    for (const key of Object.keys(THEME_SETTINGS)) expect(sameSettings({ [key]: 'a' }, { [key]: 'b' }), key).toBe(false);
    for (const { token } of THEME_TUNES) expect(sameSettings({}, { tune: { [token]: '1' } }), token).toBe(false);
  });
  test('what the settings do not show does not count: the font, the phone layout, the style controls', () => {
    const elsewhere = { ...untouched, font: 'editorial', mobile: 'native', tune: { '--pm-shadow-depth': '1.5' } };
    // (the corners and density are sliders here: those two count)
    expect(sameSettings(untouched, elsewhere)).toBe(true);
  });
});

test('every choice has its attribute, and every attribute is a choice', () => expect([...CHOICES].sort()).toEqual(Object.keys(THEME_ATTRS).sort()));
