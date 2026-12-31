import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

/** How far a press goes before it is a drag and no longer a tap, in pixels. */
const FAR = 6;

/**
 * Things in a row or a grid, put in another order by dragging one: it goes to the place it is held over.
 * The things are the elements with `data-move` in what `box` is given to. `place`: `drag` is the same during one drag.
 * `aim`: the place meant, where that isn't the nearest one (`near`), with the pointer at `y`.
 */
export function useReorder(ids: readonly string[], place: (id: string, to: number, drag: string) => void, aim?: (id: string, near: number, y: number) => number) {
  const box = useRef<HTMLDivElement>(null), now = useRef({ ids, place, aim });
  now.current = { ids, place, aim };
  const [dragging, setDragging] = useState<string>();
  const stop = useRef<() => void>(undefined), dragged = useRef(false);
  useEffect(() => () => stop.current?.(), []);
  const item = (id: string) => [...(box.current?.querySelectorAll<HTMLElement>("[data-move]") ?? [])].find((el) => el.dataset.move === id);
  /** The place whose middle is nearest. */
  const nearest = (x: number, y: number) => {
    let best = -1, least = Infinity;
    now.current.ids.forEach((id, i) => {
      const r = item(id)?.getBoundingClientRect(), far = r ? Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) : Infinity;
      if (far < least) { least = far; best = i; }
    });
    return best;
  };
  const down = (id: string) => (e: PointerEvent<HTMLElement>) => {
    if (e.button || !e.isPrimary) return;
    stop.current?.();
    dragged.current = false;
    const { pointerId, clientX, clientY } = e, drag = crypto.randomUUID();
    // Heard on the window: the element itself is moved about in the page while it is held.
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      if (!dragged.current && Math.hypot(m.clientX - clientX, m.clientY - clientY) < FAR) return;
      if (!dragged.current) { dragged.current = true; setDragging(id); }
      const near = nearest(m.clientX, m.clientY), to = now.current.aim?.(id, near, m.clientY) ?? near;
      if (to >= 0 && to !== now.current.ids.indexOf(id)) now.current.place(id, to, drag);
    };
    const end = (m: globalThis.PointerEvent) => { if (m.pointerId === pointerId) stop.current?.(); };
    stop.current = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
      stop.current = undefined;
      setDragging(undefined);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
  };
  /** What the thing to drag by listens to. `alt`: the arrow keys move it only with Alt held. */
  const handle = (id: string, alt = false) => ({
    onPointerDown: down(id),
    // A drag that ends on it is no tap.
    onClickCapture: (e: MouseEvent) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const by = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
      if (!by || e.altKey !== alt) return;
      e.preventDefault();
      const to = now.current.ids.indexOf(id) + by, on = e.currentTarget;
      if (to < 0 || to >= now.current.ids.length) return;
      now.current.place(id, to, crypto.randomUUID());
      requestAnimationFrame(() => on.focus());
    },
  });
  return { box, dragging, handle };
}
