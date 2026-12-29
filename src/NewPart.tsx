import { useState } from "react";
import { MATERIALS, type Material } from "./paint/ramp";
import { USUAL_PARTS, type Doc, type OwnPart } from "./kit";
import { COPY, MATERIAL_ABOUT, MATERIAL_NAMES } from "./copy";

/** Add a part: one of the usual ones in a tap, or one of your own (a name and how it behaves). */
export function NewPart({ doc, add, close }: { doc: Doc; add: (name: string, own?: OwnPart) => void; close: () => void }) {
  const [own, setOwn] = useState<OwnPart>({ name: "", material: "own", many: false, canBeEmpty: true });
  const name = own.name.trim();
  const taken = doc.parts.some((p) => p.name.toLowerCase() === name.toLowerCase());
  const usual = USUAL_PARTS.filter((u) => !doc.parts.some((p) => p.name === u.name));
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
          <span>{COPY.material}</span>
          <select value={own.material} onChange={(e) => setOwn({ ...own, material: e.target.value as Material })}>
            {(Object.keys(MATERIALS) as Material[]).map((m) => <option key={m} value={m}>{MATERIAL_NAMES[m]}</option>)}
          </select>
        </label>
        <p className="about">{MATERIAL_ABOUT[own.material]}</p>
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
