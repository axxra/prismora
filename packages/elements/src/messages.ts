import { shared } from './shared';

/** English source phrases are keys so importing one control only includes that control's fallback text. */
export type MessageKey = keyof typeof import('./utils/ar').ar;
export type Messages = Partial<Record<MessageKey, string>>;
export type Refresh = (language?: true) => VoidFunction | undefined;

interface Language {
  watch?: (el: Element, update: VoidFunction) => VoidFunction;
  read?: ((el: Element, key: MessageKey) => string | undefined) | undefined;
}

// One registry per page, including when the application and an element use different bundles.
export const language = shared<Language>('language', () => ({}));

/** A complete phrase. Substitution is plain text, never HTML or a replacement pattern. */
export function msg(el: Element, key: MessageKey, values?: Record<string, string | number>): string {
  const text = language.read?.(el, key) ?? key;
  return values ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k])) : text;
}

/** A property or explicit attribute overrides the translated built-in label. */
export function defaultMessage(el: Element, attr: string, value: string, fallback: MessageKey): string {
  return value === fallback && !el.hasAttribute(attr) ? msg(el, fallback) : value;
}
