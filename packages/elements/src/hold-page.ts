/** What the clear layer of `holdPage()` keeps from the page. A finger is held by `touch-action`: cancelling its events would take the tap away too. */
const PRESSES = ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'click', 'auxclick', 'dblclick', 'contextmenu', 'wheel'];

/**
 * Hold the page behind an open popover that dims it (a sheet at the bottom, a drawer at a side), as a modal dialog does:
 * a press beside the popover calls `close` and reaches nothing on the page, and a finger or the wheel there does not
 * scroll it. The browser lets every press through a popover's own backdrop, so a clear layer beside the popover takes
 * them. It is a part of the popover: a dialog around that does not make it inert, and the browser does not count the
 * press as one outside. Returns what lets the page go; call it when the popover closes.
 */
export function holdPage(popover: HTMLElement, close: () => void): () => void {
  const layer = document.createElement('div');
  layer.popover = 'manual';
  layer.ariaHidden = 'true';
  layer.style.cssText = 'all: unset; position: fixed; touch-action: pinch-zoom';
  // A finger that was down before the popover opened (a long press) lifts over the layer: that is no press on it.
  let pressed = false;
  for (const type of PRESSES) {
    layer.addEventListener(type, (e) => {
      e.stopPropagation();
      // The focus stays, no menu of the browser opens. Ctrl and the wheel still zoom.
      if (!type.startsWith('touch') && !(e instanceof WheelEvent && e.ctrlKey)) e.preventDefault();
      if (type === 'pointerdown') pressed = true;
      if (type === 'click' && pressed) close();
    }, { passive: false });
  }
  // The room that is left: above a sheet, at the side of a drawer. Not cut out of a layer over all of it: the browser
  // would no longer scroll the popover then.
  const fit = () => {
    const { offsetTop: top, offsetLeft: left, offsetWidth: width } = popover;
    layer.style.inset = top ? `0 0 calc(100% - ${top}px)` : left ? `0 calc(100% - ${left}px) 0 0` : `0 0 0 ${width}px`;
  };
  popover.append(layer);
  layer.showPopover();
  // Also called once at the start.
  const size = new ResizeObserver(fit);
  size.observe(popover);
  fit();
  return () => { size.disconnect(); layer.remove(); };
}
