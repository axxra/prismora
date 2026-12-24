import { VERSION } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'
import { ScrollRegion } from '#lib/components/ScrollRegion.tsx'

export default function LocalizationPage() {
  const cdn = `https://cdn.jsdelivr.net/npm/@prismora/elements@${VERSION}`
  return <>
    <h1>Component languages and RTL</h1>
    <p class="pm-lead">Set <code>lang</code> for language and <code>dir</code> for direction. Add messages once for the page or only where you need them.</p>
    <h2 id="html">Plain HTML</h2>
    <p>This example keeps the same control on screen while you switch between Arabic and French. Your application owns the text being copied. Prismora supplies the button’s label and confirmation.</p>
    <Code lang="markup" code={`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <title>نسخ</title>
  <link rel="stylesheet" href="${cdn}/css/dist/prismora.css">
</head>
<body>
  <pm-copy-button value="123"></pm-copy-button>
  <button id="switch" lang="fr" dir="ltr">Français</button>
  <script type="module">
    import '${cdn}/dist/prismora.standalone.js'
    window.Prismora.provideMessages(document, {
      ar: { Copy: 'نسخ', Copied: 'تم النسخ' },
      fr: { Copy: 'Copier', Copied: 'Copié' }
    })
    const root = document.documentElement
    const button = document.getElementById('switch')
    button.onclick = () => {
      const french = root.lang === 'ar'
      root.lang = french ? 'fr' : 'ar'
      root.dir = french ? 'ltr' : 'rtl'
      document.title = french ? 'Copier' : 'نسخ'
      button.lang = french ? 'ar' : 'fr'
      button.dir = french ? 'rtl' : 'ltr'
      button.textContent = french ? 'العربية' : 'Français'
    }
  <\/script>
</body>
</html>`} />
    <h2 id="catalogs">Load only your languages</h2>
    <p>For a bundled app, register the elements you use and import only the packs you need. English lives in each control. Arabic and French are separate modules. You can supply a partial catalog for any valid language tag.</p>
    <Code code={`import '@prismora/elements/copy-button'
import '@prismora/elements/select'
import { provideMessages, type Messages } from '@prismora/elements/utils/locale'
import { ar } from '@prismora/elements/utils/ar'
import { fr } from '@prismora/elements/utils/fr'

const de = {
  Copy: 'Kopieren',
  Copied: 'Kopiert',
  'Search {label}': '{label} suchen'
} satisfies Messages

const dispose = provideMessages(document, { ar, fr, de })
const section = document.querySelector('main')
if (section) provideMessages(section, { fr: { Copy: 'Dupliquer' } })
// dispose() removes the document registration when it is no longer needed.`} />
    <p>Install the provider in client startup, before opening dialogs or showing notifications. If you lazy-load a pack, install it before changing the language. Remove old registrations when replacing a catalog. Calling the returned function twice is safe.</p>
    <ol>
      <li>An explicit component label or a component-specific <code>strings</code> override wins. To override one instance, pass that element to <code>provideMessages</code>.</li>
      <li>For formatting and built-in text, an explicit <code>locale</code> on controls that support it wins over the nearest valid <code>lang</code>. The browser’s locale is the last resort. A language tag never sets the writing direction by itself.</li>
      <li>The closest registered scope wins. Within a scope, newer registrations take priority. Each catalog tries the exact tag, its language and script, its base language, then <code>*</code>. A missing key continues to the parent scope, then falls back to English.</li>
    </ol>
    <p>Use complete phrases and keep each named placeholder exactly once for each occurrence in the source. You can reorder placeholders. Invalid tags, duplicate canonical tags, blank messages and changed placeholders throw before anything is installed. Text is never parsed as HTML.</p>
    <h2 id="options">Languages in one list</h2>
    <Code lang="markup" code={`<pm-select label="اللغة" name="locale" mobile>
  <option value="ar" lang="ar" dir="rtl" data-keywords="Arabic">العربية</option>
  <option value="fr-CA" lang="fr-CA" dir="ltr" data-keywords="French Canada">Français (Canada)</option>
</pm-select>`} />
    <p>Keep a stable value for submission. Give each option its own language and direction. The searchable sheet and default combobox search also match tags, values and aliases. With JavaScript options, set <code>lang</code>, <code>dir</code> and <code>keywords</code> on the option. Desktop select uses the browser’s native picker.</p>
    <h2 id="controls">Language, direction and keyboard support</h2>
    <ScrollRegion label="Language and keyboard support">
      <table class="pm-table">
        <thead><tr><th>Control</th><th>Built-in messages</th><th>Direction</th><th>Keyboard</th></tr></thead>
        <tbody>
          <tr><td>Native select</td><td>Required and loading states</td><td>Option and selection language and direction</td><td>Native selection and type-ahead</td></tr>
          <tr><td>Mobile select</td><td>Search, no matches and close</td><td>Sheet follows its scope, options keep their own direction</td><td>Escape closes and returns focus</td></tr>
          <tr><td>Combobox</td><td>Search, loading, errors, retry and removal</td><td>Option and selected text keep their metadata</td><td>Arrows, Enter and Escape</td></tr>
          <tr><td>Copy button and dialog</td><td>Copy, copied and close</td><td>Inherit from the surrounding page</td><td>Enter or Space activates a button. Escape closes a dismissible dialog</td></tr>
          <tr><td>Calendar, date and time</td><td>Navigation, instructions and validation. Dates use the browser’s locale data and the Gregorian calendar. A year of the country’s own calendar can be typed</td><td>Calendar reverses horizontal movement in RTL</td><td>Arrows move, Enter selects</td></tr>
          <tr><td>Form fields, file upload and rating</td><td>Required, rejected and progress messages</td><td>Field labels inherit direction</td><td>Tab reaches the field. Native file selection and rating arrows</td></tr>
          <tr><td>Text and block editors</td><td>Formatting tools, links and commands</td><td>Toolbars inherit direction. User content stays unchanged</td><td>Tab to the toolbar and use arrow keys</td></tr>
          <tr><td>Number and date displays, countdown</td><td>Browser formatting for the active locale. Dates are Gregorian, as in the fields, unless the language tag names a calendar (<code>th-u-ca-buddhist</code>)</td><td>Inherit from the nearest scope</td><td>Read-only text</td></tr>
        </tbody>
      </table>
    </ScrollRegion>
    <p>Translate your own content, item labels, server errors, and supplied strings in the application. The operating system controls the language of native browser prompts. Test long names at narrow widths, both directions, and the keyboard path back to the original control.</p>
    <h2 id="extraction">Extract application text</h2>
    <p>Read <code>@prismora/elements/custom-elements.json</code>. Match a declaration by tag and extract string attributes marked <code>translatable</code>. For example, the dialog’s heading and close label are copy. Keep identifiers, numbers, URLs, field names and submitted values intact. The same flag appears in <code>components.json</code> and on the component reference pages.</p>
    <p>With <a href="https://www.fyrqo.com/docs/i18n">Fyrqo</a>, include the manifest in the existing <code>i18n</code> settings. Add your own text props through <code>attributes</code>. These extra names apply across the app, so use names reserved for display text.</p>
    <Code code={`i18n: {
  locales: ['en', 'fr', 'ar'],
  source: 'en',
  manifests: ['@prismora/elements/custom-elements.json'],
  attributes: ['emptyMessage', 'retryText']
}`} />
    <Code code={`<pm-dialog heading="Upload files" close-label="Close upload" />
<Results emptyMessage="No files yet" retryText="Try again" />`} />
    <p>Run <code>bunx fyrqo i18n extract</code> and review the new messages. Prismora’s manifest covers the dialog attributes. The extra names cover the text passed to the app’s <code>Results</code> component. Keep numeric settings, keys, URLs and identifiers out of that list. Install Prismora’s own component messages separately in browser startup.</p>
    <h2 id="routing">Client navigation</h2>
    <p>Keep the provider on a persistent root. When your router changes languages, update the root’s language and direction together. Mounted controls refresh without replacing their DOM. No router adapter is required.</p>
  </>
}
