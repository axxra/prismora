<script lang="ts">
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
    <label class="pm-check-label pm-text-sm"><input type="radio" class="pm-radio" name="cr-show" checked={show === 'failed'} onchange={() => (show = 'failed')} /> Failures</label>
    <label class="pm-check-label pm-text-sm"><input type="radio" class="pm-radio" name="cr-show" checked={show === 'all'} onchange={() => (show = 'all')} /> All pairs</label>
    {#if show === 'all'}
      <select class="pm-select" data-size="sm" aria-label="Theme and mode" style="inline-size: auto" value={groupIdx} onchange={(e) => (groupIdx = +e.currentTarget.value)}>
        {#each report.groups as g, i}<option value={i}>{g.theme} · {g.mode}</option>{/each}
      </select>
    {/if}
  </div>
  {#if rows.length}
    <div class="scroll">
      <table class="pm-table">
        <thead><tr><th>Sample</th><th>Foreground / background</th><th>Ratio</th><th>APCA</th><th>Result</th></tr></thead>
        <tbody>
          {#each rows as r}
            <tr>
              <td><span class="sample" style="color: {colorOf(r.theme, r.mode as 'light' | 'dark', r.fg)}; background: {colorOf(r.theme, r.mode as 'light' | 'dark', r.bg)}">{r.kind === 'ui' ? '▢' : 'Aa'}</span></td>
              <td class="pm-text-xs"><code>{r.fg}</code> on <code>{r.bg}</code>{#if show === 'failed'}<br /><span class="pm-muted">{r.theme} · {r.mode}</span>{/if}</td>
              <td style="font-variant-numeric: tabular-nums">{r.ratio.toFixed(2)}:1</td>
              <td style="font-variant-numeric: tabular-nums">{Math.abs(r.apca).toFixed(0)}</td>
              <td><span class="pm-badge" data-tone={r.ratio >= r.required ? 'success' : 'danger'}>{level(r.ratio, r.required)}</span></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="pm-text-sm pm-muted">No failures. Pins you add are checked here too.</p>
  {/if}
</div>

<style>
  .report { display: grid; gap: var(--pm-space-3); }
  .scroll { max-block-size: 22rem; overflow: auto; border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-md); }
  table { inline-size: 100%; border-collapse: collapse; font-size: var(--pm-font-size-sm); }
  th { position: sticky; inset-block-start: 0; background: var(--pm-sf-opaque); text-align: start; font-size: var(--pm-font-size-xs); color: var(--pm-color-fg-muted); }
  :is(th, td) { padding: .4rem .6rem; border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .sample { display: inline-grid; place-items: center; inline-size: 2.4rem; block-size: 1.6rem; border-radius: var(--pm-radius-xs); font-weight: 700; border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
</style>
