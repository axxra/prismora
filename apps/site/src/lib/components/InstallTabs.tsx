import './InstallTabs.css'
import { lens, state, watch } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'

export function InstallTabs(props: Record<string, any>) {
  'use island';
  /** The start command for each package manager; the choice is remembered for this browser. */
    
    

    const COMMANDS = {
      npm: 'npx @prismora/cli init',
      pnpm: 'pnpm dlx @prismora/cli init',
      yarn: 'yarn dlx @prismora/cli init',
      bun: 'bunx @prismora/cli init',
    } as const;
    type Pm = keyof typeof COMMANDS;
    const pm = state<Pm>('npm');
    watch(() => { const saved = localStorage.getItem('pm-site-pm'); if (saved && saved in COMMANDS) pm.value = saved as Pm; });
    const pick = (v: Pm) => { try { localStorage.setItem('pm-site-pm', v); } catch { /* private mode: not saved */ } };
  return (
    <><div class="install s-install-tabs"><Segmented value={lens(() => pm.value, (v) => (pm.value = v as never))} options={Object.keys(COMMANDS) as Pm[]} name="install-pm" label="Package manager" onchange={pick} />
<Code code={COMMANDS[pm.value]} lang="shell" label="Install command" />
<p class="pm-caption">Detects your framework, asks for a brand colour, then adds the packages, theme file and setup code.</p></div></>
  )
}
