import { hydrate } from 'svelte';
import Forms from './Forms.svelte';

hydrate(Forms, { target: document.getElementById('root')! });
