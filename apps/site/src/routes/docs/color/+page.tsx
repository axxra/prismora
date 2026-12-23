import './ColorPage.css'
import { each } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { generatePalette, toHex, ROLES } from '@prismora/elements/color'

export default function ColorPage() {
  const light = generatePalette({ seed: '#7c5cff', mode: 'light' });
    const dark = generatePalette({ seed: '#7c5cff', mode: 'dark' });
    const steps = [
      ['1–2', 'App and subtle backgrounds'],
      ['3–5', 'Component backgrounds: normal, hover, active'],
      ['6–8', 'Borders: subtle, normal, strong (8 meets 3:1 on steps 1–5)'],
      ['9–10', 'Solid fills: normal, hover'],
      ['11', 'Low-contrast text (≥ 4.5:1 on steps 1–5)'],
      ['12', 'High-contrast text (≥ 7:1)'],
    ];
  return (
    <><h1 class="s-color-page">Colour engine</h1>
<p class="pm-lead s-color-page"><code>@prismora/elements/color</code>{' '}generates perceptually even 12-step scales in OKLCH, maps them into the sRGB gamut, and checks every text and boundary pair against WCAG 2.x. APCA is reported for information.</p>
<h2 class="s-color-page" id="scale-roles">Scale roles</h2>
<table class="pm-table s-color-page"><thead><tr><th>Steps</th><th>Use</th></tr></thead>
<tbody>{each(steps, ([s, d]) => (<><tr><td>{s}</td><td>{d}</td></tr></>))}</tbody></table>
<h2 class="s-color-page" id="generated-from-7c5cff">Generated from{' '}<code>#7c5cff</code></h2>
{each([['Light', light], ['Dark', dark]] as const, ([label, p]) => (<><h3 class="s-color-page">{label}</h3>
<div class="scales s-color-page" data-mode={label === 'Dark' ? 'dark' : 'light'}>{each(ROLES, (role) => (<><span class="pm-text-xs pm-muted role">{role}</span>
{each((p as typeof light).scales[role], (c, i) => (<><span class="site-swatch" title={`${role}-${i + 1} ${toHex(c)}`} style={`background:${toHex(c)}`}></span></>))}</>))}</div></>))}
<h2 class="s-color-page" id="api">API</h2>
<Code code={`import { generatePalette, auditPalette, toHex, extractColors } from '@prismora/elements/color';

const p = generatePalette({ seed: '#7c5cff', mode: 'dark', harmony: 'triadic' });
p.scales.accent[8];          // step 9 (OKLCH object)
p.semantic['accent-on-solid'];

// Every pair of colours that Prismora draws (TEXT_PAIRS and UI_PAIRS), each role on its grounds.
auditPalette(p).filter((c) => !c.pass); // [] — guaranteed by the test-suite

// Brand colours from a logo (ImageData.data)
extractColors(imageData.data, { count: 5 })[0].color;`} />
<h2 class="s-color-page" id="why-generated-in-javascript">Why generated in JavaScript?</h2>
<p class="s-color-page">Browsers do not yet gamut-map relative colours, so deriving tints with{' '}<code>oklch(from …)</code>{' '}in CSS gives unpredictable results for vivid seeds. Prismora computes scales ahead of time (at build time or in the generator) with proper gamut mapping, and only uses{' '}<code>color-mix(in oklab, …)</code>{' '}at runtime for translucency.</p></>
  )
}
