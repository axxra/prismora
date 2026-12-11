import { describe, expect, test } from 'bun:test';
import { MOTION_LEVELS, SURFACES, THEME_TRANSITIONS } from '@prismora/elements/theme';
import { DENSITY_PRESETS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import { SETTING_ATTRS, THEME_SETTINGS, sameSettings } from '../src/theme-options';

describe('pm-theme-settings choices', () => {
  test('are the ones the theme and tokens define, so the settings never offer a value the CSS does not know', () => {
    expect([...THEME_SETTINGS.surface]).toEqual([...SURFACES]);
    expect<string[]>([...THEME_SETTINGS.radius]).toEqual(Object.keys(RADIUS_PRESETS));
    expect<string[]>([...THEME_SETTINGS.density]).toEqual(Object.keys(DENSITY_PRESETS));
    // Shown from the most motion to none; the theme lists them the other way.
    expect([...THEME_SETTINGS.motion].sort()).toEqual([...MOTION_LEVELS].sort());
    expect([...THEME_SETTINGS.transition]).toEqual([...THEME_TRANSITIONS]);
  });
  test('write the root attributes the no-flash script reads', async () => {
    const { noFlashScript } = await import('@prismora/elements/theme');
    for (const attr of Object.values(SETTING_ATTRS).filter((a) => a !== 'data-theme')) expect(noFlashScript).toContain(`"${attr}"`);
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
    for (const key of Object.keys(SETTING_ATTRS)) expect(sameSettings({}, { [key]: 'x' }), key).toBe(false);
    for (const key of Object.keys(THEME_SETTINGS)) expect(sameSettings({ [key]: 'a' }, { [key]: 'b' }), key).toBe(false);
  });
  test('what the settings do not show does not count: the font, the phone layout, the style controls', () => {
    const elsewhere = { ...untouched, font: 'editorial', mobile: 'native', tune: { '--pm-shadow-depth': '1.5' } };
    expect(sameSettings(untouched, elsewhere)).toBe(true);
  });
});
