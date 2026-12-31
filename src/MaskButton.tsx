import { useEffect, useRef, useState } from "react";
import type { Doc, Layer } from "./kit";
import { layerCalled } from "./kit";
import { Beside } from "./Beside";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, IntersectIcon, MaskIcon, SubtractIcon } from "./icons";
import type { ChangeKit } from "./stepping";

/** What a layer can do with the shape of another: keep what is inside it, or take it away. */
const WAYS = [["clip", COPY.intersect, IntersectIcon], ["exclude", COPY.subtract, SubtractIcon]] as const;
type Way = (typeof WAYS)[number][0];

/** On a layer's row in Draw: the mask or layer it is cut by, as a picture. Opens the two ways, each with a list to pick from. */
export function MaskButton({ doc, layer: l, small, change }: {
  doc: Doc;
  layer: Layer;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  change: ChangeKit;
}) {
  const [open, setOpen] = useState(false), [way, setWay] = useState<Way>();
  const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setWay(undefined); };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { const on = e.target as Node; if (!box.current?.contains(on) && !btn.current?.contains(on)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); btn.current?.focus(); } };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key, true); };
  }, [open]);
  const nameOf = (id: string | undefined) => { const by = layerCalled(doc, id); return by && (by.part.layers.length > 1 ? `${by.part.name} · ${by.layer.name}` : by.part.name); };
  const used = WAYS.filter(([id]) => l[id]), said = [COPY.mask, ...used.map(([id, name]) => `${name} ${nameOf(l[id]) ?? ""}`)].join(", ");
  const pick = (by: string | undefined) => {
    if (way && l[way] !== by) change((d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, layers: p.layers.map((x) => (x.id === l.id ? { ...x, [way]: by } : x)) })) }), COPY.stepIn(l.name, WAYS.find(([id]) => id === way)![1]));
    setWay(undefined);
  };
  // Those of its own feature first.
  const own = (p: Doc["parts"][number]) => p.layers.some((x) => x.id === l.id);
  const all = [...doc.parts.filter(own), ...doc.parts.filter((p) => !own(p))].flatMap((p) => p.layers).filter((x) => x.id !== l.id);
  const groups = [[COPY.masks, all.filter((x) => x.mask)], [COPY.layers, all.filter((x) => !x.mask)]] as const;
  return <>
    <button ref={btn} type="button" className="bare maskbtn" title={said} aria-label={said} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
      {used.length ? <canvas className="mini" width={72} height={72} ref={small(`by:${l.id}`)} /> : <MaskIcon />}
    </button>
    {open && <Beside button={btn} below label={COPY.maskOf(l.name)}>
      <div className="maskbox" ref={box}>
        {!way ? WAYS.map(([id, name, Icon]) => (
          <button type="button" className="maskway" key={id} onClick={() => setWay(id)}>
            <Icon /><span className="wayname">{name}</span>
            {l[id] && <canvas className="mini" width={72} height={72} ref={small(`by:${l.id}:${id}`)} />}
            <span className="shapename">{nameOf(l[id]) ?? COPY.none}</span><ChevronDownIcon />
          </button>
        )) : <>
          <button type="button" className="maskway" aria-label={COPY.backTo} onClick={() => setWay(undefined)}><span className="tick turned"><ChevronRightIcon /></span><span>{WAYS.find(([id]) => id === way)![1]}</span></button>
          <button type="button" className="shape" aria-pressed={!l[way]} onClick={() => pick(undefined)}><span className="shapename">{COPY.none}</span></button>
          {groups.map(([label, its]) => its.length > 0 && <div className="shapes" role="group" aria-label={label} key={label}>
            <div className="heading"><span>{label}</span></div>
            {its.map((x) => <button type="button" className="shape" key={x.id} aria-pressed={l[way] === x.id} onClick={() => pick(x.id)}>
              <canvas className="mini" width={72} height={72} ref={small(`shape:${x.id}`)} /><span className="shapename">{nameOf(x.id)}</span>
            </button>)}
          </div>)}
        </>}
      </div>
    </Beside>}
  </>;
}
