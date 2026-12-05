<script lang="ts">
  // Not `#lib/seo`: that holds every page's metadata, and this component is in every page.
  import { SITE, absolute, fullTitle, ogImage, structuredData, type PageMeta } from '#lib/seo-page.ts';

  /** Search and social metadata for one page (rendered once, by the root layout). */
  let { meta }: { meta: PageMeta } = $props();
  const url = $derived(absolute(meta.canonical ?? meta.path));
  const image = $derived(ogImage(meta.path));
  const title = $derived(fullTitle(meta));
  // `</` inside JSON would end the script element early.
  const ld = $derived(JSON.stringify(structuredData(meta)).replace(/</g, '\\u003c'));
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={meta.description} />
  <link rel="canonical" href={url} />
  <meta name="robots" content={meta.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'} />
  <meta property="og:site_name" content={SITE.name} />
  <meta property="og:type" content={meta.kind === 'home' || meta.kind === 'components' || meta.kind === 'examples' || meta.kind === 'generator' ? 'website' : 'article'} />
  <meta property="og:locale" content={SITE.locale} />
  <meta property="og:url" content={url} />
  <meta property="og:title" content={meta.title} />
  <meta property="og:description" content={meta.description} />
  <meta property="og:image" content={image} />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="{meta.heading ?? meta.title}: {meta.section}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={meta.title} />
  <meta name="twitter:description" content={meta.description} />
  <meta name="twitter:image" content={image} />
  <meta name="twitter:image:alt" content="{meta.heading ?? meta.title}: {meta.section}" />
  {@html `<script type="application/ld+json">${ld}</script>`}
</svelte:head>
