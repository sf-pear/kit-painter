import { useEffect, useRef, useState } from "react";
import { DEFAULT_MATERIALS, PLACES, SLIDERS, isFixed, placesOf, rampCss, rampGradient, rampHex, rampOf, takesColour, type Material, type Shift, type Step } from "./paint/ramp";
import { addStep, changeOf, isTuned, movePlace, moveStep, nameStep, removeStep, untuned, withChange, type Slider, type Who } from "./paint/tuning";
import { canFollow, coloursFor, coloursFrom, rowsOf, withColour, withColoursFrom, withEach, type Colour } from "./lists";
import { materialOf, wearingOnly, wornOf, type Character, type Doc } from "./kit";
import type { Ask } from "./Ask";
import { ColourDot } from "./ColourDot";
import { DiceIcon, RedoIcon, UndoIcon } from "./icons";
import { MarkButtons, RampStrip, marksOf, type MoveMark } from "./RampStrip";
import { COPY, materialAbout, materialName, pointName } from "./copy";

/** One of the window's characters, by the canvas it is on. `grey`: shown without its colours. */
export type Shown = { key: string; character: Character; grey?: true };
/** How many of the colours the picture for All shows. */
const FEW = 4;
/** The window's characters: one in each colour the material is had in, and one in grey. */
export function lineupOf(doc: Doc, as: Character, materialId: string): Shown[] {
  const m = doc.palettes.find((x) => x.id === materialId) ?? doc.palettes[0]!;
  const its = doc.parts.filter((p) => p.layers.some((l) => !l.mask && !l.keep && l.palette === m.id));
  // Nothing of it is on: the first thing there is goes on, or there would be nothing to see.
  const one = its.some((p) => wornOf(as, p).length) ? as : its[0] ? wearingOnly(as, its[0], its[0].options[0]!.id) : as;
  const shown = coloursFor(doc, m).map(({ colour, axes }): Shown => ({ key: colour.id, character: axes.reduce((c, axis) => withColour(c, axis, colour.id), one) }));
  return [...(shown.length ? shown : [{ key: "one", character: one }]), { key: "grey", character: one, grey: true }];
}

const percent = (v: number) => COPY.percent(Math.round(v * 100));
/** Near the middle a slider is at the middle: untouched is easy to find again. */
const settled = (v: number) => (Math.abs(v) < 4 ? 0 : v / 100);

/**
 * How each material turns grey into colour. What is picked is what changes: a place on the ramp, for every colour or
 * for one, with three sliders. It edits the kit's own data, so what is seen here is what is kept, painted and exported.
 */
export function Materials({ doc, change, undo, redo, id, choose, ask, small, ratio, reroll, zoomed, setZoomed, close }: {
  doc: Doc;
  /** Changes with the same key are undone together. */
  change: (change: (d: Doc) => Doc, key?: string) => void;
  /** Absent: the last thing done wasn't done here. */
  undo: (() => void) | undefined;
  redo: (() => void) | undefined;
  id: string;
  choose: (id: string) => void;
  ask: Ask;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  ratio: number;
  reroll: () => void;
  zoomed: boolean;
  setZoomed: (zoomed: boolean) => void;
  close: () => void;
}) {
  const m = doc.palettes.find((x) => x.id === id) ?? doc.palettes[0]!;
  const start = DEFAULT_MATERIALS.find((x) => x.id === (m.from ?? m.id));
  const isOwn = !DEFAULT_MATERIALS.some((x) => x.id === m.id);
  const used = doc.parts.some((p) => p.layers.some((l) => !l.mask && !l.keep && materialOf(doc, l).id === m.id));
  const edit = (to: (m: Material) => Material, key?: string) => change((d) => ({ ...d, palettes: d.palettes.map((x) => (x.id === m.id ? to(x) : x)) }), key && `${m.id}:${key}:${drag.current}`);
  /** Goes up when a slider is taken hold of: what one drag does is one undo step. */
  const drag = useRef(0);
  const hold = { onPointerDown: () => { drag.current++; }, onFocus: () => { drag.current++; } };

  // ----- what is picked: a place, and who changes -----
  const [placed, setPlaced] = useState("core");
  const [only, setOnly] = useState<string>();
  const colours = coloursFor(doc, m).map((c) => c.colour);
  const who: Who = colours.some((c) => c.id === only) ? only : undefined;
  const places = placesOf(m), marks = marksOf(m).filter((x) => places.some((p) => p.place === x.id));
  const place = places.find((p) => p.place === placed)?.place ?? "base";
  const by = changeOf(m, who, place);
  /** Where a place is, is the same for every colour. */
  const movePlaces: MoveMark = {
    take: (its) => { drag.current++; setPlaced(its); },
    to: (its, at) => { const p = PLACES.find((x) => x === its); if (p) edit((x) => movePlace(x, p, at), `place:${p}`); },
  };
  const nameOf = (c: Colour) => c.name || COPY.unnamedColour;
  const one = colours.find((c) => c.id === who);
  const title = [COPY.places[place], ...(one ? [COPY.onlyColour(nameOf(one))] : colours.length ? [COPY.everyColour] : [])].join(" · ");
  const rampIn = (c: Colour | undefined, of = m) => rampOf(of, c?.colour ?? "", c?.id);
  const ramps = one ? [rampIn(one)] : colours.length ? colours.map((c) => rampIn(c)) : [rampIn(undefined)];

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      const k = e.key.toLowerCase(), typing = e.target instanceof HTMLInputElement && e.target.type === "text";
      if (!(e.metaKey || e.ctrlKey) || (k !== "z" && k !== "y") || typing) return;
      e.preventDefault();
      if (k === "y" || e.shiftKey) redo?.(); else undo?.();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo]);

  // ----- the material itself -----
  const pickMaterial = (next: string) => { choose(next); setOnly(undefined); setPoint(0); };
  const newMaterial = async () => {
    const name = await ask.name(COPY.nameMaterial, COPY.materialCopy(materialName(m)));
    if (!name) return;
    const copy: Material = { ...m, id: crypto.randomUUID(), name, from: m.from ?? m.id };
    change((d) => ({ ...d, palettes: [...d.palettes, copy] }));
    pickMaterial(copy.id);
  };
  const rename = async () => {
    const name = await ask.name(COPY.renameIt(materialName(m)), materialName(m));
    if (name) edit((x) => ({ ...x, name }));
  };
  const remove = async () => {
    if (!(await ask.confirm(COPY.askDeleteMaterial(materialName(m)), COPY.remove))) return;
    const back = (doc.palettes.find((x) => x.id === start?.id) ?? doc.palettes.find((x) => x.id !== m.id))?.id;
    if (!back) return;
    pickMaterial(back);
    change((d) => ({ ...d, palettes: d.palettes.filter((x) => x.id !== m.id).map((x) => { if (x.follows !== m.id) return x; const { follows: _gone, ...rest } = x; return rest; }), parts: d.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.palette === m.id ? { ...l, palette: back } : l)) })) }));
  };
  const reset = () => { if (start) edit((x) => ({ ...start, id: x.id, name: x.name, from: x.from })); };

  // ----- its points, under More -----
  const [point, setPoint] = useState(0);
  const at = Math.min(point, m.steps.length - 1), step = m.steps[at]!;
  /** The ramp before anything is tuned: a point's own colour. */
  const own = rampIn(one ?? colours[0], { ...m, tune: undefined }), hexAt = (v: number) => rampHex(own, v * 255);
  const onPlace = places.find((p) => Math.abs(p.at - step.at) < 1e-6);
  const stepName = (s: Step) => { const its = places.find((p) => Math.abs(p.at - s.at) < 1e-6); return its ? COPY.places[its.place] : s.name ? pointName(s.name) : COPY.pointAt(COPY.greyNumber(s.at)); };
  const editStep = (next: Step, key?: string) => edit((x) => ({ ...x, steps: x.steps.map((s, i) => (i === at ? next : s)) }), key);
  const putStep = () => {
    // Halfway to the next point (or the one before, from the last), with values halfway between the two.
    const i = at < m.steps.length - 1 ? at : at - 1, a = m.steps[i]!, b = m.steps[i + 1]!;
    const where = (a.at + b.at) / 2, half = (k: keyof Shift) => ((a as Shift)[k] + (b as Shift)[k]) / 2;
    edit((x) => addStep(x, i + 1, isFixed(a) || isFixed(b) ? { at: where, fixed: hexAt(where) } : { at: where, light: half("light"), white: half("white"), chroma: half("chroma"), hue: half("hue"), limit: half("limit") }));
    setPoint(i + 1);
  };

  const tuner = (s: Slider) => (
    <label className="tuner" key={s}>
      <b>{COPY.tuners[s].name}</b>
      <span>{COPY.tuners[s].low}</span>
      <input type="range" min={-100} max={100} step={1} value={Math.round(by[s] * 100)} aria-label={COPY.tuners[s].name} {...hold} onChange={(e) => { const to = settled(Number(e.target.value)); edit((x) => withChange(x, who, place, s, to), `${who ?? ""}:${place}:${s}`); }} />
      <span>{COPY.tuners[s].high}</span>
    </label>
  );
  const row = (label: string, value: number, shown: string, set: (v: number) => void) => (
    <label className="row"><span>{label}</span><input type="range" min={0} max={1} step={0.01} value={value} {...hold} onChange={(e) => set(Number(e.target.value))} /><span className="num">{shown}</span></label>
  );
  const picture = (key: string, width: number) => <canvas aria-hidden="true" width={width} height={Math.max(1, Math.round(width / ratio))} ref={small(`tune:${key}`)} />;

  return (
    <div className="veil">
      <div className="window tuning" role="dialog" aria-label={COPY.materials}>
        <div className="heading">
          <span>{COPY.materials}</span>
          <span className="undos">
            <button className="square" title={COPY.undo} aria-label={COPY.undo} disabled={!undo} onClick={undo}><UndoIcon /></button>
            <button className="square" title={COPY.redo} aria-label={COPY.redo} disabled={!redo} onClick={redo}><RedoIcon /></button>
            <button className="small" onClick={close}>{COPY.done}</button>
          </span>
        </div>
        <div className="comparebar">
          <select aria-label={COPY.material2} value={m.id} onChange={(e) => pickMaterial(e.target.value)}>
            {doc.palettes.map((x) => <option key={x.id} value={x.id}>{materialName(x)}</option>)}
          </select>
          <button className="small" onClick={() => void newMaterial()}>{COPY.newMaterial}</button>
          <span className="gap" />
          <button className="small withicon" onClick={reroll}><DiceIcon /><span>{COPY.random}</span></button>
          <button className="small" aria-pressed={!zoomed} onClick={() => setZoomed(false)}>{COPY.wholeCharacter}</button>
          <button className="small" aria-pressed={zoomed} disabled={!used} onClick={() => setZoomed(true)}>{COPY.closeUp}</button>
        </div>
        {!used && <p className="about">{COPY.materialUnused}</p>}
        <div className="comparebar">
          <label className="check">
            <span>{COPY.coloursFrom}</span>
            <select value={coloursFrom(m)} onChange={(e) => { const to = e.target.value; setOnly(undefined); change((d) => withColoursFrom(d, m.id, to, COPY.newColour(1))); }}>
              <option value="own">{COPY.ownColours}</option>
              {canFollow(doc, m.id).map((x) => <option key={x.id} value={x.id}>{COPY.followsIt(materialName(x))}</option>)}
              <option value="none">{COPY.noColours}</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={!m.each} disabled={!rowsOf(doc, m)} onChange={(e) => { const each = !e.target.checked; change((d) => withEach(d, m.id, each)); }} />
            {COPY.oneForAll}
          </label>
        </div>

        <RampStrip ramps={ramps} marks={marks} on={place} move={movePlaces}>
          <MarkButtons ramps={ramps} marks={marks} on={place} move={movePlaces} />
        </RampStrip>

        <div className="who" role="group" aria-label={COPY.whoChanges}>
          {colours.length > 0 && (
            <button aria-pressed={who === undefined} onClick={() => setOnly(undefined)}>
              <span className="few">{colours.slice(0, FEW).map((c) => <span key={c.id}>{picture(`few:${c.id}`, 120)}</span>)}</span>
              <span>{COPY.allColours}</span>
            </button>
          )}
          {colours.map((c) => (
            <button key={c.id} aria-pressed={who === c.id} onClick={() => setOnly(c.id)}>
              {picture(c.id, 240)}
              <span>{nameOf(c)}{isTuned(m, c.id) && ` · ${COPY.tuned}`}</span>
            </button>
          ))}
          {!colours.length && <div className="only">{picture("one", 240)}<span>{COPY.inColour}</span></div>}
          <div className="only">{picture("grey", 240)}<span>{COPY.inGrey}</span></div>
        </div>

        <div className="tunetitle">
          <span aria-live="polite">{title}</span>
          {isTuned(m, who) && <button className="small" onClick={() => edit((x) => untuned(x, who))}>{who === undefined ? COPY.resetAll : COPY.sameAsOthers}</button>}
        </div>
        {SLIDERS.map(tuner)}

        <details className="fold">
          <summary>{COPY.more}</summary>
          {materialAbout(m) && <p className="about">{materialAbout(m)}</p>}
          <div className="morecols">
            <div>
              <div className="strips">
                <div className="strip" style={{ background: rampGradient(own) }}>
                  {m.steps.map((s, i) => <button key={i} className="stepmark" aria-pressed={i === at} aria-label={stepName(s)} title={stepName(s)} style={{ left: `${s.at * 100}%`, background: rampCss(own, s.at * 255) }} onClick={() => setPoint(i)} />)}
                </div>
                <div className="strip" style={{ background: "linear-gradient(to right, #000, #fff)" }} />
              </div>
              <label className="row two">
                <span>{COPY.point}</span>
                {onPlace ? <span>{COPY.places[onPlace.place]}</span> : <input type="text" key={at} value={step.name ? pointName(step.name) : ""} placeholder={stepName(step)} {...hold} onChange={(e) => { const name = e.target.value; edit((x) => nameStep(x, at, name), `name:${at}`); }} />}
              </label>
              {row(COPY.position, step.at, COPY.greyNumber(step.at), (v) => edit((x) => moveStep(x, at, v), `move:${at}`))}
              <label className="check">
                <input type="checkbox" checked={isFixed(step)} disabled={!takesColour(m)} onChange={(e) => editStep(e.target.checked ? { at: step.at, name: step.name, fixed: hexAt(step.at) } : { at: step.at, name: step.name, light: 1, white: 0, chroma: 1, hue: 0, limit: 1.3 })} />
                {COPY.fixedColour}
                {isFixed(step) && <ColourDot label={COPY.fixedColour} value={step.fixed} onChange={(fixed) => editStep({ at: step.at, name: step.name, fixed }, `fixed:${at}`)} />}
              </label>
              <div className="pair">
                <button className="small" onClick={putStep}>{COPY.addPoint}</button>
                <button className="small" disabled={m.steps.length < 3} onClick={() => { edit((x) => removeStep(x, at)); setPoint(Math.max(0, at - 1)); }}>{COPY.removePoint}</button>
              </div>
              <p className="about warn">{COPY.pointsWarn}</p>
            </div>
            <div>
              {row(COPY.opacity, m.opacity, percent(m.opacity), (opacity) => edit((x) => ({ ...x, opacity }), "opacity"))}
              <label className="check">
                <input type="checkbox" checked={!!m.multiply} onChange={(e) => { const on = e.target.checked; edit((x) => ({ ...x, multiply: on || undefined })); }} />
                {COPY.multiply}
              </label>
              <button className="small" disabled={!start} onClick={reset}>{COPY.resetMaterial}</button>
              {isOwn && (
                <div className="pair">
                  <button className="small" onClick={() => void rename()}>{COPY.renameShort}</button>
                  <button className="small danger" onClick={() => void remove()}>{COPY.remove}</button>
                </div>
              )}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
