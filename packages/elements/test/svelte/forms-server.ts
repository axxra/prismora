import { render } from 'svelte/server';
import Booleans from './Booleans.svelte';
import Forms from './Forms.svelte';

export const html = (): string => render(Forms).body;
export const booleansHtml = (): string => render(Booleans, { props: { on: false } }).body;
