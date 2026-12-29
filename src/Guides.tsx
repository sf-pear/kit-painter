import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { GUIDE_STYLES, placeGuide, type Guide, type GuideLine } from "./guide";
import { COPY } from "./copy";

type Grab = GuideLine | "top" | "chin" | "cx" | "left" | "right";
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * The guide's lines over the canvas (it fills the canvas's own box, and is zoomed with it; `z` keeps the lines
 * one screen pixel thin). With `move`, every line can be dragged: the top and chin place and size the head, the
 * others sit where they are put inside it.
 */
export function GuideLines({ guide, width, height, z, move, change }: { guide: Guide; width: number; height: number; z: number; move: boolean; change: (patch: Partial<Guide>) => void }) {
  const p = placeGuide(guide, width, height);
  const box = useRef<HTMLDivElement>(null);
  const head = p.chin - p.top;
  const drag = (what: Grab) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const r = box.current?.getBoundingClientRect();
      if (!r || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      // The head's place is pinned at both ends once either is moved, so the other stays where it is.
      if (what === "top") change({ top: clamp(y, 0, p.chin - 0.04), chin: p.chin });
      else if (what === "chin") change({ top: p.top, chin: clamp(y, p.top + 0.04, 2) });
      else if (what === "cx") change({ cx: clamp(x, 0, 1) });
      else if (what === "left" || what === "right") change({ width: clamp((Math.abs(x - p.cx) * 2 * width) / (head * height), 0.3, 1.6) });
      else change({ lines: { ...guide.lines, [what]: clamp((y - p.top) / head, 0.02, 0.98) } });
    },
  });
  const pc = (v: number) => `${v * 100}%`;
  const across = (y: number, name: string, what?: Grab, soft = false) => (
    <div key={name} className={`gl${soft ? " soft" : ""}`} style={{ top: pc(y) }}>
      <span className="tag">{name}</span>
      {move && what && <i className="grab" title={COPY.dragGuide(name)} {...drag(what)} />}
    </div>
  );
  const down = (x: number, what: Grab, name: string) => (
    <div key={what} className="gl v" style={{ left: pc(x) }}>{move && <i className="grab" title={COPY.dragGuide(name)} {...drag(what)} />}</div>
  );
  return (
    <div ref={box} className={`guides${move ? " move" : ""}`} style={{ "--z": z } as CSSProperties} aria-hidden="true">
      <div className="ghead" style={{ left: pc(p.cx - p.half), top: pc(p.top), width: pc(p.half * 2), height: pc(head) }} />
      {p.eyes.map((x, i) => <div key={i} className="gtick" style={{ left: pc(x), top: pc(p.lines.find((l) => l.id === "eyes")!.y - head * 0.05), height: pc(head * 0.1) }} />)}
      {across(p.top, COPY.guideLines.top, "top")}
      {p.lines.map((l) => across(l.y, COPY.guideLines[l.id], l.id))}
      {across(p.chin, COPY.guideLines.chin, "chin")}
      {p.shoulders < 1 && across(p.shoulders, COPY.guideLines.shoulders, undefined, true)}
      {p.heads.map((h) => across(h.y, COPY.guideHeads(h.n), undefined, true))}
      {p.feet !== undefined && across(p.feet, COPY.guideFeet(GUIDE_STYLES[guide.style].heads), undefined, true)}
      {down(p.cx, "cx", COPY.guideLines.centre)}
      {down(p.cx - p.half, "left", COPY.guideLines.side)}
      {down(p.cx + p.half, "right", COPY.guideLines.side)}
    </div>
  );
}
