import { isMac } from '../is-mac';
import type { MessageKey } from '../messages';
import { svg } from './icons';
import type { Say } from './menu';
import { make } from './nodes';

/** A tool of a toolbar. `toggle`: it is on or off. `menu`: it opens one. */
export interface Tool { cmd: string; label: MessageKey; icon: string; keys?: string; toggle?: boolean; menu?: boolean }

/** A row of tools with one tab stop: the arrow keys move along it (the toolbar pattern of ARIA). */
export class Tools {
  readonly #bar: HTMLElement;
  readonly #say: Say;
  readonly #tools = new Map<HTMLButtonElement, Tool>();

  constructor(bar: HTMLElement, groups: Tool[][], say: Say, run: (cmd: string, button: HTMLElement) => void) {
    this.#bar = bar;
    this.#say = say;
    for (const [i, group] of groups.entries()) {
      if (i) { const line = document.createElement('span'); line.className = 'pm-be-sep'; line.setAttribute('role', 'separator'); bar.append(line); }
      for (const tool of group) {
        const button = document.createElement('button');
        button.type = 'button';
        // Out of the form around the editor.
        button.setAttribute('form', '');
        button.className = `pm-be-tool${tool.cmd === 'type' ? ' pm-be-type' : ''}`;
        button.dataset['cmd'] = tool.cmd;
        if (tool.menu) { button.setAttribute('aria-haspopup', 'listbox'); button.setAttribute('aria-expanded', 'false'); }
        button.append(...(tool.cmd === 'type' ? [make('span', 'pm-be-type-label')] : []), svg(tool.icon));
        this.#tools.set(button, tool);
        bar.append(button);
      }
    }
    const pressed = (e: Event) => [...this.#tools.keys()].find((button) => e.target instanceof Node && button.contains(e.target));
    // The text keeps its selection, and the focus, while a tool is pressed with a pointer.
    bar.addEventListener('pointerdown', (e) => { if (pressed(e)) e.preventDefault(); });
    bar.addEventListener('click', (e) => { const button = pressed(e); if (button && !button.disabled) run(button.dataset['cmd'] ?? '', button); });
    this.localize();
  }

  localize() {
    const mod = isMac() ? '⌘' : 'Ctrl';
    for (const [button, { cmd, label, keys }] of this.#tools) {
      if (cmd === 'type') continue;
      const name = this.#say(label);
      button.title = keys ? `${name} (${keys.replace('Mod', mod)})` : name;
      button.setAttribute('aria-label', name);
    }
  }
  /** What the tools show: which are on, and which cannot be used here. */
  state(isOn: (cmd: string) => boolean, isOff: (cmd: string) => boolean) {
    for (const [button, { cmd, toggle }] of this.#tools) {
      button.disabled = isOff(cmd);
      if (toggle) button.setAttribute('aria-pressed', String(isOn(cmd)));
    }
    this.#stop(this.#usable.find((button) => button.tabIndex === 0) ?? this.#usable[0]);
  }
  get #usable() { return [...this.#tools.keys()].filter((button) => !button.disabled); }
  #stop(at: HTMLElement | undefined) { for (const button of this.#tools.keys()) button.tabIndex = button === at ? 0 : -1; }

  focus() { this.#usable.find((button) => button.tabIndex === 0)?.focus(); }
  /** A key on a tool. True when it moved along the bar, or opened the menu of the tool. */
  key(e: KeyboardEvent): boolean {
    const usable = this.#usable;
    const at = usable.findIndex((button) => button === e.target);
    const back = getComputedStyle(this.#bar).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? -1 : e.key === back ? at - 1 : /^Arrow(?:Left|Right)$/.test(e.key) ? at + 1 : undefined;
    if (at < 0) return false;
    if (to === undefined) {
      if (e.key !== 'ArrowDown' || !usable[at]?.hasAttribute('aria-haspopup')) return false;
      usable[at].click();
      return true;
    }
    const next = usable[(to + usable.length) % usable.length];
    this.#stop(next);
    next?.focus();
    return true;
  }
}
