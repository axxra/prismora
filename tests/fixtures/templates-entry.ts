/**
 * Entry of the page that tests/template-page.ts builds: the template the address names, with its behaviour, as an app
 * has it. `?state=empty` puts every region into that state, `?data={"wait":1}` replaces entries of its data, and
 * `?still` leaves the behaviour out, as a page is while its own script is on its way. `?twice` starts the behaviour,
 * stops it and starts it again on the same elements, as React does in development.
 */
import '../../packages/elements/src/define';
import { registerIcons } from '../../packages/elements/src/components/icon';
import { patternById } from '../../packages/elements/src/patterns';
import { ICONS } from '../../packages/icons/src/all';

registerIcons(ICONS);
const query = new URLSearchParams(location.search);
const pattern = patternById(query.get('id') ?? '');
const root = document.getElementById('root');
if (!pattern || !root) throw new Error(`No template "${query.get('id')}"`);
if (query.get('mode') === 'dark') document.documentElement.dataset['mode'] = 'dark';
const holder = document.createElement('template');
holder.innerHTML = pattern.html;
// The page a server drew (`drawn` of tests/template-page.ts) has the template in it already.
if (!root.firstElementChild) root.replaceChildren(holder.content);
const start = pattern.behavior as ((root: HTMLElement, data: unknown) => () => void) | undefined;
const data = { ...pattern.data, ...JSON.parse(query.get('data') ?? '{}') };
if (query.has('twice')) start?.(root, data)();
if (!query.has('still')) Object.assign(window, { stop: start?.(root, data) });
const state = query.get('state');
if (state) for (const region of root.querySelectorAll<HTMLElement>('[data-state]')) region.dataset['state'] = state;
document.documentElement.dataset['ready'] = '';
