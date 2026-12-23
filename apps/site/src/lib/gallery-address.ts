/** A gallery's search and filters in its address (`/examples?q=table&cat=Commerce`): Back, a reload and a sent link show the same cards. */
import { batch } from 'fyrqo'
import { afterNavigate, isOpen, writeQuery } from '#lib/app-state.ts'
import { watch } from '#lib/reactive.ts'

interface Filter {
  state: { value: string }
  /** What it is when nothing is chosen: not in the address. */
  none: string
  /** The values there are, where any text will not do. */
  known?: readonly string[]
}

/** Takes the filters of the gallery at `path` from the address when the page starts, and writes them there as they change. A link to the gallery itself, Back and Forward leave the page as it is and change its address: the filters are taken from it again. */
export function keepInAddress(path: string, filters: Record<string, Filter>): void {
  afterNavigate(() => batch(() => {
    if (!isOpen(path)) return
    const given = new URLSearchParams(location.search)
    for (const [name, { state, none, known }] of Object.entries(filters)) {
      const value = given.get(name)
      state.value = value && (known?.includes(value) ?? true) ? value : none
    }
  }))
  watch(() => {
    const query = new URLSearchParams(location.search)
    for (const [name, { state, none }] of Object.entries(filters)) {
      if (state.value === none) query.delete(name)
      else query.set(name, state.value)
    }
    writeQuery(path, query)
  })
}
