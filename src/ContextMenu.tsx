import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRightIcon } from "./icons";
import { COPY } from "./copy";

/** One row of a right-click menu, or "-" for a line between groups. `rows`: it opens these in the menu's place. */
export type MenuRow = "-" | { name: string; hint?: string; /** Shown at its end. */ end?: ReactNode; on?: boolean; disabled?: boolean; danger?: boolean; pick: () => void } | { name: string; disabled?: boolean; rows: MenuRow[] };

/**
 * The menu a right-click (or a long press) opens where the pointer is: what can be done to the thing under it.
 * Closes on a pick, a press anywhere else, Escape, or when the window loses focus.
 */
export function ContextMenu({ x, y, wide, rows, close }: { x: number; y: number; /** At least as wide as the button it hangs from. */ wide?: number; rows: MenuRow[]; close: () => void }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [inside, setInside] = useState<{ name: string; rows: MenuRow[] }>();
  // Kept whole inside the window, whichever corner was pressed.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - r.width - 8))}px`;
    // No room under the pointer: the menu opens upward from it, so no row lands under the pointer by itself.
    el.style.top = `${Math.max(8, y + r.height + 8 > window.innerHeight ? y - r.height : y)}px`;
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [x, y, inside]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = [...(box.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
    };
  }, [close]);
  return (
    <div className="ctxmenu" role="menu" ref={box} style={{ left: x, top: y, minWidth: wide }} onContextMenu={(e) => e.preventDefault()}>
      {inside && <button className="menuitem back" aria-label={`${COPY.backTo}: ${inside.name}`} onClick={() => setInside(undefined)}><span><span className="tick turned"><ChevronRightIcon /></span>{inside.name}</span></button>}
      {inside && <hr />}
      {(inside?.rows ?? rows).map((r, i) => r === "-" ? <hr key={i} /> : "rows" in r ? (
        <button key={i} role="menuitem" aria-haspopup="menu" className="menuitem" disabled={r.disabled} onClick={() => setInside(r)}>
          <span><span className="tick" />{r.name}</span><span className="keyhint"><ChevronRightIcon /></span>
        </button>
      ) : (
        <button key={i} role={r.on === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={r.on} className={`menuitem${r.danger ? " risky" : ""}`} disabled={r.disabled} onClick={() => { close(); r.pick(); }}>
          <span><span className="tick">{r.on ? "✓" : ""}</span>{r.name}</span>{r.hint && <span className="keyhint">{r.hint}</span>}{r.end}
        </button>
      ))}
    </div>
  );
}
