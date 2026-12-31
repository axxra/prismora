import './SurfacesPage.css'
import { computed } from 'fyrqo'
import { each, state } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { StyleControls } from '#lib/components/StyleControls.tsx'
import { STYLE_COLORS, STYLE_CONTROLS, SURFACES, SURFACE_TOKENS, type StyleColor, type StyleControl, type Surface, controlDefault } from '@prismora/elements/theme'
import { inlineMd } from '#lib/md.ts'

/** The states every element shows (the last part of recipes.css): what it does and the declaration for your own parts. */
const STATES: [state: string, does: string, ...css: string[]][] = [
  ['Under the mouse', 'A quiet part has a grey fill and its text comes forward. The line of a field, a box to tick or a card takes the accent of the text, which is stronger than any line at rest, a link is underlined, a small mark grows.', 'background: var(--pm-sf-hover)', 'box-shadow: var(--pm-sf-hover-shadow)', 'border-color: var(--pm-color-accent-text)'],
  ['Pressed', 'The next grey, and the part gives a little. A link has a thicker line, a solid colour goes a step on. A field shows its ring, a table row that opens nothing does not answer.', 'background: var(--pm-sf-active)', 'scale: var(--pm-press-scale)'],
  ['With the focus', 'A ring in the shape of what the mouse lights up: a whole row, not the link in it.', 'outline: var(--pm-ring)', 'outline-offset: var(--pm-ring-offset)'],
  ['Open', 'The line of a field has the colour of the focus ring, and its arrow points up. What opens a menu keeps its grey fill.', 'border-color: var(--pm-color-ring)'],
  ['Chosen', 'Filled with the tone (a day, a page, an hour), or raised out of the well it stands in (a segment, a pill tab).', 'background: var(--pm-sf-solid-image), var(--pm-tone-solid)', 'color: var(--pm-tone-on-solid)'],
  ['Off', '55 % of its strength, the "not allowed" cursor and no answer to the mouse.', 'opacity: 0.55', 'cursor: not-allowed'],
  ['Only to be read', 'A field has a grey ground, no hand and no answer.', 'background: var(--pm-sf-neutral)'],
];

export default function SurfacesPage() {
  'use island';
  // The playground: one surface, and the controls it has. What is set goes on the box as custom properties.
    const surface = state('neumorphic');
    const values = state<Record<string, number>>({});
    const colors = state<Record<string, string>>({});
    const get = (c: StyleControl) => values.value[c.token];
    const set = (c: StyleControl, v: number | null) => { if (v === null) delete values.value[c.token]; else values.value[c.token] = v; };
    const getColor = (c: StyleColor) => colors.value[c.token];
    const setColor = (c: StyleColor, v: string | null) => { if (v === null) delete colors.value[c.token]; else colors.value[c.token] = v; };
    const declared = computed(() => [
      ...STYLE_CONTROLS.filter((c) => values.value[c.token] !== undefined).map((c) => `${c.token}: ${values.value[c.token]}${c.unit}`),
      ...STYLE_COLORS.filter((c) => colors.value[c.token] !== undefined).map((c) => `${c.token}: ${colors.value[c.token]}`),
    ]);
    const config = computed(() => {
      const out: Record<string, Record<string, number | string>> = {};
      const chosen = { ...values.value, ...colors.value };
      for (const c of [...STYLE_CONTROLS, ...STYLE_COLORS]) { const v = chosen[c.token]; if (v !== undefined) (out[c.group] ??= {})[c.key] = v; }
      return out;
    });
    const range = (c: StyleControl) => `${c.min} to ${c.max}${c.unit === '' ? '' : ` ${c.unit}`}`;
    const standard = (c: StyleControl) => `${c.default}${c.unit}${c.defaults ? Object.entries(c.defaults).map(([s, v]) => ` (${s}: ${v}${c.unit})`).join('') : ''}`;
    // One line per surface: a new surface without one is a type error.
    const ABOUT: Record<Surface, string> = {
      flat: 'Solid surfaces, hairline borders, soft elevation. The default.',
      outline: 'Transparent fills with strong 3:1 borders. Great for dense tools.',
      gradient: 'OKLCH gradients from the accent and secondary hues, with a sheen on whatever is filled with a solid colour, but for messages and counts, which are full of text.',
      glass: 'Backdrop blur, translucent tint and a specular edge. Falls back to opaque with prefers-reduced-transparency or without blur support.',
      neumorphic: 'Dual light/dark shadows from the canvas colour. Always keeps a visible boundary for WCAG 1.4.11.',
    };
    const surfaces = SURFACES.map((s) => [s, ABOUT[s]] as const);
  return (
    <><h1 class="s-surfaces-page">Surfaces</h1>
<p class="pm-lead s-surfaces-page">A surface is a set of inherited UI tokens (<code>--pm-sf-*</code>). Components only read these tokens, so every component supports every surface automatically.</p>
{each(surfaces, ([s, d]) => (<><h2 class="surface-name s-surfaces-page">{s}</h2>
<p class="s-surfaces-page">{d}</p>
<div class="site-demo-box s-surfaces-page" data-surface={s === 'neumorphic' ? s : undefined} style={{ "background": s === 'neumorphic' ? 'var(--pm-sf-page)' : undefined }}><div class="pm-card specimen" data-surface={s}><div class="pm-card-title">Invite teammates</div>
<div class="pm-field"><label for={`inv-${s}`}>Email</label><input class="pm-input" id={`inv-${s}`} placeholder="name@company.com" /></div>
<div class="pm-cluster"><label class="pm-check-label"><input class="pm-switch" type="checkbox" switch role="switch" checked />{' '}Admin</label>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" data-variant="ghost" data-tone="neutral">Cancel</button>{' '}
<button class="pm-button">Send invite</button></div></div></div></>))}
<h2 class="s-surfaces-page" id="controls">Controls</h2>
<p class="s-surfaces-page">Nothing about a surface is fixed. Where the light comes from, how far, soft and dark shadows are, how wide borders are, and what glass, gradient and neumorphic surfaces are made of: each is a control you set, or leave to the theme. Try them:</p>
<div class="play s-surfaces-page" data-demo><div class="play-controls"><div class="pm-field"><label for="play-surface">Surface</label>
<select class="pm-select" id="play-surface" data-size="sm" value={surface.value} onChange={(e) => (surface.value = e.currentTarget.value)}>{each(surfaces, ([s]) => (<><option value={s}>{s}</option></>))}</select></div>
<StyleControls id="play" surface={surface.value} get={get} set={set} getColor={getColor} setColor={setColor} />
<button class="pm-button" type="button" data-variant="soft" data-size="sm" disabled={!declared.value.length} onClick={() => { values.value = {}; colors.value = {}; }}>Back to the theme's values</button></div>
<div class="play-stage" data-surface={surface.value} style={declared.value.join('; ')}><div class="pm-card specimen"><div class="pm-card-title">Invite teammates</div>
<div class="pm-field"><label for="play-email">Email</label><input class="pm-input" id="play-email" placeholder="name@company.com" /></div>
<div class="pm-cluster"><label class="pm-check-label"><input class="pm-switch" type="checkbox" switch role="switch" checked />{' '}Admin</label>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" data-variant="ghost" data-tone="neutral">Cancel</button>{' '}
<button class="pm-button">Send invite</button></div></div>
<div class="pm-cluster">{each(['1', '3', '5'], (e) => (<><div class="pm-surface chip" data-elevation={e}>Elevation{' '}{e}</div></>))}</div></div></div>
<h3 class="s-surfaces-page" id="three-ways-to-set-them">Three ways to set them</h3>
<p class="s-surfaces-page"><strong>In the theme</strong>, for the whole app. The{' '}<a href="/generator">generator</a>{' '}has the same sliders and writes this for you:</p>
<Code lang="js" code={`import { defineTheme } from '@prismora/elements/theme';

export default defineTheme(${JSON.stringify({ seed: '#7c5cff', surface: surface.value, ...(Object.keys(config.value).length ? config.value : { shadow: { angle: 315, depth: 1.5 } }) }, null, 2)});`} />
<p class="s-surfaces-page"><strong>In CSS</strong>, on the root or on anything that has{' '}<code>data-surface</code>{' '}(or a component's{' '}<code>surface</code>). The nearest one wins, so one card or one section can differ from the rest:</p>
<Code lang="markup" code={`<section data-surface="${surface.value}" style="${declared.value.length ? declared.value.join('; ') : '--pm-light-angle: 315deg; --pm-shadow-depth: 1.5'}">
  …
</section>`} />
<p class="s-surfaces-page"><strong>By the people who use your app</strong>, saved with their other display choices. This site's Display settings do it this way (Fine-tune):</p>
<Code lang="js" code={`import { STYLE_CONTROLS, ThemeController } from '@prismora/elements/theme';

const theme = new ThemeController();
theme.tune({ '--pm-shadow-depth': 1.5, '--pm-light-angle': 315 });  // saved, applied before first paint next time
theme.tune({ '--pm-shadow-depth': null });                          // back to the theme's value

// STYLE_CONTROLS lists every control with its label, range, step and default: build your own sliders from it.`} />
<h3 class="s-surfaces-page" id="every-control">Every control</h3>
<div class="pm-table-wrap s-surfaces-page"><table class="pm-table"><thead><tr><th>In a theme</th><th>Custom property</th><th>What it does</th><th>Range</th><th>When not set</th></tr></thead>
<tbody>{each(STYLE_CONTROLS, (c) => (<><tr><td><code>{c.id}</code></td><td><code>{c.token}</code></td><td>{c.about}{c.surfaces ? ` ${c.surfaces.join(', ')} only.` : ''}</td><td>{range(c)}</td><td>{standard(c)}</td></tr></>))}
{each(STYLE_COLORS, (c) => (<><tr><td><code>{c.id}</code></td><td><code>{c.token}</code></td><td>{c.about}{c.surfaces ? ` ${c.surfaces.join(', ')} only.` : ''}</td><td>any colour</td><td>{c.default}</td></tr></>))}</tbody></table></div>
<p class="s-surfaces-page">Shadows are also three tokens you can read in your own CSS:{' '}<code>--pm-shadow-x</code>{' '}and{' '}<code>--pm-shadow-y</code>{' '}(the direction, times the depth) and{' '}<code>--pm-shadow-blur</code>. Every elevation (<code>--pm-elevation-1</code>{' '}to{' '}<code>5</code>) is built from them, so your own shadows can follow the same light.</p>
<p class="s-surfaces-page">A border narrower than one pixel, or shadows with no strength, can leave a surface without a visible edge. The defaults meet WCAG 1.4.11; check contrast again when you go below them.</p>
<h2 class="s-surfaces-page" id="usage">Usage</h2>
<Code code={`<!-- whole app -->
<html data-surface="glass">

<!-- one region or one component -->
<section data-surface="neumorphic">…</section>
<pm-card surface="gradient">…</pm-card>`} />
<p class="s-surfaces-page">A surface set on the whole app draws the page too: the colour behind glass, the tone neumorphic is made of. A region with a surface of its own keeps the page it is on; add{' '}<code>class="pm-surface-page"</code>{' '}to give it that surface's page.</p>
<h2 class="s-surfaces-page" id="contract">What follows the surface</h2>
<p class="s-surfaces-page">Everything a component paints is one of the roles below, and every surface defines every role. The page, the app shell (sidebar, app bar, tab bar), cards, tables, fields, tracks, menus and dialogs all read them, so one attribute changes the whole app. Colours that carry meaning stay as they are: tone fills (badges, alerts, status), text, icons and chart ink.</p>
<div class="pm-table-wrap s-surfaces-page" data-size="sm"><table class="pm-table"><thead><tr><th scope="col">Token</th><th scope="col">What it paints</th></tr></thead>
<tbody>{each(Object.entries(SURFACE_TOKENS), ([token, about]) => (<><tr><td><code>--pm-{token}</code></td><td innerHTML={inlineMd(about)} /></tr></>))}</tbody></table></div>
<p class="s-surfaces-page">In your own CSS, paint with these instead of a fixed colour and your components follow the surface too:</p>
<Code lang="css" code={`.my-panel {
  background: var(--pm-sf-image), var(--pm-sf-bg);
  border: var(--pm-border-width, 1px) solid var(--pm-sf-border);
  box-shadow: var(--pm-sf-shadow);
  backdrop-filter: var(--pm-sf-backdrop);
}
.my-toolbar { background: var(--pm-sf-region-bg); backdrop-filter: var(--pm-sf-region-backdrop); }
.my-row:hover { background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); }`} />
<h2 class="s-surfaces-page" id="states">States</h2>
<p class="s-surfaces-page">Every element answers in the same few ways, on every surface. With these tokens your own parts do too:</p>
<div class="pm-table-wrap s-surfaces-page" data-size="sm"><table class="pm-table"><thead><tr><th scope="col">State</th><th scope="col">What an element does</th><th scope="col">In your own CSS</th></tr></thead>
<tbody>{each(STATES, ([state, does, ...css]) => (<><tr><td>{state}</td><td>{does}</td><td>{each(css, (line) => (<><div><code>{line}</code></div></>))}</td></tr></>))}</tbody></table></div>
<p class="s-surfaces-page">A part of your own that has a class of ours, such as <code>{'<a class="pm-button">'}</code> or <code>{'<div class="pm-list-item">'}</code>, is off with <code>aria-disabled="true"</code>. A link has no <code>disabled</code>.</p>
<h2 class="s-surfaces-page" id="your-own">A surface of your own</h2>
<p class="s-surfaces-page">To create your own surface, define every token of the table under a selector such as{' '}<code>[data-surface="paper"]</code>. In TypeScript,{' '}<code>Record&lt;SurfaceToken, string&gt;</code>{' '}from{' '}<code>@prismora/elements/theme</code>{' '}tells you when one is missing.</p></>
  )
}
