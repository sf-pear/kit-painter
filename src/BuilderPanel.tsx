import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { oneOf, slotList, wornOf, type Doc, type Layer, type Option, type Part } from "./kit";
import type { MenuOn } from "./menus";
import { COPY, materialName } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, CopyIcon, EraserIcon, EyeIcon, EyeOffIcon, FoldAwayIcon, FolderIcon, FolderPlusIcon, GearIcon, GripIcon, GuideIcon, LayersIcon, MaskIcon, MoreIcon, OnlyIcon, PinIcon, PlusIcon, RenameIcon, TrashIcon } from "./icons";
import { canHide, folderKey } from "./showing";

export type BuilderActions = {
  fold: () => void;
  layerOrder: () => void;
  addSlot: () => void;
  /** Goes to a slot, to draw on it; on one of its layers, or the front one. */
  choose: (p: Part, l?: Layer) => void;
  settings: () => void;
  /** Hides slots while drawing, by id, or shows them when they all are hidden. */
  hide: (ids: string[]) => void;
  hideLayer: (id: string) => void;
  /** Shows only this slot, or folder, by name; or everything again. */
  only: (what: Part | string) => void;
  tap: (o: Option) => void;
  takeOff: () => void;
  newOption: () => void;
  duplicate: () => void;
  guide: () => void;
  rename: () => void;
  clear: () => void;
  remove: () => void;
  strength: (v: number) => void;
  /** A layer is coloured by another palette, by id; none given: by a new one of its own. */
  palette: (p: Part, l: Layer, id?: string) => void;
  /** Opens a menu: where the pointer is, or under the button pressed. */
  menu: (e: MouseEvent, on: MenuOn) => void;
  keepFolder: (name: string) => void;
  newFolder: () => void;
  toFolder: (partId: string, folder: string) => void;
  /** Reorders a slot (and its drawn layers in `doc.stack`) to another slot's position, in that slot's folder. */
  reorder: (fromPartId: string, toPartId: string) => void;
};

/** Draw's right side, in two sections: what the chosen slot can wear, and the slots as a list of layers. */
export function BuilderPanel({ tabs, doc, part, layer, option, open, setOpen, folded, foldGroup, unseen, alone, reference, canDraw, small, thumb, slider, act }: {
  /** Above everything: the switch between this panel and the character's. */
  tabs?: ReactNode;
  doc: Doc;
  part: Part;
  layer: Layer;
  /** The option being drawn. */
  option: Option | undefined;
  /** Whether the chosen slot's options are shown. */
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The headings folded away. */
  folded: ReadonlySet<string>;
  foldGroup: (name: string) => void;
  /** The slots and layers that don't show on the canvas just now. */
  unseen: ReadonlySet<string>;
  /** The slot or folder "Show only" is on for. */
  alone: string | undefined;
  /** The option used as a guide. */
  reference: string | undefined;
  canDraw: boolean;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  /** The size of an option's little picture. */
  thumb: number;
  slider: (name: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => ReactNode;
  act: BuilderActions;
}) {
  const c = doc.character, worn = wornOf(c, part);
  const [dragId, setDragId] = useState<string>();
  const [overId, setOverId] = useState<string>();

  // The row being drawn on stays in sight.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { void row.current?.scrollIntoView({ block: "nearest" }); }, [part.id, layer.id, open, doc.parts.length]);

  const tool = (name: string, icon: ReactNode, run: () => void, more: { disabled?: boolean; on?: boolean; about?: string | undefined } = {}) => (
    <button className="bare" title={more.about ?? name} aria-label={name} disabled={more.disabled} aria-pressed={more.on} onClick={run}>{icon}</button>
  );
  /** An eye: hides something, or shows it. `fixed`: why it can't be hidden. */
  const eye = (name: string, off: boolean, disabled: boolean, tap: () => void, fixed?: string) => {
    const label = fixed ?? (off ? COPY.showPart(name) : COPY.hidePart(name));
    return <button className="bare eye" disabled={disabled || !!fixed} aria-pressed={off} title={label} aria-label={label} onClick={tap}>{off ? <EyeOffIcon /> : <EyeIcon />}</button>;
  };
  /** Beside the eye: shows only this slot or folder, with the base. */
  const onlyButton = (name: string, what: Part | string, disabled: boolean) => (
    <button className="bare only" disabled={disabled} aria-pressed={alone === (typeof what === "string" ? folderKey(what) : what.id)} title={COPY.showOnlyIt(name)} aria-label={COPY.showOnlyIt(name)} onClick={() => act.only(what)}><OnlyIcon /></button>
  );

  /** The same menu as a right-click, for a finger. */
  const more = (name: string, on: MenuOn) => <button className="bare more" aria-haspopup="menu" title={COPY.menuFor(name)} aria-label={COPY.menuFor(name)} onClick={(e) => act.menu(e, on)}><MoreIcon /></button>;

  /** A layer's palette, by name: a menu of the kit's palettes, and a new one. An opening has none. */
  const palette = (p: Part, l: Layer) => l.mask ? null : l.keep ? <span className="palettepick kept">{COPY.keptShort}</span> : (
    // The name is what shows, so it is as wide as its name; the menu lies over it.
    <label className="palettepick" title={COPY.material}>
      <span>{materialName(doc.palettes.find((m) => m.id === l.palette) ?? doc.palettes[0]!)}</span><ChevronDownIcon />
      <select aria-label={COPY.paletteOf(p.layers.length > 1 ? `${p.name} ${l.name}` : p.name)} value={l.palette} onChange={(e) => act.palette(p, l, e.target.value || undefined)}>
        {doc.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
        <option value="">{COPY.ownList}</option>
      </select>
    </label>
  );

  const slot = (p: Part, inGroup = false) => {
    const on = wornOf(c, p), chosen = p.id === part.id, off = unseen.has(p.id), many = p.layers.length > 1;
    const deep = inGroup ? " in1" : "";
    return (
      <div
        className="slot"
        key={p.id}
        draggable
        onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); setDragId(p.id); }}
        onDragOver={(e) => { if (dragId && dragId !== p.id) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOverId(p.id); } }}
        onDragLeave={() => { if (overId === p.id) setOverId(undefined); }}
        onDrop={(e) => {
          e.preventDefault();
          const from = dragId ?? e.dataTransfer.getData("text/plain");
          setDragId(undefined); setOverId(undefined);
          if (from && from !== p.id) act.reorder(from, p.id);
        }}
        onDragEnd={() => { setDragId(undefined); setOverId(undefined); }}
      >
        <div className={`layerline${deep}${chosen ? (many ? " open" : " on") : ""}${off || !on.length ? " off" : ""}${overId === p.id ? " dropover" : ""}`} ref={chosen && !many ? row : undefined}>
          {eye(p.name, off, !on.length, () => act.hide([p.id]), chosen ? COPY.drawnAlways(p.name) : undefined)}
          {onlyButton(p.name, p, !on.length)}
          <button className="linename" aria-current={(chosen && !many) || undefined} onClick={() => act.choose(p)} onContextMenu={(e) => act.menu(e, { kind: "slot", id: p.id })}>
            <canvas className="mini" width={72} height={72} ref={small(`slot:${p.id}`)} />
            <span className="names"><span>{p.name}</span><span className="worn">{on.length ? on.map((o) => o.name).join(", ") : COPY.none}</span></span>
          </button>
          {!many && palette(p, p.layers[0]!)}
          {chosen && more(p.name, { kind: "slot", id: p.id })}
          <span className="grip" title={COPY.dragLayer(p.name)} aria-hidden="true"><GripIcon /></span>
        </div>
        {/* Front first, as they lie. */}
        {many && [...p.layers].reverse().map((l) => {
          const here = chosen && l.id === layer.id, gone = off || unseen.has(l.id);
          const isMask = !!l.mask || l.palette === "lipstick";
          return (
            <div key={l.id} className={`layerline sub${deep}${here ? " on" : ""}${gone || !on.length ? " off" : ""}`} ref={here ? row : undefined}>
              {l.mask ? <span className="noeye" /> : eye(`${p.name} ${l.name}`, gone, off || !on.length, () => act.hideLayer(l.id), here ? COPY.drawnAlways(l.name) : undefined)}
              <button className="linename" aria-current={here || undefined} onClick={() => act.choose(p, l)} onContextMenu={(e) => act.menu(e, { kind: "layer", id: l.id })}>
                <canvas className="mini" width={72} height={72} ref={small(`layer:${l.id}`)} />
                <span className="names"><span>{l.name}{isMask && <span className="maskbadge"><MaskIcon />{COPY.maskBadge}</span>}</span></span>
              </button>
              {palette(p, l)}
              {here && more(`${p.name} ${l.name}`, { kind: "layer", id: l.id })}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside className="side builder">
      {tabs}
      <section className="panelpart wears">
        <header className="partbar">
          <button className="bare" aria-expanded={open} title={open ? COPY.foldPanel : COPY.showPanel} onClick={() => setOpen(!open)}>{open ? <ChevronDownIcon /> : <ChevronRightIcon />}</button>
          <select
            className="slotpick"
            aria-label={COPY.category}
            value={part.id}
            onChange={(e) => { const next = doc.parts.find((x) => x.id === e.target.value); if (next) act.choose(next); }}
          >
            {slotList(doc).filter((g) => g.parts.length).map((g) => (
              g.name ? (
                <optgroup key={g.name} label={g.name}>
                  {g.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </optgroup>
              ) : (
                g.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)
              )
            ))}
          </select>
          <span className="barabout">{option?.name ?? COPY.none}</span>
          {tool(COPY.foldPanel, <FoldAwayIcon />, act.fold)}
        </header>
        {open && (
          <>
            <div className="partbody">
              {part.fades && slider(COPY.partStrength, Math.round((c.fades?.[part.id] ?? 1) * 100), 0, 100, (v) => act.strength(v / 100), `${Math.round((c.fades?.[part.id] ?? 1) * 100)}%`)}
              <div className="tiles">
                {part.canBeEmpty && !part.many && (
                  <button className="option" aria-pressed={!option} onClick={act.takeOff}><span className="empty" /><span>{COPY.none}</span></button>
                )}
                {part.options.map((o) => (
                  <div className="tile" key={o.id}>
                    <button title={o.name} className={`option${o.id === option?.id ? " drawing" : ""}`} aria-pressed={worn.some((w) => w.id === o.id)} onClick={() => act.tap(o)} onContextMenu={(e) => act.menu(e, { kind: "option", id: o.id })}>
                      <canvas width={thumb} height={thumb} ref={small(`option:${o.id}`)} /><span>{o.name}</span>
                      {reference === o.id && <span className="reftag">{COPY.reference}</span>}
                    </button>
                    {o.id === option?.id && more(o.name, { kind: "option", id: o.id })}
                  </div>
                ))}
                <button className="option add" onClick={act.newOption}><span className="empty">+</span><span>{COPY.newOne(oneOf(part))}</span></button>
              </div>
            </div>
            <footer className="parttools">
              {tool(COPY.useAsGuide, <GuideIcon />, act.guide, { disabled: !option, on: !!option && reference === option.id, about: option && (reference === option.id ? COPY.stopGuide(option.name) : COPY.useAsGuideAbout(option.name)) })}
              {tool(COPY.duplicate, <CopyIcon />, act.duplicate, { disabled: !option, about: option && COPY.copyOf(option.name) })}
              {tool(COPY.rename, <RenameIcon />, act.rename, { disabled: !option, about: option && COPY.renameIt(option.name) })}
              {tool(COPY.clearLayerShort, <EraserIcon />, act.clear, { disabled: !canDraw })}
              <span className="gap" />
              {tool(COPY.remove, <TrashIcon />, act.remove, { disabled: !option || part.options.length < 2, about: option && COPY.deleteIt(option.name) })}
            </footer>
          </>
        )}
      </section>

      <section className="panelpart slotspart">
        <header className="partbar">
          <span className="barname">{COPY.slots}</span>
        </header>
        <div className="layerlist">
          {/* Front on top, back on bottom — matching Photoshop/Procreate and Layer Order. Slots in no folder come before the folders. */}
          {slotList(doc).map((g) => {
            const name = g.name;
            if (!name) return g.parts.map((p) => slot(p));
            const shown = !folded.has(name), wearing = g.parts.filter((p) => wornOf(c, p).length), can = wearing.filter((p) => canHide(doc, p));
            const menu: MenuOn = { kind: "folder", name };
            // The eye says what a tap does: the slot being drawn stays, so it doesn't count there.
            const gone = can.length > 0 && can.every((p) => unseen.has(p.id)), off = wearing.length > 0 && wearing.every((p) => unseen.has(p.id));
            return (
              <div role="group" aria-label={name} key={folderKey(name)}>
                <div
                  className={`layerline folder${off ? " off" : ""}${!shown && g.parts.includes(part) ? " open" : ""}${overId === folderKey(name) ? " dropinto" : ""}`}
                  onDragOver={(e) => { if (dragId) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOverId(folderKey(name)); } }}
                  onDragLeave={() => { if (overId === folderKey(name)) setOverId(undefined); }}
                  onDrop={(e) => { e.preventDefault(); if (dragId) act.toFolder(dragId, name); setDragId(undefined); setOverId(undefined); }}
                >
                  {eye(name, gone, !can.length, () => act.hide(can.map((p) => p.id)))}
                  {onlyButton(name, name, !wearing.length)}
                  <button className="linename" aria-expanded={shown} onClick={() => foldGroup(name)} onContextMenu={(e) => act.menu(e, menu)}>{shown ? <ChevronDownIcon /> : <ChevronRightIcon />}<FolderIcon /><span className="names"><span>{name}</span></span></button>
                  <button className="bare pin" aria-pressed={!!g.keep} title={`${COPY.keepShowingIt(name)}${g.keep ? " (Shift+S)" : ""}`} aria-label={COPY.keepShowingIt(name)} onClick={() => act.keepFolder(name)}><PinIcon /></button>
                  {more(name, menu)}
                </div>
                {shown && g.parts.map((p) => slot(p, true))}
              </div>
            );
          })}
        </div>
        <footer className="parttools">
          <span className="gap" />
          {tool(COPY.newFolder, <FolderPlusIcon />, act.newFolder)}
          {tool(COPY.partSettings(part.name), <GearIcon />, act.settings)}
          {tool(COPY.layerOrder, <LayersIcon />, act.layerOrder)}
          {tool(COPY.addPart, <PlusIcon />, act.addSlot)}
        </footer>
      </section>
    </aside>
  );
}
