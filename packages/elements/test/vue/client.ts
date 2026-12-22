/** What tests/wrappers.test.ts mounts in a browser: props that change after the first render, and v-model. */
import { createApp, defineComponent, h, ref } from 'vue';
import { App, Checkbox, DataTable, DatePicker, Input, Rating } from '../../src/vue';

const Harness = defineComponent({
  setup() {
    const nav = ref<'bar' | 'drawer'>('drawer');
    const icon = ref<string | undefined>('search');
    const hide = ref(false);
    const sizes = ref([5, 10]);
    const date = ref('2031-03-14');
    const agreed = ref(false);
    (window as unknown as { __set: (name: string, value: never) => void }).__set = (name, value) => {
      if (name === 'nav') nav.value = value; else if (name === 'icon') icon.value = value; else if (name === 'hide') hide.value = value; else if (name === 'sizes') sizes.value = value;
    };
    return () => [
      h(App, { id: 'app', mobileNav: nav.value, maxTabs: 4, mobile: false }, () => h('main', { class: 'pm-app-content' }, 'Page')),
      h(Rating, { id: 'rating', label: 'Rating', ...(icon.value ? { max: 8 } : {}) }),
      h(Input, { id: 'input', label: 'Search', iconStart: icon.value, hideLabel: hide.value, minlength: 2 }),
      h(DatePicker, { id: 'date', label: 'Day', modelValue: date.value, 'onUpdate:modelValue': (v: string) => { date.value = v; } }),
      h(Checkbox, { id: 'agree', modelValue: agreed.value, 'onUpdate:modelValue': (v: boolean) => { agreed.value = v; } }, () => 'Agree'),
      h(DataTable, { id: 'table', label: 'Rows', columns: [{ key: 'name', label: 'Name' }], rows: [{ name: 'Ada' }], pageSizes: sizes.value, columnMenu: false }),
      h('output', { id: 'out' }, `${date.value}|${agreed.value}`),
    ];
  },
});

createApp(Harness).mount('#root');
