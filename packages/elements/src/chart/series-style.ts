// Series must stay distinct even in a monochrome brand. Stable pairs avoid changing the
// identity of a series when switching modes. App overrides inherit through the chart host.
export const SERIES_COLORS = [
  ['#0088dd', '#338899'], ['#bb7711', '#ff6611'], ['#005533', '#44ffcc'], ['#7700aa', '#aa44ff'],
  ['#ee00aa', '#ee9999'], ['#666611', '#ccdd00'], ['#440077', '#8899ee'], ['#227777', '#44ccdd'],
] as const;

export function chartColor(i: number) {
  const index = i % SERIES_COLORS.length;
  const [light, dark] = SERIES_COLORS[index] ?? SERIES_COLORS[0];
  return `var(--pm-chart-${index + 1}, light-dark(${light}, ${dark}))`;
}

const DASH = ['none', '8 4', '1 4', '8 4 1 4', '3 3', '12 4', '3 3 1 3', '12 4 4 4'];
export const seriesDash = (i: number) => DASH[i % DASH.length] ?? 'none';
