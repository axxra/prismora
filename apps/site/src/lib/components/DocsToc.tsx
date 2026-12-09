import { computed } from 'fyrqo'
import { lens } from '#lib/reactive.ts'
import { changelogView } from '#lib/changelog-view.ts'
import { docsView } from '#lib/docs-view.ts'
import { page } from '#lib/app-state.ts'
import { PageToc } from '#lib/components/PageToc.tsx'
import type { Heading } from '#lib/headings.ts'
import type { Release } from './DocsMenu.tsx'

/** "On this page" for a docs page: its headings, or on the changelog the areas of the release shown. */
export function DocsToc(props: { headings: Heading[]; releases: Release[] }) {
  'use island';
  const onChangelog = computed(() => page.url.pathname.replace(/\/$/, '') === '/docs/changelog');
  const release = computed(() => onChangelog.value ? (props.releases.find((r) => r.id === changelogView.release) ?? props.releases[0]) : undefined);
  const headings = computed(() => release.value ? release.value.sections.map((x) => ({ level: 2, id: x.id, text: x.text })) : props.headings);
  return (
    <PageToc headings={headings.value} title={release.value ? release.value.version : 'On this page'} active={lens(() => docsView.active, (v) => (docsView.active = v))} />
  )
}
