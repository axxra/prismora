// 1. Styles, once: tokens + base (foundation), the fonts of the pairing, then your generated theme.
import '@prismora/elements/css/foundation.css';
import '@prismora/fonts/pairing-inter.css';
import './prismora.theme.css';
import './app.css';

// 2. Solid uses the custom elements directly. Register only the elements you use (one import each);
//    `import '@prismora/elements/define'` registers all of them if you prefer.
import '@prismora/elements/badge';
import '@prismora/elements/button';
import '@prismora/elements/card';
import '@prismora/elements/input';
import '@prismora/elements/switch';
import { registerIcons } from '@prismora/elements/icon';
import { moon, sun } from '@prismora/icons';
// JSX typings for <pm-*> (props, prop:value, onPm-input …) and the toast helper.
import { toast } from '@prismora/elements/solid';
import { ThemeController } from '@prismora/elements/theme';
import { createSignal, onCleanup } from 'solid-js';
import { render } from 'solid-js/web';

registerIcons([moon, sun]);

function App() {
  const [name, setName] = createSignal('Linus');
  const [on, setOn] = createSignal(false);
  const [clicks, setClicks] = createSignal(0);
  // 3. Light/dark: the controller saves the choice; the inline script in index.html applies it before first paint.
  const theme = new ThemeController();
  const [dark, setDark] = createSignal(theme.resolvedMode === 'dark');
  onCleanup(theme.subscribe(() => setDark(theme.resolvedMode === 'dark')));

  return (
    <div class="pm-stack" style={{ 'min-block-size': '100dvh' }}>
      <header class="pm-cluster app-bar">
        <strong>Prismora × Solid</strong>
        <span class="pm-spacer" />
        <pm-button id="mode" variant="ghost" icon-start={dark() ? 'sun' : 'moon'} onClick={() => theme.set({ mode: theme.resolvedMode === 'dark' ? 'light' : 'dark' })}>{dark() ? 'Light' : 'Dark'} mode</pm-button>
      </header>
      <main class="pm-container pm-stack" style={{ 'max-inline-size': '32rem', 'padding-block': 'var(--pm-space-8)' }}>
        <h1 class="pm-text-2xl">Profile</h1>
        <pm-card heading="Your details" description="Elements with prop: bindings and on: events.">
          <div class="pm-stack">
            <pm-input label="Name" prop:value={name()} onPm-input={(e) => setName((e.target as HTMLInputElement).value)} />
            <pm-switch prop:checked={on()} onPm-change={(e) => setOn((e as CustomEvent<{ checked: boolean }>).detail.checked)}>Email notifications</pm-switch>
            <p id="state" class="pm-muted">Hello {name()} · notifications {on() ? 'on' : 'off'} · clicks {clicks()}</p>
          </div>
          <div slot="footer" class="pm-cluster">
            <pm-badge tone="warning">Solid</pm-badge>
            <span class="pm-spacer" />
            <pm-button id="btn" onClick={() => { setClicks(clicks() + 1); toast({ title: 'Saved', tone: 'success' }); }}>Save</pm-button>
          </div>
        </pm-card>
      </main>
    </div>
  );
}

render(() => <App />, document.getElementById('root')!);
