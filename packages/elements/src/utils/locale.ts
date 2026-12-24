import { elementLocale, localeOf, parentScope } from '../locale';
import { language, type MessageKey, type Messages } from '../messages';
import { shared } from '../shared';
import { watchLanguage, refreshLanguage } from '../watch-ancestors';

export type { MessageKey, Messages } from '../messages';

/** A language tag, or '*' for a fallback in this scope. */
export type MessageCatalogs = Readonly<Record<string, Messages>>;
type Catalog = Map<string, Messages>;

const registry = shared('messageProviders', () => ({ providers: new WeakMap<Element, Set<Catalog>>(), active: 0 }));
const { providers } = registry;
const slots = (text: string) => text.match(/\{\w+\}/g)?.sort().join() ?? '';

function catalog(values: MessageCatalogs): Catalog {
  const result: Catalog = new Map();
  for (const [tag, entries] of Object.entries(values)) {
    const code = tag === '*' ? tag : localeOf(tag);
    if (!code) throw new RangeError(`Invalid language tag: ${tag}`);
    if (result.has(code)) throw new RangeError(`Duplicate language tag: ${tag}`);
    for (const [key, value] of Object.entries(entries)) {
      if (typeof value !== 'string' || !value.trim() || slots(key) !== slots(value)) throw new TypeError(`Invalid ${code} message: ${key}`);
    }
    // Until 0.18: a pack from before "Nothing here" says it in the words it has.
    const before = entries['Nothing to show'] ?? entries['No results'];
    result.set(code, { ...(before && { 'Nothing here': before }), ...entries });
  }
  return result;
}

function lookup(el: Element, key: MessageKey): string | undefined {
  const tag = elementLocale(el, 'locale' in el && typeof el.locale === 'string' ? el.locale : el.getAttribute('locale'));
  // Walk the script before the bare language (zh-Hant-HK → zh-Hant → zh).
  const [base, next] = tag?.split('-') ?? [];
  const script = next?.length === 4 ? `${base}-${next}` : undefined;
  for (let scope: Element | null = el; scope; scope = parentScope(scope)) {
    const layers = providers.get(scope);
    if (!layers) continue;
    let text: string | undefined;
    for (const layer of layers) {
      text = (tag && layer.get(tag)?.[key]) ?? (script && layer.get(script)?.[key])
        ?? (base && layer.get(base)?.[key]) ?? layer.get('*')?.[key] ?? text;
    }
    if (text) return text;
  }
  return undefined;
}

/**
 * Supply component messages to a document, subtree or one element and return a cleanup function.
 * The closest scope wins. Register just the languages the page needs. A missing key falls back to
 * the next scope and finally the English text in the control.
 */
export function provideMessages(root: Document | Element, values: MessageCatalogs): VoidFunction {
  const node = 'documentElement' in root ? root.documentElement : root;
  const entries = catalog(values);
  const layers = providers.get(node) ?? new Set<Catalog>();
  providers.set(node, layers.add(entries));
  registry.active++;
  language.read = lookup;
  language.watch = watchLanguage;
  refreshLanguage(node);
  return () => {
    if (!layers.delete(entries)) return;
    if (!layers.size) providers.delete(node);
    if (--registry.active === 0) language.read = undefined;
    refreshLanguage(node);
  };
}
