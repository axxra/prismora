# create-prismora

Set up Prismora with `npm create prismora` or `bun create prismora`. This launcher runs
`prismora init` from the matching release of `@prismora/cli`. Both entry points use the
same framework detection, prompts, theme generator and file checks.

## Try it first

Use Node.js 20 or newer, or Bun. Open the application directory in a terminal. In a
monorepo, choose the application that should receive the theme. Preview the changes
without writing files or installing packages.

```sh
npm create prismora@latest -- --dry-run --framework html
bun create prismora@latest --dry-run --framework html
```

To choose a framework, colour, surface and fonts interactively, use one of these commands.

```sh
npm create prismora@latest
bun create prismora@latest
```

## Automation

Pass options after npm's `--` separator. Bun takes the options directly.
For a directory without a project, choose the framework explicitly. Use `--help` for
all supported frameworks and `--json` for a machine-readable preview.

```sh
npm create prismora@latest -- --help
npm create prismora@latest -- --framework html --seed '#00786a' --dry-run --json
```

For component imports, diagnostics and theme updates, use the
[Prismora CLI](https://www.prismora.design/docs/cli). Report issues in
[the Prismora repository](https://github.com/axxra/prismora/issues).

## License

[MIT](./LICENSE)
