// `?alone`: a page that forgot to load `@prismora/elements/hydrate`. Its elements draw themselves.
if (!new URLSearchParams(location.search).has('alone')) await import('@prismora/elements/hydrate');
const [{ hydrate }, { fr }, { provideMessages }, { samples }] = await Promise.all([
  import('@lit-labs/ssr-client'), import('@prismora/elements/utils/fr'), import('@prismora/elements/utils/locale'), import('./samples.mts'),
]);

// Nested elements wait until their parent template supplies its properties. Hydrate that
// template before native light DOM components can reparent its children.
for (const [i, template] of samples.entries()) {
  const container = document.getElementById(`sample-${i}`);
  if (!container) throw new Error(`Missing sample ${i}`);
  hydrate(template, container);
}
if (document.documentElement.lang === 'fr') provideMessages(document, { fr });
await import('@prismora/elements/define');
document.documentElement.dataset['ready'] = '';
