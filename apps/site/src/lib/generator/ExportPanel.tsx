import './ExportPanel.css'
import { computed } from 'fyrqo'
import { state, bindTo } from '#lib/reactive.ts'
import { Segmented } from '#lib/components/Segmented.tsx'
import { Code } from '#lib/components/Code.tsx'
import { EXPORT_FORMATS, exportTheme, type ExportFormat, type ThemeConfig } from '@prismora/elements/theme'
import { downloadFile } from '@prismora/elements/utils/download'
import { zip } from './model'

export function ExportPanel(props: { config: ThemeConfig }) {
  'use island';
  const format = state<ExportFormat>('css');
    const meta = computed(() => EXPORT_FORMATS.find((f) => f.id === format.value)!);
    const output = computed(() => exportTheme(props.config, format.value));
    function downloadAll() {
      const name = (props.config.name ?? 'prismora-theme').replace(/[^\w-]+/g, '-');
      downloadFile(`${name}.zip`, zip(EXPORT_FORMATS.map((f) => ({ name: f.filename, content: exportTheme(props.config, f.id) }))));
    }
  return (
    <><div class="exp s-export-panel"><Segmented value={bindTo(format)} options={EXPORT_FORMATS.map((f) => ({ value: f.id, label: f.label }))} name="exp-format" label="Export format" />
<div class="pm-cluster"><span class="pm-text-sm"><code>{meta.value.filename}</code></span>{' '}
<span class="pm-text-xs pm-muted">{(output.value.length / 1024).toFixed(1)}{' '}KB</span>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="sm" data-variant="soft" data-tone="neutral" onClick={() => downloadFile(meta.value.filename, output.value)}>Download</button>{' '}
<button class="pm-button" type="button" data-size="sm" onClick={downloadAll}>All formats (.zip)</button></div>
<Code code={output.value} file={`${meta.value.label} output`} /></div></>
  )
}
