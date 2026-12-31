import { useEffect, useRef, useState, type ReactNode } from "react";
import { layerCalled, type Doc, type Layer } from "./kit";
import { Beside } from "./Beside";
import { COPY } from "./copy";
import { IntersectIcon, SubtractIcon } from "./icons";
import type { ChangeKit } from "./stepping";

type Props = {
  doc: Doc;
  layer: Layer;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  change: ChangeKit;
};

/** What a layer can do with the shape of another: keep what is inside it, or take it away. A button each, on its row in Kit. */
export const CutButtons = (props: Props) => <span className="cuts">
  <CutButton {...props} way="clip" name={COPY.intersect} icon={<IntersectIcon />} />
  <CutButton {...props} way="exclude" name={COPY.subtract} icon={<SubtractIcon />} />
</span>;

/** Shows the layer used, as a picture, and opens the list to pick it from. */
function CutButton({ doc, layer: l, small, change, way, name, icon }: Props & { way: "clip" | "exclude"; name: string; icon: ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { const on = e.target as Node; if (!box.current?.contains(on) && !btn.current?.contains(on)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key, true); };
  }, [open]);
  const nameOf = (id: string | undefined) => { const by = layerCalled(doc, id); return by && (by.part.layers.length > 1 ? `${by.part.name} · ${by.layer.name}` : by.part.name); };
  const its = nameOf(l[way]), said = its ? `${name}: ${its}` : name;
  const pick = (by: string | undefined) => {
    if (l[way] !== by) change((d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, layers: p.layers.map((x) => (x.id === l.id ? { ...x, [way]: by } : x)) })) }), COPY.stepIn(l.name, name));
    setOpen(false);
  };
  // Those of its own feature first.
  const own = (p: Doc["parts"][number]) => p.layers.some((x) => x.id === l.id);
  const all = [...doc.parts.filter(own), ...doc.parts.filter((p) => !own(p))].flatMap((p) => p.layers).filter((x) => x.id !== l.id);
  const groups = [[COPY.masks, all.filter((x) => x.mask)], [COPY.layers, all.filter((x) => !x.mask)]] as const;
  return <>
    <button ref={btn} type="button" className={`small withicon cutbtn${its ? " on" : ""}`} title={said} aria-label={said} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
      {its ? <canvas className="mini" width={72} height={72} ref={small(`by:${l.id}:${way}`)} /> : icon}<span>{name}</span>
    </button>
    {open && <Beside button={btn} below label={name}>
      <div className="maskbox" ref={box}>
        <button type="button" className="shape" aria-pressed={!l[way]} onClick={() => pick(undefined)}><span className="shapename">{COPY.none}</span></button>
        {groups.map(([label, list]) => list.length > 0 && <div className="shapes" role="group" aria-label={label} key={label}>
          <div className="heading"><span>{label}</span></div>
          {list.map((x) => <button type="button" className="shape" key={x.id} aria-pressed={l[way] === x.id} onClick={() => pick(x.id)}>
            <canvas className="mini" width={72} height={72} ref={small(`shape:${x.id}`)} /><span className="shapename">{nameOf(x.id)}</span>
          </button>)}
        </div>)}
      </div>
    </Beside>}
  </>;
}
