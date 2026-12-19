import '@prismora/elements/css/components/badge.css'
import { Profile } from '../components/Profile.tsx'

export const head = { title: 'Prismora × Fyrqo' }

export default function Home() {
  return (
    <>
      <h1 class="pm-text-2xl">Profile</h1>
      <Profile client:visible />
    </>
  )
}
