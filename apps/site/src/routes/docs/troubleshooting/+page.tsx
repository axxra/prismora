import { REPO_URL } from '@prismora/elements/version'
import './TroubleshootingPage.css'
import { Code } from '#lib/components/Code.tsx'

import { createHash } from 'node:crypto'
import { noFlashScript } from '@prismora/elements/theme'

export const loader = () => ({
  hash: `sha256-${createHash('sha256').update(noFlashScript).digest('base64')}`,
})

type PageData = ReturnType<typeof loader>

export default function TroubleshootingPage(props: { data: PageData }) {
  return (
    <><h1 class="s-troubleshooting-page">Troubleshooting and FAQ</h1>
<p class="pm-lead s-troubleshooting-page">Fixes for the problems people hit most often, grouped by where they show up. Run{' '}<code>npx @prismora/cli doctor</code>{' '}first: it checks your packages, theme file, generated CSS and colour contrast.</p>
<nav class="toc s-troubleshooting-page" aria-label="Sections"><a href="#setup">Setup</a>{' '}·{' '}<a href="#ssr">SSR and hydration</a>{' '}·{' '}<a href="#frameworks">Frameworks</a>{' '}·{' '}<a href="#forms">Forms</a>{' '}·{' '}
<a href="#theme">Themes and dark mode</a>{' '}·{' '}<a href="#csp">Content Security Policy</a>{' '}·{' '}<a href="#mobile">Phones</a>{' '}·{' '}
<a href="#bundles">Bundle size</a>{' '}·{' '}<a href="#testing">Testing</a></nav>
<h2 class="s-troubleshooting-page" id="setup">Setup</h2>
<h3 class="s-troubleshooting-page" id="components-render-as-plain-text-or-have-no-styles">Components render as plain text, or have no styles</h3>
<p class="s-troubleshooting-page">Load a <a href="/docs/theming#stylesheets">base stylesheet</a> and the element definitions. With <code>foundation-core.css</code> or <code>core.css</code>, load your complete generated theme too. Wrappers (<code>@prismora/elements/react</code>,{' '}<code>vue</code>,{' '}<code>svelte</code>) register each element when you import it. With raw{' '}<code>&lt;pm-*&gt;</code>{' '}tags, import each element (<code>@prismora/elements/button</code>) or all of them (<code>@prismora/elements/define</code>). Until an element is registered, the browser shows its children as plain content. To hide that briefly on slow connections:</p>
<Code code={`pm-tabs:not(:defined), pm-data-table:not(:defined) { visibility: hidden; }`} />
<h3 class="s-troubleshooting-page" id="a-class-has-no-effect">A pm-… class has no effect</h3>
<p class="s-troubleshooting-page">The foundation has the classes for layout and text. The class of a component, such as{' '}<code>pm-card</code>{' '}or{' '}<code>pm-site-header</code>, needs its sheet:{' '}<code>@prismora/elements/css/components/card.css</code>. Run{' '}<code>npx @prismora/cli doctor</code>: it names each class that no loaded sheet has, and the import to add. Or load every sheet with{' '}<code>@prismora/elements/css</code>.</p>
<h3 class="s-troubleshooting-page" id="icons-are-missing">Icons are missing</h3>
<p class="s-troubleshooting-page">Icons named in attributes (<code>icon-start="moon"</code>,{' '}<code>&lt;pm-icon name="check"&gt;</code>) must be registered once. Register only the ones you use, so the rest are tree-shaken:</p>
<Code code={`import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
registerIcons([check, moon, sun]);

// Your own: SVG content on a 24×24 grid
registerIcons([{ name: 'logo', body: '<path d="M4 12h16"/>' }]);`} />
<h3 class="s-troubleshooting-page" id="fonts-do-not-change">Fonts do not change</h3>
<p class="s-troubleshooting-page">Set{' '}<code>typography.font</code>{' '}in{' '}<code>prismora.theme.ts</code>{' '}and import that pairing's files once:{' '}<code>import '@prismora/fonts/pairing-inter.css'</code>. Without a bundler, the font packages cannot be resolved; use{' '}<code>font: 'system'</code>{' '}or host the font files yourself.</p>
<h3 class="s-troubleshooting-page" id="i-edited-prismora-theme-css-and-my-change-disappeared">I edited prismora.theme.css and my change disappeared</h3>
<p class="s-troubleshooting-page">That file is generated. Edit{' '}<code>prismora.theme.ts</code>{' '}and run{' '}<code>npx @prismora/cli theme build</code>{' '}(the reference apps run it before{' '}<code>dev</code>{' '}and{' '}<code>build</code>). Override individual tokens in your own CSS instead: unlayered CSS always wins over Prismora's layers.</p>
<h3 class="s-troubleshooting-page" id="the-cli-fails-to-read-prismora-theme-ts">The CLI fails to read prismora.theme.ts</h3>
<p class="s-troubleshooting-page">The CLI runs on Node 20 or later and on Bun. Reading a TypeScript config needs Node 22.13 or later (built-in type stripping) or Bun; on older Node, rename it to{' '}<code>prismora.theme.mjs</code>{' '}or use JSON. In a monorepo, run{' '}<code>prismora init</code>{' '}inside the app folder, where its{' '}<code>package.json</code>{' '}is.</p>
<h3 class="s-troubleshooting-page" id="false-in-an-attribute">="false" does not switch an attribute off</h3>
<p class="s-troubleshooting-page">In HTML,{' '}<code>disabled="false"</code>{' '}is on: the attribute is there. Leave it out, or set the property (<code>el.disabled = false</code>). What can be on without standing on the element takes{' '}<code>="false"</code>:{' '}<code>mobile</code>, which an ancestor may switch on,{' '}<code>column-menu</code>{' '}of a data table, which is on from the start, and{' '}<code>mirror</code>{' '}of an icon, which goes by the icon. The page of the element says so. In React, Vue and Svelte,{' '}<code>false</code>{' '}is off for every one.</p>
<h2 class="s-troubleshooting-page" id="ssr">SSR and hydration</h2>
<h3 class="s-troubleshooting-page" id="hydration-warning-about-attributes-on-html">Hydration warning about attributes on &lt;html&gt;</h3>
<p class="s-troubleshooting-page">The no-flash script sets{' '}<code>data-mode</code>{' '}and similar attributes on{' '}<code>&lt;html&gt;</code>{' '}before your framework hydrates. That is intended. In React and Next.js add{' '}<code>suppressHydrationWarning</code>{' '}to{' '}<code>&lt;html&gt;</code>; it affects that element only.</p>
<h3 class="s-troubleshooting-page" id="window-is-not-defined-or-localstorage-is-not-defined">"window is not defined" or "localStorage is not defined"</h3>
<p class="s-troubleshooting-page">Elements register only in the browser, and the wrappers are SSR-safe. Code you write that touches the browser must run there too: create{' '}<code>ThemeController</code>{' '}and call{' '}<code>registerIcons</code>{' '}in{' '}<code>useEffect</code>{' '}(React),{' '}<code>onMounted</code>{' '}or a{' '}<code>.client</code>{' '}plugin (Nuxt),{' '}<code>onMount</code>{' '}(Svelte), or a client{' '}<code>&lt;script&gt;</code>{' '}(Astro).</p>
<h3 class="s-troubleshooting-page" id="the-page-flashes-light-before-turning-dark">The page flashes light before turning dark</h3>
<p class="s-troubleshooting-page">The no-flash script is missing or runs too late. It must be an inline script near the top of{' '}<code>&lt;head&gt;</code>, not a module or deferred script (<code>is:inline</code>{' '}in Astro).{' '}<code>npx @prismora/cli init</code>{' '}adds it for every framework; the{' '}<a href={`${REPO_URL}/tree/main/examples`}>reference apps</a>{' '}show where it goes.</p>
<h2 class="s-troubleshooting-page" id="frameworks">Frameworks</h2>
<h3 class="s-troubleshooting-page" id="react-events-do-nothing-or-table-data-arrives-as-a-string">React: events do nothing, or table data arrives as a string</h3>
<p class="s-troubleshooting-page">Use the wrappers' camelCase event props (<code>onPmChange</code>,{' '}<code>onPmInput</code>), not{' '}<code>onChange</code>. React 18 writes a list on a{' '}<code>&lt;pm-*&gt;</code>{' '}tag as text. The wrappers set it as a property, in React 18.2 and later.</p>
<h3 class="s-troubleshooting-page" id="vue-failed-to-resolve-component-pm">Vue: "Failed to resolve component: pm-…"</h3>
<p class="s-troubleshooting-page">Tell Vue that{' '}<code>pm-</code>{' '}tags are custom elements:{' '}<code>{`vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } } })`}</code>{' '}in Vite, or{' '}<code>vue.compilerOptions.isCustomElement</code>{' '}in{' '}<code>nuxt.config.ts</code>.</p>
<h3 class="s-troubleshooting-page" id="svelte-slot-footer-content-does-not-appear">Svelte: slot="footer" content does not appear</h3>
<p class="s-troubleshooting-page">Svelte 5 does not forward{' '}<code>slot</code>{' '}attributes through components. Pass named slots as snippets:{' '}<code>{'{#snippet footer()}…{/snippet}'}</code>.</p>
<h3 class="s-troubleshooting-page" id="angular-pm-input-is-not-a-known-element-or-no-value-accessor-for-form-control">Angular: "'pm-input' is not a known element" or "No value accessor for form control"</h3>
<p class="s-troubleshooting-page">Add{' '}<code>schemas: [CUSTOM_ELEMENTS_SCHEMA]</code>{' '}(from{' '}<code>@angular/core</code>) to each standalone component that uses{' '}<code>&lt;pm-*&gt;</code>, and{' '}<code>imports: [FormsModule, ...PRISMORA_FORMS]</code>{' '}for{' '}<code>ngModel</code>,{' '}<code>formControl</code>{' '}or{' '}<code>formControlName</code>. Bind non-input attributes with{' '}<code>[attr.icon-start]</code>.</p>
<h3 class="s-troubleshooting-page" id="solid-the-value-does-not-update">Solid: the value does not update</h3>
<p class="s-troubleshooting-page">Attributes set only the initial value. Bind the live property with{' '}<code>prop:value</code>{' '}or{' '}<code>prop:checked</code>, and listen with{' '}<code>onPm-input</code>{' '}or{' '}<code>onPm-change</code>.</p>
<h2 class="s-troubleshooting-page" id="forms">Forms</h2>
<h3 class="s-troubleshooting-page" id="does-a-prismora-input-submit-with-my-form">Does a Prismora input submit with my form?</h3>
<p class="s-troubleshooting-page">Yes. Form controls are form-associated custom elements: they submit with{' '}<code>name</code>, appear in{' '}<code>FormData</code>, take part in{' '}<code>required</code>{' '}and constraint validation, reset with the form, and are disabled by a disabled{' '}<code>&lt;fieldset&gt;</code>. Server validation errors go in the{' '}<code>error</code>{' '}attribute.</p>
<h3 class="s-troubleshooting-page" id="a-choice-is-empty-or-is-not-submitted">A select or another choice is empty, or is not submitted</h3>
<p class="s-troubleshooting-page">No option has its value. A control with a list of options keeps the{' '}<code>value</code>{' '}you set, and shows and submits it while an option has it. So the choice stays when the options come later, are empty for a moment or are loaded again. Compare the value with the options: both are read as text, so{' '}<code>1</code>{' '}is the same as{' '}<code>"1"</code>. If you filter the options of a{' '}<a href="/components/combobox"><code>&lt;pm-combobox&gt;</code></a>{' '}yourself, set{' '}<code>filter="none"</code>.</p>
<h3 class="s-troubleshooting-page" id="how-long-does-an-error-count">How long does an error count?</h3>
<p class="s-troubleshooting-page">An{' '}<code>error</code>{' '}is about the value it was set for. Once the person changes that value, the field no longer stops the form. The property stays as you set it. Set it again, also to the same text, and it counts again.</p>
<p class="s-troubleshooting-page">A message in the page's HTML goes away with the change, so a form from the server works without a script. A message that a script set stays in view until the script takes it back: a framework does not write the same text twice, and a second refusal for the same reason would show nothing. Take your messages back when the form is sent, so that each answer is written anew.</p>
<p class="s-troubleshooting-page">A message that a script sets while the person is filling in the form, such as two passwords that differ, stops the form until the script takes it back. With{' '}<code>&lt;pm-form&gt;</code>{' '}use{' '}<code>setErrors()</code>{' '}for the server's answers: it takes each message back when its field is changed, and all of them when the form is reset or sent again.</p>
<h3 class="s-troubleshooting-page" id="what-is-in-a-field-after-back">What is in a field after Back or a reload?</h3>
<p class="s-troubleshooting-page">What the person left in it, as in a native field: the browser keeps it with the page. A field nobody changed shows what the page holds now. Not kept are a password, a one-time code, a field with{' '}<code>autocomplete="off"</code>, chosen files and a signature. On a page with several forms, give each its own{' '}<code>action</code>: browsers tell the forms apart by it.</p>
<h3 class="s-troubleshooting-page" id="reading-a-value-in-a-plain-script">Reading a value in a plain script</h3>
<p class="s-troubleshooting-page">Wait until the element is defined, then use its properties, exactly like a native input:</p>
<Code code={`await customElements.whenDefined('pm-input');
const email = document.querySelector('pm-input[name=email]');
email.addEventListener('pm-input', () => console.log(email.value));`} />
<h2 class="s-troubleshooting-page" id="theme">Themes and dark mode</h2>
<h3 class="s-troubleshooting-page" id="force-light-or-dark-for-the-whole-app-or-one-section">Force light or dark for the whole app, or one section</h3>
<p class="s-troubleshooting-page"><code>data-mode="dark"</code>{' '}(or{' '}<code>light</code>) on{' '}<code>&lt;html&gt;</code>{' '}fixes the mode; on any element it themes just that subtree. Give a section a background of that mode with <code>class="pm-surface-page"</code>, or your own. Without <code>data-mode</code>, the mode follows the operating system until the user picks one with{' '}<code>ThemeController</code>, which saves the choice.</p>
<h3 class="s-troubleshooting-page" id="a-dark-mode-button-needs-two-clicks">A "Dark mode" button needs two clicks</h3>
<p class="s-troubleshooting-page"><code>toggle()</code>{' '}cycles system → light → dark, which suits a three-way control. For a two-state button, use{' '}<code>flip()</code>, which sets the opposite of what is shown:</p>
<Code code={`button.addEventListener('click', () => theme.flip());`} />
<h3 class="s-troubleshooting-page" id="using-prismora-with-tailwind-css">Using Prismora with Tailwind CSS</h3>
<p class="s-troubleshooting-page">Start your first stylesheet with <code>@layer theme, base, pm, components, utilities;</code> before either import. Load <code>tailwindcss</code> and <code>@prismora/elements/css</code>{' '}and export a Tailwind preset from the{' '}<a href="/generator">generator</a>{' '}(<code>prismora theme export --format tailwind</code>) so utilities such as{' '}<code>bg-accent-soft</code>{' '}use your theme. Prismora styles live in cascade layers, so your utilities win without{' '}<code>!important</code>. If dividers have no space or a list has no lines, this order is missing or comes too late. <a href="/docs/frameworks#tailwind-css-v4">Tailwind CSS v4</a> has more on links, lists and your own rules.</p>
<h3 class="s-troubleshooting-page" id="right-to-left-languages">Right-to-left languages</h3>
<p class="s-troubleshooting-page">Set{' '}<code>dir="rtl"</code>{' '}on{' '}<code>&lt;html&gt;</code>{' '}or any section. Components use logical properties, so padding and drawers mirror automatically. Icons that point along the line (arrows, chevrons, undo, send) turn with it and all others stay: <code>mirror</code> on <code>&lt;pm-icon&gt;</code> turns an icon of your own, <code>mirror="false"</code> keeps one as it is. The keys of a shortcut stay in the order they are pressed, and code is read from left to right: a <code>&lt;pre&gt;</code> with a text that is not code takes a <code>dir</code> of its own.</p>
<h2 class="s-troubleshooting-page" id="csp">Content Security Policy</h2>
<p class="s-troubleshooting-page">The only inline script is the no-flash script. With a strict CSP, allow it by hash (this hash is for the current version and changes when the script changes):</p>
<Code code={`Content-Security-Policy: script-src 'self' '${props.data.hash}'`} label="CSP header" />
<p class="s-troubleshooting-page">Alternatively, add a nonce your server generates per request:{' '}<code>&lt;script nonce="…"&gt;</code>. Component styles load as constructable stylesheets, but some components set inline{' '}<code>style</code>{' '}attributes for sizes and positions, so keep{' '}<code>style-src-attr 'unsafe-inline'</code>{' '}(inline style attributes cannot run code). Shadow roots that your server renders hold their styles in the markup: <a href="/docs/ssr#style-policy">give them a nonce</a>.</p>
<p class="s-troubleshooting-page"><code>&lt;pm-file-upload&gt;</code>{' '}shows and crops the pictures that a person has chosen: it needs{' '}<code>blob:</code>{' '}in{' '}<code>img-src</code>. Videos in{' '}<code>&lt;pm-block-editor&gt;</code>{' '}need{' '}<code>frame-src https://www.youtube-nocookie.com https://player.vimeo.com</code>. A policy with every line: <a href="/docs/cdn#csp">Content Security Policy</a>.</p>
<h3 class="s-troubleshooting-page" id="trusted-types">Trusted Types</h3>
<p class="s-troubleshooting-page">A page with{' '}<code>require-trusted-types-for 'script'</code>{' '}takes HTML in a string only from the policies it names. Name two:{' '}<code>lit-html</code>{' '}draws the elements, and{' '}<code>prismora</code>{' '}is for the text that{' '}<code>&lt;pm-editor&gt;</code>{' '}and{' '}<code>&lt;pm-block-editor&gt;</code>{' '}have cleaned. Without an editor on the page, the first is enough. An editor that misses its policy does not start, and says so in the console.</p>
<Code code={`Content-Security-Policy: require-trusted-types-for 'script'; trusted-types lit-html prismora`} label="CSP header" />
<p class="s-troubleshooting-page">For an icon from{' '}<code>@prismora/icons</code>, use{' '}<code>iconElement()</code>{' '}there: it gives an element, where{' '}<code>icon()</code>{' '}gives markup.</p>
<h2 class="s-troubleshooting-page" id="mobile">Phones: native or web</h2>
<p class="s-troubleshooting-page"><code>mobile</code>{' '}on{' '}<code>&lt;html&gt;</code>{' '}turns on native patterns below 640 px: menus and dialogs become bottom sheets, list items swipe, and{' '}<code>&lt;pm-nav&gt;</code>{' '}becomes a tab bar.{' '}<code>mobile="false"</code>{' '}on any element opts that subtree out. Users can switch with{' '}<code>theme.set({'{'}{' '}mobile: 'web'{' '}{'}'})</code>, which is saved and applied before first paint. See{' '}<a href="/docs/mobile">Mobile</a>.</p>
<h2 class="s-troubleshooting-page" id="bundles">Bundle size</h2>
<p class="s-troubleshooting-page">Import single elements (<code>@prismora/elements/button</code>) or wrapper components. Each brings only its own code and CSS.{' '}<code>@prismora/elements/define</code>{' '}and the standalone build register everything, which is convenient for prototypes and plain HTML. Icons are named exports, so unused ones are dropped too.</p>
<h2 class="s-troubleshooting-page" id="testing">Testing</h2>
<p class="s-troubleshooting-page">Test in a real browser engine (Playwright, Vitest browser mode). jsdom has no{' '}<code>ElementInternals</code>, so form association and validation do not work there. In tests, wait for{' '}<code>customElements.whenDefined(tag)</code>{' '}and the element's{' '}<code>updateComplete</code>{' '}before asserting, and reach inner parts through the element's properties rather than its shadow DOM. A code block far below the window is not drawn yet; its{' '}<code>updateComplete</code>{' '}draws it.</p>
<h2 class="s-troubleshooting-page" id="still-stuck">Still stuck?</h2>
<p class="s-troubleshooting-page">Compare your setup with the{' '}<a href={`${REPO_URL}/tree/main/examples`}>reference app</a>{' '}for your framework, check the{' '}<a href="/docs/frameworks">framework setup</a>, or{' '}<a href={`${REPO_URL}/issues`}>open an issue</a>{' '}with the output of{' '}<code>npx @prismora/cli doctor</code>.</p></>
  )
}
