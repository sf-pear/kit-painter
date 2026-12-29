import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** A small panel right beside the button that opened it, their bottom edges in line, kept whole inside the window. */
export function Beside({ button, label, children }: { button: RefObject<HTMLElement | null>; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current, at = button.current?.getBoundingClientRect();
      if (!el || !at) return;
      // Clear of the button's own column; on a narrow screen, where the column is the whole width, over it.
      const column = button.current!.closest("aside")?.getBoundingClientRect().right ?? at.right;
      el.style.left = `${Math.max(8, Math.min(column + 8, window.innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = `${Math.max(8, Math.min(at.bottom, window.innerHeight - 8) - el.offsetHeight)}px`;
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(box.current!);
    window.addEventListener("resize", place);
    return () => { size.disconnect(); window.removeEventListener("resize", place); };
  }, [button]);
  return <div className="beside" role="dialog" aria-label={label} ref={box}>{children}</div>;
}
