import { REPO_URL } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'

export default function UpgradingPage() {
  return (
    <><h1>Upgrade guide</h1>
<p class="pm-lead">How to move to a new version, and the few things each version asks you to check.</p>
<p>For automated migrations, read <code>MANIFEST.moved</code> from <code>@prismora/elements/manifest</code>. Each former package maps its subpaths to current imports. The root uses <code>.</code> and patterns use <code>*</code>. Older manifests may omit this field.</p>
<h2 id="how">How to upgrade</h2>
<Code code={`npx @prismora/cli update    # every @prismora/* package to the latest version, then your theme CSS is rebuilt
npx @prismora/cli doctor    # one version everywhere, no duplicate copies, styles and elements wired in`} />
<p><code>update</code>{' '}uses your package manager and keeps all packages on one version. Then read the section for the
  version you moved to below, build, and look at your pages once in light and dark. The full list of changes is in
  the{' '}<a href="/docs/changelog">changelog</a>.
</p>
<p>A plain <code>npm update</code>, or a bot that raises versions, leaves your theme CSS as an older version built it. Run <code>npx @prismora/cli theme build</code> after it, so the file has every colour that the new styles use. A theme that you downloaded from the generator is downloaded again. <code>doctor</code> says when the file is out of date.</p>
<h2 id="v0-24">0.23 to 0.24</h2>
<h3 id="v0-24-plain">Plain HTML and one stylesheet per theme</h3>
<p>Nothing to change. A site whose pages are classes alone can load <a href="/docs/theming#without-switches">a smaller base and theme</a>. With several named themes, <code>npx @prismora/cli theme build --split</code> writes <a href="/docs/theming#a-stylesheet-for-each-theme">a stylesheet for each</a>. A <code>{'<input type="range" class="pm-slider">'}</code> of your own shows how far it is set when your page writes <code>--pm-value: 40%</code> on it. Without that it was drawn half full at every value, except in Firefox, and is now drawn without a filled part.</p>
<h2 id="v0-23">0.22 to 0.23</h2>
<h3 id="v0-23-press">Presses count to the last pixel, and an open button stays pressed</h3>
<p>Nothing to change in your pages. Build your theme CSS again with <code>npx @prismora/cli theme build</code>: it has two new tokens, <code>--pm-sf-press-image</code> (a quiet button that is pressed) and <code>--pm-sf-float-solid</code> (what opens from inside a blurred piece). If you moved a menu by hand so that it begins where its button begins, that rule can go.</p>
<h2 id="v0-22">0.21 to 0.22</h2>
<h3 id="v0-22-transitions">A page change does not blink</h3>
<p>With <code>data-page-transition</code> the old page stays until the next one covers it, and what both pages have in the same place stays still. The site sheet names no element for that any more: it set <code>view-transition-name</code> to <code>pm-header</code> and <code>pm-side</code> before. If you have styles for these two names, set the name on the element yourself (<a href="/docs/transitions">transitions</a>).</p>
<h2 id="v0-21">0.20 to 0.21</h2>
<h3 id="v0-21-states">Hover, press and focus look the same everywhere</h3>
<p>Every part that can be pressed now answers to the mouse and to a press in one way, and keeps the round corners of its box. Build your theme CSS again with <code>npx @prismora/cli theme build</code>. Rules of your own that made up for a missing hover or pressed state can go.</p>
<h3 id="v0-21-prose">Texts have a cascade layer of their own</h3>
<p>The rules of <code>.pm-prose</code> are in the layer <code>pm.prose</code>, before <code>pm.recipes</code> and <code>pm.components</code>, so a button or a card in a text keeps its look. If your CSS names the layers of Prismora in an <code>@layer</code> line of its own, add <code>pm.prose</code> there in this place.</p>
<h3 id="v0-21-types">Two types say what the elements do</h3>
<ul><li><code>TreeSelect</code>: <code>values</code> is a list, not a text.</li>
<li><code>Segmented</code> in Vue: <code>update:modelValue</code> gives <code>string | undefined</code>. After a form reset nothing is chosen.</li></ul>
<h2 id="v0-20">0.19 to 0.20</h2>
<h3 id="v0-20-lines">Lines are higher in scripts that need it</h3>
<p>A page or an element with a <code>lang</code> of Arabic, Burmese, Ethiopic, Khmer, Lao, Thai, Tibetan, Urdu or a script of India has a least line height, and no letter spacing. Pages in other languages stay as they were. Build your theme CSS again with <code>npx @prismora/cli theme build</code>, and look at places where you set a height yourself. If you wrote such a rule of your own, it can go; <code>--pm-heading-leading-min</code>, <code>--pm-body-leading-min</code> and <code>--pm-script-tracking</code> change the values (<a href="/docs/typography">typography</a>).</p>
<h3 id="v0-20-values">Values in templates and styles stay values</h3>
<ul><li>In a <code>{'<template data-cell>'}</code> or <code>{'<template data-header>'}</code>, a <code>{'{{field}}'}</code> that is a part of a <code>style</code> is one value. A field with several declarations works when it is the whole style: <code>{'style="{{look}}"'}</code>. In a <code>srcdoc</code> a field fills an attribute or a text, never a tag.</li>
<li>A size that you give an element (<code>height</code>, <code>width</code>, <code>gap</code>, <code>ratio</code>) is one value too. What has a second declaration in it, or an address to load, is left out.</li></ul>
<h3 id="v0-20-cli">The CLI writes inside the project</h3>
<p><code>theme build</code> and <code>add --write</code> stop when <code>prismora.json</code> or a link leads outside the repository or workspace. Name such a file on the command line, with <code>-o</code>, to write it all the same.</p>
<h3 id="v0-20-forms">A form of an answer needs an action</h3>
<p>A form in <code>pm-ai-response</code> whose <code>action</code> is empty is left out. Give each form the name of an action, and handle it in your app.</p>
<h2 id="v0-19">0.18 to 0.19</h2>
<h3 id="v0-19-answers">A form reads the answer of your server</h3>
<p>A <code>fetch</code> whose server answers with an error status is not rejected. Given to <code>event.detail.waitUntil()</code> in <code>pm-submit</code>, such a <code>Response</code> counted as saved. Now <code>pm-form</code> reads its JSON: <code>{'{ "errors": { "email": "Already in use" } }'}</code> goes to the fields it names. Without <code>errors</code> the form says that nothing was saved, and sends <code>pm-error</code> with the <code>Response</code> in <code>detail.error</code>. If your app shows such a failure itself, call <code>preventDefault()</code> on that event. An answer that the page cannot look into (<code>mode: 'no-cors'</code>, <code>redirect: 'manual'</code>) has no status, and counts as saved as before.</p>
<h3 id="v0-19-scroll">A scroll area asks again when its end stays in view</h3>
<p><code>pm-scroll-area</code> sends <code>pm-scroll-end</code> again when there is more content than before and the end is still in view. A page that loads more on this event now fills a tall screen by itself. Leave the event out while a load is on its way, and take the listener away after the last page. Rows of your own that say "loading" or "that did not work" need <code>role="status"</code> or <code>role="alert"</code>, or be a <code>pm-spinner</code>, <code>pm-skeleton</code> or <code>pm-alert</code>: they do not count as content then. Rows that are replaced, or cleared and filled again with as many, are not more content: when a filter gives the area another list, load its first pages yourself.</p>
<h3 id="v0-19-templates">Cell templates put no value into a script</h3>
<p>In a <code>{'<template data-cell>'}</code> of a table, a <code>{'{{field}}'}</code> inside a <code>{'<script>'}</code> stays as it is written. Put the value on an element, in a <code>data-</code> attribute, and read it from there.</p>
<h2 id="v0-18">0.17 to 0.18</h2>
<h3 id="v0-18-react">React: values, handlers and imports</h3>
<ul><li>A field that you give a <code>value</code> (or <code>checked</code>) shows your state again after every <code>onPmInput</code> and <code>onPmChange</code> that you handle, as React's own fields do. With a handler that only reads the event, what a person types is taken back. Store the value in the handler, or write <code>defaultValue</code> or <code>defaultChecked</code> to start the field and leave the rest to it:</li></ul>
<Code lang="js" code={`<Input label="Name" value={name} onPmInput={(e) => setName(e.detail.value)} />
<Input label="Name" defaultValue={user.name} onPmChange={(e) => save(e.detail.value)} />`} />
<ul><li>A wrapper brings its element with it, where it was loaded when the first one was drawn. An import of the element beside the wrapper can go.</li>
<li>In React, Vue and Svelte the handler of a wrapper is called for the events of its own element only. <code>onPmChange</code> on <code>Tabs</code> no longer hears the fields in its panels. Put a handler on each field, or listen on the element that holds them with <code>addEventListener</code>. A check such as <code>e.target === e.currentTarget</code> can go.</li></ul>
<h3 id="v0-18-angular">Angular: a form knows when a field is wrong</h3>
<p>With <code>PRISMORA_FORMS</code> a form is invalid while a field's own value is: a required box that is not ticked, a number over its <code>max</code>, half an address. Before, only Angular's own validators counted, and they look at native fields. <code>control.errors</code> has the reason. A text that you set in <code>error</code> is shown and does not make the form invalid: use a validator for a rule of your own (<a href="/docs/frameworks#angular">Angular</a>).</p>
<h3 id="v0-18-events">Events that ask come before the change</h3>
<ul><li><code>pm-toggle</code> of <code>pm-accordion-item</code>, <code>pm-fab</code>, <code>pm-nav-item</code> and <code>pm-tree-item</code> is sent before the part opens or closes, as it is by <code>pm-collapsible</code>. Read the new state from <code>event.detail</code>, not from the element. <code>preventDefault()</code> now keeps it as it is, where it did nothing before.</li>
<li>Only an event that waits for an answer has <code>cancelable: true</code>. On the others <code>preventDefault()</code> did nothing before either. The page of each element names those that can be stopped.</li>
<li><code>pm-load</code> and <code>pm-error</code> of <code>pm-image</code> stay on the picture, as those of an <code>{'<img>'}</code> do. Listen on the picture itself, or with <code>{'{ capture: true }'}</code> on what holds it.</li></ul>
<h3 id="v0-18-select">A select without a choice sends nothing</h3>
<p>A <code>pm-select</code> that shows its <code>placeholder</code>, or a prompt that cannot be chosen (<code>{'<option value="" disabled selected>'}</code>), is left out of the form data, as a native select is. It sent an empty value before, so <code>formData.get('plan')</code> is now <code>null</code> where it was <code>''</code>: write <code>formData.get('plan') ?? ''</code>, or check with <code>!formData.get('plan')</code>, which reads both. If your server needs the name to be there, make the prompt an option that can be chosen: <code>{'<option value="">None</option>'}</code>.</p>
<h3 id="v0-18-layers">Dialogs close when the address is another page's</h3>
<p>In an app whose page stays while its router changes the address, an open <code>pm-dialog</code>, <code>pm-drawer</code> or <code>pm-command</code> closes when the address becomes that of another page. It asks first, as it does for Esc: <code>pm-request-close</code> has the reason <code>navigation</code>, and <code>preventDefault()</code> keeps it open. A change after the <code>?</code> or to a place on the page leaves it open.</p>
<p>A dialog that has an address of its own needs nothing for that. The address may be there before the dialog opens, or your app writes it with the opening or soon after, before anybody has pressed something in the dialog. Going back from it, or on to another page, closes the dialog. If your app goes back in <code>pm-close</code>, let it do so only while the address is still the dialog's. Set <code>keep-open</code> on a dialog that stays while the address goes from page to page, such as one with a path for each of its steps:</p>
<Code code={`<pm-dialog heading="New project" keep-open>…</pm-dialog>`} />
<h3 id="v0-18-cards">The heading of a card is a heading</h3>
<p>The <code>heading</code> of a <code>pm-card</code> is a heading of level 2 for a screen reader. Set <code>heading-level</code> where the card stands under another level. In a list of cards, where each one is an item and not a section, set <code>heading-level="0"</code>.</p>
<h3 id="v0-18-arrows">Arrows on right-to-left pages</h3>
<p>Where the text runs from right to left, a <code>pm-icon</code> that points along the line is mirrored: arrows and chevrons to the left and right, undo, reply, send, sign in and out. Take out a rule of your own that turned them. <code>mirror="false"</code> keeps one as it is drawn, such as the arrow of a compass, and <code>mirror</code> turns an icon of your own.</p>
<h3 id="v0-18-code">Code on right-to-left pages</h3>
<p>Code is read from left to right on every page: code blocks, the code in both editors and in answers, and the <code>{'<code>'}</code> and <code>{'<pre>'}</code> of your own pages. A <code>{'<pre>'}</code> that holds a text and not code, such as a poem, needs a <code>dir</code> of its own: <code>dir="rtl"</code> or <code>dir="auto"</code>.</p>
<h3 id="v0-18-pictures">Pictures that cannot be cropped</h3>
<p>With <code>crop</code>, a <code>pm-file-upload</code> refuses a picture that the browser cannot open. It came in uncropped before. The person reads why under the field, and <code>pm-reject</code> says <code>unreadable</code>. If your page has a Content-Security-Policy, its <code>img-src</code> needs <code>blob:</code> for the crop step (<a href="/docs/troubleshooting#csp">policy</a>). Your own language pack can translate the new message <code>{'{name}: this picture cannot be opened'}</code>.</p>
<h3 id="v0-18-dates">Dates, times and countdowns</h3>
<ul><li>Every date that an element or <code>formatDate</code> writes has the Gregorian year, on Thai and Persian pages too. There a table and <code>pm-relative-time</code> had the year of the country's own calendar beside a date field with the Gregorian one. In a table, <code>pm-relative-time</code>, the notification centre and <code>formatDate</code>, a language tag that names a calendar gives that one (<code>th-u-ca-buddhist</code>), and so does <code>{"formatDate(day, 'medium', 'th', false, { calendar: 'buddhist' })"}</code>. The date fields, the calendar and the scheduler write the Gregorian year whatever the tag names. What a person types into a date field may have either year.</li>
<li>A <code>pm-countdown</code> to a date without a time (<code>to="2027-01-01"</code>) ends when that day begins where the reader is, as every other element reads such a date. It ended at midnight in Greenwich. For one moment everywhere add a time and a zone: <code>2027-01-01T00:00:00Z</code>.</li>
<li>A <code>pm-time-picker</code> shows a value that is no time, such as <code>25:00</code>, and the form is invalid until it is corrected. It looked empty before, and was sent. <code>14:30:00</code>, as a database writes a time, is read.</li>
<li>"Yesterday" in a <code>pm-relative-time</code> and in <code>formatRelative</code> is the day before, not the last 24 to 48 hours, and a date without a time can be "today".</li></ul>
<h3 id="v0-18-enter">Enter in a form without a submit button</h3>
<p>Enter in a field sends its form as HTML has it: through the submit button, or without one where there is a single field to type in, such as a search. A form with two or more of them and no submit button was sent too, and is not any more. Give the button that saves <code>type="submit"</code>. One that stands outside the form, as in the footer of a dialog, also takes <code>form</code> with the <code>id</code> of the form. Seven page templates have such a dialog: billing, calendar, careers, inbox, product, profile and wallet. If you copied one, give its form an <code>id</code> and its button <code>type="submit"</code> and <code>form</code>, and take out the button's <code>data-action</code>, or it saves twice.</p>
<h3 id="v0-18-saves">A save that fails is said</h3>
<p>When a promise that you give to <code>event.detail.waitUntil()</code> in <code>pm-submit</code> is rejected without <code>errors</code>, <code>pm-form</code> says at the top of the form that nothing was saved, and the reason goes to the page's error reports. Before, the button only stopped being busy. If your app says it already, call <code>preventDefault()</code> on the new event <code>pm-error</code>, whose <code>detail.error</code> is the reason. A save that your app called off itself (an <code>AbortError</code>) is not a failed one. Your own language pack can translate the new message <code>Your changes were not saved. Try again.</code></p>
<h3 id="v0-18-loader">A data table asks its loader when the question changes</h3>
<p>A <code>loader</code> written inline is a new function each time that a framework draws your page. A <code>pm-data-table</code> no longer loads again for it. It loads when the search, the filters, the sort order or the page changes, when you set another function, and when you call <code>reload()</code>. Call that where the same function has to answer with other data, because a value changed that it only reads from around it:</p>
<Code lang="js" code={`table.loader = (query) => loadOrders(customerId, query);
table.reload();      // customerId is another one now`} />
<p>In a framework call it when the page is drawn with the new value: in React from an effect that depends on it.</p>
<h3 id="v0-18-notice">Changes you may notice</h3>
<ul><li>Every element holds its place before its script has run, from its own attributes: a field, a chart, a split view, a closed accordion. A height that you set for the time before, on <code>:not(:defined)</code>, can go. The page's stylesheet is about 5 KB larger for it (gzip): a build that stops at a size may need a higher limit. The foundation, a font and a theme are now 22 KB (brotli), 4.5 more than before.</li>
<li><code>pm-change</code> of <code>pm-input</code> and <code>pm-textarea</code> has <code>{'{ value }'}</code> in its <code>detail</code>, as every field has. It was the browser's own event: write <code>event.detail.value</code> where you read <code>event.detail.target.value</code>. After Enter it comes before the form is sent.</li>
<li>A <code>pm-textarea</code> is as high as its <code>rows</code> when it is empty, and stops growing at <code>max-rows</code>. In browsers that grow a field with its text, every one was four lines high before. Take <code>rows</code> out where that was right.</li>
<li>Sending a plain <code>form</code> marks every field that is wrong, as native fields are marked. <code>form.checkValidity()</code> only asks: a rating, a toggle group and a file upload showed their message for it. Where a script should show the messages, call <code>form.reportValidity()</code>.</li>
<li><code>pm-inline-edit</code> tells <code>pm-cancel</code> whenever editing ends without a new value, also when the text was left as it was. Before, it told nothing then.</li>
<li>A press on the track of a <code>pm-range-slider</code> moves the nearer thumb there, as on a <code>pm-slider</code>.</li>
<li>The filled part of a slider, a meter and a progress bar stands out from its track on every surface, by 3:1. With a bright brand colour it is a little darker in light mode for that, and dots that show a status have the same colour. A theme file that the generator or the CLI wrote gets it when you write it again.</li>
<li>A long word breaks inside its element instead of widening the page: in a button, a badge, the heading of a card, an empty state.</li>
<li>The row of a menu or a list that the arrow keys are on has the focus ring. The row under the mouse keeps its fill.</li>
<li>A <code>pm-nav-item</code> without an <code>href</code> is a button, for "Log out": the keyboard gets to it, and its <code>click</code> comes from there, too. In a style of your own for its <code>link</code> part, do not count on an <code>{'<a>'}</code>.</li>
<li>In <code>pm-app</code> the open drawer has the focus, and the page behind it waits (<code>inert</code>), as it does behind a detail pane that fills a phone. The page has the room of the bar as its <code>scroll-padding</code> (<code>--pm-app-bar-height</code>): a <code>scroll-margin-top</code> that you gave your headings for it can go.</li>
<li><code>pm-tabs</code> stays on the open tab when others come or go, and says its new number with <code>pm-change</code> when a person closed one. A field that a form finds missing in a closed tab opens it.</li>
<li>A card of <code>pm-kanban</code> has a button in its corner, and a row of <code>pm-list</code> with swipe actions a "…" button at its end. They do with a press what a drag or a swipe does. If your row has a menu of its own for the same actions, hide the button with <code>{'pm-list-item::part(more) { display: none; }'}</code>.</li>
<li>A press without a drag does something in two more places. On the bar of a <code>pm-splitter</code> it moves the bar to its least, to its greatest and back. On a <code>data-handle</code> of <code>pm-sortable</code> it picks the row up, and the next press puts it down.</li>
<li><code>columns</code> of <code>pm-description-list</code> is the most there are: a list in a narrow place has fewer. In a column under 24rem, as on a phone or in a side panel, a label stands above its value.</li>
<li>A number filter of <code>pm-data-table</code> is read as the cells show the numbers: <code>20%..30%</code>, <code>$1,200</code>. In <code>filters</code>, in <code>state</code> and in the query for your server it is a plain number in the unit of your data: <code>0.2..0.3</code>, <code>1200</code>. A server that read the typed text gets these numbers now. The views that <code>persist</code> saved go on working. If your app saved the filters itself, store the plain number instead of the typed text: <code>1.000</code> is one, also on a German page. A <code>filterFn</code> gets what was typed, as before.</li>
<li><code>pm-end-reached</code> of <code>pm-data-table</code> with a <code>max-height</code> and <code>pm-end</code> of <code>pm-virtual-list</code> come without a scroll too, when the rows do not fill the box: the first page may be shorter than a tall screen. Do not load more when you know that there are no more.</li>
<li>The text of a CSV file opens as text in a spreadsheet of every language: <code>=</code>, <code>+</code>, <code>-</code> or <code>@</code> gets an apostrophe before it also after a semicolon, a tab or a line break inside a cell. If another program reads the file and needs the text as it is, call <code>preventDefault()</code> on <code>pm-export</code> and write the file from <code>event.detail.rows</code>.</li>
<li>In <code>pm-data-table</code> the edge that a column is resized by is no stop for the Tab key where the column has its menu: that makes it wider and narrower.</li>
<li>A <code>lazy</code> item of <code>pm-tree</code> that is ticked before it was opened stands in <code>values</code>. When its children come, they are ticked and stand there instead.</li>
<li>Each value on the axis of a chart has a label of its own, with as many digits as that takes (12.52K between 12.5K and 12.54K), and a small number is no longer shown as 0. Labels that have no room beside each other are left out. A <code>type</code> that does not exist draws bars, and the console names it.</li>
<li>A <code>pm-typewriter</code> that goes on without end has a Pause button, which is seen when it has the keyboard focus. It is one more stop for the Tab key.</li>
<li>A page in React is drawn once, with its elements finished. <code>shadowRenderer</code> of <code>@prismora/elements/ssr</code> takes the <code>nonce</code> of a response, so that elements from a server have their styles under a strict policy at once (<a href="/docs/ssr">Server rendering</a>).</li></ul>
<h2 id="v0-17">0.16 to 0.17</h2>
<h3 id="v0-17-look">One look for every element</h3>
<p>Every element now takes its corners, its colours under the mouse and its sizes from the same few rules, so some of them look a little different. Look at your pages once. Check these points:</p>
<ul><li>Corners are round in every browser. In Chrome and Edge, buttons, fields, cards and dialogs had corners of another shape (a squircle). To have that shape again, on every corner, set <code>--pm-corner-shape: squircle</code> on <code>:root</code>. The older <code>--pm-corner-control</code> still works for buttons and fields in this version. A theme CSS file that the CLI wrote before has it, so write the file again: <code>npx @prismora/cli theme build</code>. With round corners a checkbox looked like a radio: a box to tick has the corner of a chip, but at most 30 % of its side now.</li>
<li>Tabs with <code>variant="pills"</code> are raised pills in a well, as in a segmented control, and as high (40 px, before 48).</li>
<li>A menu, a field or a calendar that opens from a toolbar or a menu bar has the corners it has anywhere else. Before, they were half as round there.</li>
<li>Every element answers the mouse and a press in one of a few ways (<a href="/docs/surfaces#states">States</a>). Some did not answer at all: the arrows and dots of a carousel, the heading of <code>pm-collapsible</code>, sliders and switches, the fields of a data table, the text box of <code>pm-composer</code>. A soft neutral button hardly did on <code>glass</code> and <code>neumorphic</code>. The drop zone of <code>pm-file-upload</code> is grey under the mouse, and has its tone only while a file is held over it. A <code>{'<button>'}</code> of your page with a class of ours has the hand, and gives a little when it is pressed.</li>
<li>What is off is at 55 % on every element, <code>pm-rating</code>, <code>pm-inline-edit</code>, <code>pm-transfer</code> and <code>pm-block-editor</code> too, and shows the "not allowed" cursor. What can only be read has the grey ground of a read-only <code>pm-input</code>: selects, pickers, the drop zone, the editors and the signature.</li>
<li>In <code>pm-cascader</code>, <code>pm-tree-select</code> and <code>pm-transfer</code> the row under the mouse is the active one, as in a select. The arrow keys go on from it.</li>
<li>One <code>size</code> is one height, one size of text and one of icons on every control (<a href="/docs/tokens#control-height">Control height</a>). <code>pm-segmented</code> and <code>pm-theme-switch</code> had the text size of the page around them, and are as small as a button of their size now. What stands in a field follows the field: its buttons, its prefix and suffix, the colour swatch, the dial code. On a touch screen a phone zooms in on a field whose text is under 16 px, so the text in <code>pm-composer</code>, <code>pm-editor</code> and a <code>pm-select</code> of size <code>xs</code> is 16 px there too, as in every field. A magnifier has as much room before it as after it in <code>pm-filter-bar</code>, <code>pm-nav-filter</code>, the search of a <code>pm-data-table</code> and <code>.pm-search-trigger</code>, as an icon in <code>pm-input</code> has. The room beside a field's text follows <code>--pm-density</code> at every size. A button with <code>variant="link"</code> begins where the text around it begins, also when it is small or large. In a line of text every other control is in the middle of the line: a <code>pm-rating</code>, and a toggle or a <code>.pm-button</code> with only an icon, stood up to 9 px too high. In a row that centres its parts a <code>pm-switch</code> stood 3 px too high and a <code>pm-checkbox</code> up to 2 px too low; both are in the middle now, and a line of the page high at least.</li>
<li>A select that shows its placeholder is as quiet as an empty text field.</li>
<li>The thumb of <code>pm-slider</code> and <code>pm-range-slider</code> is as large as a checkbox of the same <code>size</code>, and has one shape at every size. <code>--pm-slider-thumb</code> (1.125rem) sets it for both. The groove of a range slider runs to the edges of its field. The steps still to go of a <code>pm-meter</code> with <code>segments</code> are as dark as the track of one without, and the <code>strength</code> of a password has the ground and the colours of a meter. The value above a bar goes under its label where there is no room for both, and is not broken. Both are 24 px high, and higher on a touch screen, so a slider takes 6 px more room than before. A <code>pm-meter</code> has the ground of <code>pm-progress</code>, and both have the name and the value of a slider.</li>
<li>Whatever opens a list, its rows are the same: a select and a combobox side by side, a cascader, a tree select, the countries of a phone number, a transfer list and a menu have rows of one height with small text, and a tick before the chosen one, which is no longer bold or in the accent colour. In a <code>pm-select</code> the option under the mouse is the active one, as in the others. An app that styles <code>.pm-select option</code> for this look can take its rules away.</li>
<li>Icons are drawn in every element. Some were characters of the page's font: the icons and crosses of alerts, banners, tags and images, the arrows of <code>pm-transfer</code> and <code>pm-scheduler</code>. The titles of alerts under each other start at one place now, the buttons of an alert are a row with a gap between them, and a neutral alert or toast has the icon of <code>info</code>. An icon of your own (the <code>icon</code> attribute or slot, or <code>PmAlert.icons</code>) stays. Every icon has lines as wide as <code>--pm-icon-stroke</code> says, and the arrows of a column that can be sorted, which were missing in <code>pm-table</code> and <code>pm-data-table</code>, are there again.</li>
<li>What opens a list or a part has one arrow, which turns while it is open, in Safari and on a phone too. A <code>&lt;select class="pm-select"&gt;</code> on a page with an editor had none in Firefox. A field has the line of a field with the focus as long as it is open. <code>pm-select</code>, <code>pm-color-picker</code> and <code>pm-phone-input</code> had a plain one. Right to left, the arrows of <code>pm-calendar</code>, <code>pm-pagination</code>, <code>pm-tabs</code>, trees and submenus point the right way.</li>
<li>The focus has one ring, and all of it is seen. It was cut off or half covered on a table, a scheduler, a card in <code>pm-kanban</code>, a row in <code>pm-virtual-list</code>, a <code>pm-scroll-area</code> and the number of a <code>pm-phone-input</code>, and drawn twice on a segment, a toggle, a tree item, a choice in a card and a button in an editor. The ring of a <code>pm-slider</code> is round its thumb, as in a range slider. In a row of tabs, the bar under the chosen tab stands on the line of the row and is as thick as the theme says. The line cut half of it off.</li>
<li>In a table, a row has one colour from edge to edge: striped, under the mouse or chosen, over frozen columns too. Stripes are a trace of the text's colour, so they are seen in light and dark on every surface. A badge column has the colours of its tones. The head of a column at the end or in the middle (<code>align</code>, and every column of numbers) stands over its values: the sort arrow and the column menu are before a label at the end. A column of a <code>pm-data-table</code> is up to 32 px narrower: the room behind its label is for the arrow and the menu together. Where there is no other room, the menu takes the place of the faint arrow while a person points at the head.</li>
<li>What is empty has one look, a small quiet line in the middle, and one of two texts: "No results" after a search or a filter, "Nothing here" otherwise. A <code>pm-table</code> does not know why it has no rows: set <code>empty-text="No results"</code> where your page searches or filters them. An <code>empty-text</code> of your own stays. Your own language pack can translate the new message <code>Nothing here</code>. Until 0.18 a pack without it says what it has for <code>Nothing to show</code> or <code>No results</code>.</li>
<li>Whatever is filled with a solid colour is filled as a button is. On <code>gradient</code> and <code>glass</code> it has the button's sheen, without a line at its edge: tags, badges, steps, ticked boxes, switches, the chosen day or page, and the filled part of sliders and bars. Alerts, banners, own chat messages and counts stay plain, for the text on them. On <code>neumorphic</code> a ticked box, a switch that is on and a slider keep their whole colour. For a part of your own: <code>background: var(--pm-sf-solid-image), var(--pm-tone-solid)</code>.</li>
<li>The error under a <code>pm-checkbox</code> and a <code>pm-switch</code> is small and red and has its icon, on a line of its own, as under every field. A drop zone, radios, a switch and the country button of a phone number have the red line of a field that is wrong too.</li>
<li>A sentence with a link or a bold word in it stays one sentence in a <code>pm-card</code>, a <code>pm-list-item</code>, a step of <code>pm-wizard</code> and under a <code>pm-meter</code>. Before, each part of it stood on a line of its own. Blocks, buttons and fields stand below each other as they did.</li>
<li>The count of a <code>pm-indicator</code> on an avatar leaves the letters free, and is smaller on a small avatar. A dot is a circle, whatever corners your theme has. A <code>pm-skeleton</code> in a column is as high as its lines.</li></ul>
<h3 id="v0-17-options">A choice is kept when the options change</h3>
<p>One rule now holds for every control with a list of options: <code>pm-select</code>, <code>pm-radio-group</code>, <code>pm-checkbox-group</code>, <code>pm-segmented</code>, <code>pm-toggle-group</code>, <code>pm-combobox</code>, <code>pm-cascader</code>, <code>pm-tree-select</code> and <code>pm-transfer</code>. The value stays as you or the person set it. It is shown and submitted while an option has it. While no option has it, the field is empty, submits nothing, and is missing when <code>required</code>. Most apps need no change. Check these points:</p>
<ul><li>You replace the options of a select or a segmented control that has a value. It went to the first new option by itself. It now stays empty. Set the value when you set the options:</li></ul>
<Code code={`plan.options = yearlyPlans;
plan.value = yearlyPlans[0].value;`} />
<ul><li>You read <code>value</code> or <code>values</code> after the options changed. It can hold a value that no option has now. The form's data holds only what is offered.</li>
<li>You filter the options of a <code>pm-combobox</code> yourself, on <code>pm-search</code>. Set <code>filter="none"</code>. The choice then stays on screen and in the form when your matches do not have it.</li>
<li>In a <code>required</code> select an option with an empty value is no answer, wherever it is in the list. Before, only the first option was refused. Give such an option a value, such as <code>none</code>, if it is one.</li></ul>
<h3 id="v0-17-selection">A data table keeps the selection while rows are away</h3>
<p><code>selected</code> of <code>pm-data-table</code> can now hold keys whose row is not in <code>rows</code>. They stay while a refresh has no rows yet, and when you set them before the first rows arrive. The table drops a key, and fires <code>pm-selection-change</code>, when a whole list arrives without a row that it had. Its own count and export use the rows it has. Do the same where your code counts the selection or acts on it:</p>
<Code code={`const picked = table.rows.filter((row) => table.selected.has(String(row.id)));
bulkBar.count = picked.length;      // not table.selected.size
await remove(picked);               // not [...table.selected]`} />
<p>With <code>manual</code>, <code>loader</code> or <code>src</code>, <code>detail.rows</code> of <code>pm-selection-change</code> has the selected rows of every page the table has shown.</p>
<h3 id="v0-17-tables">More to check in tables and lists</h3>
<ul><li>Each row of a <code>pm-table</code> with <code>row-clickable</code> is a Tab stop now, and Enter or Space opens it. A link or a button that you added to the rows only for the keyboard can go.</li>
<li>The total row of a server's page says "Total of this page". Send <code>aggregates</code> with <code>rows</code> and <code>total</code> to show the totals of all rows.</li>
<li>Your own language pack can translate new messages: <code>{'{n} not shown'}</code> and <code>Total of this page</code> in tables, <code>{'Results: {count}'}</code>, <code>navigate</code>, <code>select</code> and <code>close</code> in the command palette, and <code>slide</code> in the carousel.</li>
<li>The page now scrolls on over a scroll area, a virtual list or a chat that has nothing more to scroll. To hold the page still over one of them, set <code>overscroll-behavior: contain</code> on its <code>::part(base)</code>.</li></ul>
<h3 id="v0-17-block-editor">The block editor keeps more of a document</h3>
<p>Documents that you saved before look the same, and most apps with a <code>pm-block-editor</code> need no change. Check these points:</p>
<ul><li>Your server cleans the HTML before it stores or shows it. A numbered list now keeps its first number, and a table its joined rows. Allow <code>start</code> on <code>ol</code>, and <code>rowspan</code> on <code>th</code> and <code>td</code>.</li>
<li>You draw a page from <code>blocks</code>. A block can have new fields: <code>start</code> of a numbered list, <code>align</code> of an item, <code>href</code> of a picture, <code>alt</code> of a video, <code>head</code> and <code>cells</code> of a table. A row of a table with joined cells has fewer entries in <code>rows</code>. Its <code>cells</code> say how many rows and columns each one covers.</li>
<li>You save on <code>pm-change</code>. It fires once, when the person leaves the editor. Before, it also fired on the way from the text to the toolbar. To save while the person writes, use <code>pm-input</code>.</li>
<li>Your own language pack can translate two new messages: <code>Caption…</code> and <code>{'{keys} opens the options of the block. Escape, then Tab, leaves the editor.'}</code>.</li></ul>
<h3 id="v0-17-code-blocks">Code blocks draw near the screen</h3>
<p>A <code>pm-code-block</code> far below the window waits until the reader comes near it. Its text stands in the page until then, in a box of the same size. Most apps need no change. Check these points:</p>
<ul><li>Your stylesheet has rules for <code>pm-code-block:not(:defined)</code>. A block that waits is defined, and looks as it does before. Write <code>pm-code-block:is(:not(:defined), :state(undrawn))</code>.</li>
<li>Your script or your test reads the <code>shadowRoot</code> of a block. Write <code>await block.updateComplete</code> before: it draws the block. <code>value</code>, <code>copy()</code> and <code>choose()</code> work without that.</li></ul>
<h3 id="v0-17-first-frame">What depends on a size comes with the first frame</h3>
<p>An element that needs its size or its place looks at it as the next frame begins, before that frame is painted. A reader sees no difference. A test or a script of yours can see one when it reads such a thing right after <code>updateComplete</code>: the short form of <code>pm-steps</code> on a narrow screen, the narrow month of <code>pm-scheduler</code>, the section that <code>pm-toc</code> or <code>followHeadings()</code> marks first. Wait for the frame before you read it: <code>await new Promise(requestAnimationFrame)</code>.</p>
<h3 id="v0-17-hydrate">Pages whose elements a server draws</h3>
<p>This is only for an app that renders <a href="/docs/ssr#declarative-shadow-dom">declarative shadow DOM</a> with Lit. Change the first import of your browser entry. The elements then also keep what a visitor did before the script arrived. With the old import they drop the server’s markup and draw their own.</p>
<Code code={`import '@prismora/elements/hydrate'; // was '@lit-labs/ssr-client/lit-element-hydrate-support.js'`} />
<h3 id="v0-17-tab-parts">The count and the close button of a tab</h3>
<p>A <code>pm-tab</code> with <code>count</code> or <code>closable</code> draws them itself now. They no longer stand among its children. A style or a test that looks for <code>.pm-tab-count</code> or <code>.pm-tab-close</code> in the page finds nothing. Style them with <code>pm-tab::part(count)</code> and <code>pm-tab::part(close)</code>.</p>
<h3 id="v0-17-properties">Properties that are set to nothing or to text</h3>
<p>A property takes what its attribute takes. <code>null</code> and <code>undefined</code> give it back the value it starts with, as when the attribute is removed. Before, most properties kept the <code>null</code>, and some elements stopped with an error. Text is read as in the attribute: <code>slider.max = '50'</code> is the number 50, and <code>button.disabled = ''</code> disables the button. Anything else that is given to a text or a number is written out first: <code>input.label = 12</code> is the text 12. <code>true</code> is the attribute without a value, and <code>false</code> is none, so <code>{'max={limited && 5}'}</code> sets no limit. A class of your own that extends <code>PmElement</code> keeps the rules of Lit for the properties that it declares. Only code that reads such a property back and compares it with what it had set, for example with <code>null</code>, needs a change.</p>
<h3 id="v0-17-no-flash">A Content-Security-Policy that allows the no-flash script by hash</h3>
<p>The text of <code>noFlashScript</code> changed: it now applies a saved theme with any name, such as <code>Midnight</code> or <code>Ocean blue</code>, and the choice of "System" on a page that you wrote with a mode. A policy that allows the script by its hash needs the new one. <a href="/docs/troubleshooting#csp">Troubleshooting</a> shows it. A policy with a nonce needs no change. If you pasted the script into an HTML file, it keeps working. Paste the new one if a theme's name has a capital letter, a space or another sign, or if your <code>{'<html>'}</code> has <code>data-mode</code>.</p>
<h3 id="v0-17-mode">Light, dark and System</h3>
<p>Most apps need no change. What your visitors saved is read as before. Check these points:</p>
<ul><li>Your <code>{'<html>'}</code> has <code>data-mode</code>. A visitor who picks "System" now gets the mode of the device. Before, a <code>ThemeController</code> put your mode back. <code>state.mode</code> is your mode, not <code>system</code>, while the visitor has made no choice.</li>
<li>You read <code>pm-theme</code> from the storage yourself. It holds only what the visitor chose. Before, a controller also wrote <code>null</code> and <code>system</code> for everything they did not choose.</li>
<li>You have a mode button of your own, and a theme with <code>scheme: 'dark'</code> or <code>'light'</code>. <code>resolvedMode</code> now tells the mode that is drawn. While <code>fixedMode</code> has a value, no mode changes the page: hide the button.</li>
<li>Your app switches to the light mode while it prints (<code>beforeprint</code>). You can take that out: the stylesheet does it.</li></ul>
<h3 id="v0-17-colours">Colours that are easier to read</h3>
<p>Nothing to change in your code. If you compare pictures of your pages, these differ:</p>
<ul><li>Muted text, coloured text, strong lines and the focus ring are a little stronger, more so on glass and neumorphic. A colour that your own CSS sets stays.</li>
<li>Links in an alert or a banner have the colour of its text and an underline. On a solid one, in a message of one's own, in a tooltip and on <code>pm-bg-accent-solid</code> so do muted text, buttons without a fill and the ring. A colour that your own CSS gives them stays.</li></ul>
<h3 id="v0-17-titles">Titles in elements follow the theme's headings</h3>
<p>Your theme sets a heading font, <code>headingWeight</code>, <code>headingLeading</code> or <code>headingTracking</code>. The titles of dialogs, drawers, empty states, results, wizard steps, board columns, the calendar of the scheduler, the notification centre and the app bar now follow it, as the title of a card did before. To keep one as it was, set the font on the element: <code>{'pm-dialog { --pm-font-display: var(--pm-font-sans); }'}</code>.</p>
<h3 id="v0-17-tailwind">Tailwind: elements keep their space and their lines</h3>
<p>Tailwind's Preflight took the space around a divider, the lines of a divided list, the overlap of avatars, the padding of a code block and the marks of a list in <code>pm-prose</code>. They are back. If you repaired this with your own rules in the <code>base</code> layer, take them out. A rule of yours that says something else, such as <code>{'pm-divider { margin: 0 }'}</code>, belongs in no layer or in one after <code>pm</code>.</p>
<h3 id="v0-17-safe-area">A phone held sideways</h3>
<p>For pages with <code>viewport-fit=cover</code>. The app shell, the bars, the page and site classes, drawers, dialogs, toasts and floating buttons now keep text and controls out from under the notch at the sides too, not only at the top and the bottom. If your page did this itself, for example with <code>padding-inline: env(safe-area-inset-left) env(safe-area-inset-right)</code> on <code>body</code>, take that out, or keep it and set <code>--pm-safe-x: 0px</code> on <code>:root</code>. See <a href="/docs/mobile#turn-on">Turn it on</a>.</p>
<h3 id="v0-17-your-files">The CLI no longer replaces a file of yours</h3>
<p><code>prismora theme build</code> now stops when the theme CSS file has rules of yours in it. Before, it removed them. If your build stops there, move your rules to another stylesheet and import it after the theme. <code>theme generate --config</code> and <code>theme import --config</code> stop at a theme config that is there already. A script that should replace it passes <code>--force</code>. See <a href="/docs/cli#your-files">Files that are yours</a>.</p>
<p>A command also stops at an option that it does not take, such as <code>--seed</code> for <code>prismora theme build</code>. Before, it went on without it. Remove the option from your script.</p>
<h3 id="v0-17-page-styles">Templates that you added before</h3>
<p>Code from <code>prismora add</code> now imports the style sheets of its classes. A template that you added with an earlier version does not. In a project that <code>prismora init</code> set up, it misses a part of its layout, for example the header and the columns of a landing page. Run <code>npx @prismora/cli doctor</code>. It names the classes and the import to add:</p>
<Code code={`! no loaded style sheet has .pm-site-header, .pm-site-nav, .pm-site-actions and 15 more (src/pages/Landing.tsx) — import '@prismora/elements/css/components/site.css'`} />
<p>A project that loads <code>@prismora/elements/css</code> or <code>core.css</code> has every sheet and needs no change.</p>
<p>Your copy of a template stays as you have it. In the templates of this version every form has <code>method="post"</code>, so what a person typed is never part of an address, also before your script has started. Add it to the forms that you have. A page also says when a request failed, and each of its buttons works again after that. <code>npx @prismora/cli add checkout</code> prints a page as it is now, for you to compare.</p>
<h3 id="v0-17-layout">Rows without holes, and text that is not cut</h3>
<p>Nothing to change in your code. Look at the pages where you use one of these:</p>
<ul><li><code>.pm-bento</code> has quarters, thirds and halves side by side from 56rem of its own width, before from 64rem. In a narrower one they stand in pairs, and a card that is left alone takes the whole row.</li>
<li>Three cards in a <code>.pm-choice-grid</code> stand side by side or below each other, not two and one. <code>data-columns</code> sets how many fit, as before.</li>
<li>In a <code>.pm-cluster</code>, a part with <code>.pm-grow</code> goes to the next line before it is narrower than 8rem. Before, a text could end up with one word on each line. To keep it in the row, set <code>flex-basis: 0</code> on it.</li>
<li>A <code>pm-list-item</code> that opens nothing shows its whole description, on as many lines as it needs. One that opens something keeps it on one line.</li>
<li>The last name in a <code>pm-breadcrumb</code> stays in the line of the others and is cut where there is no room for it.</li>
<li>A <code>.pm-pane-body</code> scrolls by itself. A box of yours that did this inside it can go.</li></ul>
<h3 id="v0-17-form-reset">Field and state agree after a form reset</h3>
<p>For the React, Vue, Svelte and Angular wrappers. Plain elements and Solid need no change.</p>
<p>A form is reset by{' '}<code>form.reset()</code>, a reset button, a React 19 form action and a SvelteKit action. Before, your state
  did not hear of it, so the next save could send a value that was not on the screen. Now both hold the same. See{' '}
  <a href="/docs/frameworks#form-reset">Form resets</a>.</p>
<ul><li>React: a field with{' '}<code>value</code>{' '}or{' '}<code>checked</code>{' '}shows what you give it. If you called{' '}
  <code>form.reset()</code>{' '}to empty such a field, set its state instead:{' '}<code>setName('')</code>.</li>
<li>Vue: the variable of a{' '}<code>v-model</code>{' '}goes back with the field. If you need what was entered, read it before the reset.</li>
<li>Svelte: the variable of{' '}<code>bind:value</code>{' '}or{' '}<code>bind:checked</code>{' '}is emptied with the field, as with a native field.
  To keep what was entered after a SvelteKit action, use{' '}<code>{'update({ reset: false })'}</code>.</li>
<li>Angular: a field shows the value that its control has after the reset.</li></ul>
<h3 id="v0-17-react-given">React: what a person did stays</h3>
<p>This is about elements that you give <code>{'open={false}'}</code>, <code>{'checked={false}'}</code> or a list of chosen <code>values</code> without a handler. Before, each render of your component closed, unticked or emptied them again. Now what the person did stays until you give another value. To hold the value yourself, listen to the element, for example with <code>onPmChange</code>.</p>
<h3 id="v0-17-readonly">Fields that are read-only</h3>
<p>In Svelte,{' '}<code>{'readonly={false}'}</code>{' '}no longer locks a field. In Angular,{' '}<code>[readonly]="true"</code>{' '}now locks it when the
  component imports{' '}<code>PRISMORA_FORMS</code>; before, it did nothing. Look at the forms where you use it.</p>
<h2 id="v0-16">0.15 to 0.16</h2>
<p>Update to 0.17 or later in one step. 0.16 refused some theme configs and links that worked before. Later versions take them again.</p>
<ul><li><strong>Content-Security-Policy.</strong>{' '}The text of <code>noFlashScript</code> changed. A policy that allows the script by its hash needs the new one. <a href="/docs/troubleshooting#csp">Troubleshooting</a> shows it. With the old hash, the browser blocks the script, and a page in dark mode starts white.</li>
<li><strong>Tags and tabs that can be removed.</strong>{' '}In React, Vue and Svelte, a tag with a <code>pm-remove</code> handler and a tab with a <code>pm-close</code> handler now stay until your app removes them. Before, they also went away by themselves. <a href="/docs/frameworks#controlled-removal">Update your list in the handler</a>.</li>
<li><strong>Theme configs.</strong>{' '}0.16 stops with <code>Invalid theme field</code>, for example at a name with <code>&amp;</code>, a <code>$schema</code> key or a <code>null</code>. Later versions build such a config, and name a key that has no effect.</li>
<li><strong>Links.</strong>{' '}In 0.16 a button, a row or a navigation item with an address such as <code>sms:</code>, <code>webcal:</code>, <code>blob:</code> or <code>slack:</code> does nothing. Later versions only refuse an address that runs script, such as <code>javascript:</code>.</li></ul>
<h2 id="v0-15">0.14 to 0.15</h2>
<p>No change is needed.</p>
<h2 id="v0-14">0.13 to 0.14</h2>
<p>Keep your current component and stylesheet imports. The default labels stay in English. To change them, see <a href="/docs/localization">component languages</a>.</p>
<p>If you extend <code>PmElement</code> and draw your own <code>data-tone</code> or layout classes inside the shadow root, include the full <code>sharedStyles</code> sheet. The base styles now contain the shared reset and visually hidden utility.</p>
<Code code={`import { PmElement, sharedStyles } from '@prismora/elements/base'

class MyPanel extends PmElement {
  static override styles = [...PmElement.styles, sharedStyles]
}`} />
<h2 id="v0-13">0.12 to 0.13</h2>
<p>Existing imports keep working. If you load <code>foundation.css</code> and a complete generated theme, you can replace that single base import with <code>@prismora/elements/css/foundation-core.css</code> to omit the default theme. Keep your generated theme after the base. For partial overrides or a theme built without surfaces, keep the old import. See <a href="/docs/theming#stylesheets">Choose one base stylesheet</a>.</p>
<h2 id="v0-10">0.9 to 0.10</h2>
<p>No change is needed: everything you wrote keeps working. The named choices of corners, density and motion are
  deprecated, and will be removed in 1.0.</p>
<h3 id="v0-10-parameters">Corners, density and motion are numbers</h3>
<p>Replace a name with the number it stands for (the full list is under{' '}<a href="/docs/theming#deprecated-names">Deprecated names</a>):</p>
<Code code={`// prismora.theme.ts
radius: 'soft'          →  radius: 12                  // the base radius in pixels
radius: 'pill'          →  radius: { base: 8, control: 10 }
density: 'compact'      →  space: { density: 0.85 }
motion: 'reduced'       →  motion: { speed: 0.5 }

<!-- markup -->
data-radius="soft"      →  data-tune style="--pm-radius: 12px"
data-density="compact"  →  data-tune style="--pm-density: 0.85"
--pm-radius-factor: 1.5 →  --pm-radius: 12px`} />
<p><code>data-motion</code>{' '}on{' '}<code>&lt;html&gt;</code>{' '}stays: it is the visitor's own setting (none, reduced, full). In your own CSS, use the corner roles{' '}<code>--pm-radius-surface</code>,{' '}<code>--pm-radius-control</code>{' '}and{' '}<code>--pm-radius-chip</code>{' '}rather than a step such as{' '}<code>--pm-radius-lg</code>, so your pieces follow the theme's corners with Prismora's.</p>
<h2 id="v0-9">0.8 to 0.9</h2>
<p>Most projects need no change. Check the first point if you write pagination as plain HTML, the second if the
  options of a multiple choice can have a comma in their value, the third if your Content-Security-Policy allows
  the no-flash script by hash, the fourth if you use the React or Svelte{' '}<code>Table</code>{' '}or{' '}<code>DataTable</code>{' '}
  with TypeScript, and the list under them if you use native mode on phones.</p>
<h3 id="v0-9-pagination">Pagination written as plain HTML</h3>
<p>A page button is{' '}<code>.pm-page-btn</code>{' '}now. It was{' '}<code>.pm-page</code>, which is also the class of the page
  layout, so a page laid out with{' '}<code>.pm-page</code>{' '}was centred and cut to the height of a button. Rename the
  class on your links and buttons:</p>
<Code code={`<nav class="pm-pagination" aria-label="Pages">
  <a class="pm-page-btn" href="?page=1" aria-current="page">1</a>
  <a class="pm-page-btn" href="?page=2">2</a>
</nav>`} />
<p>The old name is deprecated and still drawn as a page button until the next major version, but only directly inside
  a{' '}<code>.pm-pagination</code>.{' '}<a href="/components/pagination"><code>&lt;pm-pagination&gt;</code></a>{' '}needs no
  change; style its buttons with{' '}<code>::part(page)</code>.</p>
<h3 id="v0-9-values">Chosen values that hold a comma</h3>
<p><code>&lt;pm-checkbox-group&gt;</code>,{' '}<code>&lt;pm-toggle-group multiple&gt;</code>,{' '}<code>&lt;pm-combobox multiple&gt;</code>
  {' '}and{' '}<code>&lt;pm-tree-select multiple&gt;</code>{' '}keep their selection as a list. Before, they kept it as{' '}
  <code>value</code>, joined with commas, so an option whose value holds a comma (<code>"Portland, OR"</code>) was
  chosen and sent as two. Nothing changes for values without a comma. Where yours can hold one:</p>
<ul><li>read{' '}<code>values</code>{' '}(or{' '}<code>detail.values</code>{' '}of{' '}<code>pm-change</code>), not{' '}
  <code>value.split(',')</code>;</li>
<li>set a selection with{' '}<code>values</code>, or write a JSON array in the attribute:</li></ul>
<Code code={`<pm-checkbox-group name="city" value='["Portland, OR", "Salem"]'>…</pm-checkbox-group>

group.values = ['Portland, OR', 'Salem'];
group.values;   // ['Portland, OR', 'Salem']
group.value;    // 'Portland, OR,Salem' (the short form, for values without a comma)`} />
<p><code>value="a,b"</code>{' '}still means two choices.</p>
<h3 id="v0-9-no-flash">A Content-Security-Policy that allows the no-flash script by hash</h3>
<p>The text of{' '}<code>noFlashScript</code>{' '}changed: it now keeps what the page was written with (<code>&lt;html mobile&gt;</code>,
  a style control set inline) where a saved choice goes over it, so that{' '}<code>ThemeController.reset()</code>{' '}can put
  it back. A policy that allows the script by its hash needs the new one:{' '}
  <a href="/docs/troubleshooting#csp">Troubleshooting</a>{' '}shows the hash of the version you
  read it for, or work it out from the string your build inlines. A policy with a nonce needs no change.</p>
<h3 id="v0-9-table-rows">Typed rows in the React and Svelte tables</h3>
<p><code>Table</code>{' '}and{' '}<code>DataTable</code>{' '}from{' '}<code>@prismora/elements/react</code>{' '}and{' '}<code>/svelte</code>{' '}
  now know the type of their rows, where they took any row before. Nothing changes when your code runs; the type
  check finds what it could not see:</p>
<ul><li>a callback or an event handler that reads a field the row type does not have (<code>row.totla</code>) is an
  error: that is the mistake this is for;</li>
<li>rows without a declared type (<code>unknown[]</code>, or no{' '}<code>rows</code>{' '}prop at all) are plain records, whose
  values are{' '}<code>unknown</code>: give the row type (<code>&lt;DataTable&lt;Order&gt; …&gt;</code>{' '}in React, typed{' '}
  <code>rows</code>{' '}in Svelte) or narrow the value before you use it;</li>
<li><code>DataTableProps</code>{' '}and{' '}<code>TableProps</code>{' '}take the row type:{' '}<code>DataTableProps&lt;Order&gt;</code>. Without
  it they describe a table of plain records;</li>
<li>columns written for one row type and rows of another no longer fit together.</li></ul>
<p>The Vue wrappers are unchanged; there{' '}<code>tableOf&lt;Order&gt;()</code>{' '}and{' '}<code>dataTableOf&lt;Order&gt;()</code>{' '}are new
  (<a href="/docs/frameworks#typed-table-rows">Typed table rows</a>).</p>
<h3 id="v0-9-sign-in">A sign-in page copied from the template</h3>
<p>The single sign-on step of the sign-in template ended in "You are signed in" for any address whose domain was in{' '}
  <code>ssoDomains</code>, with nothing checked. It was sample code, but a project that copied the template has it in its
  own{' '}<code>behavior.ts</code>, and upgrading the package does not change a copied file. Copy the template again
  (<code>prismora add sign-in --write --force</code>), or change the single sign-on branch yourself: ask your server
  where the visitor signs in (<code>startSso(email)</code>{' '}in the template's{' '}<code>data.ts</code>), send them
  there, and show the signed-in state only for what your server answers. An email address is never proof of who
  is typing it: the identity provider checks the visitor, and your server signs them in when the provider sends
  them back.</p>
<h3 id="v0-9-row-key">The row key of a typed data table</h3>
<p>With a row type,{' '}<code>rowKey</code>{' '}of{' '}<code>DataTable</code>{' '}(React, Svelte) and of{' '}
  <code>PmDataTable&lt;Order&gt;</code>{' '}is a field of that type, so a misspelt key (<code>rowKey="orderID"</code>{' '}for{' '}
  <code>orderId</code>) is a type error where it used to select rows by their position. Name a field the rows have.
  A key known only when the page runs (a string from a setting) takes the table of any row:{' '}
  <code>&lt;DataTable&lt;Order &amp; Row&gt; …&gt;</code>{' '}or{' '}<code>PmDataTable&lt;Row&gt;</code>. The element in HTML,
  Vue and Solid are unchanged.</p>
<h3 id="v0-9-notice">Changes you may notice</h3>
<ul><li>On a phone in native mode (<code>mobile</code>){' '}<code>&lt;pm-drawer&gt;</code>{' '}follows{' '}<code>mobile-variant</code>,
  as{' '}<code>&lt;pm-dialog&gt;</code>{' '}does: a start or end drawer opens as a bottom sheet (the default), over the whole
  screen (<code>fullscreen</code>) or as a dialog in the middle (<code>center</code>). A drawer that should stay at its
  side on phones sets{' '}<code>mobile="false"</code>.</li>
<li><code>size</code>{' '}on a start or end{' '}<code>&lt;pm-drawer&gt;</code>{' '}sets its width (<code>sm</code>{' '}20rem,{' '}
  <code>md</code>{' '}24rem,{' '}<code>lg</code>{' '}32rem,{' '}<code>full</code>). Before, it did nothing there.</li>
<li>On a phone in native mode a{' '}<code>.pm-action-bar</code>{' '}outside the app shell is fixed to the bottom edge of
  the screen, and the page ends above it.</li>
<li>A{' '}<code>tone</code>{' '}on a{' '}<code>&lt;pm-list-item&gt;</code>{' '}colours the row's text and leading icon. Before, it
  reached nothing in the row.</li>
<li><code>&lt;pm-scheduler&gt;</code>{' '}has a month view, so{' '}<code>view</code>{' '}in the detail of{' '}<code>pm-navigate</code>
  {' '}can be{' '}<code>"month"</code>{' '}(the type{' '}<code>SchedulerView</code>), and a narrow scheduler shows a switch
  between Day and Month.</li>
<li>A series of{' '}<code>&lt;pm-chart&gt;</code>{' '}with its own{' '}<code>prefix</code>{' '}or{' '}<code>suffix</code>{' '}no longer
  also takes the chart's{' '}<code>value-prefix</code>{' '}and{' '}<code>value-suffix</code>.</li>
<li><code>prismora add</code>{' '}of an application template also writes the app shell's behaviour and data into{' '}
  <code>prismora/app-shell/</code>{' '}(the workspace switcher and the command palette). Files that are already there
  are kept.</li>
<li><code>form.reset()</code>{' '}resets every Prismora control at once, in what the form sends and in its validity.
  A control with a text value goes back to its{' '}<code>value</code>{' '}attribute as it is at the reset, as a native
  field goes back to its{' '}<code>defaultValue</code>, so a framework that writes the attribute for a new record
  gets that record's default.</li>
<li>A control moved within its form keeps what was entered in it.</li>
<li><code>&lt;pm-number-input&gt;</code>{' '}steps as a native number field: from{' '}<code>min</code>, in exact decimals, a
  value off the steps first goes to the next one.</li>
<li><code>&lt;pm-date-picker&gt;</code>{' '}refuses a value set from code that a reader could not type: a date that does
  not exist, outside{' '}<code>min</code>/<code>max</code>, refused by{' '}<code>isDateDisabled</code>, or a range with
  its end before its start or missing. Such a form no longer submits until it is corrected.</li>
<li><code>&lt;pm-scheduler&gt;</code>{' '}draws events by the wall clock on the days the clocks change.</li>
<li><code>&lt;pm-data-table&gt;</code>{' '}drops a selection made by position (rows without their key field) when{' '}
  <code>rows</code>{' '}is replaced; with{' '}<code>manual</code>{' '}it exports the selected rows of every page it showed and
  fires{' '}<code>pm-export</code>{' '}before an export.</li></ul>
<h2 id="v0-8">0.7 to 0.8</h2>
<p>Most projects need no change: nothing changes if you load{' '}<code>prismora.css</code>{' '}or{' '}<code>core.css</code>. Check
  these two points if you import stylesheets one by one.</p>
<h3 id="v0-8-filter-bar"><code>.pm-filter-bar</code>{' '}with{' '}<code>foundation.css</code>{' '}alone</h3>
<p>The filter bar is an element now (<a href="/components/filter-bar"><code>&lt;pm-filter-bar&gt;</code></a>), and the{' '}
<code>.pm-filter-bar</code>{' '}and{' '}<code>.pm-filter-group</code>{' '}classes moved out of the page layout in{' '}
<code>foundation.css</code>{' '}into a stylesheet of their own. Only if you load{' '}<code>foundation.css</code>{' '}alone and
  write those classes by hand, add:</p>
<Code code={`import '@prismora/elements/css/foundation.css';
import '@prismora/elements/css/components/filter-bar.css';`} />
<h3 id="v0-8-scroll-area"><code>.pm-scroll-area</code>{' '}with{' '}<code>components/helpers.css</code></h3>
<p>The scroll area is an element too (<a href="/components/scroll-area"><code>&lt;pm-scroll-area&gt;</code></a>), and its
  class moved from{' '}<code>components/helpers.css</code>{' '}to{' '}<code>components/scroll-area.css</code>. A page that
  imports{' '}<code>helpers.css</code>{' '}for that class imports the new file instead:</p>
<Code code={`import '@prismora/elements/css/components/scroll-area.css';`} />
<h3 id="v0-8-notice">Changes you may notice</h3>
<ul><li>The large view of{' '}<code>&lt;pm-image zoomable&gt;</code>{' '}zooms and pans (it is a{' '}<code>&lt;pm-zoom&gt;</code>), so a click
  on the image no longer closes it: Close, Escape or a click around the image do.</li>
<li>The detail of{' '}<code>pm-send</code>{' '}from{' '}<code>&lt;pm-composer&gt;</code>{' '}also has{' '}<code>mentions</code>, the ids of the
  people the message names (an empty list without mentions).</li></ul>
<h2 id="v0-7">0.6 to 0.7</h2>
<p>Prismora is one package now:{' '}<code>@prismora/elements</code>{' '}has the elements, the CSS, the theme engine, tokens,
  colour, motion and the React, Vue, Svelte, Solid and Angular wrappers, as subpaths (<a href={`${REPO_URL}/blob/main/docs/rfcs/0001-one-package.md`}>why</a>).
  Your app keeps working without a change: each old package has one last release, 0.7.0, that re-exports its new path.
  Those get no updates, so move your imports when you can.</p>
<h3 id="v0-7-imports">Imports</h3>
<p>Replace each old import with its new one, then remove the old packages.{' '}<code>npx @prismora/cli doctor</code>{' '}lists
  the ones your{' '}<code>package.json</code>{' '}still has.</p>
<table class="pm-table"><thead><tr><th>Before</th><th>Now</th></tr></thead>
<tbody><tr><td><code>@prismora/css</code></td><td><code>@prismora/elements/css</code></td></tr>
<tr><td><code>@prismora/css/foundation.css</code></td><td><code>@prismora/elements/css/foundation.css</code></td></tr>
<tr><td><code>@prismora/css/core.css</code></td><td><code>@prismora/elements/css/core.css</code></td></tr>
<tr><td><code>@prismora/css/theme.css</code></td><td><code>@prismora/elements/css/theme.css</code></td></tr>
<tr><td><code>@prismora/css/typography.css</code></td><td><code>@prismora/elements/css/typography.css</code></td></tr>
<tr><td><code>@prismora/css/utilities.css</code></td><td><code>@prismora/elements/css/utilities.css</code></td></tr>
<tr><td><code>@prismora/css/components/&lt;name&gt;.css</code></td><td><code>@prismora/elements/css/components/&lt;name&gt;.css</code></td></tr>
<tr><td><code>@prismora/css/src/&lt;file&gt;.css</code></td><td><code>@prismora/elements/css/src/&lt;file&gt;.css</code></td></tr>
<tr><td><code>@prismora/theme</code></td><td><code>@prismora/elements/theme</code></td></tr>
<tr><td><code>@prismora/theme/browser</code></td><td><code>@prismora/elements/theme/browser</code></td></tr>
<tr><td><code>@prismora/tokens</code></td><td><code>@prismora/elements/tokens</code></td></tr>
<tr><td><code>@prismora/color</code></td><td><code>@prismora/elements/color</code></td></tr>
<tr><td><code>@prismora/motion</code></td><td><code>@prismora/elements/motion</code></td></tr>
<tr><td><code>@prismora/react</code></td><td><code>@prismora/elements/react</code></td></tr>
<tr><td><code>@prismora/vue</code></td><td><code>@prismora/elements/vue</code></td></tr>
<tr><td><code>@prismora/svelte</code></td><td><code>@prismora/elements/svelte</code></td></tr>
<tr><td><code>@prismora/solid</code></td><td><code>@prismora/elements/solid</code></td></tr>
<tr><td><code>@prismora/angular</code></td><td><code>@prismora/elements/angular</code></td></tr></tbody></table>
<Code code={`npm install @prismora/elements@latest
npm uninstall @prismora/css @prismora/theme @prismora/react   # the ones your app has`} />
<p>A page without a bundler loads the same files from the one package: the stylesheet is{' '}
<code>@prismora/elements/css/dist/prismora.css</code>{' '}and the theme runtime{' '}<code>@prismora/elements/dist/theme/browser.js</code>{' '}
  (see{' '}<a href="/docs/cdn">CDN &amp; script tags</a>).</p>
<h3 id="v0-7-peers">Your framework is a peer dependency</h3>
<p>The wrappers need your framework, so React, Vue, Svelte, Solid and Angular are optional peer dependencies of{' '}
<code>@prismora/elements</code>: nothing extra is installed, and your package manager checks the version you have
  against the range the wrappers support (<a href="/docs/frameworks">frameworks</a>). An app on an older major that
  uses only the elements (Angular 19, for example) can install with{' '}<code>--legacy-peer-deps</code>.</p>
<h2 id="v0-5">0.4 to 0.5</h2>
<p>Most projects need no change. Two points.</p>
<h3 id="v0-5-text-size">Your own text size on{' '}<code>html</code></h3>
<p>The text size setting (<code>data-text-size</code>) now sets{' '}<code>--pm-text-scale</code>{' '}instead of the root{' '}
<code>font-size</code>. CSS of your own that set{' '}<code>font-size</code>{' '}on{' '}<code>html</code>{' '}to change the text size should set the scale:</p>
<Code code={`/* before */
html.large-text { font-size: 112.5%; }
/* now */
html.large-text { --pm-text-scale: 1.125; }`} lang="css" />
<h3 id="v0-5-large-screens">Pages on large screens</h3>
<p>The page column is wider (<code>--pm-width-page</code>{' '}is 80rem, was 72rem), and from 1280px to 1920px wide
  everything in{' '}<code>rem</code>{' '}grows evenly, up to 1.125 times. Look at your pages once on a large screen. To keep
  the old sizes, set{' '}<code>--pm-width-page: 72rem</code>{' '}on{' '}<code>:root</code>{' '}and{' '}<code>typography: {'{'} growth: 1 {'}'}</code>{' '}in the theme
  (see{' '}<a href="/docs/tokens#layout">Layout and screen size</a>).</p>
<h2 id="v0-4">0.3 to 0.4</h2>
<p>Only for apps that import brand marks.</p>
<h3 id="v0-4-brands">Nine brand marks are gone</h3>
<p><code>@prismora/icons/brands</code>{' '}now has only marks released under CC0. These nine had other licences and were
  removed:{' '}<code>git</code>,{' '}<code>yarn</code>,{' '}<code>deno</code>,{' '}<code>javascript</code>,{' '}<code>rust</code>,{' '}
<code>vue</code>,{' '}<code>angular</code>,{' '}<code>storybook</code>{' '}and{' '}<code>android</code>. An import of one fails to
  build: use a stroke icon instead (<code>code</code>,{' '}<code>package</code>,{' '}<code>smartphone</code>,{' '}<code>layers</code>), or
  the brand's own artwork under its owner's terms.</p>
<h2 id="v0-3">0.2 to 0.3</h2>
<p>Nothing to change.</p>
<h2 id="v0-2">0.1 to 0.2</h2>
<p>Most projects need no change. Check these six points.</p>
<h3 id="v0-2-init">Scripts that run{' '}<code>prismora init</code></h3>
<p>Without a terminal,{' '}<code>init</code>{' '}now needs{' '}<code>--yes</code>{' '}to write files. With{' '}<code>--json</code>{' '}alone it prints the plan and exits with code 1.</p>
<Code code={`# before
npx @prismora/cli init --json --framework vue
# now
npx @prismora/cli init --yes --json --framework vue`} />
<h3 id="v0-2-shell">App shell styles with{' '}<code>foundation.css</code>{' '}alone</h3>
<p>
The app shell styles moved out of{' '}<code>foundation.css</code>. Nothing changes if you load{' '}<code>prismora.css</code>{' '}
or{' '}<code>core.css</code>, or if you use the new{' '}<code>&lt;pm-app&gt;</code>{' '}element (it brings its styles). Only if you
  load{' '}<code>foundation.css</code>{' '}alone and write the{' '}<code>.pm-app</code>{' '}classes by hand, add:
</p>
<Code code={`import '@prismora/elements/css/foundation.css';
import '@prismora/elements/css/components/app.css';
import '@prismora/elements/css/components/app-bar.css';`} />
<h3 id="v0-2-split">Widths of{' '}<code>.pm-split</code>{' '}and{' '}<code>.pm-switcher</code></h3>
<p><code>--pm-side</code>,{' '}<code>--pm-split-min</code>{' '}and{' '}<code>--pm-switch-at</code>{' '}were ignored in 0.1: the side
  column was always 18rem and the switcher always folded at 40rem. They work now, so a page that sets them gets the
  size it asked for. Look at those pages once.
</p>
<h3 id="v0-2-angular">Angular 17 to 19</h3>
<p><code>@prismora/elements/angular</code>{' '}is compiled with Angular 20 and needs Angular 20 or newer (an Angular app cannot
  link a library compiled with a newer Angular). On Angular 17 to 19, use the elements directly: they work in every
  Angular version, the wrapper only adds forms integration.
</p>
<Code code={`import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import '@prismora/elements/button';

@Component({ selector: 'app-root', schemas: [CUSTOM_ELEMENTS_SCHEMA], template: '<pm-button>Save</pm-button>' })
export class App {}`} />
<h3 id="v0-2-angular-size">Angular:{' '}<code>ng build</code>{' '}stops at the 1&nbsp;MB limit</h3>
<p>
There are more elements in 0.2, and all of them in the first bundle is more than a new Angular project allows. If{' '}
<code>src/main.ts</code>{' '}has{' '}<code>import '@prismora/elements/define';</code>, replace it with this line at the end
  of the file (what{' '}<code>prismora init</code>{' '}now writes), or with one import per element you use.
</p>
<Code code={`void import('@prismora/elements/define');`} lang="js" />
<h3 id="v0-2-icons">Icons look slightly different</h3>
<p>
Every icon is now the Lucide drawing of the same name. All names from 0.1 still exist, so nothing breaks, but
  compare a screen with many icons. There are over 1,100 icons now, in 23 categories, plus brand marks in{' '}
<code>@prismora/icons/brands</code>.
</p>
<h3 id="v0-2-define"><code>define()</code>{' '}is deprecated</h3>
<p>It has done nothing since elements began registering when imported. It still works and warns once.</p>
<Code code={`// before
import { define } from '@prismora/elements';
define();
// now
import '@prismora/elements/define';   // or import only the elements you use`} />
<h3 id="v0-2-fixes">Fixes you may notice</h3>
<ul><li>Read-only{' '}<code>pm-checkbox</code>{' '}and{' '}<code>pm-switch</code>{' '}no longer toggle.</li>
<li><code>[hidden]</code>{' '}always hides, also on an element with a layout class such as{' '}<code>pm-cluster</code>.</li>
<li><code>pm-tabs orientation="vertical"</code>{' '}becomes a row of tabs on screens narrower than 40rem.</li>
<li>A required{' '}<code>pm-radio-group</code>{' '}shows the same mark after its label as other required fields.</li>
<li>Running{' '}<code>prismora init</code>{' '}again keeps your theme instead of resetting it to the default.</li></ul>
<h2 id="help">If something broke</h2>
<p>
Run{' '}<code>npx @prismora/cli doctor</code>{' '}first: it finds mixed versions and duplicate copies, the usual causes.
  Then see{' '}<a href="/docs/troubleshooting">troubleshooting</a>, or open an{' '}
<a href={`${REPO_URL}/issues/new/choose`}>issue</a>{' '}with the smallest markup that shows it.
</p></>
  )
}
