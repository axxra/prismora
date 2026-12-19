import './IdPage.css'
import { computed } from 'fyrqo'
import { each, state, bindTo } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { Pager } from '#lib/components/Pager.tsx'
import { PreviewFrame } from '#lib/components/PreviewFrame.tsx'
import { PreviewToolbar } from '#lib/components/PreviewToolbar.tsx'
import { fitted } from '#lib/chrome.ts'
import { DeviceFrame } from '#lib/components/DeviceFrame.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import type { Device, PreviewOptions } from '#lib/preview.ts'
import { useSiteSurface } from '#lib/site-surface.ts'
import { FRAMEWORKS, snippet, pascalName, catalogEntry, type Framework } from '@prismora/elements/catalog'

import { error, type RequestContext } from 'fyrqo/server'
import { PATTERNS, patternById } from '@prismora/elements/patterns'
import { PATTERN_SOURCES } from '@prismora/elements/patterns/sources'

export const prerender = { entries: () => PATTERNS.map((p) => ({ id: p.id })) }

export const loader = ({ params }: RequestContext) => {
  const pattern = patternById(params.id ?? '')
  if (!pattern) throw error(404, 'Unknown template')
  const i = PATTERNS.indexOf(pattern)
  // The template's files: read at build time.
  return { pattern, files: pattern.source ? PATTERN_SOURCES[pattern.id] : undefined, prev: PATTERNS[i - 1], next: PATTERNS[i + 1] }
}

type PageData = ReturnType<typeof loader>

const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };
const DEFAULTS: PreviewOptions = { mode: 'light', theme: 'default', surface: '', radius: '', density: '', mobile: 'native', state: 'ready' };

export default function IdPage(props: { data: PageData }) {
  'use island';
  // The window's width, once the page has started: its first render is the server's (see `fitted`).
  const fit = fitted();
  const p = computed(() => props.data.pattern);

    
    

    const device = state<Device>('desktop');
    const options = state<PreviewOptions>({ ...DEFAULTS });
    const fw = state<Framework>('html');
    const pageName = computed(() => `${pascalName(`pm-${p.value.id}`)}Page`);
    // Data-driven templates render from their data and run a behaviour module; the others are plain markup.
    const pageCode = computed(() => p.value.source
      ? snippet(p.value.source, fw.value, pageName.value, { data: p.value.data, behavior: !!props.data.files?.behavior, registrations: props.data.files?.behavior?.registrations, from: `./prismora/${p.value.id}` })
      : fw.value === 'html' ? p.value.html : snippet(p.value.html, fw.value, pageName.value));
    // Templates with working controls are three files: the page, its sample data and its behaviour.
    const file = state<'page' | 'data' | 'behavior'>('page');
    const files = computed(() => [
      { id: 'page' as const, name: `${p.value.id}.${fw.value === 'html' ? 'html' : fw.value === 'react' || fw.value === 'solid' ? 'tsx' : fw.value === 'angular' ? 'component.ts' : fw.value}` },
      ...(props.data.files?.data ? [{ id: 'data' as const, name: `prismora/${p.value.id}/data.ts` }] : []),
      ...(props.data.files?.behavior ? [{ id: 'behavior' as const, name: `prismora/${p.value.id}/behavior.ts` }] : []),
    ]);
    const shown = computed(() => files.value.some((f) => f.id === file.value) ? file.value : 'page');
    const code = computed(() => shown.value === 'page' ? pageCode.value : (props.data.files?.[shown.value]?.ts ?? pageCode.value));
    // The preview alone is told the surface: the one picked here, else the one the site is in.
    const site = useSiteSurface();
    const query = computed(() => new URLSearchParams(Object.entries({ ...options.value, surface: options.value.surface || site.current }).filter(([, v]) => v) as [string, string][]).toString());

    /** Components used, linked to their docs (child elements link to their parent's page). */
    const used = computed(() => [...new Set([...p.value.html.matchAll(/<(pm-[a-z-]+)/g)].map((m) => m[1]!))]
      .map((tag) => ({ tag, page: catalogEntry(tag)?.childOf ?? tag }))
      .filter((u, i, all) => all.findIndex((x) => x.page === u.page) === i)
      .sort((a, b) => a.page.localeCompare(b.page)));
  return (
    <><div class="pm-container pm-stack page s-id-page" style="--pm-gap: var(--pm-space-6)"><nav aria-label="Breadcrumb"><ol class="pm-breadcrumb pm-text-sm"><li><a href="/examples">Templates</a></li><li><span aria-current="page">{p.value.category}</span></li></ol></nav>
<header class="pm-stack" style="--pm-gap: var(--pm-space-2)"><span class="pm-eyebrow">{p.value.category}{' '}template</span>
<h1>{p.value.title}</h1>
<p class="pm-lead">{p.value.description}</p></header>
<section class="pm-stack" aria-labelledby="preview-title" style="--pm-gap: max(var(--pm-space-3), var(--pm-sf-reach))"><h2 class="pm-visually-hidden" id="preview-title">Live preview</h2>
<PreviewToolbar device={bindTo(device)} options={bindTo(options)} defaults={DEFAULTS} title={p.value.title} fullScreen={`/examples/${p.value.id}/preview?${query.value}`} extras={() => (<>{(p.value.states?.length) ? (<>{(!fit.sidebar) ? (<><span class="pm-label" aria-hidden="true">State</span></>) : null}
<Segmented name="state" label="State" value={options.value.state ?? 'ready'} onchange={(value: string) => (options.value.state = value as PreviewOptions['state'])} options={[{ value: 'ready', label: 'Ready' }, ...p.value.states.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))]} /></>) : null}</>)} />
<div class="stage" data-peek-target data-device={device.value}>{(device.value === 'desktop') ? (<><div class="browser"><PreviewFrame src={`/examples/${p.value.id}/preview`} title={`${p.value.title} preview`} options={options.value} /></div></>) : (<><DeviceFrame device={device.value} mode={options.value.mode} theme={options.value.theme}><PreviewFrame src={`/examples/${p.value.id}/preview`} title={`${p.value.title} preview`} options={options.value} /></DeviceFrame></>)}</div>
<p class="pm-text-xs pm-muted hint">{(device.value === 'desktop') ? (<>
Desktops have one layout. On phones and tablets the same markup can also lay itself out like a native app:{' '}
<button class="pm-button hint-link" type="button" data-variant="link" onClick={() => (device.value = 'phone')}>preview on a phone</button>{' '}or{' '}
<button class="pm-button hint-link" type="button" data-variant="link" onClick={() => (device.value = 'tablet')}>a tablet</button>.
</>) : (device.value === 'tablet') ? (<>
Native app: a labelled rail and a back button. Responsive web: an icon sidebar that opens over the page.
</>) : (<>
Native app: a tab bar, a back button and bottom sheets. Responsive web: a menu drawer and breadcrumbs.
</>)}</p></section>
<section class="pm-stack" aria-labelledby="code-title"><h2 id="code-title">Code</h2>
<p class="pm-muted">Copy it into a page of your app. Load the CSS and register the components once (see{' '}<a href="/docs/frameworks">framework setup</a>); links point at routes like{' '}<code>/orders</code>{' '}that you replace with your own.</p>
{(files.value.length > 1) ? (<><p class="pm-muted">This template works: the page renders from{' '}<code>data.ts</code>{' '}(sample rows, replace them with your API) and{' '}<code>behavior.ts</code>{' '}makes its controls work. The behaviour file is the same in every framework.</p></>) : null}
<Segmented value={bindTo(fw)} options={FRAMEWORKS.map((f) => ({ value: f, label: FW_LABEL[f] }))} name="fw" label="Code framework" />
{(files.value.length > 1) ? (<><Segmented value={shown.value} onchange={(v: string) => (file.value = v as typeof file.value)} options={files.value.map((f) => ({ value: f.id, label: f.name }))} name="file" label="File" /></>) : null}
<Code code={code.value} label={`${p.value.title} template, ${shown.value === 'page' ? FW_LABEL[fw.value] : files.value.find((f) => f.id === shown.value)?.name}`} />
<div class="pm-grid tips"><div class="pm-stack tip" style="--pm-gap: var(--pm-space-2)"><h3 class="pm-section-title">With the CLI</h3>
{(files.value.length > 1) ? (<><Code code={`npx @prismora/cli add ${p.value.id} --write`} label="CLI command" />
<p class="pm-text-sm pm-muted">Writes the page into your routes folder and both files into{' '}<code>prismora/{p.value.id}/</code>{p.value.app ? <>, and the app shell's into <code>prismora/app-shell/</code> (kept if you have them)</> : null}.</p></>) : (<><Code code={`npx @prismora/cli add ${p.value.id} --framework ${fw.value} -o src/pages/${p.value.id}.${fw.value === 'html' ? 'html' : fw.value === 'react' || fw.value === 'solid' ? 'tsx' : fw.value === 'angular' ? 'component.ts' : fw.value}`} label="CLI command" /></>)}</div>
<div class="pm-stack tip" style="--pm-gap: var(--pm-space-2)"><h3 class="pm-section-title">With an AI agent (MCP)</h3>
<Code code={`scaffold_page({ pattern: "${p.value.id}", framework: "${fw.value}" })`} label="MCP tool call" /></div></div></section>
<section class="pm-stack" aria-labelledby="used-title" style="--pm-gap: var(--pm-space-3)"><h2 id="used-title">Components in this template</h2>
<ul class="pm-cluster chips" role="list">{each(used.value, (u) => (<><li><a class="pm-tag" data-size="sm" href={`/components/${u.page.replace(/^pm-/, '')}`}>{pascalName(u.page)}</a></li></>))}</ul></section>
<Pager label="More templates" prev={props.data.prev && { href: `/examples/${props.data.prev.id}`, label: props.data.prev.title }} next={props.data.next && { href: `/examples/${props.data.next.id}`, label: props.data.next.title }} /></div></>
  )
}
