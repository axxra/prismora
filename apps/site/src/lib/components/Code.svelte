<script lang="ts">
  let { code, label = 'Code' }: { code: string; label?: string } = $props();
  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(code);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<div class="code-wrap">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable region must be keyboard-reachable, WCAG 2.1.1) -->
  <pre class="code" tabindex="0" aria-label={label ?? "Code example"}><code>{code}</code></pre>
  <button class="pm-button copy" data-variant="soft" data-tone="neutral" data-size="xs" onclick={copy}>
    {copied ? 'Copied' : 'Copy'}
  </button>
  <span class="pm-visually-hidden" aria-live="polite">{copied ? 'Copied to clipboard' : ''}</span>
</div>

<style>
  .code-wrap { position: relative; }
  .code-wrap pre { padding-inline-end: 4.75rem; }
  .copy { position: absolute; inset-block-start: .5rem; inset-inline-end: .5rem; }
</style>
