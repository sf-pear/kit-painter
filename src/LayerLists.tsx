import { type ReactNode } from "react";
import { artworkParts, folderOf, slotList, wornOf, type Doc, type Layer, type Option, type Part } from "./kit";
import type { MenuOn } from "./menus";
import { AddButton } from "./AddButton";
import { MoreButton, type OpenMenu } from "./MoreButton";
import { useReorder } from "./reorder";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, EyeIcon, EyeOffIcon, GripIcon, MaskIcon, OnlyIcon, PinIcon } from "./icons";
import { canHide, folderKey } from "./showing";

export type BuilderActions = {
  swap: (p: Part, from: Option, to: Option) => void;
  /** Goes to a slot, to draw on it; on one of its layers, or the front one. */
  choose: (p: Part, o: Option, l?: Layer) => void;
  /** Hides slots while drawing, by id, or shows them when they all are hidden. */
  hide: (ids: string[]) => void;
  hideLayer: (id: string) => void;
  /** Shows only this slot, or folder, by name; or everything again. */
  only: (what: Part | string) => void;
  /** A layer only the option being drawn has. */
  newLayer: (as?: "part" | "behind") => void;
  renamePart: (id: string) => void;
  menu: OpenMenu;
  keepFolder: (name: string) => void;
  /** `drag` is the same during one drag. */
  toFolder: (partId: string, folder: string, drag: string) => void;
  /** Reorders a slot to another slot's position, in that slot's folder. */
  reorder: (fromPartId: string, toPartId: string, drag: string) => void;
};

/** What the two lists of Draw are given. */
export type ListProps = {
  doc: Doc;
  part: Part;
  layer: Layer;
  /** The option being drawn. */
  option: Option | undefined;
  /** The headings folded away. */
  folded: ReadonlySet<string>;
  foldGroup: (name: string) => void;
  /** The slots and layers that don't show on the canvas just now. */
  unseen: ReadonlySet<string>;
  /** The slot or folder "Show only" is on for. */
  alone: string | undefined;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  act: BuilderActions;
};

/** The buttons both lists have on their rows. */
function rowButtons({ alone, act }: Pick<ListProps, "alone" | "act">) {
  /** An eye: hides something, or shows it. `fixed`: why it can't be hidden. */
  const eye = (name: string, off: boolean, disabled: boolean, tap: () => void, fixed?: string) => {
    const label = fixed ?? (off ? COPY.showPart(name) : COPY.hidePart(name));
    return <button className="bare eye" disabled={disabled} aria-disabled={!!fixed || undefined} aria-pressed={off} title={fixed ?? (off ? COPY.show : COPY.hide)} aria-label={label} onClick={fixed ? undefined : tap}>{off ? <EyeOffIcon /> : <EyeIcon />}</button>;
  };
  /** Beside the eye: shows only this slot or folder, with the base. */
  const onlyButton = (name: string, what: Part | string, disabled: boolean) => (
    <button className="bare only" disabled={disabled} aria-pressed={alone === (typeof what === "string" ? folderKey(what) : what.id)} title={COPY.tips.only} aria-label={COPY.showOnlyIt(name)} onClick={() => act.only(what)}><OnlyIcon /></button>
  );

  const more = (name: string, on: MenuOn) => <MoreButton name={name} on={on} open={act.menu} />;

  return { eye, onlyButton, more };
}

/** The layers of the option being drawn, front first. */
export function LayersPanel({ doc, part, layer, option, unseen, alone, small, act }: ListProps) {
  const { eye, more } = rowButtons({ alone, act });
  const groups = option ? artworkParts(doc, part, option) : [];
  if (!option) return <p className="about">{COPY.chooseEquipped}</p>;
  return <>
    {groups.map((group) => <div key={group.id ?? ""}>
      {groups.length > 1 && group.id && <button className="small" title={COPY.renameArtPart} onClick={() => act.renamePart(group.id!)}>{group.name}</button>}
      {group.layers.map((l) => {
      const here = l.id === layer.id, gone = unseen.has(l.id);
      return <div key={l.id} data-thing className={`layerline${here ? " on" : ""}${gone ? " off" : ""}`}>
        {l.mask ? <span className="noeye maskmark" role="img" title={COPY.maskBadge} aria-label={COPY.maskBadge}><MaskIcon /></span> : eye(l.name, gone, false, () => act.hideLayer(l.id), here ? COPY.drawnAlways : undefined)}
        <button className="linename" aria-current={here || undefined} onClick={() => act.choose(part, option, l)}>
          <canvas className="mini" width={72} height={72} ref={small(`layer:${l.id}`)} />
          <span className="names"><span>{l.name}</span></span>
        </button>
        {more(l.name, { kind: "layer", id: l.id })}
      </div>;
      })}
    </div>)}
  </>;
}

/** Adds a layer to the option being drawn. */
export const AddLayer = ({ option, act }: Pick<ListProps, "option" | "act">) => <AddButton label={COPY.newLayerShort} disabled={!option} choices={[
  { name: COPY.newLayerShort, pick: () => act.newLayer() },
  { name: COPY.newBehind, pick: () => act.newLayer("behind") },
  { name: COPY.newArtPart, pick: () => act.newLayer("part") },
]} />;

/** Everything the character has on: what shows on the canvas, and a way to each of them. Swapping a background item leaves the brush target alone. */
export function CanvasPanel({ doc, part, option, folded, foldGroup, unseen, alone, small, act }: ListProps) {
  const c = doc.character;
  const { eye, onlyButton, more } = rowButtons({ alone, act });
  const shownParts = (g: { parts: readonly Part[] }) => g.parts.filter((p) => wornOf(c, p).length);
  /** The rows as listed: categories by their key, and the features in the open ones. */
  const rows = slotList(doc).flatMap((g) => { const its = shownParts(g).map((p) => p.id); return !g.name ? its : !its.length ? [] : [folderKey(g.name), ...(folded.has(g.name) ? [] : its)]; });
  const folderAt = (row: string | undefined) => doc.folders.find((f) => folderKey(f.name) === row)?.name;
  const home = (id: string) => folderOf(doc.parts.find((p) => p.id === id)!);
  const order = useReorder(rows, (id, to, drag) => {
    // Up past its own category's name, it is on to what is above that.
    const at = folderAt(rows[to]) !== undefined && folderAt(rows[to]) === home(id) ? to - 1 : to, over = rows[at], folder = folderAt(over);
    if (folder !== undefined) act.toFolder(id, folder, drag); else if (over) act.reorder(id, over, drag);
  }, (id, near) => {
    const folder = folderAt(rows[near]);
    // Held over a folded category it goes in there; an open one's name is no place.
    return folder === undefined || (folded.has(folder) && folder !== home(id)) ? near : -1;
  });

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
        className={`slot${order.dragging === p.id ? " dragging" : ""}`}
        key={p.id}
        data-move={p.id}
      >
        {on.map((o, i) => {
          const here = chosen && option?.id === o.id;
          return <div key={o.id} data-thing className={`layerline equipped${here ? " on" : ""}${off ? " off" : ""}`}>
            {i === 0 ? eye(p.name, off, false, () => act.hide([p.id]), chosen ? COPY.drawnAlways : undefined) : <span className="noeye" />}
            <button className="linename" aria-current={here || undefined} aria-label={COPY.drawOn(o.name)} title={COPY.tips.draw}
              onClick={() => act.choose(p, o)}>
              <canvas className="mini" width={72} height={72} ref={small(p.many ? `worn:${o.id}` : `slot:${p.id}`)} />
              <span className="names"><span>{p.name}</span></span>
            </button>
            {picker(p, o)}
            {more(p.name, { kind: "slot", id: p.id })}
            <button className="grip" title={COPY.tips.move} aria-label={COPY.dragFeature(p.name)} {...order.handle(p.id)}><GripIcon /></button>
          </div>;
        })}
      </div>
    );
  };

  return (
    <div className="layerlist" ref={order.box}>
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
                  data-thing
                  data-move={folderKey(name)}
                  className={`layerline folder${off ? " off" : ""}${!shown && g.parts.includes(part) ? " open" : ""}`}
                >
                  {eye(name, gone, !can.length, () => act.hide(can.map((p) => p.id)))}
                  {onlyButton(name, name, !wearing.length)}
                  <button className="linename" aria-expanded={shown} onClick={() => foldGroup(name)}>{shown ? <ChevronDownIcon /> : <ChevronRightIcon />}<span className="names"><span>{name}</span></span></button>
                  <button className="bare pin" aria-pressed={!!g.keep} title={COPY.tips.keep} aria-label={COPY.keepShowingIt(name)} onClick={() => act.keepFolder(name)}><PinIcon on={!!g.keep} /></button>
                  {more(name, menu)}
                </div>
                {shown && wearing.map(slot)}
              </div>
            );
          })}
    </div>
  );
}
