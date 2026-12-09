import './ContrastReport.css'
import { computed } from 'fyrqo'
import { each, lens, state } from '#lib/reactive.ts'
import { ScrollRegion } from '#lib/components/ScrollRegion.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { resolveThemes, type ThemeConfig } from '@prismora/theme'
import { toHex } from '@prismora/color'
import type { AuditSummary } from './model'

export function ContrastReport(props: { report: AuditSummary; config: ThemeConfig; onfix: () => void }) {
  'use island';
  const show = state<'failed' | 'all'>('failed');
    const groupIdx = state(0);
    const group = computed(() => props.report.groups[Math.min(groupIdx.value, props.report.groups.length - 1)]!);
    const palettes = computed(() => resolveThemes(props.config));
    const colorOf = (theme: string, mode: 'light' | 'dark', token: string) => {
      const t = palettes.value.find((p) => p.name === theme) ?? palettes.value[0]!;
      const c = t[mode].semantic[token];
      return c ? toHex(c) : 'transparent';
    };
    const rows = computed(
      () => show.value === 'failed'
        ? props.report.failed
        : group.value.checks.map((c) => ({ ...c, theme: group.value.theme, mode: group.value.mode })),
    );
    const level = (r: number, req: number) => (r >= 7 ? 'AAA' : r >= req ? (req === 3 ? 'UI' : 'AA') : 'Fail');
  return (
    <><div class="report s-contrast-report"><div class="pm-cluster">{(props.report.failed.length) ? (<><span class="pm-badge" data-tone="danger" data-variant="solid">{props.report.failed.length}{' '}failing</span>{' '}
<span class="pm-text-sm pm-muted">of{' '}{props.report.total}{' '}checks</span>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="sm" data-tone="success" onClick={props.onfix}>Auto-fix</button></>) : (<><span class="pm-badge" data-tone="success" data-variant="solid">All{' '}{props.report.total}{' '}checks pass</span>{' '}
<span class="pm-text-sm pm-muted">WCAG 2.2: text ≥ 4.5:1, UI ≥ 3:1. APCA Lc shown for reference.</span></>)}</div>
<div class="pm-cluster"><Segmented name="cr-show" label="Contrast checks shown" value={lens(() => show.value, (v) => (show.value = v as never))} options={[{ value: 'failed', label: 'Failures' }, { value: 'all', label: 'All pairs' }]} />
{(show.value === 'all') ? (<><pm-select class="group-pick" label="Theme and mode" hide-label size="sm" value={String(groupIdx.value)} onPm-change={(e: CustomEvent<{ value: string }>) => (groupIdx.value = +e.detail.value)}>{each(props.report.groups, (g, i) => (<><option value={String(i)}>{g.theme}{' '}·{' '}{g.mode}</option></>))}</pm-select></>) : null}</div>
{(rows.value.length) ? (<>{/* Prismora's table frame: the header stays put while the rows scroll. */}
<div class="pm-table-wrap checks"><ScrollRegion class="pm-table-scroll" label="Contrast checks"><table class="pm-table"><thead><tr><th>Sample</th><th>Foreground / background</th><th>Ratio</th><th>APCA</th><th>Result</th></tr></thead>
<tbody>{each(rows.value, (r, k) => (<><tr><td><span class="sample" style={{ "color": colorOf(r.theme, r.mode as 'light' | 'dark', r.fg), "background": colorOf(r.theme, r.mode as 'light' | 'dark', r.bg) }}>{r.kind === 'ui' ? '▢' : 'Aa'}</span></td>
<td class="pm-text-xs"><code>{r.fg}</code>{' '}on{' '}<code>{r.bg}</code>{(show.value === 'failed') ? (<><br /><span class="pm-muted">{r.theme}{' '}·{' '}{r.mode}</span></>) : null}</td>
<td class="pm-tabular">{r.ratio.toFixed(2)}:1</td>
<td class="pm-tabular">{Math.abs(r.apca).toFixed(0)}</td>
<td><span class="pm-badge" data-tone={r.ratio >= r.required ? 'success' : 'danger'}>{level(r.ratio, r.required)}</span></td></tr></>))}</tbody></table></ScrollRegion></div></>) : (<><p class="pm-text-sm pm-muted">No failures. Pins you add are checked here too.</p></>)}</div></>
  )
}
