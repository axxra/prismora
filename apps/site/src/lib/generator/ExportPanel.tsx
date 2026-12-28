import { computed } from 'fyrqo'
import { state, bindTo } from '#lib/reactive.ts'
import { Segmented } from '#lib/components/Segmented.tsx'
import { Code } from '#lib/components/Code.tsx'
import { EXPORT_FORMATS, exportFiles, type ExportFormat, type ThemeConfig } from '@prismora/elements/theme'
import { downloadFile } from '@prismora/elements/utils/download'
import { themeFileName, zip } from './model'

export function ExportPanel(props: { config: ThemeConfig }) {
  'use island';
  const format = state<ExportFormat>('css');
    const meta = computed(() => EXPORT_FORMATS.find((f) => f.id === format.value) ?? EXPORT_FORMATS[0]);
    /** One file, or one per mode for Figma. */
    const files = computed(() => exportFiles(props.config, format.value));
    const output = computed(() => files.value[0]?.content ?? '');
    const archive = (suffix = '') => `${themeFileName(props.config.name)}${suffix}.zip`;
    function download() {
      const [file, ...more] = files.value;
      if (more.length) downloadFile(archive(`-${format.value}`), zip(files.value));
      else if (file) downloadFile(file.name, file.content);
    }
    function downloadAll() {
      downloadFile(archive(), zip(EXPORT_FORMATS.flatMap(({ id }) => exportFiles(props.config, id).map((file, _, { length }) => (length > 1 ? { ...file, name: `${id}/${file.name}` } : file)))));
    }
  return (
    <><div class="exp s-export-panel"><Segmented value={bindTo(format)} options={EXPORT_FORMATS.map((f) => ({ value: f.id, label: f.label }))} name="exp-format" label="Export format" />
{files.value.length > 1 ? <p class="pm-text-sm pm-muted">A file for each mode. In Figma, open Variables and drag them into one collection together.</p> : null}
<div class="pm-cluster"><span class="pm-text-sm"><code>{files.value[0]?.name}</code>{files.value.length > 1 ? ` and ${files.value.length - 1} more` : ''}</span>{' '}
<span class="pm-text-xs pm-muted">{(output.value.length / 1024).toFixed(1)}{' '}KB</span>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="sm" data-variant="soft" data-tone="neutral" onClick={download}>Download</button>{' '}
<button class="pm-button" type="button" data-size="sm" onClick={downloadAll}>All formats (.zip)</button></div>
<Code code={output.value} file={`${meta.value.label} output`} /></div></>
  )
}
