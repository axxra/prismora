import '@prismora/elements/css/components/badge.css'
import '@prismora/elements/css/components/card.css'
import { Profile } from '../components/Profile.tsx'

export const head = { title: 'Prismora × Fyrqo' }

export default function Home() {
  return (
    <>
      <h1 class="pm-text-2xl">Profile</h1>
      <section class="pm-card" aria-labelledby="profile-title">
        <header>
          <h2 class="pm-card-title" id="profile-title">Your details</h2>
          <p class="pm-card-description">Server-rendered elements, one island.</p>
        </header>
        <div class="pm-card-body">
          <Profile client:visible />
        </div>
      </section>
    </>
  )
}
