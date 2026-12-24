/**
 * Taking over what a server drew.
 *
 * A server knows an element by its attributes alone: not its children, nor what is around it, nor the page's theme,
 * language and clock. Lit takes such markup as drawn from the values the element has now and never looks at it again,
 * so whatever differs would stay for good. Here a twin that knows as little as the server did takes the markup over,
 * each part is told what is really there, and the element then draws itself as on any page: only what differs changes,
 * and the nodes a visitor may be using stay.
 */
import { noChange, nothing, render } from 'lit';
import { PartType, type Part } from 'lit/directive.js';
import { getCommittedValue, setCommittedValue } from 'lit/directive-helpers.js';

/** The parts of a drawn template or list, whatever this build of Lit calls the field that holds them. */
const partsOf = (value: object): (Part | undefined)[] => (Array.isArray(value) ? value : Object.values(value).find(Array.isArray) ?? []);

/** Lit believes the values it was given: tell a part, and each part in it, what the markup says. Those of `kept` stay. */
function read(part: Part | undefined, kept: Element[]): void {
  if (part?.type === PartType.CHILD) {
    const value = getCommittedValue(part);
    if (typeof value === 'object' && value) { for (const inner of partsOf(value)) read(inner, kept); return; }
    const first = part.startNode?.nextSibling;
    // One text, nothing at all, or something else that has to go.
    setCommittedValue(part, first === part.endNode ? nothing : first instanceof Text && first.nextSibling === part.endNode ? first.data : undefined);
  } else if (part?.type === PartType.ATTRIBUTE) {
    // Several values in one attribute cannot be told apart again: it is written anew.
    setCommittedValue(part, part.strings ? Array(part.strings.length - 1).fill(part) : part.element.getAttribute(part.name) ?? nothing);
  } else if (part?.type === PartType.BOOLEAN_ATTRIBUTE && !kept.includes(part.element)) {
    setCommittedValue(part, part.element.hasAttribute(part.name));
  }
}

/** An element whose markup came from a server, until it is live. One that can be used without a script needs more: visitor.ts. */
export class Served {
  /** The element once more, with what a server knows of it. */
  readonly twin: Node;
  /** The element is as any other from here. */
  protected readonly done: VoidFunction;

  constructor(el: HTMLElement, _props: PropertyKey[], done: VoidFunction) {
    this.twin = el.cloneNode();
    this.done = done;
  }

  /**
   * Let `draw` (the twin's first update) take over the markup in `root`, all but the state of what is `kept`. Where it
   * cannot, because the server drew something else (another month, another list), the markup goes and the element
   * draws its own. `live` comes when it has, and listens.
   */
  takeOver(root: ShadowRoot, draw: VoidFunction, kept: Element[] = [], live: VoidFunction = this.done): void {
    try {
      draw();
      read(render(noChange, root), kept);
    } catch {
      root.replaceChildren(...root.querySelectorAll('style'));
    }
    queueMicrotask(() => {
      // The slots were filled while the page was parsed: nobody listened.
      for (const slot of root.querySelectorAll('slot')) if (slot.assignedNodes().length) slot.dispatchEvent(new Event('slotchange', { bubbles: true }));
      live();
    });
  }

  /** Keep an event until the application listens: false when it can go out now. */
  later(_type: string, _tell: VoidFunction): boolean { return false; }
  /** Before each update. */
  keep(): void {}
}
