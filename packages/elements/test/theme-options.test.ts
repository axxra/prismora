import { describe, expect, test } from 'bun:test';
import { MOTION_LEVELS, SURFACES, THEME_TRANSITIONS } from '@prismora/elements/theme';
import { DENSITY_PRESETS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import { SETTING_ATTRS, THEME_SETTINGS } from '../src/theme-options';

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
