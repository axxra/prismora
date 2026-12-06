<script lang="ts">
  import Segmented from '#lib/components/Segmented.svelte';
  import Code from '#lib/components/Code.svelte';
  import { EXPORT_FORMATS, exportTheme, type ExportFormat, type ThemeConfig } from '@prismora/theme';
  import { download, zip } from './model';
  let { config }: { config: ThemeConfig } = $props();
  let format = $state<ExportFormat>('css');
  const meta = $derived(EXPORT_FORMATS.find((f) => f.id === format)!);
  const output = $derived(exportTheme(config, format));
  function downloadAll() {
    const name = (config.name ?? 'prismora-theme').replace(/[^\w-]+/g, '-');
    download(`${name}.zip`, zip(EXPORT_FORMATS.map((f) => ({ name: f.filename, content: exportTheme(config, f.id) }))));
  }
</script>

<div class="exp">
  <Segmented bind:value={format} options={EXPORT_FORMATS.map((f) => ({ value: f.id, label: f.label }))} name="exp-format" label="Export format" />
  <div class="pm-cluster">
    <code class="pm-text-sm">{meta.filename}</code>
    <span class="pm-text-xs pm-muted">{(output.length / 1024).toFixed(1)} KB</span>
    <span class="pm-spacer"></span>
    <button type="button" class="pm-button" data-size="sm" data-variant="soft" data-tone="neutral" onclick={() => download(meta.filename, output)}>Download</button>
    <button type="button" class="pm-button" data-size="sm" onclick={downloadAll}>All formats (.zip)</button>
  </div>
  <Code code={output} file="{meta.label} output" />
</div>

<style>
  .exp { display: grid; gap: var(--pm-space-3); min-inline-size: 0; }
</style>
