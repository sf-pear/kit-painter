/** Draw's panels: which are on which side, and the arrangements they are kept in. No React here. */
export const PANELS = ["shade", "brush", "preview", "layers", "palette", "levels", "compare", "canvas", "people"] as const;
export type PanelId = (typeof PANELS)[number];
export type Side = "left" | "right" | "bottom";
export type Panel = { id: PanelId; /** Folded to its bar. */ folded?: true | undefined };
export type Layout = { name: string; left: Panel[]; right: Panel[]; /** Under the canvas, side by side. */ bottom: Panel[]; /** The sides put away. */ away: Side[]; /** How wide each is; the bottom, how tall. */ size: Record<Side, number> };
export type Layouts = { now: Layout; own: Layout[] };

/** The least and the most a side can be. */
export const LIMITS: Record<Side, readonly [number, number]> = { left: [208, 560], right: [208, 560], bottom: [112, 480] };
/** The two the app comes with. */
export const READY: readonly Layout[] = [
  { name: "Painting", left: [{ id: "shade" }, { id: "brush" }], right: [{ id: "preview" }, { id: "layers" }, { id: "palette" }, { id: "levels", folded: true }, { id: "canvas" }], bottom: [{ id: "people" }], away: [], size: { left: 224, right: 340, bottom: 180 } },
  { name: "Colours", left: [{ id: "shade" }, { id: "brush", folded: true }], right: [{ id: "compare" }, { id: "palette" }, { id: "levels" }], bottom: [{ id: "people" }], away: [], size: { left: 224, right: 420, bottom: 180 } },
];
export const START_LAYOUTS: Layouts = { now: READY[0]!, own: [] };

export const SIDES = ["left", "right", "bottom"] as const;
const all = (l: Layout): Panel[] => SIDES.flatMap((s) => l[s]);
export const sideOf = (l: Layout, id: PanelId): Side | undefined => SIDES.find((s) => l[s].some((p) => p.id === id));
/** Whether a panel can be seen into: there, not folded, and its side not put away. */
export const isOpen = (l: Layout, id: PanelId): boolean => { const s = sideOf(l, id); return !!s && !l.away.includes(s) && !l[s].find((p) => p.id === id)!.folded; };
const without = (l: Layout, id: PanelId): Layout => ({ ...l, ...Object.fromEntries(SIDES.map((s) => [s, l[s].filter((p) => p.id !== id)])) });
/** A panel at a place on a side; from the other side, or from nowhere. */
export function panelAt(l: Layout, id: PanelId, side: Side, to = Infinity): Layout {
  const was = all(l).find((p) => p.id === id) ?? { id }, next = without(l, id), list = [...next[side]];
  list.splice(Math.max(0, Math.min(list.length, to)), 0, was);
  return { ...next, [side]: list };
}
/** A panel shown, on a side that shows; or taken away. */
export const withPanel = (l: Layout, id: PanelId, on: boolean): Layout => {
  if (!on) return without(l, id);
  const next = sideOf(l, id) ? l : panelAt(l, id, id === "shade" || id === "brush" ? "left" : id === "people" ? "bottom" : "right");
  return withSide(next, sideOf(next, id)!, true);
};
export const withFold = (l: Layout, id: PanelId, folded: boolean): Layout => {
  const change = (list: Panel[]) => list.map((p) => (p.id === id ? { id, ...(folded ? { folded: true as const } : {}) } : p));
  return { ...l, ...Object.fromEntries(SIDES.map((s) => [s, change(l[s])])) };
};
/** A side put away, or back. */
export const withSide = (l: Layout, side: Side, shown: boolean): Layout => ({ ...l, away: shown ? l.away.filter((s) => s !== side) : [...new Set([...l.away, side])] });
/** A panel ready to use, wherever it was. */
export const opened = (l: Layout, id: PanelId): Layout => withFold(withPanel(l, id, true), id, false);
export const withSize = (l: Layout, side: Side, size: number): Layout => ({ ...l, size: { ...l.size, [side]: Math.round(Math.min(LIMITS[side][1], Math.max(LIMITS[side][0], size))) } });

/** Kept under a name; one of yours called so is replaced. */
export const savedAs = (all: Layouts, name: string): Layouts => { const now = { ...all.now, name }; return { now, own: [...all.own.filter((l) => l.name !== name), now] }; };
export const layoutNamed = (all: Layouts, name: string): Layout | undefined => [...READY, ...all.own].find((l) => l.name === name);

/** What was kept in the browser, with only what the app still has. */
export function readLayouts(v: unknown): Layouts {
  const layout = (x: unknown): Layout | undefined => {
    const l = x as Partial<Layout> | undefined;
    if (!l || typeof l.name !== "string" || !Array.isArray(l.left) || !Array.isArray(l.right)) return undefined;
    const seen = new Set<string>();
    const list = (all: Panel[]) => all.filter((p) => PANELS.includes(p?.id) && !seen.has(p.id) && !!seen.add(p.id)).map((p): Panel => ({ id: p.id, ...(p.folded ? { folded: true } : {}) }));
    const base: Layout = { name: l.name, left: list(l.left), right: list(l.right), bottom: list(Array.isArray(l.bottom) ? l.bottom : READY[0]!.bottom), away: SIDES.filter((s) => l.away?.includes?.(s)), size: READY[0]!.size };
    return SIDES.reduce((b, s) => withSize(b, s, Number(l.size?.[s]) || READY[0]!.size[s]), base);
  };
  const all = v as Partial<Layouts> | undefined, now = layout(all?.now);
  return now ? { now, own: (Array.isArray(all?.own) ? all.own : []).flatMap((x) => layout(x) ?? []) } : START_LAYOUTS;
}
