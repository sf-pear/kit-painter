import { useState, type MouseEvent, type ReactNode } from "react";
import { buildGroups, charactersOf, choicesOf, layersOf, oneOf, pictureKey, type Doc, type Layer, type Option, type Part } from "./kit";
import { axisOf, canLock, listFor, lockedTo } from "./lists";
import type { ColourActions } from "./ColourLists";
import type { MenuOn } from "./menus";
import { COPY, materialName } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, FolderIcon, FolderPlusIcon, GearIcon, MoreIcon, PencilIcon, PlusIcon, SlidersIcon } from "./icons";

/** In the menu of palettes: no palette, the layer keeps the colours it is painted in. */
const KEEPS = "keep:";

export type KitActions = {
  /** Goes to Draw on a part: on one of its options, or the one worn. */
  draw: (p: Part, o?: Option) => void;
  /** A new option of a part, then Draw on it. */
  newOption: (p: Part) => void;
  /** A layer is coloured by another palette, by id; none given: by a new one of its own. */
  palette: (p: Part, l: Layer, id?: string) => void;
  /** Opens a part's settings: its layers, and how it is worn. */
  settings: (p: Part) => void;
  /** Opens the shades of a palette. */
  shades: (paletteId: string) => void;
  /** Makes a layer keep the colours it is painted in, or takes them out. */
  keep: (l: Layer, keep: boolean) => void;
  menu: (e: MouseEvent, on: MenuOn) => void;
  newPart: (folder?: string) => void;
  /** Changes the kit: what the player can change in the game. */
  change: (change: (d: Doc) => Doc) => void;
  newFolder: () => void;
};

/**
 * The kit, as a list in the order things are chosen in (as Build): every part in its folder, one line each. One is
 * open at a time: its options (the ones not drawn say so), its layers and the colours each can have, and what the
 * player can change in the game. Where a kit is planned and changed; drawing is in Draw.
 */
export function KitPanel({ tabs, doc, part, isDrawn, colours, small, act }: {
  tabs?: ReactNode;
  doc: Doc;
  /** The part being drawn. */
  part: Part;
  /** Whether a picture has anything painted on it, by its key. */
  isDrawn: (key: string) => boolean;
  colours: ColourActions;
  /** A small picture, by its key. */
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  act: KitActions;
}) {
  const [openId, setOpenId] = useState<string | undefined>(part.id);
  const drawnOption = (p: Part, o: Option) => layersOf(p, o).some((l) => !l.mask && isDrawn(pictureKey(o, l)));
  const drawings = doc.parts.flatMap((p) => p.options.flatMap((o) => layersOf(p, o).filter((l) => !l.mask).map((l) => pictureKey(o, l))));
  const done = drawings.filter(isDrawn).length;
  const editPart = (id: string, change: (p: Part) => Part) => act.change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === id ? change(p) : p)) }));
  /** Pressed: the player can. */
  const can = (name: string, on: boolean, set: (on: boolean) => void, about?: string) => <button key={name} className="small chip" aria-pressed={on} title={about} onClick={() => set(!on)}>{name}</button>;

  const layerRow = (p: Part, l: Layer) => {
    const axis = l.keep ? undefined : axisOf(doc, l), list = axis ? listFor(doc, axis) : undefined;
    const follows = !l.keep && lockedTo(doc, l.palette);
    return (
      <div className="kitlayer" key={l.id}>
        <span className="kitlayername">{l.name}{l.only && <span className="status"> · {COPY.onlyOn(p.options.filter((o) => l.only!.includes(o.id)).map((o) => o.name).join(", "))}</span>}{l.optional && <span className="status"> · {COPY.switchLayer}</span>}</span>
        <label className="palettepick" title={COPY.material}>
          <span>{l.keep ? COPY.keptShort : materialName(doc.palettes.find((m) => m.id === l.palette) ?? doc.palettes[0]!)}</span><ChevronDownIcon />
          <select aria-label={COPY.paletteOf(`${p.name} ${l.name}`)} value={l.keep ? KEEPS : l.palette} onChange={(e) => { const to = e.target.value; if (to === KEEPS) act.keep(l, true); else { if (l.keep) act.keep(l, false); act.palette(p, l, to || undefined); } }}>
            {doc.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
            <option value={KEEPS}>{COPY.keepsItsColours}</option>
            <option value="">{COPY.ownList}</option>
          </select>
        </label>
        {!l.keep && <button className="bare" title={COPY.tuneShades} aria-label={`${COPY.tuneShades}: ${p.name} ${l.name}`} onClick={() => act.shades(l.palette)}><SlidersIcon /></button>}
        <button className="bare" aria-haspopup="menu" title={COPY.menuFor(l.name)} aria-label={COPY.menuFor(`${p.name} ${l.name}`)} onClick={(e) => act.menu(e, { kind: "layer", id: l.id })}><MoreIcon /></button>
        {follows ? <span className="status kitfollows">{COPY.lockedTo(materialName(follows))}</span> : axis && list && (
          <span className="swatches kitdots">
            {list.colours.map((c) => <button key={c.id} className="dot" style={{ background: c.colour }} title={c.name} aria-label={c.name} onClick={(e) => colours.edit(list.id, c.id, e.currentTarget.getBoundingClientRect())} />)}
            <button className="dot plus" title={COPY.addColour} aria-label={`${COPY.addColour}: ${p.name} ${l.name}`} onClick={(e) => colours.add(axis, e.currentTarget.getBoundingClientRect())}>+</button>
          </span>
        )}
      </div>
    );
  };

  /** What the player can change of a part: which option, each colour that is its own, having none, and its switches. */
  const inGame = (p: Part) => {
    const layers = p.layers.filter((l) => !l.mask);
    // A palette's colour is one choice however many layers have it; what follows another is not a choice.
    const palettes = [...new Map(layers.filter((l) => !l.keep && axisOf(doc, l) && !canLock(doc, l.palette)).map((l) => [l.palette, doc.palettes.find((m) => m.id === l.palette)!])).values()].filter(Boolean);
    const chips = [
      ...(p.options.length > 1 || p.canBeEmpty ? [can(COPY.playerOption(oneOf(p)), p.player !== false && choicesOf(p) > 1, (on) => editPart(p.id, (x) => ({ ...x, player: on ? undefined : false })))] : []),
      ...palettes.map((m) => can(COPY.playerColour(materialName(m)), m.player !== false, (on) => act.change((d) => ({ ...d, palettes: d.palettes.map((x) => (x.id === m.id ? { ...x, player: on ? undefined : false } : x)) })), COPY.playerColourAbout(materialName(m)))),
      ...(p.many ? [] : [can(COPY.playerNone, !!p.canBeEmpty, (on) => editPart(p.id, (x) => ({ ...x, canBeEmpty: on || undefined })))]),
      ...layers.filter((l) => l.optional).map((l) => can(COPY.playerSwitch(l.name), true, () => editPart(p.id, (x) => ({ ...x, layers: x.layers.map((y) => (y.id === l.id ? { ...y, optional: undefined } : y)) })))),
    ];
    return (
      <div className="kitsection">
        <div className="heading" title={COPY.inGameAbout}><span>{COPY.inGame}</span></div>
        <div className="wrap">{chips}</div>
      </div>
    );
  };

  const card = (p: Part) => {
    const open = p.id === openId, todo = p.options.filter((o) => !drawnOption(p, o)).length;
    return (
      <div className={`kitpart${open ? " open" : ""}`} key={p.id} role="group" aria-label={p.name}>
        <div className="kithead">
          <button className="kitline" aria-expanded={open} onClick={() => setOpenId(open ? undefined : p.id)}>
            {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
            <canvas className="mini" width={72} height={72} ref={small(`slot:${p.id}`)} />
            <span className="names"><span className="kitname">{p.name}</span><span className="worn">{COPY.optionsOf(p.options.length, oneOf(p))}{todo > 0 && <em> · {COPY.notDrawnCount(todo)}</em>}</span></span>
          </button>
          <button className="bare" title={COPY.drawOn(p.name)} aria-label={COPY.drawOn(p.name)} onClick={() => act.draw(p)}><PencilIcon /></button>
        </div>
        {open && (
          <>
            <div className="kitsection">
              <div className="heading"><span>{COPY.kitOptions}</span></div>
              <div className="kitoptions">
                {p.options.map((o) => (
                  <button key={o.id} className="small chip kitoption" title={COPY.drawOn(o.name)} onClick={() => act.draw(p, o)}>{o.name}{!drawnOption(p, o) && <em>{COPY.notDrawn}</em>}</button>
                ))}
                <button className="small chip withicon" onClick={() => act.newOption(p)}><PlusIcon /><span>{COPY.newOne(oneOf(p))}</span></button>
              </div>
            </div>
            <div className="kitsection">
              <div className="heading"><span>{COPY.kitLayers}</span></div>
              {p.layers.filter((l) => !l.mask).map((l) => layerRow(p, l))}
            </div>
            {inGame(p)}
            <div className="kitfoot">
              <button className="small withicon" onClick={() => act.settings(p)}><GearIcon /><span>{COPY.settingsShort}</span></button>
              <span className="gap" />
              <button className="bare" aria-haspopup="menu" title={COPY.menuFor(p.name)} aria-label={COPY.menuFor(p.name)} onClick={(e) => act.menu(e, { kind: "slot", id: p.id })}><MoreIcon /></button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <aside className="side kit">
      {tabs}
      <p className="about kitsum">{COPY.kitSum(doc.parts.length, done, drawings.length)}<br />{COPY.kitCharacters(charactersOf(doc))}</p>
      {buildGroups(doc).map((g) => (g.name ? (
        <div className="kitfolder" role="group" aria-label={g.name} key={`folder:${g.name}`}>
          <div className="kithead folder">
            <FolderIcon /><span className="kitname">{g.name}</span>
            <button className="bare" title={COPY.addPartTo(g.name)} aria-label={COPY.addPartTo(g.name)} onClick={() => act.newPart(g.name)}><PlusIcon /></button>
            <button className="bare" aria-haspopup="menu" title={COPY.menuFor(g.name)} aria-label={COPY.menuFor(g.name)} onClick={(e) => act.menu(e, { kind: "folder", name: g.name! })}><MoreIcon /></button>
          </div>
          {g.parts.map(card)}
        </div>
      ) : g.parts.map(card)))}
      <div className="pair">
        <button className="withicon" onClick={() => act.newPart()}><PlusIcon /><span>{COPY.addPart}</span></button>
        <button className="withicon" onClick={act.newFolder}><FolderPlusIcon /><span>{COPY.newFolder}</span></button>
      </div>
    </aside>
  );
}
