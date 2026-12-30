import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ColourPanel } from "./ColourDot";
import { colourOf, editColour, listFor, wearersOf, withoutColour, type ColourList } from "./lists";
import type { Character, Doc } from "./kit";
import { COPY, materialName } from "./copy";
import { MoreIcon, PencilIcon } from "./icons";
import { useReorder } from "./reorder";

/** A colour of a list that something is being done to: its panel is open (where), or it is being deleted. */
export type Editing = { listId: string; colourId: string; by: DOMRect; /** One opening of the panel: what is changed meanwhile is one undo step a kind. */ visit: string };
/** What the lists can be asked to do, wherever they are shown. */
export type ColourActions = {
  pick: (axis: string, id: string) => void;
  /** Another colour in a choice's list, worn at once, and its panel. */
  add: (axis: string, by: DOMRect) => void;
  edit: (listId: string, colourId: string, by: DOMRect) => void;
  menu: (e: MouseEvent, axis: string, id: string) => void;
  /** A colour to another place in its list; `drag` is the same during one drag. */
  move: (listId: string, id: string, to: number, drag: string) => void;
};

/** One choice of colour: its list as swatches, the one worn by name. Dragged, a swatch goes to another place. The pencil opens the colour; the dots, or a right-click, its menu. */
export function ColourPick({ doc, character, axis, title, actions, children, after, locked }: {
  doc: Doc;
  character: Character;
  axis: string;
  title: string;
  actions: ColourActions;
  /** Before the title. */
  children?: ReactNode;
  /** After the buttons on the right. */
  after?: ReactNode;
  /** What it says in place of the colour's name while it takes its colour from elsewhere: nothing here can be picked then. */
  locked?: string | undefined;
}) {
  const list = listFor(doc, axis), on = colourOf(doc, character, axis);
  const order = useReorder(list.colours.map((c) => c.id), (id, to, drag) => actions.move(list.id, id, to, drag));
  return (
    <div className={`colourpick${locked ? " locked" : ""}`} role="group" aria-label={title}>
      <div className="heading">
        {children}
        <span>{title}</span>
        <span className="colourname">{locked ?? (on.name || COPY.unnamedColour)}</span>
        {!locked && <>
        <button className="bare" title={COPY.changeColour} aria-label={`${COPY.changeColour}: ${on.name || COPY.unnamedColour}`} onClick={(e) => actions.edit(list.id, on.id, e.currentTarget.getBoundingClientRect())}><PencilIcon /></button>
        <button className="bare" aria-haspopup="menu" title={COPY.menuFor(on.name || COPY.unnamedColour)} aria-label={COPY.menuFor(on.name || COPY.unnamedColour)} onClick={(e) => actions.menu(e, axis, on.id)}><MoreIcon /></button>
        </>}
        {after}
      </div>
      <div className="swatches movable" ref={order.box} inert={!!locked}>
        {list.colours.map((c) => (
          <button
            key={c.id} data-move={c.id} {...order.handle(c.id, true)} className={`swatch${order.dragging === c.id ? " dragging" : ""}`} style={{ background: c.colour }} aria-pressed={c.id === on.id} aria-label={c.name} title={COPY.dragColour(c.name || COPY.unnamedColour)}
            onClick={() => actions.pick(axis, c.id)}
            onContextMenu={(e) => actions.menu(e, axis, c.id)}
          />
        ))}
        <button className="dot plus" title={COPY.addColour} aria-label={COPY.addColour} onClick={(e) => actions.add(axis, e.currentTarget.getBoundingClientRect())}>+</button>
      </div>
    </div>
  );
}

/** A colour of a list, opened: its name, the picker, and Delete. */
export function ColourEditor({ list, editing, change, remove, close }: {
  list: ColourList;
  editing: Editing;
  /** `kind`: changes of one kind while the panel is open are undone together. */
  change: (change: (d: Doc) => Doc, kind: string) => void;
  remove: () => void;
  close: () => void;
}) {
  const colour = list.colours.find((c) => c.id === editing.colourId);
  const [name, setName] = useState(colour?.name ?? "");
  if (!colour) return null;
  const edit = (patch: { name?: string; colour?: string }) => change((d) => editColour(d, list.id, colour.id, patch), `${editing.visit}:${Object.keys(patch)[0]}`);
  return (
    <ColourPanel
      key={editing.visit} value={colour.colour} label={COPY.colourOfList(list.name)} by={editing.by} close={close} onChange={(hex) => edit({ colour: hex })}
      before={(
        <label className="row two">
          <span>{COPY.name}</span>
          <input type="text" value={name} onChange={(e) => { setName(e.target.value); if (e.target.value.trim()) edit({ name: e.target.value.trim() }); }} />
        </label>
      )}
      after={<button type="button" className="small danger" disabled={list.colours.length < 2} onClick={remove}>{COPY.remove}</button>}
    />
  );
}

/** Deleting a colour that is worn: how many wear it, and which colour they get. */
export function DeleteColour({ doc, list, colourId, change, close }: { doc: Doc; list: ColourList; colourId: string; change: (change: (d: Doc) => Doc) => void; close: () => void }) {
  const rest = list.colours.filter((c) => c.id !== colourId), colour = list.colours.find((c) => c.id === colourId);
  const [to, setTo] = useState(rest[0]?.id);
  const worn = wearersOf(doc, list.id, colourId);
  useEffect(() => { if (!colour || !rest.length) close(); });
  if (!colour || !to) return null;
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window ask" role="alertdialog" aria-label={COPY.askDelete(colour.name)} onSubmit={(e) => { e.preventDefault(); change((d) => withoutColour(d, list.id, colourId, to)); close(); }}>
        <p>{COPY.askDelete(colour.name)}{worn > 0 && ` ${COPY.wornBy(worn)}`}</p>
        {worn > 0 && (
          <div className="colourpick">
            <div className="heading"><span>{COPY.wearInstead}</span><span className="status plain">{rest.find((c) => c.id === to)?.name}</span></div>
            <div className="swatches">{rest.map((c) => <button type="button" key={c.id} className="swatch" style={{ background: c.colour }} aria-pressed={c.id === to} aria-label={c.name} title={c.name} onClick={() => setTo(c.id)} />)}</div>
          </div>
        )}
        <div className="pair">
          <button type="button" onClick={close}>{COPY.cancel}</button>
          <button type="submit" autoFocus className="danger">{COPY.remove}</button>
        </div>
      </form>
    </div>
  );
}

/** What a choice of colour is called: its palette's name, or the slot's, with the layer's where the slot has several. */
export function axisName(doc: Doc, axis: string): string {
  const palette = doc.palettes.find((m) => m.id === axis);
  if (palette) return materialName(palette);
  const part = doc.parts.find((p) => p.layers.some((l) => l.id === axis)), layer = part?.layers.find((l) => l.id === axis);
  return !part || !layer ? "" : part.layers.filter((l) => !l.mask).length > 1 ? `${part.name} · ${layer.name}` : COPY.colourOfList(part.name);
}
