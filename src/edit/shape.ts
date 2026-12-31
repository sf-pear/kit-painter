import type { Box, Point } from "./mask";

/**
 * Where a piece of the picture is put: moved, scaled and turned as a box, and bent by a mesh of 4 by 4 points. Only
 * numbers: the pixels are read once, from the original, by `piece.ts`, however often this changes.
 */
export type Shape = {
  /** Where the piece was. */
  box: Box;
  /** Where the box's middle is now. */
  x: number;
  y: number;
  /** Below nothing: flipped. */
  sx: number;
  sy: number;
  /** In radians, clockwise. */
  angle: number;
  /** Warp: where the mesh's points are, row by row, before the box is moved. None: not bent. */
  mesh?: readonly Point[] | undefined;
};
/** The points along each side of the mesh. */
export const MESH = 4;
/** A handle on the box: which side of its middle it is on, across and down. */
export type Handle = readonly [across: -1 | 0 | 1, down: -1 | 0 | 1];
export const HANDLES: readonly Handle[] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
/** The least a box can be scaled to, as a part of what it was. */
const LEAST = 0.02;

export const shapeOf = (box: Box): Shape => ({ box, x: box.x + box.w / 2, y: box.y + box.h / 2, sx: 1, sy: 1, angle: 0 });
export const isUntouched = (s: Shape): boolean => !s.mesh && s.x === s.box.x + s.box.w / 2 && s.y === s.box.y + s.box.h / 2 && s.sx === 1 && s.sy === 1 && s.angle === 0;

/** Where the box puts a point of the picture, and back. */
export function putBy(s: Shape, [px, py]: Point): Point {
  const x = (px - s.box.x - s.box.w / 2) * s.sx, y = (py - s.box.y - s.box.h / 2) * s.sy, c = Math.cos(s.angle), n = Math.sin(s.angle);
  return [s.x + x * c - y * n, s.y + x * n + y * c];
}
export function takenBack(s: Shape, [px, py]: Point): Point {
  const x = px - s.x, y = py - s.y, c = Math.cos(s.angle), n = Math.sin(s.angle);
  return [(x * c + y * n) / s.sx + s.box.x + s.box.w / 2, (y * c - x * n) / s.sy + s.box.y + s.box.h / 2];
}

/** The mesh lying flat on its box. */
export const flatMesh = ({ x, y, w, h }: Box): Point[] => Array.from({ length: MESH * MESH }, (_, i) => [x + ((i % MESH) / (MESH - 1)) * w, y + (Math.floor(i / MESH) / (MESH - 1)) * h]);
export const meshOf = (s: Shape): readonly Point[] => s.mesh ?? flatMesh(s.box);
/**
 * How much each of the points along one side counts at a place along it (0–1): a smooth line through all of them, so a
 * point moved bends what is near and leaves the far end alone. Past the ends it goes straight on.
 */
export function weightsAt(t: number): number[] {
  const out = [0, 0, 0, 0], end = MESH - 1, at = Math.min(1, Math.max(0, t)) * end, i = Math.min(end - 1, Math.floor(at)), k = at - i, k2 = k * k, k3 = k2 * k;
  const past = (t < 0 ? t : t > 1 ? t - 1 : 0) * end;
  const line = [-0.5 * k3 + k2 - 0.5 * k, 1.5 * k3 - 2.5 * k2 + 1, -1.5 * k3 + 2 * k2 + 0.5 * k, 0.5 * k3 - 0.5 * k2];
  const slope = [-1.5 * k2 + 2 * k - 0.5, 4.5 * k2 - 5 * k, -4.5 * k2 + 4 * k + 0.5, 1.5 * k2 - k];
  line.forEach((v, n) => {
    const by = v + slope[n]! * past, j = i + n - 1;
    // The point before the first is as far from it as the second is, on the other side.
    if (j < 0) { out[0]! += 2 * by; out[1]! -= by; } else if (j > end) { out[end]! += 2 * by; out[end - 1]! -= by; } else out[j]! += by;
  });
  return out;
}
/** Where the mesh takes a place in the box (0–1 across and down), before the box is moved. */
export function bentTo(mesh: readonly Point[], u: number, v: number): Point {
  const across = weightsAt(u), down = weightsAt(v);
  let x = 0, y = 0;
  mesh.forEach(([px, py], i) => { const k = across[i % MESH]! * down[Math.floor(i / MESH)]!; x += px * k; y += py * k; });
  return [x, y];
}
/** What is taken hold of on the mesh: one of its points, or any place between them. */
export type Hold = { point: number } | { u: number; v: number };
/** The mesh dragged: what is held goes with the pointer, and what is near follows. */
export function bent(s: Shape, hold: Hold, dx: number, dy: number): Shape {
  const mesh = meshOf(s), [ox, oy] = takenBack(s, [s.x, s.y]), [tx, ty] = takenBack(s, [s.x + dx, s.y + dy]);
  let share: (i: number) => number;
  if ("point" in hold) share = (i) => (i === hold.point ? 1 : 0);
  else {
    const across = weightsAt(hold.u), down = weightsAt(hold.v), k = (i: number) => across[i % MESH]! * down[Math.floor(i / MESH)]!;
    const all = mesh.reduce((sum, _, i) => sum + k(i) ** 2, 0);
    share = (i) => k(i) / all;
  }
  return { ...s, mesh: mesh.map(([x, y], i) => [x + (tx - ox) * share(i), y + (ty - oy) * share(i)]) };
}
/** The place on the mesh nearest to a point, and how far off it is. */
export function nearestOn(s: Shape, [x, y]: Point): { u: number; v: number; off: number } {
  const mesh = meshOf(s);
  let best = { u: 0, v: 0, off: Infinity };
  const look = (u: number, v: number) => { const [px, py] = putBy(s, bentTo(mesh, u, v)), off = Math.hypot(px - x, py - y); if (off < best.off) best = { u, v, off }; };
  for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) look(i / 16, j / 16);
  for (let by = 1 / 32; by > 1e-3; by /= 2) { const { u, v } = best; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) look(Math.min(1, Math.max(0, u + a * by)), Math.min(1, Math.max(0, v + b * by))); }
  return best;
}

/** The box its handles are on, before it is moved: round the mesh, where it is bent. */
export function frameOf(s: Shape): Box {
  if (!s.mesh) return s.box;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let j = 0; j <= 12; j++) for (let i = 0; i <= 12; i++) { const [x, y] = bentTo(s.mesh, i / 12, j / 12); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
const spot = (f: Box, [across, down]: Handle): Point => [f.x + (f.w * (across + 1)) / 2, f.y + (f.h * (down + 1)) / 2];
export const handleAt = (s: Shape, handle: Handle): Point => putBy(s, spot(frameOf(s), handle));
/** The upright box round it, wherever it is and however it is turned. */
export function boxNow(s: Shape): Box {
  const f = frameOf(s), all = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map((c) => putBy(s, spot(f, c)));
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export const isInside = (s: Shape, at: Point): boolean => { const f = frameOf(s), [x, y] = takenBack(s, at); return x >= f.x && y >= f.y && x <= f.x + f.w && y <= f.y + f.h; };

/** Moved by whole pixels while it is neither scaled nor turned: then every pixel stays exactly as it was. */
export function moved(s: Shape, dx: number, dy: number): Shape {
  const whole = !s.mesh && Math.abs(s.sx) === 1 && Math.abs(s.sy) === 1 && s.angle === 0;
  return { ...s, x: s.x + (whole ? Math.round(dx) : dx), y: s.y + (whole ? Math.round(dy) : dy) };
}
/** A handle dragged to a point: a corner keeps the proportions, a side stretches, and the other end stays where it is. */
export function resized(s: Shape, handle: Handle, [px, py]: Point): Shape {
  const f = frameOf(s), far = spot(f, [-handle[0] as -1, -handle[1] as -1]), near = spot(f, handle), [ax, ay] = putBy(s, far);
  const c = Math.cos(s.angle), n = Math.sin(s.angle), x = (px - ax) * c + (py - ay) * n, y = (py - ay) * c - (px - ax) * n;
  const w = (near[0] - far[0]) * s.sx, h = (near[1] - far[1]) * s.sy;
  let kx = 1, ky = 1;
  if (handle[0] && handle[1]) kx = ky = (x * w + y * h) / (w * w + h * h);
  else if (handle[0]) kx = x / w;
  else ky = y / h;
  const least = (k: number, was: number) => Math.sign(was) * Math.max(LEAST, Math.abs(was) * Math.max(0, k));
  const next = { ...s, sx: least(kx, s.sx), sy: least(ky, s.sy) }, [bx, by] = putBy(next, far);
  return { ...next, x: next.x + ax - bx, y: next.y + ay - by };
}
/** Turned round its own middle. */
export function turned(s: Shape, by: number): Shape {
  const mid = handleAt(s, [0, 0]), next = { ...s, angle: s.angle + by }, [x, y] = handleAt(next, [0, 0]);
  return { ...next, x: next.x + mid[0] - x, y: next.y + mid[1] - y };
}
/** On the other side of an upright line, flipped. */
export const across = (s: Shape, mid: number): Shape => ({ ...s, x: 2 * mid - s.x, sx: -s.sx, angle: s.angle ? -s.angle : 0 });
/** Flipped where it is. */
export function flipped(s: Shape, way: "across" | "down"): Shape {
  const [x, y] = handleAt(s, [0, 0]);
  return way === "across" ? across(s, x) : { ...s, y: 2 * y - s.y, sy: -s.sy, angle: s.angle ? -s.angle : 0 };
}
/** The same done to what is on the other side of an upright line. */
export function twinOf(s: Shape, mid: number): Shape {
  const { box } = s, over = (x: number) => 2 * mid - x;
  return {
    ...s, box: { ...box, x: over(box.x + box.w) }, x: over(s.x), angle: s.angle ? -s.angle : 0,
    ...(s.mesh ? { mesh: s.mesh.map((_, i): Point => { const p = s.mesh![i - (i % MESH) + MESH - 1 - (i % MESH)]!; return [over(p[0]), p[1]]; }) } : {}),
  };
}
