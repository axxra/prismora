import { staticAdapter } from 'fyrqo/adapters/static'
import { noFlashScript } from '@prismora/elements/theme'
import { defineConfig } from 'fyrqo/config'

export default defineConfig({
  adapter: staticAdapter(),
  // Across both pages, including client navigation and the deferred dialog. 41 → 42: fields keep what was typed before
  // their script arrived, and follow a form's reset, `disabled` and `readonly` (measured: 41.5). 42 → 44: with 0.23.0 of
  // the framework the elements of a layout stay in place from page to page (measured: 43.3). 44 → 46: every state of an
  // element is drawn in one way, also in forced colours and with more contrast (measured: 45.5). 46 → 47: a dialog asks
  // before each close and closes with its page, and what is written on a button for a screen reader reaches the control
  // in it (measured: 46.9). 47 → 47.2: a dialog knows the address that the app writes for it, and is not asked while a
  // router takes a step back (measured: 47.12). 47.2 → 50.3: a field says what is missing when its form is sent, takes
  // its name from the page's own label and reads the digits of every script (measured: 48.7), and with 0.24.0 of the
  // framework a click sends what a page needs and keeps the place of the reader (measured: 50.1).
  // 50.3 → 51: a number setting that gets no number has its start value, a dialog follows an app that closes it in its
  // event, and a double click or a held key counts once (measured: 50.92).
  // 51 → 51.4: the shared sheet of states, by which every control answers the mouse, a press and the focus, also when it
  // is on (measured: 51.31).
  // The styles, 20 → 24: every element has its box before its script has run, as high as the finished one, so a page does
  // not jump (measured: 19.1 before, 23.6 after).
  // 51.4 → 51.8: Fyrqo 0.33.1 keeps the state of a component that starts with a fragment, a `<Show>` or a condition.
  // (Measured: 51.53, and 51.72 when Bun 1.5 packs it.)
  // 51.9 → 52.3: one press of a key does one thing, and `autofocus` works in a dialog, through shadow roots and slots
  // (measured: 52.21).
  // 52.3 → 52.8: Fyrqo 0.42.0 lets a press during an animated page change reach what is under it (measured: 52.37), and the theme
  // does the same for a change of colours (measured: 52.64).
  budgets: { clientJs: 52.8, css: 24.7 },
  css: { split: true, shared: 1 },
  app: {
    lang: 'en',
    navigation: 'client',
    // Applies the saved light/dark and layout choices before first paint.
    head: `<script id="pm-no-flash" data-prismora>${noFlashScript}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
  },
})
