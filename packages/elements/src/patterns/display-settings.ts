/**
 * The colour mode and display settings every template header offers, as on www.prismora.design: a light / dark toggle,
 * and a button that opens a drawer with `pm-theme-settings` (mode, theme, surface, corners, density, text size,
 * motion, theme transition). The choices are saved where the no-flash script reads them, so they apply before the
 * first paint. No script: the button opens the drawer as an invoker command. `size` matches the header's other
 * buttons: `sm` in a site header, `md` in an app bar.
 */
export const displayControls = (slot = '', size: 'sm' | 'md' = 'sm') => {
  const s = `${slot ? ` slot="${slot}"` : ''}${size === 'sm' ? ' size="sm"' : ''}`;
  // On phones only the settings button: its drawer has the colour mode too, and the bar has little room.
  return `<pm-theme-switch${s} class="pm-site-wide" variant="toggle"></pm-theme-switch>
      <pm-button${s} variant="ghost" tone="neutral" icon icon-start="settings" label="Display settings" commandfor="display-settings" command="--open"></pm-button>`;
};

export const displayDrawer = `<pm-drawer id="display-settings" heading="Display settings" description="Saved in this browser." side="end">
  <pm-theme-settings></pm-theme-settings>
</pm-drawer>`;

/** The same controls for a page without a header, in its top corner, with their drawer. */
export const displayCorner = `<div class="pm-display-corner">
  ${displayControls()}
</div>
${displayDrawer}`;
