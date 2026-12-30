import { useState, type MouseEvent, type ReactNode } from "react";
import { artworkParts, slotList, wornOf, type Doc, type Layer, type Option, type Part } from "./kit";
import type { MenuOn } from "./menus";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, EyeIcon, EyeOffIcon, FoldAwayIcon, FolderIcon, GearIcon, GripIcon, MaskIcon, MoreIcon, OnlyIcon, PinIcon, PlusIcon } from "./icons";
import { canHide, folderKey } from "./showing";

export type BuilderActions = {
  fold: () => void;
  swap: (p: Part, from: Option, to: Option) => void;
  /** Goes to a slot, to draw on it; on one of its layers, or the front one. */
  choose: (p: Part, o: Option, l?: Layer) => void;
  settings: () => void;
  /** Hides slots while drawing, by id, or shows them when they all are hidden. */
  hide: (ids: string[]) => void;
  hideLayer: (id: string) => void;
  /** Shows only this slot, or folder, by name; or everything again. */
  only: (what: Part | string) => void;
  /** A layer only the option being drawn has. */
  newLayer: (newPart?: boolean) => void;
  renamePart: (id: string) => void;
  /** Opens a menu: where the pointer is, or under the button pressed. */
  menu: (e: MouseEvent, on: MenuOn) => void;
  keepFolder: (name: string) => void;
  toFolder: (partId: string, folder: string) => void;
  /** Reorders a slot to another slot's position, in that slot's folder. */
  reorder: (fromPartId: string, toPartId: string) => void;
};

/** The current drawing above the parts equipped in Build. Swapping a background item leaves the brush target alone. */
export function BuilderPanel({ tabs, doc, part, layer, option, open, setOpen, folded, foldGroup, unseen, alone, preview, small, act }: {
  tabs?: ReactNode;
  doc: Doc;
  part: Part;
  layer: Layer;
  /** The option being drawn. */
  option: Option | undefined;
  /** Whether the isolated preview is shown. */
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The headings folded away. */
  folded: ReadonlySet<string>;
  foldGroup: (name: string) => void;
  /** The slots and layers that don't show on the canvas just now. */
  unseen: ReadonlySet<string>;
  /** The slot or folder "Show only" is on for. */
  alone: string | undefined;
  preview: ReactNode;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  act: BuilderActions;
}) {
  const c = doc.character;
  const groups = option ? artworkParts(doc, part, option) : [];
  const [dragId, setDragId] = useState<string>();
  const [overId, setOverId] = useState<string>();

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

  const picker = (p: Part, o: Option) => {
    const worn = wornOf(c, p);
    const choices = p.many ? p.options.filter((x) => x.id === o.id || !worn.includes(x)) : p.options;
    if (choices.length === 1) return <span className="itemname" title={o.name}>{o.name}</span>;
    return <select className="itempick" value={o.id} aria-label={COPY.swapItem(p.name, o.name)} title={o.name}
      onChange={(e) => {
        const to = choices.find((x) => x.id === e.target.value);
        if (to) act.swap(p, o, to);
      }}>
      {choices.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>;
  };

  const slot = (p: Part) => {
    const on = wornOf(c, p), chosen = p.id === part.id, off = unseen.has(p.id);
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
        {on.map((o, i) => {
          const here = chosen && option?.id === o.id;
          return <div key={o.id} className={`layerline equipped${here ? " on" : ""}${off ? " off" : ""}${overId === p.id ? " dropover" : ""}`}>
            {i === 0 ? eye(p.name, off, false, () => act.hide([p.id]), chosen ? COPY.drawnAlways(p.name) : undefined) : <span className="noeye" />}
            <button className="linename" aria-current={here || undefined} aria-label={COPY.drawOn(o.name)} title={COPY.drawOn(o.name)}
              onClick={() => act.choose(p, o)} onContextMenu={(e) => act.menu(e, { kind: "slot", id: p.id })}>
              <canvas className="mini" width={72} height={72} ref={small(p.many ? `worn:${o.id}` : `slot:${p.id}`)} />
              <span className="names"><span>{p.name}</span></span>
            </button>
            {picker(p, o)}
            {more(p.name, { kind: "slot", id: p.id })}
            <span className="grip" title={COPY.dragLayer(p.name)} aria-hidden="true"><GripIcon /></span>
          </div>;
        })}
      </div>
    );
  };

  return (
    <aside className="side builder">
      {tabs}
      <section className="panelpart wears">
        <header className="partbar">
          <button className="bare" aria-expanded={open} aria-label={COPY.layerPreview} disabled={!option} onClick={() => setOpen(!open)}>{open ? <ChevronDownIcon /> : <ChevronRightIcon />}</button>
          <span className="activepart" title={part.name}>{part.name}</span>
          {option && picker(part, option)}
          {option && more(option.name, { kind: "option", id: option.id })}
          {tool(COPY.foldPanel, <FoldAwayIcon />, act.fold)}
        </header>
        {option ? <div className="artwork">
          {open && preview}
          <header className="partbar">
            <span className="barname">{COPY.layers}</span>
            {tool(COPY.partSettings(part.name), <GearIcon />, act.settings)}
            <button className="small" onClick={() => act.newLayer(true)}>{COPY.newArtPart}</button>
            {tool(COPY.newLayerOn(option.name), <PlusIcon />, () => act.newLayer())}
          </header>
          {groups.map((group) => <div key={group.id ?? ""}>
            {groups.length > 1 && group.id && <button className="small" title={COPY.renameArtPart} onClick={() => act.renamePart(group.id!)}>{group.name}</button>}
            {group.layers.map((l) => {
            const here = l.id === layer.id, gone = unseen.has(l.id);
            return <div key={l.id} className={`layerline${here ? " on" : ""}${gone ? " off" : ""}`}>
              {l.mask ? <span className="noeye" /> : eye(l.name, gone, false, () => act.hideLayer(l.id), here ? COPY.drawnAlways(l.name) : undefined)}
              <button className="linename" aria-current={here || undefined} onClick={() => act.choose(part, option, l)} onContextMenu={(e) => act.menu(e, { kind: "layer", id: l.id })}>
                <canvas className="mini" width={72} height={72} ref={small(`layer:${l.id}`)} />
                <span className="names"><span>{l.name}{(l.mask || l.makeupMask) && <span className="maskbadge"><MaskIcon />{COPY.maskBadge}</span>}</span></span>
              </button>
              {l.keep && !l.mask && <span className="palettepick kept">{COPY.keptShort}</span>}
              {more(l.name, { kind: "layer", id: l.id })}
            </div>;
            })}
          </div>)}
        </div> : <p className="about">{COPY.chooseEquipped}</p>}
      </section>
      <section className="panelpart slotspart">
        <header className="partbar">
          <span className="barname">{COPY.onCanvas}</span>
        </header>
        <div className="layerlist">
          {/* Front on top, back on bottom — matching Photoshop/Procreate and Layer Order. Slots in no folder come before the folders. */}
          {slotList(doc).map((g) => {
            const name = g.name;
            if (!name) return g.parts.filter((p) => wornOf(c, p).length).map(slot);
            const shown = !folded.has(name), wearing = g.parts.filter((p) => wornOf(c, p).length), can = wearing.filter((p) => canHide(doc, p));
            if (!wearing.length) return null;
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
                {shown && wearing.map(slot)}
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
