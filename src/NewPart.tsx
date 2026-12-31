import { useState } from "react";
import type { Doc } from "./kit";
import type { Ask } from "./Ask";
import { CloseButton } from "./CloseButton";
import { COPY } from "./copy";
import { FolderPick } from "./FolderPick";

/** A new feature: its name, and the category it was asked for in, which can still be another. */
export function NewPart({ doc, add, folder, ask, close }: {
  doc: Doc;
  folder?: string | undefined;
  add: (name: string, category: string | undefined) => void;
  ask: Ask;
  close: () => void;
}) {
  const [value, setValue] = useState(""), [category, setCategory] = useState(folder);
  const name = value.trim();
  const taken = doc.parts.some((p) => p.name.toLowerCase() === name.toLowerCase());
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <form className="window" role="dialog" aria-label={COPY.addPart} onSubmit={(e) => { e.preventDefault(); if (name && !taken) add(name, category); }}>
        <div className="heading"><span>{COPY.addPart}</span><CloseButton onClick={close} /></div>
        <label className="row two">
          <span>{COPY.name}</span>
          <input autoFocus type="text" value={value} aria-invalid={taken} onChange={(e) => setValue(e.target.value)} />
        </label>
        <FolderPick doc={doc} value={category} ask={ask} pick={setCategory} />
        <button type="submit" className="primary" disabled={!name || taken}>{COPY.createPart}</button>
      </form>
    </div>
  );
}
