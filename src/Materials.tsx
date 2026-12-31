import { AddButton } from "./AddButton";
import { CloseButton } from "./CloseButton";
import { ContextMenu } from "./ContextMenu";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_MATERIALS, SLIDERS, rampGradient, blendOf, rampOf, rampMaterial, spotsOf, stripOf, between, MAX_SHADES, MIN_SHADES, seedRamp, type Material, type ColourRamp } from "./paint/ramp";
import type { HistoryEntry } from "./paint/painting";
import { changeOf, isReshaded, reshaded, withShadeAt, withSlider, type Slider, type Who } from "./paint/tuning";
import type { ColourActions } from "./ColourLists";
import { coloursFor, listFor, withPicked, withoutPalette, type Colour } from "./lists";
import { type Character, type Doc, type Part } from "./kit";
import type { Ask } from "./Ask";
import { BlendFields } from "./BlendFields";
import { History } from "./History";
import { CloseUpIcon, ZoomOutIcon, DiceIcon, LinkIcon, MoreIcon, GripIcon, HistoryIcon, RedoIcon, UndoIcon } from "./icons";
import { useReorder } from "./reorder";
import { MarkButtons, RampStrip, marksOf, type Mark, type MoveMark } from "./RampStrip";
import { COPY, materialName, shadeName } from "./copy";

/** One of the window's characters, by the canvas it is on. `grey`: shown without its colours. */
export type Shown = { key: string; character: Character; grey?: true };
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
  const inColour = ({ colour, axes }: (typeof colours)[number], c: Character) => axes.reduce((x, axis) => withPicked(doc, x, axis, colour.id), c);
  const alone = colours.find((x) => x.colour.id === who);
  return [
    ...(colours.length ? colours.map((x): Shown => ({ key: x.colour.id, character: inColour(x, person(0)) })) : [{ key: "one", character: person(0) }]),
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
export function Materials({ doc, change, colourActs, only, setOnly, undo, redo, history, jump, id, choose, ask, small, ratio, users, shownOn, showOn, levels, reroll, closeUp, setCloseUp, close }: {
  doc: Doc;
  /** `label`: what the step is called in History. Changes with the same key are undone together. */
  change: (change: (d: Doc) => Doc, label: string, key?: string) => void;
  /** A colour itself is changed or moved, and another added, as everywhere else. */
  colourActs: Pick<ColourActions, "add" | "edit" | "menu" | "move">;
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
  /** The features it colours, and the one it is shown on. */
  users: Part[];
  shownOn: Part | undefined;
  showOn: (p: Part) => void;
  /** The levels of the drawing it is shown on. */
  levels: ReactNode;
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
  const edit = (to: (m: Material) => Material, label: string, key?: string) => change((d) => ({ ...d, palettes: d.palettes.map((x) => (x.id === m.id ? to(x) : x)) }), COPY.stepIn(materialName(m), label), key && `${m.id}:${key}:${drag.current}`);
  /** Goes up when a slider is taken hold of: what one drag does is one undo step. */
  const drag = useRef(Date.now());
  const historyButton = useRef<HTMLButtonElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number }>(), closeMenu = useCallback(() => setMenuAt(undefined), []);
  const hold = { onPointerDown: () => { drag.current++; }, onFocus: () => { drag.current++; } };

  // ----- what is picked: a shade, and who changes -----
  const [picked, setPicked] = useState("core");
  const colours = coloursFor(doc, m).map((c) => c.colour);
  /** The choice these colours are of: where another is added, and the list they are changed in. */
  const axis = coloursFor(doc, m)[0]?.axes[0];
  const listId = axis && listFor(doc, axis).id;
  const order = useReorder(colours.map((c) => c.id), (its, to, drag) => { if (listId) colourActs.move(listId, its, to, drag); });
  const who: Who = colours.some((c) => c.id === only) ? only : undefined;
  const [linked, setLinked] = useState<string[]>([]);
  const selected = rampMaterial(m, who);
  /** The shades where they are on the strip: under the colour they have. */
  const spots = spotsOf(selected, who);
  const marks = marksOf(selected).map((x, i): Mark => ({ ...x, at: spots[i]!, grey: x.at }));
  const shade = selected.shades.find((s) => s.id === picked) ?? selected.shades.find((s) => s.id === selected.base) ?? selected.shades[0]!;
  const index = selected.shades.indexOf(shade);
  const peers = colours.filter(c => c.id !== who && rampMaterial(m,c.id).shades.some(s => s.id === shade.id));
  const targets = peers.filter(c => linked.includes(c.id));
  /** The colours picked, one or linked, whose shades aren't as the palette has them. */
  const bent = [...(who ? [who] : []), ...targets.map((c) => c.id)].filter((id) => isReshaded(m, id));
  const editShades = (next: ColourRamp, label: string, key?: string) => {
    edit((x) => who ? { ...x, colours: x.colours?.map((c) => c.id === who ? { ...c, ramp: seedRamp(next) } : c) } : { ...x, ...seedRamp(next) }, label, key);
  };
  const addShade = () => {
    const at = Math.min(index, selected.shades.length - 2);
    const left = selected.shades[at]!, right = selected.shades[at + 1]!;
    const id = crypto.randomUUID();
    const added = { id, name: COPY.newShade(selected.shades.length + 1), at: (left.at + right.at) / 2, ...between(left, right, 0.5) };
    const shades = [...selected.shades];
    shades.splice(at + 1, 0, added);
    editShades({ shades, base: selected.base }, COPY.addShade);
    setPicked(id);
  };
  const renameShade = async () => {
    const name = (await ask.name(COPY.renameShade, shadeName(shade)))?.trim();
    if (name) editShades({ base: selected.base, shades: selected.shades.map((s) => (s.id === shade.id ? { ...s, name } : s)) }, COPY.renameShade);
  };
  const by = changeOf(m, who, shade.id);
  /** A shade's grey is given once. Dragging makes its colour lighter or darker: it is the Value slider. */
  const pickShade: MoveMark = { to: (its, at) => edit((x) => withShadeAt(x, who, its, at, targets.map((c) => c.id)), COPY.stepTuned(titleOf(selected.shades.find((s) => s.id === its) ?? shade), COPY.tuners.value.name), `${who ?? ""}:${its}:value`), take: (its) => { drag.current++; setPicked(its); } };
  const nameOf = (c: Colour) => c.name || COPY.unnamedColour;
  const one = colours.find((c) => c.id === who);
  const titleOf = (s: typeof shade) => [shadeName(s), ...(one ? [COPY.onlyColour(nameOf(one))] : colours.length ? [COPY.everyColour] : [])].join(" · "), title = titleOf(shade);
  const rampIn = (c: Colour | undefined, of = m) => rampOf(of, c?.colour ?? "", c?.id);
  const ramps = one ? [rampIn(one)] : colours.length ? colours.map((c) => rampIn(c)) : [rampIn(undefined)];

  const strips = one ? [stripOf(m, one.colour, one.id)] : colours.length ? colours.map((c) => stripOf(m, c.colour, c.id)) : [stripOf(m)];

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
  const pickMaterial = (next: string) => { choose(next); setOnly(doc.palettes.find(x => x.id === next)?.colours?.[0]?.id); setLinked([]); };
  const duplicate = async () => {
    const name = await ask.name(COPY.nameMaterial, COPY.materialCopy(materialName(m)));
    if (!name) return;
    const copy: Material = { ...structuredClone(m), id: crypto.randomUUID(), name, from: m.from ?? m.id };
    change((d) => ({ ...d, palettes: [...d.palettes, copy] }), COPY.stepNew(name));
    pickMaterial(copy.id);
  };
  const rename = async () => {
    const name = await ask.name(COPY.renameIt(materialName(m)), materialName(m));
    if (name) edit((x) => ({ ...x, name }), COPY.stepRenamed(name));
  };
  const remove = async () => {
    const users = doc.parts.filter((p) => p.palette === m.id || p.layers.some((l) => l.palette === m.id));
    if (users.length) {
      await ask.tell(COPY.paletteInUse(materialName(m), users.map((p) => p.name).join(", ")));
      return;
    }
    if (!(await ask.confirm(COPY.askDeleteMaterial(materialName(m)), COPY.remove))) return;
    const back = (doc.palettes.find((x) => x.id === start?.id) ?? doc.palettes.find((x) => x.id !== m.id))?.id;
    if (!back) { close(); change((d) => ({ ...d, palettes: d.palettes.filter((x) => x.id !== m.id) }), COPY.stepDeleted(materialName(m))); return; }
    pickMaterial(back);
    change((d) => withoutPalette(d, m.id, back), COPY.stepDeleted(materialName(m)));
  };
  const tuner = (s: Slider) => (
    <label className="tuner" key={s}>
      <b>{COPY.tuners[s].name}</b>
      <span>{COPY.tuners[s].low}</span>
      <input type="range" min={-100} max={100} step={1} value={Math.round(by[s] * 100)} aria-label={COPY.tuners[s].name} {...hold} onChange={(e) => { const to = settled(Number(e.target.value)); edit((x) => withSlider(x, who, shade.id, s, to, targets.map((c) => c.id)), COPY.stepTuned(title, COPY.tuners[s].name), `${who ?? ""}:${shade.id}:${s}`); }} />
      <span>{COPY.tuners[s].high}</span>
    </label>
  );
  const picture = (key: string, width: number) => <canvas aria-hidden="true" width={width} height={Math.max(1, Math.round(width / ratio))} ref={small(`tune:${key}`)} />;

  return (
    <div className="veil">
      <div className="window tuning" role="dialog" aria-label={COPY.materials}>
        <div className="heading">
          <span>{materialName(m)}</span>
          <button className="bare" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.menuFor(materialName(m))} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuAt({ x: r.left, y: r.bottom + 2 }); }}><MoreIcon /></button>
          <span className="undos">
            {closeUp !== undefined && <button className="square" title={closeUp ? COPY.zoomOut : COPY.closeUp} aria-label={closeUp ? COPY.zoomOut : COPY.closeUp} onClick={() => setCloseUp(!closeUp)}>{closeUp ? <ZoomOutIcon /> : <CloseUpIcon />}</button>}
            <button className="square" title={COPY.random} aria-label={COPY.random} onClick={reroll}><DiceIcon /></button>
            <button ref={historyButton} className="square" title={COPY.history} aria-label={COPY.history} aria-expanded={historyOpen} aria-pressed={historyOpen} onClick={() => setHistoryOpen(!historyOpen)}><HistoryIcon /></button>
            <button className="square" title={COPY.undo} aria-label={COPY.undo} disabled={!undo} onClick={undo}><UndoIcon /></button>
            <button className="square" title={COPY.redo} aria-label={COPY.redo} disabled={!redo} onClick={redo}><RedoIcon /></button>
            <CloseButton onClick={close} />
          </span>
        </div>
        {users.length > 1 && <div className="shownon" role="group" aria-label={COPY.shownOn}>
          <span className="status">{COPY.shownOn}</span>
          {users.map((p) => <button key={p.id} className="small" aria-pressed={p === shownOn} onClick={() => showOn(p)}>{p.name}</button>)}
        </div>}
        {axis && colours.length > 0 && <div className="heading"><span>{COPY.colours}</span><AddButton label={COPY.addColour} add={(by) => colourActs.add(axis, by)} /></div>}
        <div className="who" role="group" aria-label={COPY.whoChanges} ref={order.box}>
          {colours.map((c) => (
            <div className={`whocell${order.dragging === c.id ? " dragging" : ""}`} key={c.id} data-move={c.id}>
              <button aria-pressed={who === c.id} onClick={() => {setOnly(c.id); setLinked([]);}} onContextMenu={axis ? (e) => colourActs.menu(e, axis, c.id) : undefined}>
                {picture(c.id, 240)}
                <span>{nameOf(c)}</span>
              </button>
              {axis && <button className="dot" style={{ background: c.colour }} title={COPY.tips.colour} aria-label={COPY.changeColourOf(nameOf(c))} onClick={(e) => colourActs.edit(listFor(doc, axis).id, c.id, e.currentTarget.getBoundingClientRect())} />}
              {colours.length > 1 && <button className="grip" title={COPY.tips.move} aria-label={COPY.dragColour(nameOf(c))} {...order.handle(c.id)}><GripIcon /></button>}
            </div>
          ))}
          {!colours.length && <div className="only">{picture("one", 240)}<span>{COPY.inColour}</span></div>}
          <div className="only">{picture("grey", 240)}<span>{COPY.inGrey}</span></div>
        </div>
        {levels}
        <div className="heading">
          <span>{one ? nameOf(one) : materialName(m)} · {targets.length ? (targets.length+1)+" linked ramps" : "Shading"}</span>
          {bent.length > 0 && <button className="small" style={{ marginLeft: "auto" }} onClick={() => edit((x) => bent.reduce(reshaded, x), COPY.resetShades)}>{COPY.resetShades}</button>}
          {one && peers.length > 0 && <button className="small" style={bent.length ? undefined : { marginLeft: "auto" }} onClick={() => setLinked(targets.length === peers.length ? [] : colours.map(c => c.id))}>{targets.length === peers.length ? "Unlink all" : "Link all"}</button>}
          {one && axis && <button className="bare" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.menuFor(nameOf(one))} onClick={(e) => colourActs.menu(e, axis, one.id)}><MoreIcon /></button>}
          {(one || !colours.length) && <AddButton label={COPY.addShade} disabled={selected.shades.length >= MAX_SHADES} add={addShade} />}
        </div>
        <RampStrip strip ramps={strips} marks={marks} on={shade.id} move={pickShade}>
          <MarkButtons ramps={ramps} marks={marks} on={shade.id} move={pickShade} rename={one || !colours.length ? () => void renameShade() : undefined} />
        </RampStrip>

        {one && colours.filter(c => c !== one).map(c => {
          const active = linked.includes(c.id);
          const compatible = peers.includes(c);
          return <div key={c.id} className="ramppeer">
            <button className="square" disabled={!compatible} aria-label={"Link "+nameOf(c)} title="Link" aria-pressed={active && compatible}
              onClick={() => setLinked(active ? linked.filter(id => id !== c.id) : [...linked,c.id])}><LinkIcon/></button>
            <button className="small" onClick={() => {setOnly(c.id); setLinked([]);}}>{nameOf(c)}<i style={{background:rampGradient(rampIn(c))}}/></button>
          </div>;
        })}
        <details className="fold">
          <summary>{COPY.fineTune}</summary>
        <div className="tunetitle">
          <span aria-live="polite">{title}</span>
        </div>
        {SLIDERS.map(tuner)}
        {(one || !colours.length) && <div className="morerows">
          <div className="wrap">
            <button className="small" disabled={selected.shades.length <= MIN_SHADES || shade.id === selected.base}
              onClick={() => editShades({ shades: selected.shades.filter((s) => s !== shade), base: selected.base }, COPY.removeShade)}>{COPY.removeShade}</button>
          </div>
        </div>}
        </details>

        <details className="fold">
          <summary>{COPY.more}</summary>
          <div className="morerows">
            <BlendFields blend={blendOf(m)} opacity={m.opacity} hold={hold} set={(to) => {
              if ("opacity" in to) edit((x) => ({ ...x, ...to }), COPY.opacity, "opacity");
              else edit(({ blend: _was, ...x }) => (to.blend === "normal" ? x : { ...x, ...to }), COPY.stepBlend(COPY.blends[to.blend]));
            }} />
          </div>
        </details>
      </div>
      {menuAt && <ContextMenu x={menuAt.x} y={menuAt.y} close={closeMenu} rows={[
        { name: COPY.renameOpen, pick: () => void rename() },
        { name: COPY.duplicate, pick: () => void duplicate() },
        ...(isOwn ? ["-" as const, { name: COPY.deleteOpen, danger: true, pick: () => void remove() }] : []),
      ]} />}
      {historyOpen && <History button={historyButton} below entries={history} start={COPY.asOpened} jump={jump} close={() => setHistoryOpen(false)} />}
    </div>
  );
}
