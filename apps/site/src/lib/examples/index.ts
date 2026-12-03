import Auth from './Auth.svelte';
import Dashboard from './Dashboard.svelte';
import Pricing from './Pricing.svelte';
import Settings from './Settings.svelte';
import Showcase from './Showcase.svelte';

export const EXAMPLES = [
  { id: 'dashboard', label: 'Dashboard', component: Dashboard },
  { id: 'settings', label: 'Settings', component: Settings },
  { id: 'auth', label: 'Sign in', component: Auth },
  { id: 'pricing', label: 'Pricing', component: Pricing },
  { id: 'components', label: 'All components', component: Showcase },
] as const;
export type ExampleId = (typeof EXAMPLES)[number]['id'];
