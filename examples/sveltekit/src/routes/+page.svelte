<script lang="ts">
  // 3. Components: Svelte 5 wrappers with bind:value / bind:checked. They render on the server and upgrade in the
  //    browser (elements register client-side only), so prerendering and SSR work.
  import { Badge, Button, Card, Input, Switch, toast } from '@prismora/elements/svelte';
  import { ThemeController } from '@prismora/elements/theme';
  import { onMount } from 'svelte';

  let name = $state('Rosalind');
  let on = $state(false);
  let clicks = $state(0);

  // 4. Light/dark: browser-only, so create the controller in onMount. The inline script in app.html applies the
  //    saved choice before first paint.
  let theme: ThemeController | undefined;
  let dark = $state(false);
  onMount(() => {
    const controller = theme = new ThemeController();
    dark = controller.resolvedMode === 'dark';
    return controller.subscribe(() => (dark = controller.resolvedMode === 'dark'));
  });
</script>

<svelte:head><title>Prismora × SvelteKit</title></svelte:head>

<div class="pm-stack" style="min-block-size: 100dvh">
  <header class="pm-cluster app-bar">
    <strong>Prismora × SvelteKit</strong>
    <span class="pm-spacer"></span>
    <Button id="mode" variant="ghost" iconStart={dark ? 'sun' : 'moon'} onclick={() => theme?.set({ mode: dark ? 'light' : 'dark' })}>{dark ? 'Light' : 'Dark'} mode</Button>
  </header>
  <main class="pm-container pm-stack" style="max-inline-size: 32rem; padding-block: var(--pm-space-8)">
    <h1 class="pm-text-2xl">Profile</h1>
    <Card heading="Your details" description="bind:value and bind:checked on every form control.">
      <div class="pm-stack">
        <Input label="Name" bind:value={name} />
        <Switch bind:checked={on}>Email notifications</Switch>
        <p id="state" class="pm-muted">Hello {name} · notifications {on ? 'on' : 'off'} · clicks {clicks}</p>
      </div>
      {#snippet footer()}
        <div class="pm-cluster">
          <Badge tone="info">SvelteKit</Badge>
          <span class="pm-spacer"></span>
          <Button id="btn" onclick={() => { clicks++; toast({ title: 'Saved', tone: 'success' }); }}>Save</Button>
        </div>
      {/snippet}
    </Card>
  </main>
</div>

<style>
  .app-bar { padding: var(--pm-space-3) var(--pm-space-4); border-block-end: 1px solid var(--pm-color-border); }
</style>
