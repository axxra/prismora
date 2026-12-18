'use island'
// 3. Light/dark: the controller saves the choice; the script in app.head applies it before first paint.
import '@prismora/elements/button'
import { registerIcons } from '@prismora/elements/icon'
import { moon, sun } from '@prismora/icons'
import { ThemeController } from '@prismora/elements/theme'
import { onMount, signal } from 'fyrqo'

registerIcons([moon, sun])

export function ModeToggle() {
  const dark = signal(false)
  let theme: ThemeController | undefined
  onMount(() => {
    const t = new ThemeController()
    theme = t
    const sync = () => (dark.value = t.resolvedMode === 'dark')
    t.subscribe(sync)
    return () => t.dispose()
  })
  return (
    <pm-button
      id="mode"
      variant="ghost"
      icon-start={() => (dark.value ? 'sun' : 'moon')}
      onClick={() => {
        theme?.set({ mode: dark.value ? 'light' : 'dark' })
      }}
    >
      {() => (dark.value ? 'Light mode' : 'Dark mode')}
    </pm-button>
  )
}
