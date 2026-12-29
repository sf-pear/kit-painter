import { useEffect, useRef, type PointerEvent } from "react";

/** How long a finger or pen rests before it counts as a hold, and how far it may drift: as in Pixel Forge. */
const HOLD_MS = 450;
const DRIFT = 8;

/** Press and hold for a finger or pen (a mouse has Alt-click). `swallow` is true once, for the click that ends a hold. */
export function useHold(onHold: (id: string) => void) {
  const timer = useRef(0), from = useRef<{ x: number; y: number }>(undefined), held = useRef(false);
  const latest = useRef(onHold);
  latest.current = onHold;
  const cancel = () => { clearTimeout(timer.current); from.current = undefined; };
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    bind: (id: string) => ({
      onPointerDown: (e: PointerEvent) => {
        held.current = false;
        if (e.pointerType === "mouse") return;
        from.current = { x: e.clientX, y: e.clientY };
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => { held.current = true; from.current = undefined; latest.current(id); }, HOLD_MS);
      },
      onPointerMove: (e: PointerEvent) => { if (from.current && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > DRIFT) cancel(); },
      onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel,
    }),
    swallow: () => { const was = held.current; held.current = false; return was; },
  };
}
