import { useEffect, useRef, type Dispatch, type PointerEvent as ReactPointerEvent, type SetStateAction } from "react";
import type { Crop } from "./paint/tone-map";
import { compareColour, comparedAxis, type Character, type Doc } from "./kit";
import { axesOf } from "./lists";
import { axisName } from "./ColourLists";
import { COPY } from "./copy";
import { DiceIcon } from "./icons";

/** One thing changed, on whoever a row is. */
type Column = { key: string; name: string; colour?: string; of: (c: Character) => Character };

/** What every picture of the comparison shows: the point in its middle (0–1 of the drawing) and how far zoomed in. */
export type View = { x: number; y: number; z: number };
export const WHOLE: View = { x: 0.5, y: 0.5, z: 1 };
const MAX_ZOOM = 8;
export function clampView(v: View): View {
  const z = Math.min(MAX_ZOOM, Math.max(1, v.z)), half = 0.5 / z;
  return { z, x: Math.min(1 - half, Math.max(half, v.x)), y: Math.min(1 - half, Math.max(half, v.y)) };
}
export const cropOfView = (v: View): Crop => [v.x - 0.5 / v.z, v.y - 0.5 / v.z, 1 / v.z, 1 / v.z];

/**
 * The comparison, in a window of its own: what Compare says (a part's options, hair or eye colours) across, and a
 * different test character on every row. All the pictures share one view: zooming or dragging one moves them all.
 */
export function Compare({ doc, columns, people, view, setView, setCompare, wear, roll, small, ratio, focus, close }: {
  doc: Doc;
  columns: Column[];
  /** How many test characters there are: a row each. */
  people: number;
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  setCompare: (compare: string) => void;
  /** Puts a picture's person and combination on the canvas. */
  wear: (person: number, column: Column) => void;
  /** Other people. */
  roll: () => void;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  /** The canvas's width over its height: every picture has its shape. */
  ratio: number;
  /** Zooms to what is being compared. */
  focus: () => void;
  close: () => void;
}) {
  const axis = comparedAxis(doc);
  const grid = useRef<HTMLDivElement>(null);
  // The wheel zooms toward the pointer; React's own wheel listener can't stop the page from scrolling too.
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      const cell = (e.target as Element).closest("canvas")?.getBoundingClientRect();
      if (!cell) return;
      e.preventDefault();
      const fx = (e.clientX - cell.left) / cell.width - 0.5, fy = (e.clientY - cell.top) / cell.height - 0.5;
      setView((v) => {
        const z = Math.min(MAX_ZOOM, Math.max(1, v.z * Math.exp(-e.deltaY * 0.0015)));
        // The point under the pointer stays under it.
        return clampView({ z, x: v.x + fx / v.z - fx / z, y: v.y + fy / v.z - fy / z });
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [setView]);

  const drag = useRef<{ pointer: number; x: number; y: number; from: View; width: number; moved: boolean; cell: string | undefined } | null>(null);
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const cell = (e.target as Element).closest<HTMLElement>("[data-cell]");
    if (!cell || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, from: view, width: cell.getBoundingClientRect().width, moved: false, cell: cell.dataset["cell"] };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    setView(clampView({ z: d.from.z, x: d.from.x - dx / d.width / d.from.z, y: d.from.y - dy / (d.width / ratio) / d.from.z }));
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    drag.current = null;
    if (d.moved || !d.cell) return;
    const [key, person] = d.cell.split("|");
    const column = columns.find((c) => c.key === key);
    if (column && person) wear(Number(person), column);
  };

  return (
    <div className="veil">
      <div className="window compare" role="dialog" aria-label={COPY.compare}>
        <div className="comparebar">
          <span className="heading">{COPY.compare}</span>
          <select value={doc.compare} aria-label={COPY.compare} onChange={(e) => setCompare(e.target.value)}>
            {doc.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <optgroup label={COPY.colours}>{axesOf(doc).filter((a) => a !== "skin").map((a) => <option key={a} value={compareColour(a)}>{axisName(doc, a)}</option>)}</optgroup>
          </select>
          <button className="small withicon" title={COPY.rollPeople} onClick={roll}><DiceIcon /><span>{COPY.random}</span></button>
          <span className="gap" />
          <button className="small" disabled={view.z === 1} onClick={() => setView(WHOLE)}>{COPY.wholeCharacter}</button>
          <button className="small" onClick={focus}>{COPY.zoomTo(axis === "hair" ? COPY.hair : axis === "eyes" ? COPY.eyes : axis ? axisName(doc, axis) : doc.parts.find((p) => p.id === doc.compare)?.name ?? "")}</button>
          <input type="range" aria-label={COPY.zoom} min={100} max={MAX_ZOOM * 100} value={Math.round(view.z * 100)} onChange={(e) => setView((v) => clampView({ ...v, z: Number(e.target.value) / 100 }))} />
          <span className="num">{Math.round(view.z * 100)}%</span>
          <button className="small" onClick={close}>{COPY.done}</button>
        </div>
        <div className="comparegrid" ref={grid} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(96px, 1fr))`, maxWidth: `calc((100vh - 150px) * ${(columns.length * ratio) / people})` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {columns.map((c) => (
            <div key={c.key} className="colname">{c.colour && <i style={{ background: c.colour }} />}<span>{c.name}</span></div>
          ))}
          {Array.from({ length: people }, (_, i) =>
            columns.map((c) => (
              <button key={`${c.key}:${i}`} className="cell" data-cell={`${c.key}|${i}`} aria-label={`${c.name || c.key} · ${COPY.person(i + 1)}`}>
                <canvas width={320} height={Math.max(1, Math.round(320 / ratio))} ref={small(`cell:${c.key}:${i}`)} />
              </button>
            )),
          )}
        </div>
      </div>
    </div>
  );
}
