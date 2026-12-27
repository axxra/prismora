import { mount } from 'svelte';
import Models from './Models.svelte';

const target = document.getElementById('root');
if (target) mount(Models, { target });
