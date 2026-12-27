/** The page's side of tests/hostile-content.test.ts: content that once came out as more than it is, each in its smallest form. */
import { render } from 'lit';
import '../../src/define';
import { renderUi } from '../../src/ai/index';
import { toMarkdown } from '../../src/block-editor/markdown';
import { layoutDay } from '../../src/components/scheduler';
import { savedForm } from '../../src/editor/content';
import { cellContent } from '../../src/table-core';

declare global { interface Window { known: Record<string, () => Promise<unknown>> } }

const page = document.getElementById('page')!;
/** What a cell template makes of a value. */
function cell(template: string, value: string): HTMLElement {
  const host = document.createElement('div'), out = document.createElement('div');
  const tpl = document.createElement('template');
  tpl.dataset['cell'] = 'a';
  tpl.innerHTML = template;
  host.append(tpl);
  render(cellContent({ key: 'a', label: 'A' }, { a: value }, 'en', host), out);
  return out;
}
/** The page in the frame of a cell, as its browser reads it. */
const framed = (srcdoc: string, value: string) => new DOMParser().parseFromString(cell(`<iframe srcdoc="${srcdoc}"></iframe>`, value).querySelector('iframe')?.srcdoc ?? '', 'text/html');
const took = (run: () => unknown) => { const start = performance.now(); run(); return performance.now() - start; };

window.known = {
  async 'a value in a frame of a cell fills only its own place'() {
    const quoted = framed("<p title='{{a}}'>x</p>", "' class='y").querySelector('p');
    return [
      quoted?.title, quoted?.className,
      framed("<a href='{{a}}'>x</a>", 'javascript:void 0').querySelector('a')?.hasAttribute('href'),
      framed("<a href='{{a}}'>x</a>", '/files/1').querySelector('a')?.getAttribute('href'),
      framed('<script>go({{a}})</script>', '1').querySelector('script')?.textContent,
      framed("<b onclick='go({{a}})'>x</b><i onclick='go()'>y</i>", '1').body.innerHTML,
      framed('<xmp>{{a}}</xmp>', '</xmp><hr>').querySelectorAll('hr').length,
      framed('<b>{{a}}</b>', 'Q & <A>').body.textContent,
    ];
  },
  async 'a value in the style of a cell stays one value'() {
    const style = (template: string, value: string) => cell(template, value).querySelector('b')?.style.cssText;
    return [
      style('<b style="color: {{a}}; width: 5px">x</b>', 'red; position: fixed'),
      style('<b style="width: 5px; background: {{a}}">x</b>', 'url(/elsewhere)'),
      style('<b style="color: {{a}}">x</b>', 'rgb(1, 2, 3)'),
      style('<b style="{{a}}">x</b>', 'color: red; width: 5px'),
    ];
  },
  async 'a size stays one value of a style'() {
    const more = '1px; position: fixed; background: url(/elsewhere)';
    const fixed: string[] = [];
    for (const markup of [
      '<pm-carousel gap="…"><p>1</p></pm-carousel>', '<pm-collapsible preview-size="…">x</pm-collapsible>', '<pm-image src="data:," ratio="…" fit="…"></pm-image>',
      '<pm-scheduler height="…"></pm-scheduler>', '<pm-signature height="…"></pm-signature>', '<pm-skeleton width="…" height="…"></pm-skeleton>',
      '<pm-virtual-list height="…"></pm-virtual-list>', '<pm-transfer height="…"></pm-transfer>', '<pm-table max-height="…"></pm-table>', '<pm-data-table max-height="…"></pm-data-table>', '<pm-skeleton height="2rem;"></pm-skeleton>',
    ]) {
      page.innerHTML = markup.replaceAll('…', more);
      const el = page.firstElementChild;
      if (el && 'columns' in el) el.columns = [{ key: 'a', label: 'A', width: more }];
      if (el && 'state' in el) el.state = { widths: { a: more } };
      for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      for (const part of [...page.querySelectorAll<HTMLElement>('*'), ...el?.shadowRoot?.querySelectorAll<HTMLElement>('*') ?? []]) if (/fixed|url\(/.test(part.getAttribute('style') ?? '')) fixed.push(`${markup} ${part.localName}`);
    }
    return [fixed, page.firstElementChild?.shadowRoot?.querySelector('span')?.style.blockSize];
  },
  async 'a table with many joined cells is read at once'() {
    const joined = `<table>${`<tr>${'<td colspan="1000" rowspan="1000">x</td>'.repeat(10)}</tr>`.repeat(100)}</table>`;
    return took(() => toMarkdown(joined)) < 2000;
  },
  async 'a long word is written as Markdown at once'() {
    return took(() => toMarkdown(`<p>${'a'.repeat(100_000)}</p>`)) < 1000;
  },
  async 'a form of an answer never leaves the page'() {
    const form = (action: string) => {
      page.replaceChildren(renderUi({ type: 'form', action, children: [{ type: 'input', name: 'city', label: 'City' }] }));
      return page.querySelector('form');
    };
    const none = form('');
    const event = new SubmitEvent('submit', { bubbles: true, cancelable: true });
    form('send')?.dispatchEvent(event);
    return [none, event.defaultPrevented];
  },
  async 'a form sends its fields under any name'() {
    const out: string[] = [];
    for (const name of ['city', 'elements', 'action', 'submit', 'noValidate', '__proto__', 'constructor']) {
      page.innerHTML = `<pm-form><form><input name="${name}" aria-label="A" value="1"><button>Send</button></form></pm-form>`;
      const form = page.getElementsByTagName('form')[0];
      const event = new SubmitEvent('submit', { bubbles: true, cancelable: true });
      page.querySelector('pm-form')?.addEventListener('pm-submit', ({ detail }) => { out.push(`${name} ${Object.getOwnPropertyDescriptor(detail.values, name)?.value}`); });
      if (form) EventTarget.prototype.dispatchEvent.call(form, event);
      if (!event.defaultPrevented) out.push(`${name} left the page`);
    }
    return out;
  },
  async 'deeply nested HTML is read at once'() {
    const text = savedForm('<div>'.repeat(20_000) + 'x');
    return [text, took(() => savedForm('<table><tr><td>'.repeat(10_000) + 'x')) < 4000];
  },
  async 'a day with many events at one time is laid out at once'() {
    const events = Array.from({ length: 3000 }, (_, id) => ({ id: String(id), title: 'A', start: '2026-12-27T10:00', end: '2026-12-27T11:00' }));
    let placed: ReturnType<typeof layoutDay> = [];
    const quick = took(() => { placed = layoutDay(events, new Date(2026, 11, 27), 0, 24); }) < 1500;
    return [new Set(placed.map((p) => p.column)).size, placed[0]?.columns, quick];
  },
  async 'what is dropped after a drag that ended with its text follows the rules of a paste'() {
    const out: unknown[] = [];
    for (const tag of ['pm-editor', 'pm-block-editor'] as const) {
      const editor = document.createElement(tag);
      editor.value = '<p>one</p>';
      page.replaceChildren(editor);
      const area = () => editor.querySelector('[contenteditable="true"] p');
      while (!area()) await new Promise(requestAnimationFrame);
      area()?.firstChild?.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: new DataTransfer() }));
      editor.value = '<p>two</p>';
      while (area()?.textContent !== 'two') await new Promise(requestAnimationFrame);
      for (const [type, text] of [['text/html', '<b>x</b>'], ['text/uri-list', 'https://elsewhere.test/']] as const) {
        const dataTransfer = new DataTransfer();
        dataTransfer.setData(type, text);
        const drop = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer });
        area()?.dispatchEvent(drop);
        out.push(drop.defaultPrevented);
      }
    }
    return out;
  },
};
