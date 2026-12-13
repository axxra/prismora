/**
 * AI answers as interface: a typed catalogue of components a model may use, what to give the model (prompt, JSON
 * Schema, tool), a check for what it wrote, and a renderer. `<pm-ai-response>` puts them together for a chat.
 *
 * The catalogue, prompt, schema and check have no DOM: use them on your server. See the "AI responses" guide.
 *
 * @example
 * // server
 * import { uiPrompt } from '@prismora/elements/ai';
 * const system = uiPrompt({ actions: [{ name: 'book', about: 'Book the chosen flight', params: '{ flight: string }' }] });
 * // browser
 * import '@prismora/elements/ai-response';
 * answer.value += chunk;                                  // while it streams
 * answer.addEventListener('pm-action', (e) => send(e.detail.text));
 */
export { TONES, UI_CATALOG, UI_TYPES, component, type UiAction, type UiComponent, type UiField, type UiFields, type UiKind, type UiNode, type UiTone, type UiType } from './catalog';
export { type UiCheck, type UiLimits, UI_LIMITS, checkUi, isOpen, safeUrl, uiOf } from './check';
export { type MdBlock, type MdInline, inlineText, parseInline, parseMarkdown } from './markdown';
export { type PartialJson, parsePartial } from './partial';
export { type UiActionDetail, type UiRenderOptions, renderBlock, renderMarkdown, renderUi, watchActions } from './render';
export { type UiPromptOptions, describeComponents, uiPrompt, uiSchema, uiTool } from './schema';
