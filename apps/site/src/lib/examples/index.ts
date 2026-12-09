import { Auth } from './Auth.tsx';
import { Dashboard } from './Dashboard.tsx';
import { Pricing } from './Pricing.tsx';
import { Settings } from './Settings.tsx';
import { Showcase } from './Showcase.tsx';

export const EXAMPLES = [
  { id: 'dashboard', label: 'Dashboard', component: Dashboard },
  { id: 'settings', label: 'Settings', component: Settings },
  { id: 'auth', label: 'Sign in', component: Auth },
  { id: 'pricing', label: 'Pricing', component: Pricing },
  { id: 'components', label: 'All components', component: Showcase },
] as const;
export type ExampleId = (typeof EXAMPLES)[number]['id'];
