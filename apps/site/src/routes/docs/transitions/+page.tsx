import './TransitionsPage.css'
import { each, state } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { TRANSITIONS, type TransitionName } from '@prismora/elements/motion'

/** What each choice does. */
const CHOICES: Record<TransitionName, string> = {
  none: 'Appears and goes at once.',
  fade: 'Fades in and out, in place.',
  scale: 'Fades in from --pm-enter-scale smaller, and out the same way; popovers and menus grow from their trigger.',
  'slide-up': 'Fades in rising from --pm-enter-distance below.',
  'slide-down': 'Fades in dropping from --pm-enter-distance above.',
  'slide-start': 'Fades in from the start side (the left, or the right in a right-to-left page).',
  'slide-end': 'Fades in from the end side.',
  expand: 'A region opens to its height; an overlay unfolds from its top edge.',
  custom: 'Nothing moves by itself: the element fires its events and waits for your animation (any library, or element.animate()).',
};
/** Each element's choice when none is given: its role's natural motion. */
const DEFAULTS: [element: string, natural: string][] = [
  ['<pm-dialog>, <pm-command>', 'scale (as a phone sheet: slide-up)'],
  ['<pm-drawer>', 'a slide from its side: slide-start, slide-end, slide-down (top), slide-up (bottom, sheet)'],
  ['<pm-popover>, <pm-menu>, <pm-notification-center>', 'scale, from the trigger'],
  ['<pm-select>, <pm-combobox> (the list)', 'scale, from the field (as a phone sheet: slide-up)'],
  ['<pm-tooltip>', 'fade'],
  ['toast()', 'a slide from the edge the toasts stack at'],
  ['<pm-accordion-item>, <pm-collapsible>, .pm-details', 'expand'],
  ['<pm-banner>', 'fade (as it is dismissed, and back with show())'],
  ['Page changes: viewTransition(), <pm-app>', 'the navigation\'s own: forward slides in, back slides back, tabs fade'],
];
const PROPS: [prop: string, does: string][] = [
  ['--pm-transition-duration', 'How long it takes (the role\'s own duration otherwise), times the duration scale.'],
  ['--pm-transition-easing', 'Its easing curve.'],
  ['--pm-enter-distance', 'How far a slide travels.'],
  ['--pm-enter-scale', 'How small a scale starts.'],
  ['--pm-exit-duration, --pm-exit-easing, --pm-exit-distance, --pm-exit-scale', 'The same for leaving, when it differs from entering.'],
  ['--pm-transition-origin', 'Where a scale grows from. Popovers and menus set it to their trigger as they open.'],
];
const EVENTS: [event: string, when: string][] = [
  ['pm-open-start', 'It is opening. detail: { transition, reduced, waitUntil(promise) }.'],
  ['pm-open-end', 'It is open and its entry has finished.'],
  ['pm-close-start', 'It is closing and still on screen. detail: { transition, reduced, waitUntil(promise) }.'],
  ['pm-close-end', 'Its exit has finished and it is hidden (or removed: a toast).'],
];

export default function TransitionsPage() {
  'use island';
  const choice = state<TransitionName>('scale');
  const t = () => choice.value;
  const showToast = async () => {
    const { toast } = await import('@prismora/elements/toast');
    toast({ title: `A toast: ${t()}`, transition: t() });
  };
  return (
    <><h1 class="s-transitions-page">Transitions</h1>
<p class="pm-lead s-transitions-page">Everything that opens and closes takes a{' '}<code>transition</code>{' '}attribute (and property):{' '}{TRANSITIONS.join(', ')}. Without one it moves as its role does. Plain markup takes{' '}<code>data-transition</code>. Every choice keeps to the{' '}<a href="/docs/motion">motion parameters</a>: where motion is reduced it is a fade at most.</p>
<h2 class="s-transitions-page" id="try">Every choice on every element</h2>
<p class="s-transitions-page">Pick a choice, then open and close each element.</p>
<div class="site-demo-box pm-stack s-transitions-page">
  <Segmented name="transition-choice" label="Transition" value={choice.value} options={TRANSITIONS} onchange={(v) => { choice.value = v; }} />
  <p class="pm-caption">{CHOICES[choice.value]}</p>
  <div class="demos">
    <pm-button commandfor="tr-dialog" command="--open" variant="soft">Dialog</pm-button>
    <pm-dialog id="tr-dialog" heading="A dialog" transition={t()}><p>It opens and closes with the choice above.</p></pm-dialog>
    <pm-button commandfor="tr-drawer" command="--open" variant="soft">Drawer</pm-button>
    <pm-drawer id="tr-drawer" heading="A drawer" transition={t()}><p>It opens and closes with the choice above.</p></pm-drawer>
    <pm-button commandfor="tr-command" command="--toggle" variant="soft">Command palette</pm-button>
    <pm-command id="tr-command" transition={t()}><pm-command-item value="new">New file</pm-command-item><pm-command-item value="open">Open…</pm-command-item></pm-command>
    <button class="pm-button" data-variant="soft" popovertarget="tr-popover">Popover</button>
    <pm-popover id="tr-popover" transition={t()}><p>A popover.</p></pm-popover>
    <button class="pm-button" data-variant="soft" popovertarget="tr-menu" aria-haspopup="menu">Menu</button>
    <pm-menu id="tr-menu" transition={t()}><button role="menuitem">Rename</button><button role="menuitem">Duplicate</button></pm-menu>
    <button class="pm-button" data-variant="soft" id="tr-tip-trigger">Tooltip (hover)</button>
    <pm-tooltip for="tr-tip-trigger" transition={t()}>A tooltip</pm-tooltip>
    <button class="pm-button" data-variant="soft" type="button" onClick={showToast}>Toast</button>
    <pm-notification-center transition={t()} notifications='[{"id":"1","title":"A notification","time":"2026-12-09T09:41:00"}]'></pm-notification-center>
  </div>
  <div class="demos">
    <pm-select label="Select" transition={t()}><option value="a">Alpha</option><option value="b">Beta</option><option value="c">Gamma</option></pm-select>
    <pm-combobox label="Combobox" transition={t()}><option value="a">Alpha</option><option value="b">Beta</option><option value="c">Gamma</option></pm-combobox>
  </div>
  <pm-accordion transition={t()}><pm-accordion-item heading="Accordion item"><p>Opens with the choice above.</p></pm-accordion-item><pm-accordion-item heading="Another"><p>So does this one.</p></pm-accordion-item></pm-accordion>
  <pm-collapsible heading="Collapsible" transition={t()}><p>Opens with the choice above.</p></pm-collapsible>
  <details class="pm-details" data-transition={t()}><summary>Details (plain markup)</summary><p>Opens with the choice above.</p></details>
  <pm-banner id="tr-banner" tone="info" dismissible transition={t()}>A banner: dismiss it, then bring it back.</pm-banner>
  <button class="pm-button" data-variant="soft" data-size="sm" type="button" onClick={() => void [...document.querySelectorAll('pm-banner')].find((b) => b.id === 'tr-banner')?.show()}>Show the banner again</button>
</div>
<h2 class="s-transitions-page" id="choices">The choices</h2>
<table class="pm-table s-transitions-page"><thead><tr><th>Value</th><th>What it does</th></tr></thead>
<tbody>{each(TRANSITIONS, (v) => (<><tr><td><code>{v}</code></td><td>{CHOICES[v]}</td></tr></>))}</tbody></table>
<h2 class="s-transitions-page" id="defaults">Without a choice</h2>
<table class="pm-table s-transitions-page"><thead><tr><th>Element</th><th>Moves as</th></tr></thead>
<tbody>{each(DEFAULTS, ([el, n]) => (<><tr><td><code>{el}</code></td><td>{n}</td></tr></>))}</tbody></table>
<Code code={`<pm-dialog transition="slide-up">…</pm-dialog>
<pm-accordion transition="fade">…</pm-accordion>        <!-- its items, unless one sets its own -->
<pm-toaster transition="scale"></pm-toaster>          <!-- every toast; toast({ transition }) for one -->
<details class="pm-details" data-transition="slide-down">…</details>`} />
<p class="s-transitions-page">The choices are in <code>prismora.css</code> and <code>core.css</code>, and each element that opens and closes carries them. A page that loads <code>foundation.css</code> or <code>foundation-core.css</code> with single component sheets adds <code>components/transition.css</code> for plain markup, and <code>components/helpers.css</code> for <code>.pm-details</code>.</p>
<h2 class="s-transitions-page" id="tuning">Tuning one instance</h2>
<table class="pm-table s-transitions-page"><thead><tr><th>Custom property</th><th>What it sets</th></tr></thead>
<tbody>{each(PROPS, ([p, d]) => (<><tr><td><code>{p}</code></td><td>{d}</td></tr></>))}</tbody></table>
<Code code={`<pm-drawer transition="slide-end" style="--pm-transition-duration: 450ms; --pm-enter-distance: 3rem; --pm-exit-duration: 200ms">…</pm-drawer>`} />
<h2 class="s-transitions-page" id="events">Events</h2>
<p class="s-transitions-page">Each element fires four events, in this order, typed in its event map. A close keeps the element on screen until its exit has finished; a dialog, drawer or command palette gives focus back to its trigger only then.</p>
<table class="pm-table s-transitions-page"><thead><tr><th>Event</th><th>When</th></tr></thead>
<tbody>{each(EVENTS, ([e, w]) => (<><tr><td><code>{e}</code></td><td>{w}</td></tr></>))}</tbody></table>
<h2 class="s-transitions-page" id="custom">Your own animation</h2>
<p class="s-transitions-page">With{' '}<code>custom</code>{' '}the element moves nothing itself: animate it in the start events and hand the promise to{' '}<code>waitUntil</code>. Closing waits for it before the element is hidden.</p>
<Code code={`dialog.transition = 'custom';
dialog.addEventListener('pm-open-start', (e) => {
  const box = dialog.shadowRoot.querySelector('dialog');
  e.detail.waitUntil(box.animate([{ opacity: 0, rotate: '-4deg' }, { opacity: 1, rotate: '0deg' }], 300).finished);
});
dialog.addEventListener('pm-close-start', (e) => {
  const box = dialog.shadowRoot.querySelector('dialog');
  e.detail.waitUntil(box.animate([{ opacity: 1 }, { opacity: 0, scale: 0.9 }], 200).finished);
});`} />
<p class="s-transitions-page">Where motion is reduced,{' '}<code>e.detail.reduced</code>{' '}is true: fade at most, or skip the animation.</p>
<h2 class="s-transitions-page" id="pages">Page changes</h2>
<Code code={`import { viewTransition } from '@prismora/elements/app-transition';
await viewTransition(() => render(next), 'push', { transition: 'fade' });
// custom: animate the view transition's pseudo-elements yourself
await viewTransition(() => render(next), 'push', {
  transition: 'custom',
  animate: (t) => document.documentElement.animate({ opacity: [0, 1] }, { duration: 250, pseudoElement: '::view-transition-new(root)' }).finished,
});`} />
<p class="s-transitions-page"><code>&lt;pm-app transition="…"&gt;</code>{' '}sets the choice for every page change of the app.</p>
<p class="s-transitions-page">A press during the animation counts: it ends the animation, and the click goes to what is under it. The same holds for a router that you follow, and for a change of colours.</p>
<h2 class="s-transitions-page" id="router">Following a router</h2>
<p class="s-transitions-page">A router that runs its own view transitions and fires events when a navigation starts and ends needs no wrapper: <code>followNavigation()</code>{' '}listens to them. While a page change is under way <code>&lt;html&gt;</code>{' '}has <code>data-page-transition</code>{' '}(the next page dissolves in over the old one, so no moment is empty, and what both pages have in the same place stays still) and <code>data-busy</code>{' '}(after a short wait a bar runs along the top edge and main dims, so a quick page shows nothing). Busy ends with the navigation; the transition marker once the browser has finished the animations, however long the theme's durations make them: they are awaited, never read from CSS. Where reduced motion is asked for nothing moves.</p>
<Code code={`import { followNavigation } from '@prismora/elements/app-transition';
// The busy bar (prismora.css and core.css have it):
import '@prismora/elements/css/components/site.css';

const stop = followNavigation({
  start: 'router:start',
  end: ['router:end', 'router:cancel', 'router:error'],
  // only a change of page animates, not of hash or query
  isPageChange: (e) => e instanceof CustomEvent && e.detail.from.pathname !== e.detail.to.pathname,
});`} />
<p class="s-transitions-page">Without the helper, set the attributes yourself: <code>data-busy</code>{' '}on <code>&lt;html&gt;</code>{' '}(a value, <code>data-busy="Still loading…"</code>, is a note in the corner after a long wait), or <code>aria-busy="true"</code>{' '}on main or on a <code>[data-busy-region]</code>{' '}for one region.</p></>
  )
}
