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
