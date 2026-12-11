<!-- What tests/wrappers.test.ts mounts in a browser: props that change after the first render, and bind:value. -->
<script lang="ts">
  import { App, Checkbox, DataTable, DatePicker, Input } from '../../src/svelte';

  let nav = $state<'bar' | 'drawer'>('drawer');
  let icon = $state<string | undefined>('search');
  let hide = $state(false);
  let sizes = $state([5, 10]);
  let date = $state('2031-03-14');
  let agreed = $state(false);
  (window as unknown as { __set: (name: string, value: never) => void }).__set = (name, value) => {
    if (name === 'nav') nav = value; else if (name === 'icon') icon = value; else if (name === 'hide') hide = value; else if (name === 'sizes') sizes = value;
  };
</script>

<App id="app" mobileNav={nav} maxTabs={4} mobile={false}><main class="pm-app-content">Page</main></App>
<Input id="input" label="Search" iconStart={icon} hideLabel={hide} minlength={2} />
<DatePicker id="date" label="Day" bind:value={date} />
<Checkbox id="agree" bind:checked={agreed}>Agree</Checkbox>
<DataTable id="table" label="Rows" columns={[{ key: 'name', label: 'Name' }]} rows={[{ name: 'Ada' }]} pageSizes={sizes} columnMenu={false} />
<output id="out">{date}|{agreed}</output>
