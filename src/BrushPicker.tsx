import { useRef, useState } from "react";
import { TIPS, type TipId } from "./brushes";
import { Beside } from "./Beside";
import { COPY } from "./copy";
import { ChevronDownIcon } from "./icons";

/** Mini S-curve stroke preview showing each brush's character right next to its name. */
function StrokePreview({ tip }: { tip: TipId }) {
  const id = `bp-${tip}`;
  if (tip === "powder" || tip === "airbrush") {
    const blur = tip === "powder" ? 2.6 : 1.8;
    const width = tip === "powder" ? 7 : 5.5;
    return (
      <svg className="brushline" viewBox="0 0 56 16" aria-hidden="true">
        <defs><filter id={id} x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation={blur} /></filter></defs>
        <path d="M5 10 C18 3, 34 13, 51 6" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" opacity={tip === "powder" ? 0.72 : 0.85} filter={`url(#${id})`} />
      </svg>
    );
  }
  if (tip === "smudge") {
    return (
      <svg className="brushline" viewBox="0 0 56 16" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-g`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.95" />
            <stop offset="60%" stopColor="currentColor" stopOpacity="0.45" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <filter id={id} x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="1.5" /></filter>
        </defs>
        <path d="M5 9 C19 4, 34 12, 51 7" fill="none" stroke={`url(#${id}-g)`} strokeWidth="6" strokeLinecap="round" filter={`url(#${id})`} />
      </svg>
    );
  }
  if (tip === "softPaint") {
    return (
      <svg className="brushline" viewBox="0 0 56 16" aria-hidden="true">
        <defs><filter id={id} x="-15%" y="-40%" width="130%" height="180%"><feGaussianBlur stdDeviation="0.9" /></filter></defs>
        <path d="M5 10 C18 4, 34 12, 51 6" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" opacity="0.9" filter={`url(#${id})`} />
      </svg>
    );
  }
  if (tip === "ink" || tip === "liner") {
    const d = tip === "liner"
      ? "M5 10 C18 6, 34 11, 51 7 C34 12.2, 18 7.5, 5 10 Z"
      : "M5 10 C18 3.5, 34 12, 51 6 C34 13.8, 18 6.8, 5 10 Z";
    return (
      <svg className="brushline" viewBox="0 0 56 16" aria-hidden="true">
        <path d={d} fill="currentColor" />
      </svg>
    );
  }
  if (tip === "solid") {
    return (
      <svg className="brushline" viewBox="0 0 56 16" aria-hidden="true">
        <path d="M6 10 C18 4, 34 12, 50 6" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
      </svg>
    );
  }
  // Textured dry media: pencil, charcoal, chalk
  const w = tip === "pencil" ? 1.6 : tip === "charcoal" ? 3.8 : 4.6;
  const dash = tip === "pencil" ? "2 0.8 5 0.6" : tip === "charcoal" ? "3 1.1 2 0.9" : "2.5 1.4 4 1.2";
  return (
    <svg className="brushline" viewBox="0 0 56 16" aria-hidden="true">
      <path d="M5 10 C18 4, 34 12, 51 6" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeDasharray={dash} opacity="0.88" />
    </svg>
  );
}

/** Brush dropdown where every brush shows its name alongside a mini stroke preview. */
export function BrushPicker({ value, onChange }: { value: TipId; onChange: (tip: TipId) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className="small brushbtn" aria-label={COPY.brushKind} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="brushname">{COPY.brushKinds[value]}</span>
        <StrokePreview tip={value} />
        <ChevronDownIcon />
      </button>
      {open && (
        <Beside button={btn} label={COPY.brushKind}>
          <div className="brushlist" role="listbox" aria-label={COPY.brushKind}>
            {(Object.keys(TIPS) as TipId[]).map((id) => (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={id === value}
                className={`brushopt${id === value ? " on" : ""}`}
                onClick={() => { onChange(id); setOpen(false); }}
              >
                <span>{COPY.brushKinds[id]}</span>
                <StrokePreview tip={id} />
              </button>
            ))}
          </div>
        </Beside>
      )}
    </>
  );
}
