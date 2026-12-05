<script lang="ts">
  import { page } from '$app/state';
  import PrismField from '#lib/hero/PrismField.svelte';
</script>

<svelte:head>
  <title>{page.status === 404 ? 'Page not found' : 'Something went wrong'} | Prismora</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<PrismField band origin="center" />
<div class="pm-container pm-stack" style="--pm-gap: var(--pm-space-5); padding-block: var(--pm-space-16); align-items: center; text-align: center">
  <p class="pm-display pm-gradient-text" aria-hidden="true">{page.status}</p>
  <h1>{page.status === 404 ? "We can't find that page" : 'Something went wrong'}</h1>
  <p class="pm-muted" style="max-inline-size: 32rem">{page.status === 404 ? 'It may have moved, or the link has a typo. These are good places to start:' : (page.error?.message ?? 'Please try again.')}</p>
  <div class="pm-cluster" style="justify-content: center">
    <a class="pm-button" href="/docs">Docs</a>
    <a class="pm-button" data-variant="soft" href="/components">Components</a>
    <a class="pm-button" data-variant="soft" href="/examples">Templates</a>
    <a class="pm-button" data-variant="ghost" href="/">Home</a>
  </div>
</div>
