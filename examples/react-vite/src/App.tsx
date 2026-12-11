// 2. Components: typed wrappers. Each import registers only its own element, so the bundle holds what you use.
import { Badge, Button, Card, Input, Switch, toast } from '@prismora/elements/react';
import { ThemeController } from '@prismora/elements/theme';
import { useEffect, useState } from 'react';

export function App() {
  const [name, setName] = useState('Ada');
  const [on, setOn] = useState(true);
  const [clicks, setClicks] = useState(0);
  // 3. Light/dark: the controller saves the choice; the inline script in index.html applies it before first paint.
  const [theme] = useState(() => new ThemeController());
  const [dark, setDark] = useState(theme.resolvedMode === 'dark');
  useEffect(() => theme.subscribe(() => setDark(theme.resolvedMode === 'dark')), [theme]);

  return (
    <div className="pm-stack" style={{ minBlockSize: '100dvh' }}>
      <header className="pm-cluster app-bar">
        <strong>Prismora × React</strong>
        <span className="pm-spacer" />
        <Button id="mode" variant="ghost" iconStart={dark ? 'sun' : 'moon'} onClick={() => theme.set({ mode: theme.resolvedMode === 'dark' ? 'light' : 'dark' })}>{dark ? 'Light' : 'Dark'} mode</Button>
      </header>
      <main className="pm-container pm-stack" style={{ maxInlineSize: '32rem', paddingBlock: 'var(--pm-space-8)' }}>
        <h1 className="pm-text-2xl">Profile</h1>
        <Card heading="Your details" description="Typed wrappers, camelCase events (onPmInput, onPmChange).">
          <div className="pm-stack">
            <Input label="Name" value={name} onPmInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <Switch checked={on} onPmChange={(e) => setOn((e.detail as { checked: boolean }).checked)}>Email notifications</Switch>
            <p id="state" className="pm-muted">Hello {name} · notifications {on ? 'on' : 'off'} · clicks {clicks}</p>
          </div>
          <div slot="footer" className="pm-cluster">
            <Badge tone="info">React 19</Badge>
            <span className="pm-spacer" />
            <Button id="btn" onClick={() => { setClicks((c) => c + 1); toast({ title: 'Saved', tone: 'success' }); }}>Save</Button>
          </div>
        </Card>
      </main>
    </div>
  );
}
