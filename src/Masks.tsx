import { useState } from "react";
import type { Doc, Layer, Part } from "./kit";
import { withNewMask } from "./kit";
import { AddButton } from "./AddButton";
import { CloseButton } from "./CloseButton";
import { NameEdit } from "./NameEdit";
import { PencilIcon, TrashIcon } from "./icons";
import { COPY } from "./copy";

/** The ways a layer goes by another. */
const WAYS = [["clip", COPY.showInside], ["exclude", COPY.hideInside], ["snap", COPY.followMask]] as const;
type Way = (typeof WAYS)[number][0];

/**
 * A feature's own masks, and what its layers are masked by: any mask or painted layer of the kit. Only what is used
 * shows; the plus adds the rest. `only`: one layer's, and no masks to paint.
 */
export function Masks({ doc, part, only, change, draw, remove }: {
  doc: Doc;
  part: Part;
  only?: Layer;
  change: (change: (d: Doc) => Doc) => void;
  draw?: (l: Layer) => void;
  remove?: (l: Layer) => void;
}) {
  /** Added just now, and not set to anything yet. */
  const [open, setOpen] = useState<string[]>([]);
  const edit = (id: string, to: Partial<Layer>) => change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...to } : l)) } : p)) }));
  const all = doc.parts.flatMap((p) => p.layers.map((l) => ({ id: l.id, mask: !!l.mask, name: p.layers.length > 1 ? `${p.name} · ${l.name}` : p.name })));
  const masks = all.filter((x) => x.mask), painted = only ? [only] : part.layers.filter((l) => !l.mask);
  const said = (l: Layer, way: string) => (painted.length > 1 ? `${l.name}: ${way.toLowerCase()}` : way);
  const ways = painted.flatMap((l) => WAYS.map(([way, name]) => ({ l, way, name, key: `${l.id}:${way}`, on: l[way] !== undefined })));
  // Only a mask has an edge to follow.
  const free = ways.filter((w) => !w.on && !open.includes(w.key) && (w.way !== "snap" || masks.length > 0));
  const group = (label: string, its: typeof all) => its.length > 0 && <optgroup label={label}>{its.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>;
  const set = (l: Layer, way: Way, key: string, to: string | undefined) => { edit(l.id, { [way]: to }); setOpen((o) => o.filter((x) => x !== key)); };
  return (
    <div className="group">
      <div className="heading"><span>{COPY.masks}</span><AddButton label={COPY.addMask} choices={[
        ...(only ? [] : [{ name: COPY.newMask, pick: () => change((d) => withNewMask(d, part.id, crypto.randomUUID())) }]),
        ...free.map((w) => ({ name: `${said(w.l, w.name)}…`, pick: () => setOpen((o) => [...o, w.key]) })),
      ]} /></div>
      {!only && part.layers.filter((l) => l.mask).map((l) => (
        <div className="maskrow" key={l.id}>
          <NameEdit value={l.name} set={(name) => edit(l.id, { name })} />
          {draw && <button className="small withicon" onClick={() => draw(l)}><PencilIcon /><span>{COPY.tips.draw}</span></button>}
          {remove && <button className="bare" title={COPY.remove} aria-label={COPY.deleteIt(l.name)} onClick={() => remove(l)}><TrashIcon /></button>}
        </div>
      ))}
      {ways.filter((w) => w.on || open.includes(w.key)).map(({ l, way, name, key }) => (
        <div className="maskrow" key={key}>
          <label className="row two"><span>{said(l, name)}</span>
            <select value={l[way] ?? ""} onChange={(e) => set(l, way, key, e.target.value)}>
              <option value="" disabled>{COPY.chooseOne}</option>
              {group(COPY.masks, masks)}
              {way !== "snap" && group(COPY.layers, all.filter((x) => !x.mask && x.id !== l.id))}
            </select>
          </label>
          <CloseButton label={COPY.takeOff} onClick={() => set(l, way, key, undefined)} />
        </div>
      ))}
    </div>
  );
}
