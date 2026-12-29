/**
 * Where an image file belongs, worked out from its folders and its name: "Hair/Bob/front.png", "eyes_02.png" and
 * "charHairBack.png" all say it. Only a guess, to be corrected in the import window. No React here.
 */
import { USUAL_PARTS, newPart, pictureKey, type Doc, type Part } from "./kit";

/** Words for a usual part besides its own name; a layer where the word says that too. */
const ALSO: readonly { part: string; layer?: string; words: readonly string[] }[] = [
  { part: "Iris", words: ["iris"] },
  { part: "Pupil", words: ["pupil"] },
  { part: "Eyeball", words: ["sclera", "white", "eyeball"] },
  { part: "Eye shine", words: ["catchlight", "shine"] },
  { part: "Eyelashes", words: ["lash", "eyelash"] },
  { part: "Eyebrows", words: ["brow", "eyebrow"] },
  { part: "Eyelids", words: ["eye", "eyelid", "lid"] },
  { part: "Face", words: ["head"] },
  { part: "Body", words: ["torso", "base"] },
  { part: "Mouth", words: ["lip"] },
  { part: "Facial hair", words: ["beard", "moustache", "mustache", "stubble"] },
  { part: "Face lines", words: ["wrinkle"] },
  { part: "Freckles and marks", words: ["freckle", "scar", "mole", "mark"] },
  { part: "Makeup", words: ["blush", "eyeshadow", "lipstick"] },
  { part: "Shoes", words: ["boot", "sneaker", "footwear"] },
  { part: "Bottoms", words: ["pant", "trouser", "skirt", "short", "jean", "legging"] },
  { part: "Tops", words: ["shirt", "tshirt", "blouse", "jacket", "sweater", "hoodie", "coat"] },
  { part: "Clothes", words: ["outfit", "dress", "clothing", "cloth"] },
  { part: "Hair", words: ["hairstyle", "bang", "fringe"] },
  { part: "Accessories", words: ["accessory", "glasses", "hat", "earring", "necklace"] },
];
/** The same for the eyes of older kits: one eyeball with the iris in it, or a slot called Eye whites. */
const BEFORE: typeof ALSO = [
  { part: "Eyeball", layer: "Iris", words: ["iris", "pupil"] },
  { part: "Eyeball", layer: "Whites", words: ["sclera", "eye white", "white"] },
  { part: "Eyes", words: ["eye", "eyelid", "lid"] },
  { part: "Eye whites", words: ["sclera", "white", "eyeball"] },
];
/** Words for these mean the same thing whatever folder they are in. */
const SURE = new Set(["iris", "pupil", "sclera", "lash", "eyelash", "brow", "eyebrow"]);
const LAYER_ALSO: Record<string, string> = { behind: "back", rear: "back", backhair: "back", fronthair: "front", mask: "opening" };
/** Folder names that say nothing about what is in them. */
const EMPTY = new Set(["part", "image", "img", "picture", "export", "png", "asset", "layer", "character", "char", "kit", "art", "sprite", "src", "source", "file", "new", "final", "output"]);

/** A word without its plural, so "Eyes" and "eye" meet. */
const single = (w: string) => (w.length < 4 ? w : w.replace(/ies$/, "y").replace(/(sh|ch|x|ss)es$/, "$1").replace(/([^s])s$/, "$1"));
/** A name as its words: at spaces, dashes and underscores, and where letters meet digits or a capital. */
export const wordsOf = (name: string): string[] =>
  name.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").replace(/(\p{L})(\p{N})/gu, "$1 $2").replace(/(\p{N})(\p{L})/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const singles = (name: string) => wordsOf(name).map((w) => single(w.toLowerCase()));
/** Names that read the same: "Hair 01" and "hair-1". */
const plain = (name: string) => singles(name).map((w) => (/^\d+$/.test(w) ? String(Number(w)) : w)).join(" ");
const title = (words: string[]) => { const s = words.map((w) => (/^\d+$/.test(w) ? String(Number(w)) : w)).join(" "); return s.charAt(0).toUpperCase() + s.slice(1); };

type Found = { part: string; layer?: string | undefined; from: number; to: number; sure: boolean };
/** The part named somewhere in a row of words: the longest name, then the first. */
function findPart(doc: Doc, words: string[]): Found | undefined {
  const w = words.map((x) => single(x.toLowerCase()));
  const known: { name: string; part: string; layer?: string | undefined; sure?: boolean }[] = [
    ...doc.parts.map((p) => ({ name: singles(p.name).join(" "), part: p.name })),
    ...BEFORE.filter((b) => doc.parts.some((p) => p.name === b.part && (!b.layer || p.layers.some((l) => l.name === b.layer)))).flatMap((a) => a.words.map((x) => ({ name: singles(x).join(" "), part: a.part, layer: a.layer, sure: SURE.has(x) }))),
    ...USUAL_PARTS.map((u) => ({ name: singles(u.name).join(" "), part: u.name })),
    ...ALSO.flatMap((a) => a.words.map((x) => ({ name: singles(x).join(" "), part: a.part, layer: a.layer, sure: SURE.has(x) }))),
  ];
  for (let n = Math.min(3, w.length); n > 0; n--) {
    for (let i = 0; i + n <= w.length; i++) {
      const k = known.find((x) => x.name === w.slice(i, i + n).join(" "));
      if (k) return { part: k.part, layer: k.layer, from: i, to: i + n, sure: !!k.sure };
    }
  }
  return undefined;
}

/** A file's place in names; no part: nothing in the name says. */
export type Guess = { part: string; option: string; layer?: string | undefined };

const split = (path: string) => { const all = path.replace(/\.[^./]+$/, "").split("/").filter(Boolean); return { folders: all.slice(0, -1), file: all.at(-1) ?? "" }; };
const saysNothing = (name: string) => singles(name).every((w) => EMPTY.has(w) || /^\d+$/.test(w));

/** Guesses for files dropped together: what they share says as much as what each is called. `into`: the part is already known. */
export function guessAll(doc: Doc, paths: readonly string[], into?: string): (Guess | undefined)[] {
  const all = paths.map(split);
  // Folders every file is in say what the whole drop is, not what one file is.
  let shared = 0;
  while (all.length && all.every((p) => p.folders.length > shared && p.folders[shared] === all[0]!.folders[shared])) shared++;
  const firsts = new Map<string, number>();
  for (const p of all) { const w = singles(p.file)[0]; if (w && !/^\d+$/.test(w)) firsts.set(w, (firsts.get(w) ?? 0) + 1); }

  return all.map(({ folders, file }): Guess | undefined => {
    let words = wordsOf(file);
    const inFile = findPart(doc, words);
    let part = into, layer = inFile && (!into || plain(into) === plain(inFile.part)) ? inFile.layer : undefined, deeper = into ? [] as string[] : folders;
    if (!part) {
      let at = -1, inFolder: Found | undefined;
      for (let i = folders.length - 1; i >= 0 && !inFolder; i--) { inFolder = findPart(doc, wordsOf(folders[i]!)); if (inFolder) at = i; }
      if (inFolder && !(inFile?.sure && inFile.part !== inFolder.part)) {
        part = inFolder.part;
        layer = inFolder.layer ?? (inFile?.part === part ? inFile.layer : undefined);
        deeper = folders.slice(at + 1);
      } else if (inFile) {
        part = inFile.part;
        deeper = [];
      } else {
        const named = folders.slice(shared).find((f) => !saysNothing(f)) ?? folders.slice(0, shared).reverse().find((f) => !saysNothing(f));
        const first = singles(file)[0];
        if (named) { part = title(wordsOf(named)); deeper = folders.slice(folders.indexOf(named) + 1); }
        else if (first && words.length > 1 && (firsts.get(first) ?? 0) > 1) { part = title([words[0]!]); words = words.slice(1); deeper = []; }
      }
    }
    if (!part) return undefined;

    // What is left once the part and the layer are taken out names the option.
    const again = findPart(doc, words);
    // A word that says more than the part's name (a shirt, a beard) stays in the option's.
    const more = (w: string[]) => !again?.layer && !plain(part!).includes(plain(w.join(" ")));
    if (again && plain(again.part) === plain(part) && !more(words.slice(again.from, again.to))) words = [...words.slice(0, again.from), ...words.slice(again.to)];
    const is = doc.parts.find((p) => plain(p.name) === plain(part!)) ?? USUAL_PARTS.find((u) => plain(u.name) === plain(part!));
    let rest = [...deeper.flatMap(wordsOf), ...words].filter((w) => !EMPTY.has(single(w.toLowerCase())));
    for (let i = rest.length - 1; i >= 0; i--) {
      const w = single(rest[i]!.toLowerCase()), found = is?.layers.find((l) => plain(l.name) === (LAYER_ALSO[w] ?? w));
      if (!found) continue;
      layer ??= found.name;
      rest = rest.filter((_, j) => j !== i);
      break;
    }
    const option = rest.length && !rest.every((w) => /^\d+$/.test(w)) ? title(rest) : `${is?.name ?? part} ${rest.length ? rest.map(Number).join(" ") : 1}`;
    return { part: is?.name ?? part, option, layer };
  });
}

/** Where a file goes: an option and a layer of one part. */
export type Place = { optionId: string; layerId: string };
export const placeKey = (p: Place) => pictureKey({ id: p.optionId, name: "" }, { id: p.layerId, name: "", material: "" });
export const partOfPlace = (doc: Doc, p: Place): Part | undefined => doc.parts.find((x) => x.options.some((o) => o.id === p.optionId) && x.layers.some((l) => l.id === p.layerId));

/** A new part by name, a usual one with its usual layers. What is being drawn on stays as it was. */
export function withPart(doc: Doc, name: string): [Doc, Part] {
  const usual = USUAL_PARTS.some((u) => u.name === name);
  const next = newPart(doc, name, usual ? undefined : { name, material: "own", many: false, canBeEmpty: true });
  return [{ ...next, partId: doc.partId, layerId: doc.layerId }, next.parts.at(-1)!];
}
export function withOption(doc: Doc, partId: string, name: string): [Doc, string] {
  const id = crypto.randomUUID();
  return [{ ...doc, parts: doc.parts.map((p) => (p.id === partId ? { ...p, options: [...p.options, { id, name }] } : p)) }, id];
}

/** The kit with room for every guess, and where each file goes in it. `taken`: places other files already have. */
export function settle(doc: Doc, guesses: readonly (Guess | undefined)[], taken: ReadonlySet<string> = new Set()): [Doc, (Place | undefined)[]] {
  const used = new Set(taken);
  let next = doc;
  const places = guesses.map((g): Place | undefined => {
    if (!g) return undefined;
    let part = next.parts.find((p) => plain(p.name) === plain(g.part));
    if (!part) [next, part] = withPart(next, g.part);
    // Without a word for it, the front-most layer: where most of a part is drawn.
    const layer = part.layers.find((l) => g.layer && plain(l.name) === plain(g.layer)) ?? part.layers.at(-1)!;
    // Two files with one place between them: the second is another option.
    for (let n = 1; ; n++) {
      const name = n === 1 ? g.option : /\d+$/.test(g.option) ? g.option.replace(/\d+$/, (d) => String(Number(d) + n - 1)) : `${g.option} ${n}`;
      const p = next.parts.find((x) => x.id === part!.id)!;
      let optionId = p.options.find((o) => plain(o.name) === plain(name) || plain(o.name) === plain(`${p.name} ${name}`))?.id;
      if (!optionId) [next, optionId] = withOption(next, p.id, name);
      const place = { optionId, layerId: layer.id };
      if (used.has(placeKey(place))) continue;
      used.add(placeKey(place));
      return place;
    }
  });
  return [next, places];
}

/** The kit without the parts and options made for files that ended up elsewhere. */
export function pruned(was: Doc, next: Doc, used: readonly Place[]): Doc {
  const options = new Set([...was.parts.flatMap((p) => p.options.map((o) => o.id)), ...used.map((u) => u.optionId)]);
  const parts = next.parts.map((p) => ({ ...p, options: p.options.filter((o) => options.has(o.id)) })).filter((p) => p.options.length);
  const layers = new Set(parts.flatMap((p) => p.layers.map((l) => l.id)));
  const ids = new Set(parts.map((p) => p.id));
  return { ...next, parts, stack: next.stack.filter((id) => layers.has(id)), character: { ...next.character, picks: Object.fromEntries(Object.entries(next.character.picks).filter(([id]) => ids.has(id) || was.parts.some((p) => p.id === id))) } };
}

/** Where files went the last time, by path; a file dropped without its folder is known by its name, where only one has it. */
export function remembered(doc: Doc, paths: readonly string[]): (Place | undefined)[] {
  const known = Object.entries(doc.imports ?? {}).filter(([, p]) => partOfPlace(doc, p));
  const name = (path: string) => path.split("/").at(-1)!;
  return paths.map((path) => {
    const exact = known.find(([k]) => k === path);
    if (exact) return exact[1];
    const same = known.filter(([k]) => name(k) === name(path));
    return same.length === 1 && paths.filter((p) => name(p) === name(path)).length === 1 ? same[0]![1] : undefined;
  });
}

const IMAGE = /\.(png|webp|jpe?g|gif|avif|bmp)$/i;
export type Incoming = { path: string; file: File };
const sorted = (list: Incoming[]) => list.filter((f) => IMAGE.test(f.path) && !f.path.split("/").some((s) => s.startsWith("."))).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
export const pickedFiles = (files: FileList | readonly File[]): Incoming[] => sorted([...files].map((file) => ({ file, path: file.webkitRelativePath || file.name })));

/** Everything dropped, folders gone through. Call it in the drop event itself: the list is gone a moment later. */
export function droppedFiles(data: DataTransfer): Promise<Incoming[]> {
  const entries = [...data.items].map((i) => i.webkitGetAsEntry?.() ?? null).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return Promise.resolve(pickedFiles(data.files));
  const walk = async (e: FileSystemEntry): Promise<Incoming[]> => {
    if (e.isFile) return new Promise((done) => (e as FileSystemFileEntry).file((file) => done([{ file, path: e.fullPath.replace(/^\//, "") }]), () => done([])));
    const reader = (e as FileSystemDirectoryEntry).createReader(), out: Incoming[] = [];
    // A folder is read a batch at a time, until a batch is empty.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((done) => reader.readEntries(done, () => done([])));
      if (!batch.length) return out;
      for (const x of batch) out.push(...(await walk(x)));
    }
  };
  return Promise.all(entries.map(walk)).then((lists) => sorted(lists.flat()));
}
