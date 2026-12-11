'use client';
// 3. Components: typed wrappers; each import registers only its own element, in the browser.
import { registerIcons } from '@prismora/elements/icon';
import { moon, sun } from '@prismora/icons';
import { Badge, Button, Card, Input, Switch, toast } from '@prismora/elements/react';
import { ThemeController } from '@prismora/elements/theme';
import { useEffect, useState } from 'react';

// Icons used by name (iconStart="moon") are registered once; import only the ones you use.
registerIcons([moon, sun]);

export function Profile() {
  const [name, setName] = useState('Barbara');
  const [on, setOn] = useState(true);
  const [clicks, setClicks] = useState(0);
  // 4. Light/dark: the controller touches localStorage and <html>, so create it after hydration.
  const [theme, setTheme] = useState<ThemeController>();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const t = new ThemeController();
    setTheme(t);
    setDark(t.resolvedMode === 'dark');
    return t.subscribe(() => setDark(t.resolvedMode === 'dark'));
  }, []);

  return (
    <div className="pm-stack" style={{ minBlockSize: '100dvh' }}>
      <header className="pm-cluster app-bar">
        <strong>Prismora × Next.js</strong>
        <span className="pm-spacer" />
        <Button id="mode" variant="ghost" iconStart={dark ? 'sun' : 'moon'} onClick={() => theme?.set({ mode: dark ? 'light' : 'dark' })}>{dark ? 'Light' : 'Dark'} mode</Button>
      </header>
      <main className="pm-container pm-stack" style={{ maxInlineSize: '32rem', paddingBlock: 'var(--pm-space-8)' }}>
        <h1 className="pm-text-2xl">Profile</h1>
        <Card heading="Your details" description="Server-rendered markup, client wrappers for state and events.">
          <div className="pm-stack">
            <Input label="Name" value={name} onPmInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <Switch checked={on} onPmChange={(e) => setOn((e.detail as { checked: boolean }).checked)}>Email notifications</Switch>
            <p id="state" className="pm-muted">Hello {name} · notifications {on ? 'on' : 'off'} · clicks {clicks}</p>
          </div>
          <div slot="footer" className="pm-cluster">
            <Badge tone="info">Next.js</Badge>
            <span className="pm-spacer" />
            <Button id="btn" onClick={() => { setClicks((c) => c + 1); toast({ title: 'Saved', tone: 'success' }); }}>Save</Button>
          </div>
        </Card>
      </main>
    </div>
  );
}
