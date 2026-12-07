/**
 * A box that may scroll (a wide table, long text) is reachable by keyboard while, and only while, it does: in the tab
 * order when its content is larger than it, out of it when everything fits. As an attachment:
 * `<div class="pm-scroll-x" role="group" aria-label="…" {@attach scrollable}>`.
 */
export function scrollable(el: HTMLElement): () => void {
  const fit = () => {
    const scrolls = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (scrolls) el.tabIndex = 0;
    else el.removeAttribute('tabindex');
  };
  const ro = new ResizeObserver(fit);
  ro.observe(el);
  for (const child of el.children) ro.observe(child);
  fit();
  return () => ro.disconnect();
}
