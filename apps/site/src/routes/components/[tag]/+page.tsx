import './TagPage.css'
import { computed } from 'fyrqo'
import { attach, each, state, watch, bindTo } from '#lib/reactive.ts'
import { Segmented } from '#lib/components/Segmented.tsx'
import { Code } from '#lib/components/Code.tsx'
import { ApiTables, apiSections } from '#lib/components/ApiTables.tsx'
import { PlainExample } from '#lib/components/PlainExample.tsx'
import { applyAttrs, setAttrs, autoExamples, blockMd, demoAttrs, inlineMd, splitDoc, pascalName, type ApiAttribute } from '#lib/api.ts'
import { ComponentNav } from '#lib/components/ComponentNav.tsx'
import { FRAMEWORKS, snippet, type Framework } from '@prismora/elements/catalog'
import { PreviewToolbar } from '#lib/components/PreviewToolbar.tsx'
import { PreviewFrame } from '#lib/components/PreviewFrame.tsx'
import { DeviceFrame } from '#lib/components/DeviceFrame.tsx'
import { PanelSheet, openSheet } from '#lib/components/PanelSheet.tsx'
import { PageToc } from '#lib/components/PageToc.tsx'
import { PropControls, ResetProps } from '#lib/components/PropControls.tsx'
import { fitted } from '#lib/chrome.ts'
import { icon } from '@prismora/icons'
import { sliders } from '#lib/site-icons.ts'
import { type Device, type PreviewOptions, controlOptions, optionsToQuery, playgroundControls, propsToQuery, startProps, tuneStyle } from '#lib/preview.ts'
import { useSiteSurface } from '#lib/site-surface.ts'
import { Raw } from '#lib/components/Raw.tsx'

import { error, type RequestContext } from 'fyrqo/server'
import { TOP_LEVEL, catalogEntry as catalogEntryOf, component as componentOf } from '#lib/api.ts'
import { CATALOG } from '@prismora/elements/catalog'
import { PATTERNS } from '@prismora/elements/patterns'
import { isOpen, setServerUrl, writeQuery } from '#lib/app-state.ts'

export const prerender = { entries: () => TOP_LEVEL.map((e) => ({ tag: e.tag.replace(/^pm-/, '') })) }

export const loader = ({ params }: RequestContext) => {
  const tag = `pm-${params.tag}`
  const api = componentOf(tag)
  const entry = catalogEntryOf(tag)
  if (!api || !entry || entry.childOf) throw error(404, 'Unknown component')
  const children = CATALOG.filter((e) => e.childOf === tag).flatMap((e) => componentOf(e.tag) ?? [])
  // The templates that use the component (the preview has no use for them).
  const used = new RegExp(`<pm-${params.tag}[\\s>]`)
  return { api, entry, children, usedIn: PATTERNS.filter((p) => used.test(p.html)).map((p) => ({ id: p.id, title: p.title })) }
}

type PageData = ReturnType<typeof loader>

const DEFAULTS: PreviewOptions = { mode: 'light', theme: 'default', surface: '', radius: '', density: '', mobile: 'native' };
const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };

export default function TagPage(props: { data: PageData; url: URL }) {
  'use island';
  // The window's width, once the page has started: its first render is the server's (see `fitted`).
  const fit = fitted();
  // Before anything inside renders: the root layout's own call comes after its children are built, too late for the sidebars.
  setServerUrl(props.url)
  // The preview has its own theme, independent of the site header controls; its surface and mode are the site's
    // until one is picked in the toolbar. On Desktop the demo is part of this page; the Tablet and Phone previews show
    // it in a frame of that size, where it behaves as on that device.
    
    const site = useSiteSurface();
    const device = state<Device>('desktop');
    const options = state<PreviewOptions>({ ...DEFAULTS });
    /** Until a colour mode is picked in the toolbar, the stage has the site's mode. */
    const modePicked = state(false);
    const stageMode = computed(() => modePicked.value ? options.value.mode : undefined);

    
    const api = computed(() => props.data.api);
    const entry = computed(() => props.data.entry);

    const controls = computed(() => playgroundControls(entry.value, api.value));
    const optionsOf = (a: ApiAttribute) => controlOptions(entry.value, a);

    const currentTag = computed(() => entry.value.childOf ?? api.value.tag);

    // Controls start from the demo's own attributes (so a demo with `selectable` shows that box ticked).
    // Only attributes that have a control are tracked; everything else in the demo is left untouched.
    const initial = () => startProps(controls.value, demoAttrs(entry.value.demo, api.value.tag));
    const values = state<Record<string, string | boolean>>({});
    // Reset playground when navigating between components.
    // A link can carry the playground state: /components/button?variant=soft&loading=1
    const slug = computed(() => api.value.tag.replace(/^pm-/, ''));
    const path = () => `/components/${slug.value}`;
    const fromUrl = () => {
      const out: Record<string, string | boolean> = {};
      if (typeof location === 'undefined' || !isOpen(path())) return out;
      const q = new URLSearchParams(location.search);
      for (const c of controls.value) {
        const v = q.get(c.name);
        if (v === null) continue;
        if (c.type === 'boolean') out[c.name] = v !== '0' && v !== 'false';
        else if (c.type === 'number') { if (/^\d{1,6}(\.\d+)?$/.test(v)) out[c.name] = v; }
        else if (optionsOf(c).includes(v)) out[c.name] = v;
      }
      return out;
    };
    let synced = '';
    watch(() => { void api.value.tag; values.value = { ...initial(), ...fromUrl() }; synced = api.value.tag; });
    // Keep the address in step with the controls, so the current state can be shared or bookmarked.
    watch(() => {
      if (typeof history === 'undefined' || synced !== api.value.tag) return;
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(values.value)) if (v !== start.value[k] && v !== '' && !(v === false && !(k in start.value))) q.set(k, v === true ? '1' : v === false ? '0' : v);
      for (const k of Object.keys(start.value)) if (!(k in values.value)) q.set(k, '0');
      writeQuery(path(), q);
    });

    // Apply only what the user changed, so the demo's other instances keep their own attributes until a control is used.
    const start = computed(() => initial());
    /** What the controls changed, the same for the demo on this page and the one in a device frame. */
    const changedValues = computed(() => Object.fromEntries(Object.entries(values.value).filter(([k, v]) => v !== start.value[k])));
    const markup = computed(() => applyAttrs(entry.value.demo, api.value.tag, changedValues.value));
    const fullScreen = computed(() => `/components/${slug.value}/preview?${new URLSearchParams([...optionsToQuery({ ...options.value, surface: options.value.surface || site.current }), ...propsToQuery(changedValues.value), ['full', '1']])}`);
    /** Short summary as the intro; the details get their own section below the demo. */
    const doc = computed(() => splitDoc(api.value.description));
    const fw = state<Framework>('html');
    /** Plain HTML needs each element registered: show the imports that do it (one module per element, tree-shaken). */
    const code = computed(() => fw.value === 'html' ? snippet(markup.value, 'html').replace(/^<link[^\n]*\n/, '') : snippet(markup.value, fw.value));
    const examples = computed(() => autoExamples(entry.value.demo, api.value));
    /** The templates that use the component (+page.server.ts: looking here meant loading every template). */
    const usedIn = computed(() => props.data.usedIn ?? []);
    /** "On this page", from the same data as the headings: drawn by the server, so the column is there from the first paint. */
    const toc = computed(() => [
      ...examples.value.map((set) => ({ id: set.id, text: set.title })),
      ...(api.value.plainHtml ? [{ id: 'without-javascript', text: 'Without JavaScript' }] : []),
      ...(doc.value.details ? [{ id: 'overview', text: 'Overview' }] : []),
      ...apiSections(api.value),
      ...(usedIn.value.length ? [{ id: 'used-in', text: 'Used in templates' }] : []),
    ].map((h) => ({ ...h, level: 2 })));
    const changedCount = computed(() => Object.keys({ ...start.value, ...values.value }).filter((k) => values.value[k] !== start.value[k]).length);
    const changedProps = computed(() => Object.keys(values.value).some((k) => values.value[k] !== start.value[k]) || Object.keys(start.value).some((k) => !(k in values.value)));
  const resetProps = () => (<><ResetProps id="pg-reset" changed={changedProps.value} onReset={() => (values.value = initial())} /></>)
  return (
    <><div class="pm-container site-doc-shell s-tag-page"><ComponentNav current={currentTag.value} />
<article class="site-prose component-doc" data-wide><div class="pm-cluster"><span class="pm-eyebrow">{entry.value.category}</span>
{(api.value.formAssociated) ? (<><span class="pm-badge" data-tone="info" data-size="md">Form-associated</span></>) : null}</div>
<h1>{pascalName(api.value.tag)}{' '}<span class="pm-text-lg pm-muted"><code>&lt;{api.value.tag}&gt;</code></span></h1>
<p class="pm-lead" innerHTML={inlineMd(doc.value.summary)} />
<PreviewToolbar device={bindTo(device)} options={bindTo(options)} picked={bindTo(modePicked)} defaults={DEFAULTS} fullScreen={fullScreen.value} title={pascalName(api.value.tag)} layoutOnNarrow={false} actions={(narrow) => (<>{(controls.value.length) ? (<><button class="pm-button" type="button" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget={fit.sidebar ? 'pg-props' : undefined} onClick={() => { /* beside the page it is a popover, opened by `popovertarget` */ if (!fit.sidebar) openSheet('pg-props'); }} aria-haspopup={fit.sidebar ? undefined : 'dialog'} id={narrow ? 'pg-props-sheet-btn' : 'pg-props-btn'} aria-label={changedCount.value ? `Props, ${changedCount.value} changed` : 'Props'}><Raw html={icon(sliders)} /><span class="btn-label">Props</span>{(changedCount.value) ? (<><span class="pm-badge" data-variant="solid" data-size="md">{changedCount.value}</span></>) : null}</button></>) : null}</>)} />
<section class="playground" aria-label="Live playground">{(device.value === 'desktop') ? (<><div class="site-demo-box stage" data-peek-target data-theme={options.value.theme} data-surface={options.value.surface || undefined} data-tune={tuneStyle(options.value) ? '' : undefined} style={tuneStyle(options.value)} data-mode={stageMode.value}>{/* Drawn once per component; a changed prop is set on the drawn elements (setAttrs), never a new demo. */}
<div class="pm-cluster site-demo-content" ref={attach((el) => setAttrs(el, api.value.tag, changedValues.value))} innerHTML={entry.value.demo} /></div></>) : (<><div class="device-stage" data-peek-target><DeviceFrame device={device.value} mode={options.value.mode} theme={options.value.theme}><PreviewFrame src={`/components/${slug.value}/preview`} title={`${pascalName(api.value.tag)} on a ${device.value}`} options={options.value} values={changedValues.value} /></DeviceFrame></div></>)}

{/* The preview keeps the whole width (a data table, a scheduler need it). Props open from the toolbar: a
           dropdown under the button on a wide screen, a sheet that leaves the preview in sight on a phone. */}
{(controls.value.length && fit.sidebar) ? (<><pm-popover class="props-pop" id="pg-props" aria-label="Props"><header><div class="pm-cluster"><strong>Props</strong><span class="pm-spacer"></span>{resetProps()}</div></header>
<form class="controls pm-popover-body" onSubmit={(e) => e.preventDefault()}><PropControls controls={controls.value} entry={entry.value} values={bindTo(values)} /></form></pm-popover></>) : (controls.value.length) ? (<><PanelSheet id="pg-props" title="Props" sheet peek actions={resetProps}><form class="controls" onSubmit={(e) => e.preventDefault()}><PropControls controls={controls.value} entry={entry.value} values={bindTo(values)} /></form></PanelSheet></>) : null}</section>
{(device.value !== 'desktop') ? (<><p class="pm-text-xs pm-muted device-hint">
The demo runs in a frame of a{' '}{device.value}'s size, so it behaves as it does there. Native app: bottom sheets, larger touch targets and swipe to close. Responsive web: the desktop patterns at that width.
</p></>) : null}
<Segmented value={bindTo(fw)} options={FRAMEWORKS.map((f) => ({ value: f, label: FW_LABEL[f] }))} name="fw" label="Code framework" />
<Code code={code.value} label={`${FW_LABEL[fw.value]} code`} />
{each(examples.value, (set) => (<><h2 id={set.id}>{set.title}</h2>
<p class="pm-muted" innerHTML={inlineMd(set.note)} />
<div class="pm-grid site-demo-box ex-grid" data-theme={options.value.theme} data-surface={options.value.surface || undefined} data-tune={tuneStyle(options.value) ? '' : undefined} style={tuneStyle(options.value)} data-mode={stageMode.value}>{each(set.items, (item) => (<><figure class="ex"><div class="ex-demo" innerHTML={item.html} /><figcaption><code>{item.label}</code></figcaption></figure></>))}</div></>))}
{(api.value.plainHtml) ? (<><PlainExample {...api.value.plainHtml} tag={api.value.tag} stage={{ 'data-theme': options.value.theme, 'data-surface': options.value.surface || undefined, 'data-mode': stageMode.value }} /></>) : null}
{(doc.value.details) ? (<><h2 id="overview">Overview</h2>
<div class="desc" innerHTML={blockMd(doc.value.details)} /></>) : null}
<ApiTables api={api.value} />
{each(props.data.children, (child) => (<><h2><code>&lt;{child.tag}&gt;</code></h2>
<div class="desc" innerHTML={blockMd(child.description)} />
<ApiTables api={child} level={3} /></>))}
{(usedIn.value.length) ? (<><h2 id="used-in">Used in templates</h2>
<p class="pm-cluster used-in">{each(usedIn.value, (p) => (<><a class="pm-badge" data-variant="outline" data-size="md" href={`/examples/${p.id}`}>{p.title}</a></>))}</p></>) : null}</article>
<PageToc headings={toc.value} /></div></>
  )
}
