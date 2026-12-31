import { useRef, useState } from "react";
import { TIPS, type TipId } from "./brushes";
import { Beside } from "./Beside";
import { BrushSample } from "./BrushStroke";
import { COPY } from "./copy";
import { ChevronDownIcon } from "./icons";

/** Brush dropdown where every brush shows its name beside a stroke of it. */
export function BrushPicker({ value, onChange }: { value: TipId; onChange: (tip: TipId) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className="small brushbtn" aria-label={COPY.brushKind} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="brushname">{COPY.brushKinds[value]}</span>
        <BrushSample tip={value} />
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
                <BrushSample tip={id} />
              </button>
            ))}
          </div>
        </Beside>
      )}
    </>
  );
}
