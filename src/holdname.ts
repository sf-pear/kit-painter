/**
 * What a button with only an icon is called: a mouse resting on it is told by its `title`, a finger or a pen holding it
 * still is told here. Letting go then doesn't press it. No React.
 */
const HOLD_MS = 500, SLIP = 8;

export function nameOnHold(): () => void {
  let wait = 0, held: { id: number; x: number; y: number } | undefined, label: HTMLElement | undefined;
  const gone = () => { clearTimeout(wait); held = undefined; label?.remove(); label = undefined; };
  const show = (on: HTMLElement) => {
    if (!on.isConnected) return;
    label = document.createElement("div");
    label.className = "holdname";
    label.setAttribute("aria-hidden", "true");
    label.textContent = on.title;
    document.body.append(label);
    const r = on.getBoundingClientRect(), w = label.offsetWidth, h = label.offsetHeight;
    label.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))}px`;
    // Above, where the finger doesn't cover it.
    label.style.top = `${r.top - h - 10 >= 4 ? r.top - h - 10 : r.bottom + 10}px`;
  };
  const down = (e: PointerEvent) => {
    gone();
    const on = e.pointerType !== "mouse" && e.isPrimary && (e.target as Element).closest<HTMLElement>("button[title], [role=img][title]");
    if (!on || !on.title) return;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY };
    wait = window.setTimeout(() => show(on), HOLD_MS);
  };
  const move = (e: PointerEvent) => { if (held?.id === e.pointerId && Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLIP) gone(); };
  const up = (e: PointerEvent) => {
    if (held?.id !== e.pointerId) return;
    if (label) {
      const stop = (c: Event) => { c.preventDefault(); c.stopPropagation(); };
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", stop, true), 60);
    }
    gone();
  };
  const all = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: gone, contextmenu: gone } as Record<string, (e: never) => void>;
  for (const [kind, to] of Object.entries(all)) window.addEventListener(kind, to as EventListener, true);
  return () => { gone(); for (const [kind, to] of Object.entries(all)) window.removeEventListener(kind, to as EventListener, true); };
}
