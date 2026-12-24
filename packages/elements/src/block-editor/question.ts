import { focused } from '../focused';
import type { MessageKey } from '../messages';
import type { Say } from './menu';
import { make } from './nodes';
import { openPopup, type Place } from './popup';

export interface Ask {
  label: MessageKey;
  placeholder: string;
  value: string;
  at: DOMRect;
  /** Offer to take the value away. */
  remove?: boolean | undefined;
  /** What is wrong with an answer, or nothing. The question stays open until it is right. */
  check?: ((answer: string) => MessageKey | '') | undefined;
  /** The answer; empty when there should be none any more. */
  done: (answer: string) => void;
}

/** A small question beside something in the text: the address of a link or a video, what a picture shows. */
export class Question {
  #popup: HTMLElement;
  #place: Place;
  #say: Say;
  /** Gives the focus back to the text. */
  #back: VoidFunction;
  #hide: VoidFunction | undefined;
  #name: VoidFunction | undefined;

  constructor(popup: HTMLElement, place: Place, say: Say, back: VoidFunction) { this.#popup = popup; this.#place = place; this.#say = say; this.#back = back; }

  open(ask: Ask) {
    this.close();
    // Asked from a tool with the keyboard: Escape gives the focus back to the tool.
    const from = focused()?.closest<HTMLElement>('button');
    const id = `${this.#popup.id}-field`;
    const button = (type: 'submit' | 'button', attributes: Record<string, string> = {}) => make('button', 'pm-button', { type, 'data-size': 'sm', ...attributes });
    const label = make('label', 'pm-label', { for: id });
    const input = make('input', 'pm-input', { 'data-size': 'sm', id, 'aria-describedby': `${id}-error`, autocomplete: 'off', spellcheck: 'false' });
    const error = make('span', 'pm-error', { id: `${id}-error`, role: 'alert', hidden: '' });
    const form = make('form', 'pm-be-ask-form', {}, label, make('div', 'pm-be-ask-row', {}, input, button('submit'),
      ...(ask.remove ? [button('button', { 'data-variant': 'soft', 'data-tone': 'danger', 'data-remove': '' })] : []),
      button('button', { 'data-variant': 'ghost', 'data-tone': 'neutral', 'data-cancel': '' })), error);
    let problem: MessageKey | '' = '';
    const name = () => {
      label.textContent = this.#say(ask.label);
      this.#popup.setAttribute('aria-label', label.textContent);
      input.placeholder = ask.placeholder;
      for (const button of form.querySelectorAll('button')) button.textContent = this.#say(button.type === 'submit' ? 'Apply' : button.hasAttribute('data-remove') ? 'Remove' : 'Cancel');
      error.hidden = !problem;
      error.textContent = problem && this.#say(problem);
      input.setAttribute('aria-invalid', String(!!problem));
    };
    // The focus goes back before the question is hidden: a hidden element loses it to the page.
    const answer = (value: string) => { this.#back(); this.close(); ask.done(value); };
    const cancel = () => { if (from) from.focus({ preventScroll: true }); else this.#back(); this.close(); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      // The form around the editor is the app's: it is not the one that was sent.
      e.stopPropagation();
      const value = input.value.trim();
      // Nothing was changed, so nothing is to do.
      if (value === ask.value) { this.#back(); this.close(); return; }
      problem = value ? ask.check?.(value) ?? '' : '';
      if (problem) name(); else answer(value);
    });
    form.querySelector('[data-remove]')?.addEventListener('click', () => answer(''));
    form.querySelector('[data-cancel]')?.addEventListener('click', cancel);
    form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } });
    input.value = ask.value;
    this.#name = name;
    name();
    this.#popup.replaceChildren(form);
    // A press outside the question dismisses it, as Escape does.
    this.#hide = openPopup(this.#popup, this.#place, ask.at, () => this.close());
    input.focus();
  }
  close() { this.#hide?.(); this.#hide = undefined; this.#name = undefined; }
  /** The language of the page changed. */
  localize() { this.#name?.(); }
}
