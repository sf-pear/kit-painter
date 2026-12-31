import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** A small panel right beside the button that opened it, their bottom edges in line, or `below` it; kept whole inside the window. */
export function Beside({ button, below = false, label, children }: { button: RefObject<HTMLElement | null>; below?: boolean | undefined; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current, at = button.current?.getBoundingClientRect();
      if (!el || !at) return;
      if (below) {
        el.style.left = `${Math.max(8, Math.min(at.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 8))}px`;
        // No room under it: over it.
        const under = at.bottom + 6, over = at.top - el.offsetHeight - 6;
        el.style.top = `${Math.max(8, under + el.offsetHeight + 8 > window.innerHeight && over >= 8 ? over : Math.min(under, window.innerHeight - el.offsetHeight - 8))}px`;
        return;
      }
      // Clear of the button's own column; on a narrow screen, where the column is the whole width, over it.
      const column = button.current!.closest("aside")?.getBoundingClientRect();
      const left = column && column.left >= el.offsetWidth + 16 ? column.left - el.offsetWidth - 8 : (column?.right ?? at.right) + 8;
      el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${Math.max(8, Math.min(at.bottom, window.innerHeight - 8) - el.offsetHeight)}px`;
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(box.current!);
    window.addEventListener("resize", place);
    return () => { size.disconnect(); window.removeEventListener("resize", place); };
  }, [button, below]);
  return <div className="beside" role="dialog" aria-label={label} ref={box}>{children}</div>;
}
