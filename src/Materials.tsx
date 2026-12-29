import { useState, type Dispatch, type SetStateAction } from "react";
import { DEFAULT_MATERIALS, SOURCES, isFixed, rampCss, rampGradient, rampHex, rampOf, type Material, type Shift, type Source, type Step } from "./paint/ramp";
import { SLIDERS, addStep, moveStep, removeStep, sliderRange, sliderValue, withSlider } from "./paint/tuning";
import { coloursOf, ownColourOf } from "./lists";
import { randomCharacter, type Character, type Doc } from "./kit";
import type { Ask } from "./Ask";
import { ColourDot } from "./ColourDot";
import { DiceIcon, PinIcon } from "./icons";
import { COPY, materialAbout, materialName, shadeWord } from "./copy";

/** A character of the preview; a pinned one stays when the others are rolled again. */
export type Shown = { character: Character; pinned: boolean };
const SHOWN = 4;
/** The character on the canvas, on one skin tone each. */
export const startLineup = (doc: Doc): Shown[] =>
  Array.from({ length: SHOWN }, (_, i) => ({ character: { ...doc.character, toneId: doc.tones[i % doc.tones.length]!.id }, pinned: false }));
/** Every character that isn't pinned made anew, still one skin tone each. */
function reroll(doc: Doc, lineup: Shown[]): Shown[] {
  const taken = new Set(lineup.filter((s) => s.pinned).map((s) => s.character.toneId));
  const free = doc.tones.map((t) => t.id).filter((id) => !taken.has(id)).sort(() => Math.random() - 0.5);
  // The four stay in their places while there are no more tones than pictures.
  const mix = doc.tones.length > SHOWN;
  return lineup.map((s) => (s.pinned ? s : { ...s, character: { ...randomCharacter(doc), toneId: (mix && free.pop()) || s.character.toneId } }));
}

const percent = (v: number) => COPY.percent(Math.round(v * 100));

/**
 * How each material turns grey into colour: six sliders, and under Steps the numbers they move, beside four
 * characters that follow every change. It edits the kit's own data, so what is seen here is what is kept.
 */
export function Materials({ doc, setDoc, id, choose, ask, small, ratio, lineup, setLineup, zoomed, setZoomed, close }: {
  doc: Doc;
  setDoc: Dispatch<SetStateAction<Doc>>;
  id: string;
  choose: (id: string) => void;
  ask: Ask;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  ratio: number;
  lineup: Shown[];
  setLineup: Dispatch<SetStateAction<Shown[]>>;
  zoomed: boolean;
  setZoomed: (zoomed: boolean) => void;
  close: () => void;
}) {
  const m = doc.materials.find((x) => x.id === id) ?? doc.materials[0]!;
  const start = DEFAULT_MATERIALS.find((x) => x.id === (m.from ?? m.id));
  const isOwn = !DEFAULT_MATERIALS.some((x) => x.id === m.id);
  const used = doc.parts.some((p) => p.layers.some((l) => l.material === m.id && !l.keep));
  const edit = (change: (m: Material) => Material) => setDoc((d) => ({ ...d, materials: d.materials.map((x) => (x.id === m.id ? change(x) : x)) }));

  const [picked, setPicked] = useState(0);
  const at = Math.min(picked, m.steps.length - 1), step = m.steps[at]!;
  const editStep = (next: Step) => edit((x) => ({ ...x, steps: x.steps.map((s, i) => (i === at ? next : s)) }));
  /** The colour of the layers it is on, as a character has them: what its strip is shown in. */
  const rampFor = (c: Character) => {
    const layer = doc.parts.flatMap((p) => p.layers).find((l) => l.material === m.id && !l.keep);
    return rampOf(m, coloursOf(doc, c), layer && ownColourOf(doc, c, layer));
  };
  const ramp = rampFor(lineup[1]?.character ?? doc.character);

  const newMaterial = async () => {
    const name = await ask.name(COPY.nameMaterial, COPY.materialCopy(materialName(m)));
    if (!name) return;
    const copy: Material = { ...m, id: crypto.randomUUID(), name, from: m.from ?? m.id };
    setDoc((d) => ({ ...d, materials: [...d.materials, copy] }));
    choose(copy.id);
  };
  const rename = async () => {
    const name = await ask.name(COPY.renameIt(materialName(m)), materialName(m));
    if (name) edit((x) => ({ ...x, name }));
  };
  const remove = async () => {
    if (!(await ask.confirm(COPY.askDeleteMaterial(materialName(m)), COPY.remove))) return;
    const back = start?.id ?? "own";
    choose(back);
    setDoc((d) => ({ ...d, materials: d.materials.filter((x) => x.id !== m.id), parts: d.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.material === m.id ? { ...l, material: back } : l)) })) }));
  };
  const reset = () => start && edit((x) => ({ ...start, id: x.id, name: x.name, from: x.from }));
  const setSource = (source: Source) => edit((x) => ({
    ...x,
    source,
    // With no colour to shift, every step keeps the colour it has now.
    steps: source === "none" ? x.steps.map((s) => (isFixed(s) ? s : { at: s.at, fixed: rampHex(ramp, s.at * 255) })) : x.steps,
  }));
  const putStep = () => {
    // Halfway to the next step (or the one before, from the last), with values halfway between the two.
    const i = at < m.steps.length - 1 ? at : at - 1, a = m.steps[i]!, b = m.steps[i + 1]!;
    const where = (a.at + b.at) / 2, half = (k: keyof Shift) => ((a as Shift)[k] + (b as Shift)[k]) / 2;
    edit((x) => addStep(x, i + 1, isFixed(a) || isFixed(b) ? { at: where, fixed: rampHex(ramp, where * 255) } : { at: where, light: half("light"), white: half("white"), chroma: half("chroma"), hue: half("hue"), limit: half("limit") }));
    setPicked(i + 1);
  };

  const slider = (label: string, value: number, [min, max]: readonly [number, number], shown: string, set: (v: number) => void, by = 0.01) => (
    <label className="row" key={label}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={by} value={value} onChange={(e) => set(Number(e.target.value))} />
      <span className="num">{shown}</span>
    </label>
  );
  const basic = SLIDERS.flatMap((s) => {
    const value = sliderValue(m, s);
    if (value === undefined) return [];
    const hue = s.endsWith("Hue");
    return [slider(COPY.sliders[s], value, sliderRange(m, s), hue ? COPY.degrees(Math.round(value)) : percent(value), (v) => edit((x) => withSlider(x, s, v)), hue ? 1 : 0.01)];
  });
  const stepName = (s: Step) => {
    const name = m.shades.find((x) => Math.abs(x.at - s.at) < 1e-6)?.name;
    return name ? `${shadeWord(name)} · ${percent(s.at)}` : COPY.stepAt(Math.round(s.at * 100));
  };

  return (
    <div className="veil">
      <div className="window tuning" role="dialog" aria-label={COPY.materials}>
        <div className="heading"><span>{COPY.materials}</span><button className="small" onClick={close}>{COPY.done}</button></div>
        <div className="tunebody">
          <div className="tuneside">
            <div className="tunepick">
              <select aria-label={COPY.material2} value={m.id} onChange={(e) => { choose(e.target.value); setPicked(0); }}>
                {doc.materials.map((x) => <option key={x.id} value={x.id}>{materialName(x)}</option>)}
              </select>
              <button className="small" onClick={() => void newMaterial()}>{COPY.newMaterial}</button>
            </div>
            {materialAbout(m) && <p className="about">{materialAbout(m)}</p>}
            {isOwn && (
              <div className="pair">
                <button className="small" onClick={() => void rename()}>{COPY.renameShort}</button>
                <button className="small danger" onClick={() => void remove()}>{COPY.remove}</button>
              </div>
            )}
            {basic.length ? basic : <p className="about">{COPY.onlyFixed}</p>}
            <button className="small" disabled={!start} onClick={reset}>{COPY.reset}</button>

            <details className="fold">
              <summary>{COPY.steps}</summary>
              <div className="strips">
                <span className="status">{COPY.greyScale}</span>
                <div className="strip" style={{ background: "linear-gradient(to right, #000, #fff)" }} />
                <div className="strip" style={{ background: rampGradient(ramp) }}>
                  {m.steps.map((s, i) => (
                    <button key={i} className="stepmark" aria-pressed={i === at} aria-label={stepName(s)} title={stepName(s)} style={{ left: `${s.at * 100}%`, background: rampCss(ramp, s.at * 255) }} onClick={() => setPicked(i)} />
                  ))}
                </div>
                <span className="status">{COPY.colourScale}</span>
              </div>
              <div className="heading"><span>{stepName(step)}</span>{isFixed(step) && <ColourDot label={COPY.fixedColour} value={step.fixed} onChange={(fixed) => editStep({ at: step.at, fixed })} />}</div>
              {slider(COPY.position, step.at, [0, 1], percent(step.at), (v) => edit((x) => moveStep(x, at, v)))}
              <p className="about">{COPY.positionWarn}</p>
              <label className="check">
                <input type="checkbox" checked={isFixed(step)} disabled={m.source === "none"} onChange={(e) => editStep(e.target.checked ? { at: step.at, fixed: rampHex(ramp, step.at * 255) } : { at: step.at, light: 1, white: 0, chroma: 1, hue: 0, limit: 1.3 })} />
                {COPY.fixedColour}
              </label>
              {!isFixed(step) && (
                <>
                  {slider(COPY.stepLight, step.light, [0, 2], percent(step.light), (light) => editStep({ ...step, light }))}
                  {slider(COPY.stepWhite, step.white, [0, 1], percent(step.white), (white) => editStep({ ...step, white }))}
                  {slider(COPY.stepChroma, step.chroma, [0, 2], percent(step.chroma), (chroma) => editStep({ ...step, chroma }))}
                  {slider(COPY.stepHue, step.hue, [-90, 90], COPY.degrees(Math.round(step.hue)), (hue) => editStep({ ...step, hue }), 1)}
                  {(step.light > 1 || step.white > 0) && slider(COPY.stepLimit, step.limit, [0.5, 3], percent(step.limit), (limit) => editStep({ ...step, limit }))}
                </>
              )}
              <div className="pair">
                <button className="small" onClick={putStep}>{COPY.addStep}</button>
                <button className="small" disabled={m.steps.length < 3} onClick={() => { edit((x) => removeStep(x, at)); setPicked(Math.max(0, at - 1)); }}>{COPY.removeStep}</button>
              </div>
              <label className="row two">
                <span>{COPY.source}</span>
                <select value={m.source} onChange={(e) => setSource(e.target.value as Source)}>
                  {SOURCES.map((s) => <option key={s} value={s}>{COPY.sources[s]}</option>)}
                </select>
              </label>
              {slider(COPY.shadeNames.base, m.base, [0, 1], percent(m.base), (base) => edit((x) => ({ ...x, base })))}
              {slider(COPY.opacity, m.opacity, [0, 1], percent(m.opacity), (opacity) => edit((x) => ({ ...x, opacity })))}
              <label className="check">
                <input type="checkbox" checked={!!m.multiply} onChange={(e) => edit((x) => ({ ...x, multiply: e.target.checked || undefined }))} />
                {COPY.multiply}
              </label>
            </details>
          </div>

          <div className="tuneview">
            <div className="comparebar">
              <button className="small withicon" onClick={() => setLineup((l) => reroll(doc, l))}><DiceIcon /><span>{COPY.random}</span></button>
              <span className="gap" />
              <button className="small" aria-pressed={!zoomed} onClick={() => setZoomed(false)}>{COPY.wholeCharacter}</button>
              <button className="small" aria-pressed={zoomed} disabled={!used} onClick={() => setZoomed(true)}>{COPY.zoomTo(materialName(m))}</button>
            </div>
            <div className="lineup" role="group" aria-label={COPY.preview}>
              {lineup.map((s, i) => (
                <div className="shown" key={i}>
                  <canvas width={400} height={Math.max(1, Math.round(400 / ratio))} ref={small(`tune:${i}`)} />
                  <div className="strip" style={{ background: rampGradient(rampFor(s.character)) }} />
                  <button className="small withicon" aria-pressed={s.pinned} title={COPY.pinAbout} onClick={() => setLineup((l) => l.map((x, j) => (j === i ? { ...x, pinned: !x.pinned } : x)))}><PinIcon /><span>{COPY.pin}</span></button>
                </div>
              ))}
            </div>
            {!used && <p className="about">{COPY.materialUnused}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
