import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { placesOf, rampGradient, type Material } from "./paint/ramp";
import { COPY, pointName } from "./copy";

/** A place on the ramp with a name. `at`: 0 to 1 along the greys. */
export type Mark = { id: string; name: string; at: number };
/** What is marked on a material's ramp: its places, and the points with a name that aren't on one (skin's Line, metal's Shine). */
export function marksOf(m: Material): Mark[] {
  const places = placesOf(m).map((p): Mark => ({ id: p.place, name: COPY.places[p.place], at: p.at }));
  const points = m.steps.flatMap((s, i): Mark[] => (s.name && !places.some((p) => Math.abs(p.at - s.at) < 1e-6) ? [{ id: `point-${i}`, name: pointName(s.name), at: s.at }] : []));
  return [...places, ...points].sort((a, b) => a.at - b.at);
}

/** How near a mark a tap counts as on it, and how far a finger may slip and still be tapping, in pixels. */
const NEAR = 9, SLIP = 4;
const GREYS = "linear-gradient(to right, #000 var(--end), #fff calc(100% - var(--end)))";

/**
 * The Ramp: colours over the greys they are painted in, numbered 1 (black) to 9 (white). Several colours are stacked.
 * With `pick` it is a slider: a tap near a mark lands on it, a drag goes anywhere.
 */
export function RampStrip({ ramps, marks, on, at, pick, label, children }: {
  ramps: readonly Uint8Array[];
  marks: readonly Mark[];
  /** The mark that is picked. */
  on?: string | undefined;
  /** Where the handle is, 0 to 1. */
  at?: number | undefined;
  pick?: (at: number) => void;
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
    <div className="rampstrip">
      <div className={`rampband${pick ? " live" : ""}`} {...slide}>
        <div className="ramps" style={{ minHeight: ramps.length * 8 }}>{ramps.map((r, i) => <i key={i} style={{ background: rampGradient(r) }} />)}</div>
        <div className="greys" style={{ background: GREYS }} />
        <div className="along" ref={inner}>
          {marks.map((m) => <span key={m.id} className={`tickmark${m.id === on ? " on" : ""}`} title={m.name} style={{ left: `${m.at * 100}%` }} />)}
          {at !== undefined && <span className="handle" style={{ left: `${at * 100}%` }} />}
        </div>
      </div>
      <div className="numbers" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ left: `${(i / 8) * 100}%` }}>{i + 1}</span>)}</div>
      {children}
    </div>
  );
}

/** Buttons under the ramp, each by its mark. One that would lie over another goes a row down; none sticks out at the ends. */
export function MarkButtons({ marks, on, pick }: { marks: readonly Mark[]; on: string | undefined; pick: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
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
      {marks.map((m, i) => <button key={m.id} type="button" className="small" aria-pressed={m.id === on} style={{ left: spots[i]?.left ?? 0, "--row": spots[i]?.row ?? 0 } as object} onClick={() => pick(m.id)}>{m.name}</button>)}
    </div>
  );
}
