import type { MouseEvent, ReactNode } from "react";
import { buildGroups, charactersOf, choicesOf, layersOf, oneOf, pictureKey, type Doc, type Layer, type Option, type Part } from "./kit";
import { axisOf, listFor, lockedTo } from "./lists";
import type { ColourActions } from "./ColourLists";
import type { MenuOn } from "./menus";
import { COPY, materialName } from "./copy";
import { FolderIcon, FolderPlusIcon, GearIcon, MoreIcon, PencilIcon, PlusIcon, SlidersIcon } from "./icons";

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
  /** Changes the kit: what the player can pick, and which layers are switches. */
  change: (change: (d: Doc) => Doc) => void;
  newFolder: () => void;
};

/**
 * The kit, as a list in the order things are chosen in (as Build): every part in its folder, with its options (drawn or not), its layers and the colours each can
 * have. Where a kit is planned and changed; drawing is in Draw.
 */
export function KitPanel({ tabs, doc, part, isDrawn, colours, act }: {
  tabs?: ReactNode;
  doc: Doc;
  /** The part being drawn. */
  part: Part;
  /** Whether a picture has anything painted on it, by its key. */
  isDrawn: (key: string) => boolean;
  colours: ColourActions;
  act: KitActions;
}) {
  const drawings = doc.parts.flatMap((p) => p.options.flatMap((o) => layersOf(p, o).filter((l) => !l.mask).map((l) => pictureKey(o, l))));
  const done = drawings.filter(isDrawn).length;

  const editPart = (id: string, change: (p: Part) => Part) => act.change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === id ? change(p) : p)) }));
  const layerRow = (p: Part, l: Layer) => {
    const palette = doc.palettes.find((m) => m.id === l.palette);
    const axis = l.keep ? undefined : axisOf(doc, l), list = axis ? listFor(doc, axis) : undefined;
    const follows = !l.keep && lockedTo(doc, l.palette);
    return (
      <div className="kitlayer" key={l.id}>
        <span className="kitlayername">{l.name}{l.only && <span className="status"> · {COPY.onlyOn(p.options.filter((o) => l.only!.includes(o.id)).map((o) => o.name).join(", "))}</span>}</span>
        <label className="palettepick" title={COPY.material}>
          <span>{l.keep ? COPY.keptShort : materialName(doc.palettes.find((m) => m.id === l.palette) ?? doc.palettes[0]!)}</span>
          <select aria-label={COPY.paletteOf(`${p.name} ${l.name}`)} value={l.keep ? KEEPS : l.palette} onChange={(e) => { const to = e.target.value; if (to === KEEPS) act.keep(l, true); else { if (l.keep) act.keep(l, false); act.palette(p, l, to || undefined); } }}>
            {doc.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
            <option value={KEEPS}>{COPY.keepsItsColours}</option>
            <option value="">{COPY.ownList}</option>
          </select>
        </label>
        {!l.keep && (
          <>
            <button className="bare" title={COPY.tuneShades} aria-label={`${COPY.tuneShades}: ${p.name} ${l.name}`} onClick={() => act.shades(l.palette)}><SlidersIcon /></button>
          </>
        )}
        {follows ? <span className="status kitfollows">{COPY.lockedTo(materialName(follows))}</span> : axis && list && (
          <span className="swatches kitdots">
            {list.colours.map((c) => <button key={c.id} className="dot" style={{ background: c.colour }} title={c.name} aria-label={c.name} onClick={(e) => colours.edit(list.id, c.id, e.currentTarget.getBoundingClientRect())} />)}
            <button className="dot plus" title={COPY.addColour} aria-label={`${COPY.addColour}: ${p.name} ${l.name}`} onClick={(e) => colours.add(axis, e.currentTarget.getBoundingClientRect())}>+</button>
          </span>
        )}
        <span className="kitchecks">
          {!follows && axis && list && palette && (
            <label className="check" title={COPY.playerColourAbout(materialName(palette))}>
              <input type="checkbox" checked={palette.player !== false} onChange={(e) => act.change((d) => ({ ...d, palettes: d.palettes.map((m) => (m.id === palette.id ? { ...m, player: e.target.checked ? undefined : false } : m)) }))} />
              {COPY.playerColour}
            </label>
          )}
          <label className="check" title={COPY.switchAbout}>
            <input type="checkbox" checked={!!l.optional} onChange={(e) => editPart(p.id, (x) => ({ ...x, layers: x.layers.map((y) => (y.id === l.id ? { ...y, optional: e.target.checked || undefined } : y)) }))} />
            {COPY.switchLayer}
          </label>
        </span>
      </div>
    );
  };

  const card = (p: Part) => (
    <div className={`kitpart${p.id === part.id ? " on" : ""}`} key={p.id} role="group" aria-label={p.name}>
      <div className="kithead">
        <span className="kitname">{p.name}</span>
        <button className="small withicon" onClick={() => act.draw(p)}><PencilIcon /><span>{COPY.draw}</span></button>
        <button className="bare" title={COPY.partSettings(p.name)} aria-label={COPY.partSettings(p.name)} onClick={() => act.settings(p)}><GearIcon /></button>
        <button className="bare" aria-haspopup="menu" title={COPY.menuFor(p.name)} aria-label={COPY.menuFor(p.name)} onClick={(e) => act.menu(e, { kind: "slot", id: p.id })}><MoreIcon /></button>
      </div>
      <div className="kitoptions">
        {p.options.map((o) => {
          const drawn = layersOf(p, o).some((l) => !l.mask && isDrawn(pictureKey(o, l)));
          return <button key={o.id} className={`small chip kitoption${drawn ? "" : " todo"}`} title={drawn ? COPY.drawOn(o.name) : COPY.notDrawn} onClick={() => act.draw(p, o)}><i aria-hidden="true" />{o.name}</button>;
        })}
        <button className="small chip" title={COPY.addOptionTo(p.name)} aria-label={COPY.addOptionTo(p.name)} onClick={() => act.newOption(p)}><PlusIcon /></button>
      </div>
      {choicesOf(p) > 1 && (
        <label className="check">
          <input type="checkbox" checked={p.player !== false} onChange={(e) => editPart(p.id, (x) => ({ ...x, player: e.target.checked ? undefined : false }))} />
          {COPY.playerOption(oneOf(p))}
        </label>
      )}
      {p.layers.filter((l) => !l.mask).map((l) => layerRow(p, l))}
    </div>
  );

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
