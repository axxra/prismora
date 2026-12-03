<script lang="ts">
  /** The start command for each package manager; the choice is remembered for this browser. */
  import Code from '$lib/components/Code.svelte';
  import Segmented from '$lib/components/Segmented.svelte';

  const COMMANDS = {
    npm: 'npx @prismora/cli init',
    pnpm: 'pnpm dlx @prismora/cli init',
    yarn: 'yarn dlx @prismora/cli init',
    bun: 'bunx @prismora/cli init',
  } as const;
  type Pm = keyof typeof COMMANDS;
  let pm = $state<Pm>('npm');
  $effect(() => { const saved = localStorage.getItem('pm-site-pm'); if (saved && saved in COMMANDS) pm = saved as Pm; });
  const pick = (v: Pm) => { try { localStorage.setItem('pm-site-pm', v); } catch { /* private mode: not saved */ } };
</script>

<div class="install">
  <Segmented bind:value={pm} options={Object.keys(COMMANDS) as Pm[]} name="install-pm" label="Package manager" onchange={pick} />
  <Code code={COMMANDS[pm]} lang="shell" label="Install command" />
  <p class="pm-caption">Detects your framework, asks for a brand colour, then adds the packages, theme file and setup code.</p>
</div>

<style>
  .install { display: grid; gap: var(--pm-space-2); max-inline-size: 30rem; }
  .install p { margin: 0; }
</style>
