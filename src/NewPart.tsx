import { useState } from "react";
import { USUAL_PARTS, type Doc, type OwnPart } from "./kit";
import { COPY, materialAbout, materialName } from "./copy";

/** Add a part: one of the usual ones in a tap, or one of your own (a name and how it behaves). */
export function NewPart({ doc, add, close }: { doc: Doc; add: (name: string, own?: OwnPart) => void; close: () => void }) {
  const [own, setOwn] = useState<OwnPart>({ name: "", material: "own", many: false, canBeEmpty: true, group: "" });
  const name = own.name.trim();
  const taken = doc.parts.some((p) => p.name.toLowerCase() === name.toLowerCase());
  const usual = USUAL_PARTS.filter((u) => !doc.parts.some((p) => p.name === u.name));
  const groups = [...new Set(doc.parts.flatMap((p) => p.group ?? []))];
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window" role="dialog" aria-label={COPY.addPart} onSubmit={(e) => { e.preventDefault(); if (name && !taken) add(name, { ...own, name }); }}>
        <div className="heading"><span>{COPY.addPart}</span><button type="button" className="small" onClick={close}>{COPY.cancel}</button></div>
        {usual.length > 0 && (
          <div className="wrap">
            {usual.map((u) => <button type="button" key={u.name} className="small" onClick={() => add(u.name)}>{u.name}</button>)}
          </div>
        )}
        <div className="heading">{COPY.ownPart}</div>
        <label className="row two">
          <span>{COPY.name}</span>
          <input type="text" value={own.name} aria-invalid={taken} onChange={(e) => setOwn({ ...own, name: e.target.value })} />
        </label>
        <label className="row two">
          <span>{COPY.group}</span>
          <input type="text" list="new-part-groups" placeholder="e.g. Body, Eyes, Makeup…" value={own.group ?? ""} onChange={(e) => setOwn({ ...own, group: e.target.value })} />
          <datalist id="new-part-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </label>
        <label className="row two">
          <span>{COPY.material}</span>
          <select value={own.material} title={materialAbout(doc.materials.find((m) => m.id === own.material)!)} onChange={(e) => setOwn({ ...own, material: e.target.value })}>
            {doc.materials.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={own.many} onChange={(e) => setOwn({ ...own, many: e.target.checked })} />
          {COPY.many}
        </label>
        <label className="check">
          <input type="checkbox" checked={own.many || own.canBeEmpty} disabled={own.many} onChange={(e) => setOwn({ ...own, canBeEmpty: e.target.checked })} />
          {COPY.canBeEmpty}
        </label>
        <button type="submit" disabled={!name || taken}>{COPY.createPart}</button>
      </form>
    </div>
  );
}
