import { useEffect, useRef, useState } from "react";
import { DEFAULT_MATERIALS, SLIDERS, blendOf, isFixed, rampHex, rampOf, takesColour, type Material, type Shade } from "./paint/ramp";
import { changeOf, isTuned, untuned, withChange, type Slider, type Who } from "./paint/tuning";
import type { ColourActions } from "./ColourLists";
import { canFollow, coloursFor, coloursFrom, listFor, rowsOf, withColour, withColoursFrom, withEach, withoutPalette, type Colour } from "./lists";
import { materialOf, wearingOnly, wornOf, type Character, type Doc } from "./kit";
import type { Ask } from "./Ask";
import { ColourDot } from "./ColourDot";
import { DiceIcon, RedoIcon, UndoIcon } from "./icons";
import { MarkButtons, RampStrip, marksOf, type MoveMark } from "./RampStrip";
import { COPY, materialAbout, materialName, shadeName } from "./copy";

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
 * How each palette turns grey into colour. What is picked is what changes: a shade, for every colour or
 * for one, with three sliders. It edits the kit's own data, so what is seen here is what is kept, painted and exported.
 */
export function Materials({ doc, change, colourActs, undo, redo, id, choose, ask, small, ratio, reroll, zoomed, setZoomed, close }: {
  doc: Doc;
  /** Changes with the same key are undone together. */
  change: (change: (d: Doc) => Doc, key?: string) => void;
  /** A colour itself is changed, and another added, as everywhere else. */
  colourActs: Pick<ColourActions, "add" | "edit">;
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

  // ----- what is picked: a shade, and who changes -----
  const [picked, setPicked] = useState("core");
  const [only, setOnly] = useState<string>();
  const colours = coloursFor(doc, m).map((c) => c.colour);
  /** The choice these colours are of: where another is added, and the list they are changed in. */
  const axis = coloursFor(doc, m)[0]?.axes[0];
  const who: Who = colours.some((c) => c.id === only) ? only : undefined;
  const marks = marksOf(m);
  const shade = m.shades.find((s) => s.id === picked) ?? m.shades.find((s) => s.id === m.base) ?? m.shades[0]!;
  const by = changeOf(m, who, shade.id);
  /** A shade's grey is given once: the boxes are picked, not moved. */
  const pickShade: MoveMark = { take: (its) => { drag.current++; setPicked(its); } };
  const nameOf = (c: Colour) => c.name || COPY.unnamedColour;
  const one = colours.find((c) => c.id === who);
  const title = [shadeName(shade), ...(one ? [COPY.onlyColour(nameOf(one))] : colours.length ? [COPY.everyColour] : [])].join(" · ");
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
  const pickMaterial = (next: string) => { choose(next); setOnly(undefined); };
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
    change((d) => withoutPalette(d, m.id, back));
  };
  const reset = () => { if (start) edit((x) => ({ ...start, id: x.id, name: x.name, from: x.from })); };

  /** The picked shade's own colour, before anything is tuned. */
  const hexNow = () => rampHex(rampIn(one ?? colours[0], { ...m, tune: undefined }), shade.at * 255);
  const editShade = (next: Shade, key?: string) => edit((x) => ({ ...x, shades: x.shades.map((s) => (s.id === next.id ? next : s)) }), key);
  const its = { id: shade.id, name: shade.name, at: shade.at };

  const tuner = (s: Slider) => (
    <label className="tuner" key={s}>
      <b>{COPY.tuners[s].name}</b>
      <span>{COPY.tuners[s].low}</span>
      <input type="range" min={-100} max={100} step={1} value={Math.round(by[s] * 100)} aria-label={COPY.tuners[s].name} {...hold} onChange={(e) => { const to = settled(Number(e.target.value)); edit((x) => withChange(x, who, shade.id, s, to), `${who ?? ""}:${shade.id}:${s}`); }} />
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

        <RampStrip ramps={ramps} marks={marks} on={shade.id} move={pickShade}>
          <MarkButtons ramps={ramps} marks={marks} on={shade.id} move={pickShade} />
        </RampStrip>

        <div className="who" role="group" aria-label={COPY.whoChanges}>
          {colours.length > 0 && (
            <button aria-pressed={who === undefined} onClick={() => setOnly(undefined)}>
              <span className="few">{colours.slice(0, FEW).map((c) => <span key={c.id}>{picture(`few:${c.id}`, 120)}</span>)}</span>
              <span>{COPY.allColours}</span>
            </button>
          )}
          {colours.map((c) => (
            <div className="whocell" key={c.id}>
              <button aria-pressed={who === c.id} onClick={() => setOnly(c.id)}>
                {picture(c.id, 240)}
                <span>{nameOf(c)}{isTuned(m, c.id) && ` · ${COPY.tuned}`}</span>
              </button>
              {axis && <button className="dot" style={{ background: c.colour }} title={COPY.changeColourOf(nameOf(c))} aria-label={COPY.changeColourOf(nameOf(c))} onClick={(e) => colourActs.edit(listFor(doc, axis).id, c.id, e.currentTarget.getBoundingClientRect())} />}
            </div>
          ))}
          {axis && colours.length > 0 && <button className="addcolour" onClick={(e) => colourActs.add(axis, e.currentTarget.getBoundingClientRect())}><span className="dot plus">+</span><span>{COPY.addColour}</span></button>}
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
              <label className="check">
                <input type="checkbox" checked={isFixed(shade)} disabled={!takesColour(m)} onChange={(e) => editShade(e.target.checked ? { ...its, fixed: hexNow() } : { ...its, light: 1, white: 0, chroma: 1, hue: 0, limit: 1.3 })} />
                {COPY.fixedColourOf(shadeName(shade))}
                {isFixed(shade) && <ColourDot label={COPY.fixedColour} value={shade.fixed} onChange={(fixed) => editShade({ ...its, fixed }, `fixed:${shade.id}`)} />}
              </label>
            </div>
            <div>
              {row(COPY.opacity, m.opacity, percent(m.opacity), (opacity) => edit((x) => ({ ...x, opacity }), "opacity"))}
              <label className="check">
                <input type="checkbox" checked={blendOf(m) === "multiply"} disabled={blendOf(m) !== "multiply" && blendOf(m) !== "normal"} onChange={(e) => { const on = e.target.checked; edit(({ blend: _was, ...x }) => (on ? { ...x, blend: "multiply" } : x)); }} />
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
