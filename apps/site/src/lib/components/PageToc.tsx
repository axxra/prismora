import { computed } from 'fyrqo'
import { attach, bindable, each, state, watch, on, tick } from '#lib/reactive.ts'
import { press } from '#lib/elements.ts'
import { placeChosen } from '#lib/app-state.ts'
import { PanelSheet, chooseInSheet, openSheet, sheetOpen } from './PanelSheet.tsx'
import { icon } from '@prismora/icons'
import { tableOfContents } from '#lib/site-icons.ts'

type Heading = { level: number; id: string; text: string };

export function PageToc(props: {
    headings?: Heading[];
    /** Read the headings from the page instead: the `h2[id]` inside the element this selects (not those of its sheets and popovers). */
    scan?: string;
    title?: string;
    /** Changes when the page does (scan again). */
    key?: unknown;
    /** The section being read (the docs menu marks it too). */
    active?: string;
  }) {
  'use island';
  /**
     * "On this page": the sections of a page, the one being read marked, in Prismora's nav. A column of its own on a
     * wide screen (80rem and up, by CSS); narrower, a sheet opened by a floating "On this page" button. Docs and component
     * pages share it. Give the headings, or a selector to read them from the page (`h2[id]` inside it).
     */
    
    
    
    
    
    
    

    
    const active = bindable(() => props.active, '');

    const scanned = state<Heading[]>([]);
    watch(() => {
      void props.key;
      const scan = props.scan; if (!scan) return;
      void tick().then(() => {
        const root = document.querySelector(scan);
        scanned.value = root ? [...root.querySelectorAll<HTMLElement>('h2[id]')].filter((h) => !h.closest('[popover]')).map((h) => ({ level: 2, id: h.id, text: h.textContent?.trim() ?? '' })) : [];
      });
    });
    const headings = computed(() => props.headings ?? scanned.value);
    /** Sections with their subsections, drawn as the docs menu draws a page's sections: hanging from a guide line. */
    const tree = computed(() => {
      const out: { h: Heading; children: Heading[] }[] = [];
      const top = Math.min(...headings.value.map((h) => h.level));
      for (const h of headings.value) {
        if (h.level === top || !out.length) out.push({ h, children: [] });
        else out.at(-1)!.children.push(h);
      }
      return out;
    });

    // The last heading above the reading line (a third down the viewport); the first before any is reached.
    watch(() => {
      const ids = headings.value.map((h) => h.id);
      active.value = ids[0] ?? '';
      if (!ids.length) return;
      const els = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
      const pick = () => {
        const line = innerHeight / 3;
        let current = els[0]?.id ?? '';
        for (const el of els) { if (el.getBoundingClientRect().top <= line) current = el.id; else break; }
        if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = els.at(-1)?.id ?? current;
        active.value = current;
      };
      pick();
      addEventListener('scroll', pick, { passive: true });
      addEventListener('resize', pick);
      return () => { removeEventListener('scroll', pick); removeEventListener('resize', pick); };
    });
  return (
    <>{(headings.value.length > 1) ? (<><PanelSheet id="doc-toc-sheet" title={(props.title ?? 'On this page')} sheet={{ below: 80 }}>{/* A section chosen in the open sheet: the sheet closes, and then the page goes there (one history entry, not one on top of the sheet's own). */}
<nav class="pm-nav site-doc-toc" aria-label="On this page" ref={attach((nav) => on<MouseEvent>(nav, 'click', (e) => { const id = sheetOpen('doc-toc-sheet') ? placeChosen(e) : undefined; if (!id) return; e.preventDefault(); void chooseInSheet('doc-toc-sheet', id); }))}><h2 class="pm-nav-heading site-from-80">{(props.title ?? 'On this page')}</h2>
<div class="pm-nav-list" role="list">{each(tree.value, ({ h, children }) => (<>{/* A section holding the one being read stays marked; Prismora's nav fills only the deepest. */}
<div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={`#${h.id}`} aria-current={active.value === h.id || children.some((c) => c.id === active.value) ? 'location' : undefined}><span class="pm-nav-label">{h.text}</span></a>
{(children.length) ? (<><div class="pm-nav-children" data-guide role="list" aria-label={h.text}>{each(children, (c) => (<><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={`#${c.id}`} aria-current={active.value === c.id ? 'location' : undefined}><span class="pm-nav-label">{c.text}</span></a></div></>))}</div></>) : null}</div></>))}</div></nav></PanelSheet>
<pm-fab class="doc-toc-btn site-below-80" label="On this page" extended position="start" variant="soft" ref={attach(press(() => openSheet('doc-toc-sheet')))}><span slot="icon" innerHTML={icon(tableOfContents)} /></pm-fab></>) : null}</>
  )
}
