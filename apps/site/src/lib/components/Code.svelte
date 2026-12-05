<script lang="ts">
  import { LANG_LABEL, detectLang, highlight, type Lang } from '#lib/highlight.ts';

  /** `label` names the block for assistive tech; `lang` overrides the guess; `file` shows a file name in the bar. */
  let { code, label = 'Code', lang, file }: { code: string; label?: string; lang?: Lang; file?: string } = $props();
  const language = $derived(lang ?? detectLang(code));
  const html = $derived(highlight(code, language));
  const long = $derived(code.split('\n').length > 28);

  let copied = $state(false);
  let wrap = $state(false);
  let expanded = $state(false);
  let pre: HTMLPreElement | undefined = $state();

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch {
      // Clipboard blocked (permissions, insecure context): select the code so Ctrl/⌘+C works.
      const range = document.createRange();
      if (pre) { range.selectNodeContents(pre); getSelection()?.removeAllRanges(); getSelection()?.addRange(range); }
      return;
    }
    setTimeout(() => (copied = false), 1500);
  }
</script>

<div class="code-wrap" data-long={long && !expanded ? '' : undefined}>
  <div class="code-bar">
    <span class="code-lang">{file ?? LANG_LABEL[language]}</span>
    <span class="pm-spacer"></span>
    <button type="button" class="pm-button code-btn" data-variant="ghost" data-tone="neutral" data-size="xs" aria-pressed={wrap} onclick={() => (wrap = !wrap)} title="Wrap long lines">Wrap</button>
    <button type="button" class="pm-button code-btn copy" data-variant="ghost" data-tone="neutral" data-size="xs" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable region must be keyboard-reachable, WCAG 2.1.1) -->
  <pre class="code" data-wrap={wrap ? '' : undefined} tabindex="0" aria-label={label} bind:this={pre}><code>{@html html}</code></pre>
  {#if long}
    <button type="button" class="code-more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>{expanded ? 'Show less' : `Show all ${code.split('\n').length} lines`}</button>
  {/if}
  <span class="pm-visually-hidden" aria-live="polite">{copied ? 'Copied to clipboard' : ''}</span>
</div>

<style>
  /* Code is set into the page: a well of the surface in use (a quiet fill on flat, pressed in on neumorphic, a ring
     on outline, a veil on glass), with the page's own text colours on it. */
  .code-wrap {
    position: relative; border-radius: var(--pm-radius-lg); overflow: hidden;
    background: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow); color: var(--pm-color-fg);
  }
  .code-bar { display: flex; align-items: center; gap: var(--pm-space-1); min-block-size: 2.25rem; padding-inline: var(--pm-space-4) var(--pm-space-2); border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-border); background: var(--pm-sf-subtle); }
  .code-lang { font-size: var(--pm-font-size-xs); font-weight: 600; letter-spacing: .04em; color: var(--pm-color-fg-muted); }
  /* Wrap and Copy are Prismora buttons (ghost, neutral). */
  .code-btn { color: var(--pm-color-fg-muted); }
  .code-btn:hover, .code-btn[aria-pressed='true'] { color: var(--pm-color-fg); }
  .code-btn[aria-pressed='true'] { background: var(--pm-sf-active); }
  .code-more { display: block; inline-size: 100%; min-block-size: 2.25rem; border: 0; border-block-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: 0; background: var(--pm-sf-subtle); color: var(--pm-color-fg-muted); font: inherit; font-size: var(--pm-font-size-xs); font-weight: 600; cursor: pointer; }
  .code-more:hover { color: var(--pm-color-fg); background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); }
  .code-more:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: -2px; }
  /* The block is the well: the code inside it adds nothing of its own. */
  .code-wrap pre { border-radius: 0; background: none; box-shadow: none; color: inherit; }
  pre[data-wrap] { white-space: pre-wrap; overflow-wrap: anywhere; }
  .code-wrap[data-long] pre { max-block-size: 22rem; overflow: hidden; mask-image: linear-gradient(#000 70%, transparent); }
  .code-wrap:not([data-long]) pre { max-block-size: none; }
  /* Token colours: the text colour of each role, readable on the page and on every well in both modes. */
  pre :global(.t-c) { color: var(--pm-color-fg-muted); font-style: italic; }
  /* The text colours are measured against the canvas; a well can be darker than that (neumorphic presses code into
     the page), so each one is drawn a step towards the text colour and keeps 4.5:1 there too. */
  pre :global(.t-k) { color: color-mix(in oklab, var(--pm-color-accent-text) 78%, var(--pm-color-fg)); }
  pre :global(.t-s) { color: color-mix(in oklab, var(--pm-color-success-text) 78%, var(--pm-color-fg)); }
  pre :global(.t-n) { color: color-mix(in oklab, var(--pm-color-warning-text) 78%, var(--pm-color-fg)); }
  pre :global(.t-x) { color: color-mix(in oklab, var(--pm-color-info-text) 78%, var(--pm-color-fg)); }
  pre :global(.t-a) { color: color-mix(in oklab, var(--pm-color-secondary-text) 78%, var(--pm-color-fg)); }
  pre :global(.t-f) { color: color-mix(in oklab, var(--pm-color-warning-text) 78%, var(--pm-color-fg)); }
  pre :global(.t-p) { color: var(--pm-color-fg-muted); }
  @media (forced-colors: active) { pre :global([class^='t-']) { color: inherit; } }
</style>
