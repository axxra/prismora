<script lang="ts">
  import Code from '#lib/components/Code.svelte';
  import ComponentNav from '#lib/components/ComponentNav.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import { FONT_PAIRINGS } from '@prismora/tokens';

  // Specimen playground: every control maps to one attribute or class.
  let font = $state('');
  let size = $state('md');
  let sample = $state('The quick brown fox jumps over the lazy dog');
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
</script>

<div class="pm-container doc-shell">
  <ComponentNav current="typography" />
  <article class="prose" style="max-inline-size: 60rem">
    <div class="pm-cluster"><span class="eyebrow">Foundations</span><span class="pm-badge" data-tone="info" data-size="md">CSS classes</span></div>
    <h1>Typography</h1>
    <p class="lead">Text styles as plain CSS classes: display and heading looks, lead, eyebrow and caption text, a fluid size scale, weights, wrapping and number utilities, and <code>pm-prose</code> for long-form content. Everything reads the theme's font tokens, so one <code>data-font</code> attribute restyles it all.</p>

    <section class="specimen" aria-label="Type specimen">
      <div class="demo-box spec-stage" data-font={font || undefined}>
        <p class="pm-heading spec-text" style="font-size: var(--pm-font-size-{size})" id="spec-text">{sample || 'Type something'}</p>
        <p class="pm-caption"><code>--pm-font-size-{size}</code>{#if font} · <code>data-font="{font}"</code>{/if}</p>
      </div>
      <form class="spec-controls" onsubmit={(e) => e.preventDefault()}>
        <div class="pm-field"><label class="pm-label" for="spec-sample">Sample text</label><input id="spec-sample" class="pm-input" data-size="sm" bind:value={sample} /></div>
        <div class="pm-field">
          <label class="pm-label" for="spec-font">Font pairing</label>
          <select id="spec-font" class="pm-select" data-size="sm" bind:value={font}>
            <option value="">Theme default</option>
            {#each Object.entries(FONT_PAIRINGS) as [k, p]}<option value={k}>{p.label}</option>{/each}
          </select>
        </div>
        <div class="pm-field"><span class="pm-label" id="spec-size-l">Size</span><Segmented bind:value={size} options={SIZES.map((v) => ({ value: v, label: v }))} name="spec-size" label="Size" size="sm" /></div>
      </form>
    </section>

    <h2 id="styles">Text styles</h2>
    <p class="pm-muted">Ready-made looks. The element gives the structure, the class gives the look.</p>
    <div class="rows">
      {#each STYLES as s}
        <div class="row">
          <div class="row-demo">{@html live(s)}</div>
          <div class="row-meta"><code>.{s.cls.split(' ').join(' .')}</code><span class="pm-caption">{s.note.replaceAll('`', '')}</span></div>
        </div>
      {/each}
    </div>
    <Code code={STYLES.map(html).join('\n')} lang="markup" label="Text styles" />

    <h2 id="scale">Size scale</h2>
    <p class="pm-muted">Nine steps, <code>pm-text-xs</code> to <code>pm-text-5xl</code>. Larger steps are fluid: they shrink a little on small screens. The whole scale follows the user's Text size setting.</p>
    <div class="rows">
      {#each [...SIZES].reverse() as s}
        <div class="row scale"><code>pm-text-{s}</code><span class="pm-text-{s} pm-truncate">Design with one seed</span></div>
      {/each}
    </div>

    <h2 id="weights">Weights, leading and tracking</h2>
    <div class="demo-box weights">
      {#each WEIGHTS as w}<p class="pm-text-xl pm-weight-{w}">{w[0]!.toUpperCase() + w.slice(1)} <code class="pm-text-xs pm-muted">pm-weight-{w}</code></p>{/each}
      <p class="pm-leading-tight">Tight leading for headings that wrap onto more than one line in a narrow column. <code class="pm-text-xs pm-muted">pm-leading-tight</code></p>
      <p class="pm-leading-relaxed">Relaxed leading for long paragraphs that need more room between lines to read well. <code class="pm-text-xs pm-muted">pm-leading-relaxed</code></p>
      <p class="pm-uppercase pm-text-sm">Uppercase with wider tracking <code class="pm-text-xs pm-muted">pm-uppercase</code></p>
    </div>

    {#each UTILS as u}
      <h2 id={u.id}>{u.title}</h2>
      <p class="pm-muted">{@html u.note.replace(/`([^`]+)`/g, '<code>$1</code>')}</p>
      <div class="demo-box util">{@html u.code}</div>
      <Code code={u.code} lang="markup" label={u.title} />
    {/each}

    <h2 id="prose">Prose</h2>
    <p class="pm-muted">For content you do not control (Markdown, CMS, user-written text). Options: <code>data-size="sm | lg"</code> and <code>data-measure="narrow | wide | none"</code>.</p>
    <div class="demo-box util">{@html PROSE}</div>
    <Code code={PROSE} lang="markup" label="Prose" />

    <h2 id="tokens">Tokens and fonts</h2>
    <p>Sizes, weights, line heights, tracking and families are tokens (<code>--pm-font-size-lg</code>, <code>--pm-font-weight-semibold</code>, <code>--pm-line-height-snug</code>, <code>--pm-tracking-tight</code>, <code>--pm-font-display</code>) that you can use in your own CSS. Choosing fonts, pairings and the scale ratio is covered in <a href="/docs/typography">Typography &amp; fonts</a>.</p>
  </article>
</div>

<style>
  .specimen { display: grid; grid-template-columns: minmax(0, 1fr) 15rem; gap: var(--pm-space-4); }
  @media (width < 50rem) { .specimen { grid-template-columns: minmax(0, 1fr); } }
  .spec-stage { display: grid; align-content: center; gap: var(--pm-space-3); min-block-size: 14rem; overflow: hidden; }
  .spec-text { margin: 0; overflow-wrap: anywhere; }
  .spec-controls { display: grid; gap: var(--pm-space-3); align-content: start; }
  .spec-controls :global(.pm-segmented) { flex-wrap: wrap; }
  .rows { display: grid; border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-lg); overflow: hidden; background: var(--pm-sf-image), var(--pm-sf-bg); box-shadow: var(--pm-sf-shadow); -webkit-backdrop-filter: var(--pm-sf-backdrop); backdrop-filter: var(--pm-sf-backdrop); }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) 16rem; gap: var(--pm-space-4); align-items: center; padding: var(--pm-space-4) var(--pm-space-5); }
  .row + .row { border-block-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .row-demo { min-inline-size: 0; }
  .row-demo :global(*) { margin: 0; }
  .row-meta { display: grid; gap: 2px; justify-items: start; }
  .row.scale { grid-template-columns: 7.5rem minmax(0, 1fr); align-items: baseline; padding-block: var(--pm-space-3); }
  .weights, .util { display: grid; gap: var(--pm-space-3); justify-items: stretch; }
  .weights p, .util :global(p), .util :global(h3) { margin: 0; }
  .util :global(.pm-truncate), .util :global(.pm-line-clamp) { max-inline-size: 24rem; }
  @media (width < 44rem) { .row { grid-template-columns: minmax(0, 1fr); gap: var(--pm-space-2); } }
</style>
