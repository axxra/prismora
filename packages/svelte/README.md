# @prismora/svelte

Svelte 5 components for Prismora, with bind:value support and typed props.

```sh
npm install @prismora/svelte @prismora/css
```

```svelte
<script lang="ts">
  import { Button, Input } from '@prismora/svelte';
  let name = $state('');
</script>

<Input bind:value={name} label="Name" />
<Button variant="solid">Save</Button>
```

Documentation: [www.prismora.design/docs/frameworks](https://www.prismora.design/docs/frameworks) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
