# 0002 · Theme-free foundation

The maintainer approved the additive stylesheet and starter migration for 0.13.0.

## Decision

Expose `@prismora/elements/css/foundation-core.css`. It uses the same layer order, reset, base styles,
tone, motion, surface helpers, typography, utilities and layout rules as `foundation.css`. A complete
generated theme supplies the palette and surface definitions. The package builds both sheets from
the same sources. Existing entry points keep their contents and names.

| Styles an application needs | Built-in theme or partial customizations | Complete custom theme |
| --- | --- | --- |
| Foundation with selected components | `foundation.css` | `foundation-core.css` |
| Foundation with all component classes | `@prismora/elements/css` | `core.css` |

The filenames in this table are under `@prismora/elements/css/`. The stylesheet controls the
CSS included in the page. Register the elements used by the application separately.

## Why

A starter that generates a full theme already supplies the color and surface definitions.
Loading another palette adds bytes. Importing `core.css` for the smaller foundation also brings
every component class. The new entry lets applications choose both the theme and the set of classes.

## Adoption

New bundled starters load the new foundation, any selected font pairing, then the theme.
Standalone HTML uses `core.css` with the generated theme so plain classes work before the scripts
load. Existing projects can keep their imports. Running `init` again preserves existing wiring.

For an existing project with a complete generated theme, change only the base import.

```ts
import '@prismora/elements/css/foundation-core.css'
import './prismora.theme.css'
import '@prismora/elements/button'
```

If the theme consists of overrides, keep `foundation.css`. If the theme was generated with
`includeSurfaces: false`, restore the surface rules before switching base sheets. Check light and
dark modes, nested themes and any custom component classes with and without JavaScript.
See the [stylesheet guide](https://www.prismora.design/docs/theming#stylesheets).
