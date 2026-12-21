import './InstallTabs.css'
import { each } from '#lib/reactive.ts'

const commands = Object.entries({
  npm: 'npx @prismora/cli init',
  pnpm: 'pnpm dlx @prismora/cli init',
  yarn: 'yarn dlx @prismora/cli init',
  bun: 'bunx @prismora/cli init',
})

/** One server-rendered block. The element owns variant selection, storage, wrapping and copying. */
export function InstallTabs() {
  return (
    <div class="install s-install-tabs">
      <pm-code-block sync="install" label="Install command" language="shell">
        <div class="pm-code" slot="fallback" aria-hidden="true" inert>
          <div class="pm-code-bar">
            <span class="pm-code-label">Install command</span>
            <span class="pm-code-switch">
              {each(commands, ([name]) => (<button type="button" data-variant={name}>{name}</button>))}
            </span>
            <span class="pm-code-actions"><button type="button" class="pm-code-btn">Wrap</button><button type="button" class="pm-code-btn">Copy</button></span>
          </div>
        </div>
        {each(commands, ([name, command]) => (<pre data-variant={name} aria-label="Install command">{command}</pre>))}
      </pm-code-block>
      <p class="pm-caption">Detects your framework, asks for a brand colour, then adds the packages, theme file and setup code.</p>
    </div>
  )
}
