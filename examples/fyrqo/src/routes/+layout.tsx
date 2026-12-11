// 1. Styles, once: tokens + base (foundation), the fonts of the pairing, then your generated theme.
import '@prismora/elements/css/foundation.css'
import '@prismora/fonts/pairing-inter.css'
import '../prismora.theme.css'
import '../app.css'
import type { ParentProps } from 'fyrqo'

export default function Layout(props: ParentProps) {
  return <>{props.children}</>
}
