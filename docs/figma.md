# Build a Figma variables library

Choose **Export → Figma Variables** in the [theme generator](https://www.prismora.design/generator), or run this in an
app with the Prismora CLI and a theme config.

```sh
prismora theme export prismora.theme.ts --format figma -o figma
```

Both give a file for each mode of the theme, such as `default-light.tokens.json` and `default-dark.tokens.json`. Each
describes one mode of a Figma variables collection using Design Tokens Community Group (DTCG) JSON. Generation doesn't
require a Figma account or a plugin. The files of the default theme are attached to every
[release](https://github.com/axxra/prismora/releases/latest).

## Import the modes

1. In Figma Design, open **Variables** and create a collection.
2. Drag the `*.tokens.json` files for the modes you want into that collection together.
   If your plan limits modes, choose a subset. Every file has the same variable names and types.
3. Bind a frame's fill to `semantic/bg-canvas`, then switch the frame between light and dark
   to check the result. Select semantic colors for surfaces and text so they follow the palette.
4. If you share the collection, publish it through the design file's library controls.

To refresh a mode, regenerate from the theme, right-click the mode heading, select
**Import mode** and choose its JSON file. Figma updates variables with matching names and types.
Review new or removed variables separately. See [Figma's guide to importing modes](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables/).

Each named theme adds a file per enabled scheme, such as `paper-light.tokens.json`. Figma names a mode after its file:
other signs than letters, digits and underscores become a hyphen, and two names that then agree get a number.

With a `.json` file instead of a folder (`-o colours.json`), the CLI writes the colors of all modes into that one file.
It is for tools that create variables themselves. Figma's import doesn't read it.

## Build it in this repository

The builder takes a theme config as JSON and other sizes. It reads data only and runs offline.

```sh
bun tools/figma/build.ts --theme /path/to/prismora.config.json --out dist/figma-custom --root-px 16
```

- `--theme` accepts a Prismora theme config with a seed: **Config JSON** from the generator, or
  `prismora theme export --format json`.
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
