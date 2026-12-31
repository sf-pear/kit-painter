import { useState } from "react";
import { COPY } from "./copy";
import { PencilIcon } from "./icons";

/** A name as plain words; a tap makes it a box to type in. Enter or leaving keeps it, Escape doesn't. */
export function NameEdit({ value, set, fresh, pencil }: {
  value: string;
  set: (name: string) => void;
  /** Just made: it starts as the box. */
  fresh?: boolean;
  /** Shows the pencil beside it. */
  pencil?: boolean;
}) {
  const [typed, setTyped] = useState<string | undefined>(fresh ? value : undefined);
  const keep = () => { const to = typed?.trim(); if (to && to !== value) set(to); setTyped(undefined); };
  if (typed === undefined) return <button type="button" className="nameedit" aria-label={`${COPY.tips.rename} ${value}`} title={COPY.tips.rename} onClick={() => setTyped(value)}><span>{value}</span>{pencil && <PencilIcon />}</button>;
  return <input
    type="text" className="nameedit" aria-label={COPY.name} value={typed} autoFocus onFocus={(e) => e.currentTarget.select()} onChange={(e) => setTyped(e.target.value)} onBlur={keep}
    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); keep(); } if (e.key === "Escape") { e.stopPropagation(); setTyped(undefined); } }}
  />;
}
