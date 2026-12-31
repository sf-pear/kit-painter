
import { useRef, useState } from "react";
import type { ChangeKit } from "./stepping";
import type { Doc } from "./kit";
import { COPY } from "./copy";
import { EyeIcon, EyeOffIcon, GripIcon } from "./icons";

export function LayerOrder({ doc, change, small, hidden, toggle }: {
  doc: Doc; change: ChangeKit;
  small: (key:string) => (el:HTMLCanvasElement|null) => void;
  hidden:Set<string>; toggle:(id:string)=>void;
}) {
  /** Puts a layer at a place in the list as shown (front on top). */
  const isOpening = (d: Doc, id: string) => d.parts.some((p) => p.layers.some((l) => l.id === id && l.mask));
  /** What is shown at all: an opening only cuts, so where it is says nothing. */
  const shownIds = [...doc.stack].reverse().filter((id) => !isOpening(doc, id));
  const place = (id: string, shown: number) =>
    change((d) => {
      const list = [...d.stack].reverse().filter((x) => x !== id && !isOpening(d, x));
      list.splice(Math.max(0, Math.min(list.length, shown)), 0, id);
      const stack = [...d.stack.filter((x) => isOpening(d, x)), ...list.reverse()];
      return stack.every((x, i) => x === d.stack[i]) ? d : { ...d, stack };
    }, COPY.stepMoved(((n) => (n.part.layers.length > 1 ? COPY.stepIn(n.part.name, n.layer.name) : n.part.name))(named(id))), `order:${id}`);
  const order = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string>();
  /** While a row is dragged by its handle it goes wherever the pointer is: the row whose middle the pointer has passed. */
  const dragTo = (id: string, y: number) => {
    const rows = [...(order.current?.children ?? [])].map((r) => r.getBoundingClientRect());
    const at = rows.findIndex((r) => y < r.top + r.height / 2);
    const from = shownIds.indexOf(id);
    const to = at < 0 ? rows.length - 1 : at > from ? at - 1 : at;
    if (to !== from) place(id, to);
  };
  const named = (id: string) => {
    const p = doc.parts.find((x) => x.layers.some((l) => l.id === id))!;
    return { part: p, layer: p.layers.find((l) => l.id === id)! };
  };
  const titleOf = (id: string) => {
    const n = named(id), component = n.part.components?.find((x) => x.id === n.layer.partId);
    const options = n.layer.only && n.part.options.filter((o) => n.layer.only?.includes(o.id)).map((o) => o.name).join(", ");
    return [...new Set([n.part.name, options, (n.part.components?.length ?? 0) > 1 && component?.name, n.part.layers.length > 1 && n.layer.name].filter(Boolean))].join(" · ");
  };
  return (
    <div className="kitorder">
        <div className="order" ref={order}>
          {shownIds.map((id, shown) => {
            const name = titleOf(id);
            return (
              <div className={`orderrow${!hidden.has(id) ? " mine" : ""}${dragging === id ? " dragging" : ""}`} key={id}>
                <button
                  className="grip"
                  aria-label={COPY.dragLayer(name)}
                  title={COPY.tips.move}
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(id); }}
                  onPointerMove={(e) => { if (dragging === id) dragTo(id, e.clientY); }}
                  onPointerUp={() => setDragging(undefined)}
                  onPointerCancel={() => setDragging(undefined)}
                  onLostPointerCapture={() => setDragging(undefined)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") { e.preventDefault(); place(id, shown - 1); }
                    if (e.key === "ArrowDown") { e.preventDefault(); place(id, shown + 1); }
                  }}
                ><GripIcon /></button>
                <button className="bare" title={hidden.has(id) ? COPY.show : COPY.hide} aria-label={"Show "+name} aria-pressed={!hidden.has(id)} onClick={() => toggle(id)}>{hidden.has(id) ? <EyeOffIcon/> : <EyeIcon/>}</button>
                <canvas className="mini" width={80} height={80} ref={small("layer:"+id)} />
                <span>{name}</span>
              </div>
            );
          })}
        </div>
    </div>
  );
}
