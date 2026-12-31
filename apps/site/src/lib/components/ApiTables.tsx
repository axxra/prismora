import { each } from '#lib/reactive.ts'
import { type JSX, computed } from 'fyrqo'
import { inlineMd, type ApiComponent } from '#lib/api.ts'
import { ScrollRegion } from './ScrollRegion.tsx'
import { eventProp } from '@prismora/elements/utils/names'

/** A section heading at the level the page gives (h2 on a component's page, h3 under a parent's). */
function H(props: { level: 2 | 3; id: string | undefined; children: JSX.Element }) {
  return props.level === 2 ? <h2 id={props.id}>{props.children}</h2> : <h3>{props.children}</h3>
}

/** The h2 sections ApiTables draws on a component's own page, in order: the page's table of contents lists them. */
export function apiSections(api: ApiComponent): { id: string; text: string }[] {
  return [
    ...(api.attributes.some((a) => !a.context) ? [{ id: 'attributes', text: 'Attributes' }] : []),
    ...(api.properties.length ? [{ id: 'properties', text: 'Properties' }] : []),
    ...(api.events.length ? [{ id: 'events', text: 'Events' }] : []),
    ...(api.slots.length ? [{ id: 'slots', text: 'Slots' }] : []),
    ...(api.parts.length ? [{ id: 'css-parts', text: 'CSS parts' }] : []),
    ...(api.cssProperties.length ? [{ id: 'css-properties', text: 'CSS custom properties' }] : []),
    ...(api.methods.length ? [{ id: 'methods', text: 'Methods' }] : []),
  ];
}

export function ApiTables(props: { api: ApiComponent; level?: 2 | 3 }) {
  const own = computed(() => props.api.attributes.filter((a) => !a.context));
    const ctx = computed(() => props.api.attributes.filter((a) => a.context));
    const fmt = (a: ApiComponent['attributes'][number]) =>
      a.type === 'enum' ? (a.values ?? []).map((v) => `'${v}'`).join(' | ') : a.type === 'json' ? (a.tsType ?? 'object') : a.type;
  return (
    <>{(own.value.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'attributes' : undefined}>Attributes</H>
<ScrollRegion label={`${props.api.tag} attributes`}><table class="pm-table"><thead><tr><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
<tbody>{each(own.value, (a) => (<><tr><td><code>{a.name}</code>{(a.property !== a.name) ? (<><br /><span class="pm-text-xs pm-muted">prop:{' '}{a.property}</span></>) : null}</td>
<td><span class="pm-text-xs"><code>{fmt(a)}</code>{a.translatable ? <><br /><a href="/docs/localization#extraction">Translatable</a></> : null}</span></td>
<td>{(a.default) ? (<><code>{a.default}</code></>) : (<><span class="pm-muted">—</span></>)}</td>
<td innerHTML={inlineMd(a.description)} /></tr></>))}</tbody></table></ScrollRegion></>) : null}
{(ctx.value.length) ? (<><p class="pm-text-sm pm-muted">Also accepts the contextual attributes{' '}{each(ctx.value, (a, i) => (<><code>{a.name}</code>{i < ctx.value.length - 1 ? ', ' : ''}</>))}. They are inherited from ancestors'{' '}<code>data-*</code>{' '}attributes.</p></>) : null}
{(props.api.properties.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'properties' : undefined}>Properties</H>
<p class="pm-text-sm pm-muted">Set from code, or as a prop of a wrapper: these have no attribute.</p>
<ScrollRegion label={`${props.api.tag} properties`}><table class="pm-table"><thead><tr><th>Property</th><th>Type</th><th>Description</th></tr></thead>
<tbody>{each(props.api.properties, (p) => (<><tr><td><code>{p.name}</code></td><td><span class="pm-text-xs"><code>{p.tsType}</code></span></td><td innerHTML={inlineMd(p.description)} /></tr></>))}</tbody></table></ScrollRegion></>) : null}
{(props.api.events.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'events' : undefined}>Events</H>
<ScrollRegion label={`${props.api.tag} events`}><table class="pm-table"><thead><tr><th>Event</th><th>React / Svelte prop</th><th>Detail</th><th>Description</th></tr></thead>
<tbody>{each(props.api.events, (e) => (<><tr><td><code>{e.name}</code></td><td><code>{eventProp(e.name)}</code></td>
<td>{(e.detail && e.detail !== 'void') ? (<><span class="pm-text-xs"><code>{e.detail}</code></span></>) : (<><span class="pm-muted">—</span></>)}</td><td innerHTML={inlineMd(e.description)} /></tr></>))}</tbody></table></ScrollRegion></>) : null}
{(props.api.slots.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'slots' : undefined}>Slots</H>
<ScrollRegion label={`${props.api.tag} slots`}><table class="pm-table"><thead><tr><th>Slot</th><th>Description</th></tr></thead>
<tbody>{each(props.api.slots, (s) => (<><tr><td><code>{s.name || '(default)'}</code></td><td innerHTML={inlineMd(s.description)} /></tr></>))}</tbody></table></ScrollRegion></>) : null}
{(props.api.parts.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'css-parts' : undefined}>CSS parts</H>
<ScrollRegion label={`${props.api.tag} CSS parts`}><table class="pm-table"><thead><tr><th>Part</th><th>Description</th></tr></thead>
<tbody>{each(props.api.parts, (p) => (<><tr><td><code>::part({p.name})</code></td><td innerHTML={inlineMd(p.description)} /></tr></>))}</tbody></table></ScrollRegion></>) : null}
{(props.api.cssProperties.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'css-properties' : undefined}>CSS custom properties</H>
<ScrollRegion label={`${props.api.tag} CSS custom properties`}><table class="pm-table"><thead><tr><th>Property</th><th>Value</th><th>Default</th><th>Description</th></tr></thead>
<tbody>{each(props.api.cssProperties, (p) => (<><tr><td><code>{p.name}</code></td><td>{p.syntax ? (<><code>{p.syntax === '*' ? 'any' : p.syntax}</code></>) : (<><span class="pm-muted">—</span></>)}</td><td>{p.default ? (<><code>{p.default}</code></>) : (<><span class="pm-muted">—</span></>)}</td><td innerHTML={inlineMd(p.description)} /></tr></>))}</tbody></table></ScrollRegion></>) : null}
{(props.api.methods.length) ? (<><H level={props.level ?? 2} id={(props.level ?? 2) === 2 ? 'methods' : undefined}>Methods</H>
<p>{each(props.api.methods, (m, i) => (<><code>{m}()</code>{i < props.api.methods.length - 1 ? ', ' : ''}</>))}</p></>) : null}</>
  )
}
