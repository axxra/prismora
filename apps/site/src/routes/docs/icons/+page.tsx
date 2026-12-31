import './IconsPage.css'
import { computed, onMount } from 'fyrqo'
import { each, state, watch, refTo } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { afterNavigate } from '#lib/app-state.ts'
import { icon, check, listFilter, x } from '@prismora/icons'
import { PanelSheet, openSheet, closeSheet } from '#lib/components/PanelSheet.tsx'
import { ICONS, ICON_NAMES } from '@prismora/icons/all'
import { ICON_GROUPS, iconExportName } from '@prismora/icons/meta'
import { Raw } from '#lib/components/Raw.tsx'
import { BRAND_ICONS } from '@prismora/icons/meta'

export const loader = () => ({ brandCount: BRAND_ICONS.length })

type PageData = ReturnType<typeof loader>

export default function IconsPage(props: { data: PageData }) {
  'use island';
  /**
     * Brand marks are not in this page's script: there are thousands. Their names and the search keywords come from search.json (fetched once,
     * on load), and each tile draws its mark from /docs/icons/brand/<name>.svg as a CSS mask, so only the marks on
     * screen are downloaded and they take the text colour.
     */
    const BRAND_LIST = state<[string, string][]>([]);
    const BRAND_TITLE = computed(() => Object.fromEntries(BRAND_LIST.value));
    const BRAND_NAMES = computed(() => BRAND_LIST.value.map(([n]) => n));
    const searchFailed = state(false);
    const keywords = state<Readonly<Record<string, string>>>({});
    onMount(() => {
      fetch('/docs/icons/search.json')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(({ brands, words }: { brands: [string, string][]; words: Readonly<Record<string, string>> }) => {
          keywords.value = words;
          BRAND_LIST.value = brands;
        })
        .catch(() => (searchFailed.value = true));
    });
    const brandSrc = (n: string) => `/docs/icons/brand/${encodeURIComponent(n)}.svg`;
    /** A few well-known marks for the overview, before the list has loaded and after. */
    const BRAND_PREVIEW = ['github', 'google', 'apple-logo', 'stripe', 'visa', 'figma', 'discord', 'youtube', 'spotify', 'notion', 'vercel', 'docker'];
    /** How many icons each category shows on the overview before "Show all". */
    const PREVIEW = 12;
    /** How many tiles a long list (a category, the brands, search results) shows at a time. */
    const PAGE = 120;
    const limit = state(PAGE);

    const query = state('');
    /** '' = overview of every category, a group id, or 'brands'. */
    const group = state('');
    // /docs/icons?q=arrow (site search links here) pre-fills the filter.
    afterNavigate(({ shallow, type }) => {
      if (shallow && type === 'goto') return;
      limit.value = PAGE;

      const p = new URLSearchParams(location.search);
      const q = p.get('q');

      if (q) query.value = q;

      const g = p.get('group');

      if (g) group.value = g;
    });

    const size = state(24);
    const stroke = state(2);

    const q = computed(() => query.value.trim().toLowerCase());
    /** Every word of the query must be in the icon's name or search words ("delete", "bin" → trash). */
    const matches = (n: string, words: string[]) => { const hay = `${n} ${keywords.value[n] ?? BRAND_TITLE.value[n]?.toLowerCase() ?? ''}`; return words.every((w) => hay.includes(w)); };
    const found = computed(() => {
      if (!q.value) return [];
      const words = q.value.split(/[\s-]+/).filter(Boolean);

      const pool = group.value === 'brands'
        ? BRAND_NAMES.value
        : group.value
          ? ICON_GROUPS.find((g) => g.id === group.value)?.icons ?? []
          : [...ICON_NAMES, ...BRAND_NAMES.value];

      // Names that start with the query first, then names that contain it, then matches by search word.
      const rank = (n: string) => n === q.value ? 0 : n.startsWith(q.value) ? 1 : n.includes(q.value) ? 2 : 3;
      return pool.filter((n) => matches(n, words)).sort((a, b) => rank(a) - rank(b));
    });
    /** The categories to choose from: all of them, each group, and the brand marks. */
    const CATS = [{ id: '', label: 'All', n: 0 }, ...ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, n: g.icons.length })), { id: 'brands', label: 'Brands', n: props.data.brandCount }];
    // A new search or category starts at the first page again.
    watch(() => { void q.value; void group.value; limit.value = PAGE; });
    /** What the grid shows: search results, one category, or the overview. */
    const sections = computed(() => {
      if (q.value) return [{ id: 'results', label: '', icons: found.value.slice(0, limit.value), total: found.value.length }];
      if (group.value === 'brands') return [{ id: 'brands', label: 'Brands', icons: BRAND_NAMES.value.slice(0, limit.value), total: props.data.brandCount }];
      const one = ICON_GROUPS.find((g) => g.id === group.value);
      if (one) return [{ id: one.id, label: one.label, icons: one.icons.slice(0, limit.value), total: one.icons.length }];
      return [
        ...ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, icons: g.icons.slice(0, PREVIEW), total: g.icons.length })),
        { id: 'brands', label: 'Brands', icons: BRAND_PREVIEW, total: props.data.brandCount },
      ];
    });
    const shownCount = computed(() => sections.value.reduce((n, s) => n + s.icons.length, 0));

    /** The icon whose detail panel is open. */
    const current = state('');
    const panel = state<HTMLElementTagNameMap['pm-dialog']>();
    const open = (n: string) => { current.value = n; void customElements.whenDefined('pm-dialog').then(() => panel.value?.show()); };
    const isBrand = (n: string) => !(n in ICONS);
    /** The markup of an icon of the set; a brand's comes from its file. */
    const svgOf = (n: string, size: number) => { const data = ICONS[n]; return data ? icon(data, { size }) : ''; };
    /** The SVG of the brand whose dialog is open, fetched when it opens. */
    const brandSvg = state('');
    watch(() => {
      const n = current.value;
      brandSvg.value = '';
      if (!n || !isBrand(n)) return;
      fetch(brandSrc(n)).then((r) => r.text()).then((t) => { if (current.value === n) brandSvg.value = t.replace('<svg ', `<svg width="24" height="24" fill="currentColor" aria-hidden="true" `); });
    });
    const SNIPPETS = [
      { id: 'import', label: 'Import', text: (n: string) => `import { ${iconExportName(n)} } from '@prismora/icons${isBrand(n) ? '/brands' : ''}';` },
      { id: 'tag', label: 'Element', text: (n: string) => `<pm-icon name="${n}"${isBrand(n) ? ` label="${BRAND_TITLE.value[n]}"` : ''}></pm-icon>` },
      { id: 'svg', label: 'SVG', text: (n: string) => (isBrand(n) ? brandSvg.value : svgOf(n, 24)) },
    ];
  const searchField = (label: boolean, id = 'icon-q') => (<><div class="pm-field find s-icons-page"><label class={label ? undefined : 'pm-visually-hidden'} for={id}>Search{' '}{(ICON_NAMES.length + props.data.brandCount).toLocaleString('en')}{' '}icons</label>{' '}
<input class="pm-input" id={id} type="search" value={query.value} onInput={(e) => (query.value = e.currentTarget.value)} placeholder={label ? 'e.g. delete, money, calendar, github' : 'Search icons'} /></div></>)
  const sliders = () => (<>{/* Prismora's sliders: their fill follows the value. */}
<pm-slider class="s-icons-page" label="Size" min="16" max="40" step="2" value={size.value} show-value unit="px" onPm-input={(e: CustomEvent<{ value: string | number }>) => (size.value = Number(e.detail.value))}></pm-slider>{' '}
<pm-slider class="s-icons-page" label="Stroke" min="1" max="3" step="0.25" value={stroke.value} show-value onPm-input={(e: CustomEvent<{ value: string | number }>) => (stroke.value = Number(e.detail.value))}></pm-slider></>)
  return (
    <><h1 class="s-icons-page">Icons</h1>
<p class="pm-lead s-icons-page"><code>@prismora/icons</code>{' '}
has{' '}{ICON_NAMES.length.toLocaleString('en')}{' '}stroke icons on a 24×24 grid, in{' '}{ICON_GROUPS.length}{' '}categories from navigation and files to finance, health, travel and food, plus{' '}{props.data.brandCount.toLocaleString('en')}{' '}brand marks. They inherit{' '}
<code>currentColor</code>, are{' '}
<code>1em</code>{' '}
by default, and every icon is its own export, so your bundle contains only the icons you import.
</p>
<p class="pm-muted pm-text-sm s-icons-page">
The stroke icons are drawn by{' '}
<a href="https://lucide.dev" rel="noopener">Lucide</a>{' '}
(ISC licence) and the brand marks come from{' '}
<a href="https://simpleicons.org" rel="noopener">Simple Icons</a>{' '}
(CC0, apart from a few marks with their own licence, each listed in the package's LICENSE).
</p>
<h2 class="s-icons-page" id="use-them">Use them</h2>
<p class="s-icons-page">Import icons by name. Bundlers keep only those icons (each is about 100–300 bytes):</p>
<Code code={`import { icon, iconElement, iconDataUrl, trash, checkCircle, search } from '@prismora/icons';

button.innerHTML = icon(trash) + ' Delete';                 // decorative (aria-hidden)
message.append(iconElement(checkCircle, { label: 'Saved', size: 20 }));
el.style.maskImage = iconDataUrl(search);                    // pure-CSS usage`} />
<p class="s-icons-page">Thinner strokes anywhere, in CSS:</p>
<Code code={`.toolbar { --pm-icon-stroke: 1.5; }`} />
<p class="s-icons-page">With web components or a framework wrapper, register the icons you use once, then refer to them by name in{' '}<code>&lt;pm-icon&gt;</code>:</p>
<Code code={`import { registerIcons } from '@prismora/elements/icon';
import { bell, check, star } from '@prismora/icons';
registerIcons([bell, check, star]);

<pm-icon name="check"></pm-icon>                     <!-- decorative -->
<pm-icon name="bell" label="Notifications"></pm-icon> <!-- meaningful: role="img" -->
<pm-icon name="star" size="lg" stroke-width="1.5"></pm-icon>`} />
<p class="s-icons-page">
Use named imports when the app knows the icons ahead of time. A bundler can then remove unused drawings.
For names from a CMS, the loader below fetches icons in groups of up to 24. Icons in the same group share a
download. The build emits every group so any supported name can load later. Unknown names make no request.
</p>
<Code code={`import { registerIconLoader } from '@prismora/elements/icon';
import { loadIcon } from '@prismora/icons/lazy';

registerIconLoader(loadIcon); // <pm-icon name="…"> and icon-start="…" draw any icon of the set`} />
<p class="s-icons-page">
<code>@prismora/icons/all</code>{' '}
has the whole set in one module, for when you need every icon at once (an icon picker). It ships all of them:
</p>
<Code code={`import { ICONS, ICON_NAMES, iconByName } from '@prismora/icons/all';`} />
<h2 class="s-icons-page" id="brand-marks">Brand marks</h2>
<p class="s-icons-page">Logos such as GitHub, Stripe or Visa are filled shapes in their own entry. They work everywhere a stroke icon does. A brand mark is its owner's trademark: use it only to refer to that brand, and follow the brand's guidelines.</p>
<Code code={`import { registerIcons } from '@prismora/elements/icon';
import { github, stripe, visa } from '@prismora/icons/brands';

registerIcons([github, stripe, visa]);

<pm-button variant="outline" icon-start="github">Continue with GitHub</pm-button>
<pm-icon name="visa" label="Visa"></pm-icon>`} />
<h2 class="s-icons-page" id="browse">Browse</h2>


{/* Both layouts are in the page and CSS shows one by the width (site.css), so the first paint fits the screen. */}
<div class="controls s-icons-page site-from-52" data-demo>{searchField(true)}{' '}
{sliders()}</div>
<div class="pm-toggle-group cats s-icons-page site-from-52" role="group" aria-label="Category">{each(CATS, (c) => (<><button class="pm-toggle" type="button" aria-pressed={group.value === c.id} onClick={() => (group.value = c.id)}>{c.label}{(c.n) ? (<><span class="n">{c.n}</span></>) : null}</button></>))}</div>
{/* A phone: the search, and a button for the category, size and stroke (a sheet). */}
<search class="narrow-find s-icons-page site-below-52"><div class="row">{searchField(false, 'icon-q-narrow')}{' '}
<button class="pm-button filter-btn" type="button" data-icon data-variant={group.value ? 'solid' : 'soft'} data-tone={group.value ? 'accent' : 'neutral'} onClick={() => openSheet('icon-filters')} aria-haspopup="dialog" aria-label="Category, size and stroke" innerHTML={icon(listFilter)} /></div>
{(group.value) ? (() => { const c = CATS.find((x) => x.id === group.value); return (<>
<span class="pm-tag chosen" data-size="sm">{c?.label}{' '}<span class="n">{c?.n}</span>{' '}
<button class="pm-tag-remove" type="button" aria-label="Show every category" onClick={() => (group.value = '')} innerHTML={icon(x)} /></span></>) })() : null}</search>
<PanelSheet id="icon-filters" title="Icons" sheet>{sliders()}
<div class="pm-nav cat-list" data-demo role="group" aria-label="Category">{each(CATS, (c) => (<><button class="pm-nav-link" type="button" aria-pressed={group.value === c.id} aria-current={group.value === c.id ? 'true' : undefined} onClick={(e) => { group.value = c.id; closeSheet('icon-filters'); }}><span class="pm-nav-label">{c.label}</span>{(c.n) ? (<><span class="pm-nav-end n">{c.n}</span></>) : null}{(group.value === c.id) ? (<><span class="tick" aria-hidden="true" innerHTML={icon(check)} /></>) : null}</button></>))}</div></PanelSheet>
<p class="pm-muted pm-text-sm s-icons-page" role="status">{(q.value) ? (<>{found.value.length.toLocaleString('en')}{' '}found for “{query.value.trim()}”{(group.value) ? (<>in this category</>) : null}{(found.value.length > shownCount.value) ? (<>,{' '}{shownCount.value}{' '}shown</>) : null}.</>) : (<>{shownCount.value}{' '}shown.</>)}{(searchFailed.value) ? (<> Brand marks and search keywords could not be loaded. Search by stroke icon name.</>) : null}{' '}Choose an icon for its sizes and code to copy.</p>
<div class="s-icons-page" style={`--pm-icon-stroke: ${stroke.value}`}>{each(sections.value, (sec) => (<><section class="group" aria-label={sec.label || 'Search results'}>{(sec.label && !group.value) ? (<><div class="pm-section-header group-head"><h3 class="pm-section-title">{sec.label}</h3>
{(sec.total > sec.icons.length) ? (<><button class="pm-button" type="button" data-variant="ghost" data-size="sm" onClick={() => { group.value = sec.id; document.getElementById('browse')?.scrollIntoView(); }}>Show all{' '}{sec.total}</button></>) : null}</div></>) : null}
<ul class="pm-grid icons" role="list">{each(sec.icons, (x) => x).length ? each(sec.icons, (n) => (<><li><button class="pm-button ic" type="button" data-variant="outline" data-tone="neutral" onClick={() => open(n)} aria-haspopup="dialog" title={BRAND_TITLE.value[n]}>{(isBrand(n)) ? (<><span class="brand" aria-hidden="true" style={`--src: url(${brandSrc(n)}); --size: ${size.value}px`}></span></>) : (<><Raw html={svgOf(n, size.value)} /></>)}
<span class="pm-text-xs"><code>{n}</code></span></button></li></>)) : (<><li class="pm-muted none">No icons match “{query.value}”. Try another word, such as what the icon does (“delete”) or shows (“bin”).</li></>)}</ul>
{((q.value || group.value) && sec.total > sec.icons.length) ? (<><div class="more"><span class="pm-text-sm pm-muted">Showing{' '}{sec.icons.length.toLocaleString('en')}{' '}of{' '}{sec.total.toLocaleString('en')}</span>{' '}
<button class="pm-button" type="button" data-variant="outline" onClick={() => (limit.value += PAGE)}>Show{' '}{Math.min(PAGE, sec.total - sec.icons.length)}{' '}more</button></div></>) : null}</section></>))}</div>
{/* Prismora's dialog: its title and close button in the header, Esc and a click outside dismiss it. */}
<pm-dialog class="detail s-icons-page" id="icon-detail" heading={current.value} style={`--pm-icon-stroke: ${stroke.value}`} ref={refTo(panel, 'pm-dialog')}>{(current.value) ? (<>{(isBrand(current.value)) ? (<><p class="pm-text-sm pm-muted">{BRAND_TITLE.value[current.value]}</p></>) : null}
<div class="sizes" aria-hidden="true">{each([16, 20, 24, 32, 48], (px) => (<><figure>{(isBrand(current.value)) ? (<><span class="brand" style={`--src: url(${brandSrc(current.value)}); --size: ${px}px`}></span></>) : (<><Raw html={svgOf(current.value, px)} /></>)}<figcaption class="pm-text-xs pm-muted">{px}</figcaption></figure></>))}</div>
<div class="pm-list" data-divided role="list" aria-label="Code">{each(SNIPPETS, (sn) => (<><div class="pm-list-item" role="listitem"><span class="pm-list-body"><span class="pm-list-desc">{sn.label}</span><code class="pm-list-heading pm-text-xs snip">{sn.text(current.value)}</code></span>{' '}
<span class="pm-list-end"><pm-copy-button value={sn.text(current.value)} label={`Copy ${sn.label}`} variant="soft" size="sm" show-label></pm-copy-button></span></div></>))}</div>
{(!isBrand(current.value) && keywords.value[current.value]) ? (<><p class="pm-text-xs pm-muted words">Also found by:{' '}{keywords.value[current.value]?.split(' ').join(', ')}</p></>) : null}</>) : null}</pm-dialog></>
  )
}
