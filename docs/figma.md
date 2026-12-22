# Build a Figma variables library

From the Prismora repository with dependencies installed, run the following offline.

```sh
bun tools/figma/build.ts
```

The default theme produces `dist/figma/default-light.tokens.json` and
`dist/figma/default-dark.tokens.json`. Each file describes one mode of a Figma
variables collection using Design Tokens Community Group (DTCG) JSON. Generation
doesn't require a Figma account, a plugin or a network connection.

## Import the modes

1. In Figma Design, open **Variables** and create a collection.
2. Drag the generated `*.tokens.json` files for the modes you want into that collection together.
   If your plan limits modes, choose a subset. Every file has the same variable names and types.
3. Bind a frame's fill to `semantic/bg-canvas`, then switch the frame between light and dark
   to check the result. Select semantic colors for surfaces and text so they follow the palette.
4. If you share the collection, publish it through the design file's library controls.

To refresh a mode, regenerate from the theme, right-click the mode heading, select
**Import mode** and choose its JSON file. Figma updates variables with matching names and types.
Review new or removed variables separately. See [Figma's guide to importing modes](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables/).

## Use your theme

Download **Config JSON** from the theme generator or run this in an app with the Prismora CLI.

```sh
prismora theme export prismora.theme.ts --format json -o prismora.config.json
```

In the Prismora repository, point the builder at the resulting JSON.

```sh
bun tools/figma/build.ts --theme /path/to/prismora.config.json --out dist/figma-custom --root-px 16
```

- `--theme` accepts a Prismora theme config with a seed. It reads JSON only. The existing
  `--format figma` CLI export remains available for tools consuming the single-file color collection.
- Each named theme adds a file per enabled scheme, such as `paper-light.tokens.json`.
  Use letters A–Z, digits, hyphens and underscores. Names must be unique ignoring case.
  The root theme reserves `default`.
- `--out` should be a dedicated directory. Keep its hidden `.prismora-figma` index in place.
  Rebuilding removes obsolete generated modes and stops if it finds edited or unmanaged token files.
- `--root-px` sets the pixel value of one rem. Use a positive number matching the design,
  defaulting to 16.

## What the library contains

Variable descriptions identify the corresponding CSS custom properties. The collection includes
sRGB palette and semantic colors with alpha, aliases, spacing, radii, control heights, icon sizes,
widths, blur, type sizes and weights, font families, durations, stacking levels and style controls.
Durations use seconds and lengths use pixels. Font family tokens use the first family in each
stack. Make the fonts available to Figma separately.

The library captures static values. Fluid type uses the upper end of the scale. CSS effects,
responsive behavior, component markup and interactive states remain in Prismora.
Edit the source theme to keep subsequent exports in sync. Changes in Figma do not write back.

Run `bun test tools/figma` to check alias targets, mode compatibility, color parity, custom
controls, reproducibility and safe rebuilds.
