'use island'
import { onCleanup, signal } from 'fyrqo'

// Keep the native launcher still and available while the dialog module travels.
export function Help() {
  const status = signal('')
  let host: HTMLElement | undefined
  let request = 0
  onCleanup(() => { request++ })
  async function open() {
    if (status.value === 'Loading') return
    const current = ++request
    status.value = 'Loading'
    try {
      const { PmDialog } = await import('@prismora/elements/dialog')
      if (current !== request || !(host instanceof PmDialog)) return
      host.hidden = false
      host.show()
      status.value = ''
    } catch {
      if (current === request) status.value = 'Could not load help. Try again.'
    }
  }
  return (
    <div class="pm-stack">
      <button class="pm-button" type="button" onClick={open}>Open help</button>
      <output>{status.value}</output>
      <pm-dialog heading="Profile help" hidden ref={(el: HTMLElement) => (host = el)}>
        Change your name or notification settings on the profile page.
      </pm-dialog>
    </div>
  )
}
