'use island'
// 2. Register only the elements this island uses. Fyrqo renders the markup on the server; this island's
// script (loaded with client:visible) upgrades the elements and wires their events.
import '@prismora/elements/button'
import '@prismora/elements/card'
import '@prismora/elements/input'
import '@prismora/elements/switch'
import { toast } from '@prismora/elements/toast'
import type { PmInput, PmSwitch } from '@prismora/elements'
import type { EventDetail } from '@prismora/elements/base'
import { signal } from 'fyrqo'

export function Profile() {
  const name = signal('Fyrqo')
  const on = signal(false)
  const clicks = signal(0)
  return (
    <pm-card heading="Your details" description="Server-rendered elements, one island.">
      <div class="pm-stack">
        <pm-input
          id="name"
          label="Name"
          value="Fyrqo"
          onPm-input={(event: CustomEvent<EventDetail<PmInput, 'pm-input'>>) => (name.value = event.detail.value)}
        />
        <pm-switch
          id="notify"
          onPm-change={(event: CustomEvent<EventDetail<PmSwitch, 'pm-change'>>) => (on.value = event.detail.checked)}
        >
          Email notifications
        </pm-switch>
        <p id="state" class="pm-muted">
          Hello {() => name.value} · notifications {() => (on.value ? 'on' : 'off')} · clicks {() => clicks.value}
        </p>
      </div>
      <div slot="footer" class="pm-cluster">
        <span class="pm-badge" data-tone="secondary">Fyrqo</span>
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
