import { useState } from "react";
import { type Doc, type OwnPart } from "./kit";
import { CloseButton } from "./CloseButton";
import { COPY } from "./copy";

export function NewPart({ doc, add, folder, close }: {
  doc: Doc;
  folder?: string | undefined;
  add: (name: string, own: OwnPart) => void;
  close: () => void;
}) {
  const [value, setValue] = useState("");
  const name = value.trim();
  const taken = doc.parts.some((p) => p.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window" role="dialog" aria-label={COPY.addPart} onSubmit={(e) => {
        e.preventDefault();
        if (name && !taken) add(name, { name, palette: "", many: false, canBeEmpty: false, group: folder ?? "" });
      }}>
        <div className="heading"><span>{COPY.addPart}</span><CloseButton onClick={close} /></div>
        <label className="row two">
          <span>{COPY.name}</span>
          <input autoFocus type="text" value={value} aria-invalid={taken} onChange={(e) => setValue(e.target.value)} />
        </label>
        <button type="submit" className="primary" disabled={!name || taken}>{COPY.createPart}</button>
      </form>
    </div>
  );
}
