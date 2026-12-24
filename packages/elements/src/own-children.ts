/** The attribute that holds an element back until the page's framework has taken over its markup. Lit uses it too. */
const WAIT = 'defer-hydration';
/** How long a page that is loaded has to take the attribute away, from when the element is in view (ms). */
const PATIENCE = 3000;

/** What the browser calls on an element. */
export interface Reactions {
  connectedCallback?(): void;
  disconnectedCallback?(): void;
  attributeChangedCallback?(name: string, old: string | null, value: string | null): void;
}

/**
 * For an element that writes into its own children: the text editors, an AI answer, a marquee's copies. On a page from
 * a server the application's framework looks for those children as the server wrote them, and gives the page up when
 * they are not there. So the element does nothing yet while its tag has `defer-hydration`. The wrapper components
 * write it, and take it away as soon as they are in the page. Call this before the element is defined.
 */
export function writesChildren(ctor: typeof HTMLElement & { observedAttributes?: readonly string[] | undefined }): void {
  const observed = [...(ctor.observedAttributes ?? []), WAIT];
  Object.defineProperty(ctor, 'observedAttributes', { configurable: true, get: () => observed });
  const proto: HTMLElement & Reactions = ctor.prototype;
  const { connectedCallback, disconnectedCallback, attributeChangedCallback } = proto;
  const started = new WeakSet<HTMLElement>();
  proto.connectedCallback = function () {
    if (this.hasAttribute(WAIT)) { startAlone(this); return; }
    started.add(this);
    connectedCallback?.call(this);
  };
  proto.disconnectedCallback = function () { if (started.delete(this)) disconnectedCallback?.call(this); };
  proto.attributeChangedCallback = function (name, old, value) {
    if (name !== WAIT) attributeChangedCallback?.call(this, name, old, value);
    else if (value === null && this.isConnected && !started.has(this)) this.connectedCallback?.();
  };
}

/** A page that is never hydrated leaves the attribute where it is. What hydrates once it is seen has its time first. */
function startAlone(el: HTMLElement) {
  const seen = new IntersectionObserver((entries) => {
    const waits = el.hasAttribute(WAIT);
    if (waits && !entries.some((entry) => entry.isIntersecting)) return;
    seen.disconnect();
    const start = () => setTimeout(() => el.removeAttribute(WAIT), PATIENCE);
    if (waits && document.readyState === 'complete') start();
    else if (waits) addEventListener('load', start, { once: true });
  });
  seen.observe(el);
}

/**
 * Show parts of its own in the place of the children an element was given (the text editors: the children are the first
 * text). The application's framework goes on to look for those children in the element, to change or to take them away.
 * It finds them where they are now, out of the page: what it does there changes nothing a person has written since.
 * Anything else that is in the element is handled as in any element: a library that compares two pages, or an extension
 * of the browser, works with the children it sees.
 */
export function inPlaceOfChildren(el: HTMLElement, ...own: Node[]): void {
  const given = document.createDocumentFragment();
  given.append(...el.childNodes);
  el.append(...own);
  const { insertBefore, removeChild, replaceChild } = el;
  const shown = (child: Node | null) => child?.parentNode === el;
  el.appendChild = (node) => given.appendChild(node);
  el.insertBefore = (node, next) => { insertBefore.call(shown(next) ? el : given, node, next); return node; };
  el.removeChild = (node) => { removeChild.call(shown(node) ? el : given, node); return node; };
  el.replaceChild = (node, old) => { replaceChild.call(shown(old) ? el : given, node, old); return old; };
  // React writes a text that stands alone in an element like this.
  Object.defineProperty(el, 'textContent', { configurable: true, get: () => own.map((node) => node.textContent).join(''), set: (text: string | null) => { given.textContent = text; } });
}
