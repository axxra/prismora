await import('@prismora/elements/hydrate');
if (new URLSearchParams(location.search).has('older')) {
  // Another version of the elements drew the page: none of them can take its markup over.
  for (const { shadowRoot } of document.querySelectorAll('[data-pm-ssr]')) {
    for (const node of shadowRoot?.childNodes ?? []) if (node instanceof Comment && node.data.startsWith('lit-part ')) node.data = 'lit-part older';
  }
} else {
  const [{ hydrate }, { view }] = await Promise.all([import('@lit-labs/ssr-client'), import('./visitor-view.mts')]);
  const main = document.querySelector('main');
  if (!main) throw new Error('Missing page');
  hydrate(view(), main);
}
await import('@prismora/elements/define');
document.documentElement.dataset['ready'] = '';
