<script lang="ts">
  import '@prismora/css/foundation.css';
  import { Badge, Button, Card, Input, Switch, toast } from '@prismora/svelte';
  let name = $state('Rosalind');
  let on = $state(false);
  let clicks = $state(0);
</script>

<svelte:head><title>Prismora × SvelteKit</title></svelte:head>

<main style="padding: 2rem; max-width: 480px">
  <Card heading="SvelteKit" description="Svelte 5 wrappers with bind:value / bind:checked" surface="gradient">
    <Input label="Name" bind:value={name} />
    <Switch bind:checked={on}>Notifications</Switch>
    <p id="state">Hello {name} · notifications {on ? 'on' : 'off'} · clicks {clicks}</p>
    {#snippet footer()}
      <Badge tone="info">SvelteKit</Badge>
      <Button id="btn" onclick={() => { clicks++; toast({ title: 'Clicked', tone: 'success' }); }}>Click me</Button>
    {/snippet}
  </Card>
</main>
