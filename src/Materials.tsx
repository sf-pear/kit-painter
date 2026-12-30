import { CloseButton } from "./CloseButton";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_MATERIALS, SLIDERS, blendOf, rampOf, type Material } from "./paint/ramp";
import type { HistoryEntry } from "./paint/painting";
import { changeOf, isTuned, untuned, withChange, type Slider, type Who } from "./paint/tuning";
import type { ColourActions } from "./ColourLists";
import { canFollow, coloursFor, listFor, rowsOf, withColoursFrom, withEach, withOwnColours, withPicked, withoutPalette, type Colour } from "./lists";
import { materialOf, type Character, type Doc } from "./kit";
import type { Ask } from "./Ask";
import { BlendFields } from "./BlendFields";
import { History } from "./History";
import { CloseUpIcon, DiceIcon, GripIcon, HistoryIcon, RedoIcon, UndoIcon } from "./icons";
import { useReorder } from "./reorder";
import { MarkButtons, RampStrip, marksOf, type MoveMark } from "./RampStrip";
import { COPY, materialName, shadeName } from "./copy";

/** One of the window's characters, by the canvas it is on. `grey`: shown without its colours. */
export type Shown = { key: string; character: Character; grey?: true };
/** Before a palette's id in the menu of where colours are from: one is called "own" itself (Any colour). */
const FOLLOWS = "follows:";
/** How many of the colours the picture for All shows. */
const FEW = 4;
/** How many people a colour by itself is seen on. */
const SPREAD = 8;
/** How many different people the window has to show. */
export const MODELS = 32;
/**
 * The window's characters, each a different one of `people`: one in each colour the palette is had in, a few more
 * all in the colour picked by itself, and one in grey.
 */
export function lineupOf(doc: Doc, people: readonly Character[], palette: string, who?: string): Shown[] {
  const m = doc.palettes.find((x) => x.id === palette) ?? doc.palettes[0]!, colours = coloursFor(doc, m);
  const person = (i: number) => people[i % people.length] ?? doc.character;
  // What is locked to another palette takes that one along: lips are seen on the skin they belong to.
  const inColour = ({ colour, axes }: (typeof colours)[number], c: Character) => axes.reduce((x, axis) => withPicked(doc, x, axis, colour.id), c);
  const alone = colours.find((x) => x.colour.id === who);
  // By the colour, not its place: a card that is dragged keeps its person.
  const ids = colours.map((x) => x.colour.id).sort();
  return [
    ...(colours.length ? colours.map((x): Shown => ({ key: x.colour.id, character: inColour(x, person(ids.indexOf(x.colour.id))) })) : [{ key: "one", character: person(0) }]),
    ...(alone || !colours.length ? Array.from({ length: SPREAD }, (_, i): Shown => ({ key: `on:${i}`, character: alone ? inColour(alone, person(colours.length + i)) : person(1 + i) })) : []),
    { key: "grey", character: person(0), grey: true },
  ];
}

/** Near the middle a slider is at the middle: untouched is easy to find again. */
const settled = (v: number) => (Math.abs(v) < 4 ? 0 : v / 100);

/**
 * How each palette turns grey into colour. What is picked is what changes: a shade, for every colour or
 * for one, with three sliders. It edits the kit's own data, so what is seen here is what is kept, painted and exported.
 */
export function Materials({ doc, change, colourActs, only, setOnly, undo, redo, history, jump, id, choose, ask, small, ratio, reroll, closeUp, setCloseUp, close }: {
  doc: Doc;
  /** `label`: what the step is called in History. Changes with the same key are undone together. */
  change: (change: (d: Doc) => Doc, label: string, key?: string) => void;
  /** A colour itself is changed or moved, and another added, as everywhere else. */
  colourActs: Pick<ColourActions, "add" | "edit" | "move">;
  /** The colour that changes by itself, by id; absent: all of them. */
  only: string | undefined;
  setOnly: (id: string | undefined) => void;
  /** Absent: there is nothing done here to undo. */
  undo: (() => void) | undefined;
  redo: (() => void) | undefined;
  /** What was done since the window opened. */
  history: HistoryEntry[];
  jump: (index: number) => void;
  id: string;
  choose: (id: string) => void;
  ask: Ask;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  ratio: number;
  /** Other people in the pictures. */
  reroll: () => void;
  /** Absent: what the palette colours fills the picture already, there is nothing to come closer to. */
  closeUp: boolean | undefined;
  setCloseUp: (on: boolean) => void;
  close: () => void;
}) {
  const m = doc.palettes.find((x) => x.id === id) ?? doc.palettes[0]!;
  const start = DEFAULT_MATERIALS.find((x) => x.id === (m.from ?? m.id));
  const isOwn = !DEFAULT_MATERIALS.some((x) => x.id === m.id);
  const used = doc.parts.some((p) => p.layers.some((l) => !l.mask && !l.keep && materialOf(doc, l).id === m.id));
  const edit = (to: (m: Material) => Material, label: string, key?: string) => change((d) => ({ ...d, palettes: d.palettes.map((x) => (x.id === m.id ? to(x) : x)) }), COPY.stepIn(materialName(m), label), key && `${m.id}:${key}:${drag.current}`);
  /** Goes up when a slider is taken hold of: what one drag does is one undo step. */
  const drag = useRef(Date.now());
  const historyButton = useRef<HTMLButtonElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const hold = { onPointerDown: () => { drag.current++; }, onFocus: () => { drag.current++; } };

  // ----- what is picked: a shade, and who changes -----
  const [picked, setPicked] = useState("core");
  const colours = coloursFor(doc, m).map((c) => c.colour);
  /** The choice these colours are of: where another is added, and the list they are changed in. */
  const axis = coloursFor(doc, m)[0]?.axes[0];
  const listId = axis && listFor(doc, axis).id;
  const order = useReorder(colours.map((c) => c.id), (its, to, drag) => { if (listId) colourActs.move(listId, its, to, drag); });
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
    change((d) => ({ ...d, palettes: [...d.palettes, copy] }), COPY.stepNew(name));
    pickMaterial(copy.id);
  };
  const rename = async () => {
    const name = await ask.name(COPY.renameIt(materialName(m)), materialName(m));
    if (name) edit((x) => ({ ...x, name }), COPY.stepRenamed(name));
  };
  const remove = async () => {
    if (!(await ask.confirm(COPY.askDeleteMaterial(materialName(m)), COPY.remove))) return;
    const back = (doc.palettes.find((x) => x.id === start?.id) ?? doc.palettes.find((x) => x.id !== m.id))?.id;
    if (!back) return;
    pickMaterial(back);
    change((d) => withoutPalette(d, m.id, back), COPY.stepDeleted(materialName(m)));
  };
  /** What it can follow, and what it does, even if that has no colours of its own any more. */
  const leaders = doc.palettes.filter((x) => x.id === m.follows || canFollow(doc, m.id).includes(x));
  const takeFrom = (to: string) => {
    const leader = doc.palettes.find((x) => FOLLOWS + x.id === to);
    setOnly(undefined);
    change((d) => (to === "own" ? withOwnColours(d, m.id, COPY.newColour(1)) : withColoursFrom(d, m.id, leader ? { follows: leader.id } : "none")),
      COPY.stepIn(materialName(m), leader ? COPY.followsIt(materialName(leader)) : to === "own" ? COPY.stepOwnColours : COPY.stepNoColours));
  };

  const tuner = (s: Slider) => (
    <label className="tuner" key={s}>
      <b>{COPY.tuners[s].name}</b>
      <span>{COPY.tuners[s].low}</span>
      <input type="range" min={-100} max={100} step={1} value={Math.round(by[s] * 100)} aria-label={COPY.tuners[s].name} {...hold} onChange={(e) => { const to = settled(Number(e.target.value)); edit((x) => withChange(x, who, shade.id, s, to), COPY.stepTuned(title, COPY.tuners[s].name), `${who ?? ""}:${shade.id}:${s}`); }} />
      <span>{COPY.tuners[s].high}</span>
    </label>
  );
  const picture = (key: string, width: number) => <canvas aria-hidden="true" width={width} height={Math.max(1, Math.round(width / ratio))} ref={small(`tune:${key}`)} />;

  return (
    <div className="veil">
      <div className="window tuning" role="dialog" aria-label={COPY.materials}>
        <div className="heading">
          <span>{COPY.materials}</span>
          <span className="undos">
            <button ref={historyButton} className="square" title={COPY.history} aria-label={COPY.history} aria-expanded={historyOpen} aria-pressed={historyOpen} onClick={() => setHistoryOpen(!historyOpen)}><HistoryIcon /></button>
            <button className="square" title={COPY.undo} aria-label={COPY.undo} disabled={!undo} onClick={undo}><UndoIcon /></button>
            <button className="square" title={COPY.redo} aria-label={COPY.redo} disabled={!redo} onClick={redo}><RedoIcon /></button>
            <CloseButton onClick={close} />
          </span>
        </div>
        <div className="comparebar">
          <select aria-label={COPY.material2} value={m.id} onChange={(e) => pickMaterial(e.target.value)}>
            {doc.palettes.map((x) => <option key={x.id} value={x.id}>{materialName(x)}</option>)}
          </select>
          <button className="small" onClick={() => void newMaterial()}>{COPY.newMaterial}</button>
          <span className="gap" />
          {closeUp !== undefined && <button className="small withicon" aria-pressed={closeUp} onClick={() => setCloseUp(!closeUp)}><CloseUpIcon /><span>{COPY.closeUp}</span></button>}
          <button className="small withicon" title={COPY.otherPeople} onClick={reroll}><DiceIcon /><span>{COPY.random}</span></button>
        </div>
        {!used && <p className="about">{COPY.materialUnused}</p>}
        <div className="comparebar">
          <label className="check">
            <span>{COPY.coloursFrom}</span>
            <select value={m.colours?.length ? "own" : m.follows ? FOLLOWS + m.follows : "none"} onChange={(e) => takeFrom(e.target.value)}>
              <option value="own">{COPY.ownColours}</option>
              {leaders.map((x) => <option key={x.id} value={FOLLOWS + x.id}>{COPY.followsIt(materialName(x))}</option>)}
              <option value="none">{COPY.noColours}</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={!m.each} disabled={!rowsOf(doc, m)} onChange={(e) => { const each = !e.target.checked; change((d) => withEach(d, m.id, each), COPY.stepIn(materialName(m), each ? COPY.oneForEach : COPY.oneForAll)); }} />
            {COPY.oneForAll}
          </label>
        </div>

        <RampStrip ramps={ramps} marks={marks} on={shade.id} move={pickShade}>
          <MarkButtons ramps={ramps} marks={marks} on={shade.id} move={pickShade} />
        </RampStrip>

        <div className="who" role="group" aria-label={COPY.whoChanges} ref={order.box}>
          {colours.length > 0 && (
            <button aria-pressed={who === undefined} onClick={() => setOnly(undefined)}>
              <span className="few">{colours.slice(0, FEW).map((c) => <span key={c.id}>{picture(`few:${c.id}`, 120)}</span>)}</span>
              <span>{COPY.allColours}</span>
            </button>
          )}
          {colours.map((c) => (
            <div className={`whocell${order.dragging === c.id ? " dragging" : ""}`} key={c.id} data-move={c.id}>
              <button aria-pressed={who === c.id} onClick={() => setOnly(c.id)}>
                {picture(c.id, 240)}
                <span>{nameOf(c)}{isTuned(m, c.id) && ` · ${COPY.tuned}`}</span>
              </button>
              {axis && <button className="dot" style={{ background: c.colour }} title={COPY.changeColourOf(nameOf(c))} aria-label={COPY.changeColourOf(nameOf(c))} onClick={(e) => colourActs.edit(listFor(doc, axis).id, c.id, e.currentTarget.getBoundingClientRect())} />}
              {colours.length > 1 && <button className="grip" title={COPY.dragColour(nameOf(c))} aria-label={COPY.dragColour(nameOf(c))} {...order.handle(c.id)}><GripIcon /></button>}
            </div>
          ))}
          {axis && colours.length > 0 && <button className="addcolour" onClick={(e) => colourActs.add(axis, e.currentTarget.getBoundingClientRect())}><span className="dot plus">+</span><span>{COPY.addColour}</span></button>}
          {!colours.length && <div className="only">{picture("one", 240)}<span>{COPY.inColour}</span></div>}
          <div className="only">{picture("grey", 240)}<span>{COPY.inGrey}</span></div>
        </div>
        {(one || !colours.length) && (
          <div className="who seenon">
            {Array.from({ length: SPREAD }, (_, i) => <div className="only" key={i}>{picture(`on:${i}`, 240)}</div>)}
          </div>
        )}

        <div className="tunetitle">
          <span aria-live="polite">{title}</span>
          {who !== undefined && isTuned(m, who) && <button className="small" onClick={() => edit((x) => untuned(x, who), COPY.sameAsOthers)}>{COPY.sameAsOthers}</button>}
        </div>
        {SLIDERS.map(tuner)}

        <details className="fold">
          <summary>{COPY.more}</summary>
          <div className="morerows">
            <BlendFields blend={blendOf(m)} opacity={m.opacity} hold={hold} set={(to) => {
              if ("opacity" in to) edit((x) => ({ ...x, ...to }), COPY.opacity, "opacity");
              else edit(({ blend: _was, ...x }) => (to.blend === "normal" ? x : { ...x, ...to }), COPY.stepBlend(COPY.blends[to.blend]));
            }} />
            {isOwn && (
              <div className="pair">
                <button className="small" onClick={() => void rename()}>{COPY.renameShort}</button>
                <button className="small danger" onClick={() => void remove()}>{COPY.remove}</button>
              </div>
            )}
          </div>
        </details>
      </div>
      {historyOpen && <History button={historyButton} below entries={history} start={COPY.asOpened} jump={jump} close={() => setHistoryOpen(false)} />}
    </div>
  );
}
