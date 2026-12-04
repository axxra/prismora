<script lang="ts">
  import { EXPORT_FORMATS, exportTheme, type ExportFormat, type ThemeConfig } from '@prismora/theme';
  import { download, zip } from './model';
  let { config }: { config: ThemeConfig } = $props();
  let format = $state<ExportFormat>('css');
  const meta = $derived(EXPORT_FORMATS.find((f) => f.id === format)!);
  const output = $derived(exportTheme(config, format));
  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(output);
    copied = true;
    setTimeout(() => (copied = false), 1400);
  }
  function downloadAll() {
    const name = (config.name ?? 'prismora-theme').replace(/[^\w-]+/g, '-');
    download(`${name}.zip`, zip(EXPORT_FORMATS.map((f) => ({ name: f.filename, content: exportTheme(config, f.id) }))));
  }
</script>

<div class="exp">
  <div class="formats" role="radiogroup" aria-label="Export format">
    {#each EXPORT_FORMATS as f}
      <label><input type="radio" name="exp-format" value={f.id} checked={format === f.id} onchange={() => (format = f.id)} />{f.label}</label>
    {/each}
  </div>
  <div class="pm-cluster">
    <code class="pm-text-sm">{meta.filename}</code>
    <span class="pm-text-xs pm-muted">{(output.length / 1024).toFixed(1)} KB</span>
    <span class="pm-spacer"></span>
    <button type="button" class="pm-button" data-size="sm" data-variant="soft" onclick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>
    <button type="button" class="pm-button" data-size="sm" data-variant="soft" data-tone="neutral" onclick={() => download(meta.filename, output)}>Download</button>
    <button type="button" class="pm-button" data-size="sm" onclick={downloadAll}>All formats (.zip)</button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable region must be keyboard-reachable) -->
  <pre class="code" tabindex="0" aria-label="{meta.label} output"><code>{output}</code></pre>
  <span class="pm-visually-hidden" aria-live="polite">{copied ? 'Copied to clipboard' : ''}</span>
</div>

<style>
  .exp { display: grid; gap: var(--pm-space-3); min-inline-size: 0; }
  .formats { display: flex; flex-wrap: wrap; gap: 4px; }
  .formats label { position: relative; padding: .3rem .7rem; border-radius: var(--pm-radius-full); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); background: var(--pm-sf-raise-bg); box-shadow: var(--pm-sf-raise); font-size: var(--pm-font-size-sm); cursor: pointer; }
  .formats input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .formats label:has(:checked) { background: var(--pm-color-accent-soft); border-color: var(--pm-color-accent-border); box-shadow: var(--pm-sf-press); color: var(--pm-color-accent-text); font-weight: 600; }
  .formats label:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  pre { max-block-size: 26rem; }
</style>
