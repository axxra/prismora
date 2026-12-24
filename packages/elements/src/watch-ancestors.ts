import { afterTask, together } from './look';
import type { Refresh } from './messages';
import { shared } from './shared';
import { builtIn, parentScope } from './locale';

/** Follow the inheritance path through slots and shadow hosts, including live slot changes. */
export function watchAncestors(el: Element, visit: (node: Element) => void, clear: VoidFunction, update: VoidFunction) {
  let slots: AbortController | undefined;
  const stop = () => {
    clear();
    slots?.abort();
    slots = undefined;
  };
  const connect = () => {
    for (let next: Element | null = el; next;) {
      const node: Element = next;
      visit(node);
      // A slot can change without a disconnect. Watch the shadow root until assignment.
      const slot = builtIn(node, 'assignedSlot');
      const parent = builtIn(node, 'parentElement');
      (slot ?? (parent && builtIn(parent, 'shadowRoot')))?.addEventListener('slotchange', () => {
        if (slot === builtIn(node, 'assignedSlot')) return;
        stop();
        connect();
        update();
      }, { signal: (slots ??= new AbortController()).signal });
      next = parentScope(node);
    }
  };
  connect();
  return stop;
}

const scopes = shared('languageScopes', () => new WeakMap<Node, Set<Refresh>>());
export const refreshLanguage = (node: Node) => scopes.get(node)?.forEach((refresh) => refresh(true));
const observers = new WeakMap<Document, MutationObserver>();
const isSheet = (node: EventTarget | null) => node instanceof Element && node.matches('style,link[rel~=stylesheet i]');
/** The type of the record tells it: a form has its fields as properties, so one with a field called `nodeType` would not. */
const ofAttribute = (r: MutationRecord): r is MutationRecord & { target: Element; attributeName: string } => r.type === 'attributes';

/** Follows the styles of a document for all its elements. It is given none of them: its listeners would hold that one for good. */
function follow(doc: Document): MutationObserver {
  const observer = new MutationObserver((records) => {
    const now = new Set<Refresh>();
    const later = new Set<Refresh>();
    const ask = (node: Node, looks: Set<Refresh>) => scopes.get(node)?.forEach((look) => looks.add(look));
    for (const r of records) {
      if (ofAttribute(r)) {
        const { target, attributeName } = r;
        const value = builtIn(target, 'getAttribute').call(target, attributeName);
        // Writing the current locale, class or style again changes nothing.
        if (value === r.oldValue) continue;
        // A script can write an inline style in every frame. Defaults that it names are read now. From any other custom
        // property a default can be worked out: that is read with the next frame, before it is painted.
        const has = (text: string) => attributeName !== 'style' || (r.oldValue + ' ' + value).includes(text);
        if (attributeName === 'lang' || attributeName === 'dir') refreshLanguage(target);
        else if (has('--pm-default-')) ask(target, now);
        else if (has('--')) ask(target, later);
      // A script preload in the head must not read every mounted component's computed style.
      } else if ([r.target, r.target.parentNode, ...r.addedNodes, ...r.removedNodes].some(isSheet)) ask(doc.documentElement, now);
    }
    together(now);
    if (later.size) requestAnimationFrame(() => later.forEach(afterTask));
  });
  observers.set(doc, observer);
  observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
  doc.addEventListener('load', (e) => {
    if (isSheet(e.target)) together(scopes.get(doc.documentElement) ?? []);
  }, true);
  return observer;
}

export function watchTheme(el: Element, refresh: Refresh) {
  const doc = el.ownerDocument;
  const observer = observers.get(doc) ?? follow(doc);
  const groups: Set<Refresh>[] = [];
  return watchAncestors(el, (node) => {
    let group = scopes.get(node);
    if (!group) {
      scopes.set(node, group = new Set());
      observer.observe(node, { attributeOldValue: true, attributeFilter: ['class', 'style', 'data-theme', 'data-mode', 'lang', 'dir'] });
    }
    groups.push(group.add(refresh));
  }, () => {
    for (const group of groups) group.delete(refresh);
    groups.length = 0;
  }, () => { afterTask(refresh); refresh(true); });
}

// Light DOM controls keep their nodes when the locale changes (selection and focus can be in them).
export function watchLanguage(el: Element, update: VoidFunction): VoidFunction {
  return watchTheme(el, (changed) => {
    if (changed) update();
    return undefined;
  });
}
