import './TokensPage.css'
import { REPO_URL } from '@prismora/elements/version'
import { each } from '#lib/reactive.ts'
import { space, radiusBase, controlHeight, elevation, typeScale, width, fluidSpace, VIEWPORT, ROOT_GROWTH } from '@prismora/elements/tokens'

export default function TokensPage() {
  const type = typeScale(1.2);
  return (
    <><h1 class="s-tokens-page">Tokens</h1>
<p class="pm-lead s-tokens-page">Four tiers, all prefixed{' '}<code>--pm-</code>. Use the highest tier that fits: semantic and UI tokens adapt to themes, modes and surfaces automatically.</p>
<table class="pm-table s-tokens-page"><thead><tr><th>Tier</th><th>Examples</th></tr></thead>
<tbody><tr><td>1 · Primitive</td><td><code>--pm-accent-9</code>{' '}<code>--pm-space-4</code>{' '}<code>--pm-radius-md</code>{' '}<code>--pm-duration-fast</code></td></tr>
<tr><td>2 · Semantic</td><td><code>--pm-color-fg</code>{' '}<code>--pm-color-accent-solid</code>{' '}<code>--pm-color-danger-text</code>{' '}<code>--pm-color-ring</code></td></tr>
<tr><td>3 · UI</td><td><code>--pm-sf-bg</code>{' '}<code>--pm-sf-shadow</code>{' '}<code>--pm-control-height-md</code>{' '}<code>--pm-tone-solid</code></td></tr>
<tr><td>4 · Component</td><td><code>--pm-dialog-width</code>{' '}<code>--pm-default-button-variant</code></td></tr></tbody></table>
<h2 class="s-tokens-page" id="semantic-colours">Semantic colours</h2>
<div class="pm-grid colours s-tokens-page" data-demo>{each(['bg-canvas', 'bg-surface', 'bg-muted', 'bg-hover', 'fg', 'fg-muted', 'border', 'border-strong', 'ring', 'accent-solid', 'accent-soft', 'accent-text', 'secondary-solid', 'success-solid', 'warning-solid', 'danger-solid', 'info-solid'], (t) => (<><div class="pm-cluster colour"><span class="pm-color-swatch" style={{ "--_c": `var(--pm-color-${t})` }}></span><span class="pm-text-xs"><code>--pm-color-{t}</code></span></div></>))}</div>
<h2 class="s-tokens-page" id="space">Space</h2>
<table class="pm-table s-tokens-page"><tbody>{each(Object.entries(space), ([k, v]) => (<><tr><td><code>--pm-space-{k}</code></td><td>{v}</td><td><span class="space-bar" style={{ "inline-size": `var(--pm-space-${k})` }}></span></td></tr></>))}</tbody></table>
<h2 class="s-tokens-page" id="radius">Radius</h2>
<p class="s-tokens-page">Components use the three roles, which follow{' '}<code>--pm-radius</code>{' '}(see{' '}<a href="/docs/theming#parameters">Parameters</a>): a surface, a control, a chip. The steps below are for your own shapes.</p>
<div class="pm-cluster s-tokens-page" data-specimen>{each(['surface', 'control', 'chip'], (k) => (<><div class="radius pm-text-xs" style={{ "border-radius": `var(--pm-radius-${k})` }}>{k}</div></>))}</div>
<div class="pm-cluster s-tokens-page" data-specimen>{each(Object.keys(radiusBase), (k) => (<><div class="radius pm-text-xs" style={{ "border-radius": `var(--pm-radius-${k})` }}>{k}</div></>))}</div>
<h2 class="s-tokens-page" id="control-height">Control height</h2>
<p class="s-tokens-page">One height per size for every control: buttons and icon buttons, segmented controls, the theme switch, inputs, selects, toggles and the search trigger (<code>.pm-search-trigger</code>, a button drawn as a search field) all read{' '}<code>--pm-control-height-&lt;size&gt;</code>, so a row of controls of one size lines up in a header or a toolbar with no CSS of your own. A size is also one size of text (<code>xs</code>, <code>sm</code>, <code>sm</code>, <code>md</code> and <code>lg</code> of the type scale, from xs to xl) and one of icons (<code>--pm-icon-sm</code>, from lg on <code>--pm-icon-md</code>), whatever the size of the text around the control. An icon button has its icon a step larger from md on. <code>--pm-density</code>{' '}scales them; on touch screens every size is at least 44 px (<code>--pm-touch-min</code>, and <code>--pm-touch-min-sm</code>{' '}for xs and sm; set them to <code>0px</code> to opt out).</p>
<table class="pm-table s-tokens-page"><tbody>{each(Object.entries(controlHeight), ([k, v]) => (<><tr><td><code>--pm-control-height-{k}</code></td><td>{v}rem</td></tr></>))}</tbody></table>
<div class="pm-cluster s-tokens-page" role="group" aria-label="Controls of one size"><button type="button" class="pm-search-trigger" data-size="sm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><span class="pm-search-trigger-text">Search docs</span><kbd class="pm-kbd">⌘K</kbd></button><button type="button" class="pm-button" data-size="sm">Save</button><input class="pm-input" data-size="sm" aria-label="Name" placeholder="Name" style={{ "inline-size": "10rem" }} /><div class="pm-segmented" data-size="sm" role="radiogroup" aria-label="View"><button type="button" class="pm-segment" role="radio" aria-checked="true">List</button><button type="button" class="pm-segment" role="radio" aria-checked="false">Grid</button></div></div>
<h2 class="s-tokens-page" id="type-scale-fluid">Type scale (fluid)</h2>
<div class="pm-stack type-scale s-tokens-page" data-demo>{each(Object.entries(type), ([k, v]) => (<><div style={{ "font-size": `var(--pm-font-size-${k})` }}>{k}{' '}— The quick brown fox{' '}<code class="pm-muted">{v}</code></div></>))}</div>
<h2 class="s-tokens-page" id="layout">Layout and screen size</h2>
<p class="s-tokens-page">One column for a whole site or app: <code>--pm-width-page</code>{' '}lines up the header, sections, page content and footer. Set it once (or a theme's own value) and every edge follows. <code>--pm-container</code>{' '}on an element narrows or widens just that block.</p>
<table class="pm-table s-tokens-page"><tbody>{each(Object.entries(width), ([k, v]) => (<><tr><td><code>--pm-width-{k}</code></td><td>{v}</td></tr></>))}{each(Object.entries(fluidSpace), ([k, v]) => (<><tr><td><code>--pm-{k}</code></td><td><span class="pm-text-xs"><code>{v}</code></span></td></tr></>))}</tbody></table>
<p class="s-tokens-page">The system is designed between a {VIEWPORT.min}px phone and a {VIEWPORT.max}px monitor. Up to {VIEWPORT.base}px, headings, gutters and section spacing grow step by step. From {VIEWPORT.base}px to {VIEWPORT.max}px everything grows evenly, as if zoomed: the root size (<code>--pm-root-size</code>) goes from the user's own size to {ROOT_GROWTH} times it, and every token in <code>rem</code>{' '}follows, widths included. <code>typography.growth</code>{' '}in the theme sets how much (1 keeps the size fixed); the user's text size setting still applies on top.</p>
<h2 class="s-tokens-page" id="figma">Figma variables</h2>
<p>Import the light and dark <code>.tokens.json</code> files from the <a href={`${REPO_URL}/releases/latest`}>release</a> together into one Figma variables collection. For your own theme, choose Export → Figma Variables in the <a href="/generator">theme generator</a>, or run <code>prismora theme export --format figma -o figma</code> in your app: you get a file for each mode. The <a href={`${REPO_URL}/blob/main/docs/figma.md`}>export guide</a> explains how aliases, units and responsive values are represented.</p>
<h2 class="s-tokens-page" id="elevation">Elevation</h2>
<div class="pm-cluster elevations s-tokens-page" data-demo>{each(Object.keys(elevation), (k) => (<><div class="pm-card" data-size="sm" data-elevation={k}>{k}</div></>))}</div></>
  )
}
