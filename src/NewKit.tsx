import { useState } from "react";
import { CANVASES, MAX_SIDE, MIN_SIDE, offeredPalette, plannedKit, type Doc } from "./kit";
import type { Palette } from "./paint/ramp";
import { FeatureStep, PaletteStep, offered } from "./NewKitSteps";
import { COPY } from "./copy";

/** What happens to the drawings when the canvas changes size. */
export type Keep = "top" | "middle" | "bottom" | "scale";

const sideOk = (n: number) => Number.isInteger(n) && n >= MIN_SIDE && n <= MAX_SIDE;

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
 * A new kit, in two steps: its canvas and the features wanted, by category; then the palettes, beside those features.
 * Shown by itself only when the app opens with no kit and can't fetch the sample.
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
  const [step, setStep] = useState<1 | 2>(1);
  const [categories, setCategories] = useState(offered);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [palettes, setPalettes] = useState<Palette[]>([]);
  /** Which palette each feature has, by name; empty: none, said so. */
  const [uses, setUses] = useState<Record<string, string>>({});
  const choose = (c: (typeof CANVASES)[number]) => { setCanvas(c.id); setWidth(String(c.width)); setHeight(String(c.height)); };
  const w = Number(width), h = Number(height), ok = sideOk(w) && sideOk(h) && ticked.size > 0;
  const groups = categories.map((c) => ({ name: c.name, own: c.own, features: c.features.filter((f) => ticked.has(f)) })).filter((c) => c.own || c.features.length);
  /** To the palettes: a feature not seen there yet comes with the usual one for it; a usual one nothing has any more goes. */
  const next = () => {
    const to = { ...uses }, all = [...palettes];
    for (const f of ticked) {
      const usual = to[f] === undefined ? offeredPalette(f) : undefined;
      if (usual && !all.some((m) => m.id === usual.id)) all.push(usual);
      to[f] ??= usual?.id ?? "";
    }
    for (const f of Object.keys(to)) if (!ticked.has(f)) delete to[f];
    const had = new Set(Object.values(uses));
    setPalettes(all.filter((m) => !had.has(m.id) || Object.values(to).includes(m.id)));
    setUses(to);
    setStep(2);
  };
  return (
    <div className="veil">
      <form className="window planning" role="dialog" aria-label={COPY.newKit} onSubmit={(e) => { e.preventDefault(); if (!ok) return; if (step === 1) next(); else create(plannedKit({ name: name.trim(), width: w, height: h, categories: groups, palettes, uses })); }}>
        <div className="heading"><span>{COPY.newKit}</span><span className="num">{COPY.stepOf(step, 2)}</span></div>
        {step === 1 ? <div className="planbody">
          <div className="plantop">
            <label><span>{COPY.kitName}</span><input type="text" autoFocus={!first} value={name} placeholder={COPY.unnamedKit} onChange={(e) => setName(e.target.value)} /></label>
            <div role="group" aria-label={COPY.canvas}><span>{COPY.canvas}</span><div className="chips">
              {CANVASES.map((c) => <button type="button" key={c.id} className="chip" aria-pressed={canvas === c.id} onClick={() => choose(c)}>{c.name} · {c.width} × {c.height}</button>)}
              <button type="button" className="chip" aria-pressed={canvas === "own"} onClick={() => setCanvas("own")}>{COPY.ownSize}</button>
            </div></div>
          </div>
          {canvas === "own" && <Sides width={width} height={height} set={(a, b) => { setWidth(a); setHeight(b); }} />}
          <FeatureStep categories={categories} setCategories={setCategories} ticked={ticked} setTicked={setTicked} />
        </div> : <PaletteStep groups={groups} palettes={palettes} setPalettes={setPalettes} uses={uses} setUses={setUses} />}
        <footer className="planfoot">
          {step === 1 ? <><button type="button" onClick={close}>{first ? COPY.skip : COPY.cancel}</button><button type="button" onClick={readyMade}>{COPY.openSample}</button>{first && <button type="button" onClick={importKit}>{COPY.openKit}</button>}</>
            : <button type="button" onClick={() => setStep(1)}>{COPY.backTo}</button>}
          <button type="submit" className="primary" disabled={!ok}>{step === 1 ? COPY.next : COPY.createKit}</button>
        </footer>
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
