/**
 * A press while a view transition runs. The browser shows pictures of the page then and gives every press to the root
 * element, not to the button or link that is seen: it would do nothing. So a press ends the animation, and the click
 * goes to what is under the pointer. Nothing happens on import.
 */
let running: ViewTransition | undefined;
let down: PointerEvent | undefined;
let listening = false;

/** The innermost element at a place, also in the shadow root of an element. */
function under({ clientX: x, clientY: y }: MouseEvent): Element | null {
  let el = document.elementFromPoint(x, y);
  let inner = el?.shadowRoot?.elementFromPoint(x, y);
  while (inner && inner !== el) {
    el = inner;
    inner = el.shadowRoot?.elementFromPoint(x, y);
  }
  return el;
}

function onDown(e: PointerEvent): void {
  if (e.target !== document.documentElement) { down = undefined; return; }
  // The one a router started itself: not in every browser.
  const doc: Partial<Pick<Document, 'activeViewTransition'>> = document;
  const now = running ?? doc.activeViewTransition;
  down = now ? e : undefined;
  now?.skipTransition();
}

function onClick(e: MouseEvent): void {
  const root = document.documentElement;
  if (!down || !e.isTrusted || e.target !== root) return;
  const to = under(e);
  // Pressed on one thing and let go on another is no click.
  if (!to || to === root || to !== under(down)) return;
  // A framework that does the same for its own page changes does not give the click a second time.
  e.stopImmediatePropagation();
  to.closest<HTMLElement>('a,button,input,select,textarea,summary,[tabindex]')?.focus();
  to.dispatchEvent(new MouseEvent('click', e));
}

/** Let presses count while `transition` runs; without one, during the transitions that a router starts itself. */
export function pressesCount(transition?: ViewTransition): void {
  if (transition) {
    running = transition;
    const over = () => { if (running === transition) running = undefined; };
    transition.finished.then(over, over);
  }
  if (listening) return;
  listening = true;
  addEventListener('pointerdown', onDown, true);
  addEventListener('click', onClick, true);
}
