import { MODES, type ModePreference } from '../theme-options';

export const MODE_ICONS: Readonly<Record<ModePreference, string>> = {
  light: 'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  dark: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  system: 'M4 5h16v11H4zM9 20h6M12 16v4',
};

/**
 * Static children for a default `<pm-theme-switch>`. The page's `data-mode` selects the icon before upgrade.
 * Include the segmented stylesheet alongside the foundation. The shadow root takes over when the element loads.
 */
export function themeSwitchFallback(): string {
  const choices = MODES.map((mode) => `<span class="pm-segment" data-mode-choice="${mode}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${MODE_ICONS[mode]}"></path></svg></span>`);
  return `<span class="pm-segmented" data-size="md" aria-hidden="true">${choices.join('')}</span>`;
}
