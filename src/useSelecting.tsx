import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { added, boxMask, inverted, isPicked, loopMask, outlineOf, removed, wandMask, type Mask, type Point } from "./edit/mask";
import { cuttingOf, lift, pasted, shownOf, split, type Cutting, type Moment, type Piece, type Placing } from "./edit/piece";
import { HANDLES, MESH, across, bent, bentTo, boxNow, flipped, frameOf, handleAt, isInside, meshOf, moved, nearestOn, putBy, resized, turned, twinOf, type Handle, type Hold, type Shape } from "./edit/shape";
import { snapped, snappedAngle, type Line } from "./edit/snapping";

/**
 * Select and Transform: what is picked on the canvas, the piece of paint being moved or bent, and what is drawn over
 * the canvas for them. The sums are in `src/edit/`. The drawing itself is only changed by Done, in one step: until
 * then the canvas is shown a copy.
 */
export type SelectKind = "lasso" | "box" | "wand";
export type SelectMode = "new" | "add" | "remove";
/** A press on the canvas, wherever it was heard. */
type Press = { pointerId: number; pointerType: string; clientX: number; clientY: number; shiftKey: boolean };
/** What was copied, and which drawing's look it has. */
type Clip = { cut: Cutting; from: string };

export type SelectingWith = {
  width: number;
  height: number;
  /** The drawing worked on; nothing while there is none, or outside Draw. */
  target: string | undefined;
  use: "select" | "transform" | "other";
  choose: (use: "select" | "transform" | "back") => void;
  /** Where the upright mirror line is, in pixels, and whether what is done is done on both sides of it. */
  mid: number;
  both: boolean;
  /** Where a press is on the canvas, in its pixels, as shown. */
  at: (e: { clientX: number; clientY: number }) => Point;
  /** How many of the canvas's pixels one on the screen is. */
  perPixel: () => number;
  read: (id: string) => ImageData;
  has: (id: string) => boolean;
  placing: (id: string) => Placing | undefined;
  /** What is shown in a drawing's place; nothing: itself again. */
  stand: (id: string, canvas: HTMLCanvasElement | undefined) => void;
  /** Drawings changed, as one undo step. */
  commit: (changes: { id: string; data: ImageData }[], what: "transform" | "clear" | "move") => void;
  /** A cutting from one drawing made to look the same on another. */
  suited: (cut: Cutting, from: string, to: string) => Cutting;
};

/** How near a handle a press takes hold of it, in screen pixels. */
const REACH = { touch: 24, pen: 18, mouse: 12 } as const;
const reachOf = (e: Press) => REACH[e.pointerType as keyof typeof REACH] ?? REACH.mouse;
/** How far, in screen pixels, a piece is drawn to what it lines up with. */
const PULL = 7;
/** How far the turning handle is from the box, in screen pixels. */
const STALK = 30;
/** A press that moves less than this, in screen pixels, is a tap. */
const TAP = 4;

type Drag = { pointer: number; from: Point; x: number; y: number; moved: boolean; /** It was taken hold of on the other side of the mirror line. */ over?: boolean } & (
  | { kind: "loop"; points: Point[] } | { kind: "box" } | { kind: "tap" } | { kind: "lift" }
  | { kind: "move" | "turn"; was: Moment } | { kind: "size"; handle: Handle; off: Point; was: Moment } | { kind: "bend"; hold: Hold; was: Moment });

export function useSelecting(w: SelectingWith) {
  const W = w.width, H = w.height, now = useRef(w);
  now.current = w;
  const [kind, setKind] = useState<SelectKind>("lasso"), [mode, setMode] = useState<SelectMode>("new"), [tolerance, setTolerance] = useState(32);
  const [snapping, setSnapping] = useState(true), [warp, setWarp] = useState(false);
  const [mask, setMaskNow] = useState<Mask>(), [outline, setOutline] = useState(""), [drawing, setDrawing] = useState<readonly Point[]>([]), [lines, setLines] = useState<Line[]>([]);
  const masked = useRef(mask), clip = useRef<Clip>(undefined), [hasClip, setHasClip] = useState(false);
  const setMask = (m: Mask | undefined) => { const path = m ? outlineOf(m, W, H) : ""; masked.current = path ? m : undefined; setMaskNow(masked.current); setOutline(path); };
  // Another canvas has nothing picked on it.
  useEffect(() => setMask(undefined), [W, H]);

  // ----- the piece in hand -----
  const held = useRef<{ piece: Piece; id: string; canvas: HTMLCanvasElement; image: ImageData; past: Moment[]; future: Moment[]; things?: ReturnType<Piece["things"]> } | undefined>(undefined);
  /** How it is to start when Transform is next begun, if not by lifting what is picked. */
  const coming = useRef<"paste" | "other" | "across" | "down" | undefined>(undefined);
  const [, setTurn] = useState(0), [again, setAgain] = useState(0), frame = useRef(0), drag = useRef<Drag>(undefined);
  const redraw = () => setTurn((n) => n + 1);
  const draw = (draft: boolean) => {
    cancelAnimationFrame(frame.current);
    const go = () => {
      const h = held.current;
      if (!h) return;
      const box = h.piece.render(draft);
      if (box) h.canvas.getContext("2d")!.putImageData(h.image, 0, 0, box.x, box.y, box.w, box.h);
      now.current.stand(h.id, h.canvas);
      redraw();
    };
    if (draft) frame.current = requestAnimationFrame(go); else go();
  };
  const begin = () => {
    const { target, read, has, placing, both, mid, suited } = now.current, how = coming.current;
    coming.current = undefined;
    if (held.current || !target || (how !== "paste" && !has(target))) return;
    const on = read(target), at = placing(target), c = how === "paste" ? clip.current : undefined;
    const piece = c ? pasted(on, suited(c.cut, c.from, target), at) : lift(on, masked.current, { placing: at, copy: how === "other", mid: both && how !== "other" ? mid : undefined });
    if (!piece) { redraw(); return; }
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    held.current = { piece, id: target, canvas, image: new ImageData(piece.out as Uint8ClampedArray<ArrayBuffer>, W, H), past: [], future: [] };
    if (how === "other") piece.shape = across(piece.shape, mid);
    if (how === "across" || how === "down") { held.current.past.push(piece.now); piece.shape = flipped(piece.shape, how); }
    draw(false);
  };
  const drop = () => { const h = held.current; cancelAnimationFrame(frame.current); held.current = undefined; drag.current = undefined; setLines([]); if (h) now.current.stand(h.id, undefined); redraw(); return h; };
  /** The piece stays where it is now. */
  const settle = () => {
    const h = drop();
    if (!h || h.piece.same || !now.current.has(h.id)) return;
    h.piece.render();
    setMask(undefined);
    now.current.commit([{ id: h.id, data: h.image }], "transform");
  };
  /** Before anything that reads or changes the drawing: what is in hand is put down, and taken up again if Transform goes on. */
  const putDown = () => { if (!held.current) return; settle(); setAgain((n) => n + 1); };
  /** Let go of, as if it hadn't been taken up; Transform takes it up again as it is then. */
  const letGo = () => { drop(); setAgain((n) => n + 1); };
  const on = w.use === "transform";
  // In hand for as long as Transform is, on one drawing.
  useEffect(() => { if (!on) return; begin(); return settle; }, [on, w.target, again]);
  // Symmetry turned on or off before anything was done to it.
  useEffect(() => { if (held.current?.piece.same && !drag.current) letGo(); }, [w.both]);

  /** One change to the piece, to go back to. */
  const alter = (to: (s: Shape) => Shape) => { const h = held.current; if (!h) return; h.past.push(h.piece.now); h.future = []; h.piece.shape = to(h.piece.shape); draw(false); };
  /** Undo and redo while a piece is in hand go through what was done to it. Undo before anything was: it is let go of. */
  const step = (way: "undo" | "redo"): boolean => {
    const h = held.current;
    if (!h) return false;
    if (drag.current) return true;
    const from = way === "undo" ? h.past : h.future, to = way === "undo" ? h.future : h.past, was = from.pop();
    if (was) { to.push(h.piece.now); h.piece.back(was); draw(false); } else if (way === "undo") { drop(); now.current.choose("back"); }
    return true;
  };
  const cancel = () => { drop(); now.current.choose("back"); };
  const finish = () => { settle(); now.current.choose("back"); };
  const start = (how: NonNullable<typeof coming.current>) => { setWarp(false); if (held.current) settle(); coming.current = how; if (now.current.use === "transform") setAgain((n) => n + 1); else now.current.choose("transform"); };
  const otherSide = () => {
    const h = held.current;
    if (!h) { start("other"); return; }
    h.past.push(h.piece.now); h.future = [];
    h.piece.stamp();
    h.piece.shape = across(h.piece.shape, now.current.mid);
    h.things = undefined;
    draw(false);
  };

  // ----- what is done with what is picked -----
  const parts = () => { const { target, has, read, placing } = now.current; if (!target || !has(target)) return undefined; const px = read(target); return { target, px, ...split(px, masked.current, placing(target)) }; };
  const image = (data: Uint8ClampedArray) => new ImageData(data as Uint8ClampedArray<ArrayBuffer>, W, H);
  const copy = () => { const p = parts(), cut = p && cuttingOf(p.piece, now.current.placing(p.target)); if (!p || !cut) return; clip.current = { cut, from: p.target }; setHasClip(true); };
  const clear = () => { const p = parts(); if (p && masked.current && cuttingOf(p.piece)) now.current.commit([{ id: p.target, data: image(p.rest) }], "clear"); };
  const moveTo = (to: string) => {
    const p = parts(), { placing, suited, read, commit } = now.current, cut = p && cuttingOf(p.piece, placing(p.target));
    if (!p || !cut) return;
    const its = pasted(read(to), suited(cut, p.target, to), placing(to));
    its.render();
    commit([{ id: p.target, data: image(p.rest) }, { id: to, data: image(its.out) }], "move");
    setMask(undefined);
  };
  const join = (m: Mask, how: SelectMode) => { const was = masked.current; setMask(how === "new" || (!was && how === "add") ? m : how === "add" ? added(was!, m) : was && removed(was, m)); };

  // ----- pressing, dragging, letting go -----
  const down = (e: Press) => {
    if (drag.current) return;
    let p = now.current.at(e);
    const base = { pointer: e.pointerId, from: p, x: e.clientX, y: e.clientY, moved: false };
    if (now.current.use === "select") {
      if (mode === "new" && masked.current && isPicked(masked.current, W, p)) drag.current = { ...base, kind: "lift" };
      else drag.current = kind === "wand" ? { ...base, kind: "tap" } : kind === "box" ? { ...base, kind: "box" } : { ...base, kind: "loop", points: [p] };
      return;
    }
    const h = held.current;
    if (!h) return;
    const k = now.current.perPixel(), off = (q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]) / k, reach = reachOf(e), { piece } = h;
    let over = false;
    const take = (d: Partial<Drag> & Pick<Drag, "kind">) => { drag.current = { ...base, from: p, over, was: h.piece.now, ...d } as Drag; };
    // The other side is as good to take hold of as this one.
    if (piece.mid !== undefined && !isInside(piece.shape, p) && isInside(twinOf(piece.shape, piece.mid), p)) { p = [2 * piece.mid - p[0], p[1]]; over = true; }
    if (warp) {
      const s = piece.shape, points = meshSpots(s, k).map(({ i, at }) => ({ i, off: off(at) })).sort((a, b) => a.off - b.off), near = nearestOn(s, p), size = boxNow(s);
      // On a small piece the points are close together: each gets its share of the room.
      if (points[0]!.off <= Math.min(reach, Math.max(8, Math.min(size.w, size.h) / k / 4)) || (points[0]!.off <= reach && near.off / k > 2)) take({ kind: "bend", hold: { point: points[0]!.i } });
      else if (near.off / k <= 2) take({ kind: "bend", hold: { u: near.u, v: near.v } });
      else take({ kind: "move" });
      return;
    }
    if (off(stalkOf(piece.shape, k)) <= reach) { take({ kind: "turn" }); return; }
    const s = piece.shape, size = boxNow(s), room = isInside(s, p) ? Math.min(reach, Math.min(size.w, size.h) / k / 3) : reach;
    const best = handlesOf(s, k).map((handle) => ({ handle, spot: handleAt(s, handle) })).map((x) => ({ ...x, off: off(x.spot) })).sort((a, b) => a.off - b.off)[0]!;
    if (best.off <= room) take({ kind: "size", handle: best.handle, off: [best.spot[0] - p[0], best.spot[1] - p[1]] });
    else take({ kind: "move" });
  };
  const move = (e: Press) => {
    let d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP) return;
    let p = now.current.at(e);
    const first = !d.moved;
    d.moved = true;
    if (d.kind === "loop") { const [x, y] = d.points.at(-1)!; if (Math.hypot(p[0] - x, p[1] - y) >= now.current.perPixel()) { d.points.push(p); setDrawing([...d.points]); } return; }
    if (d.kind === "box") { const [x, y] = d.from; setDrawing([[x, y], [p[0], y], p, [x, p[1]]]); return; }
    if (d.kind === "tap") return;
    if (d.kind === "lift") {
      // Dragged from inside what is picked: it comes along, and Transform goes on with it.
      begin();
      const h = held.current;
      if (!h) { drag.current = undefined; return; }
      const over = h.piece.mid !== undefined && !isInside(h.piece.shape, d.from), from: Point = over ? [2 * h.piece.mid! - d.from[0], d.from[1]] : d.from;
      d = { pointer: d.pointer, x: d.x, y: d.y, moved: true, from, over, kind: "move", was: h.piece.now };
      drag.current = d;
      setWarp(false);
      now.current.choose("transform");
    }
    const h = held.current;
    if (!h || !("was" in d)) return;
    if (first) { h.past.push(d.was); h.future = []; }
    const s = d.was.shape, k = now.current.perPixel();
    if (d.over && h.piece.mid !== undefined) p = [2 * h.piece.mid - p[0], p[1]];
    let dx = p[0] - d.from[0], dy = p[1] - d.from[1], found: Line[] = [];
    if (d.kind === "move") {
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      let next = moved(s, dx, dy);
      if (snapping) {
        h.things ??= h.piece.things();
        const by = snapped(boxNow(next), h.things, PULL * k, now.current.mid);
        next = moved(next, by.dx, by.dy);
        found = by.lines;
      }
      h.piece.shape = next;
    } else if (d.kind === "size") h.piece.shape = resized(s, d.handle, [p[0] + d.off[0], p[1] + d.off[1]]);
    else if (d.kind === "turn") {
      const [cx, cy] = handleAt(s, [0, 0]), by = Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(d.from[1] - cy, d.from[0] - cx);
      h.piece.shape = turned(s, snapping ? snappedAngle(s.angle + by) - s.angle : by);
    } else if (d.kind === "bend") h.piece.shape = bent(s, d.hold, dx, dy);
    setLines(found);
    draw(true);
  };
  const up = (e: Press) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    drag.current = undefined;
    setLines([]);
    if ("was" in d) { if (d.moved) draw(false); return; }
    setDrawing([]);
    const { target, has, read, placing, at } = now.current, p = at(e);
    if (d.kind === "lift" || (!d.moved && d.kind !== "tap")) { if (mode === "new") setMask(undefined); return; }
    if (d.kind === "loop") join(loopMask(d.points, W, H), mode);
    else if (d.kind === "box") join(boxMask(d.from, p, W, H), mode);
    // A second tap with the wand adds to the first.
    else if (d.kind === "tap" && !d.moved && target && has(target)) join(wandMask(shownOf(read(target), placing(target)), W, H, d.from[0], d.from[1], tolerance), mode === "new" ? "add" : mode);
  };
  /** The drag was never meant (a second finger, a palm): as if it hadn't been. */
  const forget = () => {
    const d = drag.current, h = held.current;
    drag.current = undefined;
    setDrawing([]); setLines([]);
    if (d && "was" in d && d.moved && h) { h.past.pop(); h.piece.back(d.was); draw(false); }
  };

  return {
    kind, setKind, mode, setMode, tolerance, setTolerance, snapping, setSnapping, warp, setWarp,
    mask, outline, drawing, lines, piece: held.current?.piece, canRedo: !!held.current?.future.length, hasClip, empty: on && !held.current,
    down, move, up, forget, step, cancel, finish, putDown, letGo, copy, clear, moveTo, otherSide,
    /** The drawing that has a piece lifted off it. */
    holds: () => held.current?.id,
    paste: () => start("paste"),
    flip: (way: "across" | "down") => alter((s) => flipped(s, way)),
    /** From Select: what is picked is flipped, and Transform goes on with it. */
    flipPicked: (way: "across" | "down") => start(way),
    invert: () => setMask(inverted(masked.current ?? new Uint8Array(W * H))),
    deselect: () => setMask(undefined),
    /** Escape: the piece is let go of, or else what is picked. */
    escape: () => { if (held.current) cancel(); else setMask(undefined); },
  };
}
export type Selecting = ReturnType<typeof useSelecting>;

/** The handles there is room for: a side too short to have one of its own between its corners has none. */
const ROOM = 34;
function handlesOf(s: Shape, k: number): readonly Handle[] {
  const long = (a: Handle, b: Handle) => { const [x, y] = handleAt(s, a), [u, v] = handleAt(s, b); return Math.hypot(x - u, y - v) / k >= ROOM; };
  const wide = long([-1, -1], [1, -1]), high = long([-1, -1], [-1, 1]);
  return HANDLES.filter(([across, down]) => (across && down) || (across ? high : wide));
}
/** The mesh's points there is room for: across a thin piece only the outer ones, until it is seen closer up. The lines between can be dragged too. */
function meshSpots(s: Shape, k: number): { i: number; at: Point }[] {
  const f = frameOf(s), wide = (f.w * Math.abs(s.sx)) / k >= ROOM * 1.5, high = (f.h * Math.abs(s.sy)) / k >= ROOM * 1.5, end = MESH - 1;
  return meshOf(s).map((p, i) => ({ i, at: putBy(s, p), x: i % MESH, y: Math.floor(i / MESH) })).filter(({ x, y }) => (wide || x === 0 || x === end) && (high || y === 0 || y === end));
}
/** Where the turning handle is: beyond the top of the box. */
function stalkOf(s: Shape, k: number): Point {
  const [x, y] = handleAt(s, [0, -1]), [cx, cy] = handleAt(s, [0, 0]), far = Math.hypot(x - cx, y - cy) || 1, by = STALK * k;
  // No room above it: inside.
  const to = (d: number): Point => [x + ((x - cx) / far) * d, y + ((y - cy) / far) * d];
  return to(by)[1] < 0 ? to(-by) : to(by);
}

const d = (points: readonly Point[], closed = true) => (points.length ? `M${points.map(([x, y]) => `${x} ${y}`).join("L")}${closed ? "Z" : ""}` : "");
/** Over the canvas, as big as it: the edge of what is picked, and the handles of the piece in hand. `z`: the view's zoom. */
export function SelectOverlay({ on, width: W, height: H, z, perPixel, painting }: { on: Selecting; width: number; height: number; z: number; perPixel: number; /** A brush is in hand: what it can't reach is striped. */ painting: boolean }): ReactNode {
  const { piece } = on, s = piece?.shape, twin = s && piece.mid !== undefined ? twinOf(s, piece.mid) : undefined;
  const line = (path: string, name = "") => path && <><path d={path} className={`under ${name}`} /><path d={path} className={name} /></>;
  const frame = (x: Shape) => d(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map((h) => handleAt(x, h)));
  const mesh = (x: Shape) => { const m = meshOf(x), run = Array.from({ length: 13 }, (_, i) => i / 12); return [0, 1, 2, 3].map((i) => i / (MESH - 1)).flatMap((v) => [d(run.map((u) => putBy(x, bentTo(m, u, v))), false), d(run.map((u) => putBy(x, bentTo(m, v, u))), false)]).join(""); };
  const dot = (p: Point, key: string, name: string) => <i key={key} className={`boxhandle ${name}`} style={{ left: `${(p[0] / W) * 100}%`, top: `${(p[1] / H) * 100}%`, "--z": z } as CSSProperties} />;
  const stalk = s && !on.warp && stalkOf(s, perPixel);
  return <>
    <svg className="picked" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ "--px": perPixel } as CSSProperties}>
      {!s && on.outline && painting && <>
        <defs><pattern id="outside" width={8 * perPixel} height={8 * perPixel} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={2.5 * perPixel} height={8 * perPixel} /></pattern></defs>
        <path className="outside" d={`M0 0H${W}V${H}H0Z${on.outline}`} fillRule="evenodd" fill="url(#outside)" />
      </>}
      {!s && line(on.outline, "ants")}
      {line(d(on.drawing))}
      {twin && line(on.warp ? mesh(twin) : frame(twin), "faint")}
      {s && line(on.warp ? mesh(s) : frame(s))}
      {stalk && line(d([handleAt(s, [0, -1]), stalk], false))}
      {on.lines.map((l, i) => <path key={i} className="lined" d={l.x !== undefined ? `M${l.x} ${l.from}V${l.to}` : `M${l.from} ${l.y}H${l.to}`} />)}
    </svg>
    {s && !on.warp && handlesOf(s, perPixel).map((h) => dot(handleAt(s, h), h.join(), h[0] && h[1] ? "corner" : "edge"))}
    {stalk && dot(stalk, "turn", "turn")}
    {s && on.warp && meshSpots(s, perPixel).map(({ i, at }) => dot(at, String(i), "point"))}
  </>;
}
