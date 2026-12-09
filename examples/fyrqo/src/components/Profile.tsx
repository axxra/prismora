'use island'
// 2. Register only the elements this island uses. Fyrqo renders the markup on the server; this island's
// script (loaded with client:load) upgrades the elements and wires their events. Pages without islands ship no JS.
import '@prismora/elements/badge'
import '@prismora/elements/button'
import '@prismora/elements/card'
import '@prismora/elements/input'
import '@prismora/elements/switch'
import { toast } from '@prismora/elements/toast'
import { onMount, signal } from 'fyrqo'

export function Profile() {
  const name = signal('Fyrqo')
  const on = signal(false)
  const clicks = signal(0)
  let card: HTMLElement | undefined
  onMount(() => {
    if (!card) return
    card.addEventListener('pm-input', (e) => (name.value = (e.target as HTMLInputElement).value))
    card.addEventListener('pm-change', (e) => (on.value = (e as CustomEvent<{ checked: boolean }>).detail.checked))
  })
  return (
    <pm-card ref={(el: HTMLElement) => (card = el)} heading="Your details" description="Server-rendered elements, one island.">
      <div class="pm-stack">
        <pm-input id="name" label="Name" value="Fyrqo" />
        <pm-switch id="notify">Email notifications</pm-switch>
        <p id="state" class="pm-muted">
          Hello {() => name.value} · notifications {() => (on.value ? 'on' : 'off')} · clicks {() => clicks.value}
        </p>
      </div>
      <div slot="footer" class="pm-cluster">
        <pm-badge tone="secondary">Fyrqo</pm-badge>
        <span class="pm-spacer" />
        <pm-button
          id="btn"
          onClick={() => {
            clicks.value++
            toast({ title: 'Saved', tone: 'success' })
          }}
        >
          Save
        </pm-button>
      </div>
    </pm-card>
  )
}
