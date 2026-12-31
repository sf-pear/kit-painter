import { artworkLayer, folderOf, pickOf, pictureKeys, type Doc, type Layer, type Option } from "./kit";

/** What a change to the kit is made with, everywhere: how the kit is after it, what History calls it, and a `key` for what is one step while it is dragged or typed. No React here. */
export type ChangeKit = (change: (d: Doc) => Doc, label: string, key?: string) => void;

type Fields = Record<string, unknown>;
/** What is looked into rather than taken whole: which of these changed is told one by one. */
type Deep = { [field: string]: Deep };
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isFields = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);

/** `now`, with what changed on the way from one to the other as it is at the other end. What didn't change stays as it is now. */
function brought<T extends object>(now: T, from: T, to: T, deep: Deep = {}): T {
  const next = { ...now } as Fields, a = from as Fields, b = to as Fields;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[key] === b[key]) continue;
    if (deep[key] && isFields(next[key]) && isFields(a[key]) && isFields(b[key])) next[key] = brought(next[key], a[key], b[key], deep[key]);
    else if (key in b) next[key] = b[key];
    else delete next[key];
  }
  return next as T;
}
const CHARACTER: Deep = { picks: {}, colours: {}, fades: {} };

/** The kit after a step is undone or redone: from how it was at one end of the step to how it was at the other. What is being looked at is no step, so it stays: what is picked, and whether the guide shows. */
export function stepTo(now: Doc, from: Doc, to: Doc): Doc {
  const next = brought(now, from, to, { character: CHARACTER });
  if (next.guide && now.guide) next.guide = { ...next.guide, on: now.guide.on };
  return lookingAt(next, { part: now.partId, option: now.optionId, layer: now.layerId }, to);
}

/** What is picked: a feature, its option and layer. */
export type Spot = { part?: string | undefined; option?: string | undefined; layer?: string | undefined };
/** The kit with something picked, as far as it is there; `otherwise`: a kit that says what is picked where it isn't. */
export function lookingAt(doc: Doc, at: Spot, otherwise: Doc = doc): Doc {
  const find = (id: string | undefined) => doc.parts.find((p) => p.id === id);
  const part = find(at.part) ?? find(otherwise.partId) ?? doc.parts[0]!;
  const option = part.options.find((o) => o.id === at.option) ?? part.options.find((o) => o.id === otherwise.optionId);
  const layer = part.layers.find((l) => l.id === at.layer) ?? part.layers.find((l) => l.id === otherwise.layerId) ?? artworkLayer(doc, part, option ?? pickOf(doc.character, part)) ?? part.layers[0]!;
  return doc.partId === part.id && doc.optionId === option?.id && doc.layerId === layer.id ? doc : { ...doc, partId: part.id, optionId: option?.id, layerId: layer.id };
}

/** Where a drawing is, by its key. */
export function spotOf(doc: Doc, key: string): Spot | undefined {
  const [option, layer] = key.split(":"), part = doc.parts.find((p) => p.options.some((o) => o.id === option));
  return part && { part: part.id, option, layer };
}

/** Where to look to see what a step changed. Nothing: it is seen from where one is, or there is nothing left to see. */
export function changedAt(now: Doc, from: Doc, to: Doc): Spot | undefined {
  const old = new Map(from.parts.map((p) => [p.id, p]));
  const parts = from.parts === to.parts ? [] : to.parts.filter((p) => !same(old.get(p.id), p));
  // Where several changed, the one looked at will do.
  const part = parts.find((p) => p.id === now.partId) ?? parts[0];
  if (part) {
    const was = old.get(part.id);
    const other = <T extends Option | Layer>(list: readonly T[], before: readonly T[] | undefined) => list.find((x) => !same(before?.find((y) => y.id === x.id), x))?.id;
    const here = part.id === now.partId ? { option: now.optionId, layer: now.layerId } : {};
    const option = was && other(part.options, was.options), layer = was && other(part.layers, was.layers);
    return { part: part.id, option: option ?? here.option, layer: layer ?? here.layer };
  }
  const levels = from.levels === to.levels ? undefined : [...new Set([...Object.keys(from.levels ?? {}), ...Object.keys(to.levels ?? {})])].find((k) => !same(from.levels?.[k], to.levels?.[k]));
  if (levels) return spotOf(to, levels);
  // What is drawn was worn, and another option is now: that one is what is drawn. Something drawn but not worn stays.
  const its = now.parts.find((p) => p.id === now.partId);
  if (its && pickOf(from.character, its)?.id === now.optionId && !same(from.character.picks[its.id], to.character.picks[its.id])) return { part: its.id, option: pickOf(to.character, its)?.id, layer: now.layerId };
  return undefined;
}

/** The kept character a step changed or brought back. One that only went along with a change to a feature or a palette isn't it. */
export const savedAt = (from: Doc, to: Doc): string | undefined => (from.saved === to.saved || from.parts !== to.parts || from.palettes !== to.palettes ? undefined : to.saved.find((s) => !same(from.saved.find((x) => x.id === s.id), s))?.id);

/** The drawings a change takes out of the kit, and those it brings. */
export function drawingsMoved(from: Doc, to: Doc): { gone: string[]; back: string[] } {
  if (from.parts === to.parts) return { gone: [], back: [] };
  const a = new Set(pictureKeys(from)), b = new Set(pictureKeys(to));
  return { gone: [...a].filter((k) => !b.has(k)), back: [...b].filter((k) => !a.has(k)) };
}
/** The drawings no kit of these has: nothing can bring them back. */
export function strays(keys: readonly string[], doc: Doc, held: () => readonly object[]): string[] {
  const now = new Set(pictureKeys(doc)), out = keys.filter((k) => !now.has(k));
  if (!out.length) return [];
  const needed = new Set([...new Map((held() as Doc[]).map((d) => [d.parts, d])).values()].flatMap(pictureKeys));
  return out.filter((k) => !needed.has(k));
}

/** Whether something shown alone is still there: a feature by its id, or a category by its name. */
export const stillThere = (doc: Doc, by: string, key: (folder: string) => string): boolean => doc.parts.some((p) => p.id === by) || doc.folders.some((f) => key(f.name) === by) || doc.parts.some((p) => { const f = folderOf(p); return !!f && key(f) === by; });
