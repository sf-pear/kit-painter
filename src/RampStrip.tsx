import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { placesOf, rampCss, rampGradient, type Material } from "./paint/ramp";
import { COPY, pointName } from "./copy";

/** A place on the ramp with a name. `at`: 0 to 1 along the greys. */
export type Mark = { id: string; name: string; at: number };
/** What is marked on a material's ramp: its places, and the points with a name that aren't on one (skin's Line, metal's Shine). */
export function marksOf(m: Material): Mark[] {
  const places = placesOf(m).map((p): Mark => ({ id: p.place, name: COPY.places[p.place], at: p.at }));
  const points = m.steps.flatMap((s, i): Mark[] => (s.name && !places.some((p) => Math.abs(p.at - s.at) < 1e-6) ? [{ id: `point-${i}`, name: pointName(s.name), at: s.at }] : []));
  return [...places, ...points].sort((a, b) => a.at - b.at);
}

/** Marks that can be dragged. `take`: one is taken hold of, and picked. */
export type MoveMark = { take: (id: string) => void; to: (id: string, at: number) => void };
/** The shades Draw has swatches for: what is marked, and on a material with hardly any marks (ink) its other points too. */
export function swatchesOf(m: Material): Mark[] {
  const marks = marksOf(m);
  if (marks.length > 2) return marks;
  const more = m.steps.flatMap((s, i): Mark[] => (marks.some((x) => Math.abs(x.at - s.at) < 1e-6) ? [] : [{ id: `step-${i}`, name: COPY.pointAt(COPY.greyNumber(s.at)), at: s.at }]));
  return [...marks, ...more].sort((a, b) => a.at - b.at);
}

/** How near a mark a tap counts as on it, and how far a finger may slip and still be tapping, in pixels. */
const NEAR = 9, SLIP = 4, REACH = 22;
const GREYS = "linear-gradient(to right, #000 var(--end), #fff calc(100% - var(--end)))";

/**
 * The Ramp: colours over the greys they are painted in, numbered 1 (black) to 9 (white). Several colours are stacked.
 * With `pick` it is a slider: a tap near a mark lands on it, a drag goes anywhere. With `move` the marks are dragged.
 */
export function RampStrip({ ramps, marks, on, at, pick, move, bare, label, children }: {
  ramps: readonly Uint8Array[];
  marks: readonly Mark[];
  /** The mark that is picked. */
  on?: string | undefined;
  /** Where the handle is, 0 to 1. */
  at?: number | undefined;
  pick?: (at: number) => void;
  move?: MoveMark;
  /** Only the colours: no greys, numbers or lines. */
  bare?: boolean;
  label?: string;
  /** Under the numbers. */
  children?: ReactNode;
}) {
  const inner = useRef<HTMLDivElement>(null), from = useRef<number | undefined>(undefined);
  const put = (x: number, tap: boolean) => {
    const box = inner.current!.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - box.left) / box.width));
    const near = tap ? marks.reduce<Mark | undefined>((best, m) => (Math.abs(m.at - f) * box.width <= NEAR && (!best || Math.abs(m.at - f) < Math.abs(best.at - f)) ? m : best), undefined) : undefined;
    pick!(near?.at ?? f);
  };
  const held = useRef<{ id: string; off: number; x: number; far: boolean } | undefined>(undefined);
  const along = (x: number) => { const box = inner.current!.getBoundingClientRect(); return (x - box.left) / box.width; };
  const grab = move && {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button) return;
      const f = along(e.clientX), wide = inner.current!.clientWidth, near = [...marks].sort((a, b) => Math.abs(a.at - f) - Math.abs(b.at - f))[0];
      if (!near || Math.abs(near.at - f) * wide > REACH) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current = { id: near.id, off: near.at - f, x: e.clientX, far: false };
      move.take(near.id);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const h = held.current;
      if (!h || !e.currentTarget.hasPointerCapture(e.pointerId) || (!h.far && Math.abs(e.clientX - h.x) < SLIP)) return;
      h.far = true;
      move.to(h.id, along(e.clientX) + h.off);
    },
    onPointerUp: () => { held.current = undefined; },
  };
  const slide = pick && {
    role: "slider", tabIndex: 0, "aria-label": label, "aria-valuemin": 1, "aria-valuemax": 9, "aria-valuenow": Math.round((1 + (at ?? 0) * 8) * 10) / 10,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX; put(e.clientX, true); },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      if (from.current !== undefined && Math.abs(e.clientX - from.current) < SLIP) return;
      from.current = undefined;
      put(e.clientX, false);
    },
    onKeyDown: (e: KeyboardEvent) => {
      const by = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
      if (!by) return;
      e.preventDefault();
      pick(Math.min(1, Math.max(0, (Math.round((at ?? 0) * 255) + by * (e.shiftKey ? 10 : 1)) / 255)));
    },
  };
  return (
    <div className={`rampstrip${bare ? " slim" : ""}`}>
      <div className={`rampband${pick ? " live" : move ? " grab" : ""}`} {...slide} {...grab}>
        <div className="ramps" style={{ minHeight: ramps.length * 8 }}>{ramps.map((r, i) => <i key={i} style={{ background: rampGradient(r) }} />)}</div>
        {!bare && <div className="greys" style={{ background: GREYS }} />}
        <div className="along" ref={inner}>
          {!bare && marks.map((m) => <span key={m.id} className={`tickmark${m.id === on ? " on" : ""}`} title={m.name} style={{ left: `${m.at * 100}%` }} />)}
          {at !== undefined && <span className="handle" style={{ left: `${at * 100}%` }} />}
        </div>
      </div>
      {!bare && <div className="numbers" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ left: `${(i / 8) * 100}%` }}>{i + 1}</span>)}</div>}
      {children}
    </div>
  );
}

/** Boxes under the ramp, each by its mark, with the colour it has in every ramp shown. They are dragged like the marks, or moved with the arrow keys. One that would lie over another goes a row down; none sticks out at the ends. */
export function MarkButtons({ ramps, marks, on, move }: { ramps: readonly Uint8Array[]; marks: readonly Mark[]; on: string | undefined; move: MoveMark }) {
  const box = useRef<HTMLDivElement>(null), held = useRef<{ at: number; x: number; far: boolean } | undefined>(undefined);
  const [spots, setSpots] = useState<{ left: number; row: number }[]>([]);
  const names = marks.map((m) => `${m.name}@${m.at}`).join("|");
  useLayoutEffect(() => {
    const el = box.current!;
    const lay = () => {
      const end = parseFloat(getComputedStyle(el).getPropertyValue("--end")) || 0, width = el.clientWidth, ends: number[] = [];
      setSpots(marks.map((m, i) => {
        const w = (el.children[i] as HTMLElement).offsetWidth, left = Math.min(width + end - w, Math.max(-end, m.at * width - w / 2));
        let row = 0;
        while (ends[row] !== undefined && ends[row]! + 6 > left) row++;
        ends[row] = left + w;
        return { left, row };
      }));
    };
    lay();
    const watch = new ResizeObserver(lay);
    watch.observe(el);
    return () => watch.disconnect();
    // The marks by what is drawn of them: the list itself is new at every drawing of the screen.
  }, [names]);
  const rows = 1 + Math.max(0, ...spots.map((s) => s.row));
  return (
    <div className="markbuttons" role="group" ref={box} style={{ "--rows": rows } as object}>
      {marks.map((m, i) => (
        <button
          key={m.id} type="button" aria-pressed={m.id === on} title={COPY.dragPlace(m.name)} style={{ left: spots[i]?.left ?? 0, "--row": spots[i]?.row ?? 0 } as object}
          onClick={() => { if (m.id !== on) move.take(m.id); }}
          onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = { at: m.at, x: e.clientX, far: false }; move.take(m.id); }}
          onPointerMove={(e) => {
            const h = held.current;
            if (!h || !e.currentTarget.hasPointerCapture(e.pointerId) || (!h.far && Math.abs(e.clientX - h.x) < SLIP)) return;
            h.far = true;
            move.to(m.id, h.at + (e.clientX - h.x) / box.current!.clientWidth);
          }}
          onPointerUp={() => { held.current = undefined; }}
          onKeyDown={(e) => {
            const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
            if (!by) return;
            e.preventDefault();
            if (!e.repeat) move.take(m.id);
            move.to(m.id, m.at + (by * (e.shiftKey ? 10 : 1)) / 255);
          }}
        >
          <span className="its">{ramps.map((r, n) => <i key={n} style={{ background: rampCss(r, m.at * 255) }} />)}</span>
          <span>{m.name}</span>
        </button>
      ))}
    </div>
  );
}
