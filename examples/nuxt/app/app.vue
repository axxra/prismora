<script setup lang="ts">
// 4. Components: Vue wrappers with v-model. They render on the server; elements register in the browser only.
import { Badge, Button, Card, Input, Switch, toast } from '@prismora/elements/vue';
import { ThemeController } from '@prismora/elements/theme';

const name = ref('Hedy');
const on = ref(false);
const clicks = ref(0);

// 5. Light/dark: browser-only, so create the controller on mount. The inline head script applies the saved choice
//    before first paint.
const theme = shallowRef<ThemeController>();
const dark = ref(false);
let stop: (() => void) | undefined;
onMounted(() => {
  theme.value = new ThemeController();
  dark.value = theme.value.resolvedMode === 'dark';
  stop = theme.value.subscribe(() => (dark.value = theme.value!.resolvedMode === 'dark'));
});
onBeforeUnmount(() => stop?.());

function save() {
  clicks.value++;
  toast({ title: 'Saved', tone: 'success' });
}
</script>

<template>
  <div class="pm-stack" style="min-block-size: 100dvh">
    <header class="pm-cluster app-bar">
      <strong>Prismora × Nuxt</strong>
      <span class="pm-spacer"></span>
      <Button id="mode" variant="ghost" :icon-start="dark ? 'sun' : 'moon'" @click="theme?.set({ mode: dark ? 'light' : 'dark' })">{{ dark ? 'Light' : 'Dark' }} mode</Button>
    </header>
    <main class="pm-container pm-stack" style="max-inline-size: 32rem; padding-block: var(--pm-space-8)">
      <h1 class="pm-text-2xl">Profile</h1>
      <Card heading="Your details" description="Server-rendered with Nuxt, v-model on every form control.">
        <div class="pm-stack">
          <Input v-model="name" label="Name" />
          <Switch v-model="on">Email notifications</Switch>
          <p id="state" class="pm-muted">Hello {{ name }} · notifications {{ on ? 'on' : 'off' }} · clicks {{ clicks }}</p>
        </div>
        <div slot="footer" class="pm-cluster">
          <Badge tone="success">Nuxt</Badge>
          <span class="pm-spacer"></span>
          <Button id="btn" @click="save">Save</Button>
        </div>
      </Card>
    </main>
  </div>
</template>

<style>
.app-bar { padding: var(--pm-space-3) var(--pm-space-4); border-block-end: 1px solid var(--pm-color-border); }
</style>
