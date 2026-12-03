<script setup lang="ts">
import { Badge, Button, Card, Input, Switch, toast } from '@prismora/vue';
import { ref } from 'vue';
const name = ref('Grace');
const on = ref(false);
const clicks = ref(0);
</script>

<template>
  <main style="padding: 2rem; max-width: 480px">
    <Card heading="Vue 3" description="v-model on every form control" surface="glass">
      <Input label="Name" v-model="name" />
      <Switch v-model="on">Notifications</Switch>
      <p id="state">Hello {{ name }} · notifications {{ on ? 'on' : 'off' }} · clicks {{ clicks }}</p>
      <div slot="footer" style="display: flex; gap: 8px">
        <Badge tone="success">Vue</Badge>
        <Button id="btn" @click="clicks++; toast({ title: 'Clicked', tone: 'success' })">Click me</Button>
      </div>
    </Card>
  </main>
</template>
