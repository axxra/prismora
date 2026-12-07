# Security policy

## Supported versions

Prismora is before 1.0: fixes are released for the **latest minor version** only. All `@prismora/*` packages share
one version, so updating means updating all of them (`npx @prismora/cli update`).

| Version | Security fixes |
|---|---|
| Latest 0.x | Yes |
| Older 0.x | No: update to the latest |

## Reporting a vulnerability

Please do **not** open a public issue. Report it privately with GitHub's
[security advisory form](https://github.com/axxra/prismora/security/advisories/new) ("Report a vulnerability" on the
Security tab). Include:

- the package and version;
- what an attacker can do, and the smallest markup or code that shows it;
- the browser or runtime, if it matters.

You get an answer within 7 days. A confirmed problem is fixed in a new release as soon as a fix is ready, the
advisory is published with it, and you are credited unless you ask not to be.

## What counts

- Markup or attribute values that make an element run script it was not given (for example through `innerHTML`),
  including in `pm-editor`, `pm-code-block`, tooltips and toasts.
- The CLI or the MCP server writing or reading outside the project folder, or running a command it was not asked to.
- A published package that contains something that is not in this repository.

Elements render the text you give them as text. Where an element accepts HTML on purpose (documented on its page),
cleaning that HTML is the application's job; the [Content Security Policy guide](https://www.prismora.design/docs/troubleshooting#csp)
shows a strict policy Prismora works under.

## How releases are protected

Packages are published only by the `release.yml` workflow in this repository, through npm trusted publishing (no
stored token), with [provenance](https://docs.npmjs.com/generating-provenance-statements) so each version can be
traced to the commit that built it. What runs in the browser depends on nothing but Lit; the MCP server also uses
the official MCP SDK and zod, and `@prismora/fonts` re-exports Fontsource font files.
