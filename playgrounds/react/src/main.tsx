import '@prismora/css/foundation.css';
import { Badge, Button, Card, Input, Switch, toast } from '@prismora/react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  const [name, setName] = useState('Ada');
  const [on, setOn] = useState(true);
  const [clicks, setClicks] = useState(0);
  return (
    <main style={{ padding: '2rem', maxWidth: 480 }}>
      <Card heading="React 19" description="Typed wrappers, camelCase events" surface="gradient">
        <Input label="Name" value={name} onPmInput={(e) => setName((e.target as HTMLInputElement).value)} />
        <Switch checked={on} onPmChange={(e) => setOn((e.detail as { checked: boolean }).checked)}>Notifications</Switch>
        <p id="state">Hello {name} · notifications {on ? 'on' : 'off'} · clicks {clicks}</p>
        <div slot="footer" style={{ display: 'flex', gap: 8 }}>
          <Badge tone="info">React</Badge>
          <Button id="btn" onClick={() => { setClicks((c) => c + 1); toast({ title: 'Clicked', tone: 'success' }); }}>Click me</Button>
        </div>
      </Card>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
