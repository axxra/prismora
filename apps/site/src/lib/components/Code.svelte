<script lang="ts">
  /**
   * Code on the site is Prismora's own code block (<pm-code-block>): syntax colours, Wrap, Copy, and long snippets
   * collapsed behind "Show all". The text goes in as content, so the prerendered page already holds it.
   * `file` (or `label`) is shown in the bar and names the block for assistive technology; `lang` overrides the guess.
   */
  import type { Lang } from '#lib/highlight.ts';

  let { code, label, lang, file }: { code: string; label?: string; lang?: Lang; file?: string } = $props();
</script>

<pm-code-block class="site-code" language={lang} label={file ?? label} max-lines={28}>{code}</pm-code-block>
