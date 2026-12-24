/**
 * A theme's name where it is written. Any text is a name (a brand, another script, an emoji): it is kept as it is in
 * the config, and each place makes it safe for itself.
 */

/**
 * The selector of a named theme. Signs that mean something in CSS or HTML are escaped, line breaks too: the name stays
 * inside its quotes, and a tool that reads the sheet as text finds no bracket, brace or comment of the name's own.
 */
export const themeAttribute = (name: string) =>
  `[data-theme="${name.replace(/[^\w .\-\u00a0-\uffff]/g, (sign) => `\\${sign.charCodeAt(0).toString(16)} `)}"]`;

/** The name on the one line of a comment. Nothing in it ends the comment, or the `<style>` the sheet may stand in. */
export const commentText = (name: string) => name.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\*\//g, '* /').replace(/<\//g, '< /');

/** The name of a group in a design tokens file, which takes no `{`, `}` or `.`, and no `$` in front. */
export const tokenGroup = (name: string) => name.replace(/^\$|[{}.]/g, '-');
