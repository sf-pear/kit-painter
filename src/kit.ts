import { GREY, MATERIALS, rampOf, type Colours, type Material, type Tone } from "./paint/ramp";
import type { MappedLayer } from "./paint/tone-map";

/**
 * A kit, shaped like Pixel Forge's: **parts** (Face, Eyes, Hair…) kept back to front, each with several **options**
 * (every face, every hairstyle) drawn full-canvas so they all stack at 0,0. New here: a part has a material (what
 * its grey means: skin, hair, ink…), and a **look** is one combination with its hair and eye colour. No React here.
 */
export type Option = { id: string; name: string };
export type Part = { id: string; name: string; material: Material; options: Option[]; canBeEmpty?: boolean | undefined };
/** One combination: which option each part shows (null: left off; absent: its first), and its colours. */
export type Look = { picks: Record<string, string | null>; hair: string; eyes: string };
export type Doc = {
  /** The skin colours everything is checked against. */
  tones: Tone[];
  toneId: string;
  /** Back to front: the face first. */
  parts: Part[];
  partId: string;
  /** The combinations shown side by side (always LOOKS of them). */
  looks: Look[];
  lookAt: number;
};
export const LOOKS = 3;

export const HAIR_COLOURS = ["#242026", "#4a3022", "#9e4324", "#c99b52", "#c9c7cf", "#2e3d66", "#3d6952", "#6d3b69"] as const;
export const EYE_COLOURS = ["#c4822e", "#3c8c5c", "#4b7cb5", "#7a5332", "#8e55b5", "#a83840"] as const;

/** The parts offered by name, with what a new one starts as. A part named "<another part> something" follows that part (see leaderOf). */
export const USUAL_PARTS: readonly { name: string; material: Material; canBeEmpty?: true }[] = [
  { name: "Face", material: "skin" },
  { name: "Ears", material: "skin" },
  { name: "Nose", material: "shadow" },
  { name: "Mouth", material: "lips" },
  { name: "Eyes", material: "plain" },
  { name: "Eyes iris", material: "eyes" },
  { name: "Eyes brows", material: "hair" },
  { name: "Hair back", material: "hair", canBeEmpty: true },
  { name: "Hair", material: "hair", canBeEmpty: true },
  { name: "Beard", material: "hair", canBeEmpty: true },
  { name: "Tattoo", material: "ink", canBeEmpty: true },
];

const newLook = (): Look => ({ picks: {}, hair: HAIR_COLOURS[1], eyes: EYE_COLOURS[1] });
export const START: Doc = {
  toneId: "medium",
  tones: [
    { id: "pale", name: "Pale", colour: "#f4d8c8" },
    { id: "medium", name: "Medium", colour: "#c89068" },
    { id: "deep", name: "Deep", colour: "#45271b" },
    { id: "green", name: "Green", colour: "#7ea38e" },
  ],
  // "body": the id the first drawing was kept under before there were parts, so it opens as the first face.
  parts: [{ id: "body", name: "Face", material: "skin", options: [{ id: "body", name: "Face 1" }] }],
  partId: "body",
  looks: [newLook(), newLook(), newLook()],
  lookAt: 0,
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
/** Saved or opened data as a kit, or nothing when it isn't one. */
export function readDoc(v: unknown): Doc | undefined {
  if (!isObj(v) || !Array.isArray(v["tones"]) || !v["tones"].length || !Array.isArray(v["parts"]) || !v["parts"].length) return undefined;
  const parts = (v["parts"] as Part[]).filter((p) => isObj(p) && typeof p.id === "string" && p.material in MATERIALS && Array.isArray(p.options) && p.options.length > 0);
  if (!parts.length) return undefined;
  const tones = v["tones"] as Tone[];
  const saved = Array.isArray(v["looks"]) ? (v["looks"] as Look[]).filter((l) => isObj(l) && isObj(l.picks)) : [];
  const looks = Array.from({ length: LOOKS }, (_, i) => saved[i] ?? saved[0] ?? newLook());
  return {
    tones,
    toneId: tones.some((t) => t.id === v["toneId"]) ? (v["toneId"] as string) : tones[0]!.id,
    parts,
    partId: parts.some((p) => p.id === v["partId"]) ? (v["partId"] as string) : parts[0]!.id,
    looks,
    lookAt: typeof v["lookAt"] === "number" && v["lookAt"] >= 0 && v["lookAt"] < LOOKS ? v["lookAt"] : 0,
  };
}

/** The option a part shows in a look, if any. */
export function pickOf(look: Look, part: Part): Option | undefined {
  const id = look.picks[part.id];
  if (id === null) return undefined;
  return part.options.find((o) => o.id === id) ?? part.options[0];
}

/**
 * The part this one follows: "Hair back" follows "Hair", "Eyes iris" follows "Eyes". A follower has no picker
 * of its own: picking Hair › Braid shows Hair back's option of the same name (or nothing, when it has none).
 */
export const leaderOf = (parts: Part[], part: Part): Part | undefined =>
  parts.find((p) => p.id !== part.id && part.name.toLowerCase().startsWith(`${p.name.toLowerCase()} `));

/** A look with one part showing another option (null: nothing), its followers going with it. */
export function withPick(parts: Part[], look: Look, partId: string, optionId: string | null): Look {
  const part = parts.find((p) => p.id === partId);
  if (!part) return look;
  const picks = { ...look.picks, [partId]: optionId };
  const picked = part.options.find((o) => o.id === optionId)?.name;
  for (const f of parts) if (leaderOf(parts, f)?.id === part.id) picks[f.id] = f.options.find((o) => o.name === picked)?.id ?? null;
  return { ...look, picks };
}

/** A look's layers, back to front, each through its material's ramp in the look's colours on a skin colour. */
export function stackOf(parts: Part[], look: Look, skin: string): MappedLayer[] {
  const colours: Colours = { skin, hair: look.hair, eyes: look.eyes };
  return parts.flatMap((p): MappedLayer[] => {
    const o = pickOf(look, p);
    const m = MATERIALS[p.material];
    return o ? [{ id: o.id, ramp: rampOf(p.material, colours), opacity: m.opacity, multiply: !!m.multiply }] : [];
  });
}
/** One option alone, as the grey it is kept as. */
export const greyOf = (option: Option | undefined): MappedLayer[] => (option ? [{ id: option.id, ramp: GREY }] : []);

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** Another combination: an option by chance for every part that leads, sometimes nothing where it can be empty, and other colours. */
export function randomLook(parts: Part[]): Look {
  let look: Look = { picks: {}, hair: any(HAIR_COLOURS), eyes: any(EYE_COLOURS) };
  for (const p of parts) {
    if (leaderOf(parts, p)) continue;
    const off = p.canBeEmpty && Math.random() < 1 / (p.options.length + 1);
    look = withPick(parts, look, p.id, off ? null : any(p.options).id);
  }
  return look;
}

/** A kit as one file: everything about it and every option's grey picture, to keep, move to another device or share. */
export type KitFile = { kit: 1; size: number; doc: Doc; pictures: Record<string, string> };
export function readKitFile(text: string): KitFile | undefined {
  try {
    const v: unknown = JSON.parse(text);
    if (!isObj(v) || v["kit"] !== 1 || !isObj(v["pictures"])) return undefined;
    const doc = readDoc(v["doc"]);
    return doc ? { kit: 1, size: Number(v["size"]) || 0, doc, pictures: v["pictures"] as Record<string, string> } : undefined;
  } catch {
    return undefined;
  }
}
