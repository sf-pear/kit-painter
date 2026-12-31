import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ColourPanel } from "./ColourDot";
import { colourOf, editColour, listFor, paletteFor, withoutColour, type ColourList } from "./lists";
import { wearersOf } from "./showing";
import { nothingIn, type Character, type Doc } from "./kit";
import type { ChangeKit } from "./stepping";
import { COPY, materialName } from "./copy";
import { AddButton } from "./AddButton";
import { MoreIcon, PencilIcon } from "./icons";

/** A colour of a list that something is being done to: its panel is open (where), or it is being deleted. */
export type Editing = { listId: string; colourId: string; by: DOMRect; /** One opening of the panel. */ visit: string };
/** What the lists can be asked to do, wherever they are shown. */
export type ColourActions = {
  pick: (axis: string, id: string) => void;
  /** How strongly something shows, by its id, 0 to 1. */
  fade: (id: string, to: number) => void;
  /** Another colour in a choice's list, worn at once, and its panel. */
  add: (axis: string, by: DOMRect) => void;
  edit: (listId: string, colourId: string, by: DOMRect) => void;
  menu: (e: MouseEvent, axis: string, id: string) => void;
  /** A colour to another place in its list; `drag` is the same during one drag. */
  move: (listId: string, id: string, to: number, drag: string) => void;
};

/** One choice of colour: its list as swatches, the one worn by name. The button opens its palette. */
export function ColourPick({ doc, character, axis, title, actions, after, edit, canAdd }: {
  doc: Doc;
  character: Character;
  axis: string;
  title: string;
  actions: ColourActions;
  edit: () => void;
  /** Another colour can be added right here. */
  canAdd?: boolean;
  /** Under the colours. */
  after?: ReactNode;
}) {
  const list = listFor(doc, axis), on = nothingIn(doc, character, axis) ? undefined : colourOf(doc, character, axis);
  return <div className="colourpick" role="group" aria-label={title}>
    <div className="heading"><span>{title}</span><span className="colourname">{on?.name ?? COPY.none}</span>
      <button className="bare" title={COPY.tips.edit} aria-label={COPY.openPalette(title)} onClick={edit}><PencilIcon /></button>
      {on && <button className="bare" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.menuFor(on.name || COPY.unnamedColour)} onClick={(e) => actions.menu(e, axis, on.id)}><MoreIcon /></button>}
      {canAdd && <AddButton label={COPY.addColour} add={(by) => actions.add(axis, by)} />}
    </div>
    <div className="swatches">{list.colours.map(c =>
      <button key={c.id} className="swatch" style={{background:c.colour}} aria-pressed={on?.id === c.id} aria-label={c.name} title={c.name} onClick={() => actions.pick(axis,c.id)} onContextMenu={(e) => actions.menu(e, axis, c.id)}/>
    )}</div>
    {after}
  </div>;
}

/** A colour of a list, opened: its name, the picker, Duplicate and Delete. */
export function ColourEditor({ list, editing, change, duplicate, remove, close }: {
  list: ColourList;
  editing: Editing;
  change: ChangeKit;
  duplicate: () => void;
  remove: () => void;
  close: () => void;
}) {
  const colour = list.colours.find((c) => c.id === editing.colourId);
  const [name, setName] = useState(colour?.name ?? "");
  if (!colour) return null;
  const edit = (patch: { name?: string; colour?: string }) => change((d) => editColour(d, list.id, colour.id, patch), patch.name === undefined ? COPY.stepIn(list.name, colour.name || COPY.unnamedColour) : COPY.stepRenamed(patch.name), `${editing.visit}:${Object.keys(patch)[0]}`);
  return (
    <ColourPanel
      key={editing.visit} value={colour.colour} label={colour.name || COPY.unnamedColour} by={editing.by} close={close} onChange={(hex) => edit({ colour: hex })}
      before={(
        <label className="row two">
          <span>{COPY.name}</span>
          <input type="text" value={name} onChange={(e) => { setName(e.target.value); if (e.target.value.trim()) edit({ name: e.target.value.trim() }); }} />
        </label>
      )}
      after={<div className="pair">
        <button type="button" className="small" onClick={duplicate}>{COPY.duplicate}</button>
        <button type="button" className="small danger" disabled={list.colours.length < 2} onClick={remove}>{COPY.remove}</button>
      </div>}
    />
  );
}

/** Deleting a colour that is worn: how many wear it, and which colour they get. */
export function DeleteColour({ doc, list, colourId, change, close }: { doc: Doc; list: ColourList; colourId: string; change: ChangeKit; close: () => void }) {
  const rest = list.colours.filter((c) => c.id !== colourId), colour = list.colours.find((c) => c.id === colourId);
  const [to, setTo] = useState(rest[0]?.id);
  const worn = wearersOf(doc, list.id, colourId);
  useEffect(() => { if (!colour || !rest.length) close(); });
  if (!colour || !to) return null;
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window ask" role="alertdialog" aria-label={COPY.askDelete(colour.name)} onSubmit={(e) => { e.preventDefault(); change((d) => withoutColour(d, list.id, colourId, to), COPY.stepDeleted(colour.name || COPY.unnamedColour)); close(); }}>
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

/** What a choice of colour is called: its palette's name (the lips are on Skin colours), or the layer's where it has none. */
export function axisName(doc: Doc, axis: string): string {
  const palette = paletteFor(doc, axis);
  if (palette) return materialName(palette);
  const part = doc.parts.find((p) => p.layers.some((l) => l.id === axis)), layer = part?.layers.find((l) => l.id === axis);
  return !part || !layer ? "" : part.layers.filter((l) => !l.mask).length > 1 ? `${part.name} · ${layer.name}` : COPY.colourOfList(part.name);
}
