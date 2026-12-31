import { fadeIds, withFades, layersOf, pickOf, pictureKey, randomCharacter, wearingOnly, withPick, wornOf, type Character, type Doc, type Layer, type Option, type Part } from "./kit";
import { materialOf, SKIN, axesOf, axisOf, colourOf, listFor, paletteFor, variedAxes, withPicked, } from "./lists";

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
/** Someone new: any option of each slot, but seldom a beard, a bald head or something worn several at once, so what is drawn stays in sight. */
export function someone(doc: Doc): Character {
  const c = randomCharacter(doc), picks = { ...c.picks };
  for (const p of doc.parts) {
    if (p.many) picks[p.id] = Math.random() < 0.2 ? shuffled(p.options).slice(0, 1).map((o) => o.id) : [];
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
  for (const a of variedAxes(doc)) deal(listFor(doc, a).colours.map((x) => x.id), (c) => colourOf(doc, c, a).id, (c, id) => withPicked(doc,c, a, id));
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
  for (const a of variedAxes(doc)) spread(listFor(doc, a).colours.map((x) => x.id), (c) => colourOf(doc, c, a).id, (c, id) => withPicked(doc,c, a, id));
  return all;
}

/** A person wearing the option being drawn, as strongly as the canvas shows it. What is put on (lipstick, blush) is in the canvas's colour too; skin stays their own. */
export function wearing(doc: Doc, c: Character, part: Part, option: Option | undefined): Character {
  const on = option ? wearingOnly(c, part, option.id) : { ...c, picks: { ...c.picks, [part.id]: part.many ? [] : null } };
  const ids = fadeIds(part), put = part.layers.filter((l) => !l.mask && !l.keep && (ids.includes(part.id) || ids.includes(l.id)));
  const axes = new Set(put.flatMap((l) => axisOf(doc, l) ?? []).filter((a) => paletteFor(doc, a)?.id !== SKIN));
  const same = [...axes].reduce((x, a) => withPicked(doc, x, a, colourOf(doc, doc.character, a).id), on);
  return withFades(same, ids.filter((id) => doc.character.fades?.[id] !== undefined), (id) => doc.character.fades![id]!);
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
  // Its choices stay as they are; so does the skin.
  for (const a of axesOf(doc, part)) { const id = c.colours?.[a]; if (id === undefined) delete colours[a]; else colours[a] = id; }
  const keep = new Set([...axesOf(doc,part), ...axesOf(doc).filter(a => paletteFor(doc,a)?.id === SKIN)]);
  for (const group of c.links ?? []) if (group.some(a => keep.has(a))) for (const a of group) keep.add(a);
  for (const a of keep) colours[a] = colourOf(doc,c,a).id;
  return {
    ...next, name: c.name,
    picks: { ...next.picks, [part.id]: part.many ? wornOf(c, part).map((o) => o.id) : pickOf(c, part)?.id ?? null },
    colours,
    fades: withFades(next, fadeIds(part).filter((id) => c.fades?.[id] !== undefined), (id) => c.fades![id]!).fades,
  };
}

/**
 * A character with what can be turned off on an option turned off, so the options compare by their own shape. Where
 * all that is drawn can be turned off, it stays: there would be nothing to see.
 */
export function bareOn(c: Character, part: Part, option: Option, drawn: (key: string) => boolean): Character {
  const its = layersOf(part, option).filter((l) => !l.mask && drawn(pictureKey(option, l))), extra = its.filter((l) => l.fades || l.optional);
  if (extra.length === its.length) return c;
  const off = extra.filter((l) => l.optional).map((l) => l.id);
  return { ...withFades(c, extra.filter((l) => l.fades).map((l) => l.id), 0), ...(off.length ? { off: [...new Set([...(c.off ?? []), ...off])] } : {}) };
}

/** What a palette is seen on: the features it colours, most options first. */
export const usersOf = (doc: Doc, palette: string): Part[] =>
  doc.parts.filter((p) => p.layers.some((l) => !l.mask && !l.keep && materialOf(doc, l).id === palette)).sort((a, b) => b.options.length - a.options.length);
/**
 * A character with one option on to be looked at, whatever they wear: at full strength, and with what covers it off
 * where the kit says it can be left off. `covers`: whether one picture lies over a good part of another.
 */
export function seenOn(doc: Doc, c: Character, part: Part, option: Option, covers: (over: string, under: string) => boolean, wanted: (l: Layer) => boolean = () => true): Character {
  const at = (id: string) => doc.stack.indexOf(id), its = layersOf(part, option).filter((l) => !l.mask && wanted(l)), on = new Set(its.map((l) => l.id));
  let out: Character = withFades(wearingOnly(c, part, option.id), fadeIds(part), 1);
  if (c.off?.some((id) => on.has(id))) out = { ...out, off: c.off.filter((id) => !on.has(id)) };
  for (const p of doc.parts) {
    if (p === part || !(p.canBeEmpty || p.many)) continue;
    const over = wornOf(c, p).some((w) => layersOf(p, w).some((l) => !l.mask && its.some((i) => at(l.id) > at(i.id) && covers(pictureKey(w, l), pictureKey(option, i)))));
    if (over) out = { ...out, picks: { ...out.picks, [p.id]: p.many ? [] : null } };
  }
  return out;
}

/** The slot a palette is best seen on: the one it colours that has the most options. */
export const seenSlot = (doc: Doc, palette: string): Part | undefined => usersOf(doc, palette)[0];
/**
 * Different people to see a palette on: each wears something it colours. Everything else is by how the kit is set up,
 * whatever its slots and palettes are called: every slot goes through its options (none being one, where it can be
 * empty) and every choice of colour through its colours, each having a turn before one comes back.
 * Linked colours go together. `drawn`: options that aren't stay out.
 */
export function models(doc: Doc, palette: string, count: number, drawn: (p: Part, o: Option) => boolean = () => true, on?: Part): Character[] {
  const has = (l: Part["layers"][number]) => !l.mask && !l.keep && materialOf(doc, l).id === palette;
  const deck = <T,>(all: readonly T[]) => { let left: T[] = []; return () => { if (!left.length) left = shuffled(all); return left.pop(); }; };
  const slot = on ?? seenSlot(doc, palette);
  const slots = doc.parts.map((p) => {
    const its = p === slot ? p.options.filter((o) => layersOf(p, o).some(has)) : p.options, ready = its.filter((o) => drawn(p, o));
    const ids: (string | null)[] = (ready.length ? ready : its).map((o) => o.id);
    return { p, next: deck(p.canBeEmpty && p !== slot ? [...ids, null] : ids) };
  });
  const colours = axesOf(doc).map((a) => {
    const all = listFor(doc, a).colours.map((c) => c.id);
    return { a, next: deck(paletteFor(doc, a)?.usual ? all.slice(0, 1) : all) };
  });
  // What fades is as strong as on the canvas; what the palette colours, strong enough to judge.
  const fades = withFades(doc.character, doc.parts.flatMap((p) => fadeIds(p, has)), (id) => Math.max(0.65, doc.character.fades?.[id] ?? 1)).fades;
  // A layer switched off on the canvas is on where it is what is looked at.
  const seen = new Set(doc.parts.flatMap((p) => p.layers.filter(has).map((l) => l.id))), off = doc.character.off?.filter((id) => !seen.has(id));
  return Array.from({ length: count }, () => ({
    ...doc.character,
    off,
    // Of what is worn several at once, one now and then.
    picks: Object.fromEntries(slots.map(({ p, next }) => { const id = next() ?? null; return [p.id, !p.many ? id : id && (p === slot || Math.random() < 0.2) ? [id] : []]; })),
    colours: colours.reduce((c, {a,next}) => {
      const id = next();
      return id ? withPicked(doc,c,a,id) : c;
    }, {picks:{},links:doc.character.links} as Character).colours,
    fades,
  }));
}
