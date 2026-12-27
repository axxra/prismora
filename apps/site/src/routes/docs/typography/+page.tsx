import './TypographyPage.css'
import { each, state } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { FONT_PAIRINGS, SCRIPTS, typeScale } from '@prismora/elements/tokens'

const NAMES = ['Arabic, India and Sri Lanka, Ethiopic, Thai, Lao, Thaana', 'Burmese, Shan, Mon, Khmer, Tibetan', 'Nastaliq (Urdu, Western Punjabi, Kashmiri, Saraiki)']
const scripts = SCRIPTS.map((s, i) => ({ ...s, name: NAMES[i] ?? '' }))

export default function TypographyPage() {
  'use island';
  const pairings = Object.entries(FONT_PAIRINGS);
    const SIZES = Object.keys(typeScale());
    const font = state('inter');
    const size = state('md');
    const measure = state('normal');
  return (
    <><h1 class="s-typography-page">Typography &amp; fonts</h1>
<p class="pm-lead s-typography-page">A fluid type scale, self-hosted open-licence fonts, one-attribute font pairings, long-form prose styling and text utilities. All of it is tokens, so a theme or a single attribute changes it everywhere.</p>
<h2 class="s-typography-page" id="fonts">Fonts</h2>
<p class="s-typography-page"><code>@prismora/fonts</code>{' '}ships 12 variable fonts under the SIL Open Font License, served from your own site (no third-party requests). Each file uses{' '}<code>unicode-range</code>, so a page downloads only the character subsets it shows. Without any font import, every pairing falls back to the device's system fonts.</p>
<Code code={`bun add @prismora/fonts

// every font of one pairing
import '@prismora/fonts/pairing-inter.css';
// or single fonts
import '@prismora/fonts/fraunces';
import '@prismora/fonts/jetbrains-mono';`} />
<h2 class="s-typography-page" id="pairings">Pairings</h2>
<p class="s-typography-page">A pairing sets four families at once:{' '}<code>--pm-font-sans</code>{' '}(UI),{' '}<code>--pm-font-display</code>{' '}(headings),{' '}<code>--pm-font-serif</code>{' '}and{' '}<code>--pm-font-mono</code>, plus{' '}<code>--pm-font-body</code>{' '}for long-form reading text. Apply it with{' '}<code>data-font</code>{' '}on any element (the whole page, one section or one card), set{' '}<code>typography.font</code>{' '}in your theme, or let people pick one:{' '}<code>ThemeController.set(&#123; font &#125;)</code>{' '}saves it and restores it before first paint. Try{' '}<em>Font</em>{' '}in the display settings (gear icon, top right).</p>
<p class="s-typography-page">The titles that elements draw follow your theme's headings too: a dialog, a drawer, an empty state, a wizard's step. They take the display font and <code>typography.headingWeight</code>, and <code>headingLeading</code> and <code>headingTracking</code> where your theme sets them.</p>
<div class="pairs s-typography-page" data-specimen>{each(pairings, ([id, p]) => (<><figure class="pm-card pair" data-font={id}><span class="pm-eyebrow">{id}</span>
<p class="pm-heading pm-text-2xl">{p.label}: Quick brown fox</p>
<p class="pm-font-body">{p.description}{' '}The five boxing wizards jump quickly — 0123456789.</p>
<code class="pm-font-mono">const total = items.reduce(sum, 0);</code></figure></>))}</div>
<Code code={`<html data-font="editorial">            <!-- whole page -->
<section data-font="friendly">…</section> <!-- just this area -->`} />
<Code code={`defineTheme({ seed: '#7c5cff', typography: { font: 'grotesk', scale: 1.25 } });
// or your own families (override the pairing)
defineTheme({ seed: '#7c5cff', typography: { sans: "'Your Sans', system-ui, sans-serif", display: "'Your Display', serif" } });`} />
<h2 class="s-typography-page" id="type-scale">Type scale</h2>
<p class="s-typography-page">Nine steps from a modular ratio (<code>typography.scale</code>, default 1.2). Sizes are fluid: the larger steps shrink smoothly on small screens, so headings never overflow a phone, and on screens wider than 1280px the whole scale grows evenly with the root size (<code>typography.growth</code>, see <a href="/docs/tokens#layout">Layout and screen size</a>). Everything is in{' '}<code>rem</code>, so the user's browser text size and the{' '}<em>Text size</em>{' '}display setting (<code>data-text-size="sm|lg|xl"</code>) scale type, spacing and controls together.</p>
<div class="scale s-typography-page">{each([...SIZES].reverse(), (s) => (<><div class="row"><code>--pm-font-size-{s}</code><span class="size-sample" style={{ "font-size": `var(--pm-font-size-${s})` }}>Aa Prismora</span></div></>))}</div>
<h2 class="s-typography-page" id="prose">Prose</h2>
<p class="s-typography-page">Put{' '}<code>class="pm-prose"</code>{' '}on Markdown or CMS output. It styles headings, paragraphs, lists, quotes, code, tables, figures and more with a readable line length, using the pairing's body font (serif for{' '}<em>editorial</em>).{' '}<code>data-size="sm|lg"</code>{' '}and{' '}<code>data-measure="narrow|wide|none"</code>{' '}adjust it.</p>
<div class="pm-cluster controls s-typography-page"><pm-select label="Font" size="sm" value={font.value} onPm-change={(e: CustomEvent<{ value: string }>) => (font.value = e.detail.value as typeof font.value)}>{each(pairings, ([id, p]) => (<><option value={id}>{p.label}</option></>))}</pm-select>{' '}
<pm-select label="Size" size="sm" value={size.value} onPm-change={(e: CustomEvent<{ value: string }>) => (size.value = e.detail.value as typeof size.value)}><option value="sm">sm</option><option value="md">md</option><option value="lg">lg</option></pm-select>{' '}
<pm-select label="Measure" size="sm" value={measure.value} onPm-change={(e: CustomEvent<{ value: string }>) => (measure.value = e.detail.value as typeof measure.value)}><option>narrow</option><option>normal</option><option>wide</option></pm-select></div>
<article class="pm-prose sample s-typography-page" data-font={font.value} data-size={size.value === 'md' ? undefined : size.value} data-measure={measure.value === 'normal' ? undefined : measure.value}><h2 id="designing-with-one-seed">Designing with one seed</h2>
<p class="pm-lead">Every colour, surface and font in a Prismora theme flows from a handful of decisions.</p>
<p>Good typography is mostly{' '}<strong>rhythm</strong>: consistent line height, a comfortable{' '}<a href="#prose">line length</a>{' '}and clear contrast between levels. Inline{' '}<code>code</code>,{' '}<kbd>Ctrl</kbd>{' '}+{' '}<kbd>K</kbd>{' '}and{' '}<mark>highlights</mark>{' '}keep their own voice.</p>
<blockquote>Type is a beautiful group of letters, not a group of beautiful letters.</blockquote>
<h3 id="what-you-get">What you get</h3>
<ul><li>Fluid sizes that adapt to the screen</li><li>Variable fonts with every weight in one file</li><li>Pairings you can switch per page or per section</li></ul>
<pre><code>{"import '@prismora/fonts/pairing-editorial.css';"}</code></pre>
<table class="pm-table"><thead><tr><th>Token</th><th>Value</th></tr></thead><tbody><tr><td>--pm-measure-normal</td><td>65ch</td></tr><tr><td>--pm-line-height-relaxed</td><td>1.65</td></tr></tbody></table></article>
<h2 class="s-typography-page" id="utilities">Utilities</h2>
<table class="pm-table s-typography-page"><thead><tr><th>Class</th><th>Does</th></tr></thead>
<tbody><tr><td><code>.pm-font-sans | serif | display | mono | body</code></td><td>Family by role</td></tr>
<tr><td><code>.pm-text-xs … .pm-text-5xl</code></td><td>Size from the scale</td></tr>
<tr><td><code>.pm-display, .pm-heading, .pm-lead, .pm-eyebrow, .pm-caption</code></td><td>Text styles by look, independent of h1–h6</td></tr>
<tr><td><code>.pm-weight-regular | medium | semibold | bold</code>,{' '}<code>.pm-italic</code></td><td>Weight and style</td></tr>
<tr><td><code>.pm-leading-tight | snug | normal | relaxed</code>,{' '}<code>.pm-tracking-tight | wide</code>,{' '}<code>.pm-uppercase</code></td><td>Line height and letter spacing</td></tr>
<tr><td><code>.pm-text-start | center | end</code>,{' '}<code>.pm-text-accent | success | warning | danger</code>,{' '}<code>.pm-muted</code></td><td>Alignment and colour</td></tr>
<tr><td><code>.pm-truncate</code>,{' '}<code>.pm-line-clamp</code>{' '}(<code>--pm-lines</code>),{' '}<code>.pm-balance</code>,{' '}<code>.pm-pretty</code>,{' '}<code>.pm-nowrap</code>,{' '}<code>.pm-measure</code></td><td>Wrapping and overflow</td></tr>
<tr><td><code>.pm-tabular</code>,{' '}<code>.pm-slashed-zero</code></td><td>Number styles for tables and figures</td></tr></tbody></table>
<p class="s-typography-page">Tokens:{' '}<code>--pm-font-*</code>,{' '}<code>--pm-font-size-*</code>,{' '}<code>--pm-font-weight-*</code>,{' '}<code>--pm-line-height-*</code>,{' '}<code>--pm-tracking-*</code>,{' '}<code>--pm-measure-*</code>. CSS-only projects can import just{' '}<code>@prismora/elements/css/typography.css</code>.</p>
<h2 class="s-typography-page" id="scripts">Languages with tall scripts</h2>
<p class="s-typography-page">Some scripts have marks above and below their letters, or join them. Say the language with{' '}<code>lang</code>{' '}on the page or on a part of it, and headings and text there get the line height the script needs and no letter spacing. Pages in every other language stay as the theme says. Fields and buttons keep their height.</p>
<table class="pm-table s-typography-page"><thead><tr><th>Script</th><th>Languages</th><th>Headings</th><th>Text</th></tr></thead><tbody>
{scripts.map(({ name, languages, heading, body }) => <tr><td>{name}</td><td><code>{languages.join(' ')}</code></td><td>{heading}</td><td>{body}</td></tr>)}</tbody></table>
<p class="s-typography-page">These are the least line heights: a theme with a larger one keeps it. They have no specificity, so any rule of yours wins:{' '}<code>{':root:lang(th) { --pm-heading-leading-min: 1.45 }'}</code>. The tokens are{' '}<code>--pm-heading-leading-min</code>,{' '}<code>--pm-body-leading-min</code>{' '}and{' '}<code>--pm-script-tracking</code>{' '}(a length, instead of every step of letter spacing). A language written in Latin letters (<code>hi-Latn</code>) keeps the theme's own.</p></>
  )
}
