import './InstallTabs.css'
import { state, watch, bindTo } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'

export function InstallTabs() {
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
    const isPm = (v: string | null): v is Pm => v !== null && Object.hasOwn(COMMANDS, v);
    watch(() => {
      try { const saved = localStorage.getItem('pm-site-pm'); if (isPm(saved)) pm.value = saved; }
      catch { /* storage blocked: use the default */ }
    });
    const pick = (v: Pm) => { try { localStorage.setItem('pm-site-pm', v); } catch { /* private mode: not saved */ } };
  return (
    <><div class="install s-install-tabs"><Segmented value={bindTo(pm)} options={Object.keys(COMMANDS).filter(isPm)} name="install-pm" label="Package manager" onchange={pick} />
<Code code={COMMANDS[pm.value]} lang="shell" label="Install command" />
<p class="pm-caption">Detects your framework, asks for a brand colour, then adds the packages, theme file and setup code.</p></div></>
  )
}
