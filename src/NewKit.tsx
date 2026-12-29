import { useState } from "react";
import { CANVASES, MAX_SIDE, MIN_SIDE, USUAL_PARTS, newKit, type Doc } from "./kit";
import { COPY } from "./copy";

/** What happens to the drawings when the canvas changes size. */
export type Keep = "top" | "middle" | "bottom" | "scale";

const sideOk = (n: number) => Number.isInteger(n) && n >= MIN_SIDE && n <= MAX_SIDE;

/** A canvas's shape as a little outline, so a bust and a whole body are told apart at a glance. */
function Shape({ width, height }: { width: number; height: number }) {
  const k = 44 / Math.max(width, height);
  return <span className="shapebox"><i style={{ width: Math.max(8, width * k), height: Math.max(8, height * k) }} /></span>;
}

/** The two sides in pixels, typed. */
function Sides({ width, height, set }: { width: string; height: string; set: (w: string, h: string) => void }) {
  const bad = !sideOk(Number(width)) || !sideOk(Number(height));
  return (
    <>
      <div className="sides">
        <label><span>{COPY.width}</span><input type="number" inputMode="numeric" min={MIN_SIDE} max={MAX_SIDE} value={width} aria-invalid={!sideOk(Number(width))} onChange={(e) => set(e.target.value, height)} /></label>
        <span className="times">×</span>
        <label><span>{COPY.height}</span><input type="number" inputMode="numeric" min={MIN_SIDE} max={MAX_SIDE} value={height} aria-invalid={!sideOk(Number(height))} onChange={(e) => set(width, e.target.value)} /></label>
        <span className="status">{COPY.pixels}</span>
      </div>
      {bad && <p className="about warn">{COPY.sideRange(MIN_SIDE, MAX_SIDE)}</p>}
    </>
  );
}

/**
 * A new kit: how much of the character is drawn (a bust, half or the whole body, or a size of your own) and the
 * categories it starts with. Shown by itself only when the app opens with no kit and can't fetch the ready-made one.
 */
export function NewKit({ first, create, readyMade, importKit, close }: {
  /** There is no kit here to go back to: this is the welcome. */
  first: boolean;
  create: (doc: Doc) => void;
  /** Opens the kit of drawings that comes with the app. */
  readyMade: () => void;
  importKit: () => void;
  close: () => void;
}) {
  const [canvas, setCanvas] = useState<string>(CANVASES[0]!.id);
  const [width, setWidth] = useState(String(CANVASES[0]!.width));
  const [height, setHeight] = useState(String(CANVASES[0]!.height));
  const [name, setName] = useState("");
  const [parts, setParts] = useState<readonly string[]>(CANVASES[0]!.parts);
  const choose = (c: (typeof CANVASES)[number]) => { setCanvas(c.id); setWidth(String(c.width)); setHeight(String(c.height)); setParts(c.parts); };
  const w = Number(width), h = Number(height), ok = sideOk(w) && sideOk(h) && parts.length > 0;
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window wide" role="dialog" aria-label={COPY.newKit} onSubmit={(e) => { e.preventDefault(); if (ok) create(newKit(w, h, parts, name.trim())); }}>
        <div className="heading"><span>{first ? COPY.welcome : COPY.newKit}</span><button type="button" className="small" onClick={close}>{first ? COPY.skip : COPY.cancel}</button></div>
        <button type="button" className="canvascard" onClick={readyMade}>
          <strong>{COPY.readyMade}</strong>
          <span>{COPY.readyMadeAbout}</span>
        </button>
        <label className="row two">
          <span>{COPY.kitName}</span>
          <input type="text" autoFocus={!first} value={name} placeholder={COPY.unnamedKit} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="heading">{COPY.canvas}</div>
        <div className="canvases">
          {CANVASES.map((c) => (
            <button type="button" key={c.id} className="canvascard" aria-pressed={canvas === c.id} onClick={() => choose(c)}>
              <Shape width={c.width} height={c.height} />
              <strong>{c.name}</strong>
              <span>{c.about}</span>
              <span className="num">{c.width} × {c.height}</span>
            </button>
          ))}
          <button type="button" className="canvascard" aria-pressed={canvas === "own"} onClick={() => setCanvas("own")}>
            <Shape width={sideOk(w) ? w : 1} height={sideOk(h) ? h : 1} />
            <strong>{COPY.ownSize}</strong>
            <span className="num">{canvas === "own" && sideOk(w) && sideOk(h) ? `${w} × ${h}` : "…"}</span>
          </button>
        </div>
        <Sides width={width} height={height} set={(a, b) => { setWidth(a); setHeight(b); setCanvas("own"); }} />

        <div className="heading">{COPY.startWith}</div>
        <div className="wrap">
          {USUAL_PARTS.map((u) => (
            <button type="button" key={u.name} className="small chip" aria-pressed={parts.includes(u.name)} onClick={() => setParts(parts.includes(u.name) ? parts.filter((n) => n !== u.name) : [...parts, u.name])}>{u.name}</button>
          ))}
        </div>

        <div className="pair">
          {first ? <button type="button" onClick={importKit}>{COPY.openKit}</button> : <button type="button" onClick={close}>{COPY.cancel}</button>}
          <button type="submit" className="primary" disabled={!ok}>{COPY.createKit}</button>
        </div>
      </form>
    </div>
  );
}

/** The open kit's canvas at another size, and what becomes of what is drawn. */
export function CanvasSize({ doc, resize, close }: { doc: Doc; resize: (width: number, height: number, keep: Keep) => void; close: () => void }) {
  const [width, setWidth] = useState(String(doc.width));
  const [height, setHeight] = useState(String(doc.height));
  const [keep, setKeep] = useState<Keep>("top");
  const w = Number(width), h = Number(height), ok = sideOk(w) && sideOk(h), same = w === doc.width && h === doc.height;
  const cuts = ok && keep !== "scale" && (w < doc.width || h < doc.height);
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window" role="dialog" aria-label={COPY.canvasSize} onSubmit={(e) => { e.preventDefault(); if (ok && !same) resize(w, h, keep); }}>
        <div className="heading"><span>{COPY.canvasSize}</span><button type="button" className="small" onClick={close}>{COPY.cancel}</button></div>
        <div className="wrap">
          {CANVASES.map((c) => (
            <button type="button" key={c.id} className="small chip" aria-pressed={w === c.width && h === c.height} onClick={() => { setWidth(String(c.width)); setHeight(String(c.height)); }}>{c.name} · {c.width} × {c.height}</button>
          ))}
        </div>
        <Sides width={width} height={height} set={(a, b) => { setWidth(a); setHeight(b); }} />
        <label className="row two">
          <span>{COPY.drawings}</span>
          <select value={keep} onChange={(e) => setKeep(e.target.value as Keep)}>
            <option value="top">{COPY.keepTop}</option>
            <option value="middle">{COPY.keepMiddle}</option>
            <option value="bottom">{COPY.keepBottom}</option>
            <option value="scale">{COPY.keepScale}</option>
          </select>
        </label>
        {cuts && <p className="about warn">{COPY.sizeCuts}</p>}
        <button type="submit" className="primary" disabled={!ok || same}>{COPY.changeSize}</button>
      </form>
    </div>
  );
}
