const SVG = 'http://www.w3.org/2000/svg';

/**
 * A line icon on the 24 grid, from the tags of its shapes (`<path d="…"/>`), as nodes: a page with Trusted Types
 * (`require-trusted-types-for 'script'`) takes no markup in a string, and a fixed drawing needs no policy this way.
 * It is decorative: what it stands in has the name.
 */
export function drawIcon(shapes: string, stroke = 2): SVGElement {
  const tags = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}`;
  const [icon = document.createElementNS(SVG, 'svg'), ...parts] = Array.from(tags.matchAll(/<(\w+)([^>]*)>/g), ([, name = '', attributes = '']) => {
    const el = document.createElementNS(SVG, name);
    for (const [, key = '', value = ''] of attributes.matchAll(/([\w-]+)="([^"]*)"/g)) el.setAttribute(key, value);
    return el;
  });
  icon.append(...parts);
  return icon;
}
