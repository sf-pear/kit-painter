import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDownIcon } from "./icons";

/** A button in the header and the menu it opens, kept whole inside the window. */
export function HeaderMenu({ icon, label, title, className = "", disabled, up, open, setOpen, children }: {
  icon?: ReactNode;
  label: string;
  title: string;
  className?: string;
  disabled?: boolean;
  /** Opens above the button: for one low on the screen. */
  up?: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = box.current, at = wrap.current?.getBoundingClientRect();
      if (!el || !at) return;
      el.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - el.offsetWidth - 8)) - at.left}px`;
      el.style.maxHeight = `${(up ? at.top : window.innerHeight - at.bottom) - 14}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, up]);
  const arrows = (e: KeyboardEvent) => {
    if (!open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const all = [...(box.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[e.key === "ArrowDown" ? (at + 1) % all.length : (at <= 0 ? all.length : at) - 1]?.focus();
  };
  return (
    <div className="menuwrap" ref={wrap} onKeyDown={arrows}>
      <button className={`small withicon menubutton ${className}`} aria-haspopup="menu" aria-expanded={open} title={title} disabled={disabled} onClick={() => setOpen(!open)}>
        {icon}<span>{label}</span><ChevronDownIcon />
      </button>
      {open && (
        <>
          <div className="veil clear" onPointerDown={() => setOpen(false)} />
          <div className={`menu${up ? " up" : ""}`} role="menu" aria-label={title} ref={box}>{children}</div>
        </>
      )}
    </div>
  );
}

/** One thing to do in a header menu: closes it, then does it. */
export function MenuItem({ label, about, close, act }: { label: string; about?: string; close: () => void; act: () => void }) {
  return <button className="menuitem" role="menuitem" onClick={() => { close(); act(); }}><span>{label}</span>{about && <span className="status">{about}</span>}</button>;
}
