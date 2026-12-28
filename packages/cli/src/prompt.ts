/**
 * Small, dependency-free prompts.
 *
 * On a terminal: arrow keys (or j/k) to move, Enter to choose, Ctrl+C to cancel.
 * Piped input (tests, scripts, agents): one answer per line, where an empty line takes the default, a select accepts
 * the option's value, label or 1-based number, and a confirm accepts y/yes/n/no.
 */
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

export interface Choice<T extends string = string> { value: T; label: string; hint?: string | undefined }

export class PromptCancelled extends Error {
  constructor() { super('Cancelled.'); }
}

const ESC = '\x1b[';
const c = {
  dim: (s: string) => `${ESC}2m${s}${ESC}22m`,
  bold: (s: string) => `${ESC}1m${s}${ESC}22m`,
  accent: (s: string) => `${ESC}35m${s}${ESC}39m`,
  green: (s: string) => `${ESC}32m${s}${ESC}39m`,
};

export class Prompter {
  #lines: string[] = [];
  #waiting: ((line: string | undefined) => void)[] = [];
  #ended = false;
  #rl?: ReturnType<typeof createInterface>;
  readonly tty: boolean;
  readonly color: boolean;

  constructor(private input: Readable & { isTTY?: boolean; setRawMode?: (on: boolean) => void } = process.stdin,
              private output: Writable & { isTTY?: boolean } = process.stderr) {
    this.tty = !!input.isTTY && typeof input.setRawMode === 'function';
    this.color = !!output.isTTY && !process.env.NO_COLOR;
  }

  #paint(fn: (s: string) => string, s: string) { return this.color ? fn(s) : s; }
  #write(s: string) { this.output.write(s); }

  /** Next line of piped input (undefined at end of input). */
  #nextLine(): Promise<string | undefined> {
    if (!this.#rl) {
      this.#rl = createInterface({ input: this.input, terminal: false });
      this.#rl.on('line', (l) => { const w = this.#waiting.shift(); if (w) w(l); else this.#lines.push(l); });
      this.#rl.on('close', () => { this.#ended = true; for (const w of this.#waiting.splice(0)) w(undefined); });
    }
    if (this.#lines.length) return Promise.resolve(this.#lines.shift());
    if (this.#ended) return Promise.resolve(undefined);
    return new Promise((r) => this.#waiting.push(r));
  }

  close() { this.#rl?.close(); }

  intro(title: string) { this.#write(`\n${this.#paint(c.bold, title)}\n\n`); }
  note(text: string) { this.#write(`${this.#paint(c.dim, text)}\n`); }

  #answered(message: string, answer: string) {
    this.#write(`${this.#paint(c.green, '✔')} ${message} ${this.#paint(c.accent, answer)}\n`);
  }

  async text(message: string, opts: { default?: string; validate?: (v: string) => string | undefined } = {}): Promise<string> {
    for (;;) {
      const v = await this.#readText(message, opts.default);
      const err = opts.validate?.(v);
      if (!err) { this.#answered(message, v); return v; }
      this.#write(`  ${err}\n`);
      if (!this.tty && this.#ended) throw new Error(`${message} ${err}`);
    }
  }

  async #readText(message: string, def?: string): Promise<string> {
    const q = `? ${message}${def ? this.#paint(c.dim, ` (${def})`) : ''} `;
    if (this.tty) {
      const rl = createInterface({ input: this.input, output: this.output, terminal: true });
      return new Promise((resolve, reject) => {
        rl.on('SIGINT', () => { rl.close(); this.#write('\n'); reject(new PromptCancelled()); });
        rl.question(q, (a) => { rl.close(); this.#clearLine(); resolve(a.trim() || def || ''); });
      });
    }
    this.#write(q);
    const line = await this.#nextLine();
    this.#write('\n');
    return line?.trim() || def || '';
  }

  #clearLine() { if (this.tty) this.#write(`${ESC}1A${ESC}2K\r`); }

  async confirm(message: string, def = true): Promise<boolean> {
    const choices: Choice<'yes' | 'no'>[] = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];
    if (!this.tty) {
      for (;;) {
        this.#write(`? ${message} ${this.#paint(c.dim, def ? '(Y/n)' : '(y/N)')} `);
        const line = (await this.#nextLine())?.trim().toLowerCase();
        this.#write('\n');
        const v = !line ? def : ['y', 'yes', 'true', '1'].includes(line) ? true : ['n', 'no', 'false', '0'].includes(line) ? false : undefined;
        if (v !== undefined) { this.#answered(message, v ? 'yes' : 'no'); return v; }
        if (this.#ended) throw new Error(`${message}: answer yes or no`);
      }
    }
    return (await this.select(message, choices, def ? 'yes' : 'no')) === 'yes';
  }

  async select<T extends string>(message: string, choices: Choice<T>[], def?: T): Promise<T> {
    const start = Math.max(0, choices.findIndex((ch) => ch.value === def));
    const preset = choices[start];
    if (!preset) throw new Error(`${message}: there is nothing to choose from`);
    if (!this.tty) {
      this.#write(`? ${message}\n${choices.map((ch, i) => `  ${i + 1}. ${ch.label}${ch.hint ? this.#paint(c.dim, ` (${ch.hint})`) : ''}`).join('\n')}\n  ${this.#paint(c.dim, `answer (${preset.label})`)} `);
      for (;;) {
        const line = (await this.#nextLine())?.trim();
        this.#write('\n');
        const pick = !line ? preset
          : choices.find((ch) => ch.value === line || ch.label.toLowerCase() === line.toLowerCase()) ?? (/^\d+$/.test(line) ? choices[Number(line) - 1] : undefined);
        if (pick) { this.#answered(message, pick.label); return pick.value; }
        this.#write(`  Choose 1–${choices.length} or one of: ${choices.map((ch) => ch.value).join(', ')}\n`);
        if (this.#ended) throw new Error(`${message}: no valid answer`);
      }
    }
    return this.#arrowSelect(message, choices, start);
  }

  #arrowSelect<T extends string>(message: string, choices: Choice<T>[], start: number): Promise<T> {
    const input = this.input;
    let i = start;
    let drawn = 0;
    const draw = () => {
      if (drawn) this.#write(`${ESC}${drawn}A\r${ESC}0J`);
      const lines = [`? ${this.#paint(c.bold, message)} ${this.#paint(c.dim, '↑/↓ then Enter')}`,
        ...choices.map((ch, j) => j === i
          ? `${this.#paint(c.accent, '❯')} ${this.#paint(c.accent, ch.label)}${ch.hint ? this.#paint(c.dim, `  ${ch.hint}`) : ''}`
          : `  ${ch.label}${ch.hint ? this.#paint(c.dim, `  ${ch.hint}`) : ''}`)];
      this.#write(`${lines.join('\n')}\n`);
      drawn = lines.length;
    };
    return new Promise((resolve, reject) => {
      const done = (fn: () => void) => {
        input.off('data', onData);
        input.setRawMode?.(false);
        input.pause();
        this.#write(`${ESC}${drawn}A\r${ESC}0J${ESC}?25h`);
        fn();
      };
      // One read can hold several keys (fast typing, key repeat, paste): handle them in order.
      const onData = (buf: Buffer) => {
        let moved = false;
        for (const k of buf.toString().match(/\x1b\[[0-9;]*[A-Za-z~]|\x1bO[A-Z]|[\s\S]/g) ?? []) {
          if (k === '\u0003' || k === '\u001b') return done(() => reject(new PromptCancelled()));
          const at = choices[i];
          if (at && (k === '\r' || k === '\n')) return done(() => { this.#answered(message, at.label); resolve(at.value); });
          if (k === `${ESC}A` || k === '\x1bOA' || k === 'k') i = (i - 1 + choices.length) % choices.length;
          else if (k === `${ESC}B` || k === '\x1bOB' || k === 'j' || k === '\t') i = (i + 1) % choices.length;
          else if (/^[1-9]$/.test(k) && Number(k) <= choices.length) i = Number(k) - 1;
          else continue;
          moved = true;
        }
        if (moved) draw();
      };
      this.#write(`${ESC}?25l`);
      draw();
      input.setRawMode?.(true);
      input.resume();
      input.on('data', onData);
    });
  }
}
