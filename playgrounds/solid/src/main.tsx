import '@prismora/css/foundation.css';
import '@prismora/elements/badge';
import '@prismora/elements/button';
import '@prismora/elements/card';
import '@prismora/elements/input';
import { toast } from '@prismora/solid';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';


function App() {
  const [name, setName] = createSignal('Linus');
  const [clicks, setClicks] = createSignal(0);
  return (
    <main style={{ padding: '2rem', 'max-width': '480px' }}>
      <pm-card heading="Solid" description="Raw tags with typed JSX" surface="neumorphic">
        <pm-input label="Name" prop:value={name()} on:pm-input={(e) => setName((e.target as unknown as { value: string }).value)} />
        <p id="state">Hello {name()} · clicks {clicks()}</p>
        <div slot="footer" style={{ display: 'flex', gap: '8px' }}>
          <pm-badge tone="warning">Solid</pm-badge>
          <pm-button id="btn" onClick={() => { setClicks(clicks() + 1); toast({ title: 'Clicked' }); }}>Click me</pm-button>
        </div>
      </pm-card>
    </main>
  );
}
render(() => <App />, document.getElementById('root')!);
