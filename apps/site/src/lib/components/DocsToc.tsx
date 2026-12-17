import { computed, onMount } from 'fyrqo'
import { lens, started } from '#lib/reactive.ts'
import { releases, shownRelease } from '#lib/changelog-view.ts'
import { docsView } from '#lib/docs-view.ts'
import { PageToc } from '#lib/components/PageToc.tsx'
import type { Heading } from '#lib/headings.ts'

/** "On this page" for a docs page: its headings, or on the changelog the areas of the release shown. */
export function DocsToc(props: { headings: Heading[] }) {
  'use island';
  // Reference tables scroll on small screens. Keep ordinary tables out of the tab order.
  onMount(() => {
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth) target.setAttribute('tabindex', '0');
        else target.removeAttribute('tabindex');
      }
    });
    for (const table of document.querySelectorAll('.site-prose table.pm-table:not([tabindex])')) observer.observe(table);
    return () => observer.disconnect();
  });
  const on = started();
  /** The changelog's releases, on the changelog (the page this island came with: another page brings its own). */
  const list = computed(() => releases());
  const ofAddress = shownRelease(() => list.value);
  // The server drew the newest release (it knows no #hash): so does the first render here, and the release of the
  // address replaces it once the island is on the page. Its list has other rows: drawn at once it is not the
  // server's markup, and the island is thrown away and drawn again.
  const release = computed(() => (on() ? ofAddress.value : list.value[0]));
  const headings = computed(() => release.value ? release.value.sections.map((x) => ({ level: 2, id: x.id, text: x.text })) : props.headings);
  return (
    <PageToc headings={headings.value} title={release.value ? release.value.version : 'On this page'} active={lens(() => docsView.active, (v) => (docsView.active = v))} />
  )
}
