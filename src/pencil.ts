/**
 * An Apple Pencil dragged near a text box starts handwriting (Scribble) and takes the drag away, unless the page takes it
 * first. A slider then no longer moves by itself, so it is moved here. Text boxes and lists that scroll are left alone.
 */
type PencilTouch = Touch & { touchType?: string };
const DRAGGED = "canvas.painting, .stage, .sideedge, .rampband, .markbuttons, .grip, .swatches.movable, .colourfield, .colourslide";

export function keepPencilDragging(): () => void {
  let held: { slider: HTMLInputElement; x: number; from: number } | undefined;
  const start = () => { held = undefined; };
  const move = (e: TouchEvent) => {
    const touch = e.changedTouches[0] as PencilTouch | undefined, on = e.target;
    if (touch?.touchType !== "stylus" || !(on instanceof Element) || !e.cancelable) return;
    if (on instanceof HTMLInputElement && on.type === "range") {
      e.preventDefault();
      if (on.disabled) return;
      if (held?.slider !== on) held = { slider: on, x: touch.clientX, from: Number(on.value) };
      const min = Number(on.min || 0), max = Number(on.max || 100);
      const to = Math.min(max, Math.max(min, held.from + ((touch.clientX - held.x) / Math.max(1, on.clientWidth)) * (max - min))), was = on.value;
      // React only hears of a value set the browser's own way.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(on, String(to));
      if (on.value !== was) on.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (!on.closest("input, textarea, select, .guidepanel") && on.closest(DRAGGED)) e.preventDefault();
  };
  document.addEventListener("touchstart", start, { passive: true });
  document.addEventListener("touchmove", move, { passive: false });
  return () => { document.removeEventListener("touchstart", start); document.removeEventListener("touchmove", move); };
}

/** Safari on an iPad zooms the whole page when two fingers land outside the canvas, whatever the page asks for. */
export function keepPageStill(): () => void {
  const stop = (e: Event) => e.preventDefault(), kinds = ["gesturestart", "gesturechange"];
  for (const kind of kinds) document.addEventListener(kind, stop, { passive: false });
  return () => { for (const kind of kinds) document.removeEventListener(kind, stop); };
}
