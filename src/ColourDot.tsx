import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { COPY } from "./copy";

// Hue 0–360, saturation and lightness 0–100, to and from "#rrggbb".
function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}
function toHex(h: number, s0: number, l0: number): string {
  const s = s0 / 100, l = l0 / 100, a = s * Math.min(l, 1 - l);
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

/**
 * A colour's picker: hue, saturation and lightness sliders and the colour's code. The app's own panel, placed by what
 * opened it (`by`) so it is always whole inside the window (the browser's colour dialog was cut off at the window's edge).
 */
export function ColourPanel({ value, onChange, label, by, close, before, after }: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  by: DOMRect;
  close: () => void;
  /** More about the colour, over and under the sliders. */
  before?: ReactNode;
  after?: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  // The sliders keep their own numbers: a grey has no hue to read back, so the hue slider would jump otherwise.
  const [hsl, setHsl] = useState<[number, number, number]>(() => toHsl(value));
  const [text, setText] = useState(value);
  useLayoutEffect(() => {
    if (!panel.current) return;
    const p = panel.current.getBoundingClientRect(), below = by.bottom + 6;
    const left = Math.max(8, Math.min(window.innerWidth - p.width - 8, by.right - p.width));
    setAt({ left, top: below + p.height + 8 > window.innerHeight ? Math.max(8, by.top - p.height - 6) : below });
  }, [by]);
  const set = (next: [number, number, number]) => { setHsl(next); const hex = toHex(...next); setText(hex); onChange(hex); };
  const [h, s, l] = hsl;
  const slider = (name: string, v: number, max: number, background: string, to: (v: number) => [number, number, number]) => (
    <label className="row">
      <span>{name}</span>
      <input type="range" className="colourslider" style={{ background }} min={0} max={max} value={Math.round(v)} onChange={(e) => set(to(Number(e.target.value)))} />
      <span className="num">{Math.round(v)}</span>
    </label>
  );
  return (
    <div className="veil clear" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={panel} className="window colourpanel" role="dialog" aria-label={label} style={at}>
        <div className="heading"><span>{label}</span><button type="button" className="small" onClick={close}>{COPY.done}</button></div>
        {before}
        {slider(COPY.hue, h, 360, "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)", (v) => [v, s, l])}
        {slider(COPY.saturation, s, 100, `linear-gradient(to right, ${toHex(h, 0, l)}, ${toHex(h, 100, l)})`, (v) => [h, v, l])}
        {slider(COPY.lightness, l, 100, `linear-gradient(to right, #000, ${toHex(h, s, 50)}, #fff)`, (v) => [h, s, v])}
        <label className="row two">
          <span>{COPY.code}</span>
          <input
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const hex = e.target.value.trim().replace(/^#?/, "#").toLowerCase();
              if (/^#[0-9a-f]{6}$/.test(hex)) { setHsl(toHsl(hex)); onChange(hex); }
            }}
          />
        </label>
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
