import type { Refresh } from './messages';
import { shared } from './shared';
import { parentScope } from './locale';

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
      const slot = node.assignedSlot;
      (slot ?? node.parentElement?.shadowRoot)?.addEventListener('slotchange', () => {
        if (slot === node.assignedSlot) return;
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

// Lit draws siblings one after another. Resolve their inherited defaults together,
// before reflection or shadow DOM writes invalidate the next computed style.
export function flushTheme(group?: Set<Refresh>) {
  if (group?.size) Array.from(group, (read) => read()).forEach((apply) => apply?.());
}

const scopes = shared('languageScopes', () => new WeakMap<Node, Set<Refresh>>());
export const refreshLanguage = (node: Node) => scopes.get(node)?.forEach((refresh) => refresh(true));
const observers = new WeakMap<Document, MutationObserver>();
const isSheet = (node: EventTarget | null) => node instanceof Element && node.matches('style,link[rel~=stylesheet i]');

export function watchTheme(el: Element, refresh: Refresh) {
  const doc = el.ownerDocument;
  let observer = observers.get(doc);
  if (!observer) {
    const refreshAll = () => flushTheme(scopes.get(doc.documentElement));
    observer = new MutationObserver((records) => {
      const pending = new Set<Refresh>();
      let all = false;
      for (const r of records) {
        // Reapplying the current locale must not redraw every descendant.
        if (r.attributeName === 'lang' || r.attributeName === 'dir') {
          if (r.target instanceof Element && r.target.getAttribute(r.attributeName) !== r.oldValue) refreshLanguage(r.target);
        } else if (r.type === 'attributes') scopes.get(r.target)?.forEach((fn) => pending.add(fn));
        // A script preload in the head must not read every mounted component's computed style.
        else if ([r.target, r.target.parentNode, ...r.addedNodes, ...r.removedNodes].some(isSheet)) all = true;
      }
      if (all) refreshAll(); else flushTheme(pending);
    });
    observers.set(doc, observer);
    observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
    doc.addEventListener('load', (e) => {
      if (isSheet(e.target)) refreshAll();
    }, true);
  }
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
  }, () => { refresh()?.(); refresh(true); });
}

// Light DOM controls keep their nodes when the locale changes (selection and focus can be in them).
export function watchLanguage(el: Element, update: VoidFunction): VoidFunction {
  return watchTheme(el, (changed) => {
    if (changed) update();
    return undefined;
  });
}
