# 0004 · Essential CSS for custom themes

Accepted for 0.16.0 with the client performance work. The default and theme-free foundation
imports retain their contracts. For a page with a complete generated theme,
`@prismora/elements/css/base.css` contains global reset and base rules, tone context, motion,
surface helpers and the visually hidden utility. The theme supplies the variables. Layer order
is shared with the existing foundation. `@prismora/elements/css/layout.css` and the existing
`@prismora/elements/css/typography.css` provide the omitted helpers independently.
A page using light DOM classes still needs the corresponding component sheets. The generator
builds these files from the same sources used by the other foundation entries.
