import { CloseButton } from "./CloseButton";
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Doc } from "./kit";
import { COPY } from "./copy";
import { GripIcon } from "./icons";

/**
 * What is in front of what: every layer of every category in one list, front on top, dragged by its handle.
 * A window of its own, because the order is about the whole character (a top over the body, hair's back behind it).
 */
export function LayerOrder({ doc, setDoc, partId, close }: { doc: Doc; setDoc: Dispatch<SetStateAction<Doc>>; /** The category being worked on: its layers stand out. */ partId: string; close: () => void }) {
  /** Puts a layer at a place in the list as shown (front on top). */
  const isOpening = (d: Doc, id: string) => d.parts.some((p) => p.layers.some((l) => l.id === id && l.mask));
  /** What is shown at all: an opening only cuts, so where it is says nothing. */
  const shownIds = [...doc.stack].reverse().filter((id) => !isOpening(doc, id));
  const place = (id: string, shown: number) =>
    setDoc((d) => {
      const list = [...d.stack].reverse().filter((x) => x !== id && !isOpening(d, x));
      list.splice(Math.max(0, Math.min(list.length, shown)), 0, id);
      const stack = [...d.stack.filter((x) => isOpening(d, x)), ...list.reverse()];
      return stack.every((x, i) => x === d.stack[i]) ? d : { ...d, stack };
    });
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
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="window" role="dialog" aria-label={COPY.layerOrder}>
        <div className="heading"><span>{COPY.layerOrder}</span><CloseButton onClick={close} /></div>
        <div className="status">{COPY.front}</div>
        <div className="order" ref={order}>
          {shownIds.map((id, shown) => {
            const n = named(id), name = `${n.part.name}${n.part.layers.filter((l) => !l.mask).length > 1 ? ` · ${n.layer.name}` : ""}`;
            return (
              <div className={`orderrow${n.part.id === partId ? " mine" : ""}${dragging === id ? " dragging" : ""}`} key={id}>
                <button
                  className="grip"
                  aria-label={COPY.dragLayer(name)}
                  title={COPY.dragLayer(name)}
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
                <span>{name}</span>
              </div>
            );
          })}
        </div>
        <div className="status">{COPY.back2}</div>
      </div>
    </div>
  );
}
