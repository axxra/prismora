import { ModeToggle } from '../components/ModeToggle.tsx'
import { Profile } from '../components/Profile.tsx'

export const head = { title: 'Prismora × Fyrqo' }

export default function Home() {
  return (
    <div class="pm-stack" style="min-block-size: 100dvh">
      <header class="pm-cluster app-bar">
        <strong>Prismora × Fyrqo</strong>
        <span class="pm-spacer" />
        <ModeToggle client:load />
      </header>
      <main class="pm-container pm-stack" style="max-inline-size: 32rem; padding-block: var(--pm-space-8)">
        <h1 class="pm-text-2xl">Profile</h1>
        {/* Server-rendered HTML; the island below registers the elements and wires their events. */}
        <Profile client:load />
      </main>
    </div>
  )
}
