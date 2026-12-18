// 1. Styles, once: tokens + base (foundation), the fonts of the pairing, then your generated theme.
import '@prismora/elements/css/foundation.css'
import '@prismora/fonts/pairing-inter.css'
import '../prismora.theme.css'
import '../app.css'
import type { ParentProps } from 'fyrqo'
import { ModeToggle } from '../components/ModeToggle.tsx'

export default function Layout(props: ParentProps) {
  return (
    <div class="pm-stack" style="min-block-size: 100dvh">
      <header class="pm-cluster app-bar">
        <a href="/">Profile</a>
        <a href="/help">Help</a>
        <span class="pm-spacer" />
        <ModeToggle client:load />
      </header>
      <main class="pm-container pm-stack" style="max-inline-size: 32rem; padding-block: var(--pm-space-8)">
        {props.children}
      </main>
    </div>
  )
}
