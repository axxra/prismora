import type { Lang } from '#lib/highlight.ts'

export function Code(props: { code: string; label?: string; lang?: Lang | undefined; file?: string }) {
  /**
     * Code on the site is Prismora's own code block (<pm-code-block>): syntax colours, Wrap, Copy, and long snippets
     * collapsed behind "Show all". The text goes in as content, so the prerendered page already holds it.
     * `file` (or `label`) is shown in the bar and names the block for assistive technology; `lang` overrides the guess.
     */
  return (
    <><pm-code-block class="site-code" language={props.lang} label={props.file ?? props.label} max-lines={28}>{props.code}</pm-code-block></>
  )
}
