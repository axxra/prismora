import './PreviewPage.css'
import { computed } from 'fyrqo'
import { attach, lens, state, watch } from '#lib/reactive.ts'
import { loadElements } from '#lib/elements.ts'
import { setAttrs, demoAttrs, pascalName } from '#lib/api.ts'
import { type IncomingOptions, type PropValues, applyPreviewOptions, cleanProps, optionsFromQuery, playgroundControls, propsFromQuery, propsToQuery } from '#lib/preview.ts'
import { PanelSheet, openSheet } from '#lib/components/PanelSheet.tsx'
import { PropControls } from '#lib/components/PropControls.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { icon } from '@prismora/icons'
import { arrowLeft, sliders } from '#lib/site-icons.ts'
import { onMount } from '#lib/reactive.ts'
import { Raw } from '#lib/components/Raw.tsx'

import { error, type RequestContext } from 'fyrqo/server'
import { TOP_LEVEL, catalogEntry as catalogEntryOf, component as componentOf } from '#lib/api.ts'
import { CATALOG } from '@prismora/elements/catalog'

export const entries = () => TOP_LEVEL.map((e) => ({ tag: e.tag.replace(/^pm-/, '') }))

export const loader = ({ params }: RequestContext) => {
  const tag = `pm-${params.tag}`
  const api = componentOf(tag)
  const entry = catalogEntryOf(tag)
  if (!api || !entry || entry.childOf) throw error(404, 'Unknown component')
  const children = CATALOG.filter((e) => e.childOf === tag).map((e) => componentOf(e.tag)!)
  return { api, entry, children }
}

type PageData = ReturnType<typeof loader>

export default function PreviewPage(props: { data: PageData }) {
  'use island';
  /**
     * A component's demo alone on a page, for the Tablet and Phone previews of its docs page and for Full screen.
     * It has its own viewport, so at a phone width the component behaves as on a phone (a dialog is a bottom sheet).
     * Display options and playground props come from the frame (postMessage) or from the address:
     *   /components/button/preview?mode=dark&theme=forest&mobile=native&p.variant=soft&p.loading=1
     * Opened as Full screen (`full=1`, from the docs' Full screen button) it has its controls too: back to the docs, light or dark, and the props, in a
     * panel beside the demo on a wide screen and in a sheet on a phone. The address follows them, to share.
     */
    
    
    
    
    
    
    
    
    

    
    const controls = computed(() => playgroundControls(props.data.entry, props.data.api));
    /** What the demo's own markup sets, so a control shows the demo's state before it is touched. */
    const start = computed(() => {
      const d = demoAttrs(props.data.entry.demo, props.data.api.tag);
      return Object.fromEntries(controls.value.filter((a) => a.name in d).map((a) => [a.name, a.type === 'boolean' ? d[a.name] !== false : d[a.name]!])) as PropValues;
    });
    const values = state<PropValues>({});
    const slug = computed(() => props.data.api.tag.replace(/^pm-/, ''));

    /** Full screen: opened by the docs' Full screen button. Opened bare (thumbnails, tests) it is the demo alone. */
    const alone = state(false);
    const wide = state(true);
    let options: IncomingOptions | undefined;
    const mode = state<'light' | 'dark'>('light');
    /** The controls show the demo's state plus what was changed; a change is kept as a change. */
    const shown = state<PropValues>({});
    watch(() => { if (alone.value) values.value = Object.fromEntries(Object.entries(shown.value).filter(([k, v]) => v !== start.value[k])); });
    const changed = computed(() => Object.keys(values.value).length);
    // The address follows the controls, so this state can be shared or bookmarked.
    watch(() => {
      if (!alone.value) return;
      const q = new URLSearchParams(location.search);
      for (const k of [...q.keys()]) if (k.startsWith('p.')) q.delete(k);
      for (const [k, v] of propsToQuery(values.value)) q.set(k, v);
      q.set('mode', mode.value);
      history.replaceState(history.state, '', `${location.pathname}?${q}`);
    });
    const back = computed(() => `/components/${slug.value}${Object.keys(values.value).length ? `?${new URLSearchParams(Object.entries(values.value).map(([k, v]) => [k, v === true ? '1' : v === false ? '0' : v]))}` : ''}`);

    onMount(() => {
      const query = new URLSearchParams(location.search);
      options = optionsFromQuery(query);
      applyPreviewOptions(options);
      values.value = cleanProps(controls.value, props.data.entry, propsFromQuery(query));
      // The full-screen bar is drawn once its segmented control is registered: made before and registered while the
      // bar is being put in, Safari never upgrades it (its mode switch would do nothing).
      const full = parent === window && query.get('full') === '1';
      if (full) void loadElements('pm-segmented').then(() => { alone.value = true; });
      if (full) {
        shown.value = { ...start.value, ...values.value };
        mode.value = (document.documentElement.dataset.mode as 'light' | 'dark' | undefined) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        const mq = matchMedia('(width >= 52rem)');
        const fit = () => (wide.value = mq.matches);
        fit();
        mq.addEventListener('change', fit);
      }
      const onMessage = (e: MessageEvent) => {
        if (e.origin !== location.origin || e.source !== parent) return;
        if (e.data?.type === 'pm-preview-options') { options = e.data.options as IncomingOptions; applyPreviewOptions(options); }
        if (e.data?.type === 'pm-preview-props') values.value = cleanProps(controls.value, props.data.entry, e.data.props);
      };
      addEventListener('message', onMessage);
      if (!full) parent.postMessage({ type: 'pm-preview-ready' }, location.origin);
      return () => removeEventListener('message', onMessage);
    });
    function setMode(m: 'light' | 'dark') { mode.value = m; options = { ...(options ?? {}), mode: m } as IncomingOptions; applyPreviewOptions(options); }
  const propsForm = () => (<><form class="fs-controls s-preview-page" onSubmit={(e) => e.preventDefault()}>{(controls.value.length) ? (<><PropControls controls={controls.value} entry={props.data.entry} values={lens(() => shown.value, (v) => (shown.value = v as never))} idPrefix="fs" /></>) : (<><p class="pm-text-sm pm-muted">This component has no props to try here.</p></>)}</form></>)
  const resetProps = () => (<><button class="pm-button s-preview-page" type="button" data-variant="ghost" data-size="sm" disabled={!changed.value} onClick={() => (shown.value = { ...start.value })}>Reset</button></>)
  return (
    <>

<main class={`s-preview-page component-preview${alone.value ? ' alone' : ''}${alone.value && wide.value && controls.value.length > 0 ? ' with-panel' : ''}`.trim()} data-pm-preview><h1 class="pm-visually-hidden">{pascalName(props.data.api.tag)}{' '}preview</h1>
{(alone.value) ? (<><div class="pm-toolbar fs-bar" role="toolbar" aria-label="Preview"><a class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" href={back.value}><Raw html={icon(arrowLeft)} /><span>{pascalName(props.data.api.tag)}</span></a>{' '}
<span class="pm-toolbar-spacer"></span>
<Segmented name="fs-mode" label="Colour mode" value={mode.value} onchange={(m: 'light' | 'dark') => setMode(m)} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
{(!wide.value && controls.value.length) ? (<><button class="pm-button" type="button" data-variant="soft" data-tone="neutral" data-size="sm" onClick={() => openSheet('fs-props')} aria-haspopup="dialog" id="fs-props-btn"><Raw html={icon(sliders)} /><span>Props</span>{(changed.value) ? (<><span class="pm-badge" data-variant="solid" data-size="md">{changed.value}</span></>) : null}</button></>) : null}</div></>) : null}
{/* Drawn once; a changed prop is set on the drawn elements (setAttrs), never a new demo. */}
<div class="pm-cluster site-demo-content" ref={attach((el) => setAttrs(el, props.data.api.tag, values.value))} innerHTML={props.data.entry.demo} />
{(alone.value && controls.value.length) ? (<>{(wide.value) ? (<><aside class="pm-card fs-panel" aria-labelledby="fs-props-title"><div class="pm-section-header"><h2 class="pm-card-title" id="fs-props-title">Props</h2>{resetProps()}</div>
{propsForm()}</aside></>) : (<><PanelSheet id="fs-props" title="Props" sheet actions={resetProps}>{propsForm()}</PanelSheet></>)}</>) : null}</main></>
  )
}
