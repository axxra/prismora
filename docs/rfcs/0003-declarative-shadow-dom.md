# 0003 · Opt-in declarative shadow DOM

Accepted by the maintainer for the next release.

## Decision

Expose `@prismora/elements/ssr` with the rendering groups `SSR.shadow`, `SSR.light` and
`SSR.client`, the `ShadowTag` type and `shadowRenderer(LitElementRenderer, tags)`.
The application supplies Lit Labs and imports the component modules used by the route.
The entry imports no constructors at runtime. A renderer captures an explicit set of tags.
A static `data-pm-client` attribute opts a single instance out. All other custom elements
keep their ordinary HTML and children.

## Why

Server-side element registration is shared by requests. Installing a global renderer for
every registered class can try to measure a layout, inspect children that have yet to stream
or read a browser preference on the server. A local selection avoids those inputs and lets
the app weigh the cost of serialized styles against a more complete first paint.

## Adoption

Pass the renderer in Lit's `elementRenderers` option. Load `@prismora/elements/hydrate`
before Lit in the browser. It loads Lit's hydration support and teaches the elements to take
over a server's markup and what a visitor did with it. It is an entry of its own because
only these pages need it: other apps do not pay for it. An element that finds a server's
markup without it draws its own instead. One that is defined before the browser has read its
markup waits until the page has been read. Hydrate the outer template when rendering nested custom elements or supplying
property bindings. Keep the `data-pm-ssr` marker, Lit comments and shadow templates in the
HTML response. Use the same component versions and initial data on both sides.

Normal imports, light DOM and client upgrades keep their existing behavior. Lit Labs
remains an optional application dependency. The fixture in `tests/ssr` checks the rendering
groups against the registry, renders each catalog example twice and checks node identity
through real browser upgrades. New shadow support requires adding the tag to that coverage.
See the [server rendering guide](https://www.prismora.design/docs/ssr#declarative-shadow-dom).
