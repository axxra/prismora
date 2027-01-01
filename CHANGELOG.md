# Changelog

All notable changes to Prismora. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the `@prismora/*` packages are released together under one version (15 until 0.6, 5 since 0.7) ([how versions work](https://www.prismora.design/docs/versioning)).

## 0.24.5 (2027-01-01)

### Fixed
- `pm-time-picker`: the hour or minute under the mouse is filled, as a day of `pm-date-picker` is. Nothing showed where a press would go.

## 0.24.4 (2027-01-01)

### Fixed
- On a page from right to left a mail address, a web address and a phone number keep their order while they are typed: `ada@` was shown as `@ada`. It goes for `pm-input`, for `.pm-input`, and for a field with a `mask`. In Chrome a phone number lay on the icon of its field there. A field with `dir` keeps what you write.
- In Firefox a phone field and a field with a `mask` show their placeholder on a page from right to left.
- A toggle button that is on (`aria-pressed="true"`) is seen to be on while it is disabled or busy.
- A field that has the focus has a line in the colour of its ring on the glass and the neumorphic surface too.
- `pm-menu` without `aria-label` or `aria-labelledby` has the name of the button that opens it, for a screen reader.

## 0.24.3 (2027-01-01)

### Fixed
- `pm-date-picker`: a quick pick far out of every calendar, such as `+99999999y`, gives the last day that can be written, as `+9000y` does. It threw, and the popup stayed empty.
  <!-- docs: none, nobody writes such a pick on purpose -->
- On www.prismora.design "For AI" stands in the top bar, and [its page](https://www.prismora.design/docs/ai) begins with what an assistant reads: the rules with an index, one guide as Markdown, everything in one file, and the MCP server.

## 0.24.2 (2027-01-01)

### Fixed
- A press counts while a page change or a change of colours is animated: `viewTransition()`, `withViewTransition()`, `followNavigation()` and the theme controls. The browser shows pictures of the page then and gives a press to the page as a whole, so a link, a card or a second press on the light and dark switch did nothing. The press ends the animation now, and the click goes to what is under it ([page changes](https://www.prismora.design/docs/transitions#pages)). On www.prismora.design the same holds for its own page changes.
- `.pm-prose` keeps space between the parts of a list item, a quote and a definition: a text after a code block, or a second paragraph, stood right under the first.
- The dashboard example gives `pm-stat` a `trend` that it has: `neutral`, not `flat`.
  <!-- docs: none, only an example changes -->

## 0.24.1 (2026-12-31)

### Added
- `autofocus` in what opens: a dialog, a drawer, a popover, a menu and a detail pane that covers the page give the focus to the first element in them that has it, also `<pm-input autofocus>` and a field inside an element of your own. Without one nothing changes: a dialog starts at its close button.
- `custom-elements.json` says where each type in the detail of an event is imported from (`type.references`, as the standard has it), and writes lists of values out. A tool that types the tags in your markup can type `event.detail` with it: a card's move is `KanbanMove` of `@prismora/elements`.

### Fixed
- One press of Enter or Space does one thing. A dialog that an app opened on `pm-select` of `pm-kanban` was closed again by the same press: the browser gave the rest of it to the close button, which had the focus by then. The same went for a dialog opened as Enter sends a form or as a typed date is taken, for one opened by a handler of your own, and the other way round for the button that opens a dialog when Enter in it closed it. It holds for every element now, also while the key is held.
- `prismora theme build` writes no property twice in a rule. With the glass and the neumorphic surface `--pm-color-fg-muted` stood there twice, and with `selector: ':host'` the colours of a current item. A linter refuses such a file.

## 0.24.0 (2026-12-31)

### Added
- `prismora theme build --split` writes a stylesheet for each named theme next to the one that every page loads, and `buildThemeFiles()` gives them in code. With five named themes a page loads 7.8 KB for every page and 2.8 KB for its theme (Brotli), where the one stylesheet has 13.8 KB. `prismora.json` keeps the choice, `init` and `doctor` follow it.
- The pages of 28 elements show the same part as plain HTML with classes ("Without JavaScript") and say what only the element does. `components.json` (`plainHtml`), the MCP server and the text for AI tools have it too.
- `.pm-segment` as a `<label>` around a radio: a segmented control without a script, with the keys, the focus ring and the form value of the browser.
- Getting started says where your own styles go without Tailwind CSS: rules for bare elements in `@layer pm.base`, everything else outside a layer.
- `prismora doctor` names what a browser leaves out without a word: a `--pm-…` property a letter off (`--pm-dialog-widht`: did you mean `--pm-dialog-width`?) and a `::part()` that its element does not draw. A property that a project both sets and reads is its own.
- Every guide as Markdown at its address with `.md` (`/docs/theming.md`), named in the page's head and in `/llms.txt`. `/llms-full.txt` ends with all guides.
- `css/base-classes.css`: the base for a page whose markup is classes alone, 2.7 KB instead of the 9.2 of `base.css` (Brotli). It leaves out the room that elements take before their script has run. `css/base-elements.css` is that part by itself, for the pages that have elements. `base.css` is both, as before.
- `prismora theme build --no-switches` and `buildThemeCss(config, { switches: false })`: a theme for a site that keeps one look, without the rules for `data-surface`, `data-radius`, `data-density`, `data-motion`, `data-font` and `data-current-mark`. 5.2 KB instead of 7.3. What people ask their system for (less motion, more contrast, less transparency) stays. `prismora.json` keeps the choice, and `prismora doctor` names markup that would need the rules.

### Fixed
- `.pm-slider` without `--pm-value` was drawn half full at every value. It has no filled part now, or the browser's own in Firefox.
- The links of a nav in a bar keep their width. Where the bar was too narrow they shrank and their words ran into each other.
- A theme with a shadow colour of its own writes `--pm-shadow-ink` once. The default stood before it.
- `custom-elements.json`, which editors, Storybook and frameworks read: the events are those an element fires (116 of 130 named one called `name`), an attribute has its values written out (`'success' | 'danger'…` and not `Tone`), and every part an element draws is named and described (92 elements named none).
- The page of each element shows its parts and the CSS custom properties it reads, with the kind of value and the default. So do the manifests (`cssProperties` in `components.json`) and the text for AI tools.
- The settings list says what these do: `--pm-marquee-size` is the height of a vertical marquee, `--pm-kanban-height` the height of a column's list, `--pm-drawer-size` the width of a drawer from the side.
- `prismora doctor` follows a relative import into another package of the workspace. It reported such a file as missing.
- The page "Contributing": a sentence that goes over two lines of its file is one paragraph. It was cut at the end of each line.
- `.pm-code-btn` outside a code block: the focus ring of a pressed one is seen in forced colours (Windows high contrast). It was white on the white page.
- `prismora doctor` and `init` know `css/base.css` as the styles of a project. They reported a project that loads it, as the guide says, as not set up.
- `prismora doctor` names `css/layout.css` or `css/typography.css` when a page uses their classes (`.pm-stack`, `.pm-lead`) and loads a base without them.

## 0.23.0 (2026-12-31)

### Fixed
- `.pm-card-link`: the whole card opens again. Pressed, the link became a little smaller, and with it what it lays over the card: only a press on the title itself was followed.
- A press at the very end of a wide button, tab, menu link, row or tag counts. The part gives a little under the mouse, and the last pixels on every side (nine on a button of 600) were let go beside it, for which a browser sends no click.
- A button with `aria-haspopup` stays pressed while its menu, list or dialog is open.
- A menu and a popover begin where their button begins. They stood 6 px further in.
- `pm-select`: its list opens under the field where it fits there. In the lower half of a window it opened over the field's label. In Safari a long list lay over the field and the whole page: it is as high as there is room beside the field.
- `pm-app-bar` in the mobile mode on a phone: its buttons stand at the end of the bar. They stood in the middle, where the hidden title ended, at another place on every page.
- `pm-data-table`: the menu of a column is as high as there is room. It stopped at 24rem and cut its last action in half.
- `pm-toggle-group`: 6 px between its toggles, which touched each other's shadow and focus ring at 2 px.
- `.pm-search-trigger` with its icon alone (`data-icon`, a narrow `.pm-site-header`) is drawn as the icon buttons beside it.
- `pm-dialog size="full"`: it has the corners of a dialog, as there is space around it, and the same space on every side.
- Glass: what opens from inside a card, a bar, a tab bar or a dialog (a menu, a list, a sheet) is solid. The text of the page showed through it, sharp, because a browser does not blur the page twice.
- `pm-cascader`, `pm-tree-select` and the filters and the page size of `pm-data-table`: pressed, they are filled as every select is. Nothing changed under a press.
- Neumorphic, dark mode: what is pressed in is darker than the page, on buttons, tags, arrows, segments, toggles and all others alike. It was lighter and seemed to glow.
- `pm-alert`: a `<pre>` in it stays inside. A long line ran out of the box.
- A card with a `pm-card-link` opens from anywhere on it. A skeleton, a picture or an avatar in the card lay over the link and swallowed the click.
- `pm-message variant="plain"` has no frame on the outline surface: it has no bubble to draw one around.
- `.pm-docs` on a phone: the button of the page list (`.pm-docs-open`) stands above the contents of the page. It stood under them.
- `pm-avatar-group`, `.pm-avatar-group`: the initials stand in the middle of what the next avatar leaves of theirs, which covered the end of a wide pair. On neumorphic the element's shadow follows the circles, as the class's does: it had straight edges.
- `pm-slider` with `marks` and `show-value`: the value stands beside the track. It stood lower, in the middle between the track and the marks.
- `pm-tabs`: the arrow at the end of a row that is too long has the corners of the theme while it is pressed. It was a square block.
- `pm-stat`: the figures of a row of cards stand on one line, and what is under them at the end of the card, whichever note breaks into a second line. A `pm-stat` alone in a `pm-card` fills it.
- `pm-dialog`, `pm-drawer`, `pm-command`: one that opens while another is still closing gives the focus back to where that one came from. The keyboard was left on nothing.
- `pm-command`: opened again while it closes, it begins with an empty field. What was typed before was still in it.
- Templates `dashboard` and `orders`: the figures of a row have one height on every surface.
- `.pm-toc`: the links are 4 px higher on each side and have no gap between them, so the mark of the section being read holds its text where it fills the row.
- `.pm-app-search` is drawn as the field it stands for, on every surface. The menu of `.pm-workspace` is as wide as its button.

### Added
- `--pm-sf-float-solid`: the fill of a menu, list, sheet or dialog that opens from inside a blurred piece.
- `--pm-sf-press-image`: the layer that a surface lays over a quiet button (soft, outline, ghost) while it is pressed or on.

## 0.22.1 (2026-12-30)

### Fixed
- `.pm-table`: the head of a row (`<th scope="row">`) looks as the cells beside it do. It had the muted colour of a column's label, a line of its own under the last row, and no place in the cards of a narrow table (`data-stack="auto"`), where it is the heading now.
- A theme refuses a font list with a wrong name of a property, `var(--font.)`, and names the field. It went into the CSS, where the browser leaves the whole list out.

## 0.22.0 (2026-12-29)

### Fixed
- A page change with `data-page-transition` (`followNavigation()`) does not blink. The old page faded out before the next one came in, so the window was empty for a moment, and a side list inside `main` went with it. The old page now stays until the next one covers it, and what both pages have in the same place stays still.

### Changed
- The site sheet gives no element a `view-transition-name` any more (`pm-header` and `pm-side` before). Styles of your own for these two names have no effect now: name the element yourself.

## 0.21.0 (2026-12-28)

### Fixed
- What stands in a `.pm-prose` text keeps its look. A link with the class `pm-button` had the colour of a link on the colour of the button and could not be read; tags, cards, page numbers, lists of an element and nine more were changed as well. The rules of the text have a cascade layer of their own now, `pm.prose`, before `pm.recipes` and `pm.components`. The link to a heading (`.pm-anchor`) has no line under it any more.
- `pm-calendar`, `pm-date-picker`: the days that end a calendar work, as a database writes them for "no end" (`9999-12-31`) or "no beginning" (`0001-01-01`). Paging on from December 9999 left the calendar broken, and the year 1 was drawn as 1901. The arrows stop there now.
- `min`, `max` and `date` of `pm-calendar`, `pm-date-picker` and `pm-scheduler`: a day after the year 9999 is no setting, and the console says so. The element stayed empty.
- `TreeSelect` in React, Vue, Svelte and Solid: `values` takes a list, as the element does. Its type was text, so a list did not compile, and Vue warned about one.
- `hotkey()` and `hotkeyLabel()`: a shortcut on the plus key works, as `mod++`. It was never heard, and its label was an error.
- `Segmented` in Vue: the type of `update:modelValue` says `string | undefined`. After a form reset nothing is chosen, and the app was given `undefined` under the type `string`.
- A theme's `shadow.color`, `glass.tint`, `gradient.from`, `gradient.to`, `neumorphic.light` and `neumorphic.base` work as `{ l, c, h }`, as every other colour of a theme does. Such a colour passed the check and was left out of the CSS.
- `pm-menubar`: Tab comes back to the entry that had the focus last, as in every other row that the arrow keys go through. It was always the first one.
- `pm-app-bar`, `pm-composer`, `pm-dialog`, `pm-filter-bar`, `pm-qr-code`: a part that an app's own element fills through its slot is on show as soon as it has something. It stayed hidden, and once it was emptied the whole element went.
- What the mouse fills stays in the round corners around it, for any `--pm-radius`. The heading of a `.pm-details` was a square block in its round box, and rows stood out of the corners of menus, lists of choices and long lists at large radii.
- The focus ring of a heading, a row or a bar that goes from one side of a box to the other is round where the box is, straight beside its neighbours, and whole. The box cut a part of it in `pm-accordion`, `pm-code-block`, `pm-command` and others.
- The focus ring has the shape of what lights up under the mouse. It goes round the whole row of a `pm-list` and of the list of columns in `pm-data-table`, not round the link or the box in it, and a row of a table that has the focus has all four sides, also as a card on a narrow screen.
- What is pressed looks pressed, not as it does under the mouse: tabs, segments, boxes to tick, switches, stars, cards of `pm-kanban`, sortable rows, the entries of `pm-toc` and a row of a table that opens take the next grey, a link has a thicker line, a solid button goes a step darker. So do a box that is ticked and a switch that is on, which answered to neither the mouse nor a press.
- A card that is a link or holds one answers in every look: its line takes the accent under the mouse, and it goes in on the same grey as every other part when it is pressed. On neumorphic it did neither.
- The line of a field, a box to tick, a choice card, a sortable row and a card has one colour under the mouse, `--pm-color-accent-text`. It had less contrast than the line at rest on glass and neumorphic, and no more in dark mode.
- The line round a box that is ticked and a switch that is on goes a step on with its fill. It stayed as it was, and looked like a rim.
- What is on answers the mouse and a press as what is off does: a radio, a choice card with a radio, a segment, a `pm-button` with `aria-pressed`, the languages of `pm-code-block`, the views of `pm-scheduler` and a colour swatch. Only boxes to tick, switches, toggles and tags did.
- An open `.pm-details` or `pm-accordion-item` lets out the shadow and the focus ring of what is in it. It cut them at the top.
- A row of a list that is a `<button class="pm-list-item">` has none of the browser's own ground and line.
- The swatch in the field of `pm-color-picker` follows the corners of the field. With very round controls its own stood out of the field under the mouse.
- The heading of a `.pm-details` inside another one stays in the round box, and the bar "Show all" of a compact `pm-code-block` goes to both sides.
- Everything that can be pressed answers to the mouse and to a press: a button that looks like a link, a link in a text, a card that is a link, a sortable row without a handle, a colour swatch, the heading of `pm-collapsible`, the entries of `pm-toc`, and a small button in a row that has the mouse too, such as the one that opens the actions of a `pm-list-item`.
- What is off, or only to be read, answers to neither: handles, steps, links with `aria-disabled` and the thumbs of a slider did.
- The place a reader is at looks the same in `pm-nav`, `pm-list`, `pm-tree`, `pm-toc`, `pm-menu` and `.pm-site-nav`, and stays so under the mouse.
- A `pm-toggle` in a solid `pm-alert`, `pm-banner` or message keeps its own ground. On glass and outline the colour behind shone through it, and under the mouse it took the colour of the message.
- Rows of a table, the bar of `pm-splitter`, the handle of a column and the action in a row of `pm-tree` change over the same time as the parts beside them. They changed at once.
- Nothing stays filled after a touch, and nothing moves to the side under the mouse.
- `pm-kanban`: cards keep a round corner with a large `--pm-text-scale`.

### Changed
- Buttons in a soft `pm-alert` or `pm-banner` take a slightly lighter fill under the mouse and pressed (8 % and 12 % of the text colour, 10 % and 18 % before).
- With a `--pm-radius` above 12 px some boxes are less round, so that what stands in their corners is not cut: a `pm-list` with a border and `pm-notification-center` at most 24 px (as menus were), `pm-code-block` 32 px (48 before), cards of `pm-kanban` 32 px, `pm-data-table` 40 px (as `pm-table`). Rows, `pm-composer` and the two editors are at most 24 px round.

## 0.20.0 (2026-12-27)

### Added
- Headings and text have the line height that their script needs. In Arabic, Burmese, Ethiopic, Khmer, Lao, Thai, Tibetan, Urdu and the scripts of India, the marks of one line ran into the next, and letter spacing pulled joined letters apart. A page or an element with such a `lang` now has a least line height (1.55 for headings, 1.8 for Burmese, Khmer and Tibetan, 2.3 for Urdu) and no letter spacing. Fields and buttons keep their height, and pages in any other language stay as they were. `--pm-heading-leading-min`, `--pm-body-leading-min` and `--pm-script-tracking` change it ([typography](https://www.prismora.design/docs/typography)).

### Fixed
- `pm-ai-response`: a long run of underscores, addresses without a space between them and links that never end are read in a time that grows with their length, as any other text. 200,000 letters of them took seconds.
- `pm-ai-response`: a number of a component that is still arriving waits until it is whole. `1.5` was drawn as 1 for a moment, after its point had arrived. `parsePartial()` leaves such a number out.
- `parseMarkdown()`: `raw` of a list gives the same list when it is read alone, also for a marker without a text.
- `sanitizeRichText()` and the value of `pm-editor`: a heading that stood in another heading, and an empty first line of code, come out as a browser reads them back. Cleaning a second time changed them.
- `pm-block-editor` and `sanitizeBlocks()`: an empty list straight in a list leaves nothing. It left an empty item that a second cleaning emptied again.
- `toHex()` and `toOklchString()` write a colour that can be read for any number: an opacity below 0 is 0, and a hue has no limit.
- A theme with a number beyond any use (a `growth` or a `neutralChroma` of 1e308) gives valid CSS. It gave `Infinity` in the sheet, or an error that did not name the field.
- `<template data-cell>` and `<template data-header>`: a `{{field}}` in a `srcdoc` follows the rules of the template around it. A value fills only its own attribute or text there, an address that would run script is left out, and a script in it gets no value.
- `<template data-cell>` and `<template data-header>`: a `{{field}}` that is a part of a `style` stays one value. One that would add another declaration or load something is left out. `style="{{look}}"` still takes a whole style.
- `pm-block-editor`: what is dropped from another page or program always follows the rules of a paste, also after the app wrote the document anew while its text was being dragged.
- `pm-editor` and `sanitizeRichText()`: elements that stand in each other more than 64 deep are read as their text.
- `toMarkdown()` and the table tools of `pm-block-editor`: a table with many joined cells takes a second at most. A long word without a space is written at once, too.
- `pm-ai-response`: a form whose `action` is empty is left out, and a form never sends its fields to the address of the page.
- `prismora theme build` and `prismora add --write` write nothing outside the repository or workspace of the project, wherever its `prismora.json` or a link points, also a link whose target is not there yet. Links that lead in a circle are named. A file that you name with `-o` can be anywhere.
- A size, a ratio, a `fit` or a gap that an element writes into its style stays one value (`pm-carousel`, `pm-chart`, `pm-collapsible`, `pm-data-table`, `pm-image`, `pm-scheduler`, `pm-signature`, `pm-skeleton`, `pm-table`, `pm-transfer`, `pm-virtual-list`). Text with more in it, as another declaration or an address to load, is left out. The widths in a saved `state` of `pm-data-table` are numbers.
- `pm-scheduler` lays out a day with thousands of events at one time at once.
- `toCsv()` and the export of `pm-data-table` also put an apostrophe before the full-width forms of `=`, `+`, `-` and `@`.
- `pm-form` and the submit keys of the fields work whatever a field is called. With a field named `elements` the form was sent without its check, and one named `__proto__` was missing in `detail.values`.
- `safeUrl()` refuses a scheme that is written with character references (`javascript&colon;`), which HTML put together as text would read as one.
- `pm-code-block` and `highlight()`: code with many comments, strings or words that never end is coloured in a time that grows with its length.

## 0.19.1 (2026-12-26)

### Fixed
- `pm-marquee vertical`: pointing at an item or tapping it no longer moves the page. Where the marquee was partly above the window, the browser could scroll the page by a whole run of the items.

## 0.19.0 (2026-12-25)

Repairs in every group of elements: shadows that were cut off, late changes, double clicks, odd values, narrow screens, pasted text and drawing speed. The [upgrade guide](https://www.prismora.design/docs/upgrading#v0-19) has every step.

### Fixed
- `pm-composer` keeps the message that was being written when a person comes back to the page. After a reload it does where the browser keeps its own text boxes, as Firefox does. A form sends nothing of it, as before.
- `pm-composer` in a disabled `<fieldset>` is off, as every control in it.
- A submenu that opened under the pointer stays open when its item is clicked.
- `pm-signature` drops a line whose pointer the browser takes away (a hand that rests beside the pen, a gesture of the system).
- `pm-ai-response`: `problems` names every refused link and image once, however the answer was streamed, and no longer names one that has gone from the answer. A part that fails to draw later is named too.
- `pm-typewriter`: the Pause button is no longer part of the name of the heading, link or region around it. Keyboard and screen readers still reach it.
- `pm-code-block`: a long label ends in an ellipsis, and the whole of it is its tooltip. It sent the buttons to a second row, so a block in a narrow page grew when it was drawn and moved what is below it.
- Pages draw faster: the styles that hold an element's place before its script runs no longer slow down every other element. A page with 200 elements shows its first frame in about two thirds of the time.
- Many fields with a `<label for>` draw up to four times as fast: they find their labels with one look at the page.
- `pm-data-table`: fitting a column to its content takes about half the time in a large table. The width is the same.
- `pm-data-table`: typing in a number filter is two to three times as fast with many rows.
- The booking template opens on a day with a free time. When the next working day was full, it opened with "No free time on this day".
- `<template data-cell>` and `<template data-header>` of the tables check the address a `{{field}}` gives as every other element does: a file named `javascript-guide.html` keeps its link. A value in a `srcdoc` is text, and a `<script>` in the template gets no values ([guide](https://www.prismora.design/docs/upgrading#v0-19-templates)).
- `pm-editor` and `pm-block-editor` leave out pasted, dropped and assigned content that is hidden where it comes from: `display: none`, `visibility: hidden`, the `hidden` attribute, hidden text of Word, a font size of 0. `sanitizeRichText()` and `sanitizeBlocks()` do the same.
- `pm-editor` and `pm-block-editor` keep bold, italic, underline and strikethrough that a style gives to a paragraph, a list item, a table cell, a link or other formatting. A part of a bold or italic text that its style sets to normal stays normal.
- `pm-editor` makes no empty line of the white space between pasted blocks.
- `pm-editor`: Bold, Italic and the other text tools pressed at the end of a link are for the text beside the link in Firefox, as in other browsers.
- Long labels and long words stay inside their element on a narrow screen: buttons, alerts, banners, breadcrumbs, cards of a board, menus, lists, steps, toasts and others break the line where they were cut or made the page scroll sideways.
- Panels, menus and the command palette stay on a small or low screen, also with large text, and `pm-inline-edit` no longer makes a phone page wider.
- The colour-mode choice in `pm-theme-settings` no longer prints its labels over each other on a touch screen with large text.
- On a phone a crowded `pm-app-bar` puts what has no room on a second row, and long labels of a `pm-slider` stay on the page. With large text the buttons of `pm-tour` and `pm-zoom` stay inside their card and view.
- Firefox and Safari: the focus ring of `pm-drawer`, `pm-scheduler`, `pm-kanban` and the toolbar of `pm-block-editor` is seen whole, and the Tab key no longer takes the focus away from the search of `pm-command`.
- Chrome: arrows, thumbs and marks stand on the right side in a right-to-left block that an app makes from a `<template>`.
- A nav in one row (`layout="top"`) keeps room for the shadow of the link under the mouse, and a card that lifts inside something that scrolls keeps the shadow that has room there. Both were cut off in a line.
- A number setting that gets something that is no number (`NaN`, a text) uses its start value on every element, and the console says so once. "NaN" is never shown, and very large numbers no longer freeze a page (pin input, skeleton, pagination). `Infinity` still means no limit, or the last there is, where a number can mean that.
- A double click on the close button of a banner fires `pm-dismiss` once.
- A double click counts once where a second press did harm: a command, a day of another month in the calendar, Next in a wizard (it could submit the form) or a tour, and the button that opens a dialog or drawer. On the button of a toast it is not for the next toast.
- Enter or Space that is held acts once: the key that opens a menu, a dialog or the command palette no longer chooses the first item or presses the first button there, walks through a tour, closes toast after toast, or turns a choice on and off. In a text field it repeats as before.
- Escape ends a `pm-tour` after a press beside its card too; what is open on the page closes first.
- On a phone the sheet of `pm-cascader` is as wide as the screen, as the other sheets are.
- Escape in the field of a date, time or colour picker closes its popup, and not the dialog around it.
- `pm-dialog` and `pm-drawer` stay closed when the app closes them in `pm-open`, and `pm-command` stays open when it is opened again in `pm-close-end`.
- `pm-data-table` shows the search text, page, columns and selection that the app puts back in the event.
- The sliders of `pm-theme-settings` never show "NaN".
- A collapsible and a floating button that are opened and closed again before they are drawn no longer fire `pm-close` without a `pm-open`.
- Tooltips and hover popovers find a trigger that is added later or replaced, and new tooltip text is announced.
- A dialog or drawer that is opened again while it closes stays open.
- Removing `label` also removes the accessible name (toolbar, menu bar, tree, toggle).
- The ink of a signature follows the theme and `line-width`, a carousel that is moved keeps its slide, and a copy of a drawn AI answer shows it once.
- Input, tabs, zoom and cookie consent follow what changes after the first draw.
- A `pm-avatar-group` with more avatars than fit goes on in a second row and no longer makes a phone's page scroll sideways.
- The ring numbers of a radar `pm-chart` are drawn over the data, so no line crosses them.
- With a very large `--pm-radius`, tables, code blocks, lists, menus and panels no longer cut the text in their corners.
- Shadows are no longer cut off in a straight line by what is around them: slides of `pm-carousel`, what stands in `pm-scroll-area`, `pm-marquee`, a preview of `pm-collapsible`, `.pm-scroll-x`, `.pm-pane-body` and `data-narrow="scroll"`, cards of `pm-kanban` and a badge in a `pm-tree` label. It showed most on the neumorphic and glass surfaces, and under the mouse. `--pm-sf-room` is how far a container's shadow reaches; write saved theme files again to get it.
- `pm-banner` has the theme's round corners where it is narrower than the screen. Across the screen, and over the page of a `pm-app`, it is a straight bar as before.
- `pm-scroll-area` with `edges="shadow"`: the shadow is at the very edge and fades out at its ends, where it was a grey block beside it.
- `pm-list` with `divided`: a row on the neumorphic surface no longer rises as a square block under the mouse.

### Changed
- **Migration** `pm-scroll-area` fires `pm-scroll-end` again when there is more content than before and its end is still in view, so endless loading goes on until the box is full. Content that is replaced, or taken out and put back, does not count as more, nor do a spinner, a skeleton, an alert, or what has the role `status` or `alert`. A cleared list that is filled again fires only once it has more than it had. Ignore the event while you load ([guide](https://www.prismora.design/docs/upgrading#v0-19-scroll)).
- **Migration** `pm-form` reads a `Response` with an error status given to `waitUntil()`: its JSON `errors` go to their fields, and without them the save counts as failed (`pm-error`). Until now a resolved one counted as saved. If your app shows such a failure itself, cancel `pm-error` ([guide](https://www.prismora.design/docs/upgrading#v0-19-answers)).

## 0.18.0 (2026-12-24)

Repairs in every group of elements, and a few new props that the repairs needed. The [upgrade guide](https://www.prismora.design/docs/upgrading#v0-18) has every step.

### Added
- Sizes `xs` and `xl` for `pm-segmented`, `pm-toggle`, `pm-toggle-group`, `pm-theme-switch`, `pm-cascader` and `pm-tree-select`.
- `pm-form` fires `pm-error` when a save fails. The `errors` that a save answers with may be lists, records or texts.
- `heading-level` on `pm-card`, `mirror` on `pm-icon`, `validate()` of `pm-editor` and `pm-block-editor`, `focus()` of `pm-nav-item`, and `nonce` for `shadowRenderer()`.
- `form` on `pm-button`, typed in every wrapper.
- `keep-open` on `pm-dialog`, `pm-drawer` and `pm-command`, and `pm-request-close` on `pm-command`.
- Cards, rows and panes move without a drag or a swipe: a button on each `pm-kanban` card, the `[data-handle]` of a `pm-sortable` row, a press on a `pm-splitter` bar (`min`, `max`, back), and a "…" button on `pm-list` rows with swipe actions (`pm-list-item::part(more)`). The French and Arabic packs have the new messages.
- `pm-data-table`: "Make wider", "Make narrower" and "Fit to content" in the column menu.
- `pm-typewriter` shows a Pause button when the keyboard reaches it.

### Changed
- **Migration** React: a field with `value` or `checked` shows your state again after each event that you handle, as React's own fields do. Store the value, or write `defaultValue` or `defaultChecked` ([guide](https://www.prismora.design/docs/upgrading#v0-18-react)).
- **Migration** React, Vue and Svelte: the handler of a wrapper hears the events of its own element only, not those of the fields in it ([guide](https://www.prismora.design/docs/upgrading#v0-18-react)).
- **Migration** Angular: with `PRISMORA_FORMS` a form is invalid while a field's own value is ([guide](https://www.prismora.design/docs/upgrading#v0-18-angular)).
- **Migration** `pm-toggle` comes before the part opens or closes, and can be stopped. Only events that wait for an answer are `cancelable`. `pm-load` and `pm-error` of `pm-image` do not bubble ([guide](https://www.prismora.design/docs/upgrading#v0-18-events)).
- **Migration** The `heading` of a `pm-card` is a heading of level 2. Set `heading-level` where that is wrong ([guide](https://www.prismora.design/docs/upgrading#v0-18-cards)).
- **Migration** Arrows of `pm-icon` turn on right-to-left pages. Take out a rule of your own that turned them ([guide](https://www.prismora.design/docs/upgrading#v0-18-arrows)).
- **Migration** `pm-file-upload` with `crop` refuses a picture that the browser cannot open, and `img-src` of a policy needs `blob:` ([guide](https://www.prismora.design/docs/upgrading#v0-18-pictures)).
- **Migration** `pm-select` without a choice sends nothing with a form, as a native `<select>` without a chosen option ([guide](https://www.prismora.design/docs/upgrading#v0-18-select)).
- **Migration** Dates are Gregorian in every language, a calendar day has no time zone, and a value that is no time is refused ([guide](https://www.prismora.design/docs/upgrading#v0-18-dates)).
- **Migration** Enter no longer sends a form with several text fields and no submit button, as in plain HTML: add `type="submit"` to its button. Seven page templates have such a dialog; a copied one needs the same ([guide](https://www.prismora.design/docs/upgrading#v0-18-enter)).
- **Migration** `pm-form` says when a save fails. Cancel `pm-error` to say it yourself ([guide](https://www.prismora.design/docs/upgrading#v0-18-saves)).
- **Migration** `pm-change` of `pm-input` and `pm-textarea` carries `{ value }`. `form.checkValidity()` shows no messages, `reportValidity()` does.
- **Migration** An open dialog, drawer or palette closes when the address becomes another page's, after a cancelable `pm-request-close` with the reason `navigation`. An address that the app writes as it opens one is its own. Set `keep-open` on one that stays while the address goes from page to page ([guide](https://www.prismora.design/docs/upgrading#v0-18-layers)).
- **Migration** `pm-data-table`: a `loader` that is the same function made anew no longer loads by itself. Call `reload()` when a value it closes over changes: it asks at the end of the step, so the new `loader` may be set before or after it ([guide](https://www.prismora.design/docs/upgrading#v0-18-loader)).
- **Migration** Code is read from left to right on every page. A `<pre>` with other text needs a `dir` ([guide](https://www.prismora.design/docs/upgrading#v0-18-code)).
- **Migration** The page's stylesheet is larger, so that every element holds its room before the script. A build that stops at a CSS size needs a higher limit; `prismora init` sets one of 28 KB where the config has none.
- Fills and dots stand out by 3:1 on every surface. Write saved theme files again to get them.
- `rows` and `max-rows` set the height of a `pm-textarea`.
- `pm-inline-edit` tells `pm-cancel` whenever editing ends without a new value, also for a text that was left as it was.
- `pm-nav-item` without `href` is a button. `pm-tabs` stays on the open tab when others come or go, and opens the tab of a field that is missing.
- `pm-app`: the page behind an open drawer or a full-screen pane cannot be reached, links stop below the bar, and print leaves out floating parts.
- `pm-data-table`: `filters`, `state`, `pm-filter` and the server's query hold number filters as plain numbers in the unit of the data (**Migration** for a server that reads them, or an app that saved the typed text). `state.order` lists every column, `state.groupBy` is empty without groups. `pm-column-resize` also comes from keys, the menu and a double click. A resize handle is no Tab stop where its column has a menu.
- `pm-description-list`: `columns` is the most there are, as many as fit. In a column under 24rem a label stands above its value.
- `pm-chart`: every value on an axis has its own exact label. An unknown `type` draws bars and is named in the console.

### Fixed
- **Forms:** a page's own `<label>`, `aria-label` or `aria-labelledby` names a field. `pm-change` comes only for another value. `pm-form` leaves the focus with a person who has gone on. Send marks every wrong field, a reset clears the marks. Masks keep the caret and take the digits of every script; codes read from left to right. `pm-number-input` keeps `1.0` while typing and takes an off-step value from the app. A press on the track of `pm-range-slider` works, and a drag moves one thumb only. Slider and rating wait for limits that come late. `pm-inline-edit` saves only changes. Uploads are announced. `pm-signature` follows one pointer, at every size.
- **Choices and dates:** an older answer of a `pm-combobox` search no longer replaces a newer one. Lists stay in the window. One menu serves several buttons. A setting that cannot be used is named in the console. `pm-time-picker` reads the words for the part of the day in almost every language, and a month in `min` or `max` is its first day in every time zone. A list of 5,000 options scrolls without a pause. Times follow the language, and `pm-scheduler` prints whole.
- **Tables:** decimals and moments that arrive as text sort by value, and so do ids of more than 15 digits. A column format that the browser refuses no longer empties the table. Cell templates keep their nodes, with focus and typed text. The cards of a narrow table are never wider than it.
- **`pm-data-table`:** "Sort and filter" stands above the cards of a narrow table only, and a wide one has no empty bar in its place. Each group stands once, and `merge: true` joins only equal cells. Exported text stays text where a spreadsheet splits at ";" or tabs, and a `Date` is exported as its cell shows it. Number filters are read as the cells show numbers (`20%..30%`, `$1,200.00`). An unreadable number or date is not saved. A saved view (`persist`) comes back in every framework. The range, `aria-rowindex` and `page` of a server's rows are right. "Move left" and "Move right" are right in right-to-left pages. Double-clicking a header's edge fits the longest value.
- **Lists:** `pm-end-reached`, `pm-end` and `pm-scroll-end` come again when the reader returns to the end, for other rows, and when the content does not fill the box. The focused row of a `pm-virtual-list` stays while the list scrolls; Home, End and the Page keys take the focus along. A new row on top of a live list no longer asks for more. A ticked `lazy` item of a `pm-tree` counts. A `pm-kanban` card held with the keyboard stays held while new cards arrive. A sticky `pm-bulk-bar` stands above a tab bar and the on-screen keyboard, and hides no focused row, also in a `pm-app`.
- **Layers:** a dialog asks at every Escape, and Escape closes a native dialog that lies over a Prismora one. Menus give the focus back, scroll when long and open in their place. Tooltips and ARIA on a `pm-button` reach its control. Tours, and messages with an action, work over dialogs.
- **Navigation:** menus, contents and steps follow later changes, and pagination keeps the focus, or leaves it where the app puts it. Screen readers hear results, loading, slides and selections. Edges show in high contrast, focus rings without a theme.
- **Editors:** both keep their text when a framework changes their children, and other code can add, replace and remove nodes beside their parts. They show what is missing when the form is sent, not when a script only asks. `pm-block-editor` takes `upload` in every wrapper. `pm-editor` keeps bold and italic from Google Docs and Word.
- **Charts and AI:** a chart keeps the width of its place, also when the window changes twice within a moment. The labels of a chart never overlap, and small numbers are not shown as 0. They are measured again when a web font has come, and close values differ in the table and the tooltip. An AI answer that streams keeps focus, typed text and selection.
- **Media:** `pm-image` shows its fallback without `ratio`, and its full view loads the widest file. `pm-carousel` never widens the page, and `pm-zoom` leaves swipes to it. `pm-chat` stays at the newest message, and one step up leaves it, also while an answer comes in. `pm-indicator` is read once. `pm-stat` with a dash alone is neutral. `pm-marquee` copies show data given as properties. Bars, legends and status dots are printed.
- **Page and phone:** every element and the app shell hold their room before the script, on phones and tablets too. `pm-pull-refresh` refreshes only when nothing under the finger can scroll back.
- **Wrappers:** React writes `aria-*` and `data-*` booleans as "true" and "false". The React, Vue and Svelte wrappers render on a server without a document. Angular's `updateOn: 'blur'` checks the new value.

## 0.17.0 (2026-12-24)

Go to 0.17 directly from 0.15 or earlier: it takes back two things that 0.16 refused. The [upgrade guide](https://www.prismora.design/docs/upgrading#v0-17) has every step.

### Security
- Passwords, one-time codes and fields with `autocomplete="off"` are not kept for Back or a reload. Every other field gets its own value back.
- `pm-editor` cleans dropped content as it cleans pasted content. (`pm-block-editor` did already.)

### Added
- `@prismora/elements/hydrate` takes over the markup of a page whose elements a server drew, with what the visitor typed, ticked or opened before the script came. Apps that draw elements on a server import it once, before the elements (**Migration**: [guide](https://www.prismora.design/docs/upgrading#v0-17-hydrate)).
- Figma variables for your own theme, one file per mode: **Export → Figma Variables** in the generator, or `prismora theme export --format figma -o <folder>` ([guide](https://www.prismora.design/docs/tokens#figma)). `figmaLibrary()` and `exportFiles()` in `@prismora/elements/theme` build them.
- A misspelt theme option, a value outside of its range and a prop that takes no default are named, with the name most likely meant: in `theme build`, `theme export`, `init`, `doctor`, the console and `themeWarnings()`.
- `new ThemeController(el, { save: false })` for a preview: it changes its own element only.
- An element with a parameter in its own `style` (`<pm-card style="--pm-radius: 0px">`) draws with it, and so does everything in it. A section of a page needs `data-tune` beside the style. `pmStyle(values, element)` writes settings on an element together with that attribute.
- `ThemeController.fixedMode` names the only mode of a theme that has one. `pm-theme-switch` and `pm-theme-settings` are off then and say why. `set({ mode: null })` goes back to the page's own mode.
- For somebody who asks the system for more contrast (`prefers-contrast: more`) muted text, links and coloured text reach 7:1, and the edges of controls, marks and the focus ring 4.5:1, with every theme.
- `TEXT_PAIRS` and `UI_PAIRS` in `@prismora/elements/color`: every pair of colours that is drawn and checked.
- Tokens `--pm-sf-ring`, `--pm-sf-tone-line` and `--pm-ring-band` for the ring and lines on a surface, and `--pm-safe-x`, the inset at the sides of a phone, for full-width parts of your own.
- Totals of all rows from your server: answers of `loader` and `src` of `pm-data-table` can carry `aggregates`.
- `pm-block-editor` works from the keyboard alone. Ctrl/⌘+/ opens the options of a block, Alt+F10 the toolbar.
- Kinds `currency` and `ratio` in AI answers, and `UI_LIMITS.values`.
- The catalog knows elements by the names people use (`aka`: "snackbar", "data grid"). The site's search, `llms.txt` and the MCP server find them by these.
- `snippetSheets()` in `@prismora/elements/catalog` names the style sheets a piece of markup needs, `nearest()` in `@prismora/elements/utils` the name that a mistyped one stands for.
- `prismora doctor` names a `pm-…` class that no loaded style sheet has, every step of the setup that is open, a package that is not installed and a dead link in a plain HTML page.
- `prismora init` takes `--name`, `--secondary`, `--harmony`, `--contrast` and `--motion`, `theme generate` takes `--font`. `generate_theme` of the MCP server takes every option of a theme.
- `request()`, `keepFocus()` and `localDay()` in `@prismora/elements/utils`: what the templates use to send a form, to keep the focus where a person was, and to name a day. `data-size="cover"` lets `.pm-art` fill its frame.

### Changed
- `pm-editor` and `pm-block-editor` are marked **Beta**: browsers differ in many corners of rich text.
- **Migration**: every element has one look. Corners are round in every browser, one `size` is one height, one text size and one icon size on every control, and the mouse, a press, "off" and "read only" look the same everywhere. Look at your pages once. `--pm-corner-shape: squircle` brings the corners of 0.16 back ([guide](https://www.prismora.design/docs/upgrading#v0-17-look)).
- Every icon, cross and arrow is drawn, none is a letter of the page's font. What opens has one arrow, which turns. The focus has one ring, and all of it is seen.
- In a table a row has one colour from edge to edge, over frozen columns too. A badge column has the colours of its tones, and the name of a column stands over its values.
- What is empty says "No results" after a search or a filter, else "Nothing here", in one small quiet line. An `empty-text` of your own stays.
- **Migration**: a control with options keeps its value when the options change, and shows and sends it only while an option has it. A new list no longer moves `pm-select` or `pm-segmented` to its first option ([guide](https://www.prismora.design/docs/upgrading#v0-17-options)).
- **Migration**: `pm-data-table` keeps selected keys while their rows are away. Count and act on rows, not on `selected` ([guide](https://www.prismora.design/docs/upgrading#v0-17-selection)).
- **Migration**: `pm-change` of `pm-block-editor` fires once, when the visitor leaves the editor. To save while typing, use `pm-input`. Its documents keep list starts, joined cells, picture links and video titles: allow `start` on `ol` and `rowspan` on `th` and `td` where your server cleans them ([guide](https://www.prismora.design/docs/upgrading#v0-17-block-editor)).
- **Migration**: templates added with an earlier version miss style sheets where the app loads the foundation. `npx @prismora/cli doctor` names the import ([guide](https://www.prismora.design/docs/upgrading#v0-17-page-styles)).
- **Migration**: only what a visitor chose is saved. `state.mode` is the page's own mode without a choice, `resolvedMode` tells what is drawn. Paste the new no-flash script when `<html>` has `data-mode`. A Content-Security-Policy that allows the script by its hash needs the new hash ([guide](https://www.prismora.design/docs/upgrading#v0-17-no-flash)).
- **Migration**: a page is printed in its light colours whatever the screen shows, and a label on a solid colour with its ground. Take out a switch of the mode in `beforeprint` ([guide](https://www.prismora.design/docs/upgrading#v0-17-mode)).
- **Migration**: with Tailwind as documented nothing is lost: dividers, divided lists, groups of avatars and buttons, command rows, code blocks and tree actions keep their look, lists in prose their marks. Rules that repaired elements in Tailwind's `base` layer can go. A rule for an element belongs in no layer or after `pm` ([guide](https://www.prismora.design/docs/upgrading#v0-17-tailwind)).
- **Migration**: on a phone held sideways text and controls keep clear of the notch by themselves. A page that pads itself with `env(safe-area-inset-left)` takes that out, or sets `--pm-safe-x: 0px` on `:root` ([guide](https://www.prismora.design/docs/upgrading#v0-17-safe-area)).
- Muted text, coloured text, strong borders and the focus ring in dark mode are a little stronger. On glass and neumorphic muted text, the ring and the line of every control are a step stronger again. A step of the text colours that your theme pins stays as you wrote it.
- Edges and lines in a solid colour use the tone's mark colour, which reaches 3:1 for every brand. A very dark or very bright brand colour shines softer through glass.
- Titles that elements draw (dialog, drawer, empty state, result, wizard, board column, scheduler, notifications, cookie notice, tour, app bar) follow the theme's heading font, weight, leading and tracking ([guide](https://www.prismora.design/docs/upgrading#v0-17-titles)). `properties.css` no longer registers `--pm-heading-leading`.
- **Migration**: the count and the close button of `pm-tab` are parts (`count`, `close`) of the tab itself ([guide](https://www.prismora.design/docs/upgrading#v0-17-tab-parts)).
- **Migration**: `pm-code-block` draws when it comes near the screen. A rule for `pm-code-block:not(:defined)` becomes `pm-code-block:is(:not(:defined), :state(undrawn))`, and a script that reads its shadow tree awaits `updateComplete` first ([guide](https://www.prismora.design/docs/upgrading#v0-17-code-blocks)).
- **Migration**: elements that are put in together are styled together, so a page with many of them is ready sooner. What depends on a size, such as the short form of `pm-steps`, comes with the next frame ([guide](https://www.prismora.design/docs/upgrading#v0-17-first-frame)).
- **Migration**: in React and Svelte, what a person opened, ticked or chose stays when your app changes another prop. In React this is so without a handler: `open={false}` alone is where the element starts ([guide](https://www.prismora.design/docs/upgrading#v0-17-react-given)).
- A property takes what its attribute takes. `words="a|b"`, or `columns` and `options` as text, work as well when a framework sets them as properties. A number is written out where a text belongs, `false` is none and `true` is the attribute alone, and what a script sets before the element is defined counts. `null` and `undefined` give a property its start value back, also in Vue ([guide](https://www.prismora.design/docs/upgrading#v0-17-properties)).
- `init`, `theme` and `add` never replace a file that a person wrote. They name the file and stop. `--force` replaces it and keeps a copy ([guide](https://www.prismora.design/docs/upgrading#v0-17-your-files)).
- **Migration**: a command of the CLI stops at an option that it does not take, and names it ([guide](https://www.prismora.design/docs/upgrading#v0-17-your-files)). Before, it went on without it.
- An `error` that your code sets stops the form only for the value it was set for. A check of your own while the person types goes on stopping it, also after the form was saved.
- `pm-phone-input` has `autocomplete="tel"` by default, so a number from another country keeps its calling code. It was `tel-national`. A `+1` or `+7` number that is too short or too long is not valid.
- Without `aggregates`, the total row of a server page says "Total of this page".
- A swipe over `pm-sortable` scrolls. Holding a row picks it up, and a `[data-handle]` drags at once. The page scrolls on over scroll areas, virtual lists and chats that have nothing more to scroll.
- Tab leaves `pm-block-editor` where nothing can be indented. Escape, then Tab, leaves it from anywhere.
- A command palette with thousands of entries draws the first hundred, and more as the list is scrolled or walked through.
- `.pm-bento`, `.pm-choice-grid` and `.pm-cluster > .pm-grow` leave no row half empty ([guide](https://www.prismora.design/docs/upgrading#v0-17-layout)). A breadcrumb stays on one line, long words break, a list row that opens nothing shows its whole description, and a link to a section lands below a sticky header.
- `defineTheme` names a misspelt option in the types, at any depth, also in `pins` and `typography.font`. What it gives back is a `ThemeConfig`, so an option that you read from it can be missing: `theme.typography?.font ?? 'inter'`.
- `pm-nav auto-current` follows the address while the page stays, so a navigation that outlives the pages of a client router marks the page that is open. A call of `syncCurrent()` after each change of page is no longer needed.

### Fixed
Forms
- What a script sets on a field counts at once for `FormData`, `checkValidity()` and `requestSubmit()`, also new `options`.
- Enter presses the first submit button of the form, also one outside it. A `loading` button does nothing when pressed, and says that it is busy.
- After `form.reset()` the field, the form and the state of the app agree in React, Vue, Svelte, Solid and Angular. `readonly` works in the Svelte and Angular wrappers.
- An option with an empty value never meets `required`. `options` takes numeric ids and plain strings.
- `pm-tree-select` takes the match on Enter after a search. Every level of `pm-cascader` can be reached by touch.
- `pm-pin-input` is one Tab stop, and a pasted code fills every box.
- `pm-phone-input` reads a number as people write it: the zero before the area code, `(0)`, `00`, `011`, and calling codes without a plus.
- `pm-signature` exports all of the ink when the pad is hidden.

Dates
- A date without a time stays its own day in every time zone, in `formatDate` and in table columns with a `timeZone`.
- `pm-date-picker` reads a date with the month in words in any order, in the page's language. It refuses a text that can mean two dates.
- The arrows of the calendar keep the focus at the last month that `min` or `max` allows.

Tables and lists
- An edit, the focus and an open list stay with their row when rows arrive, leave or move. Nothing half typed is saved when your page hides or removes the table. A sort keeps what a column's `format` drew with its row.
- Rows with `row-clickable` open with the keyboard. Tab always reaches `pm-tree`.

Text editors
- `pm-editor` leaves a word alone while a keyboard composes it (Android, Japanese, Chinese, Korean, accents). It works inside a shadow root.
- The list buttons keep the caret and make one plain list. Undo and redo go through typing, formatting, lists, pastes and drops.
- A document that is only opened is sent as it was stored. The text is there again after Back or a reload.
- A table behind an unclosed paragraph is a line of its own in `pm-editor`.
- No command of `pm-block-editor` loses text, nesting or pictures. A click or a tap ticks a checklist box, and setting the same document again keeps the undo steps.
- The link boxes take `example.com` and mail addresses, refuse what is no address with a message, and leave your form alone.
- `pm-block-editor` answers a letter in a document of 2,000 blocks in 12 ms instead of 47.

Navigation and overlays
- Buttons, rows, navigation items, breadcrumbs, pages and commands follow any address again, such as `sms:`, `webcal:`, `blob:` or one of another app, and offer calendar entries, contacts, archives, sheets and media from `data:` addresses. Since 0.16.0 they did nothing. An address that runs script is still left out.
- The command palette asks for each word that is typed, in any order, and ignores accents. Results that arrive late keep the highlight, and a screen reader hears how many there are. It opens on the first command that can be chosen, forgets commands that are taken away, and closes on Escape with its exit and all of its events.
- Shortcuts work on keyboards of another script, such as a Russian or an Arabic one: in the palette, the editors, `pm-transfer` and `hotkey()`.
- `pm-toolbar` is one Tab stop, and the arrow keys reach every control that is shown. Escape closes what is open inside a bulk bar, a detail pane, a table cell or a dialog first.
- On phones in native mode, a press beside a sheet closes it and reaches nothing on the page. A finger swipes a sheet down to close it, but signing, picking a colour or cropping in it does not drag it.
- `pm-cookie-consent` keeps switches that are not saved yet. An open notification centre no longer takes the focus when the page starts.
- A message that goes gives the focus back to where it was, also to a list or a result that `keepFocus` had given it to, and its action runs once, also after a double press. A dialog that is closing takes no second press, and `close()` on one (or `hide()` on a banner) waits until it has closed.
- Escape gives the focus back to the button that opened a menu in a table row, a column menu, the column picker or the flyout of a compact navigation.
- The arrows of `pm-tabs` raise no "ResizeObserver loop" error any more.

Look and themes
- A named theme takes every option. `radius`, `density`, `motion`, fonts, `currentMark` and `components` had no effect there.
- A section with its own `data-mode` or `data-theme` draws its text, accent, scroll bars and selection in its own colours.
- A theme config with `surface: 'glass'` has the darker muted text that glass needs.
- Links, muted text, code, buttons, a spinner and the focus ring are readable in a solid alert or banner, a message of one's own, a tooltip and on `pm-bg-*-solid`. Links there take the stronger text colour of that ground and keep their line. The ring shows over a picture (carousel, image, comparison, floating button). Selected text there has the two colours of the ground the other way round.
- The line of a toggle, a step, a drop zone, the boxes of a tree and a checklist, carousel dots, empty stars and outlined buttons in a colour shows on glass and neumorphic.
- The placeholder of a combobox follows the theme. The bar of a code block on dark glass, the close button of a zoomed picture, labels on gradient buttons and a chosen day that is disabled are readable.
- `sharp`, `rounded` and `soft` corners inside `pill` set both numbers.
- "System" and the app's own theme can be chosen again on a page written with `data-mode` or `data-theme`, and the sliders of the settings start at the theme's values.
- No part fades from the old colours when the mode or the theme changes.
- Importing an element no longer changes markup with Prismora's classes. With `base.css` alone an AI answer has its text and layout.
- Two pictures of another shape fill `pm-compare`.
- With `foundation.css` or `prismora.css`, a theme file of an older release coloured sliders, progress bars, meters, charts and dots violet. Run `prismora theme build` after the update.
- Any text is a theme name ("Smith & Sons", "Ocean (dark)", other scripts). An error in a theme config names the field and what it takes.
- `createTheme` works for the document of a frame or a second window.
- In forced colours (Windows high contrast) you see again what is chosen, ticked or off, and every bar, dot, line and arrow: menus, tables, sliders, progress, uploads, steps, carousels, the colour picker.
- A link that looks like a button gives under a press as softly as a button.
- Compact highlighted code, and every code block on a touch screen, keeps its height when it is drawn.

Charts, media and AI answers
- A missing value in charts and sparklines is a gap at its own place and says "No data".
- One bad part, a field of any name or an address that is cut anywhere no longer hides, hangs or breaks an AI answer. Refused addresses are listed in `problems`.
- A slide of `pm-carousel` keeps its own role and name. Every link and button of `pm-marquee` that a visitor sees works.

Servers and frameworks
- Elements that a server drew in another language, time zone or month end look as the browser draws them.
- A combobox of links shows its current link before its script runs.
- An element whose script is ready before its markup has arrived waits for it.
- In React, `hidden={false}` no longer shows again what a script hid before the element was loaded, and a render writes only what has changed.
- The elements work on pages with Trusted Types. Allow the policies `lit-html` and `prismora`. Only the two text editors need the second.
- An element keeps the class its styles hang on when your page writes its `class` anew. The page's own CSS decides the display of `pm-form`, `pm-nav-filter`, `pm-context-menu` and `pm-tour`.
- Elements built with an app's ES2022 library compile, and so do all examples in React, Vue, Svelte, Solid and Angular. They read like the page, with no lost space around a link.

Tools
- `--dry-run` of the CLI works for every `theme` command and `add`, and `--config` names the config that `build`, `export` and `doctor` read.
- A second `prismora init` with other answers changes the lines that the first one wrote. It finds the entry of an `index.html`, Next layouts per language or section, Astro layouts of any name, the entry of Qwik, pages without `<head>`, and packages of a workspace. Every other line of your files stays as it was written. The theme goes below base styles that your app loads already, and `doctor` says when nothing loads it.
- Code from `prismora add`, the MCP server and `snippet()` imports the style sheets of its classes. Angular gets them in the global stylesheet.
- `validate_markup` and `prismora validate` accept correct code of every framework, of Lit and of server templates, leave components of other libraries alone, check HTML in `innerHTML`, and say which name was meant for an unknown element or attribute.
- `prismora add` keeps the attributes that your project has on `<html>`, in HTML and Astro pages too. The page of a template shows all of its files.
- The preview of the generator is the theme it exports. A link is opened as it was sent, the theme it replaces is in the History, and saving never replaces another theme. What you press while the page still reads the link counts, and your saved themes stay, also with two tabs open. A logo as SVG gives its colours. Export in the display settings has the whole look of the page.
- The site's search finds a page by every word and by everyday names, written as one word too, and opens faster. The galleries keep their search and filters in the address, and Back brings them again.

Templates

- Every form says when a request failed and can be sent again, its fields have names, and it uses POST. The focus stays where a person was, also after a row is deleted or a step changes.
- Numbers, totals and dates on a page agree with each other. No text is cut or lies over another from 320 px on, and filter bars stay on one row. What you typed stays when a dialog closes while it sends or when you open another message, and an answer that comes late changes nothing that was done since. Copy the templates with a form, `orders`, `tickets`, `customer`, `calendar`, `inbox`, `chat`, `assistant`, `wallet`, `api-keys`, `careers` and `grouped-settings` again to have this in your app.

## 0.16.1 (2026-12-22)

### Security
- A `pm-nav-item` in the tab bar, the rail, the icon sidebar and the top row leaves out an address with a script scheme (`javascript:`), as the sidebar does since 0.16.0. Upgrade if your navigation comes from data that other people can edit. <!-- docs: none, a fix with no new option -->
- Versions before 0.16.0 also followed such addresses in buttons, list items, notifications, commands and combobox options. They get no fix of their own: use 0.16.1 or later. <!-- docs: none, a fix with no new option -->

### Fixed
- Restore `create-prismora` to the release workflow so npm and Bun use the matching CLI for project setup.
- Keep the homepage cards and their badges readable at every scroll position in both colour modes.

## 0.16.0 (2026-12-22)

### Security
- The links of buttons, list items, notifications, commands and combobox options leave out an address that runs script. Update to 0.16.1 or later, which covers navigation items as well ([GHSA-pg62-q874-77r9](https://github.com/axxra/prismora/security/advisories/GHSA-pg62-q874-77r9)).
- A theme from a link or from another person is checked before it becomes CSS. Update to 0.16.0 or later ([GHSA-mwfw-wv3g-64m9](https://github.com/axxra/prismora/security/advisories/GHSA-mwfw-wv3g-64m9)).
- `pm-ai-response` holds an answer to the controls and the size that it allows. Update to 0.16.0 or later ([GHSA-j9pr-5grh-4jmh](https://github.com/axxra/prismora/security/advisories/GHSA-j9pr-5grh-4jmh)).

### Added
- Use `@prismora/elements/css/base.css` with a complete theme for essential styles. Layout helpers and typography are optional imports.
- Select Lit server-rendered elements per route with `shadowRenderer` from `@prismora/elements/ssr`. The [SSR guide](https://www.prismora.design/docs/ssr#declarative-shadow-dom) lists all 85 shadow, 18 light DOM and 27 browser-rendered controls. Importing the entry alone registers no elements.
- Cross-check the rendering groups against the published manifest. Browser tests now verify node identity across the supported shadow catalogue.
- Inspect `imports.byRoute` with `prismora doctor --imports --json` for tag creators, source lines, registration owners and confidence. A literal Fyrqo registry entry that overlaps an eager import is flagged on affected pages.
- The [Fyrqo guide](https://www.prismora.design/docs/frameworks#fyrqo-typed-elements) shows HTML and typed JSX side by side, application text props alongside manifest attributes and an optional static rendering example tested with delayed JavaScript.
- Use `isEmailAddress` from `@prismora/elements/utils/validate` for the shared single-address check in form templates.

- Set `pm-ai-response.types` and `.actions` before streaming to enforce the same catalogue policy on Markdown and structured answers. Validate incoming themes with `parseThemeConfig`.
- Use `--pm-tone-mark` for controls drawn on a track. Multi-series charts have eight independent light and dark colour pairs and matching line and legend dashes.

### Changed
- **Migration**: the text of `noFlashScript` changed. A Content-Security-Policy that allows the script by its hash needs the new hash ([guide](https://www.prismora.design/docs/upgrading#v0-16)).
- **Migration**: in the wrappers, a tag with a `pm-remove` handler and a tab with a `pm-close` handler stay until your app removes them ([guide](https://www.prismora.design/docs/upgrading#v0-16)).

### Fixed
- Keep scroll fades relative to the root font size with valid property registrations. Identify the command search field for browsers.
- Type-check individual component and source stylesheet imports in consuming applications. Packed bundles include third-party notices.
- Keep test jobs read-only, publish the tested archives, and preserve the latest npm channel when releasing a patch on an earlier line.
- Keep international phone digits, input composition, read-only PINs, selected options, step values and submitted forms consistent through edits, data replacement and disabled states.
- Preserve local calendar days, localized date and time input, table edits, selection and server paging. Fit out-of-hours appointments into the scheduler.
- Keep editor selection and rich text during paste or controlled updates. Retain relative links, filter unsafe link and swatch values, and validate shared theme data before it becomes CSS.
- Preserve relative indentation and tabs in code snippets. Copy excludes action buttons.
- Keep controls keyboard reachable after a list update. Nested overlays, action toasts, touch panning and app-managed refresh now respect the current interaction. Account for bottom bars and right-to-left controls.
- Bound malformed chart and AI inputs, preserve mixed-sign stacks and zero totals, and keep password fields out of the AI catalogue.
- Audit rounded text and UI colours, including solid labels in high contrast. Restore authored mode and theme preferences. Keep named palettes independent and follow the nearest surface.
- Restore wrapper defaults and callback refs. Leave controlled removals to the application and isolate nested model events.
- Respect Nuxt configuration, Sass modules, Tailwind layer order and the project package manager. Refresh managed agent notes and honour `--json -o` for theme generation and import. MCP theme tools return concise results with `includeCss` available on request. Large page scaffolds provide a follow-up call for supporting files.
- Preserve initial form state and identifiers across server rendering and hydration. Keep hidden input adornments out of layout before upgrade.
- Keep missing registrations with the callback or component that creates the tag. Trace chained aliases, local `baseUrl` imports and shared dependencies inside deferred features before recommending an import.
- Refresh the build, test, example and workflow dependencies together. Treat an interrupted type check as an error.

## 0.15.0 (2026-12-22)

### Added
- [Opt-in Lit SSR](https://www.prismora.design/docs/ssr#declarative-shadow-dom) for buttons, alerts and progress indicators, with a browser fixture that checks hydration, dimensions and event delivery.
- [Figma variable files](https://www.prismora.design/docs/tokens#figma) for light and dark modes and a repository command to export custom themes.
- [Compact AI prompts](https://www.prismora.design/docs/ai-responses), restricted component and action lists, and an offline evaluation tool. The MCP tools accept the same restrictions.
- The [element manifest](https://www.prismora.design/docs/upgrading) lists replacement imports for former packages and includes elevation in the design context.

### Changed
- Native controls such as menus, popovers and app shells no longer import the shadow template renderer. Large data tables skip duplicate first-page processing and calculate column aggregates in a single pass.

### Fixed
- The generator keeps the served preview on phones and remembers the selected view across resizes. Dialog transitions in framed previews wait for the sheet to reach its destination before reporting completion.
- Initially open swipe rows measure their actions after mounting and follow label and font changes without a second render. Cancelling a gesture preserves the previous side.
- Open date and time pickers follow their field again when moved between containers. They release their drag and positioning listeners on disconnect.
- Initial slot assignment and repeated locale writes no longer redraw unchanged controls. Cards, navigation and list rows still react to content changes. Server-rendered buttons avoid duplicate padding and progress labels are stable across requests.
- Generated templates preserve Solid bindings and Svelte slots. Navigation, billing, settings, checkout, onboarding and file controls respond to property updates. The pricing template centers the featured plan when a phone layout is activated after startup. Preview frames keep their controls across appearance changes and accept late startup.
- AI validation enforces nested properties and explicit empty allowlists. Streamed updates retain matching nodes. CLI and MCP theme inputs share the control ranges. Storage synchronization, cancellation cleanup and grouped collection keys handle edge cases.

## 0.14.3 (2026-12-21)

### Added
- Server-rendered headers can use `themeSwitchFallback()` from `@prismora/elements/theme` inside the default `pm-theme-switch`. The icons and the saved mode are visible while the component loads. See [Selecting modes and themes](https://www.prismora.design/docs/theming#selecting-modes-and-themes).

### Fixed
- The homepage install command and package choices are visible on first paint. The code block keeps the saved package manager, including choices from earlier versions of the site. <!-- docs: none, homepage behaviour -->
- The Corners and Density sliders in component and template previews now follow a continuous drag and keep keyboard focus in the Appearance popover and phone preview sheet. The change count stays in place without shifting the slider under the pointer. <!-- docs: none, restores the existing preview controls -->

## 0.14.2 (2026-12-21)

### Fixed
- Import diagnostics recognise static JSX `innerHTML` in generated routes. Dynamic HTML remains uncertain. The default token import works without a local CLI or a generated palette. When adding a full theme to a Fyrqo starter, init replaces the standalone token import in the global stylesheet.
- Generated themes keep their cascade without descending-specificity lint warnings. Site headers keep their compact menu until 60rem to give navigation and search room.
- The docs and agent index explain which attributes and properties each element supports. Search finds CLI flags, stylesheet names and localization.
- The generator serves the first preview with a prebuilt palette. It loads export tools on demand, opens settings when requested on phones and delays offscreen analysis. Template previews load their own data and behaviour. The site loads fewer styles and closed panels on first visit. The site matches local fallback fonts to its body text and uses system monospace for inline code. CI checks delayed fonts and measures mobile Lighthouse on cached browser runs too.

## 0.14.1 (2026-12-21)

### Fixed
- On narrow phones the theme generator keeps Export within reach when History gains a count. The controls wrap when the available space runs out.
- On the theme generator page, the lower component examples load as they approach the screen or when focus enters the preview. The site and the Fyrqo example use Fyrqo 0.20.1.

## 0.14.0 (2026-12-19)

### Added
- [Component languages](https://www.prismora.design/docs/localization) with optional Arabic and French packs, typed custom messages and overrides for a page, section or individual element. Plain HTML can use `Prismora.provideMessages`. The custom elements manifest and API reference identify translatable attributes.
- Select and combobox keep the language and direction of multilingual options. Search by label, alias, language tag or value in the searchable picker.

### Fixed
- Open dialogs and drawers keep their own heading and actions without adding a second page banner or footer landmark.
- Empty virtual lists expose the localized empty state as a status and become focusable lists when rows arrive.
- Retained controls follow changes to `lang` and `dir`. Date and number displays, open pickers, editor toolbars, accessible names and validation errors update without resetting form values.
- The Fyrqo example keeps the notification setting when the name field loses focus and uses CSS alone for its static badge.
- A cancelled swipe keeps its toast. Dismissing an old toast cannot remove a newer one that reused its ID. Stacked notifications read layout together.
- Component imports share the shadow reset and load tone and layout rules only where needed. The standalone build groups styles for better compression.

### Migration
- Custom classes extending `PmElement` that use Prismora layout utilities or apply `data-tone` inside their own shadow root can include `sharedStyles` from `@prismora/elements/base`. Normal component and page CSS imports stay the same.

## 0.13.0 (2026-12-19)

### Added
- Load `@prismora/elements/css/foundation-core.css` with a complete generated theme for selected components. It leaves out the default theme and keeps the layout, typography, motion and tone rules. New bundled starters use this pair. Standalone HTML keeps all component classes with `core.css` and the generated theme. Existing imports keep working. See the [stylesheet guide](https://www.prismora.design/docs/theming#stylesheets).

### Fixed
- `prismora doctor --imports` follows explicit local imports into additional source folders. It explains skipped links and groups related findings in the terminal. JSON retains each finding and links it to the source of uncertainty. An unresolved import on one page no longer hides a missing registration on another.
- Generated templates now register the icons and controls that their scripts create after the first render. This covers feedback actions, additional rows, filters and later states across the CLI, MCP and site examples.
- Standalone HTML pages written by `prismora add` now use native JavaScript paths and the installed standalone runtime. Their HTML contains only the icons each template imports. Pages in subfolders keep their stylesheet, theme and script links. Bundled HTML and Astro pages with their own generated theme omit the default palette.
- The site generator keeps your theme when a shared link is unreadable. Leaving the editor saves your latest edit without adding its link to the next page. Sharing still works with full browser storage, and a failed save or copy reports the problem.

## 0.12.9 (2026-12-18)

### Fixed
- The data table restores each column once when a saved order contains duplicate or obsolete keys. Moving a column to a missing target leaves the order unchanged. The picker reuses the table's ordered and visible columns.
- Script preloads and unrelated head updates no longer trigger theme reads on every mounted component. Adding, editing or removing a stylesheet still updates defaults.
- The generator keeps the visible preview and its form values when a smaller window takes it from two panes to one.
- Opening a changelog section by its link keeps the section and the docs menu aligned as the page finishes loading in Firefox.
- The browser catalog and framework snippet generator use compact lookup tables. Tools can still import the complete API manifest explicitly.
- The theme generator sends only the choices for its editable defaults. It shares the two palettes with the contrast report, loads phone colour pickers when the settings open and gives preview headings their correct level.
- Document styles are installed once even when the same sheet is supplied twice in one call.
- Marquees and typewriters suspend in hidden tabs. Marquees also pause offscreen and carousel autoplay releases its timer. These components respect the nearest motion preference, including after slot reassignment, and keep the user's pause.
- A named theme with its own surface now keeps it inside a different surface when the generated theme follows the default stylesheet. A surface set directly on the element still wins.
- Changing a scoped class or inline theme now updates mounted components across shadow hosts. Explicit overrides keep their values. A local change leaves unrelated components alone. Mounted siblings read their defaults together before writing styles. The shared shadow stylesheet now expands the repeated tone rules once when loaded.
- `prismora doctor --imports` distinguishes type-only re-exports, follows package import patterns and local TypeScript or JavaScript path aliases and flags eager registrations with no visible use or only dynamically imported tags. The audit remains optional and read-only.
- The site defers offscreen motion and gallery loading effects. The pause controls work over page content, stay in sync and also stop the illustrated theme changes. Narrow screens keep the background glow without moving lines over the text.
- The theme generator now loads just the toast helper for notifications. Narrow headers wait for a wide screen before registering the desktop menu and colour switch. The site loads search, header drawers, theme controls and export tools on first activation, including keyboard shortcuts. It downloads the icon index only for name-based icons.
- The site uses Fyrqo’s production preview, with compression, the built security policy and automatic port selection. To request a port, use `bun run preview --port 4173` in `apps/site`.
- Site asset generation keeps unchanged files intact and drops stale icons, fonts and styles. Type checks update only the generated imports.
- The site pairs its generated theme with `core.css`, so each surface is defined once. It preloads the main text font, links page-specific styles only where needed and defers layout of the homepage component grids, code sample and icons until they approach the screen.

## 0.12.8 (2026-12-18)

### Fixed
- Highlighted code keeps its font size when the code block loads. The fallback applies the theme's code size once, including when registration is delayed.

## 0.12.7 (2026-12-18)

### Added
- Run `prismora doctor --imports` for a read-only registration audit. The JSON output connects package-wide, shared and potentially missing registrations to page files. Allowlist intentional module paths with `--allow-imports`.
- The Fyrqo example demonstrates a shared shell, visible section and activation-only dialog. The motion guide shows how to keep touch targets still.

### Fixed
- An indicator moves its accessible description to the inner control when a wrapped custom element loads late and clears it when the control is removed.
- The docs index skips headings inside code examples. Site components load without replacing the browser registry, and unknown tags no longer request every component.
- Adjusting theme controls skips motion checks and leaves unchanged theme attributes alone. This avoids forced style reads and repeated notifications to attribute observers during tuning.
- Display settings and install instructions work when browser storage is blocked. The site releases theme subscriptions when the header unmounts.
- Following a site link loads components as they appear. The homepage loads the example controls as they approach the viewport. The palette builder loads only for custom colours.

## 0.12.6 (2026-12-17)

### Fixed
- Named themes using the same surface now share shadow and surface formulas in generated CSS. Each theme still resolves its own colours, shadows and style settings.
- The site renders Display settings controls on first open. Saved colours still apply on every page, including visits where the drawer stays closed.

## 0.12.5 (2026-12-17)

### Fixed
- Segmented controls keep their overflow arrows and selection indicator in sync after removal and reattachment. The first indicator measurement waits for layout.
- The homepage shows its heading, lead and actions immediately while the decorative backdrop animates. Its catalogue and icon samples stay in the HTML without a second copy in the island data.

## 0.12.4 (2026-12-17)

### Fixed
- The runtime icon loader now shares 47 small groups across 1,111 icons. Named imports still allow bundlers to remove unused drawings. Unknown names make no request.
- Registering an icon updates only matching elements. Explicit registrations win over pending requests, and icons refresh after reattachment.

## 0.12.3 (2026-12-17)

### Fixed
- Dialogs, drawers and command palettes wait for attachment before opening. Removing a file upload while its image loads cancels the pending crop dialog.

## 0.12.2 (2026-12-17)

### Fixed
- Divided lists follow the frame's inner corners on hover, focus and selection. Hidden rows, swipe actions and changes to the theme or dividers update the corners without remounting.
- Choosing an older release keeps the changelog picker in view as the list grows.

## 0.12.1 (2026-12-17)

### Fixed
- Existing elements follow changed theme defaults after stylesheet swaps. Explicit variants keep their value.
- Fyrqo projects receive TSX in CLI previews, JSON and MCP tools. Setup wires theme generation into standard scripts and adds Fyrqo guidance for agents.

## 0.12.0 (2026-12-17)

### Added
- `prismora add dashboard --write` in Fyrqo writes a server-rendered route with an island for its controls.
- Filter the template gallery by tag alongside search and category.
- A dedicated [CLI reference](https://www.prismora.design/docs/cli) for setup, theme generation, templates and diagnostics.

### Fixed
- Code variant switches use constructed stylesheets in modern browsers. The site limits inline style blocks to the hashed layout CSS.
- Framework snippets import brand marks from `@prismora/icons/brands`, including names beginning with a digit.
- `prismora init` follows custom Fyrqo source and route folders and preserves existing head expressions. Dynamic configuration gets manual instructions. The standard strict starter keeps Trusted Types enabled and allows the Lit policy.
- Scroll wide documentation tables with a keyboard on narrow screens. The header keeps its controls on screen on smaller phones in both layout modes.
- Agent instructions now use the wrapper paths under `@prismora/elements`.

## 0.11.1 (2026-12-17)

### Fixed
- Hover on a table row or an accordion heading changes the fill and no longer raises the row. On the neumorphic
  surface the raised row was a square block whose shadow fell past the rounded edge of its table or accordion.
- A part inside a well (a segment, a tab among pills, a menubar or toolbar button, the switch's knob, the code
  block's language switch) keeps a rounded corner: its well's corner less the space around it, never under the chip
  corner. With the default 8 px radius it was 3 px, nearly square beside every other control. A theme with square
  corners keeps square parts.

## 0.11.0 (2026-12-16)

### Added
- Typed settings for elements and layouts: every custom property a part reads (`--pm-dialog-width`,
  `--pm-listbox-max`, `--pm-docs-measure`, 110 in all) is in one typed list (`INPUTS`, `@prismora/elements/theme`)
  with its kind of value, its default and what it sets, listed on the theming page. `pmStyle()` and `PmStyle` take
  only the right kind of value for each (`'40rme'`, a length for a duration or an unknown name does not compile), and
  a test fails when a stylesheet reads a setting that is not listed or falls back to a value the list does not state.
- `@prismora/elements/css/properties.css` (opt-in): registers the 50 settings a browser can type with `@property`, so
  a value of the wrong kind gives the default instead of breaking the part. Measured: no difference in style work on a
  page of 5,000 elements (42.1 ms with it, 43.2 ms without).
- `--pm-command-top`, `--pm-command-width`, `--pm-crop-width`, `--pm-nav-distance`: settings for what was fixed.
- A row that swipes: `<pm-scroll-area orientation="horizontal">` keeps what is in it on one row (a wrapping row of
  buttons, chips or tabs no longer needs `flex-wrap: nowrap` written by hand), and the reader swipes or scrolls it.
  `arrows` adds a button at each side, shown only while more is hidden past it, that moves the row by most of its
  width (themed as a floating control, never taller than the row; a pointer's help, so not a tab stop, as the box
  itself scrolls with the keyboard). `when` is a media query for when it is a scroll area at all:
  `when="(width < 40rem)"` swipes on a phone and lays the content out as usual on a wider screen. Without `when`, and
  with that phone width, the row is one before the script runs, so nothing moves when it starts.
- `currentMark: 'pressed'` (and `data-current-mark="pressed"`): where you are is drawn as a key that is on: the soft
  fill, pressed in by the surface (`--pm-sf-line-press`): sunk in on neumorphic, the fill alone on a surface that
  draws no press. Every element that marks where you are draws it: the table of contents, side and top navs, the tab
  bar, tabs, the site header nav, menus of places, list and tree selection. The other marks draw as before, and a theme
  built before this release draws as it did. The site uses it.

### Fixed
- A setting an app makes is never undone by a part: checkbox, radio and switch sizes, dialog sizes, the command
  palette, the crop dialog, lists in selects, pickers and the block editor, and description lists set
  `--pm-check-size`, `--pm-dialog-width`, `--pm-listbox-max` or `--pm-dl-label` on themselves, so one set on the page or
  a section did nothing there. Sizes now scale the app's value; context defaults are private. The icons
  (`--pm-chevron`, `--pm-check-mask`, `--pm-dash-mask`, `--pm-icon-alert`) were set on every element's `:host`, so an
  app's own icon never reached an element's shadow root. A test fails a component that sets a public setting.
- `pm-carousel` wrote its default `per-view` (1) inline, so `--pm-carousel-per-view` set in CSS (3 on a wide screen,
  say) never applied: without the attribute it now follows the stylesheet, read again when its width changes.
- Fixed sizes in components that are theme tokens now (a gap of 2px, 3rem, 1.25rem, a dot centred on its line).
- A `.pm-button` that is on (`aria-pressed="true"`) stays pressed, as while it is held, in its highlight fill: sunk in on neumorphic, tinted on every surface, for every variant and for
  icon buttons. `aria-pressed="false"` and a plain button look as before. For an on/off button with its own state, use
  `pm-toggle` (`pressed`, `pm-change`).
- Site: the header's phone layout switch shows its words only where they fit (from 33rem): from 448 to 499 px the page
  scrolled sideways. A test resizes one page from 1024 down to 320 px and checks the header at every 8 px.
- Docs layout: contents that collapse (`<pm-toc collapse>`) keep only their button's room until the element starts,
  whatever order the sheets load in. With toc.css loaded after site.css (as an app importing parts may), the links
  showed in full and then folded away: the article moved up 148 px on a phone (Lighthouse CLS 0.13).
- Docs layout: whatever follows the pager (an "edit this page" line, a button) stands apart from it. Only a button or
  a cluster did: a link touching the pager's cards was a touch target too close to them (WCAG 2.5.8).
- Site: the getting-started steps are nested under "Or set it up by hand" in the page's outline and its contents.

## 0.10.0 (2026-12-16)

### One look, the theme's
- Every element follows the theme's corner, border, type, focus and motion settings: corners take the surface,
  control or chip role (circles and hairlines aside), an inner corner is its box's less the gap, borders are
  `--pm-border-width` or `--pm-border-width-strong`, type sizes come from the type scale, heights, padding and gaps
  from the control-height and space tokens, rings from `--pm-ring`, and loops run at named speeds (`--pm-loop-spin`,
  `-pulse`, `-sweep`, `-blink`). A test scans every stylesheet and element style for a literal, with a short list
  of reasoned exceptions.
- A theme's component defaults (`components: { tabs: { variant: 'pills' } }`) draw exactly as the same attribute:
  the element reflects what it is to `data-<prop>` and its styles key on that. Tabs with pills draw one mark.
- One way to show where you are: `currentMark` in a theme (`track`, `bar`, `soft`, `pill`; `data-current-mark` on a
  section) marks the current item of the table of contents, a nav, tabs, a tab bar, a menu of places, a list and a
  tree the same way, with one mark each, from `--pm-current-fg`, `-bg` and `-mark`
  ([where you are](https://www.prismora.design/docs/theming#current-mark)).
- A box that scrolls keeps room inside its edges for the focus ring of what is at them (`--pm-ring-room`): the docs
  page list, the contents column, a scroll area, a carousel. What only a script focuses (a page's title after a
  client-side page change) shows the ring after the keyboard, not after a click.
- Fields share one box: a native select, `pm-select`, `pm-combobox`, an input and a search field have the same
  height, padding, border, corners and ring at every size. A compact code block keeps the block's corners and well;
  a collapsed one scrolls sideways.
- A ghost button is drawn in the page's text unless a tone is written; the accent is for solid, soft and link.
- Nothing sticks out on a phone: the docs layout, the site patterns and the contents never grow past the screen (a
  long heading is cut with an ellipsis), a heading's link sits inside the column where there is no margin for it, a
  table straight in its frame scrolls, and a code block's bar wraps. On touch screens every control, link row and chip
  is a 44 px target (a link button and a short chip included), a tag's remove button wins over what touches it, and
  an open collapsible no longer cuts what reaches past its content. `pm-toolbar` takes `wrap` to wrap instead of
  scrolling.
- Page chrome holds its look before script: a theme switch draws its well, a segmented control has its
  touch size, and a shortcut written for both
  keyboards (`.pm-key-apple`, `.pm-key-other`) shows the right one from the first paint (`APPLE_KEYS_SCRIPT`).
- `followNavigation()` follows a router's own start and end events: the page-change animation and the busy bar
  (`data-busy`), the marker removed once the browser has finished the animations
  ([following a router](https://www.prismora.design/docs/transitions#router)). A menu item takes a note at its end
  (`.pm-menu-note`), for a version switcher.
- The page change (`data-page-transition`) moves the window's picture of the page, not a picture of the whole
  `main`: on a long page a browser took main's picture whole, which made Safari's page change slow and
  memory-hungry and made Chrome give up on it ("Snapshot capture failed"). It looks the same; the header and a
  side list still stay where they are.

### Parameters instead of presets
- Corners, space, type, icons and motion are numbers you can set to any value, at build time or at runtime: the base
  radius (`--pm-radius`) and the ratio of each corner role, density, spacing, control height, the type base size and
  scale ratio, heading weight, body and heading line height, letter spacing, inline code size, icon size and stroke,
  and the duration scale. Each is a custom property Prismora never declares, read with its default, and the theme
  config takes it as a number (`radius: 12`, `space: { density: 0.9 }`, `typography: { headingWeight: 700 }`,
  `icon: { size: 1 }`, `motion: { speed: 1.2 }`). Every token derived from them is a calculation, so any value in
  between works and a section can be tuned on its own: a section with a surface, a theme or tuned values also sets its
  text's line height and letter spacing from them
  ([parameters](https://www.prismora.design/docs/theming#parameters)). **Migration:** none needed: the named choices
  still read as numbers. They are deprecated, to be removed in 1.0 (see the
  [upgrade guide](https://www.prismora.design/docs/upgrading#v0-10-parameters)).
- Three corner roles: a surface (`--pm-radius-surface`, cards, dialogs, popovers, panels, code blocks), a control
  (`--pm-radius-control`, buttons, inputs, menu items, tabs) and a chip (`--pm-radius-chip`, tags, kbd, inline code,
  tooltips). Every component uses one of them, so changing the radius changes every surface, control and chip
  together. Badges and counts are chips too; only true circles (avatars, dots, a switch's thumb) stay round. A control inside a box (a segment, a pill tab, a toolbar button) takes the box's radius less the gap
  around it. A control ratio of 4 or more makes controls fully round: pill is no longer a separate setting. A
  control's squircle corner turns into a plain round end as its radius nears half its height
  (`--pm-corner-control`), so round controls are round.
- Headings have one weight (`--pm-font-weight-heading`) and one size per level (`--pm-font-size-title`, `-h2`, `-h3`,
  `-h4`; `-section` for a section's intro, `-hero` for a hero; `-label` for the small headings of a nav or footer),
  in prose, in pages and in the site patterns.
- Icons come in three sizes (`--pm-icon-sm`, `-md`, `-lg`, 16, 20 and 24 px at the default) and a feature tile
  (`--pm-icon-tile`). An icon's `size` of `xs` draws as `sm` and `xl` as `lg`.
- Inline code is one size relative to the text around it (`--pm-code-size`, 0.9em), in prose, in the editors and
  anywhere else.
- A card with `data-size="sm"` has less padding and the same corners as any card.
- `pm-theme-settings` offers corners and density as sliders, saved with the visitor's tuning.
- A `.pm-label` anywhere in a `.pm-field` is drawn as the field's label (beside a value, in a row of its own).
- The site patterns' `.pm-cta` holds a decoration drawn behind its text (it is positioned and clips it), and the
  pager's card titles are the size of any card title.
- `.pm-features`, `.pm-site-steps`, `.pm-logos` and `.pm-stats`: a grid of features, numbered steps, a strip of
  logos and a row of large figures, with every value from tokens
  ([utilities](https://www.prismora.design/components/utilities#features)).
- `data-narrow="scroll"` on `.pm-features`, `.pm-site-steps` and `.pm-grid`: on a screen under 40rem the items are one
  row that scrolls sideways and snaps, each `--pm-narrow-item` wide (82%) so the next peeks in, out to the gutter, with
  no scrollbar drawn, instead of many screens of scrolling.
- `.pm-site-points` takes any column count: `data-columns` from 2 to 4 or `--pm-points-columns`, fewer where a column
  would be narrower than `--pm-points-min`, one under 40rem.
- `--pm-radius-factor` is gone: set `--pm-radius`. **Migration:** `--pm-radius-factor: 1.5` is `--pm-radius: 12px`.
- The CLI's `--radius` and `--density` and the MCP server's `generate_theme` take numbers; the names still read,
  deprecated.

### One foundation
- One typed list of parameters (`@prismora/elements/theme`, `PARAMS`): each one's token, group, range, step, unit and
  default. The theme builder, the theme controller, the tuning panel, the docs table and export all read it.
  `ThemeController.tune()` takes the parameters' own names only (`'--pm-radius'`, `'--pm-ring-width'`, …): a misspelt
  one is a type error, and saved values for a name that is not a parameter are left out. `ThemeConfig['components']`
  is typed per element: each element's name and the attributes it reads from there, with their values
  (`components: { button: { variant: 'soft' } }`).
- The focus ring is two parameters, its width (`--pm-ring-width`, 1 to 4 px, 2 by default) and its gap
  (`--pm-ring-offset`, 0 to 4 px, 2), set in the theme, on a section or by a visitor, and drawn by one rule for every
  element. A new layer, `pm.recipes`, between the theme and the components, holds what many elements share, written
  once with the list of what joins it: the ring outside, inside a row or a cell, on a field's edge, close to a small
  target, or on another part. **Migration:** none, unless your CSS layers name Prismora's: the order is now
  `pm.reset, pm.base, pm.themes, pm.recipes, pm.components, pm.utilities`.
- A control that is off (`disabled`, `aria-disabled="true"` or `data-disabled`) is dimmed the same way on every element,
  by one recipe: buttons, fields, checks, switches, sliders, segments, toggles, tabs, menu and list items, pagers,
  pickers and the editors' tools. Some were lighter or darker than others before.
- Elements read the parameters and every token worked out from them from the page, and no longer declare them in their
  own styles: an element's styles are smaller (a button 11.1 KB instead of 11.6 with its runtime). The page's theme
  (`theme.css`, or `prismora.css`) carries the root's accent tone as well.
- The page-level helpers (`.pm-grid`, `.pm-container`, `.pm-center`, `.pm-spacer`, gradient text, the reveal and
  stagger animations, parallax) are in `layout.css`, which `prismora.css` and `core.css` include, rather than in the
  utilities every element carries. `utilities.css` keeps the stack, cluster, divider and text helpers.
- `.pm-search-trigger` has its own sheet (`css/components/search-trigger.css`), and the transitions of regions that
  open and close (`transition-region.css`) are apart from an overlay's: an element carries only what it draws. A sheet
  a rule moved out of imports the sheet it moved to (`button.css` and `site.css` import `search-trigger.css`,
  `extras.css` imports `code.css`, `helpers.css` imports `sticky.css`), so importing the old path keeps styling every
  class it styled; a test holds every per-component sheet to what it styled at the last release.
- Corners, shadows, transitions, cursors, control heights and font sizes are decided in `recipes.css` as well: each
  recipe (control, field, surface, item, chip, overlay, indicator, type) lists the element rules that take its value,
  and the build writes that value into each element's own rule, so an element's styles, their cascade and their size
  stay what they were. A test keeps element sheets from writing one of these values a recipe gives; what they still
  write of their own is counted, with the reason, and the count only falls. Round tracks and handles use
  `--pm-radius-full` (as wide as before).
- The shipped stylesheets are minified with Lightning CSS (no browser targets, so nothing is rewritten for older
  browsers): `prismora.css` 52.7 KB and `core.css` 44.7 KB gzip, about 0.4 KB less each.
- The types work in an app with the strictest settings (`exactOptionalPropertyTypes`,
  `noPropertyAccessFromIndexSignature`, `noUnusedLocals`, …): every optional property also takes `undefined`.

### Motion

- Motion has a second parameter, expressiveness (`--pm-motion-spring`, 0 to 1, 0.5 by default; `motion: { spring }`
  in a theme config), beside the duration scale. The spring, bounce and gentle easings, how deep a press goes and how
  far and from how small an overlay enters are worked out from it (`--pm-ease-spring`, `--pm-press-scale`,
  `--pm-enter-distance`, `--pm-enter-scale`, `--pm-hover-lift`). The duration and easing names stay as they were.
- One vocabulary every element moves by, five tokens: `--pm-transition-state` (colours, shadows, the focus ring),
  `-press`, `-enter` (exit is its reverse), `-indicator` and `-expand`; and the classes `.pm-press`, `.pm-enter` and
  `.pm-expand` to give your own markup the same motion.
- Buttons, segments, toggles, tags, check boxes, switches, pager buttons, menu items, options and link cards give a
  little when pressed; interactive cards lift under the pointer by expressiveness.
- Every overlay (popover, menu, dialog, drawer, sheet, tooltip, toast, listbox, the select picker, the command palette)
  enters and leaves with a fade and a small movement from `@starting-style`, `display` and `overlay` transitions; a
  popover grows from the corner next to its trigger. Toasts make room for each other as one comes or goes.
- Tabs and segmented controls have one indicator that slides to the chosen tab or segment (plain markup:
  `data-animated` where anchor positioning exists).
- Accordions, `.pm-details` and collapsibles open to their own height where the browser can interpolate to `auto`.
- The tick of a check box pops in, the thumb of a switch stretches when pressed, the copy button draws its tick, and
  kanban cards and sortable items glide to their new places (`flip()` from `@prismora/elements/motion` for your own
  lists). The theme switch's reveal keeps time with the duration scale.
- Reduced motion everywhere: where the visitor asks for it, with `data-motion="reduced"` or `"none"`, or at a duration
  scale of 0, nothing moves (`--pm-motion-move` is 0): presses, indicators, heights and slides change at once and only
  fades and colour changes remain. The skeleton's sweep stops there too.

### Transitions

- Everything that opens and closes takes a `transition` attribute and property: `none`, `fade`, `scale`, `slide-up`,
  `slide-down`, `slide-start`, `slide-end`, `expand` or `custom`: `<pm-dialog>`, `<pm-drawer>`, `<pm-command>`,
  `<pm-popover>`, `<pm-menu>`, `<pm-tooltip>`, the list of `<pm-select>` and `<pm-combobox>`,
  `<pm-notification-center>`, `<pm-accordion>` and `<pm-accordion-item>`, `<pm-collapsible>`, `<pm-banner>`, toasts
  (`<pm-toaster transition>`, `toast({ transition })`) and page changes (`<pm-app transition>`,
  `viewTransition(update, kind, { transition })`). Without one each moves as its role does: a dialog scales, a drawer
  slides from its side, a tooltip fades, an accordion item expands. Plain markup takes `data-transition`.
- One instance is tuned with `--pm-transition-duration`, `--pm-transition-easing`, `--pm-enter-distance` and
  `--pm-enter-scale`, and its exit apart with `--pm-exit-duration`, `--pm-exit-easing`, `--pm-exit-distance` and
  `--pm-exit-scale`. Popovers and menus grow from their trigger (`--pm-transition-origin`).
- Each of them fires `pm-open-start`, `pm-open-end`, `pm-close-start` and `pm-close-end`, typed in its event map. A
  close keeps the element on screen until its exit has finished, then hides (or removes) it; a dialog, drawer or
  command palette gives focus back only then. Opened again during its exit, it turns back with no end fired for the
  close.
- `custom` moves nothing itself: animate in the start events with any library or `element.animate()` and pass the
  promise to `detail.waitUntil()`; the element waits for it.
- Every choice keeps to the motion parameters: where motion is reduced (or with `data-motion="reduced"`) it is a fade
  at most, and at a duration scale of 0 it is at once.
- `<pm-banner>` has `hide()` and `show()`: it leaves and comes back by its transition.
- The choices are a sheet of their own, `components/transition.css`, in `prismora.css` and `core.css` and carried by
  each element that opens and closes; an element that never opens anything (a button, a field) ships none of it.
  A page that loads `foundation.css` and single component sheets adds `components/transition.css`
  for plain-markup overlays and `data-transition`.
- `toast()` on its own carries the transition sheet, so a toast moves by its transition without `prismora.css`.
- The date, time and colour pickers, the cascader, the tree select, the phone input, the data table's choice lists,
  the file upload's crop dialog, and the composer's and block editor's lists take `transition` too: their popup or
  sheet moves as the element's attribute says.
- Every element ships less: its sheets leave the order of the layers to the shared foundation (`styles/layers` for
  what a light-DOM element adopts into the document) and the comments of elements' own CSS are kept out of what
  ships. 0.2 KB (gzip) less for a button (10.9 KB), about 0.25 KB less for one that opens and closes (the command
  palette 17.5, the data table 38.5). The transitions stay part of the element: loading them later by `import()`
  made a bundler that preloads dynamic imports write a table of chunks into every app entry that reached one,
  which cost an app more than it saved.

### Elements
- A command is a code block: `pm-code-block`'s `prompt="$"` draws a prompt before each line, never copied or selected,
  and `compact` leaves the bar out for a line or two, with Copy at the end of the code, in the block's well and corners.
  An install command under a headline and the code blocks of a page are then one component.
- `.pm-choice-grid` takes `data-columns="2"` to `"4"` (at most that many columns, so the cards fill even rows) and
  `data-panels`: the element after each card goes under all of them and shows while that card is checked, with no
  script, for a choice that shows what it picks (a host's config, a plan's terms).
- `.pm-card-media` holding an illustration (an inline `<svg>`) draws it flush with the card's edges on a step of the
  card's surface, lit from below in the card's tone: an illustrated card has one frame.
- A `.pm-scroll-area` that is a pane's body (`.pm-pane > .pm-pane-body`) takes the height the pane leaves it, with no
  `--pm-scroll-height` to set. `pm-context-menu` no longer writes a `style` attribute: its region is a block from the
  stylesheet.
- The sentence of a `.pm-feature`, a `.pm-site-steps` step and a `.pm-site-points` point, and the labels of
  `.pm-facts`, are body text (they were the small size): the one text a feature or a step has reads as the page's
  text, set apart by its muted colour and leading, and a row of facts under a headline is legible.
- Two `.pm-site-section`s in a row share the space between them (one section space, where there were two), so the
  rhythm down a landing page is even. The shared space is the larger of the two: after a small section
  (`data-space="sm"`), the next one makes up the difference above itself.
- `.pm-card-media[data-fit="contain"]` shows its image or video whole (a logo, a product shot, a diagram): centred at
  its own proportions and only shrunk to fit, where the default crops it to 16:9 to fill the media.
- `.pm-choice-grid` on a `<fieldset>` (the group its radios belong in) has no fieldset frame, padding or margin: the
  browser's groove no longer draws around the cards and their panels.
- Code highlighted by Shiki's CSS-variables theme takes the theme's token colours in `pm-code-block` and `.pm-code`
  (keywords in the accent, strings, constants, functions and parameters in their tones, comments muted): code
  highlighted at build time follows the palette and both colour modes, like the block's own highlighting.
- A `ul` or `ol` that is a `.pm-grid`, `.pm-stack` or `.pm-cluster` drops its bullets and indent: a grid of cards stays a
  list for assistive tech.
- In a card whose title link covers the card (`.pm-card-link`), a code block sits above the link like a button or a
  field does: its code can be selected and copied.
- `pm-splitter`'s `collapse="start | end"` folds one pane away while the other fills the box, with no separator (a
  panel the reader closes, one pane at a time on a narrow screen); the folded pane stays in the document and keeps its
  state. `flush` draws no frame, for a split view that fills a window or sits in another's pane.
- `pm-combobox`'s link options take `data-group`: the heading they are listed under, as `<optgroup>` gives options
  (a "go to" over a site's sections).
- `.pm-pane[data-screen]` is exactly the screen's height, with no floor or cap: a full-screen workspace whose regions
  scroll on their own while the page never does. `data-inset` gives a pane room inside its edges
  (`--pm-pane-inset`), so a region's rows do not touch its frame.
- `pm-tree-item` has a `label` slot, for a label in markup (an inline rename's field, a label with a mark), and an
  element in its `end` slot marked `data-reveal` (a "more" button) shows while the row is hovered or has focus, and
  always on touch screens.
- `.pm-site-split`: a section's text beside one visual on twelve columns, the visual never wider than half the
  content (`data-reverse` puts it first), and `.pm-site-points`, a list of points that are each one link and one
  sentence ([utilities](https://www.prismora.design/components/utilities#site-split)).
- A card that is itself a link (`<a class="pm-card">`) keeps its text colours and is not underlined.
- `.pm-page-progress`: a thin bar across the top of the window while the next page loads, fed by your router through
  `--pm-progress` and `--pm-progress-visible`.
- `.pm-alert` without a `.pm-alert-icon` starts its title and body at the same edge (the title sat in the icon's column),
  and an alert stretched by a grid row keeps its body right under the title.
- The sticky header (`.pm-sticky`) has its own sheet (`css/components/sticky.css`): its scroll-state query stopped
  Bun's CSS bundler (1.4) on all of `helpers.css`. `.pm-skip-link` moved to `site.css` with the other site pieces.
- `.pm-brand` sizes a logo `<svg>` or `<img>` that has no size of its own (`--pm-brand-mark`, 1.65em), and
  `.pm-prose` no longer draws its border and padding around the `<pre>` of a code block, and code is never centred by
  a centred section around it.
- `.pm-score`: a figure out of 100 in a ring (an audit score); the plain-HTML `.pm-meter` takes `--pm-value` and
  `data-fill="gradient"`; both fill as they scroll into view with `data-reveal`
  ([utilities](https://www.prismora.design/components/utilities#score)).
- A product site's front page without page CSS: `.pm-hero[data-layout="split"]` with `.pm-hero-copy`
  (`--pm-hero-columns`; the headline is `--pm-font-size-hero`), `.pm-hero[data-fill]`, `.pm-announce`, `.pm-shell-command` (with the
  prompt you name in `data-prompt`, drawn and not copied), `.pm-facts` and `.pm-gradient-text[data-motion="sweep"]`
  (`--pm-gradient-sweep-duration`); an undefined `pm-copy-button` holds its box
  ([utilities](https://www.prismora.design/components/utilities#hero-split)).
- `.pm-menu`: a link with `aria-current` (the version, language or workspace you are in) is drawn in the accent's
  text with a check mark after it.
- `.pm-docs`: a docs page's layout (page list from 50rem, the article, a table of contents from 72rem, the asides
  sticking under the header, `.pm-docs-open` for the phone's button); `.pm-prose[data-divided]` and `.pm-anchor`
  (heading links); `.pm-site-nav[data-current="accent"]`; a `.pm-nav` in a sheet gets rows for a thumb
  ([utilities](https://www.prismora.design/components/utilities#docs)).
- `pm-code-block` and `.pm-code` show code highlighted by Shiki for two themes (`defaultColor: false`) in the
  colours of the colour mode in use, with no CSS of your own.
- Docs pages without page CSS: `.pm-pager` (the previous and the next page as two cards, `rel="prev"` and
  `rel="next"`, stacked when narrow), `.pm-skip-link` (out of sight until focused), `.pm-toc` subsections
  (`data-level="3"`), and `followHeadings(nav)` in `utils/dom`, which marks the section being read in a table of
  contents ([utilities](https://www.prismora.design/components/utilities#pager)).
- `pm-code-block` shows several versions of one snippet (TSX and JSX, npm, pnpm and bun): one `<pre data-variant="…">`
  each (with its own `data-label`, a file name, and `data-variant-label`, the switch's text when it differs from the
  name), a switch in the bar, and Copy copies the one shown. `sync="key"`
  shows one choice in every block of that key, on the page, on the next page and the next visit; with
  `codeVariantScript` from `@prismora/elements/utils` in the page's `<head>`, server-rendered blocks show the saved
  choice before first paint, with no flash. Without JavaScript the first version shows. Also `variant`, `choose()`,
  `pm-change`, `hide-wrap`, and an `actions` slot for buttons of your own in the bar. Before it is defined, a block of
  highlighted `<pre>` is drawn in its well under a bar of the same height, so the code does not move when it starts
  ([utilities](https://www.prismora.design/components/utilities#h-code-variants)).
- `pm-tabs` `align="start|center|end|stretch"`: where the tabs stand in their row (start by default; stretch shares
  the row out between them), also before the element is defined, so a centred row of server-rendered tabs does not
  move when the element starts. A row too narrow for its tabs still scrolls from its start.
- `pm-command` items are rows of their own: an icon (`icon`, a registered icon's name, or an `<svg slot="icon">` of the
  item) or an image or avatar (`image`) before the text, a badge (`badge`), muted text such as a section or a path
  (`meta`), the shortcut and an icon at the end (`icon-end`) after it, on `pm-command-item` and on a `CommandItem`
  (with `icon-key`, `image-key` and `meta-key` for server results, and `data` for anything of the app's own).
  Custom rows two ways: a `<pm-command-item>` holding markup of its own is shown as written (its `label`, or its
  text, is what the search matches), and `renderItem(item, { active, query, index })` draws the inside of each row
  of items given as data (a Lit template, a node or text; `undefined` keeps the palette's layout). Keyboard,
  filtering, `aria-activedescendant` and links work the same with custom content. `group-display="inline"` keeps
  results in the order of their score across groups, each with its group over its label (a docs search), and
  `--pm-command-list-height` sets how tall the results grow before they scroll.
- One control height per size: `.pm-search-trigger`, a button drawn as a search field (icon, placeholder text, the
  shortcut at the end) that opens a command palette, is as tall as a button, an input, a segmented control and a theme
  switch of its size (`data-size`, `data-icon` for the icon alone; in `.pm-site-header` it keeps its icon only on
  narrow screens), so a header of a search trigger, a theme switch and icon buttons lines up with no app CSS.
  `pm-theme-switch` takes `size="lg"`, and holds the box of every size before it is defined. A browser test renders
  every control at sm, md and lg, with and without touch and before definition, and fails on one that is off
  ([tokens](https://www.prismora.design/docs/tokens#control-height)).
- `pm-command` items take a description: a muted line or two under the label (a page's description in a docs
  search), matched by the search too. `description` on `pm-command-item`, `description` on a `CommandItem`, and
  `description-key` for server results (default `description`).
- Typed listeners: `el.addEventListener('pm-change', (e) => e.detail.value)` compiles in an app, with `e` a
  `CustomEvent` of the element's own detail type, on every element that declares its events (`PmSegmentedEvents`,
  `PmMenuEvents`…), light-DOM ones included. Before, `e` was an `Event` and an app had to cast it. The DOM's own events
  and any other name work as before ([frameworks](https://www.prismora.design/docs/frameworks#typed-events)).
- `pm-code-block` takes code highlighted elsewhere (at build time or on the server, by Shiki or any highlighter) as its
  `<pre>` child: that `<pre>` is shown as it is, never highlighted again, with the bar (label, Wrap, Copy) and
  `max-lines`, and Copy copies its text. Code given as text is highlighted by the block as before.
- `scriptJson` (`@prismora/elements/theme`): a value as JSON for a literal inside an inline `<script>`, with `<`, `>`
  and the line separators escaped so no value can end the script. `noFlashScript` is written with it. <!-- docs: none, a helper for inline scripts described by its JSDoc -->
- `MODES` (`@prismora/elements/theme`): the colour modes a visitor can choose, `light`, `dark` and `system`, in the
  order the switches show them; `ModePreference` is its type, and `pm-theme-switch`, `pm-theme-settings` and the CLI's
  `--mode` read it. <!-- docs: none, a list that names what the docs already describe -->
- `compareVersions` and `versionLine` (`@prismora/elements/version`): versions in semver order, a pre-release before
  its release (`1.0.0-rc.1` < `1.0.0`), a tag's `v` ignored; and a version's release line ("0.2" for "0.2.1"). The
  CLI's "a newer release is available" check, the release tools and the site's version menu use them, so a
  pre-release is never offered as newer than its release. <!-- docs: none, helpers described by their JSDoc -->
- `SITE_URL` and `REPO_URL` (`@prismora/elements/version`): the addresses of the docs site and the repository, which
  the CLI, the MCP server, the catalogue's examples and the site read. <!-- docs: none, constants described by their JSDoc -->
- `isCardNumber` (`@prismora/elements/utils/validate`): whether a card number can be one, by its Luhn check digit,
  13 to 19 digits with spaces or dashes between them. The checkout and billing templates check their card field with
  it ([utilities](https://www.prismora.design/components/utilities#h-validate)). `isRecord`, beside it: whether a
  value read from outside (parsed JSON, a message) is an object with keys, not null or a list.
- `@prismora/elements/utils/names`: `camelCase`, `kebabCase`, `pascalCase`, `componentName` (`pm-button-group` →
  `ButtonGroup`) and `eventProp` (`pm-change` → `onPmChange`), the one spelling rule the elements, the framework
  wrappers, the catalogue, the CLI, the MCP server and the API tables use
  ([utilities](https://www.prismora.design/components/utilities#h-names)).
- `uiOf` (`@prismora/elements/ai`): the components of a model's answer, from a ```ui block or the `{ ui }` input of
  the `show_ui` tool; `pm-ai-response` and the MCP server's check read answers with it.
- `formatDate` takes `Intl.DateTimeFormat` options as a fifth argument (`{ timeZone: 'UTC' }` writes a date-only
  ISO string as that day wherever the reader is). The templates write every amount, date and count with
  `formatCurrency`, `formatDate` and `formatNumber`, one money format per template, so the code an app gets shows how
  ([utilities](https://www.prismora.design/components/utilities#h-format)).
- `SIZES` and `VARIANTS` (`@prismora/elements/base`): the values of the shared `size` and `variant` attributes, as
  lists; `Size` and `Variant` are their types, and llms.txt and the AI docs write them from these lists.
  <!-- docs: none, the docs already list these values and now read them from here -->
- `followHeadings` (`@prismora/elements/utils/dom`) also follows a scrolling container the page sits in, and takes
  `onChange` to be told the id of the section being read instead of having the links marked (a framework that draws
  `aria-current` itself). The article and docs templates use it, so their contents mark the section a link to it
  lands on, as the docs site does.
- `UI_LIMITS` (`@prismora/elements/ai`): the nesting depth and number of components `checkUi` keeps to when given no
  limits of its own (12 and 400); the [AI responses](https://www.prismora.design/docs/ai-responses#safety) guide
  reads them from here.
- `part`, `refs` and `closestTarget` (`@prismora/elements/utils/dom`): the element a selector or a `data-ref` finds,
  throwing with the selector when the markup lacks it, typed by its tag or by the element class you name
  (`ref<PmInput>('email')`); and the element a delegated event came from. `isKey` and `isOneOf`
  (`utils/validate`) and `optionOf` (`utils/collection`) turn the text a control reports into one of your keys,
  values or options. The templates use them, so their behaviour has no casts
  ([utilities](https://www.prismora.design/components/utilities)).
- `pm-combobox` takes `<a href>` children as options that open their link when chosen (a version switcher, "jump
  to a page"): the text is the label, `data-description` the hint at the end of the row, `data-value` the value, and
  without a `value` the link marked `aria-current` is the choice, following the page as it changes. Choosing one fires
  `pm-change` and clicks the link, so a client router takes it; cancel the event to open it yourself. An option given
  by `options` takes `href` too. Until the element is defined the current link stands in the field, and with no script
  every link shows, so the choice works without JavaScript.
- `pm-toc` marks the section being read in an article's contents as the page scrolls. It wraps the plain
  `<nav class="pm-toc">` the server writes (which works without it), sets `aria-current="location"` on the link of the
  section in view, slides an indicator to it with the motion vocabulary, and keeps that link in sight in a long list by
  scrolling the box the list scrolls in, never the page. `collapse` (a media query, or empty for always) makes it a
  disclosure: a button naming the list and the section being read, which opens the links; choosing one closes it.
  `offset` moves the line where a section counts as read; `pm-change` says which section it is now. Links that a
  client router rewrites are followed at once. The `.pm-docs` pattern shows a collapsing contents above the article on
  narrow screens instead of hiding it.
- `pm-nav-filter` puts a field above a navigation that narrows its links as you type. It works on the links the page
  already has (`.pm-nav` markup, `pm-nav`, any list of links), so without JavaScript the whole list shows. A link
  matches when every word typed is in its text or its group's heading; a group with none left is hidden, links the
  page hid itself stay hidden, and the words are marked with the CSS highlight API where the browser has it. A status
  under the field says how many are left (`count-label`, "{count} of {total}") or that none are (`empty-label`, with a
  button that clears). Enter opens the first link left, Down and Up move through them, Escape clears, and `shortcut`
  names a key that focuses the field from anywhere but another field. `pm-filter` reports the text and the count.

### Page patterns without sizes of your own
- Loading shapes for an article or a card: `.pm-skeleton` takes `data-shape="heading"` (a line at the title size,
  about half the width), `"eyebrow"` (the label size, about 7rem), `"lead"` (the large size) and `"block"` (an image,
  a chart or code: 12rem tall, with a surface's corner), and `data-width="short|half|long"` varies the length of a
  line.
- `.pm-measure` takes `data-measure="narrow"` and `"wide"`, as `.pm-prose` does.
- `.pm-grid[data-min="xs"]`: columns from 9rem, for swatches and small tiles.
- An icon written as the svg itself (`<svg class="pm-icon">`, as `icon()` from `@prismora/icons` writes it) is on the
  icon scale and reads `--pm-icon-stroke`, whatever its `width`, `height` and `stroke-width` attributes say. A `size`
  given to `icon()` holds over the scale (it writes `--pm-icon-size`).
- `.pm-shell` on `<body>`, or on a wrapper where a layout cannot put a class on body: the page is a column, `main` takes the rest of the window and never scrolls sideways, and a
  link to an id lands below a sticky header (`--pm-header-height`).
- `data-page-transition` on `<html>`: on a page change `main` fades out and the new one rises in, with the motion
  vocabulary's times and easing, while the site header and the docs' or app's side list stay where they are. Nothing
  moves when reduced motion is asked for.
- Busy: `aria-busy="true"` on `main` or on a `[data-busy-region]`, or `data-busy` on `<html>`, dims what is loading after
  a short wait and keeps the pointer off it; `data-busy="Still loading…"` adds a note in the corner if the wait is long.
- An eyebrow label just above `.pm-toc` ("On this page") stands a step clear of the first link.
- A list as an alert's body (`<ul class="pm-alert-body">`, `<ol>`, or a list in `<pm-alert>`) has no margin, its
  markers just inside the column and the body's size, in prose too.
- `.pm-stat[data-align="center"]` (`align="center"` on `<pm-stat>`) centres the label, value and footer, and
  `data-size="xl"` makes the value one step of the type scale larger than `lg`.
- Docs: the article's head block, an alert under it, the pager and a button after the pager keep one rhythm, and the
  version picker at the top of the page list is as wide as the list. A `.pm-table` header row with nothing in it (a
  Markdown table without titles) is not drawn.
- `.pm-art[data-size="xs"]`: a small tile as tall as a control.
- `.pm-pane[data-fill]` is as tall as the box it is in rather than the screen, so panes nest: in a split view's pane,
  a grid cell or another pane's body, a toolbar stays put over a `.pm-pane-body` that fills what is left (an editor,
  a frame, a log).

### Fixes
- Tabs and segmented controls draw the chosen item's own mark, and the indicator only while the choice slides to
  another item: a page looks the same before and after its scripts run in every engine (in Firefox the indicator
  stood a pixel wider than the segment), and a choice set and taken back leaves the markup as it was. Where nothing
  moves, the marks change at once. The indicator takes the item's size in fractions of a pixel.
- `pm-toc`'s collapsed toggle and a card's illustrated media are pressed in on neumorphic, as fields are, instead of
  flat.
- `<pm-splitter flush>` draws no corners or shadow either. It kept the surface radius and clipped to it, so content
  flush with a corner lost a few pixels, such as the top of a heading's first letter.
- Numbered steps (`.pm-site-steps`) in a split's copy column read top to bottom, one per row, instead of a row that
  left the last step alone. `.pm-grid[data-min="2xs"]` (6rem) fits rings and small figures, such as `.pm-score`, four
  to a row in a half-width card.

- A control inside a `pm-tree-item` keeps its own clicks and keys: a button in the `end` slot no longer selects or
  collapses its item, and a field (an inline rename) gets the letters, arrows, Enter and Space the tree used for
  type-ahead and moving.
- `pm-menu`'s keys skip hidden entries, so one menu can show other entries for each thing it opens on.
- `pm-context-menu`: the click a long press ends with no longer reaches the region (it opened the row the menu was
  for), and an entry that moves the focus (to an inline rename's field) keeps it when the menu closes.
- A code block's bar and its "Show all" row are a step off the code's own background, so the bar reads as the
  block's head and not as a gap in it, and their muted labels and buttons are a step stronger to keep AA contrast on
  that fill.
- A long URL, path or identifier in an alert wraps inside it. The alert's text column could grow to the word's width,
  so an error that quoted a path ran past the alert's edge.
- `followHeadings` (and so `pm-toc`) counts the page's `scroll-padding-top` in where a link lands its heading. On a
  page that keeps room for a sticky header that way, following a link to a section left the previous one marked.
- A code block's bar and its "show all" row are a step off the code's own background (darker in light mode, lighter in
  dark), so they read as part of the block. They used the quiet fill of a container's head, a step off the page: on
  the recessed code background that was nearly the page's own colour, and the bar looked like a gap in the block.
- The page change of `site.css` (`data-page-transition`) no longer draws the old page over the new one. Its keyframes
  were in `app.css`, so a page that imported `site.css` without `app.css` got no animation, and both pages showed at
  once. Keyframes more than one sheet uses now live in `motion.css`, part of the foundation, and an element's shadow
  stylesheet carries those it uses (`pm-spinner` did not spin in a browser whose shadow roots miss the document's
  keyframes). The old page now leaves before the new one arrives, the main area no longer stretches between the two
  pages' sizes, and a side list or header only one of the two pages has comes and goes with the page.
- Every stylesheet an app imports by default bundles with Bun's CSS bundler (`bun build x.css`) and Lightning CSS
  again. The sticky header's shadow while stuck (a scroll-state container query, which Bun cannot parse yet) moved to
  an opt-in sheet, `css/components/sticky-stuck.css`, that neither `prismora.css`, `core.css` nor `helpers.css`
  imports; import it yourself where your bundler takes it. Every `@property` is at the top level of its sheet (inside
  `@layer` it is invalid). A test bundles every default sheet with both bundlers and fails on any error or warning.
- A dialog's or drawer's footer never gives up height to a long body and stays above what the body scrolls, so its
  actions are whole on a short screen however far the fields are scrolled.
- `pm-segmented` before it is defined draws its segments with the inner corner the defined control gives them (the
  well's corner less the space around them), so nothing changes shape when it starts.
- A plain-HTML drawer that is a native popover (`<nav popover class="pm-drawer" data-side="bottom">`, opened by a
  `popovertarget` button, the drawer of a page without script) slides onto the screen from its side, with the
  backdrop, as a `<dialog class="pm-drawer">` does. Before, it opened off the screen and transparent: the open rule
  only matched `[open]`.
- `pm-command` follows a chosen item's `href` as a click on a link (`<a href>`), not with `location.assign()`, so a
  client router (Next, SvelteKit, Nuxt…) takes it without a full page load. Cancelling `pm-select` still keeps the
  page.
- `pm-tabs` before it is defined (server-rendered, its script not run yet): the tabs stand in a row as the defined
  tab list draws them, so the panel below does not move when it starts, and every panel is shown as a block under
  them, so a page without script keeps all its content. Before, the labels ran together as one line of text
  ("ProfileBillingTeam") with the panels inline after them.
- The docs site, changelog: Back from another page returns to where the reader was in a release that is longer than
  the newest one. The router put the reader there before the page had started, in the server's markup, which shows
  the newest release; a place further down than that page is long could not be reached, the entry kept the place
  that could, and the page then restored that one (Firefox: 1548 px instead of 3321). The page now goes back to the
  place the entry had when Back was pressed.
- Every download in the templates and the theme generator, and `pm-data-table`'s outside it, is saved by `downloadFile` /
  `downloadCsv` of `@prismora/elements/utils/download`, which now also takes CSV text made already. So the wallet's
  statement and the dashboard's export start with the byte-order mark Excel needs for accents, and the wallet's
  cells go through the same formula guard as every other CSV (a description starting with `=` is not run as a
  formula). `pm-data-table` keeps its own few lines for this: its bundle budget leaves no room for the shared ones.
- `formatRelative` of `@prismora/elements` (the one beside `PmRelativeTime`, locale second) is now
  `formatRelative` of `@prismora/elements/utils/format` with its arguments in that order, so the two say the same
  thing: an invalid date gives empty text instead of throwing a `RangeError`. The utils one takes `numeric` as a
  fourth argument (`'always'` says "1 day ago").
- One rule decides whether something moves, everywhere: the nearest `data-motion` (a component's `motion`, or what
  the theme set), across shadow roots, then the reader's system setting. `motionLevel()` and `animate()` of
  `@prismora/elements/motion` now see the `motion` of the component a part is drawn in (they stopped at its shadow
  root), and the theme controller's colour transition plays under `data-motion="full"` even when the system asks
  for less motion, as every element already did. The templates and the site read the same rule.
- `pm-block-editor` tells an Apple keyboard by the rule every other element uses, so its shortcut hints say ⌘ where
  the shortcuts take ⌘.
- `pm-app`, `pm-banner` and `pm-cookie-consent` keep what they remember with `persisted` (`utils/storage`), under
  the same keys and in the same form as before; the cookie choice read back is checked for its shape.

## 0.9.0 (2026-12-12)

### App shell
- A workspace switcher at the top of the shell's sidebar: the open workspace's avatar and name, opening a menu of
  the workspaces (each with its plan and number of members, a tick on the open one) and "Create workspace". In an
  icon sidebar or a rail only the avatar shows, its name still the button's name for screen readers; beside a
  phone's tab bar, where the sidebar is not drawn, an avatar in the bar opens the same menu as a bottom sheet.
  Plain HTML: `.pm-workspace`, `.pm-workspace-name`, `.pm-workspace-chevron` and `.pm-tab-bar-only` (shown only
  while the navigation is a tab bar).
- A command palette (`pm-command`) in the shell, opened with ⌘K / Ctrl+K or from the search field in the bar, which
  is now a button (`.pm-app-search`) with the shortcut as the reader's keyboard writes it. It lists every page of
  the shell, recent items, actions (new project, invite people, copy the link, display settings, sign out) and the
  other workspaces. Actions run once the palette has closed, so focus lands where they put it. The field says
  "Search or jump to…" on every page.
- Both work in every framework and in plain HTML from one behaviour module, `prismora/app-shell/behavior.ts`, with
  the workspaces and palette entries as typed sample data in `prismora/app-shell/data.ts`. Every application
  template starts it from its own behaviour; `prismora add <template>` and the MCP `scaffold_page` hand both files
  over with the page (a copy that is already there is kept, with your changes), and `prismora add app-shell` and
  `scaffold_app_shell` give the layout with them, started in its mount hook.
- The shell's sidebar and command palette list the new application pages: Tickets (Workspace), Reports, Calendar
  and Files (Work), Integrations, API keys and Audit log (Admin). An order, an invoice and two-factor set-up are in
  the palette and highlight the page above them (Orders, Billing, Settings).
- `pm-menu` `data-tick="end"`: the tick of a checked radio or checkbox item is a check mark after its text.

### Native phone layouts without the shell
- `.pm-action-bar` outside the app shell (no tab bar under it) is fixed to the bottom edge of the screen on a phone
  in native mode (or with `data-pinned`), over the whole width, even inside a card; the page ends above it. Icon
  buttons and `.pm-shrink-0` in a pinned bar keep their size. The checkout, onboarding, cart and product templates
  pin their main actions there.
- `data-lane` on a grid: on a phone in native mode its cards become a lane that snaps card by card, one card to the
  screen with the next one showing at the edge, out to the screen's edges. The pricing template's plans are such a
  lane, and it opens on the most popular plan.
- `.pm-step-header` ("Step 2 of 4", what comes next, and a progress bar): on a phone in native mode it stands in for
  the step indicator after it (`.pm-step-count`, `.pm-step-next`). The checkout and onboarding templates have one,
  kept up to date by their behaviour.

### Templates: store, content and phone-first
- Fourteen new templates, each with typed sample data, one behaviour file for every framework, a test of every
  control and a phone layout. Store: **storefront** home, **catalogue** with `pm-filter-bar`, facets, sort and
  pagination, **order tracking**. Public pages: **features**, **about**, **careers** (roles with filters and a job
  detail with an application form), **blog** index, **docs** page (sidebar, contents that follow the reader, prose),
  **status** page (components with uptime drawn as a heat map, incidents). Phone-first, in a new `Phone` gallery
  category and a shared `phone.ts` frame (native tab bar, large titles, sheets): **feed**, **wallet**, **food order**
  (menu, search, order sheet with a smallest order) and **grouped settings** (iOS / Android-style grouped lists with
  switches, choices in a sheet, storage and sign-out). And **usage**, an app page without the app shell for projects
  that already have their own (meters against plan limits, a warning, a chart, cost by project, export, states).
- The template links now make a longer prototype: `/blog` opens the blog index (the article is
  `/blog/faster-order-list`), and the store's departments, the footer's About, Careers and Status links open their
  templates.

### Application templates
- `<pm-scheduler>` has a month view (`view="month"`): whole weeks from the one with the 1st to the one with the
  last day, each day's events (all-day first) with a "+2" button when more than three, the days of the months around
  dimmed, and Previous / Next moving a month at a time (31 January goes to 28 February). A day's number opens that
  day. On a narrow container the month stays a month with the number of events per day, and the view switch offers
  Day and Month (it had no switch there before). `pm-navigate` reports `view: "month"`; the type is `SchedulerView`.
- Eleven application templates, each with typed sample data, one behaviour module that runs in every framework,
  a phone layout and browser tests of every control:
  - Order detail (`order-detail`): one order's items and totals, customer, shipping and payment, a history with team
    notes, shipping with a checked tracking number, a confirmed refund, and loading and error states.
  - Calendar (`calendar`): month, week and day views of `pm-scheduler`, calendars to show or hide, upcoming events,
    a dialog to add, edit, move (date and time fields, so no drag is needed) and delete events, .ics export, and
    loading, empty and error states.
  - Files (`files`): a file manager with a folder tree and breadcrumb, grid and list views, search and a kind filter,
    bulk actions in `pm-bulk-bar` (download, move, rename, delete with confirmation), upload with `pm-file-upload`,
    new folders, a storage meter, and empty, loading and error states.
  - Audit log (`audit-log`): workspace events filtered with `pm-filter-bar` (who, area, result, dates), a detail pane
    with the event's JSON in `pm-code-block`, CSV export, and loading, empty and error states.
  - API keys (`api-keys`): create a key with permissions and an expiry, see and copy it once, open a key's details and
    revoke it after a confirmation; loading and empty states.
  - Integrations (`integrations`): apps searched and filtered with `pm-filter-bar`; connect one with its account and
    permissions, configure it in a drawer, disconnect after a confirmation.
  - Support tickets (`tickets`): filters, bulk assign and close with `pm-bulk-bar`, a detail pane with the
    conversation, a reply box and status, priority and assignee; loading, empty and error states.
  - Reports (`reports`): a period switch that recalculates everything; revenue and margin on two axes (combo), a
    target gauge, a checkout funnel, channels and a heat map of order times; CSV export; loading and empty states.
  - Printable invoice (`invoice`): prints as a light sheet without the app's navigation and bars, with lines, tax,
    payment details, download, send and mark as paid.
  - Two-factor set-up (`two-factor`): a `pm-wizard` from method to QR code and typed key, a checked code, recovery
    codes to copy or download, then a summary with new codes and turning it off.
  - Accept an invitation (`invitation`): who invited you, to which workspace and role, joining with a new account or
    the signed-in one, a confirmed decline, and an expired-link state.
- Print rules in the page layout: the app shell prints its content only (no sidebar, bar, detail pane, toasts or
  pinned action bar), and `data-print="hide"` leaves out anything else that has no use on paper. Cards are not split
  across two sheets.

### Site
- A [Brand page](https://www.prismora.design/brand), linked under Project in the footer: the mark, the wordmark (light
  and dark), the app icon and the favicon as SVG downloads, the app icon as PNG, the colours of the prism, and how to
  use them.

### Fixes
- A page laid out with `.pm-page` is no longer centred and cut to the height of a button: the pagination's page
  buttons had the same class name. They are now `.pm-page-btn`. **Migration:** plain HTML pagination that writes
  `<a class="pm-page">` or `<button class="pm-page">` should write `pm-page-btn`; the old name is deprecated and
  still drawn as a page button inside a `.pm-pagination` (and only there) until the next major. `<pm-pagination>`
  needs no change (style its buttons with `::part(page)`)
  ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-9)).
- `<pm-drawer size>` sets the width of a start or end drawer: `sm` (20rem), `md` (24rem, the default, or
  `--pm-drawer-size`), `lg` (32rem) or `full`; a top or bottom drawer with `size="full"` fills the screen's height.
  Before, `size` did nothing on a drawer.
- `<pm-drawer>` follows `mobile-variant` on a phone in native mode, as `<pm-dialog>` does: a bottom sheet (the
  default), `fullscreen` or a centred dialog (`center`). Before, only `side="bottom"` was ever a sheet and
  `mobile-variant` did nothing. A drawer that should stay at its side on phones sets `mobile="false"`
  ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-9-notice)).
- `<pm-list-item tone="danger">` (or any tone) colours the row's text and leading icon; the description and trailing
  meta stay muted. Before, the tone reached nothing in the row.
- `<pm-chart>`: a series with its own `prefix` or `suffix` uses only its own, so a "%" margin beside a chart with
  `value-prefix="$"` reads "38%", not "$38%". Series that set neither still take the chart's.
- `<pm-steps>` whose steps have descriptions and `<pm-scheduler>` in its month view no longer raise a "ResizeObserver
  loop completed with undelivered notifications" error when they turn narrow or wide (they redraw at another height;
  the error goes to `window`, where error monitors record it). A `<pm-wizard>` of four steps raised it as it started
  on a phone.
- Code block: on a narrow screen a long line was cut off at the block's edge and could not be scrolled, because the
  block's grid column grew with the longest line. It now scrolls inside the block.
- `tools/build-patterns.ts` takes an import that runs over several lines, and checks that a module reached through a
  `*` export (`./utils/*`) exists.
- `<pm-form>`: when an app replaces the `<form>` inside it (another record, React's `key`), Save reaches `pm-submit`
  again. The helper kept the first form it saw: a submit of the new one was not its own, so the handler was skipped
  and the browser sent the form as a GET. The form that is there now is the one that is checked and saved; it gets
  `novalidate`, and the old form's summary, server errors and a save still running are let go (its late answer
  shows no errors on the new record) (GPT audit, A1).
- `<pm-form>`: a server error no longer blocks every later save. On a native field the helper sets the browser's
  own message (`setCustomValidity`), and Reset and the next Save forgot the field without taking the message back:
  a corrected value was refused for ever, and so was Save pressed again without an edit. The helper now keeps each
  server error until it is cleared (an edit, Reset, the next Save, another form) and takes it off the way it was put
  on: the native API for native controls, `error` for Prismora controls. It no longer writes an `error` property on
  native inputs, so a second rejection of the same field is on the field again. A control whose value is chosen and
  not typed (a date) loses its error with the choice. `validity`, `checkValidity()` and `validate()` of the controls
  built on `PmFormControl` answer for the value and `error` the control has now, not for its last draw
  (GPT audit, A2).
- A `<fieldset>` that is disabled and enabled again no longer leaves the form controls in it disabled. The browser
  tells a form control when its fieldset is disabled, and 24 controls copied that answer into their own `disabled`
  property: the attribute stayed, so the control stayed disabled and its value was missing from the form from then
  on (`pm-input`, `pm-textarea`, `pm-select`, `pm-combobox`, `pm-checkbox`, `pm-switch`, the checkbox and radio
  groups, the date, time and colour pickers, the number, phone and PIN inputs, the sliders, `pm-rating`,
  `pm-segmented`, `pm-toggle-group`, `pm-cascader`, `pm-tree-select`, `pm-transfer`, `pm-file-upload`,
  `pm-signature`). `disabled` is now only what the author set; the fieldset's state is kept beside it, and a control
  disabled by its own attribute stays so. In a disabled fieldset `<pm-button>` is now disabled too (it was not), the
  two editors leave the Tab order, and a disabled `<pm-signature>` no longer takes focus (GPT audit, F1).
- Inside a `pm-input` or `pm-change` listener the form already has the new value. The form value and the validity
  were written when the control drew, after its event: `new FormData(form)` still held the value before, and
  `form.checkValidity()` answered for it, so an autosave or a submit-on-change handler saved the previous edit (a
  cleared required `pm-input` read as filled and valid, a `pm-checkbox` just checked was missing). Every form
  control now brings both up to date before it fires an event (GPT audit, F2).
- `<pm-form>`: when a save ends, a submit button the app had disabled stays disabled. The helper disabled every
  submit button while the save ran and enabled every one after, so a Publish button waiting for its own condition
  became available. Only the buttons the helper changed are handed back: one that was disabled (or, for
  `<pm-button>`, loading) before stays so, and so does a native button the app disables while the save runs
  (GPT audit, A3).
- `<pm-form>`: the submit button that was pressed counts, as in a native form. Its `name` and `value` are in
  `detail.data` and `detail.values` of `pm-submit` (two buttons `name="intent"` with `value="draft"` and
  `value="publish"` both delivered the fields alone), and a button with `formnovalidate` submits an unfinished form
  without the check, where the helper refused it. A submit from code (`requestSubmit()` without a button) is
  checked as before (GPT audit, A4).
- `<pm-wizard>`: Enter in a field with an open list chooses the option instead of moving the wizard on. The wizard
  took the key before the field did: in a `<pm-combobox>` the step changed with nothing chosen (or a required one
  was refused as empty while the user was choosing), and the same went for the search of `<pm-tree-select>`, the
  country search of `<pm-phone-input>` and a `<pm-command>` palette inside a step; a date or time typed into
  `<pm-date-picker>` or `<pm-time-picker>` was checked before the field had taken it. The field now gets the key
  first; the wizard moves on only when the field did not use it, and still without submitting the form
  (GPT audit, F3).
- A chosen value with a comma in it stays one value. `<pm-checkbox-group>` kept its selection as `value`, joined
  with commas: choosing `value="Portland, OR"` gave `values` and the form two entries, "Portland" and " OR", and the
  box drew unchecked. `<pm-toggle-group multiple>`, `<pm-combobox multiple>` and `<pm-tree-select multiple>` did the
  same. All four now keep the selection as a list, for what is drawn, for `detail.values` and for the form entries;
  `value="a,b"` is still the short way to write two choices, and a JSON array (`value='["Portland, OR"]'`) or the
  `values` property writes any value. `<pm-transfer>` already worked so. **Migration:** where an option's value can
  hold a comma, read `values` (or `detail.values`), not `value.split(',')`, and set the selection with `values` or
  a JSON array ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-9-values)) (GPT audit, F4).
- `<pm-zoom>`: lowering `max` or raising `min` brings a scale that is now outside them inside at once, with the
  content kept within the view's edges. Before, `scale` and the picture stayed where they were until the next zoom
  gesture (GPT audit, C1).
- `<pm-menu>`: a disabled link does nothing when it is clicked. `<a role="menuitem" aria-disabled="true">` followed
  its address, fired `pm-select` and closed the menu, and one with `disabled` followed its address too: the browser
  only holds back a disabled button. Both are now stopped in the menu, by a click and by Enter, and a disabled item
  is no longer a stop for Tab (GPT audit, C2).
- `createTheme(config, shadowRoot)` themes that shadow root. The sheet was adopted there, but its rules were written
  for `:root`, which matches nothing in a shadow tree, so no token reached it. For a shadow root the CSS is now
  written for the host (`:host`, `:host([data-mode="dark"])`, …): the theme reaches the host and its tree and nothing
  outside, and two roots can carry two themes. Where constructable sheets are missing, the `<style>` goes into the
  shadow root, not the document's head (GPT audit, T1).
- `ThemeController.reset()` gives the page back as it was written. With `<html mobile>` and a saved
  `mobile: 'web'`, a reset took the attribute off altogether; a style control tuned over an inline
  `--pm-shadow-depth: 0.4` and let go left no inline value. The no-flash script and the controller now keep what a
  saved choice goes over, and `reset()`, `set({ mobile: null })` and `tune({ token: null })` put it back.
  **Migration**: the text of `noFlashScript` changed, so a Content-Security-Policy that allows it by hash needs the
  new hash ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-9-no-flash)) (GPT audit, T2).
- `<pm-theme-switch>` without a controller shows the page's mode whoever set it. Two switches on one page (a header
  and a settings panel) disagreed after one was used: each read `data-mode` once and then knew only its own clicks
  (GPT audit, T3).
- `ThemeController`: `state`, and the state a subscriber is handed, is a copy all the way down. Its `tune` map was
  the controller's own, so an editor that changed a draft changed the controller, and saving any other preference
  then applied and stored the draft (GPT audit, A10).
- `ThemeController.dispose()`: stops a controller following other tabs and drops its subscribers. A controller made
  for a preview root had no way to stop: after the root was removed, every change saved in another tab was still
  written to it, and the window kept both (GPT audit, A11).
- `@prismora/elements/react`: a prop that is no longer passed goes back to what the element starts with. The
  wrapper wrote `undefined`, so a `<DataTable>` whose `selected` was dropped on the next record threw while drawing
  (`this.selected.has`) and went on showing the old rows. Every wrapper now puts back the element's own default
  (an empty set, `[]`, `false`), and `<pm-data-table>` reads a missing `selected` as an empty selection whoever
  wrote it (GPT audit, A9).
- `@prismora/elements/react`: `mobile={false}` and `columnMenu={false}` are in server-rendered HTML, as
  `mobile="false"` and `column-menu="false"`. They were left out like any other `false` and set as properties once
  the element loaded, so until then, and for an element that was already registered, the menu took `mobile` from
  its ancestors and the table drew its column menus. An ordinary boolean that is `false` is still left out
  (GPT audit, P2).
- `@prismora/elements/react` and `/svelte`: `Table` and `DataTable` keep the row type. The generated wrappers took
  the element as `PmTable<any>`, so `format: (value, row) => row.totla.toFixed(2)` and
  `onPmRowClick={(e) => e.detail.row.totla}` compiled and failed on the first row drawn. Both wrappers are generic
  now, as the elements are: the row type comes from `rows` (or is given: `<DataTable<Order>>`,
  `DataTableProps<Order>`) and reaches the columns' callbacks, every event and the ref; a row type written as an
  `interface` fits too. In Vue, `Table` and `DataTable` are unchanged and `tableOf<Order>()` and
  `dataTableOf<Order>()` return the same components typed for one row. **Migration**: code that read a field the
  row type does not have, or used a row of no declared type as `any`, no longer compiles
  ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-9-table-rows)) (GPT audit, P1).
- Server data (`src` / `loader` on `<pm-data-table>`, `<pm-combobox>`, `<pm-select>`, `<pm-command>` and
  `<pm-tree>`): the answer to a search that has been replaced is never shown. A request was only given up when its
  replacement started, so an answer that came back while the new search text waited out its `debounce` was drawn
  under the new text, with a `pm-load` for the old query. It is given up, and aborted, the moment the new search is
  asked for (GPT audit, A5).
- `<pm-tabs>`: closing the selected tab never selects a disabled one. The tab after it was taken whatever its
  state, so a disabled tab could be selected and focused, with its panel shown. The next enabled tab is selected
  now, or the one before when none follows; when every tab that is left is disabled, none is selected
  (`selected` is `-1`) and no panel shows (GPT audit, A6).
- `<pm-dialog>`, `<pm-drawer>` and `<pm-command>`: an open one that is taken out of the page and attached again (an
  app moving a view) is modal again. The browser drops a removed dialog from the top layer but leaves it `open`, so
  it came back drawn in the page with nothing behind it blocked, still reporting open, and `show()` changed
  nothing. Modality is restored when it is connected again, and by `show()`, without a second `pm-open`
  (GPT audit, A7).
- `<pm-popover trigger="hover" for="…">` finds its trigger in its own tree. Inside a shadow root it found nothing,
  or a button elsewhere in the page with the same id, and opened for that one. `<pm-menu>` (the button that opens
  it, its submenus), `<pm-menubar>` and `<pm-back-to-top target>` resolve their ids the same way, as
  `<pm-tooltip>` and `<pm-copy-button>` did (GPT audit, A8).
- The sign-in template no longer shows "You are signed in" after the single sign-on step. It did so for any
  address whose domain was in `ssoDomains`, with nothing checked: sample code, but code that `prismora add sign-in`
  hands to a project. The step now ends by handing over: the form is busy and says "Taking you to
  northwind.example's sign-in page…", and "Use a password instead" brings the form back. Where to send the visitor
  is one function, `startSso(email)` in the template's `data.ts`, next to `check`: it returns the identity
  provider's URL or a refusal with a message, and its comment says that the server decides who is signed in when
  the provider sends the visitor back. The invitation template's comments say the same of its "I have an account"
  choice. **Migration**: a project that copied the sign-in template before this release has the old step in its own
  `behavior.ts`: copy the template again (`prismora add sign-in --write --force`), or make the single sign-on branch
  redirect to your identity provider and never show the signed-in state (reported by Socket's scan of 0.8.0).
- The docs site runs on Fyrqo 0.9.0. A page no longer starts a second time after a visit to a page its host had
  added a script to: the docs menu listed every page twice, and one click was handled more than once (the island
  loader runs once now). Forward returns to where the reader was on a page, as Back did, and a page loaded again
  opens where it was left (GPT audit, D1).
- The docs site: a host no longer rewrites text that is shaped like an email address. Cloudflare's email
  obfuscation turned `@prismora/elements@0.8.0` in the CDN and versioning docs, the placeholder of the input's demo
  and the sample people of the templates (19 pages) into links that a script of its own decodes, and put that
  script before the site's. With Fyrqo 0.8.0 the pages then started a second time on the next navigation, and the
  docs menu listed every page twice. Every page now has its body between `<!--email_off-->` and
  `<!--/email_off-->`, which Cloudflare leaves alone (GPT audit, D1).
- The docs site: the docs menu is built once. A click on a docs link replaced its 21 rows up to three times (63
  elements added and 63 removed), and choosing a release drew every group again; narrower than 80rem, or with a
  release in the address, the menu was thrown away and drawn from nothing when it started. The rows are now the same
  elements for the whole visit: a navigation changes what they are marked with, the menu keeps its scroll position
  when the chosen row was in view, and the link that was followed keeps the focus while its page loads. The component
  menu, On this page and the component and template pages start from the server's markup at every width as well.
- The docs site, changelog: each way of choosing a release goes to one place. The picker leaves the page where it
  is, with the release under it; a link (the docs menu, On this page, the pager) goes to the release's or the
  area's heading, under the header; Back and Forward return to where the reader was in that entry, from another
  page too. Before, every choice scrolled the page heading to the top of the window in a later frame, under the
  header, and Back near the end of a release returned to its top (GPT audit, D2).
- The docs site, changelog: the release that shows is in view in the docs menu. The menu scrolled only for the
  page's own row ("Changelog"), so the oldest releases were marked below its bottom edge. It now brings the deepest
  marked row into its own view (the area being read, the release, the page), from either edge, without moving the
  page, and leaves a row that already shows where it is (GPT audit, D3).
- The docs site, on a phone: a release or an area chosen in the docs menu closes the menu. It opened behind the
  drawer, which stayed open until it was dismissed. The drawer closes first, then the page goes to the place and
  puts the focus there; the choice is one step of history. A section chosen in the On this page sheet is one step
  too, where it left the sheet's own entry under it (GPT audit, D4).
- The docs site: a page chosen in the version menu of the header is the page that stays. The open menu has a
  history entry (Back closes it) which it steps back over when an item closes it; when the chosen page arrived in
  that moment, the step walked back out of it ("About versions", then "Changelog", and the browser was on About
  versions again). The choice is followed once the menu's entry has been left (GPT audit, D5).
- The docs site, changelog: a release chosen before the page has started shows alone, at its heading, with the docs
  menu and the picker naming it. On a slow connection the browser revealed it beside the newest release, the menu
  still marked the newest, and the page jumped once its code arrived (GPT audit, D6).
- `<pm-editor>`: a `value` set before the element is defined (a framework that renders the tag first and loads the
  elements in a later chunk) is kept in WebKit 27.2 as well, the build Playwright 1.66 tests with. Its HTML parser
  runs waiting work in the middle of the element's start-up, and the editor then wrote its empty start over the
  value.
- `<pm-form>`: a server answer that arrives after the form changed is about what was sent. An error for a field
  edited since is dropped, and so are all of them after a reset or once the form holds another record (its `action`
  changed). Before, the answer to the first record's save marked the second record's fields (GPT audit, B3).
- Form controls: `form.reset()` puts back each control's default before it returns, in what the form sends
  (`FormData`, a submit right after) and in its validity. All but two of the 26 controls sent the edited value, and
  a required one that reset to empty still passed, until the next frame: the browser submitted a discarded name and
  file. For the controls with a text value (input, textarea, number, select, combobox, checkbox and radio groups, the
  date, time, colour and phone pickers, PIN, slider) the default is the `value` attribute at the time of the reset, as
  `defaultValue` is for a native field; the others, whose attribute follows their state, keep the one they had when
  first connected (GPT audit, B4).
- Form controls: a control moved to another place in its form (a framework reordering fields, a step of a wizard)
  keeps what the user entered. It went back to its first value each time it was attached again, and a later reset
  brought that back too (GPT audit, B5).
- `<pm-select>` and `<pm-checkbox-group>`: a chosen option that is taken away (options replaced or removed, or
  `options` set to another list) is no longer chosen, sent or counted by `required`. A select with a placeholder becomes empty,
  one without shows and holds its first option, as a native select does. While options load from a server, a value
  waits for them as before (GPT audit, B6).
- `<pm-checkbox-group>`, `<pm-toggle-group>`, `<pm-combobox multiple>` and `<pm-tree-select multiple>`: setting
  `values` to a list that joins to the same text as the current one (`['a,b']` and `['a', 'b']`) now updates what the
  control shows and sends. It kept the old list (GPT audit, B7).
- `<pm-number-input>`: the arrow keys, the buttons and `stepBy()` step as a native number field does, in exact
  decimals from `min` (or 0): `step="0.1"` from 0.2 gives 0.3, not 0.30000000000000004; a value off the steps goes to
  the next one in that direction; `min` and `max` hold; an empty field starts from `min`. `1e-7` steps and negative
  values work too (GPT audit, B8).
- `<pm-date-picker>`: a value from any source, typed, set from code, in the `value` attribute or restored, is checked
  as a typed one is: a date that does not exist (`2026-02-30`), one outside `min`/`max` or refused by
  `isDateDisabled`, and a range whose end is before its start or missing make the field invalid with a message, and
  it shows what it holds. Before, a value set from code was sent as valid. An open range is not supported: both
  ends are required (GPT audit, B9).
- `<pm-scheduler>`: on the days the clocks change, events and the hours of the grid follow the wall clock. An event
  at 09:00 is drawn at 09:00, where it was drawn an hour off for the rest of the day, and a click on the 10:00 row
  makes a slot from 10:00 to 11:00. The hour the clocks skip starts when they go on (03:00 for 02:00), and the hour
  that comes twice is the first one (GPT audit, B10).
- Theme: two `ThemeController`s of one page that share the saved choice (two theme switches, a switch and a settings
  panel) follow each other. One kept showing and applying the old mode after the other changed it (GPT audit,
  B13).
- Theme: another tab clearing the site's storage (`localStorage.clear()`, which tells other tabs with a `storage`
  event whose `key` is null) puts the theme back to its default in this tab too, as removing the key did. Before, it
  was not heard (GPT audit, B14).
- `<pm-pin-input>` with large text on a phone (the root font doubled, at 320 px): the cells shrink to fit and their
  gap stops growing, so a code of 4 to 8 digits, grouped or not, stays on screen. The cells ran 144 px past the
  screen's edge, and typing a code scrolled the page sideways (GPT audit, B17).
- Large text on a phone (the root font doubled, at 320 px): `<pm-calendar>`, `<pm-cascader>`, `<pm-combobox>`,
  `<pm-rating>`, `<pm-select>`, `<pm-transfer>`, `<pm-tree-select>`, `<pm-app-bar>`, `<pm-button-group>` and
  `<pm-chart>` fit the screen; each made the page wider. A field's label and control are no wider than the field
  (a long value is cut short), calendar days get narrower, rating stars, a button group's buttons and the
  transfer's buttons go to a second line, an app bar with a border counts it in its width, and a chart's table for
  screen readers no longer widens the page. Nothing changes at the normal text size (GPT audit, enlarged-text
  overflow).
- `<pm-dialog>`: `show()` while the dialog is closing (its exit transition, or the moment before its `close`
  event) leaves it open. It closed anyway, so a dialog opened again at once, as a list's next row does after Save,
  stayed shut.
- `<pm-data-table>`: rows without their `row-key` field are known by their position, and a selection made that
  way is dropped when `rows` is replaced, since the same position is another row then. It stayed selected and
  went to whatever row came there. In the React and Svelte wrappers and on the element's type, `rowKey` is a
  field of the row type (`keyof Row & string`); `Row` (or `YourRow & Row`) takes any name. **Migration:** a table
  with a row type whose `rowKey` names a field the type does not have no longer type-checks
  ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-9-row-key)) (GPT audit, B11).
- `<pm-data-table manual>`: a selection made over several pages is exported whole. The table remembers the selected
  rows of every page it has shown, so `pm-selection-change`'s `rows`, `toCsv({ selectedOnly: true })` and the
  toolbar's Export hold them, where they held the current page's only and dropped the others without a word. A
  selected key whose row the table never had (a selection set from code) cannot be exported: the new cancelable
  `pm-export` event lists those keys in `detail.missing` with the rows it will export, so an app can export from its
  server instead, and the toolbar says how many the file leaves out (string `exportMissing`) (GPT audit, B12).
- The docs site: the current page's row comes back into the docs menu's view when a search that hid it is cleared,
  beside the page and in the drawer. It stayed below the menu's fold. Only then: typing leaves the menu where it is,
  and the page and the focus (in the search field) stay (GPT audit, B1).
- The site, a component's preview page on a 320 px phone: the toolbar and app bar previews no longer make the page
  wider than the screen (52 and 19 px); the demo's box takes the width there is (GPT audit, B16).
- The site's theme generator leaves the address as it is until the theme changes. It wrote the default theme's link
  a moment after the page opened.

## 0.8.0 (2026-12-11)

### Elements
- `<pm-zoom>`: a view of any content (an image, a diagram, a chart, a map) that the reader zooms and pans: the buttons
  (zoom out, the level, zoom in, reset), a pinch on touch or a trackpad, Ctrl or ⌘ with the wheel, a double click or
  double tap, and the keys (`+`, `-`, `0`, arrows). The content stays inside the view, and at the smallest zoom a swipe
  still scrolls the page. A press that does not move still clicks what is inside. `min`, `max`, `step`, `scale`,
  `wheel="zoom"`, `hide-controls`, `pm-zoom-change`. `<pm-image zoomable>` uses it in its large view, which a click on
  the image no longer closes (Close, Escape or a click around it do).
- `<pm-scroll-area>`: the `.pm-scroll-area` block as an element. Its edges fade (or, with `edges="shadow"`, shade)
  only while content is hidden past them, following the scroll position in every browser and from the keyboard as
  well as the pointer; it is focusable only while its content overflows, a named region with `label`, scrolls one
  way or both (`orientation`), and fires `pm-scroll-end` when the reader reaches the end. The class moved from
  `components/helpers.css` to its own `components/scroll-area.css` (still in `prismora.css` and `core.css`).
- `<pm-filter-bar>`: the `.pm-filter-bar` block as an element, with its own search field (`pm-search` a moment
  after typing stops, at once on Enter), your filters in its default slot, view switches and actions in `end`, and a
  "Clear all" button while the search has text or `active` says filters are applied (`pm-clear`). The search takes
  the first row on a phone. **Migration:** `.pm-filter-bar` and `.pm-filter-group` moved from the page layout
  (`layout.css`, part of `foundation.css`) to `components/filter-bar.css` (still in `prismora.css` and `core.css`):
  a page that pairs `foundation.css` with the plain class imports `@prismora/elements/css/components/filter-bar.css` too
  ([upgrade guide](https://www.prismora.design/docs/upgrading#v0-8)).
- `<pm-bulk-bar>` and the `.pm-bulk-bar` block: what can be done with the rows picked in a list or table. The bar
  shows while `count` is above 0, screen readers hear the new count ("3 selected", `label` with `{count}`) without
  focus moving, the actions go in its slot, and its clear button or Escape fires `pm-clear` and hides it. `sticky`
  keeps it at the bottom of the list while rows scroll under it.
- `<pm-wizard>` and `<pm-wizard-step>`: a form in steps. The step indicator is `<pm-steps>`; Next checks the current
  step's fields with the browser's constraint validation (native controls and Prismora's form controls alike), keeps
  an invalid step, shows its messages, focuses the first invalid field and marks the step in the indicator; Back
  never checks; Enter in a text field moves on; completed steps can be revisited from the indicator. Finish checks
  every step, fires `pm-finish` and submits the form around the wizard unless that is cancelled. Focus moves to the
  new step's title ("Step 2 of 3"). Events `pm-change` (cancelable) and `pm-invalid`; the text is in `strings`
  (`WIZARD_STRINGS`).
- `<pm-notification-center>`: a bell with the unread count (its name says it: "Notifications, 3 unread") that opens
  a panel of `notifications` grouped by day (Today, Yesterday, then weekdays and dates in the page's language),
  newest first, unread ones marked. Choosing one marks it read and fires `pm-select`; "Mark all as read" marks the
  rest; each change is a `pm-read` event with the ids. Empty state, a `footer` slot, Up / Down between
  notifications, focus back on the bell when it closes, and a bottom sheet in native mode on a phone. The text is in
  `strings` (`NOTIFICATION_STRINGS`).
- `<pm-composer>` mentions: give `mentions` a list of people (`{ id, label, description }`) and typing `@` opens a
  list of them that narrows as the name is typed (names that start with it first, accents ignored; an email address
  is not a mention). Up / Down, Enter or Tab, Escape and the pointer work in it; the chosen name is written in
  ("@Ada Lovelace") and fires `pm-mention`. `pm-send` now also reports the ids of the people the message still
  mentions (`{ value, mentions }`). `mentions-label` names the list.
- `<pm-file-upload crop>`: a crop step for pictures. Each picture opens in a dialog with a frame of the shape asked
  for (`crop="1"`, `"16/9"`, `"4:3"`, or empty for its own shape); it is dragged, zoomed (slider, wheel, pinch, `+`
  and `-`) and moved with the arrow keys under the frame, and Apply adds the cropped picture (drawn on a canvas, in
  its own type, `pm-crop` with the original) instead of the original; Cancel leaves it out. A cropped picture in the
  list can be cropped again from the original. The text is in `strings` (`CROP_STRINGS`). A file row now has a
  column per button, so the crop button sits beside the remove button.

### Charts
- `<pm-chart>` draws six more types: `combo` (bars with lines on a second value axis, each axis captioned with its
  series; a series sets `kind` and `axis`, and its own `prefix` and `suffix`), `scatter` (series of `points`,
  `[{ x, y, size?, label? }]`; with `size` they are bubbles whose area follows it, and `labels` names the axes),
  `radar` (one spoke per label, one outline per series, anticlockwise in right-to-left pages), `funnel` (one stage
  per label, with each stage's share of the first and of the one before), `heatmap` (one row per series and one
  column per label, shaded in five steps of the tone, with its scale as the legend; a calendar is weekdays by weeks)
  and `gauge` (one value on an arc). A stacked area chart is `type="area" stacked`; its tooltip now gives the total.
- `min` and `max` fix the value axis (the y axis, a radar's centre and rim, a heat map's lightest and darkest step,
  a gauge's ends) instead of working it out from the data.
- Every type is read with the arrow keys (up and down move between the rows of a heat map and the stages of a
  funnel), has a tooltip and a table for screen readers laid out the way it reads, and `pm-select` gives the point's
  series as `detail.series` for heat maps and scatter charts. Marks fade in, and a gauge sweeps to its value, unless
  motion is reduced.
- The AI catalogue's `chart` takes the new kinds, series fields, `min` and `max`.
- The chart is split into modules per type (`packages/elements/src/chart/`), with the arithmetic in a DOM-free,
  unit-tested `logic.ts`. `ChartPoint` and `ChartType` are exported; `ChartSeries.values` is optional (a scatter
  series may have `points` only).

## 0.7.1 (2026-12-11)

### Fixes

- **Site: a template's preview always shows.** Opening a template (`/examples/<id>`), by its address or from the list, sometimes left the preview an empty card for good. The preview's frame is in the page as served and loads while the page's own script is still on its way; when the preview was ready and the frame loaded before that script ran, nothing was left to tell the page, and it kept the placeholder. The preview now marks itself ready, and the page asks when it starts.
- **Site: the header is drawn once.** After the first paint the header was drawn again as the page started: the colour mode switch was an empty box until its element was defined, the dot on Display settings, the bottom tab bar and the checked phone layout appeared only once the saved choices had been read, a saved right-to-left direction turned the page round, and on Apple keyboards "Ctrl K" became "⌘ K". The page now holds each variant and CSS shows one, from the width and from what the script in `<head>` puts on `<html>` before the first paint (the saved mode, phone layout and direction, the keyboard); the mode switch is in the page as plain markup until the element takes over. A test compares the served header with the started one, as pictures and change by change, on a wide screen, a tablet and a phone.
- `pm-theme-switch` and `pm-theme-settings` are not drawn a second time when they are handed a `controller` that holds what they already show, which is every page load (the page is drawn from `data-mode` and the other attributes on `<html>`, written by the no-flash script from the same saved choices). `pm-theme-settings` also no longer redraws for a choice it does not show (the font, the phone layout, a style control). A switch or settings panel taken out of the page and put back follows its controller again.
- `pm-segmented` is never wider than what holds it before it is defined, as after: a row of options wider than a phone made the whole page a few pixels wider until the element started, and what was fixed to the screen (a tab bar) moved when it did.

## 0.7.0 (2026-12-11)

### Features

- **One package.** `@prismora/elements` now has the CSS, the theme engine, tokens, colour, motion and the React, Vue, Svelte, Solid and Angular wrappers as subpaths: `@prismora/elements/css`, `/theme`, `/tokens`, `/color`, `/motion`, `/react`, `/vue`, `/svelte`, `/solid`, `/angular` ([why](docs/rfcs/0001-one-package.md)). The frameworks are optional peer dependencies. `@prismora/cli`, `@prismora/icons`, `@prismora/fonts` and `@prismora/mcp` stay separate. `prismora init` installs `@prismora/elements` alone and `prismora add` writes the new imports. **Migration:** nothing breaks: `@prismora/css`, `tokens`, `theme`, `color`, `motion`, `react`, `vue`, `svelte`, `solid` and `angular` get one last release, 0.7.0, that re-exports its new path (old CSS paths included), and are then deprecated. Move each import to its new path and remove the old packages; `prismora doctor` lists them, and the [upgrade guide](https://www.prismora.design/docs/upgrading#v0-7) has the table.

### Fixes

- Code in `.pm-prose` is never hyphenated: `hyphens: auto` of the prose reached inline `code`, `kbd` and `pre`, so an identifier like `revalidate` broke as "revali-date" and a table column shrank to the hyphenated word. They still wrap where they must.

## 0.6.0 (2026-12-11)

### Features

- **Icons on demand.** `registerIconLoader(loadIcon)` (`@prismora/elements/icon`, `@prismora/icons/lazy`): a `<pm-icon>` that names an icon nobody registered fetches just that icon, once, and every icon of that name draws. For names from data or markup, instead of shipping the whole set.

### Fixes
- Form fields don't move the page when they start: before it is defined, `pm-input`, `pm-select`, `pm-combobox`,
  `pm-color-picker`, `pm-date-picker`, `pm-time-picker`, `pm-number-input` and `pm-phone-input` hold their label and
  control height (every size), and a select's or combobox's options no longer show as a list until then.
- The site's name reads www.prismora.design everywhere it is shown, as its address already was: link previews, the
  version menu, package READMEs and the QR code demo.
- `pm-tooltip` no longer throws when it is removed while its show delay runs (moving the pointer over a trigger, then
  closing what holds it): the timer called `showPopover()` on an element out of the page, and so did the retry. A
  tooltip moved in the page no longer gains a second pair of pointer listeners, which could close it while hovered.
- **Site: a page loads only the fonts and icons it shows.** The pairings' fonts were one 3 MB stylesheet with every font inlined, loaded on every page; each pairing is now a small stylesheet pointing at font files, loaded when something on the page uses it. Named icons in demos load one by one instead of the 238 KB set.
- **Site: the header is right on the first paint on every screen.** Its markup depended on the width, which only a script knows, so phones first drew the desktop nav (its links on top of each other behind the buttons, and the controls pushed off the edge) until the page started. Both navs are now in the page and CSS picks one by the width. A visitor's saved font pairing also stays after moving to another page.
- **Downloads no longer fail in Firefox.** Exports (data table, dashboard, settings, billing, booking, `downloadFile()` and the generator) revoked the file's URL 1 s after the click, or at once (booking). Firefox reads the file after the click returns, so on a busy machine the download failed with an `InvalidStateError`. The URL now lives for a minute; a test checks every download.
- **Site: every layout that differs by width is right on the first paint.** The components and templates filter, the docs and components menus, "On this page", the generator's settings, the preview toolbar of component and template pages and the icons page's controls were picked by a script from the width, so phones first drew the desktop version and then swapped it (on `/components` every card jumped up 98 px). The page now holds both and CSS shows one (`site.css`, `.site-from-*`/`.site-below-*`). Lists that have one copy move into their sheet while it is open. Without scripts the wide versions stay at every width, as before.
- **Site: no error in Firefox when a page is left as it loads.** The service worker registration Fyrqo writes left
  its promise unhandled, and Firefox rejects it with an InvalidStateError when the page is left before it settles
  (logged as uncaught, with no location). Fyrqo 0.7.1 handles that failure in its own script, which the site now uses.
- `pm-segmented` draws its well before it is defined, so the track does not appear when it starts.
- Nothing moves when elements start on a server-rendered page. Before it is defined, `pm-button` takes the box it
  will draw (height, padding, type size, room for its icons), `pm-theme-switch` holds its box (segmented or toggle),
  `pm-segmented` lays out its segments as the defined control does (every size), `pm-code-block` leaves room for its
  bar, and `pm-fab` stays hidden.
- A skeleton's shimmer no longer moves the skeleton: the `pm-shimmer` effect utility and the skeleton both named
  their keyframes `pm-shimmer`, so on a page with both, whichever stylesheet loaded last won and the skeleton blocks
  slid sideways by their own width. They are now `pm-skeleton-sweep` and `pm-shimmer-sweep`, and the CSS build
  refuses two different `@keyframes` of one name.
- A toolbar without a box (`data-plain`) no longer cuts off the shadows of its buttons: it keeps room for them
  (`--pm-sf-raise-reach`) and takes it back with its margins, so it sits where it did.
- **Docs: what was missing is there.** The CLI section of [AI, MCP & CLI](https://www.prismora.design/docs/ai#cli)
  lists every command (`add`, `list`, `tokens`, `validate`, `update` and `theme export` were missing) and every
  option; the [upgrade guide](https://www.prismora.design/docs/upgrading) has the 0.4 and 0.5 sections that the
  changelog asks for; and the READMEs name every entry point (`@prismora/elements/confirm`, `/sheet`,
  `/layout`, `/qr`, `/highlight`, `@prismora/css/core.css`, `@prismora/theme/browser`, `@prismora/mcp/tools`,
  `@prismora/fonts/all.css`, …).
- **Security: links that lead to another site are refused like `//host`.** `pm-editor` and `pm-block-editor` kept a
  link to `/\evil.example`, which browsers open as `//evil.example`; only paths on the site (`/docs`) pass now.
- **The code highlighter no longer freezes on a pasted tag.** An unclosed tag with many empty attribute values
  (`<a !="" !="" …`) made its pattern backtrack exponentially (two seconds at 40 values, doubling with each one); it is
  linear now. `<SCRIPT>`, `<Style>` and `</script >` are highlighted as script and style too.
- Generated code: a style value keeps its backslashes (`content: '\2014'` in React), a snippet that uses no
  Prismora wrapper has no empty `import {  } from '@prismora/react'`, and `from: './lib/'` gives `./lib/data`.
- `icon()` escapes the icon's name and stroke width in the markup it returns, as it did its label and class.
- `prismora validate` and the MCP `validate_markup` tool check a label's text in one pass, and the inline no-flash
  script escapes its JSON (`noFlashScript`'s output is unchanged).

### Cards
- `.pm-card-link`: a link that opens the whole card (put it on the title). It covers the card for the pointer while
  the keyboard and screen readers get one named link; other controls in the card stay above it, and the focus ring
  goes around the card.

### Surfaces
- `--pm-sf-reach`: how far a container's shadow reaches towards the light (about 24px on neumorphic, `0px` on the
  others), and `--pm-sf-raise-reach`: how far a raised piece's shadow reaches on any side. A `.pm-grid` or
  `.pm-bento` of cards keeps its gap at least `--pm-sf-reach`, so the shadows of neighbouring neumorphic cards no
  longer run together (a grid of anything else keeps its own gap).

### Frameworks
- **Fyrqo 0.8.** `examples/fyrqo` and the site run Fyrqo 0.8.0, which is one package: the static adapter is
  `fyrqo/adapters/static`, and `@fyrqo/adapter-static` is gone from both. The daily version check builds the
  reference app on Fyrqo 0.1 (with its `@fyrqo/adapter-static`) and on the latest release. Nothing changes in
  Prismora: an app on Fyrqo moves with `bunx fyrqo migrate one-package`.

### Project
- **The docs keep up with the code.** A test reads each package's `exports`, `prismora --help`, the helper modules
  and the changelog, and fails when an import path, a command, an option or a release's migration is missing from
  the docs, or when the docs name an option that is gone. CI fails a pull request that adds a changelog line (other
  than a fix) without changing the docs, unless the line says why: `<!-- docs: none, <reason> -->`.

## 0.5.0 (2026-12-09)

### Layout and screen size
- Layout widths are tokens: `--pm-width-page` (80rem, was 72rem written into five rules), `-wide` (96rem, was 90rem),
  `-prose`, `-narrow`, `-media`, `-dialog` and `-form`. The site header, sections, footer, `.pm-page`,
  `.pm-container` and app content all use `--pm-width-page`, so setting it once moves every edge together;
  `--pm-container` still sets one block's width.
- Large screens are no longer a small page in a wide margin: from 1280px to 1920px wide the root size grows from the
  user's size to 1.125 times it (`--pm-root-size`), and everything in rem (type, space, controls, widths) follows.
  `typography.growth` in the theme sets how much (1 keeps it fixed). The user's text size (`data-text-size`) still
  applies on top; it now sets `--pm-text-scale` instead of the root `font-size`.
- The page gutter (`--pm-gutter`, 1rem on a phone to 2rem on a laptop), section spacing (`--pm-section-space`,
  `--pm-section-space-sm`) and hero spacing (`--pm-hero-space`) are fluid tokens instead of values in each rule.
  Migration: CSS that set `font-size` on `html` for the text size should set `--pm-text-scale` instead.

## 0.4.0 (2026-12-09)

### Frameworks
- [Fyrqo](https://www.fyrqo.com) is supported: `prismora init` detects it and puts the styles in
  `src/routes/+layout.tsx` and the no-flash script in `app.head` of `fyrqo.config.ts`. `examples/fyrqo` is its
  reference app (elements registered by the islands that use them), browser-tested with the others, and the daily
  version check covers Fyrqo 0.1 and latest. TSX type-checks Prismora's element attributes from Fyrqo 0.1.2.

### Icons
- `@prismora/icons/brands` has every Simple Icons mark released under CC0: 3,263 brand marks, up from 136. Each is
  still its own export, so an app ships only the marks it imports. Names are the Simple Icons slug (`nike`,
  `openai`); a slug that is already a stroke icon's name ends in `-logo` (`bitcoin-logo`, like `apple-logo`), and a
  name that starts with a digit is exported with `_` in front (`1password` → `_1password`). Marks with another
  licence (GPL, CC-BY-SA, non-commercial and custom terms) are not included.
- **Removed** the 9 brand marks whose licence is not CC0: `git`, `yarn`, `deno`, `javascript`, `rust`, `vue`,
  `angular`, `storybook` and `android` (GPL, CC-BY, CC-BY-SA and non-commercial terms, which would bind every app
  that ships them; earlier releases called every mark CC0). The generator now refuses any mark that is not CC0.
  Migration: an import of one of these names fails to build. Use a stroke icon instead (`code`, `package`,
  `smartphone`, `layers`), or the brand's own artwork under its owner's terms.

### Site
- The icons page loads brand marks on demand: a small name index when the page opens, and each mark as its own SVG
  file only when its tile is shown, 120 at a time with "Show more". The page script carries no brand drawings.
- The generator no longer reports an error when the share link in the address bar cannot be updated (WebKit can stop
  the compression while the page is being left); the theme is still saved, and the previous link stays.

## 0.3.1 (2026-12-08)

### Dependencies
- `@prismora/fonts` depends on the latest Fontsource builds (5.3.1, Manrope and Source Serif 4 at 5.3.2); Next.js
  16.5.1 and SvelteKit 3.5.1 in the site and the examples, `@solidjs/web` 2.0.5 for `@prismora/solid`.
- Each example keeps its own TypeScript: the React and Solid examples are on TypeScript 7 (Vite builds them, and
  both type-check clean with it). The rest stays on TypeScript 6 because its tools load TypeScript as a library,
  which TypeScript 7 does not offer yet: Angular 22.3's compiler (`>=6.0 <6.1`), Next.js's type check, Vue's
  language tools, `svelte-check` 4.7 and `@sveltejs/package` 3 (the site, `@prismora/svelte`), and the repo's own
  build tools (`tools/manifest.ts`, `tools/build-patterns.ts`). Solid 2 waits for a stable `vite-plugin-solid`
  (2.11 supports Solid 1 only); `@prismora/solid` already supports Solid 1 and 2.

### Project

- **OpenSSF Scorecard.** A weekly and per-push check of how the repository is kept (branch protection, CI, pinned and
  updated dependencies, signed releases, security policy), published for anyone to read; its badge is in the README.
  Changes from contributors reach main through a pull request with green CI.

### Site

- **One version of the docs.** The site documents the latest version only; the copy of the 0.2 docs is gone (no one
  used 0.2). A copy of an earlier version's docs is kept only when people use that version
  (`bun tools/version.ts <next> --keep-docs`).

- **"On this page" is nested like the docs menu.** Subsections hang from a guide line under their section, the
  section stays marked while one of its subsections is read, and long titles wrap instead of being cut short.
- **The site's address is www.prismora.design everywhere.** Pages told search engines `https://www.prismora.design`,
  which only redirects there (canonical links, sitemap, robots.txt, share previews); package homepages, READMEs,
  the MCP server's links and the schema address of `prismora.json` now name the real address.

### Components

- **Deprecation notices name the right version.** `close()` on the date, time and colour pickers and the drawer's
  `placement` said "deprecated since 0.2.1", a version that was never released; they say 0.3.0, the release they
  came in. A test keeps every deprecation on a released version.

### Motion

- **`withViewTransition()` runs the change once.** When the browser skipped the transition (another one started, the
  tab was hidden) it ran `update` a second time and left a rejected promise unhandled; now the change is made once,
  only the animation is lost, and an error thrown by `update` reaches the caller.

## 0.3.0 (2026-12-07)

### Dependencies
- The site and the SvelteKit example run on SvelteKit 3, Vite 8, `@sveltejs/vite-plugin-svelte` 7 and
  `@sveltejs/adapter-static` 4; TypeScript 6 across the repo; Astro 7 in its example; `@vitejs/plugin-react` 6;
  `@sveltejs/package` 3 for `@prismora/svelte`; `zod` 4 for `@prismora/mcp`; GitHub Actions checkout and setup-node v7.
  Their configuration moved from `svelte.config.js` into `vite.config.ts` and `$lib` became `#lib`, as SvelteKit 3 asks.
- Dependabot proposes every update daily, majors included, grouped so that a framework and its build tools arrive
  together; Lit is no longer left out.
- Vue 3.5.47, Svelte 5.60.2, `lucide-static` 1.88.0 and `simple-icons` 16.40.0. TypeScript 7 and Solid 2 are held
  back in `.github/dependabot.yml`, each with the reason: Angular 22's compiler requires TypeScript `>=6.0 <6.1`,
  `svelte-check` and `@sveltejs/package` accept TypeScript 5 and 6 only, and the stable `vite-plugin-solid` supports
  Solid 1 only.

### Framework versions
- Supported versions are listed in `frameworks.json` and on [/docs/frameworks](https://www.prismora.design/docs/frameworks#supported-versions):
  React 18.2+, Vue 3.3+, Svelte 5.25.6+, Solid 1.8+ and Solid 2, Angular 20+, Next.js 15+, Nuxt 3+, Astro 5+. A new
  test builds each framework's reference app against the packed packages on its oldest supported release and on the
  newest release of every supported major, then drives it in Chrome. It runs on every push and daily
  (`.github/workflows/versions.yml`, one job per framework), with the newest releases fetched from npm.
- `@prismora/react` accepts React 18.2 and later (it was 19): the wrappers set properties and listen to events
  themselves, and React 18.2 and 18.3 pass the same tests as 19.
- `@prismora/svelte` ships its components as plain JavaScript (the types stay in the `.svelte.d.ts` files beside them),
  with event handlers in the script instead of TypeScript in the markup. Before, an app's Svelte compiler had to
  read the components' TypeScript. It needs Svelte 5.25.6 or later: earlier Svelte 5 releases fail to server-render a
  bound component inside another component's children (an `Input` in a `Card`).
- Every stylesheet export (`@prismora/css/foundation.css`, `@prismora/fonts/pairing-inter.css`, …) has type
  declarations. TypeScript 6 checks side-effect imports, and frameworks that declare no `*.css` types (Next.js 15)
  failed to build with `Cannot find module or type declarations`.
- `@prismora/angular` is compiled with Angular 22; Angular 20.0 and 21 apps link it (tested daily).

### Surfaces

- **Outline draws every soft piece by its line.** On the outline surface fills are not how a piece is seen, yet a
  soft button, a badge, an avatar, a chat bubble, a count, a stat's change, an empty state's or a result's icon, the
  current nav item, a selected list or tree row and a kanban lane kept only their tint. A new surface token,
  `--pm-sf-soft-line` (`100%` on outline, `0%` elsewhere), draws each in its own tone's border colour; nothing changes
  on the other surfaces.
- **Glass in light mode reads like glass in dark mode.** Measured against the pixels behind every text run in every
  component, light glass failed WCAG AA in 52 places. Wells, table heads and quiet fills were a veil of the text
  colour, which lifts as frost in dark mode but turned a muddy grey in light mode; they are now white frost, lighter
  than what they sit on in both modes. Muted text on glass is mixed from the theme's text and canvas colours, a step
  darker, so it keeps 4.5:1 over the tint. The page behind light glass stays pale enough for every tone's text (its
  glows were measured down to 23/19/15%); the panes keep their white, rim and shadow. Dark mode keeps its colour.
- **Solid buttons keep 4.5:1 on glass and gradient.** The sheen across a solid fill lightened the accent under white
  text to 4.2:1; it is half as strong.
- **Pin input: `separator-text`.** The mark between the groups `separator` makes was always `–`; it is now yours to
  set (`/`, `·`, a space), and empty leaves a gap with no mark. Its part is `separator`.
- **Number input steps press in.** Inside a field (pressed in on neumorphic) a step rose on hover, the wrong way round;
  hover now only lights it and a press sinks it.
- **Avatar stack on neumorphic** rises along the circles' outline (a drop-shadow filter), not as a pill behind them
  that showed straight edges between the avatars.
- **Data table on a narrow screen: the rows come first.** The toolbar is one line: the search, then icon buttons
  (sort and filter, columns, export; each named for screen readers and in a tooltip), with your own toolbar content
  under it. Sort and filters open from their button (a badge counts those in use) as a grid of fields labelled with
  their column. A pinned row is a card like the others, with its checkbox in it; a merged cell paints no fill over
  its card. New string: `sortFilter`.
- **Phone audit: every component checked at phone width, native and web layouts, light and dark.**
  - Touch-size targets on touch screens (`--pm-touch-min-sm`): field action buttons, colour swatches, rating stars,
    kanban add, carousel dots, code-block buttons, table sort headers, the "Show more" trigger, checkbox, radio and
    switch labels, sliders and range sliders. The splitter's bar takes a 24 px target (the touch size on touch
    screens) without moving the panes; a tag's remove button is never under 24 px; a data-table row checkbox is
    tapped anywhere in its cell; slider marks have a 24 px target.
  - Toolbars (`pm-toolbar`, the editor's and the block editor's) stay on one row and scroll sideways when they run
    out of room, with the edge that has more fading out; they no longer wrap a separator onto a line of its own. An
    editor whose buttons are all disabled wraps instead.
  - Banner on a phone: icon, text and close on one row, the text using the full width, actions under it.
  - App bar: on a phone-width screen the search field gets its own row (as in the native layout) instead of being
    squeezed.
  - Narrow tables: the label column is sized from the table, so every card, and the total, line their values up;
    the data table's total has one line above it.
  - Cookie consent: "Save choices" is the accent button (it was a grey one that read as disabled).
- **Drawer and dialog: three style hooks.** `--pm-drawer-max-size` (tallest a top or bottom drawer grows; below that it
  is as tall as its content), `--pm-dialog-backdrop` and `--pm-dialog-backdrop-filter` (the colour and filter over the
  page behind; `transparent` and `none` keep it clear). The close button's place is in the stylesheet
  (`.pm-dialog-close`), and in a bottom sheet it is level with the title under the grab handle.
- **Light glass has an edge.** Its rim was white, invisible on a white pane over a pale page, so nothing had a crisp
  boundary. In light mode it is now a fine hairline of the text colour (16%, times `glass.edge`); the white highlight
  along the top stays. Dark mode keeps its light rim.
- **Neumorphic quiet fills go towards the light.** `sf-subtle` (a table head, a drop zone) darkened an already darker
  page and took green and blue accent text under 4.5:1; like every fill under text on neumorphic, it is now lighter.
- **Avatar initials** take a step towards the text colour, so they stay readable on a fill inside another fill (an
  avatar in a tag or a button).
- **A theme fixed to one scheme keeps it.** `scheme: 'dark'` (or `'light'`) now wins over a `data-mode` on the same
  element whatever order the stylesheets load in; a dark-only theme opened in light mode drew light-mode fills under
  its light text.
- **A tag's remove button is drawn at full strength** (it was faded to 75%, under 3.5:1 on soft tags).
- **Segmented meter on outline.** The steps still to go (password strength) were near invisible on outline; they now
  take a light line-colour fill, as the plain meter's track has its ring.
- **Marquee keeps its items' shadows.** The marquee clips what scrolls past, which cut the raised shadow of pieces on
  neumorphic at the top and bottom. It now has room across the run (`--pm-marquee-room`, default `--pm-space-4`)
  that is given back with a negative margin, so the items do not move.

#### Fixed
- Neumorphic is easier to read. Light mode had shadows too faint to show a raised piece: the shade is stronger
  (34% of the shadow ink, from 22%) and the highlight is pure white (from 85%). Small raised pieces (buttons, chips,
  the selected segment, badges) were outlined only by wide soft shadows, which on a dark page blurred into a grey
  haze: they now take a short, tight pair of shadows and a 1px bevel inside the edge (`sf-raise`, `sf-line-raise`),
  and dark mode's shade is stronger (65%, from 55%). `--pm-shadow-strength` and `--pm-neu-highlight` still scale both.
- Wherever the standard and the `-webkit-` `backdrop-filter` are both written, the standard one comes last. Vite 8's
  CSS minifier keeps only the last of the two when their value is a `var()`, so built apps lost the glass blur in
  Chrome and Firefox. A contract test keeps the order.
- On neumorphic, the pieces that were still flat are raised or pressed in like the rest: ghost buttons (copy and share
  buttons too), every badge, avatars, counts on tabs, nav items and kanban columns, stat deltas, chat bubbles and the
  day chip, timeline markers, today and the chosen day in calendars, pagination pages (the current one pressed in),
  scheduler events, kanban lanes (pressed in), the icons of results, empty states and the upload zone, the current nav
  item (pressed in), banners and code blocks. Separators are engraved. Flat, outline, gradient and glass look as
  before, except that banners and code blocks take the light lift of a bar on gradient and glass.
- On neumorphic, whatever is under the pointer or the keyboard rises: menu and dropdown items, list box, select,
  cascader and time options, list, tree and table rows, nav items, calendar days, tab close, input and stepper buttons
  and every small hover button. Selected options, list and tree rows and table rows press in. A contract test makes
  every hover fill carry the hover shadow.
- On the neumorphic surface, everything drawn with a line now follows the surface too: outline buttons (and with
  them button groups, the command button, share and copy buttons), tags, outline badges, keys, toggles (pressed in
  when on), step markers, the tree's checkboxes, the editor and phone-number fields, the upload drop zone, bordered
  empty states, and the alert, accordion, bordered list, splitter and cookie-consent panels. Before, they stayed flat
  with a border. Flat, outline, gradient and glass look the same as before, except that alerts, accordions, bordered
  lists, splitters and consent items now take the same light lift as tables on gradient and glass.
- The toolbar, sortable items, kanban cards, the carousel and pull-to-refresh buttons, the chart's tooltip, the
  cookie-consent panel, the hero frame and the call-to-action band draw their line with `--pm-sf-border`, like cards
  and menus. Before, they kept the fixed hairline while their shadow followed the surface, so on outline (strong
  lines) and glass (light edges) they did not match the pieces around them.
- In Safari (WebKit), the data table's filter and rows-per-page selects drew the browser's own box, so they skipped
  the surface (flat on neumorphic). They now draw their own box and chevron, like `.pm-select`.
- The gallery pictures of the components and templates are taken again with these fixes.
- Two new checks keep this from coming back: a piece whose shadow comes from the surface must take its line from the
  surface too (in the stylesheets and in the browser, for every component on every surface), and a native select an
  element renders must reset its `appearance`.
- App shell: the bar's shadow stops at its sides, so where it meets the raised sidebar (and the detail pane) the two
  join cleanly instead of shading each other; below, the bar still rises off the page.
- Joined pieces rise as one on neumorphic: a button group is one raised slab with its buttons flat in it (a pressed
  one still goes in), and an avatar group is one raised stack whose avatars keep only their ring, so none shades the
  next. Other surfaces are unchanged.
- Charts, sparklines and tracks take the surface: on neumorphic chart bars, lines, donut slices and sparklines lift
  off the page, grid lines are engraved, and progress, meter, slider and range slider tracks are grooves deep enough
  to read. The carousel's dots are pressed in, the current one raised.
- Accordion, transfer, table and divided list dividers are engraved on neumorphic, and transfer rows sit in from the
  pane's edge so a chosen one does not run into it.
- The neumorphic Highlight control works again in light mode: the lit edge is drawn at 90% at its default, so the
  control can brighten it (at 100% it had no room above).
- A new check keeps joined pieces joined: on neumorphic a button group and an avatar group rise as one with nothing
  inside them shading the next piece, and the app bar's shadow stops at its sides; on flat every piece keeps its own.
- `pm-code-block` sits in the page as a well of the surface in use, in the page's text colours, like the code on
  www.prismora.design (it was dark ink on every surface). Its bar has a Wrap toggle, and `wrap` sets where it starts.
- A theme scoped to part of a page (`data-theme` on an element, or `buildThemeCss` with a selector) keeps the colour
  scheme around it. It reset it to `light dark`, so with the page set to light on a dark system (or the other way
  round) that part showed the system's mode.

#### Added
- Surface tokens `--pm-sf-line-raise` and `--pm-sf-line-press`: the shadow of a small piece drawn by its line, and of
  the same piece when pressed. `none` on every surface except neumorphic.
- Surface token `--pm-sf-hover-shadow`: the shadow of a row, option or item under the pointer. It rises on neumorphic
  and is `none` elsewhere.
- Surface token `--pm-sf-groove-lit`: the lit edge under a separator, which engraves it on neumorphic (`transparent`
  elsewhere).
- Surface tokens `--pm-sf-joined-shadow` (a piece inside a joined group: its own shadow, or none on neumorphic),
  `--pm-sf-mark-filter` (a filter on drawn chart marks: `none`, or a soft lit and shaded edge on neumorphic) and
  `--pm-sf-track-min` (the least height of a thin track: `0px`, or `0.625rem` on neumorphic).
- Neumorphic charts, lines and status dots: each bar rises out of a slot pressed into the surface, grid lines,
  separators, table and list rows, accordion and transfer dividers and the timeline's line are cut in (a shaded line
  with a lit edge under it), marks lift a little further, and a status dot sits in a raised ring.
- The neumorphic hover lifts a row in the surface's own colour, with the same crisp lit and shaded rim as a button,
  so its top edge is sharp; it no longer turns it a pale slab (light) or a grey one (dark) with a soft top.
- Surface tokens `--pm-sf-groove` (the colour of a dividing line: the border colour, or the shaded edge on
  neumorphic), `--pm-sf-mark-track` (`1` where a chart draws its bar slots) and `--pm-sf-bezel` (the ring of a small
  round indicator).

### Consistent heights
- Controls side by side are the same height: the display settings buttons and the search field in an app bar match
  its other buttons, the data table's filters, search, buttons and page-size select use the small control height
  (and follow density), the product page's quantity field matches Add to cart, and `pm-theme-switch` is `md` by
  default in both variants.
- `size="xs"` and `size="xl"` are drawn on text fields, selects, checkboxes, radios, switches and the phone field;
  they were accepted but drawn as `md`.

### Component options
- `pm-theme-switch`: `modes` picks the choices shown (`modes="light dark"` leaves out System; until one is picked
  the device's mode applies and shows as checked). A choice made by pointer or keyboard now starts the mode change's
  reveal from the control itself.
- `pm-segmented` can shrink inside a grid or flex column (`min-inline-size: 0`) instead of widening it.
- `pm-editor` and `pm-block-editor` on neumorphic: the toolbar's line and separators are cut into the surface, and a
  pressed tool sits pressed in. `pm-editor`'s toolbar draws icons (the block editor's set) instead of letters.
- `pm-block-editor`: its menus (block type, alignment, insert, a block's options) and the link question close on a
  press anywhere outside them, including in the text, where they stayed open before; a menu's button closes it again
  and says so (`aria-expanded`). A menu opened from the end half of the editor lines up with its button's end edge,
  so it no longer hangs past the editor.
- Rows that scroll sideways (`pm-segmented`, `pm-tabs`): with a mouse, an arrow shows on each side that has more and
  steps the row; on touch the row is swiped and fades at the edges where it goes on (no arrows); the chosen option or
  tab comes to the middle of the row when picked, by click, key or `value`, and only the row scrolls, never the page.
- Native mobile (`mobile`) on a phone, more of it is a bottom sheet: `pm-select` opens its choices as a titled sheet
  (Prismora's list, a search field for long lists) instead of the platform menu, and `pm-popover` (not a hover card)
  opens as a sheet. Every picker sheet (select, phone input, data table filters, tree select, cascader) is swiped down
  to close and has thumb-sized rows. `mobile="false"` keeps the dropdown, and `pm-combobox` keeps its list under the
  field, where the keyboard leaves it in sight.
- `pm-skeleton` / `.pm-skeleton`: the shimmer shows on every surface. It was a lighter fill that matched the well on
  neumorphic and glass, so nothing seemed to move; it is now a faint band of the text colour.
- `pm-select`, `pm-slider`, `pm-number-input`: `pm-change` carries `{ value }` again. It carried the browser's own
  change event, so a page that read `detail.value` got nothing (and, bound back, emptied the select).
- Button groups (`.pm-button-group` and `<pm-button-group>`): a seam between joined buttons that have no border of their
  own (soft, ghost, solid), a short line in the button's text colour, so a split button reads as two on every surface.
- `pm-block-editor`: a video is chosen by a press like a picture (its player takes presses once chosen), so it has its
  own handle and menu: change its address, its width, move, duplicate or delete it. A picture's menu can replace it
  (upload another or give an address). Every question (link, video, picture address, alternative text, language) has
  Cancel and stays over the editor, wrapping its buttons when narrow. A toolbar tool that is on keeps its "on" fill
  under the pointer (a shade deeper) instead of the plain hover fill; the same in `pm-editor`.
- `pm-block-editor` on touch screens: the block handle is a finger-sized target (2.5rem), with room for it beside the
  text on a phone.
- `pm-data-table`: rows scroll under the header and pinned rows again. A pinned row stuck to the top of the scroll
  area, over the header, because its offset never reached its cells, and the filter row let rows show through where
  the surface's quiet fill is see-through (neumorphic, glass).
- `pm-table` and `pm-data-table` scrolling:
  - A `max-height` the rows overflow by less than a wheel notch (128px) is dropped and the rows shown whole. A box
    that scrolls only a sliver took the first notch, then the browser kept the rest of the gesture on it (already at
    its end): the page stuck, jumped a notch later, and every change of direction went back into the box first.
  - Row hover pauses while the rows move under a still pointer (their own scroll, or the page's) and for 150 ms
    after. Each hover change repainted the whole table, so a hover following every row crossed made the scroll lag.
  - The scroll area scrolls on the GPU (`will-change: scroll-position`). Its background is see-through, and on a 1x
    screen Chrome scrolled it on the main thread, repainting every frame: the table lagged on every surface.
  - No more 1px lines of the rows showing through the sticky header, filter row and pinned rows while scrolling
    (most on neumorphic). Their dividers are drawn inside the cells' opaque fill (an inset shadow) instead of as
    see-through borders, which Chrome's GPU raster could leave without fill beneath; pinned rows stick as whole rows
    (no seams between sticky cells); header and pinned rows have whole-pixel heights and offsets.
- `pm-data-table` scrolling: the last column's resize handle no longer sticks 4px past the table (every table could
  scroll sideways a little; with classic scrollbars that added a scrollbar and a small inner scroll that caught the
  wheel, so the page stuck, then jumped). Keyboard focus no longer scrolls the page as well as the table, and stops
  clear of the sticky header, pinned rows and frozen columns. Leaving a cell editor by clicking elsewhere no longer
  pulls focus and scroll back to the cell. A new page, sort or filter starts at the top of the rows.
  `pm-end-reached` fires only on a vertical scroll near the end (no longer on sideways scrolls of a table without
  `max-height`). `max-height` no longer applies in the narrow card layout (cards flow with the page).
- `pm-data-table`: column resize draws once per frame and fires no `pm-column-resize` for a click without a drag;
  other columns keep their width when one is resized after a `persist` restore. Moved in the page (into a dialog or
  tab), it measures its frozen columns again and a cut-off remote request is asked again. "Select all N" is hidden
  for server data (it could only select the loaded rows). Shift-click on a pinned row no longer selects "undefined".
  Remote loads after the first keep the rows in place instead of skeletons, so the height no longer jumps per
  keystroke.
- Names for built-in buttons, for another language: `prev-label` / `next-label` on carousel, calendar and
  pagination, `decrease-label` / `increase-label` on number input.
- `pm-data-table` documents `pm-column-resize` (`key`, `width`), to save column widths.
- Cascader, range slider, rating, segmented, toggle group, transfer, tree select, signature and file upload block
  submit in `pm-form` when `required` and empty, and have `checkValidity()`, `reportValidity()`, `validate()`,
  `validity`, `validationMessage` and `form`, like the other form controls (`pm-form` skipped them before).
- The same controls have `readonly` (the value shows, can be focused and is submitted, but cannot be changed), and
  cascader, range slider, transfer, tree select, signature and file upload have `hide-label`.
- Every control with several values (checkbox group, toggle group, combobox with `multiple`, tree select, transfer)
  has a comma-joined `value` (what is submitted) and a `values` list, and `pm-change` sends both.
- Changed: `pm-transfer`, and `pm-tree-select` with `multiple`, now give `value` and `pm-change` `detail.value` as a
  comma-separated string; the list is in `values` / `detail.values`. Arrays and JSON arrays are still accepted.
- Transfer and tree select restore their selection when the browser restores a form; a combobox value set from code
  while someone is typing replaces the typed text; inline edit has `save-label` and `cancel-label`; toggle group and
  inline edit reflect `required`.
- Changed: `pm-date-picker`, `pm-time-picker` and `pm-color-picker` open and close with `show()` / `hide()` /
  `toggle()`; their `open()` method is gone and `open` is now a reflected property that opens and closes the popup
  (`close()` still works, deprecated). This is the same contract as dialog, drawer, command, collapsible and fab:
  an `open` property, `show()`, `hide()`, `toggle()`, and `pm-open` / `pm-close`. Context menu has `hide()` and
  `pm-close`.
- Dialog and drawer fire a cancelable `pm-request-close` (`reason`: escape, backdrop, button or swipe) before a person
  closes them: `preventDefault()` keeps them open, for unsaved changes. Closing from code does not ask.
- Drawer's property is `side`, the same as its attribute (`placement` still works, deprecated).
- A value set from code, or a form reset, clears text half typed into a date, time or colour picker, and its error.
- Popover, menu, tooltip, toolbar, menubar, context menu, toaster, tour, app and editor accept `tone`, `surface`,
  `radius`, `density`, `motion` and `elevation` on the element, like every other component.
- More names for translation: `close-label` on dialog and drawer, `dismiss-label` on alert, `today-label`,
  `clear-label` and `presets-label` on date picker. Fab reflects `variant`.

### Display settings
- `pm-theme-settings`: display settings for the people using your app (colour mode, theme, surface, corners,
  density, text size, motion and theme transition, with a Reset). On its own it sets the attributes on `<html>` and
  saves them where the no-flash script reads them; give it a `ThemeController` to drive that instead.
- Every template has the colour mode and display settings in its header, as www.prismora.design has: a light / dark
  toggle and a button that opens a drawer with `pm-theme-settings`. Pages without a header (account, error, survey,
  onboarding, coming soon) have them in the top corner; on phones the drawer holds the mode too.

### Carousel
- Autoplay is complete: `paused` (reflected), `play()`, `stop()` and `pm-toggle`, with `pause-label` and
  `play-label`. It waits while the pointer is over it, while it is off screen and while the tab is hidden; keyboard
  focus moving into it stops it until Play is pressed; reduced motion turns it off, and the button with it, also when
  the setting changes while the page is open.
- The Play / Pause button has icons, not text glyphs, and sits in the row under the slides, so on a short carousel it
  is no longer under the Next arrow.
- Home and End go to the first and last slide.
- Keyboard focus stops autoplay in every engine: it also counts focus that follows a key press where a browser does
  not mark it as keyboard focus (WebKit).
- A jump across several slides no longer passes the index (and `pm-change`) through the slides in between: it moves
  once, to where the scroll goes.

### Theme transitions
- `ThemeController` animates a change of mode or theme in one of six ways, saved with the visitor's other
  preferences (`transition`, `data-theme-transition`): `fade`, `circle` (from the click, or the focused control
  when the change came from the keyboard), `wipe` (in the reading direction), `prism` (a diagonal facet edge while
  the new colours refract into place), `blur` and `none`. Without a choice it is `circle` after a click and `fade`
  otherwise, as before. `THEME_TRANSITIONS` lists them. Nothing moves under reduced motion or `data-motion`
  `reduced`/`none`.
- The circular reveal no longer fades on top of growing: both snapshots stay opaque, so the edge is sharp.

### Examples
- The reference apps in `examples/` (React, Vue, Solid, Angular, SvelteKit, plain HTML) carry the current no-flash
  script, so they restore saved style controls before the first paint too. Apps set up with `prismora init` already
  had it.

### Site

- **Menus close at the tap.** A link followed from the site menu or the docs menu closes it at once, as an app does,
  instead of once the next page has loaded; a page change cut short no longer leaves an unhandled rejection.
- **Randomize one part always changes it.** "Only surface & corners" or "Only typography" could pick what the theme
  already had: nothing changed, and History gained a copy.
- **No warnings in the build or checks.** A template page carries its own source files instead of loading every
  template's (a 570 KB script, which Vite warned about); scrollable boxes join the tab order only while they scroll;
  Prismora buttons take their press without the checker's accessibility warnings; Biome's config uses `preset`; the
  Nuxt example moves Nuxt 4.7's `css.devSourcemap` to Vite 8's `dev.sourcemap.css`.
- **Gallery screenshots removed.** Both galleries draw their cards live, so the screenshot tool
  (`bun run build:thumbs`) and its 2.6 MB of pictures in `apps/site/static/thumbs` are gone.
- **Theme generator on a phone.** After Randomize the action row (with History's count and the new theme's sizes) grew
  past the screen and pulled the whole page sideways. On a phone it is now a grid: Randomize takes the room left,
  History and Share are icons, Export keeps its size, and the page's column can never grow past the screen. The
  settings sheet's header is pinned over the grab handle's band (`--pm-sheet-top`, new on sheets), so the settings
  scroll under it, not above it.
- **The site's CSS keeps `light-dark()`.** Its build targeted browsers older than Prismora supports, so the minifier
  rewrote `light-dark()` into variables only the site's own stylesheet switched; the theme's scheme (set in the
  theme's CSS) did not reach them. The target is now the supported browsers (Chrome 123, Firefox 128, Safari 17.5).
- **Component pages: Props in the toolbar.** The props open from a button beside Appearance, a dropdown on a wide
  screen (a sheet on a phone), so the preview keeps the column's whole width. The toolbar is one row: the device and
  colour-mode switches are icons (named for screen readers and in a tooltip), a Tablet or Phone preview's layout
  (native app or responsive web) is chosen in Appearance, and Full screen goes to its icon when room runs out.
- **Live gallery previews.** The components and templates galleries, and the home page's templates, draw the real
  thing instead of screenshots, in the site's mode, theme, surface, corners and density as they change. A card is drawn
  when it first comes near the window, with a skeleton shaped like what is coming until it has drawn, and then kept.
- **The generator on a phone, Prismora's own controls.** One row of actions: Randomize as an icon (its part-only menu
  beside it), History, Share and the preview's light or dark as Prismora's theme switch (`variant="toggle"`, driving
  the preview through its `controller`), then Export; under it only the two choices, screen and vision. Its buttons
  are `<pm-button>` in a `<pm-button-group>`, and its selects, like the typography page's, are `<pm-select>`.
- **Previews drawn once, full screen on the page.** A template's live card keeps its preview once drawn (scrolling
  away and back, or a change in Display settings, never draws it again), and a changed prop in a component's
  playground is set on the drawn demo instead of drawing it anew, so its state stays. Full screen (gallery cards,
  component and template toolbars) opens Prismora's full-size dialog on the same page; a new tab is a choice: the
  dialog's "Open in a new tab", or Ctrl/Cmd or the middle button on the button. In Safari the full-screen page's
  Light/Dark switch now works: its control is loaded before the bar is drawn (Safari left it plain before).
  Escape closes the full-screen dialog also while the preview inside it has the focus (a dialog or menu open in
  the preview closes first).
- **Built from Prismora, end to end.** The site's own pieces are Prismora's: the hero's floating cards are glass
  cards with a real switch and swatches, the loading mark is drawn from `@prismora/brand`, the sample dashboard uses
  `pm-stat` and `pm-chart`, pricing picks its period with `pm-segmented` and lists features with `.pm-list`, sign-in
  splits with `pm-divider`, the contrast report filters with a segmented control, a copied palette step is announced in
  a toast, tables scroll in `.pm-table-scroll` and the skip link is `.pm-visually-hidden`. Sizes, gaps, durations and
  type come from tokens (the header's height is one site token), and inline styles are gone except where they carry
  data or demonstrate an API.
- **Header controls the same height.** The colour-mode switch and the phone-layout choice are the default size, as tall
  as search, GitHub and Display settings.
- **The site's phone sheets are Prismora's bottom drawer.** Props, Preview, On this page, the gallery's category and
  the icon filters open in `<pm-drawer side="bottom">`: grab handle and swipe to close, a header with the title and the
  close button, a body that scrolls and a footer (Reset), as tall as the content. Props and Preview leave the preview
  clear above them.
- **Display settings, Fine-tune.** The title no longer breaks into "Fine-/tune" beside its description; each control is
  label, value and reset on one line with the slider under it, and the reset is an icon button shown once a value
  is changed.

- The site uses Prismora's own pieces where it had drawn its own: the galleries' "nothing matches" is the empty state,
  the generator's image drop is the file-upload drop zone and its named themes are cards, the AI responses demo is a
  card with a chat message, the contrast report and the dashboard preview use the table and its frame, and the
  typography pages use cards. Demo labels on docs pages are their own size again (a page-wide heading rule outweighed
  them).
- While the next page loads, the tab bar and the sidebars mark the page being opened at once, instead of keeping the
  old one until it arrives. Past 120 ms a progress bar runs along the top; past 450 ms a veil settles over the content
  with the Prismora prism, light passing through its faces in turn (the prism stays still with reduced motion).
- Component pages have "On this page" like the docs: a column beside the page on a wide screen, a button and a sheet
  narrower. Full screen keeps the controls: back to the docs, light or dark, and the props beside the demo (a sheet on
  a phone); its address follows them, to share.
- On a phone, a template's or a component's preview controls are one row (Preview, Props, Full screen): layout,
  state, colour mode and appearance are together in one sheet that keeps the preview in sight.
- Theme generator: the settings column starts beside the title and fits the window at every scroll position (its end
  was below the bottom edge); on a phone the settings sheet is closed until "Customise theme" opens it (it was drawn
  over the page), and the actions fit one row (History and Share as icons). Surface and corner choices are a grid of
  equal buttons, and the shadow colour field is field-high (it took the size of a palette swatch).
- On a phone, the components, templates and icons pages have a search field with a filter button that opens a
  sheet, instead of every category stacked above the results. The component playground's props and appearance
  open as sheets from icon buttons, and keep the preview in view above them; docs pages have an "On this page"
  button for their contents.
- The version menu lists only the latest version: the 0.1 site is no longer offered.
- The site is drawn in a brighter violet with pink beside it, on the neumorphic surface. Display settings still
  offer every surface.
- The docs and components sidebars use Prismora's own nav (`pm-nav-link`, `pm-nav-heading`), so they look and behave
  like the sidebar of the app templates.
- Nav groups with a label read as sections: the heading is in full text colour with a rule to the edge, and the
  group's items hang from a guide line under it (sidebars, docs and app templates).
- The AI responses page no longer stops the dev server's dependency scan (`@prismora/vue` in a code sample was read
  as an import).
- Light running through a prism behind the home hero, the call to action, the components, templates and docs
  headers and the error page: a lattice of triangular facets fans out from one point under a glow of the theme's
  colour, and pulses of light run along its lines, each a streak of the spectrum with a bright head. The lattice is
  three families of lines turned about one point, and each pulse rides inside its family, so it stays exactly on a
  line and only its position animates. All colours come from the theme, so it follows the generator and every theme
  and mode. The docs keep still (no pulses across the text). It moves only when motion is welcome, pauses off
  screen, and a button in its corner stops it on every page (kept in this browser, applied before the first paint).
- Display settings offer the theme transition.
- The header puts GitHub next to Display settings, with the colour mode switch last.
- Theme generator: Randomize has an icon and a menu for one part at a time (only colours, only surface and corners,
  only typography), in place of the locks, whose list stayed drawn over the button after it was closed. History keeps
  the last 10 themes a change replaced, with their colours and when; each can be restored or saved, and the list is
  kept in this browser. The delete button of a saved theme has an icon.
- Component previews follow the colour mode picked on the site, also when the system's is the other one.
- The service worker no longer reports an error when a page is left while it is still keeping a copy of a file
  (WebKit: `NotReadableError`); the copy is kept on the next visit.
- The site is built from Prismora's own parts. The header is `pm-app-bar`, the main nav is `.pm-nav` (a row in the
  bar, a drawer on the web, the tab bar in native mode), code is `pm-code-block`, colours are `pm-color-picker`,
  the generator's choices are segmented controls, menus and cards, Display settings is `pm-theme-settings`, the
  icon details are a `pm-dialog` with copy buttons, the FAQ and Fine-tune are `pm-details`, and the docs tables are
  `pm-table`.
- On phones the docs and components menus open from a floating action button. They open as a drawer on the web and
  as a bottom sheet in native mode. The sheet no longer flashes another layout and fill while it closes.
- Where there is no column for it (under 80rem), "On this page" is nested under the current page in the docs menu.
  The section being read is marked.
- The changelog shows one release at a time: pick one in the docs menu (releases nest under Changelog, with their
  areas), the Release field, or Newer / Older. The others stay findable with find-in-page.
- The docs menu has a search field. Items with more inside (Changelog, a release, the page whose sections are listed)
  show an arrow that points down when they are open.
- Both sidebars fit the window below the header at any scroll position and scroll on their own to their last item;
  the docs menu brings the current page into view.
- Theme changes reveal the real new page: the circle, wipe and prism reveals had blended the two pictures into a white
  page with missing text, and the header changed apart from the rest. Page changes fade the old page out, then the new
  one rises in, with its elements ready, so text no longer doubles up.

### Navigation and tab bar

- **Block editor: the handle follows the mouse after a menu closes.** With the pointer over the editor but no enter
  event since a menu above it closed, a late caret move pulled the handle back to the caret's block.
- **`viewTransition()` leaves no unhandled rejection.** A transition skipped (another one started, the tab hidden)
  rejected its `ready` promise with nothing handling it, which browsers report as an error on the page.
- **The current link in a top nav is underlined, not marked by a dot.** The sidebar marker's rule outweighed the
  top-bar one, so the bar kept the sidebar's 3 px width and only took its 2 px height: a dot in the link's top
  corner. The marker now has no weight of its own, so each layout places it.
- The current tab is marked only by its icon's pill and bold label, not by the pressed look as well, and a tap leaves
  no grey flash on iOS.
- The tab bar (`.pm-nav[data-bar]`) floats above the bottom edge as a rounded panel, inset from the sides and clear
  of the home indicator, no wider than 36rem. Its fill is at least 80% opaque on every surface, glass included, so
  labels stay readable over any page. The current tab is marked by its icon's pill and bold label. Pressing a tab
  sinks its icon a little.
- `.pm-nav[data-top]` lays its list out as a row; tab bar items share the width equally.
- A link marked current within the page (`aria-current="location"`, `"step"`, `"true"`) is drawn in the accent
  colour, under the page's fill.
- Floating action buttons (`pm-fab` and `.pm-fab`) sit above a tab bar that publishes `--pm-bottom-inset`.
- Nested nav lists can hang from a guide line (`.pm-nav-children[data-guide]`), with long labels wrapping. Only the
  deepest current item is filled: a parent that holds it keeps the accent text. Items never widen the nav.
- `ThemeController`: during a theme transition the page is one picture (`data-pm-recolour` turns off named groups and
  colour transitions), the new picture is taken with the new colours in place, and the reveals draw it over the old one
  instead of blending them.
- Surfaces have `--pm-sf-modal-shadow` for layers over the dimmed page (modal dialog, drawer, command palette, bottom
  sheet). On neumorphic it is a crisp bevel and drop shadow in place of the glow of the raised-piece light.
- `pm-code-block` keeps its well before it is defined, so prerendered code does not jump.
- `pm-theme-settings` takes `defaultLabels`: what the empty choice of a setting says (`Theme default (glass)`).

## 0.2.0 (2026-12-04)

### CLI

#### Fixed
- `prismora theme generate` checks `--surface`, `--radius`, `--density`, `--motion`, `--harmony`, `--contrast` and
  `--secondary` like `init` does. A value no theme has (`--surface shiny`) used to be written into the CSS as it was.
- `prismora init` run a second time no longer resets the theme CSS to the default theme. The CSS is rebuilt from
  your own theme config, and the CSS path, framework and phone layout recorded in `prismora.json` are kept.
- Node 20 to 22.12: `init` now writes `prismora.theme.mjs` (these versions cannot read a `.ts` config), so
  `theme build` and `doctor` work after it.
- A mistyped flag prints one line (`Unknown option '--sede'`) instead of a stack trace.
- `--json` output is no longer mixed with the package manager's output (that goes to stderr).
- Files with Windows line endings are patched correctly and keep their line endings. Before, an Astro layout could
  get a second frontmatter block and a Qwik root was left half set up.
- `doctor` reports a theme config it cannot load as a failed check instead of stopping.
- `add --write` writes a Qwik route (`src/routes/<name>/index.tsx`) instead of printing the page, and writes `.jsx`
  pages without TypeScript syntax in JavaScript projects.
- The package manager is found in workspaces (a lockfile in a parent folder) and when the CLI is started with
  `pnpm dlx`, `yarn dlx` or `bunx` in a project that has no lockfile yet.
- A `package.json` that is not valid JSON is reported by name.
- Angular: `init` loads the elements in a chunk of their own (`void import('@prismora/elements/define')` at the end
  of `src/main.ts`). All of them in the first bundle passed the 1 MB limit of a new Angular project, so `ng build`
  failed. **Migration:** in an existing Angular app, replace the `import '@prismora/elements/define';` line with
  this one, or with one import per element you use.

#### Changed
- Without a terminal, `init` needs `--yes` to write files. Without it (also with `--json` alone) it prints the
  plan and exits with code 1. **Migration:** scripts and agents that ran `init --json` must add `--yes`.
- At a workspace root, `init` stops and names the app folders to run it in. Pass `--framework` to set it up there anyway.
- `add -o <file>` and `add --write` do not replace an existing file. Pass `--force` to replace it.
- `prismora.json` has a `version` field and records the font, colour mode and phone layout chosen at init.

#### Added
- `prismora update`: moves every `@prismora/*` package in the project to one version and rebuilds the theme CSS.
- `prismora doctor` also checks that the packages are on one version, that there are no duplicate copies, that the
  styles, elements and no-flash script are wired into the app, and that the theme CSS matches its config. It tells
  you when a newer release exists (`--offline` skips that).
- `--version`, `--cwd <dir>`, `--force` and help per command (`prismora init --help`).

### Templates

Templates are becoming pages you can use as they are. A template can now come with sample data and a behaviour
module, so its controls work in every framework. Orders is the first one built this way; the others follow in this
release.

#### Added
- **Overview dashboard, rebuilt.** The period switch (7 days, 30 days, 12 months) recalculates the whole page: KPI
  cards with trend lines, the revenue or orders chart, sales by channel, top products. Tasks can be ticked off,
  the chart exports as CSV, and loading, empty and error states are built in.
- **Project board, rebuilt** on `pm-kanban`: cards move with mouse, touch or keyboard, filters by owner, label and
  search, a sortable list view of the same tasks, a task pane (stage, steps, finish, delete), an add-task dialog
  that opens from a column's +, and sprint progress that follows every change.
- `.pm-field-row`: form fields side by side while each has room, stacked when not.
- **Traffic analytics, rebuilt.** Period switch with a loading state, comparison with the period before, visitors
  and sources charts, a sign-up funnel, countries, and a top pages table filtered by source (from the select or by
  choosing a slice of the chart) and by search, with CSV export.
- **Customer 360, rebuilt.** Statistics worked out from the orders (a new order changes them), tabs for overview,
  orders with a status filter, notes and activity, an edit dialog whose values show everywhere, tags that can be
  added and removed, CSV export, and archiving with a way back.
- **Landing page, rebuilt.** A hero with a live product window made of real components, a logo marquee, features
  that appear on scroll, steps, counting figures, quotes, questions, and a sign-up form that checks the address and
  confirms in place. Every list comes from `data.ts`.
- **Pricing, rebuilt.** The billing period and a team-size slider recalculate the price and the total of every plan
  (`quote()` in `data.ts`), with a comparison table that becomes cards on a phone, and billing questions.
- **Sign in, rebuilt.** A form beside a brand panel, checked fields, a failed and a successful attempt with a waiting
  state, a single sign-on step that knows the company domains, and a check that the device can use passkeys.
  Replace `check()` in `data.ts` with a request to your server.
- **Inbox, rebuilt.** Folders, search and an unread switch over 23 messages, a reading pane beside the list (one at
  a time on a phone), star, read and unread, archive and delete with undo, reply and compose that land in Sent,
  swipe actions, and new mail on a button or a pull.
- **Account settings, rebuilt.** A checked profile form that shows unsaved changes, preferences with a live date
  preview, a notification matrix that can be paused, password, two-step verification that asks before turning off,
  passkeys, sessions, a data download, and a delete that needs the workspace name and can be taken back.
- **Team and roles, rebuilt.** Seventeen members in a searchable table with a role filter, a member dialog (role,
  suspend, remove), invitations checked against members and the seats left, sent again or withdrawn, counts that
  follow all of it, and a table of what each role may do.
- **Billing and invoices, rebuilt.** The price follows the plan, the billing period and the seats; the plan can be
  changed, cancelled and kept; a card form with the card check, expiry and brand; billing details; invoices filtered
  by year, opened, paid and downloaded.
- **Help centre, contact, changelog and article, rebuilt.** Help: search across every article as you type,
  topics that open their articles, questions with "did this help?". Contact: the topic sets who answers and how
  fast and asks for an invoice number when needed; a confirmation with a reference. Changelog: filter by kind,
  search, older releases, jump links, subscribe. Article: a table of contents that follows the reader, reading
  progress, like, copy link, subscribe.
- **Coming soon, 404 and 500, rebuilt.** Coming soon: a countdown and a checked waitlist with your place in line.
  404: the address that was not found, a search across the site, report the link. 500: retry by hand or
  automatically with a countdown, the state of each service, a reference to copy.
- **Onboarding, booking and survey, rebuilt.** Onboarding: four checked steps, an address that follows the name
  and is checked for being free, invitations with roles, a review before creating. Booking: a service, a day
  (weekends closed), the free times of that day for the length of the service, a summary that follows, and a
  calendar file (`.ics`). Survey: a 0 to 10 score with a follow-up that depends on it, choices, ratings,
  progress as you answer, and answers you can change after sending. Every template now has data and behaviour.
- `.pm-toc` (site blocks): links to the sections of an article; the one marked `aria-current` is highlighted.
- Prose keeps its paragraph rhythm inside a `<section>`.
- **Chat and assistant, rebuilt.** Chat: search, unread counts, messages that go from Sent to Read, answers that
  arrive (and count as unread on a conversation that is not open), mute, one pane at a time on phones.
  Assistant: suggested prompts, an answer that streams and can be stopped, copy, feedback and "try again", a new chat.
- `.pm-pane` (layout): a column as tall as the screen allows whose `.pm-pane-body` takes what is left and scrolls
  (a chat thread, a log, a map); `data-width="prose"` for a centred reading column.
- **Profile and notifications, rebuilt.** Profile: follow, message and edit dialogs, a status that changes the
  avatar, activity to filter and extend. Notifications: grouped by day, filter by read state and topic, mark read
  or unread, dismiss and "mark all read" with undo, pause, loading and empty states.
- **Product page, cart and checkout, rebuilt** with a shared store header and footer (`patterns/store.ts`).
  Product: price, stock and the quantity limit follow colour and size, add to cart with undo, reviews to filter
  and write. Cart: totals follow quantities, delivery and a discount code, remove with undo, save for later,
  progress to free delivery, an empty state. Checkout: three checked steps, delivery changes the total, a card
  form with the card check, a confirmation with the order number.
- `.pm-art` (site blocks): a tinted placeholder for a product photo, `data-tone` for the colour, `data-size="sm"`
  for a thumbnail.
- **Create account, verification, forgot password and new password, rebuilt** in the same frame as sign-in (the
  form beside a brand panel). Create account: checked fields, a password meter, an address that is already taken,
  a confirmation. Verification: the code is checked when complete, wrong codes count down and lock the form, a new
  code has a wait, an authenticator app can be used instead. Forgot password: one answer for every address, and a
  wait before sending again. New password: rules that turn green as you type, and the state for an expired link.
- **Site blocks** (in `prismora.css`, file `components/site.css`) for public pages: `.pm-site-header` (sticky, with
  the links moving into a menu on narrow screens), `.pm-hero`, `.pm-hero-media` with `.pm-window-bar`, `.pm-logo`,
  `.pm-feature`, `.pm-quote`, `.pm-cta`, `.pm-site-section`, `.pm-site-footer`, and `.pm-auth` for a form beside a
  brand panel. The landing, pricing and article pages share one header and footer.
- `.pm-grid` options: `data-min="sm | lg"` for narrower or wider columns, and `data-fit` so a short row fills the
  width instead of leaving an empty column.
- Table columns: `stack: 'title'` makes a cell the heading of the card a row becomes on narrow screens, and
  `stack: 'hide'` leaves a cell out there, so phone cards stay short.
- **Working templates.** A template is a page plus two files: `data.ts` (typed sample data to replace with your API)
  and `behavior.ts` (`setup(root, data)`: filters, selection, dialogs, export and states, written against the DOM
  and the elements' own properties and events, so the same file runs in React, Vue, Svelte, Solid, Angular and plain
  HTML). The page renders from the data in each framework's own syntax (`rows={orders}`, `v-for`, `{#each}`, `@for`)
  and starts the behaviour in its mount hook.
- `prismora add <template> --write` writes the page into the routes folder and the two files into
  `<source>/prismora/<template>/` (JavaScript files in projects without TypeScript). It checks every file first and
  writes nothing if one would replace your edits. MCP `scaffold_page` returns the same files.
- **`prismora add app-shell`** (and MCP `scaffold_app_shell`): the app shell as a layout component that renders your
  pages inside it, with navigation that highlights the open page by its URL.
- **Orders** is rebuilt: statistics worked out from the data, status tabs with counts, search, channel and date
  filters, a sortable table of 48 orders with paging, selection and bulk actions, a detail pane (a third column, a
  drawer or a full screen, depending on the device), a create dialog, refund with a confirmation, CSV export, and
  loading, empty and error states.
- Loading, empty and error states for any region: `data-state="ready | loading | empty | error"` on the region and
  `data-show="…"` on its parts. Template pages on the site have a State control.
- Page layout classes, so templates need no inline styles: `.pm-page`, `.pm-page-header`, `.pm-page-title`,
  `.pm-page-actions`, `.pm-filter-bar`, `.pm-filter-group`, `.pm-section`, `.pm-bento` (twelve columns that fold by
  the container's width), `.pm-master-detail`, `.pm-centered-page`, `.pm-grid[data-fit]`, `.pm-sticky-side`, and helpers
  `.pm-gap-*`, `.pm-items-*`, `.pm-justify-*`, `.pm-grow`, `.pm-shrink-0`, `.pm-full`, `.pm-contents`.
- The app templates share one grouped navigation (Workspace, Work, Admin), and each page highlights its own item
  (seven of thirteen highlighted another page's).
- Astro: `add --write` writes a `.astro` page (an `.html` page in Astro does not bundle its script, so the page had
  no components). Qwik routes start the template's behaviour in the browser.

#### Changed
- `[hidden]` always hides, also on elements with a layout class (`<div class="pm-cluster" hidden>` was shown).
- Badges and tags in a stacked table row keep their own width.

#### Fixed
- `pm-tabs orientation="vertical"` is a row of tabs on screens narrower than 40rem (with the arrow keys to match)
  instead of a column that took a third of a phone.
- List rows: wide content in the `end` slot (two switches, several buttons) now goes under the text on narrow rows
  instead of squeezing the heading to one letter per line.
- The spinner area of `pm-pull-refresh` no longer takes clicks meant for what is just above the list.
- The hint of `pm-switch` and `pm-checkbox` is small, muted text (it was body-sized).
- React and Svelte output: an attribute that has no property (`count-label` of `pm-tab`) keeps its name, so it
  type-checks.
- Solid output: a bound `hidden` on an element is the plain attribute, so it type-checks.
- Template previews on the site no longer show a "Demo form" message for forms the template handles itself.
- In native mode on phones the sidebar's brand showed through at the left edge of the screen under the tab bar.
- Stacked tables (rows as cards on narrow screens) no longer repeat the column row: the header is one line of
  sort buttons that scrolls sideways, and it is left out when nothing can be sorted or selected.
- `pm-input`, `pm-number-input` and `pm-phone-input`: Enter in the field submits the form, as it does in a native
  input (a disabled submit button blocks it).
- `pm-progress`: the bar no longer sits on a text line with empty space above it.
- `pm-avatar-group`: the overlap follows the avatar size, so initials are not covered at small sizes.
- `pm-kanban`: tags are on their own line, with the date and owner under them.
- React output: boolean attributes of HTML elements are written as booleans (`hidden`, not `hidden=""`).
- The markup validator accepts a bound label (`:label`, `[label]`) on icon-only buttons.
- Solid pages work with Solid 2. The page started its behaviour in `onMount`, which Solid 2 no longer has; it now
  starts from the `ref` of its root element, which is the same in Solid 1 and 2.
- The `behavior.ts` and `data.ts` of every template compile in a new Angular project. They read `dataset.name`,
  which Angular's default `noPropertyAccessFromIndexSignature` rejects; they now read `dataset['name']`.

#### Tests
- `tests/templates.test.ts`: no template is wider than a 320, 820, 1280 or 1920 px screen, each app page highlights
  its own navigation item, every state can be shown, and each Orders control changes what it should.
- `tools/check-templates.ts` (part of `bun run typecheck`) compiles the generated React and Solid pages with their
  data and behaviour files, strictly.
- Inline styles in templates: only `--pm-*` variables, at most two per template (`packages/mcp/test/patterns.test.ts`).
- `tools/check-templates.ts` also compiles the template files with the options a new Angular project adds to
  `strict` (`noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noImplicitOverride`,
  `noFallthroughCasesInSwitch`).

### Components

#### Added
- **`<pm-block-editor>`: a block editor for articles, blog posts, documentation and notes.** Write in blocks: text,
  four heading levels, bulleted, numbered and check lists (nested with Tab), quotes, callouts in five tones, code with
  its language, pictures with a caption and three widths, YouTube and Vimeo videos, tables and dividers. Type `/` for
  the block menu, or Markdown at the start of a line (`#`, `-`, `1.`, `[]`, `>`, three backticks, `---`). Select
  text for a formatting bubble (bold, italic, underline, strikethrough, inline code, highlight, link); align any
  block start, centre, end or justified. Every block has a handle: drag it to move the block, or press it for turn
  into, align, width, tone, table rows and columns, move, duplicate and delete; Alt+Shift+↑/↓ moves a block from
  the keyboard. Its own undo and redo cover typing, formatting and moves. Pasted and dropped content is reduced to
  the blocks and marks above; pasted or dropped pictures go through your `upload(file)`, and a video link pasted on
  an empty line becomes the video. Form-associated: it submits clean HTML, and gives the same document as JSON
  blocks (`blocks`, settable) and GitHub-flavoured Markdown (`markdown`); `sanitizeBlocks`, `toBlocks`,
  `fromBlocks` and `toMarkdown` are exported for a server or a page that only shows content. `stats` shows words
  and reading time.
- **Prismora's own list in place of native `<select>` popups.** The phone input's country list and the data
  table's column filters, page size and cell choices open Prismora's listbox (a sheet on a phone): searchable when
  long, typeahead, arrows, Home/End, PageUp/PageDown, and the right roles for screen readers. Before, they opened the
  browser's own list, which ignored the theme.
- **AI answers as components: `<pm-ai-response>` and `@prismora/elements/ai`.** The model in your product can
  answer with stats, tables, charts, steps, buttons and forms instead of plain text. `uiPrompt()` is the text for your
  system prompt; the model writes Markdown with JSON in fenced `ui` blocks; the element draws it with Prismora
  elements, in your theme. One typed catalogue (38 components) generates the prompt, the JSON Schema (`uiSchema()`,
  `uiTool()`), the check (`checkUi()`) and the renderer. Safe by construction: nothing in an answer becomes HTML, only
  catalogue components and props are drawn, links and pictures are checked (`images="off"`, `allowUrl`), and buttons
  and forms only fire `pm-action`. Made for streaming: unfinished Markdown and JSON are drawn as far as they are, a
  chart or table appears when it is whole, and what is finished is not drawn again. The elements an answer uses are
  loaded on demand. Guide: `/docs/ai-responses`; MCP tools `ai_ui_kit` and `validate_ai_ui`; the AI assistant template
  answers this way.
- **`<pm-kanban>`**: a board of columns and cards drawn from data (`columns`, `items`), so it works the same in
  every framework. Drag with the mouse, press and hold on a touch screen, or use the keyboard (Space picks up, arrows
  move within and between columns, Space drops, Escape puts back); every step is announced. Limits per column, an
  add button, `pm-move` (cancelable, with the new list), `pm-select` and `pm-add`.
- **`<pm-marquee>`**: logos, testimonials or a ticker that scroll by without end. It copies your items as often as
  the width needs, pauses under the pointer and on focus, has a pause button for keyboards, runs sideways or
  upwards, and stays still with reduced motion. It never widens a grid or flex parent.
- **`<pm-compare>`**: a before and after slider for two pictures; a real slider for keyboards and screen readers.
- **`<pm-typewriter>`**: types and deletes a list of phrases inside a headline. Screen readers get the phrases as
  plain text, it waits while off screen, and with reduced motion it shows the first phrase.
- **`<pm-phone-input>`**: a country picker (names in the page's language) joined to a telephone field. The value is
  one international number (`+14155550123`); a pasted `+…` number sets the country; the length is validated.
- **`<pm-cookie-consent>`**: asks which optional cookies are allowed, with "Accept all" and "Reject all" of equal
  weight and nothing optional switched on beforehand. Stores the choice (`readConsent()`), asks again when your
  `version` changes, fires `pm-consent`, and `show()` reopens it from a footer link.
- **`<pm-fab>`**: a floating action button that becomes a speed dial when you put actions in it (arrows, Escape,
  outside press). Clear of the home indicator, and above the tab bar of a native phone layout.
- **`<pm-collapsible>`**: one disclosure under a heading, or with `preview-size` a long text cut short with "Show
  more" (no button when nothing is cut).
- **`<pm-status>`** (a coloured dot with a label, optional pulse) and **`<pm-result>`** (the outcome of an action
  as a whole block: success, error, warning or info, with a code, actions and details).

- `size` (`sm`, `lg`) on `pm-checkbox`, `pm-switch`, `pm-textarea`, `pm-radio-group` and `pm-checkbox-group`, as on
  the other fields. In CSS: `data-size` on `.pm-check-label`, or `--pm-check-size`, `--pm-switch-width` and
  `--pm-switch-height`.
- `readonly` on `pm-select`, `pm-slider` and `pm-radio-group`: the value shows, can be focused and is submitted, and
  cannot be changed (`aria-readonly`).
- `hide-label` on `pm-checkbox` and `pm-switch` (the label stays for screen readers).
- `pm-radio-group` shows its `error` under the choices, like `pm-checkbox-group`. Both are drawn by one function.
- `mobile` is a real property on every element that has the attribute: `true` (native pattern), `false` (opt out),
  not set (as the ancestors say). `el.mobile = false` writes `mobile="false"`.

#### Fixed
- **A closed bottom sheet stays hidden whatever it is.** A `[popover][data-sheet]` panel that is also a component
  with a display of its own (an accordion) was drawn over the page while closed: the component's `display` beat the
  browser's rule for a closed popover. `sheet.css` hides a closed sheet itself.
- **`pm-pin-input`'s `separator` is only drawn when it splits the code into equal groups** (6 as 3+3, 8 as 4+4).
  A 4-digit code with `separator="3"` showed a 3+1 split.
- **Hover styles only where a pointer really hovers.** Every hover rule sits in `@media (hover: hover)`, so a tap on a
  phone no longer leaves a button, a tab or a row lit until the next tap. A test keeps it that way.
- **Removing an attribute no longer leaves `null` in the property.** Frameworks remove an attribute to say "not
  set" (`value={undefined}` in React, `:value="undefined"` in Vue); Lit then put `null` in the property and several
  components stopped drawing (`pm-textarea`, `pm-input`, date and number fields). The property now goes back to
  what the component starts with. One fix in the base class, for every component.
- **A `locale` or `lang` the browser cannot read no longer breaks a component.** Calendar, date and time pickers,
  scheduler, relative time, slider, tables, charts and the format helpers fall back to the page's language, then
  the browser's.
- `tone`, `surface`, `radius`, `density`, `motion` and `elevation` did nothing on `pm-calendar`, `pm-table` and
  `pm-data-table`. They do now.
- `pm-time-picker` stopped drawing with a value such as `9` or `2:30 pm` set from outside; any time it can read is
  now shown.
- **Elements that are not built on Lit have a property for every attribute**: `pm-app`, `pm-toolbar`, `pm-tab`,
  `pm-radio`, `pm-choice`, `pm-command-item`, `pm-form`, `pm-popover`, `pm-tooltip`, `pm-menu`, `pm-menubar`,
  `pm-context-menu`, `pm-toaster`, `pm-editor`, `pm-tour`, `pm-sortable`. `el.disabled = true` or Angular's
  `[label]="…"` did nothing on them before; only the attribute worked.
- The React, Vue and Svelte wrappers (Preact uses the React ones) of `pm-app`, `pm-form`, `pm-tab` and `pm-toaster` had
  props named like attributes (`'mobile-nav'`, `'max-tabs'`, `'keep-position'`); they are camel case like every
  other prop (`mobileNav`, `maxTabs`, `keepPosition`). **Migration:** rename them where you used the quoted form.
- `pm-context-menu`: setting `menu` as a property threw (it had a getter only). `menu` is now the id, as the
  attribute is, and `menuElement` is the menu it names. **Migration:** read `menuElement` where you read `menu`
  for the element.
- `pm-tour` `steps` was documented as text; it is a list (`TourStep[]`) in the manifest and the wrappers.
- `<pm-radio>` and `<pm-choice>` could not be made with `document.createElement` once they were defined (they gave
  themselves an attribute in their constructor), which is how React, Vue, Solid and Angular make elements: the
  choice stayed an unknown element and showed its text twice. Found by a new test that makes every element this way.
- Context menu: in Firefox and Safari on Linux and macOS, where the menu opens as the button goes down, releasing
  the button closed it again at once.
- Editor: Ctrl/⌘+B, I and U now work in every browser (Firefox and Safari have no shortcut of their own for all of
  them), and the editor no longer throws in Firefox inside a disabled `<fieldset>`.
- Chart: a chart that is drawn the moment it is added to a page no longer raises a "ResizeObserver loop" error (it
  reached error monitors, and Safari's console).
- Segmented control: it is never wider than its container; many or long options scroll inside it instead of making
  the page scroll sideways (the sign-up template was 33 px too wide on a 320 px phone).
- `--pm-side` and `--pm-split-min` on `.pm-split`, and `--pm-switch-at` on `.pm-switcher`, were ignored (the
  parts could not read them): the side column was always 18rem and the switcher always folded at 40rem. They
  work now. **Check pages that set these**: their columns take the size you asked for.
- The message of a field whose error was cleared while typing disappears at once. It used to stay until the
  next update of the field (often the next click elsewhere), and move the page then.
- A required `pm-radio-group` shows the same mark after its label as every other required field.
- `pm-steps` that are too narrow for every label keep only the label of the current step on screen (the others
  stay for screen readers) instead of letting the labels run into each other.
- `pm-segmented full` fills its row also when it has no hint or error.
- The content of `pm-menu`, `pm-dialog`, `pm-drawer`, `pm-popover`, `pm-tooltip` and `pm-command` no longer shows
  in the page for a moment before the element's script has run (it could also make a phone page scroll sideways
  while loading). The base stylesheet hides these tags until they are defined.
- A click that takes focus from an empty required field no longer misses its target. The "required" message used
  to appear during the click and move the button away from the pointer; it now appears when the pointer is released.
- The `description` of a `pm-radio` or `pm-checkbox` in a group is on its own line under the label in every
  variant, not only in cards.
- A link used as a menu item (`<a role="menuitem">` in `pm-menu`) is no longer wider than the menu by its padding.
- A property set before an element is defined is applied when it is defined, for every element. A framework that
  renders before the elements load (a later chunk, or hydration) could set `collapsed` on `pm-app` or `value` on
  `pm-editor` and see nothing happen; the elements built on Lit already handled this.

- **Every attribute of every element is now tested in a browser** (`tests/props.test.ts`, 1,500 attributes): it has
  a property, no value throws, the property draws what the attribute draws, removing it restores the element, and
  it changes something that can be seen. What that found, besides the fixes above:
  - a read-only field took a value that a script or autofill wrote into its inner control and fired `pm-change`;
    a read-only `pm-slider` could still be moved;
  - `pm-segment` kept the `aria-label` of a `label` that was removed; `pm-app` kept the drawer's `popover`
    attribute on the sidebar after the layout changed; `pm-data-table` kept the offsets of columns that were no
    longer pinned;
  - `pm-description-list` did not redraw its items when `layout` or `divided` changed; `pm-avatar-group` did not
    take its `size` back from the avatars when it was removed;
  - `pm-nav` marked an item without `href` as the current page; `pm-time-picker` showed a value outside `min` and
    `max` as valid when it was written as `9:00` instead of `09:00`;
  - `pm-phone-input` kept text that is no number in its field when the value was set from outside;
  - `pm-indicator` treated a square avatar as a round one; the label of `pm-checkbox hide-label` was still shown;
  - two elements made from one class shared the same default list (`options`, `columns`): changing one changed the
    other.
  - a list attribute that held something else (`presets="{}"` on `pm-date-picker`) broke the component; it is
    ignored now, for every list attribute of every component;
  - `pm-step` did not redraw when its `status` or `disabled` changed; `pm-toaster` and `pm-sortable` kept the
    name of a `label` that was changed or removed;
  - `pm-data-table` stayed in server mode (no sorting or paging of its own, the last error still shown) after
    `src` or `loader` was removed.
  - `mobile="false"` on a `pm-context-menu` did not keep its menu out of the bottom sheet when the page had
    native mobile on: the menu stands beside the context menu and followed the page.
- **What an attribute does when someone uses the element is tested as well** (`tests/props-behaviour.test.ts`):
  the attributes a picture cannot show (server data and its field names, timing, what is remembered in the browser,
  keyboard and pointer behaviour, the value an element reports) each have a check that uses the element and looks
  at the result. An attribute can no longer be added to the list of exceptions without one. What that found:
  - a second click on a `pm-button popovertarget="…"` (or `command="toggle-popover"`) opened the popover again
    instead of closing it: the press had already closed it, and the click toggled it back;
  - `auto-current` set on a `pm-nav` that was already on the page (as frameworks set properties) marked nothing;
  - the documented default of `summary-title` on `pm-form` was not the text it shows ("Please fix 2 fields").
- **Header, content and footer are real regions** in `pm-card`, `pm-dialog`, `pm-drawer` and `pm-popover`: when
  the height is limited the body scrolls and the header and footer stay where they are (the whole dialog
  scrolled, and a drawer's footer was not at the bottom). A drawer's header and footer are the dialog's.
  Scrolling the body of a sheet no longer starts the drag that closes it.
  - Card media goes edge to edge and is cut to the card's corners; a picture or video is 16:9. New parts on the
    card: `media`, `header`, `title`, `description`, `body`, `footer`; on dialog and drawer: `title`, `close`,
    `body`, `footer`; on `pm-result`: `actions`, `extra`. `pm-accordion-item` documents its `heading` slot and
    its parts.
  - A popover with `<header>`, `.pm-popover-body` and `<footer>` is a column whose body scrolls; every popover
    stays inside the screen's height.
  - Regions nobody filled take no room: the actions and extra of `pm-result`, the actions and icon of
    `pm-empty-state` and `pm-banner`, the top row of `pm-composer` left gaps. A custom icon in `pm-result` has
    the size of the built-in one.
  - **Every component page shows each of its named slots** (a card with a picture, a header, content and
    actions; a drawer with a footer; …), and a test fails when a documented slot is missing from the demo or a
    slot of a template is not documented.
- `pm-stat`: on a right-to-left page "+12.5%" was drawn as "12.5%+" and "$48.2k" as "48.2k$". Value and change
  keep their own order.
- `pm-tabs` with two tabs showed nothing in the second one in Chrome 158: the one panel hidden at the start was
  left out of the page by the browser (it had no slot) and stayed out when its tab was chosen. The tabs put such
  a panel back, and a test now chooses every tab of a set of two and of three and looks for the panel's text.
- `pm-tree-select`: the panel was as wide as the screen on a desktop. It is as wide as the field, or as its rows
  when they are longer. A test opens every element of the catalog on a desktop and measures what it put above
  the page, so a popup sized with a percentage (which is of the screen there) cannot come back.
- The size of a file (`pm-file-upload`, the `bytes` column of a table) is written one way everywhere: decimal
  units, in the language of the page ("1.5 kB", "5.2 MB", "1.5 GB"). The table counted in 1024s and the upload
  list wrote "1430.5 MB" for 1.5 GB.
- Tables sort, group and merge cells in their `locale` (or the page's `lang`), not always in the browser's.
- Exporting a data table as CSV guards every cell that a spreadsheet would run as a formula, not only text ones.
- `motion="none"` or `motion="reduced"` (and `data-motion` on an ancestor) now also stops what scripts animate:
  marquee, typewriter, counting numbers, carousel, chat scrolling, the tour, sorting, back-to-top, a bottom
  sheet swiped away, page transitions and haptics. Before, only the system setting did; `motion="full"` allows movement where the system
  asks for less.

### Utilities

#### Added
- **`@prismora/css/utilities.css`** (opt-in, 3.4 KB gzip): 273 classes for padding and margin, display and
  show/hide per screen size, flex and grid, size, backgrounds and borders, corners and shadows, position and
  overflow, safe areas, interaction (`pm-pressable`, `pm-hover-lift`) and effects (`pm-glow`, `pm-gradient-border`,
  `pm-shimmer`, `pm-glass`, `pm-spotlight`, faded edges, dot and grid backdrops). Every value is a theme token.
- **`@prismora/elements/utils`**: 39 helpers with no dependencies, importable one file at a time. Browser
  (`hotkey` with `mod+k` and sequences, `copyText`, `watchMedia`, `watchBreakpoint`, `inView`, `lockScroll`,
  `trapFocus`, `longPress`, `swipe`), stored state shared between tabs (`persisted`), formatters (`formatCurrency`,
  `formatBytes`, `formatDuration`, `formatRelative`, `formatList`…), lists (`sortBy`, `groupBy`, `fuzzyFilter`…),
  files (`toCsv` safe against spreadsheet formulas, `downloadCsv`, `downloadJson`) and timing (`debounce`,
  `throttle`, `sleep`).
- `bun tools/inventory.ts [name]`: what exists (elements, classes, utilities, helpers) and which templates use it.

#### Changed
- Styles of markup that only an element's script builds are no longer in `prismora.css` and `core.css` (the element
  carries them); they are still published as `@prismora/css/components/<name>.css`. This keeps the bundle from
  growing with every element: ten new elements added 0.3 KB to it.

### App shell and native mode

#### Added
- **`<pm-app>`**: an app shell element. One markup gives a sidebar on desktops (foldable to icons and remembered with
  `collapsible` and `persist`, or `layout="rail"` or `"top"`), an icon sidebar on tablets and a drawer on phones. With
  native mode on, tablets get a labelled rail and phones a bottom tab bar. An optional detail pane
  (`aside.pm-app-detail`, `showDetail()`) is a third column, an end drawer or a full screen, depending on the screen.
  It never moves your elements, so it works in every framework.
- **`<pm-app-bar>`**: the bar above the page. Menu button (`nav-toggle`) that opens the drawer or folds the sidebar,
  back button (`back`), search and action slots. In native mode the page's `<h1>` is the large title and moves into
  the bar as you scroll, the back button replaces breadcrumbs, and on phones search gets its own row.
- **Native mode now changes tablets**, not only phones, and is described as what it is: a mode for touch devices.
  Desktops are identical in both modes.
- `pm-nav`: `presentation="list | icons | rail | top | bar"`, and `max-tabs` (default 5): further items go under a
  "More" tab that opens a sheet. Parents open a flyout in the rail, icon and top presentations.
- `.pm-action-bar`: a page's main actions, pinned above the tab bar on native phones (with or without the shell).
  `.pm-brand`: a brand mark with a name.
- `@prismora/elements/native`: `autoNative()` (native layouts only when the page is installed or in a native shell),
  `isStandalone()`, `syncThemeColor()`, `trackKeyboard()` (`--pm-keyboard-inset`), `onBack()` and `haptic()`.
- `@prismora/elements/app-transition`: `viewTransition(update, 'push' | 'pop' | 'tab')` for page changes that slide
  and cross-fade like an app, on view transitions with a plain fallback.
- `appSize()` and `onAppSize()`: the size class of the screen (`phone`, `tablet`, `desktop`).
- `window.Prismora` (script-tag build) also has `VERSION` and the helpers above.

#### Changed
- `setMobile(true)` also sets the `mobile` attribute on `<html>`, so plain CSS can follow the mode.
- The application templates use `<pm-app>` and `<pm-app-bar>`. The class names (`.pm-app`, `.pm-app-side`,
  `.pm-app-main`, `.pm-app-bar`, `.pm-app-content`, `.pm-app-menu`) keep working without the elements and give the
  responsive web layout.
- The sidebar background now reaches the end of pages taller than the screen.
- The app shell styles moved from `foundation.css` to `components/app.css` (still in `prismora.css` and `core.css`).
  **Migration:** if you load `foundation.css` alone and use the `.pm-app` classes without `<pm-app>`, also import
  `@prismora/css/components/app.css` and `app-bar.css`.

#### Fixed
- A nav with groups and a tab bar had a list role around items that were not list items.

### Surfaces and style controls

#### Added
- **Nothing about a surface is fixed any more.** Where the light comes from, how far, soft and dark shadows are, the
  shadow colour, the border width, and what glass, gradient and neumorphic surfaces are made of are **style
  controls**. Each is one custom property that the system reads but never sets, so whatever sets it wins:
  - in a theme: `shadow: { angle, depth, softness, strength, color }`, `border: { width }`,
    `glass: { blur, opacity, saturation, sheen, edge, backdrop, tint }`,
    `gradient: { angle, strength, sheen, from, to }`, `neumorphic: { highlight, curve, light, base }` (also per
    named theme);
  - in CSS, on the root or on any element with `data-surface` (or a component's `surface`):
    `--pm-light-angle`, `--pm-shadow-depth`, `--pm-shadow-softness`, `--pm-shadow-strength`, `--pm-shadow-ink`,
    `--pm-border-width`, `--pm-glass-*`, `--pm-gradient-*`, `--pm-neu-*`. The nearest one wins, so one section or
    one card can differ;
  - by the people who use an app: `ThemeController.tune({ '--pm-shadow-depth': 1.5 })` saves it with their other
    display choices, and the no-flash script applies it before first paint.
- One light for everything: elevation shadows, neumorphic highlights and shades, and the sheen of glass and
  gradient fills all follow `--pm-light-angle`. `--pm-shadow-x`, `--pm-shadow-y` and `--pm-shadow-blur` are tokens,
  so your own shadows can follow it too.
- Neumorphic `curve`: the face of a surface can be rounded out (convex) or hollowed (concave).
- `STYLE_CONTROLS` and `STYLE_COLORS` in `@prismora/theme` list every control with its label, description, range,
  step and default. The generator, the site's Display settings (Fine-tune), the docs table and the MCP
  `generate_theme` tool are built from that list; use it for your own settings screen.
- Generator: sliders and colour fields for every control of the chosen surface. Site: a Fine-tune section in
  Display settings, and a live playground in the surfaces guide.
- `tests/style-controls.test.ts` checks in Chrome, Firefox and WebKit that every control changes what is drawn on
  each surface it belongs to, and that shadows have the offsets and blur the numbers say.
- **Every component and the app shell follow the surface.** Before, a surface changed cards, fields and buttons;
  the sidebar, the app bar, tables, menus, tabs, tracks, sticky headers and about fifty other components painted
  fixed colours and looked the same on glass or neumorphic as on flat. Now everything a component paints is a
  **surface role**, and each surface defines every role: the page (`--pm-sf-page`, `--pm-sf-page-image`), bars and
  side panels (`--pm-sf-region-*`), layers above the page (`--pm-sf-float-*`), recessed tracks (`--pm-sf-well`,
  `--pm-sf-well-shadow`), raised pieces (`--pm-sf-raise-bg`), quiet, hover and pressed fills (`--pm-sf-subtle`,
  `--pm-sf-hover`, `--pm-sf-active`), neutral fills (`--pm-sf-neutral`), a fill that hides what scrolls under it
  (`--pm-sf-opaque`) and the five elevation levels (`--pm-sf-lift-1` to `5`). The surfaces guide lists them from
  `SURFACE_TOKENS` (`@prismora/theme`), and `Record<SurfaceToken, string>` types a surface of your own.
- A surface set on the whole app draws the page: glass has soft colour behind it to show through (`glass.backdrop`,
  `--pm-glass-backdrop`, 0 for a plain page) and neumorphic has the tone everything is made of (`neumorphic.base`,
  `--pm-neu-base`). `class="pm-surface-page"` gives a region with its own surface that page.
- `pm-indicator overlap="box | icon | circle"`: on an icon button the badge sits on the corner of the icon, inside
  the button (it used to hang over the button's corner and reached the edge of an app bar); on an avatar it sits on
  the edge of the circle. Worked out from what is wrapped when left off.
- The rule is checked, not looked for: `packages/theme/test/surface-contract.test.ts` fails on a fixed background
  or shadow in a component, and `tests/surfaces.test.ts` opens every component and every template in a browser
  and fails when anything is still painted around the surface, on the app shell for all five surfaces, and on
  text contrast under neumorphic and outline.

#### Changed
- Borders of surfaces, fields, tables and dividers read `--pm-border-width` (1px when not set) instead of a fixed
  1px, and the overlaps that depend on it (button groups, tab indicators, pinned table columns) follow.
- Shadow colours are one colour, `--pm-shadow-ink`, at three strengths. Before, the three shadow tokens had slightly
  different tints; the difference is not visible at their opacity.
  **Migration:** if you set `--pm-shadow-color`, `-soft` or `-strong` yourself, set `--pm-shadow-ink` (the colour)
  and `--pm-shadow-strength` (how much of it) instead: the three tokens are worked out again wherever a surface
  is set, so a value written over them does not reach nested surfaces.
- The generator showed a glass blur of 16 and a tint of 60 when none was set; the real defaults are 18 and 58.
- `html` and the app shell paint `--pm-sf-page` instead of `--pm-color-bg-canvas`. Flat, outline and gradient look
  as before; on glass and neumorphic the page changes with the surface.
  **Migration:** a page background of your own on `html`, `body` or `.pm-app` still wins. If you set
  `--pm-app-side-bg` or `--pm-app-bar-bg` they still win too.
- The neutral tone's soft fills (`tone="neutral"` badges, buttons, avatars) come from the surface
  (`--pm-sf-neutral`, `--pm-sf-hover`, `--pm-sf-active`). Same colours as before on flat, outline and gradient;
  on glass and neumorphic they now show (on dark neumorphic they were the page's own colour).
- `elevation="1"` to `"5"` draw the surface's own shadow for that level (`--pm-sf-lift-N`): on neumorphic the lit
  and shaded pair reaches further, instead of a drop shadow replacing it.
- A named theme always writes its surface tokens again (they are worked out from the theme's own colours).
- Component CSS no longer reads `--pm-color-bg-*` or `--pm-elevation-*` for what it paints. The tokens still exist
  for your own CSS. **Migration:** if you restyled a component by overriding `--pm-color-bg-muted` or
  `--pm-color-bg-hover` on it, override the role instead (`--pm-sf-well`, `--pm-sf-hover`).

- **A named theme inside a surface is drawn in that surface.** `<div data-theme="ocean">` inside
  `data-surface="glass"` used to fall back to the theme's own surface (flat). It keeps the surrounding one unless
  the theme config names a `surface`.
- The fallbacks for people and browsers that cannot have see-through surfaces (no `backdrop-filter`, "reduce
  transparency", "more contrast") now always win over a theme: they lost to a named theme before.
- A recessed track always has its shadow (`--pm-sf-well` with `--pm-sf-well-shadow`): skeletons, images that are
  loading, code, meters and file thumbnails were invisible on neumorphic and outline. Fills that are not tracks
  (chat bubbles, counts, a read-only field, a group row) use `--pm-sf-neutral`.
- Panels inside a container (a table's frame, the scheduler, transfer lists, the menubar, `details`, choice cards,
  file rows) have the surface's own shadow for that (`--pm-sf-region-shadow`): raised on neumorphic, edged on
  glass, nothing on flat and outline.
- Outline: a raised piece (switch thumb, slider thumb, selected segment) no longer gets a ring that doubled the
  border of solid buttons.

#### Fixed
- The frozen-column shadow of a data table was a fixed black; it now uses the theme's shadow colour.
- Sticky table headers, footers and pinned columns are opaque on every surface. On outline, glass and neumorphic
  the rows showed through them while scrolling.
- A card with `hover` lost its shadow on surfaces whose lift is `none` (the whole declaration was invalid).
- Tested: no shadow that can be `none` is one of several in a list, and every well has its shadow.
- Sliders in the generator and the icons page filled half their track whatever the value.

### Size

#### Changed
- Source comments no longer ship in the CSS files or inside the elements' stylesheets. `prismora.css` went from
  43.5 KB to 37.4 KB gzip **including** the new app shell, `foundation.css` from 12.2 KB to 9.9 KB, and every
  per-element import is 0.6 to 1.6 KB smaller (one button with Lit: 11 KB).
- Style controls and the surface contract (what a well, a neutral fill, an inner panel, an opaque layer and a
  raised control are made of, on every surface) cost 1.1 KB in `theme.css` (now 6.4 KB gzip). Components read those
  tokens and carry no rule per surface any more, so the bundles did not grow with it (see the sizes below).
- The all-in-one `prismora.standalone.js` held Lit's development build (it logged "Lit is in dev mode" on every
  page that used the script tag). It is built with the production build now and is 181 KB gzip instead of 187
  (it holds every element; AI answers added 14 KB). The build fails if the development build gets in again.
  Pages that import single elements are not affected: `<pm-ai-response>` loads the elements an answer uses on demand.
- The CSS files that ship have no indentation or line breaks either (`tools/css-minify.ts`, tested): `prismora.css`
  is 38.7 KB gzip with everything this release added, `core.css` 32.2 KB. Class names, custom properties and the
  order of rules are untouched.
- A page that imports single elements grew by 0.3 to 0.6 KB again (one button with Lit: 11.6 KB), for fixes every
  element needed. The largest part (0.25 KB): an attribute that is removed puts its property back to what it was at
  the start, and a list attribute that does not hold a list is ignored (both in the base class, for every element).
  The markup of choice groups left the form-control base (`choice-group.ts`), so a page with one input or one
  switch does not carry it.
- The size budgets of the tests (`tests/budget.test.ts`) were lowered to the sizes above, so a later change cannot
  quietly take the savings back.

### Icons

#### Added
- **Over 1,100 icons** (was 119) in 23 categories: navigation, arrows, actions, status, files, communication, people,
  security, commerce and finance, charts and data, time, media, devices, development, text editing, layout, travel
  and maps, home, health, education, weather, food and objects. Drawn by [Lucide](https://lucide.dev) (ISC).
- `@prismora/icons/brands`: 136 brand marks (GitHub, GitLab, Google, Stripe, Visa, PayPal, Discord, React, Vue…)
  from Simple Icons (CC0). They register and render like any other icon.
- `@prismora/icons/meta`: `ICON_GROUPS`, `ICON_WORDS` (search words: "delete" finds `trash`) and `BRAND_ICONS`, for
  icon pickers. `iconExportName('chevron-down')` gives the export name.
- The icons page has categories, search by meaning, and a brands tab.

#### Changed
- Every icon is now the Lucide drawing of the same name, so the 119 existing icons look slightly different. All
  names and exports are unchanged. `import` and `package` are exported as `importIcon` and `packageIcon`.
- Licences are stated: Lucide's licence text ships in the icons package and `NOTICE.md` lists third-party work.

### Site
- **Pages load a fraction of what they did.** Measured on the built site (gzip): the home page's HTML went from
  53 KB to 21 KB and the script it starts with from about 567 KB to 191 KB; a docs page starts with about 114 KB in
  place of 614 KB, a component page with 260 KB in place of 572 KB. What changed:
  - the showcase themes are one cached stylesheet (`/site-themes/<hash>.css`, 14 KB) and no longer sit inside every
    page and every page's data file (each of the 295 data files went from about 160 KB to about 1 KB);
  - a page loads the elements it shows (`$lib/elements.ts`, from the manifest) and not all 119; the rest follow in
    the background after the first in-site navigation;
  - the header's 16 icons are copies checked against `@prismora/icons` at build time, so the 1,111-icon file is
    loaded only where icons are shown; search data, template lists and page sources are read on the server;
  - only the default font pairing is in the first stylesheet (38 font faces in place of 100); the others load
    after start-up, or at once for a visitor who saved another pairing;
  - the first four pictures of a gallery load eagerly, the first with high priority.
- **A first visit no longer downloads the whole site.** The service worker fetched every page and file for offline
  use, over 130 MB. It now keeps only what was visited: build files the first time they are used, pages when read.
- New guide: AI responses (`/docs/ai-responses`), with a live demo that streams an answer next to the text the model
  writes.
- Header: the Icons link is gone (it is in the docs menu, search and footer), and GitHub is an icon button.
- **The components page shows the components.** Each card has a picture of the component (light and dark), as the
  templates gallery does, in place of a text-only card. The pictures are screenshots of each component's demo
  (`bun run build:thumbs components`), about 5 KB each and loaded as they scroll into view; a test fails when a demo
  changes without its picture.
- **Component previews like the templates.** Every component page has the preview toolbar: Desktop, Tablet and
  Phone, native app or responsive web, light or dark, appearance (theme, surface, corners, density) and full screen.
  The Tablet and Phone previews run the demo in a frame of that size, so it behaves as on that device (a dialog is
  a bottom sheet on a native phone), and the playground's props apply there too. Full screen opens the demo alone
  (`/components/<name>/preview`) with the chosen options and props in its address.
- **Versions.** The header has a version menu. This site documents the latest version; each earlier release line
  (0.1, …) keeps a frozen copy of the whole site at its own address (`v0-1.prismora.design`), as it was at the last
  release of that line. A copy says on every page that it documents an earlier version and links to the same page
  of the latest site, is kept out of search engines, and learns of newer versions from
  `www.prismora.design/versions.json`. [Versioning](https://www.prismora.design/docs/versioning#docs) lists the copies;
  `docs/RELEASING.md` has the steps for a new line.
- Template pages: the "Native app | Responsive web" choice shows with the Phone and Tablet previews, where it
  changes the layout, and the Desktop preview says why and links to both.
- The Mobile guide is rewritten around the web and native layouts of each screen size, the app shell, the helpers
  and the ways to ship as an app.
- New docs pages: [Changelog](https://www.prismora.design/docs/changelog) (this file), [Upgrade guide](https://www.prismora.design/docs/upgrading),
  [Versioning and stability](https://www.prismora.design/docs/versioning), [Browser support](https://www.prismora.design/docs/browser-support),
  [Server rendering](https://www.prismora.design/docs/ssr), [CDN and script tags](https://www.prismora.design/docs/cdn) and
  [Contributing](https://www.prismora.design/docs/contributing).
- Template gallery: search (titles, descriptions and tags) and a category filter with counts.
- **The site's default surface is neumorphic**, and the site itself is drawn with the surface in use: header,
  footer, sidebars, code blocks, search, preview stages, generator panels and the icon grid are regions, wells,
  floats and raised controls of the surface contract, in light and dark. Before, most of it was painted with
  fixed colours and stayed flat whatever was chosen. A saved choice in Display settings still wins; component and
  template previews follow the site's surface unless one is picked in their toolbar.
  - Code blocks are wells of the surface, with syntax colours that keep 4.5:1 on every surface.
  - Display settings is a `pm-drawer`: the title and the close button stay at the top, the fields scroll, and
    "Reset to defaults" is in the footer. On a phone it is a bottom sheet.
  - The closed docs and components menu on a phone was still there: visible with reduced motion, and reachable
    by keyboard off screen otherwise. It is hidden when closed.
  - The surface contract test fails when a style of the site paints a background, a line or a shadow with a
    fixed colour, and a browser check looks at the header, the docs sidebar and a code block on every surface.
- The components page has the same search and filter as the template gallery (one component, `GalleryFilter`):
  every word of a search has to match, categories show how many components match, and nothing found reads the
  same on both. The numbers agree: the heading, "All" and the cards count components; the two pages of CSS
  classes (typography, layout) are a group of their own. It said "101 components" above "103 shown".
- Utilities page: sticky side column, pane, table of contents and placeholder art.
- Footer: the version (linked to the changelog), Discussions, and the project pages.
- Security headers for the site (`_headers`): no framing by other origins, HSTS, `nosniff`, a referrer policy and
  a permissions policy; hashed files are cached for a year.

### Packages

#### Fixed
- **`@prismora/react` (and Preact): props were lost on the first render.** The wrapper loads its element in the
  browser after the first render, and React wrote the props of a tag it did not know yet as attributes: `iconStart`
  became `iconstart`, `hideLabel` became `hidelabel`, and `rows` became the text "[object Object]". So on a first
  page load icons were missing, hidden labels were shown and tables were empty, until something rendered again. The
  wrapper now writes the element's real attribute names (`icon-start`), which is also right in server-rendered HTML,
  and sets objects, arrays, functions and `false` as properties once the element is defined.
  `tests/react-wrapper.test.ts` renders before the elements are defined and checks both. (+0.25 KB.)
- `@prismora/angular` is now compiled with Angular 20 and its peer range is `>=20`. It was compiled with Angular 22
  while claiming `>=17`, and an Angular app cannot link a library compiled with a newer Angular than its own.
  **Migration:** Angular 17 to 19 apps use the elements directly (`@prismora/elements` with
  `CUSTOM_ELEMENTS_SCHEMA`); the package only adds forms integration.
- Two copies of `@prismora/elements` on one page (two bundles, a CDN script next to an npm build, or two versions)
  now share the icon registry, element ids, phone mode and open toasts. Before, icons registered through one copy
  did not show in elements registered by the other, and ids could repeat. Two different versions log one warning.
- Read-only `pm-checkbox` and `pm-switch` no longer toggle (they did, despite the `readonly` attribute), and set
  `aria-readonly`.
- Styles that read tokens which do not exist now read the real ones, so they follow the theme: easing
  (`--pm-ease-decelerate`), shadows (`--pm-elevation-*`), `--pm-font-weight-regular`, `--pm-color-bg-raised`. Visible
  changes: the tour card and the selected scheduler view button have their shadow, and filter inputs in a data-table
  header are regular weight.
- `custom-elements.json` lists modules in a stable order.
- **Vue `v-model` and Svelte `bind:value` did not follow `Combobox`, `DatePicker`, `TimePicker`, `RadioGroup` and
  `CheckboxGroup`.** The wrappers listened for `pm-input`, which these controls never fire (a choice is `pm-change`).
  They listen for `pm-change` now, and `pm-input` is no longer listed as an event of these controls or of
  `pm-checkbox` and `pm-switch`. **Migration:** an `onPmInput` / `@pm-input` handler on one of them never ran;
  use `pm-change`.
- Vue and Svelte wrote multi-word props into server-rendered HTML under their camel-case name (`iconStart="…"`,
  which a browser reads as `iconstart`), so the element saw them only after hydration, and `pm-app`, which lays
  itself out from its attributes in CSS, was drawn with the wrong navigation until then. Text and numbers now go
  out as the element's attributes (`icon-start`, `mobile-nav`, `max-tabs`), as in the React wrapper.
- **Svelte: a prop with a name of more than one word that is not text or a number never reached its element.**
  `<Input hideLabel />`, `<Slider showValue />` or `<DataTable pageSizes={[10, 20]} />` did nothing: Svelte
  lowercases the names it spreads on an element (`hidelabel`), and no element reads those. Booleans now go out
  as the element's attribute (`hide-label`), lists, objects and functions are set as properties. Found by the new
  browser test of the wrappers (`tests/wrappers.test.ts`).
- Vue: a multi-word boolean (`hideLabel`) was written into server-rendered HTML as `hidelabel="true"`; it is
  `hide-label` now. A boolean that is on unless switched off (`columnMenu`) keeps its `false`.
- Vue: `:mobile="false"` was dropped (it means "off here", not "not set").
- The Angular value accessor writes `0` to a number control and `[]` to a list control when the model is `null`
  (it wrote an empty text to every control).

#### Added
- **Typed events.** Every element exports the events it fires with the type of each `detail` (`PmInputEvents`,
  `PmDataTableEvents<Row>`…), and `EventDetail<PmInput, 'pm-change'>` reads one. Handlers in the React, Vue,
  Svelte and Solid wrappers are typed by it (`onPmChange={(e) => e.detail.value}` needs no cast and a wrong field
  is an error), `components.json` and the MCP server carry the detail type, and the build fails when the
  documented events and the typed ones differ.
  **Migration (TypeScript only):** a subclass of `PmElement` that calls `this.emit()` passes its events
  (`extends PmElement<{ 'my-event': { id: string } }>`); a handler annotated with a detail the element does not
  fire is now an error.
- **Typed data props in every wrapper.** `steps` of `Tour` is `TourStep[]`, `columns` of `DataTable` is
  `DataTableColumn[]`, not `unknown[]`: the types are read from the element classes, never copied. Props that have
  no attribute (`Combobox.options`, `loader`, `renderDetail`, `isDateDisabled`…) exist in React, Vue, Svelte and
  Solid. Vue `v-model` has the type of the value (`string[]` for `Transfer`, `number` for `Rating`). 34 data types
  (`ComboboxOption`, `TreeNode`, `ChartSeries`…) can be imported from each wrapper package.
- `document.querySelector('pm-button')`, `createElement('pm-toast')` and `closest('pm-dialog')` return the element's
  class: every element declares its tag in `HTMLElementTagNameMap`.
- `language` of `pm-code-block` and `error-correction` of `pm-qr-code` are listed with their values (they were
  typed as free text).
- `ThemeController` state is typed with the system's values: `set({ surface: 'glass', density: 'compact' })`
  completes in the editor (a name of your own is still accepted).
- Lists that were only types before are exported, so an app can build a picker from them: `MOTION_LEVELS`
  (`@prismora/theme`), `HARMONIES` (`@prismora/color`), `PRESETS` (`@prismora/motion`).
- `--pm-space-2-5` (0.625rem) is a real spacing token; thirteen components already used that step through a fallback.
- `VERSION` export in `@prismora/elements` (also `@prismora/elements/version`), `theme`, `color`, `tokens`, `motion`,
  `icons` and `mcp/tools`.
- `deprecated(what, since, use)` in `@prismora/elements`: the warn-once helper behind every deprecation.
- `@prismora/theme/browser` has type declarations; `@prismora/mcp` declares Node 20+.

#### Changed
- `@prismora/elements` no longer depends on `@prismora/motion` (it never imported it), and marks fewer files as having
  side effects, so bundlers drop more unused code.
- `define()` from `@prismora/elements` is marked deprecated (it has done nothing since elements began registering on
  import). Use `import '@prismora/elements/define'`.

### Project
- The browser suites run in Firefox and WebKit as well as Chrome (`BROWSER=firefox bun test tests/<suite>.test.ts`),
  with a CI job for both. The first runs found the four bugs listed under "Fixed" below.
- A public API contract test (`packages/elements/test/contract.test.ts`): element tags, attributes, events, slots and
  parts, package exports and every `--pm-*` token are snapshotted, and a token that is read but never defined fails.
- `bun run pack` now imports every packed entry in Node without a DOM (what a server-rendered app does at start-up) and
  type-checks the packed declarations with `skipLibCheck` off.
- Behaviour tests for dialog, tooltip, checkbox, switch, card, button group, skeleton and spinner.
- `tests/app.test.ts`: the app shell at phone, tablet and desktop widths in web and native mode (layout, drawer, tab
  bar and "More", collapsing title, pinned actions, detail pane, focus), with axe checks of every state.
- `ROADMAP.md` replaces the old plan document; build output of the example apps is no longer committed.
- Continuous integration (`.github/workflows/ci.yml`) on every push and pull request: build, generated files up to
  date, types, lint, unit tests, packed-package checks, then every browser suite in its own job.
- **Nothing is typed twice.** Lists that several places need (surfaces, frameworks, motion levels, harmonies,
  template categories, style controls) are one `as const` array each, the type comes from the array, and the site,
  the CLI and the MCP server import it. Where a copy cannot be avoided (READMEs, the CI matrix, registries),
  `packages/mcp/test/drift.test.ts` compares the copies and says which file to edit. It found and fixed: a
  validator that required a label on 5 of 23 form controls, `llms.txt` without Angular and without the style
  controls, a documented `prismora mcp` command that does not exist, and two browser suites missing from CI.
- `bun run typecheck` also covers the browser tests in `tests/` and the CLI (nothing checked them), with
  `noImplicitOverride` and `noFallthroughCasesInSwitch` on for every package. `bun run check` includes the site's
  type check and the packed-package check, as CI does. One Bun version for local work and CI (`packageManager`).
- `validate_markup` (MCP) and `prismora validate` understand Angular bindings (`[prop]`, `(event)`, `*directive`).
- The release workflow checks that **every** package has the tag's version and that the changelog has a section
  for it (`tools/release-check.ts`), and creates the GitHub Release from that section. `tools/version.ts` dates
  the "Unreleased" section.
- `bun run lint`: Biome with a small rule set (unused code, duplicate keys, unreachable code), no formatting. It
  found a site test whose duplicate key hid an assertion.
- Community files: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue forms (bug, feature, new element
  or template, docs), a pull request template, discussion forms, Dependabot, `CODEOWNERS`, `.editorconfig` and
  `.gitattributes`.
- A template's markup may not depend on the day it is built (tested): thumbnails and generated files stay current.

## 0.1.3 (2026-12-03)

Found by testing 17 fresh framework apps (`tools/test-apps.ts`).

### Added
- `init` supports Next.js Pages Router, React Router 7, TanStack Start, Preact, SolidStart, Qwik and Lit, and installs `@prismora/cli`.
- Generated pages register the icons they use.

### Fixed
- Solid 2 typings; events are written `onPm-*` (Solid 2 removed `on:`).
- Fonts are exported as `@prismora/fonts/pairing-*.css`.

## 0.1.2 (2026-12-03)

### Fixed
- MIT licence field on the framework wrapper packages.

## 0.1.1 (2026-12-03)

- First release through GitHub Actions with npm trusted publishing and provenance. No code changes.

## 0.1.0 (2026-12-03)

- First release: theme generator, five surfaces, motion, CSS, web components, framework wrappers, icons, fonts, CLI and MCP server.
