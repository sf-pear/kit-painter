import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { ContextMenu, type MenuRow } from "./ContextMenu";
import { COPY, materialName } from "./copy";
import { ChevronDownIcon } from "./icons";
import type { Doc, Layer, Part } from "./kit";
import type { Palette } from "./paint/ramp";

/** A palette's first colours, as dots. */
export function Dots({ doc, id }: { doc: Doc; id?: string | undefined }) {
  const m = doc.palettes.find((x) => x.id === id);
  return <span className="kitdots">{m?.colours?.slice(0, 8).map((c) => <i key={c.id} title={c.name} style={{ background: c.colour }} />)}</span>;
}

/** What can be done from a layer's palette dropdown. */
export type PaletteActs = {
  /** The layer shows as painted, in its own colours. */
  keep: (l: Layer) => void;
  assign: (l: Layer, id: string) => void;
  /** Gives the layer a new palette, a copy of the one it has. */
  own: (l: Layer) => void;
};

/** Where a layer's colours come from: its own, as painted, or a palette. */
export function PaletteDropdown({ doc, part, layer: l, act }: { doc: Doc; part: Part; layer: Layer; act: PaletteActs }) {
  const [at, setAt] = useState<DOMRect>(), close = useCallback(() => setAt(undefined), []);
  const its = l.keep ? undefined : doc.palettes.find((m) => m.id === (l.palette || part.palette));
  const name = l.keep ? COPY.ownColours : its ? materialName(its) : COPY.pickPalette;
  const row = (m: Palette): MenuRow => ({ name: materialName(m), on: m === its, end: <Dots doc={doc} id={m.id} />, pick: () => { if (m !== its) act.assign(l, m.id); } });
  const rows: MenuRow[] = [
    { name: COPY.ownColours, on: !!l.keep, pick: () => { if (!l.keep) act.keep(l); } }, "-",
    ...doc.palettes.map(row),
    ...(its ? ["-" as const, { name: COPY.ownList, pick: () => act.own(l) }] : []),
  ];
  return <>
    <button type="button" className="dropdown palettes" aria-haspopup="menu" aria-label={`${COPY.palette}: ${name}`} onClick={(e) => setAt(e.currentTarget.getBoundingClientRect())}><span>{name}</span><Dots doc={doc} id={its?.id} /><ChevronDownIcon /></button>
    {at && createPortal(<ContextMenu x={at.left} y={at.bottom + 2} wide={at.width} close={close} rows={rows} />, document.body)}
  </>;
}
