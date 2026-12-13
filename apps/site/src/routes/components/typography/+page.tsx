import './TypographyPage.css'
import { each, state, bindTo } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { ComponentNav } from '#lib/components/ComponentNav.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { FONT_PAIRINGS } from '@prismora/elements/tokens'
import { setServerUrl } from '#lib/app-state.ts'

export default function TypographyPage(props: { url: URL }) {
  'use island';
  // Before anything inside renders: the root layout's own call comes after its children are built, too late for the sidebars.
  setServerUrl(props.url)
  // Specimen playground: every control maps to one attribute or class.
    const font = state('');
    const size = state('md');
    const sample = state('The quick brown fox jumps over the lazy dog');
    const SIZES = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'] as const;
    const WEIGHTS = ['regular', 'medium', 'semibold', 'bold'] as const;

    const STYLES: { cls: string; el: string; text: string; note: string }[] = [
      { cls: 'pm-display', el: 'h1', text: 'One seed, every theme', note: 'Hero headline: display family, largest size, tight tracking, balanced lines.' },
      { cls: 'pm-heading pm-text-3xl', el: 'h2', text: 'Section heading', note: 'Heading look at any size: pair `pm-heading` with a `pm-text-*` size.' },
      { cls: 'pm-heading pm-text-xl', el: 'h3', text: 'Card or panel heading', note: 'Same class, smaller size. Keep h1–h6 for structure; classes set the look.' },
      { cls: 'pm-lead', el: 'p', text: 'A lead paragraph introduces the page in a larger, quieter voice.', note: 'Intro paragraph under a heading.' },
      { cls: 'pm-eyebrow', el: 'span', text: 'New in 1.0', note: 'Small uppercase label above a heading.' },
      { cls: 'pm-caption', el: 'span', text: 'Updated 3 minutes ago', note: 'Secondary detail under content, images and fields.' },
      { cls: 'pm-muted', el: 'p', text: 'Muted text for supporting copy; still meets AA contrast on every background.', note: 'Lower-emphasis text.' },
    ];
    const html = (s: (typeof STYLES)[number]) => `<${s.el} class="${s.cls}">${s.text}</${s.el}>`;
    /** Shown on this page as a div, so the specimens do not add headings to the page outline. */
    const live = (s: (typeof STYLES)[number]) => `<div class="${s.cls}">${s.text}</div>`;

    const UTILS: { title: string; id: string; note: string; code: string }[] = [
      { id: 'truncate', title: 'Truncate and clamp', note: 'One line with an ellipsis, or a fixed number of lines (`--pm-lines`, default 2).',
        code: `<p class="pm-truncate">Order #1042 for Ada Lovelace, shipped from the Lisbon warehouse on Tuesday</p>
  <p class="pm-line-clamp" style="--pm-lines: 2">Prismora derives every colour, surface and state from one seed colour, checks contrast for you, and ships the result as plain CSS that works in any framework or none at all.</p>` },
      { id: 'wrapping', title: 'Balanced and pretty wrapping', note: '`pm-balance` evens out heading lines; `pm-pretty` avoids a single word on the last line of a paragraph.',
        code: `<h3 class="pm-heading pm-text-xl pm-balance">A heading that wraps onto two lines of similar length</h3>
  <p class="pm-pretty pm-measure">Body copy set to a comfortable measure, with the last line kept from ending on one short word.</p>` },
      { id: 'measure', title: 'Line length', note: '`pm-measure` keeps a paragraph or a block to a readable line length; `data-measure="narrow"` or `"wide"` takes the shorter or the longer one, as on `pm-prose`.',
        code: `<p class="pm-measure" data-measure="narrow">A narrow measure, for a lead under a centred heading or a short note beside a form.</p>
  <p class="pm-measure" data-measure="wide">A wide measure, for running text in a wide column where the normal line length would leave too much room on the side.</p>` },
      { id: 'numbers', title: 'Numbers', note: 'Tabular figures keep columns of numbers aligned; slashed zero helps in codes and ids.',
        code: `<p class="pm-tabular">1,204.50<br>  318.07<br>9,871.00</p>
  <p class="pm-slashed-zero pm-font-mono">ID 0O08-B0O1</p>` },
      { id: 'colour', title: 'Colour and alignment', note: 'Text colours come from the theme, so they keep their contrast in light and dark.',
        code: `<p class="pm-text-accent">Accent text</p>
  <p class="pm-text-success">Payment received</p>
  <p class="pm-text-warning">Card expires soon</p>
  <p class="pm-text-danger">Payment failed</p>
  <p class="pm-text-end pm-muted">Aligned to the end (right in LTR, left in RTL)</p>` },
      { id: 'families', title: 'Font families', note: 'Each theme has body, display, serif and mono families; `data-font` on any element switches the pairing for that area.',
        code: `<p class="pm-font-body">Body: interface and paragraphs</p>
  <p class="pm-font-display pm-text-xl">Display: headings</p>
  <p class="pm-font-serif">Serif: long reads and quotes</p>
  <p class="pm-font-mono">Mono: code and data 0123456789</p>` },
    ];
    const PROSE = `<article class="pm-prose">
    <h2>Release notes</h2>
    <p class="pm-lead">Everything inside <code>pm-prose</code> is styled: no classes on the content.</p>
    <p>Use it for Markdown or CMS output. Links are <a href="#prose">underlined</a>, <strong>strong text</strong> is heavier, and <kbd>Ctrl</kbd> <kbd>K</kbd> looks like keys.</p>
    <ul><li>Lists, quotes, tables and code blocks</li><li>Comfortable line length and spacing</li></ul>
    <blockquote>One seed, every theme.</blockquote>
  </article>`;
  return (
    <><div class="pm-container site-doc-shell s-typography-page"><ComponentNav current="typography" />
<article class="site-prose" data-wide><div class="pm-cluster"><span class="pm-eyebrow">Foundations</span><span class="pm-badge" data-tone="info" data-size="md">CSS classes</span></div>
<h1>Typography</h1>
<p class="pm-lead">Text styles as plain CSS classes: display and heading looks, lead, eyebrow and caption text, a fluid size scale, weights, wrapping and number utilities, and{' '}<code>pm-prose</code>{' '}for long-form content. Everything reads the theme's font tokens, so one{' '}<code>data-font</code>{' '}attribute restyles it all.</p>
<section class="specimen" aria-label="Type specimen"><div class="site-demo-box spec-stage" data-font={font.value || undefined}><p class="pm-heading spec-text" id="spec-text" style={`font-size: var(--pm-font-size-${size.value})`}>{sample.value || 'Type something'}</p>
<p class="pm-caption"><code>--pm-font-size-{size.value}</code>{(font.value) ? (<>·{' '}<code>data-font="{font.value}"</code></>) : null}</p></div>
<form class="spec-controls" onSubmit={(e) => e.preventDefault()}><div class="pm-field"><label class="pm-label" for="spec-sample">Sample text</label><input class="pm-input" id="spec-sample" data-size="sm" value={sample.value} onInput={(e: Event) => (sample.value = (e.currentTarget as HTMLInputElement).value)} /></div>
<div class="pm-field"><label class="pm-label" for="spec-font">Font pairing</label>
<select class="pm-select" id="spec-font" data-size="sm" value={font.value} onChange={(e: Event) => (font.value = (e.currentTarget as HTMLInputElement).value)}><option value="">Theme default</option>
{each(Object.entries(FONT_PAIRINGS), ([k, p]) => (<><option value={k}>{p.label}</option></>))}</select></div>
<div class="pm-field"><span class="pm-label" id="spec-size-l">Size</span><Segmented value={bindTo(size)} options={SIZES.map((v) => ({ value: v, label: v }))} name="spec-size" label="Size" size="sm" /></div></form></section>
<h2 id="styles">Text styles</h2>
<p class="pm-muted">Ready-made looks. The element gives the structure, the class gives the look.</p>
<div class="pm-card rows">{each(STYLES, (s) => (<><div class="row"><div class="row-demo" innerHTML={live(s)} />
<div class="row-meta"><code>.{s.cls.split(' ').join(' .')}</code><span class="pm-caption">{s.note.replaceAll('`', '')}</span></div></div></>))}</div>
<Code code={STYLES.map(html).join('\n')} lang="markup" label="Text styles" />
<h2 id="scale">Size scale</h2>
<p class="pm-muted">Nine steps,{' '}<code>pm-text-xs</code>{' '}to{' '}<code>pm-text-5xl</code>. Larger steps are fluid: they shrink a little on small screens. The whole scale follows the user's Text size setting.</p>
<div class="pm-card rows">{each([...SIZES].reverse(), (s) => (<><div class="row scale"><code>pm-text-{s}</code><span class={`pm-text-${s} pm-truncate`}>Design with one seed</span></div></>))}</div>
<h2 id="weights">Weights, leading and tracking</h2>
<div class="site-demo-box weights">{each(WEIGHTS, (w) => (<><p class={`pm-text-xl pm-weight-${w}`}>{w[0]!.toUpperCase() + w.slice(1)}{' '}<span class="pm-text-xs pm-muted"><code>pm-weight-{w}</code></span></p></>))}
<p class="pm-leading-tight">Tight leading for headings that wrap onto more than one line in a narrow column.{' '}<span class="pm-text-xs pm-muted"><code>pm-leading-tight</code></span></p>
<p class="pm-leading-relaxed">Relaxed leading for long paragraphs that need more room between lines to read well.{' '}<span class="pm-text-xs pm-muted"><code>pm-leading-relaxed</code></span></p>
<p class="pm-uppercase pm-text-sm">Uppercase with wider tracking{' '}<span class="pm-text-xs pm-muted"><code>pm-uppercase</code></span></p></div>
{each(UTILS, (u) => (<><h2 id={u.id}>{u.title}</h2>
<p class="pm-muted" innerHTML={u.note.replace(/`([^`]+)`/g, '<code>$1</code>')} />
<div class="site-demo-box util" innerHTML={u.code} />
<Code code={u.code} lang="markup" label={u.title} /></>))}
<h2 id="prose">Prose</h2>
<p class="pm-muted">For content you do not control (Markdown, CMS, user-written text). Options:{' '}<code>data-size="sm | lg"</code>{' '}and{' '}<code>data-measure="narrow | wide | none"</code>.</p>
<div class="site-demo-box util" innerHTML={PROSE} />
<Code code={PROSE} lang="markup" label="Prose" />
<h2 id="tokens">Tokens and fonts</h2>
<p>Sizes, weights, line heights, tracking and families are tokens (<code>--pm-font-size-lg</code>,{' '}<code>--pm-font-weight-semibold</code>,{' '}<code>--pm-line-height-snug</code>,{' '}<code>--pm-tracking-tight</code>,{' '}<code>--pm-font-display</code>) that you can use in your own CSS. Choosing fonts, pairings and the scale ratio is covered in{' '}<a href="/docs/typography">Typography &amp; fonts</a>.</p></article></div></>
  )
}
