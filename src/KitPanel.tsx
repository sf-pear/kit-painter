import { useState, type MouseEvent, type ReactNode } from "react";
import { buildGroups, charactersOf, wornOf, layersOf, pictureKey, type Doc, type Option, type Part } from "./kit";
import { rowsOf } from "./lists";

import type { MenuOn } from "./menus";
import { COPY, materialName } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, FolderIcon, FolderPlusIcon, GearIcon, MoreIcon, PencilIcon, PlusIcon, SlidersIcon } from "./icons";

export type KitActions = {
  /** Goes to Draw on a part: on one of its options, or the one worn. */
  draw: (p: Part, o?: Option) => void;
  /** A new option of a part, then Draw on it. */
  newOption: (p: Part) => void;
  assign: (p: Part, id?: string) => void;
  preview: (p: Part, o: Option) => void;
  createPalette: (p?: Part) => void;

  /** Opens a part's settings: its layers, and how it is worn. */
  settings: (p: Part) => void;
  /** Opens the shades of a palette. */
  shades: (paletteId: string) => void;
  menu: (e: MouseEvent, on: MenuOn) => void;
  newPart: (folder?: string) => void;
  /** Changes the kit: what the player can change in the game. */
  change: (change: (d: Doc) => Doc) => void;
  newFolder: () => void;
  /** A folder one place up or down, here and in Build. */
  moveFolder: (name: string, by: -1 | 1) => void;
};

function Dots({ doc, id }: { doc: Doc; id?: string }) {
  const m = doc.palettes.find(x => x.id === id);
  return <span className="kitdots">{rowsOf(doc,m)?.colours?.slice(0,8).map(c => <i key={c.id} title={c.name} style={{background:c.colour}} />)}</span>;
}

function PalettePicker({ doc, p, act }: { doc: Doc; p: Part; act: KitActions }) {
  const [query, search] = useState("");
  const id = p.palette || p.layers.find(l => !l.keep && !l.mask)?.palette;
  const m = doc.palettes.find(x => x.id === id);
  return <details className="palettepick">
    <summary>Palette <Dots doc={doc} id={id} />{m ? materialName(m) : "Unassigned"}</summary>
    <input type="search" aria-label="Search palettes" placeholder="Search palettes" value={query} onChange={e => search(e.target.value)} />
    <div onClick={e => { if ((e.target as HTMLElement).closest("button")) { e.currentTarget.closest("details")!.open = false; search(""); } }}>
      <button className="small withicon" onClick={() => act.createPalette(p)}><PlusIcon/>New palette</button>
      {m && <button className="small" onClick={() => act.assign(p)}>Unassigned</button>}
      {doc.palettes.filter(x => materialName(x).toLowerCase().includes(query.trim().toLowerCase())).map(x =>
        <button key={x.id} className="small withicon" aria-pressed={x === m} onClick={() => { if(x !== m) act.assign(p,x.id); }}>{materialName(x)}<Dots doc={doc} id={x.id}/></button>)}
    </div>
  </details>;
}

export function KitPanel({ tabs, doc, part, isDrawn, small, act, section, select, order }: {
  section: string;
  select: (section: string) => void;
  order: ReactNode;
  tabs?: ReactNode;
  doc: Doc;
  /** The part being drawn. */
  part: Part;
  /** Whether a picture has anything painted on it, by its key. */
  isDrawn: (key: string) => boolean;
  /** A small picture, by its key. */
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  act: KitActions;
}) {
  const [openId, setOpenId] = useState<string | undefined>(part.id);
  const drawnOption = (p: Part, o: Option) => layersOf(p, o).some((l) => !l.mask && isDrawn(pictureKey(o, l)));
  const drawings = doc.parts.flatMap((p) => p.options.flatMap((o) => layersOf(p, o).filter((l) => !l.mask).map((l) => pictureKey(o, l))));
  const done = drawings.filter(isDrawn).length;
  const card = (p: Part) => {
    const open = p.id === openId, todo = p.options.filter((o) => !drawnOption(p, o)).length;
    return (
      <div className={`kitpart${open ? " open" : ""}`} key={p.id} role="group" aria-label={p.name}>
        <div className="kithead">
          <button className="kitline" aria-expanded={open} onClick={() => setOpenId(open ? undefined : p.id)}>
            {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
            <canvas className="mini" width={72} height={72} ref={small(`slot:${p.id}`)} />
            <span className="names"><span className="kitname">{p.name}</span><span className="worn">{p.options.length} {p.options.length === 1 ? "option" : "options"}{todo > 0 && <em> · {COPY.notDrawnCount(todo)}</em>}</span></span>
          </button>
        </div>
        {open && (<>
          <div className="kitsection">
            <div className="heading"><span>Options</span><button className="small withicon" onClick={() => act.newOption(p)}><PlusIcon/>New option</button></div>
            {p.options.map(o => <div className="kithead" key={o.id}>
              <button className="kitline" aria-pressed={wornOf(doc.character,p).includes(o)} onClick={() => act.preview(p,o)}>
                <canvas width={96} height={96} className="mini" ref={small('build:'+o.id)} />
                {o.name}{!drawnOption(p,o) && <em>{COPY.notDrawn}</em>}
              </button>
              <button className="bare" title={COPY.drawOn(o.name)} aria-label={COPY.drawOn(o.name)} onClick={() => act.draw(p,o)}><PencilIcon/></button>
            </div>)}
          </div>
          <div className="kitsection">
            {p.layers.some(l => !l.mask && !l.keep) && <PalettePicker doc={doc} p={p} act={act}/>}
            {!p.many && <label className="check"><input type="checkbox" checked={!!p.canBeEmpty} onChange={e => {
              const allow = e.target.checked;
              act.change(d => ({...d, parts:d.parts.map(x => x.id === p.id ? {...x,canBeEmpty:allow} : x)}));
            }}/>Allow none</label>}
          </div>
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
      <div className="pill wide kitnav">{["Features","Palettes","Layer order"].map(name => <button key={name} className="small" aria-pressed={section === name} onClick={() => select(name)}>{name}</button>)}</div>
      {section === "Layer order" ? order : section === "Palettes" ? <>
        <button className="withicon" onClick={() => act.createPalette()}><PlusIcon/>New palette</button>
        {doc.palettes.map(m => <button key={m.id} className="withicon paletteitem" onClick={() => act.shades(m.id)}>
          {materialName(m)}<Dots doc={doc} id={m.id}/><SlidersIcon/>
        </button>)}
      </> : <>
      <div className="pair">
        <button className="withicon" onClick={() => act.newPart()}><PlusIcon /><span>{COPY.addPart}</span></button>
        <button className="withicon" onClick={act.newFolder}><FolderPlusIcon /><span>{COPY.newFolder}</span></button>
      </div>
      <p className="about kitsum">{COPY.kitSum(doc.parts.length, done, drawings.length)}<br />{COPY.kitCharacters(charactersOf(doc))}</p>
      {buildGroups(doc).map((g, i, all) => (g.name ? (
        <div className="kitfolder" role="group" aria-label={g.name} key={`folder:${g.name}`}>
          <div className="kithead folder">
            <FolderIcon /><span className="kitname">{g.name}</span>
            <button className="bare" title={COPY.moveUp} aria-label={`${g.name}: ${COPY.moveUp}`} disabled={!all[i - 1]?.name} onClick={() => act.moveFolder(g.name!, -1)}><ChevronUpIcon /></button>
            <button className="bare" title={COPY.moveDown} aria-label={`${g.name}: ${COPY.moveDown}`} disabled={i === all.length - 1} onClick={() => act.moveFolder(g.name!, 1)}><ChevronDownIcon /></button>
            <button className="bare" title={COPY.addPartTo(g.name)} aria-label={COPY.addPartTo(g.name)} onClick={() => act.newPart(g.name)}><PlusIcon /></button>
            <button className="bare" aria-haspopup="menu" title={COPY.menuFor(g.name)} aria-label={COPY.menuFor(g.name)} onClick={(e) => act.menu(e, { kind: "folder", name: g.name! })}><MoreIcon /></button>
          </div>
          {g.parts.map(card)}
        </div>
      ) : g.parts.map(card)))}
      </>}
    </aside>
  );
}
