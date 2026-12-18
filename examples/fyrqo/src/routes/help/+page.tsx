import '@prismora/elements/css/components/button.css'
import { Help } from '../../components/Help.tsx'

export const head = { title: 'Help' }

export default function HelpPage() {
  return (
    <>
      <h1 class="pm-text-2xl" data-animate="slide-up">Help</h1>
      <Help client:load />
    </>
  )
}
