/** The address of the page when the browser refuses to change it: some hundred changes in ten seconds are too many. */
import { afterAll, beforeEach, expect, jest, test } from 'bun:test'
import { page, replaceState } from '../src/lib/app-state.ts'

const before = { location: globalThis.location, history: globalThis.history }
let address = new URL('https://example.com/generator')
let refuses: 'no' | 'loudly' | 'silently' = 'no'

const put = (name: 'location' | 'history', value: unknown): void => {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}

beforeEach(() => {
  jest.useFakeTimers()
  address = new URL('https://example.com/generator')
  refuses = 'no'
  put('location', {
    get href() {
      return address.href
    },
    get pathname() {
      return address.pathname
    },
  })
  put('history', {
    state: null,
    replaceState(_state: unknown, _title: string, url: string) {
      if (refuses === 'loudly') throw new DOMException('too many calls', 'SecurityError')
      if (refuses === 'no') address = new URL(url, address)
    },
  })
})
afterAll(() => {
  jest.useRealTimers()
  put('location', before.location)
  put('history', before.history)
})

for (const how of ['loudly', 'silently'] as const)
  test(`the last address that was asked for comes later when the browser refuses it ${how}`, () => {
    refuses = how
    replaceState('#t=one')
    replaceState('#t=two')
    expect(address.hash).toBe('')
    jest.advanceTimersByTime(1000)
    refuses = 'no'
    jest.advanceTimersByTime(1000)
    expect(address.hash).toBe('#t=two')
    expect(page.url.pathname).toBe('/generator')
  })

test('another page keeps its own address', () => {
  refuses = 'loudly'
  replaceState('#t=one')
  refuses = 'no'
  address = new URL('https://example.com/docs')
  jest.advanceTimersByTime(5000)
  expect(address.href).toBe('https://example.com/docs')
})
