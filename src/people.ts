import { layersOf, pickOf, randomCharacter, wearingOnly, withPick, wornOf, type Character, type Doc, type Option, type Part } from "./kit";
import { SKIN, axesOf, axisOf, colourOf, listFor, lockedTo, variedAxes, withColour } from "./lists";

/**
 * The test characters: a few different people who all wear what is being drawn. One of them is on the canvas, and
 * for that one the kit's `character` is what counts. No React here.
 */
export type Person = { character: Character; /** Stays when the others are rolled again. */ kept?: true | undefined };
export type Cast = { people: Person[]; /** Which of them is on the canvas. */ on: number };
export const PEOPLE = 4;

/** The test characters as they are now, the one on the canvas up to date. */
export function castOf(doc: Doc): Cast {
  const cast = doc.cast ?? { people: [{ character: doc.character }], on: 0 };
  return { on: cast.on, people: cast.people.map((p, i) => (i === cast.on ? { ...p, character: doc.character } : p)) };
}

const shuffled = <T,>(all: readonly T[]): T[] => all.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const isBeard = (doc: Doc, p: Part) => p.layers.some((l) => axisOf(doc, l) === "beard");
/** Someone new: any option of each slot, but seldom a beard, a bald head or something worn several at once, so what is drawn stays in sight. */
export function someone(doc: Doc): Character {
  const c = randomCharacter(doc), picks = { ...c.picks };
  for (const p of doc.parts) {
    if (p.many) picks[p.id] = Math.random() < 0.2 ? shuffled(p.options).slice(0, 1).map((o) => o.id) : [];
    else if (p.canBeEmpty && isBeard(doc, p) && Math.random() < 0.6) picks[p.id] = null;
    // Bald now and then, not one in five.
    else if (picks[p.id] === null && p.layers.some((l) => axisOf(doc, l) === "hair") && Math.random() < 0.6) picks[p.id] = shuffled(p.options)[0]!.id;
  }
  return { ...c, picks };
}

/** The test characters rolled again, all but the kept ones and the one on the canvas: as different from each other as the kit allows. */
export function rolled(doc: Doc): Cast {
  const { people, on } = castOf(doc);
  const stays = (i: number) => !!people[i] && (i === on || !!people[i].kept);
  const all = Array.from({ length: Math.max(PEOPLE, people.length) }, (_, i): Person => (stays(i) ? people[i]! : { character: someone(doc) }));
  const fixed = all.filter((_, i) => stays(i)).map((p) => p.character);
  /** Hands each new person one of `ids`, first the ones nobody has yet. */
  const deal = (ids: string[], has: (c: Character) => string | null | undefined, give: (c: Character, id: string) => Character) => {
    let deck: string[] = [];
    const taken = new Set(fixed.map(has));
    all.forEach((p, i) => {
      if (stays(i) || has(p.character) === null) return;
      if (!deck.length) { deck = shuffled(ids); deck.sort((a, b) => Number(taken.has(a)) - Number(taken.has(b))); taken.clear(); }
      all[i] = { character: give(p.character, deck.shift()!) };
    });
  };
  for (const p of doc.parts) if (!p.many) deal(p.options.map((o) => o.id), (c) => pickOf(c, p)?.id ?? null, (c, id) => withPick(c, p.id, id));
  for (const a of variedAxes(doc)) deal(listFor(doc, a).colours.map((x) => x.id), (c) => colourOf(doc, c, a).id, (c, id) => withColour(c, a, id));
  return { on, people: all };
}

/**
 * People for Compare, row by row: a different one in every picture. Each choice goes to what its column has
 * least of and its neighbour hasn't, so neither a row nor a column repeats someone while the kit has enough to choose from.
 */
export function crowd(doc: Doc, columns: number, rows = PEOPLE): Character[] {
  const all = Array.from({ length: columns * rows }, () => someone(doc));
  const spread = (ids: string[], has: (c: Character) => string | null | undefined, give: (c: Character, id: string) => Character) => {
    for (let i = 0; i < all.length; i++) {
      if (has(all[i]!) === null) continue;
      const above: Character[] = [], beside = i % columns ? has(all[i - 1]!) : undefined;
      for (let j = i - columns; j >= 0; j -= columns) above.push(all[j]!);
      const cost = (id: string) => above.filter((c) => has(c) === id).length + (id === beside ? 1.5 : 0) + Math.random() * 0.4;
      all[i] = give(all[i]!, ids.map((id) => [cost(id), id] as const).sort((a, b) => a[0] - b[0])[0]![1]);
    }
  };
  for (const p of doc.parts) if (!p.many) spread(p.options.map((o) => o.id), (c) => pickOf(c, p)?.id ?? null, (c, id) => withPick(c, p.id, id));
  for (const a of variedAxes(doc)) spread(listFor(doc, a).colours.map((x) => x.id), (c) => colourOf(doc, c, a).id, (c, id) => withColour(c, a, id));
  return all;
}

/** A person wearing the option being drawn, as strongly as the canvas shows it. */
export function wearing(doc: Doc, c: Character, part: Part, option: Option | undefined): Character {
  const fade = doc.character.fades?.[part.id];
  const on = option ? wearingOnly(c, part, option.id) : { ...c, picks: { ...c.picks, [part.id]: part.many ? [] : null } };
  return part.fades && fade !== undefined ? { ...on, fades: { ...on.fades, [part.id]: fade } } : on;
}
/** Another person on the canvas (as `as`, or wearing what is drawn); the one who was there goes back as they are now. */
export function withPerson(doc: Doc, i: number, part: Part, option: Option | undefined, as?: Character): Doc {
  const { people } = castOf(doc), next = people[i];
  if (!next) return doc;
  return { ...doc, cast: { people, on: i }, character: as ?? wearing(doc, next.character, part, option) };
}
/** Someone from Compare on the canvas, in the place of a person who isn't pinned; who was there goes back to theirs. */
export function withGuest(doc: Doc, part: Part, guest: Character): Doc {
  const { people, on } = castOf(doc), free = people.findIndex((p, i) => i !== on && !p.kept);
  return free < 0 ? { ...doc, character: guest } : withPerson(doc, free, part, undefined, guest);
}
export const withKept = (doc: Doc, i: number): Doc => {
  const cast = castOf(doc);
  return { ...doc, cast: { ...cast, people: cast.people.map((p, at) => (at === i ? { ...p, kept: p.kept ? undefined : true } : p)) } };
};

/** One of the test characters made anew; the one on the canvas around the slot being drawn. */
export function withNewPerson(doc: Doc, i: number, part: Part): Doc {
  const { people, on } = castOf(doc);
  if (!people[i]) return doc;
  if (i === on) return { ...doc, character: around(doc, part) };
  return { ...doc, cast: { on, people: people.map((p, at) => (at === i ? { ...p, character: someone(doc) } : p)) } };
}
/** The canvas's character made anew around the slot being drawn, which stays with its colours, as do the skin tone and the name. */
export function around(doc: Doc, part: Part): Character {
  const c = doc.character, next = someone(doc), colours = { ...next.colours };
  // Its choices stay as they are, locked ones locked; so does the skin.
  for (const a of axesOf(doc, part)) { const id = c.colours?.[a]; if (id === undefined) delete colours[a]; else colours[a] = id; }
  const skin = c.colours?.[SKIN];
  if (skin !== undefined) colours[SKIN] = skin;
  const fade = c.fades?.[part.id];
  return {
    ...next, name: c.name,
    picks: { ...next.picks, [part.id]: part.many ? wornOf(c, part).map((o) => o.id) : pickOf(c, part)?.id ?? null },
    colours,
    fades: { ...next.fades, ...(fade === undefined ? {} : { [part.id]: fade }) },
  };
}

/** The slot a palette is best seen on: the one it colours that has the most options. */
export const seenSlot = (doc: Doc, palette: string): Part | undefined =>
  doc.parts.filter((p) => p.layers.some((l) => !l.mask && !l.keep && l.palette === palette)).sort((a, b) => b.options.length - a.options.length)[0];
/**
 * Different people to see a palette on: each wears something it colours, and none repeats an option or a skin tone
 * before all have had a turn. Clothes, marks and makeup it doesn't colour are left off. `drawn`: options that aren't stay out.
 */
export function models(doc: Doc, palette: string, count: number, drawn: (p: Part, o: Option) => boolean = () => true): Character[] {
  const has = (l: Part["layers"][number]) => !l.mask && !l.keep && l.palette === palette;
  const its = doc.parts.filter((p) => p.layers.some(has)), slot = seenSlot(doc, palette);
  // What is coloured after it stays on too (a beard after the hair).
  const stays = new Set(doc.parts.filter((p) => p.layers.some((l) => has(l) || (!l.mask && !l.keep && lockedTo(doc, l.palette)?.id === palette))).map((p) => p.id));
  const coloured = slot?.options.filter((o) => layersOf(slot, o).some(has)) ?? [], ready = coloured.filter((o) => drawn(slot!, o));
  const deck = <T,>(all: readonly T[]) => { let left: T[] = []; return () => { if (!left.length) left = shuffled(all); return left.pop(); }; };
  const option = deck(ready.length ? ready : coloured), tone = deck(doc.palettes.some((m) => m.id === SKIN) ? listFor(doc, SKIN).colours : []);
  return Array.from({ length: count }, () => {
    const c = someone(doc), o = option(), skin = tone();
    const plain: Character = {
      ...c,
      picks: { ...c.picks, ...Object.fromEntries(doc.parts.filter((p) => !stays.has(p.id) && (p.canBeEmpty || p.many)).map((p) => [p.id, p.many ? [] : null])) },
      // What fades (lipstick) is strong enough to judge.
      fades: { ...c.fades, ...Object.fromEntries(its.filter((p) => p.fades).map((p) => [p.id, Math.max(0.65, c.fades?.[p.id] ?? 1)])) },
    };
    const wears = slot && o ? wearingOnly(plain, slot, o.id) : plain;
    return skin ? withColour(wears, SKIN, skin.id) : wears;
  });
}
