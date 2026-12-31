import { fadeOf, isOff, layersOf, wornOf, type Character, type Doc, type Layer, type Option, type Part } from "./kit";
import { coloursFor, materialOf, withPicked } from "./lists";

/** What the pictures of a palette differ in: its own colours, another palette's (`palette:<id>`), the options it is shown on, or who wears it. */
export type CompareBy = "own" | "options" | "people" | `palette:${string}`;
/** How many people are shown side by side. */
export const PEOPLE = 8;

/** One picture, by the canvas it is on. `grey`: shown without its colours. */
export type Shown = { key: string; name?: string; character: Character; grey?: true };
export type Lineup = {
  palette: string;
  /** The colour picked: everyone has it on, but where its own colours are what differs. */
  who: string | undefined;
  by: CompareBy;
  /** The canvas's character first, then others. */
  people: readonly Character[];
  /** The options of the feature it is shown on. */
  options: readonly Option[];
  wear: (c: Character, o: Option) => Character;
};

/** What a palette can be compared by: whatever the kit has more than one of. Another palette counts where the character has it on. */
export function comparisons(doc: Doc, palette: string, on: Character, options: readonly Option[]): CompareBy[] {
  const shows = (p: Part, l: Layer) => !l.mask && !l.keep && !isOff(on, l) && (!p.fades || fadeOf(on, p) > 0) && (!l.fades || fadeOf(on, l) > 0);
  const worn = new Set(doc.parts.flatMap((p) => wornOf(on, p).flatMap((o) => layersOf(p, o).filter((l) => shows(p, l)).map((l) => materialOf(doc, l).id))));
  const others = doc.palettes.filter((m) => m.id !== palette && worn.has(m.id) && coloursFor(doc, m).length > 1);
  return ["own", ...others.map((m) => `palette:${m.id}` as const), ...(options.length > 1 ? ["options" as const] : []), "people"];
}

/** The palette window's pictures. */
export function lineupOf(doc: Doc, { palette, who, by, people, options, wear }: Lineup): Shown[] {
  const m = doc.palettes.find((x) => x.id === palette) ?? doc.palettes[0]!, colours = coloursFor(doc, m), base = people[0] ?? doc.character;
  const inColour = (c: Character, { colour, axes }: (typeof colours)[number]) => axes.reduce((x, axis) => withPicked(doc, x, axis, colour.id), c);
  const picked = colours.find((x) => x.colour.id === who), as = (c: Character) => (picked ? inColour(c, picked) : c);
  if (by === "options") return options.map((o) => ({ key: `by:${o.id}`, name: o.name, character: as(wear(base, o)) }));
  if (by === "people") return people.slice(1, 1 + PEOPLE).map((c, i) => ({ key: `by:${i}`, character: as(c) }));
  const other = by === "own" ? undefined : doc.palettes.find((x) => `palette:${x.id}` === by);
  if (other) return coloursFor(doc, other).map((x) => ({ key: `by:${x.colour.id}`, name: x.colour.name, character: inColour(as(base), x) }));
  return [
    ...(colours.length ? colours.map((x): Shown => ({ key: x.colour.id, name: x.colour.name, character: inColour(base, x) })) : [{ key: "one", character: base }]),
    { key: "grey", character: base, grey: true },
  ];
}
