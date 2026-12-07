<script lang="ts">
  import ScrollRegion from '#lib/components/ScrollRegion.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import { resolveThemes, type ThemeConfig } from '@prismora/theme';
  import { toHex } from '@prismora/color';
  import type { AuditSummary } from './model';
  let { report, config, onfix }: { report: AuditSummary; config: ThemeConfig; onfix: () => void } = $props();
  let show = $state<'failed' | 'all'>('failed');
  let groupIdx = $state(0);
  const group = $derived(report.groups[Math.min(groupIdx, report.groups.length - 1)]!);
  const palettes = $derived(resolveThemes(config));
  const colorOf = (theme: string, mode: 'light' | 'dark', token: string) => {
    const t = palettes.find((p) => p.name === theme) ?? palettes[0]!;
    const c = t[mode].semantic[token];
    return c ? toHex(c) : 'transparent';
  };
  const rows = $derived(
    show === 'failed'
      ? report.failed
      : group.checks.map((c) => ({ ...c, theme: group.theme, mode: group.mode })),
  );
  const level = (r: number, req: number) => (r >= 7 ? 'AAA' : r >= req ? (req === 3 ? 'UI' : 'AA') : 'Fail');
</script>

<div class="report">
  <div class="pm-cluster">
    {#if report.failed.length}
      <span class="pm-badge" data-tone="danger" data-variant="solid">{report.failed.length} failing</span>
      <span class="pm-text-sm pm-muted">of {report.total} checks</span>
      <span class="pm-spacer"></span>
      <button type="button" class="pm-button" data-size="sm" data-tone="success" onclick={onfix}>Auto-fix</button>
    {:else}
      <span class="pm-badge" data-tone="success" data-variant="solid">All {report.total} checks pass</span>
      <span class="pm-text-sm pm-muted">WCAG 2.2: text ≥ 4.5:1, UI ≥ 3:1. APCA Lc shown for reference.</span>
    {/if}
  </div>
  <div class="pm-cluster">
    <Segmented name="cr-show" label="Contrast checks shown" bind:value={show} options={[{ value: 'failed', label: 'Failures' }, { value: 'all', label: 'All pairs' }]} />
    {#if show === 'all'}
      <pm-select class="group-pick" label="Theme and mode" hide-label size="sm" value={String(groupIdx)} onpm-change={(e: CustomEvent<{ value: string }>) => (groupIdx = +e.detail.value)}>
        {#each report.groups as g, i (i)}<option value={String(i)}>{g.theme} · {g.mode}</option>{/each}
      </pm-select>
    {/if}
  </div>
  {#if rows.length}
    <!-- Prismora's table frame: the header stays put while the rows scroll. -->
    <div class="pm-table-wrap checks">
      <ScrollRegion class="pm-table-scroll" label="Contrast checks">
      <table class="pm-table">
        <thead><tr><th>Sample</th><th>Foreground / background</th><th>Ratio</th><th>APCA</th><th>Result</th></tr></thead>
        <tbody>
          {#each rows as r, k (k)}
            <tr>
              <td><span class="sample" style:color={colorOf(r.theme, r.mode as 'light' | 'dark', r.fg)} style:background={colorOf(r.theme, r.mode as 'light' | 'dark', r.bg)}>{r.kind === 'ui' ? '▢' : 'Aa'}</span></td>
              <td class="pm-text-xs"><code>{r.fg}</code> on <code>{r.bg}</code>{#if show === 'failed'}<br /><span class="pm-muted">{r.theme} · {r.mode}</span>{/if}</td>
              <td class="pm-tabular">{r.ratio.toFixed(2)}:1</td>
              <td class="pm-tabular">{Math.abs(r.apca).toFixed(0)}</td>
              <td><span class="pm-badge" data-tone={r.ratio >= r.required ? 'success' : 'danger'}>{level(r.ratio, r.required)}</span></td>
            </tr>
          {/each}
        </tbody>
      </table>
      </ScrollRegion>
    </div>
  {:else}
    <p class="pm-text-sm pm-muted">No failures. Pins you add are checked here too.</p>
  {/if}
</div>

<style>
  .report { display: grid; gap: var(--pm-space-3); }
  .group-pick { inline-size: auto; }
  /* About ten rows, then the rows scroll under the header. */
  .checks { --pm-table-max-height: calc(var(--pm-space-24) * 3.5); }
  .sample { display: inline-grid; place-items: center; inline-size: var(--pm-space-10); block-size: var(--pm-control-height-sm); border-radius: var(--pm-radius-xs); font-weight: var(--pm-font-weight-bold); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
</style>
