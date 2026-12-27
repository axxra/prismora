const SVG = 'http://www.w3.org/2000/svg';

/**
 * A line icon on the 24 grid, from its path, as nodes: a page with Trusted Types (`require-trusted-types-for 'script'`)
 * takes no markup in a string, and a fixed drawing needs no policy this way. It is decorative: what it stands in has
 * the name.
 */
export function drawIcon(path: string): SVGElement {
  const make = (name: string, attributes: Record<string, string>) => {
    const el = document.createElementNS(SVG, name);
    for (const key in attributes) el.setAttribute(key, attributes[key] ?? '');
    return el;
  };
  const icon = make('svg', { viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  icon.append(make('path', { d: path }));
  return icon;
}
