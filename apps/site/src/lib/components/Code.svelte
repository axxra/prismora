<script lang="ts">
  import { LANG_LABEL, detectLang, highlight, type Lang } from '$lib/highlight';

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
    <button type="button" class="code-btn" aria-pressed={wrap} onclick={() => (wrap = !wrap)} title="Wrap long lines">Wrap</button>
    <button type="button" class="code-btn copy" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable region must be keyboard-reachable, WCAG 2.1.1) -->
  <pre class="code" data-wrap={wrap ? '' : undefined} tabindex="0" aria-label={label} bind:this={pre}><code>{@html html}</code></pre>
  {#if long}
    <button type="button" class="code-more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>{expanded ? 'Show less' : `Show all ${code.split('\n').length} lines`}</button>
  {/if}
  <span class="pm-visually-hidden" aria-live="polite">{copied ? 'Copied to clipboard' : ''}</span>
</div>

<style>
  .code-wrap {
    --code-bg: light-dark(var(--pm-neutral-12), var(--pm-neutral-2));
    --code-fg: light-dark(var(--pm-neutral-1), var(--pm-neutral-12));
    --code-dim: light-dark(var(--pm-neutral-7), var(--pm-neutral-11));
    position: relative; border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-lg); overflow: hidden; background: var(--code-bg); color: var(--code-fg);
  }
  .code-bar { display: flex; align-items: center; gap: var(--pm-space-1); min-block-size: 2.25rem; padding-inline: var(--pm-space-4) var(--pm-space-2); border-block-end: 1px solid color-mix(in oklab, var(--code-fg) 14%, transparent); }
  .code-lang { font-size: var(--pm-font-size-xs); font-weight: 600; letter-spacing: .04em; color: var(--code-dim); }
  .code-btn, .code-more { border: 0; background: none; color: var(--code-dim); font: inherit; font-size: var(--pm-font-size-xs); font-weight: 600; cursor: pointer; border-radius: var(--pm-radius-sm); }
  .code-btn { min-block-size: 1.75rem; padding-inline: .6rem; }
  .code-btn:hover, .code-more:hover, .code-btn[aria-pressed='true'] { color: var(--code-fg); background: color-mix(in oklab, var(--code-fg) 12%, transparent); }
  .code-btn:focus-visible, .code-more:focus-visible { outline: 2px solid var(--code-fg); outline-offset: -2px; }
  .code-wrap pre { border: 0; border-radius: 0; background: none; color: inherit; }
  pre[data-wrap] { white-space: pre-wrap; overflow-wrap: anywhere; }
  .code-wrap[data-long] pre { max-block-size: 22rem; overflow: hidden; mask-image: linear-gradient(#000 70%, transparent); }
  .code-wrap:not([data-long]) pre { max-block-size: none; }
  .code-more { display: block; inline-size: 100%; min-block-size: 2.25rem; border-block-start: 1px solid color-mix(in oklab, var(--code-fg) 14%, transparent); border-radius: 0; }
  /* Token colours: light tints of the theme's roles, readable on the dark code surface in both modes. */
  pre :global(.t-c) { color: var(--code-dim); font-style: italic; }
  pre :global(.t-k) { color: light-dark(var(--pm-accent-7), var(--pm-accent-11)); }
  pre :global(.t-s) { color: light-dark(var(--pm-success-7), var(--pm-success-11)); }
  pre :global(.t-n) { color: light-dark(var(--pm-warning-7), var(--pm-warning-11)); }
  pre :global(.t-x) { color: light-dark(var(--pm-info-7), var(--pm-info-11)); }
  pre :global(.t-a) { color: light-dark(var(--pm-secondary-7), var(--pm-secondary-11)); }
  pre :global(.t-f) { color: light-dark(var(--pm-warning-7), var(--pm-warning-11)); }
  pre :global(.t-p) { color: var(--code-dim); }
  @media (forced-colors: active) { pre :global([class^='t-']) { color: inherit; } }
</style>
