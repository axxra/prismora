/**
 * Attributes a still picture cannot show, by reason. `tests/props.test.ts` sets every attribute of every element and
 * expects to see a difference; the ones listed here change what an element does, not how it looks, so each of them
 * has a test of that behaviour instead: `tests/props-behaviour.test.ts` fails when an entry here has none.
 *
 * `*.name` is that attribute on every element where it showed nothing; `tag.attribute` (without `pm-`) is one.
 * An entry that starts to show, or names an attribute that no longer exists, fails `props.test.ts`: the list cannot
 * outlive its reasons.
 */
export const UNSEEN: [reason: string, attributes: string][] = [
  ['The name a form receives the value under: "a form control is submitted under its name" in props.test.ts sets it on every control and reads the form.',
    '*.name'],
  ['Whether a phone gets the app patterns is decided when an element opens, so it cannot be switched under an open one: "`mobile=\"false\"` keeps an element out of the phone patterns" in props.test.ts opens each element both ways.',
    '*.mobile'],
  ['Where server data comes from and which fields of it are read (`remote.ts`): nothing to see without a server.',
    `*.label-key *.value-key *.group-key *.description-key *.icon-key *.image-key *.meta-key *.href-key *.children-key *.lazy-key *.options-path *.items-path *.children-path *.rows-path *.total-path
     *.debounce *.min-chars select.src combobox.src command.src tree.src tree-item.lazy data-table.total`],
  ['How fast or how long something moves. The suite runs with reduced motion, where these elements stand still.',
    'typewriter.speed typewriter.delete-speed typewriter.hold typewriter.once typewriter.paused marquee.speed format-number.duration format-number.count-up carousel.autoplay carousel.paused carousel.pause-label carousel.play-label'],
  ['The key something is remembered under in the browser: it shows on the next visit.',
    '*.storage-key *.persist cookie-consent.version'],
  ['Whether it stays open when the page stays and its address becomes that of another one.',
    '*.keep-open'],
  ['How the element answers a key, a pointer or typing: nothing looks different until someone does that.',
    `tabs.activation cascader.any-level rating.clearable combobox.filter toggle-group.multiple toggle-group.required accordion.single range-slider.min-gap file-upload.max-files
     input.mask signature.line-width context-menu.disabled sortable.disabled pull-refresh.disabled back-to-top.threshold calendar.range list-item.open popover.trigger
     tree-select.expand-all slider.required zoom.step zoom.wheel toc.offset`],
  ['What a click on the button does: submit or reset a form, run a command on another element, open a popover.',
    'button.type button.form button.command button.commandfor button.popovertarget'],
  ['The id or address of something else the element works with.',
    'popover.for tooltip.for copy-button.for context-menu.menu back-to-top.target command-item.href'],
  ['Shown at another moment than the picture is taken: after a copy, once something is drawn, while editing, after a failed submit, when a search finds nothing or while it narrows a list, with the next toast, while the tour runs, while refreshing, before the choices are opened, in what is shared.',
    `copy-button.copied-label signature.clear-label inline-edit.maxlength inline-edit.required inline-edit.save-label inline-edit.cancel-label form.no-summary form.summary-title combobox.empty-text command.empty-text tree.empty-text
     toaster.position toaster.max toaster.keep-position tour.steps tour.label share-button.share-title share-button.text share-button.url command-item.keywords
     cookie-consent.customize-label pull-refresh.label nav-filter.count-label`],
  ['The value an element stands for (what is submitted, copied, or reported in an event), not something it draws.',
    'button.value checkbox.value switch.value copy-button.value command-item.value segment.value tag.value tree-item.value list-item.value'],
  ['Which version of a snippet a code block shows, and the key it shares that choice under: the demo\'s first block holds one version (its second holds several and shows the switch), and a key shows on the other blocks of the page and on the next visit.',
    'code-block.variant code-block.sync'],
  ['Which countries the list offers: it shows in the list, which opens on a click.',
    'phone-input.countries'],
  ['How toasts and page changes come and go: a still picture shows them before or after. tests/transitions.test.ts plays them.',
    'toaster.transition app.transition'],
  ['How a list or dialog moves that opens only on typing or on a picture (the slash menu, the people to mention, the crop step): tests/components.test.ts opens each and reads its transition.',
    'block-editor.transition composer.transition file-upload.transition'],
  ['The app shell at one width, or with a detail pane: tests/app.test.ts lays it out at phone, tablet and desktop widths.',
    'app.tablet-nav app.detail-open'],
];

/** Every entry as `pm-tag.attribute` or `*.attribute`, with its reason. */
export const unseenKeys = (): Map<string, string> => {
  const out = new Map<string, string>();
  for (const [reason, list] of UNSEEN) for (const key of list.split(/\s+/).filter(Boolean)) out.set(key.startsWith('*.') ? key : `pm-${key}`, reason);
  return out;
};
