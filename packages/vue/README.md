# @prismora/vue

Vue 3 components for Prismora, with v-model support and typed props.

```sh
npm install @prismora/vue @prismora/css
```

```ts
// vite.config.ts: tell Vue that pm-* tags are custom elements
vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } } });
```

```vue
<script setup lang="ts">
import { Button, Input } from '@prismora/vue';
const name = ref('');
</script>
<template><Input v-model="name" label="Name" /><Button variant="solid">Save</Button></template>
```

Documentation: [www.prismora.design/docs/frameworks](https://www.prismora.design/docs/frameworks) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
