import { CloseButton } from "./CloseButton";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { COPY } from "./copy";

// Hue 0–360, saturation and value 0–1, to and from "#rrggbb".
function toHsv(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, max ? d / max : 0, max];
}
function toHex(h: number, s: number, v: number): string {
  const part = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${part(5)}${part(3)}${part(1)}`;
}
const within = (v: number) => Math.min(1, Math.max(0, v));

/**
 * A colour's picker: the classic kind. One field to tap or drag in (richer to the right, lighter to the top), then
 * hue, saturation and brightness as three sliders that move with it, and the colour's code. For a finger and a Pencil as much as a mouse. The app's own panel, placed by what opened
 * it (`by`) so it is always whole inside the window.
 */
export function ColourPanel({ value, onChange, label, by, close, before, after }: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  by: DOMRect;
  close: () => void;
  /** More about the colour, over and under the field. */
  before?: ReactNode;
  after?: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  // The field keeps its own numbers: a grey has no hue to read back, so the hue would jump otherwise.
  const [hsv, setHsv] = useState<[number, number, number]>(() => toHsv(value));
  const [text, setText] = useState(value);
  /** The colour it was opened on, to compare with and to go back to. */
  const [was] = useState(value);
  useLayoutEffect(() => {
    if (!panel.current) return;
    const p = panel.current.getBoundingClientRect(), below = by.bottom + 6;
    const left = Math.max(8, Math.min(window.innerWidth - p.width - 8, by.right - p.width));
    setAt({ left, top: below + p.height + 8 > window.innerHeight ? Math.max(8, Math.min(by.top - p.height - 6, window.innerHeight - p.height - 8)) : below });
  }, [by]);
  const set = (next: [number, number, number]) => { setHsv(next); const hex = toHex(...next); setText(hex); onChange(hex); };
  const [h, s, v] = hsv;
  /** A tap or a drag inside something, as how far across and down it is, 0 to 1. */
  const dragged = (to: (x: number, y: number) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      const r = e.currentTarget.getBoundingClientRect();
      to(within((e.clientX - r.left) / r.width), within((e.clientY - r.top) / r.height));
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const r = e.currentTarget.getBoundingClientRect();
      to(within((e.clientX - r.left) / r.width), within((e.clientY - r.top) / r.height));
    },
  });
  /** Arrow keys: across and up, as steps. */
  const keys = (e: KeyboardEvent<HTMLDivElement>, to: (dx: number, dy: number) => [number, number, number]) => {
    const dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, dy = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    set(to(dx, dy));
  };
  /** One of the three sliders: a bar in the colours it goes through, dragged or tapped. */
  const slide = (name: string, at: number, background: string, to: (x: number) => [number, number, number]) => (
    <div className="colourrow"><span>{name}</span><div
      className="colourslide" role="slider" tabIndex={0} aria-label={name} title={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} style={{ background }}
      {...dragged((x) => set(to(x)))} onKeyDown={(e) => keys(e, (dx, dy) => to(within(at + (dx || dy) * 0.02)))}
    >
      <i style={{ left: `${at * 100}%`, background: toHex(h, s, v) }} />
    </div></div>
  );
  return (
    <div className="veil clear" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={panel} className="window colourpanel" role="dialog" aria-label={label} style={at}>
        <div className="heading"><span>{label}</span><CloseButton onClick={close} /></div>
        {before}
        <div
          className="colourfield" role="slider" tabIndex={0} aria-label={COPY.colourField} aria-valuetext={text}
          style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${toHex(h, 1, 1)})` }}
          {...dragged((x, y) => set([h, x, 1 - y]))} onKeyDown={(e) => keys(e, (dx, dy) => [h, within(s + dx * 0.02), within(v + dy * 0.02)])}
        >
          <i style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: toHex(h, s, v) }} />
        </div>
        {slide(COPY.hue, h / 360, "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)", (x) => [x * 360, s, v])}
        {slide(COPY.saturation, s, `linear-gradient(to right, ${toHex(h, 0, v)}, ${toHex(h, 1, v)})`, (x) => [h, x, v])}
        {slide(COPY.brightness, v, `linear-gradient(to right, #000, ${toHex(h, s, 1)})`, (x) => [h, s, x])}
        <div className="colourwas">
          <span className="pair2">
            <button type="button" style={{ background: was }} title={COPY.colourBefore} aria-label={COPY.colourBefore} onClick={() => { setHsv(toHsv(was)); setText(was); onChange(was); }} />
            <i style={{ background: toHex(h, s, v) }} />
          </span>
          <input
            type="text" aria-label={COPY.code} value={text} spellCheck={false}
            onChange={(e) => {
              setText(e.target.value);
              const hex = e.target.value.trim().replace(/^#?/, "#").toLowerCase();
              if (/^#[0-9a-f]{6}$/.test(hex)) { setHsv(toHsv(hex)); onChange(hex); }
            }}
          />
        </div>
        {after}
      </div>
    </div>
  );
}

/** A colour as a little ball that opens its picker. */
export function ColourDot({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const [by, setBy] = useState<DOMRect>();
  return (
    <>
      <button type="button" className="dot" style={{ background: value }} aria-label={label} title={label} onClick={(e) => setBy(e.currentTarget.getBoundingClientRect())} />
      {by && <ColourPanel value={value} onChange={onChange} label={label} by={by} close={() => setBy(undefined)} />}
    </>
  );
}

/** A colour as a wide bar that opens its picker: the colour painted with. */
export function ColourBar({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const [by, setBy] = useState<DOMRect>();
  return (
    <>
      <button type="button" className="colourbar" style={{ background: value }} aria-label={label} title={label} onClick={(e) => setBy(e.currentTarget.getBoundingClientRect())} />
      {by && <ColourPanel value={value} onChange={onChange} label={label} by={by} close={() => setBy(undefined)} />}
    </>
  );
}
