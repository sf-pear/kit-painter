/**
 * Reading brushes someone else made: MyPaint's (`.myb`), Photoshop's (`.abr`, read in `abr.ts`), Krita's (`.kpp`, in `kpp.ts`),
 * sets of them as a zip (Krita's `.bundle` is one),
 * and pictures to stamp with (`.png`).
 * What comes out can be painted with as it is, whatever was in the file. No screens in here.
 */
import { strFromU8, unzipSync } from "fflate";
import type { Pics, StampBrush } from "../paint/stamps";
import { isAbr, readAbr } from "./abr";
import { presetIn, readKpp, type Files } from "./kpp";
import { isPng, readPng } from "./png";
import { PLAIN_STAMP, fitted, solidOf, trimmed } from "./tips";

/**
 * `text`: a `.myb`, or for a brush that stamps pictures its settings (`StampBrush`), with the pictures in `pics` and
 * how big a stamp is in `size`. `wide`: how wide its stroke is, measured, for each pixel of the size given to the
 * engine; 0 when it couldn't be.
 */
export type ReadBrush = { name: string; text: string; wide: number; pics?: Pics; size?: number };
export type ReadSet = { /** Absent: a brush opened on its own. */ name?: string | undefined; brushes: ReadBrush[] };
export type Opened = { sets: ReadSet[]; /** The files that couldn't be read, by name. */ failed: string[] };

type Points = [number, number][];
type Setting = { base_value: number; inputs: Record<string, Points> };
type Settings = Record<string, Setting>;

/** No brush is near this big, and no set has near this many: past it the file isn't what it says. */
const MOST_BYTES = 1_000_000, MOST_BRUSHES = 1000, MOST_POINTS = 64;
/** All that is unpacked from one zip, and the biggest file in it when it holds pictures. */
const MOST_UNPACKED = 400_000_000;

const fixed = (base_value: number): Setting => ({ base_value, inputs: {} });
/** What libmypaint takes for a setting the file leaves out, where that isn't 0. */
const usual = (): Settings => ({
  opaque: fixed(1), opaque_multiply: { base_value: 0, inputs: { pressure: [[0, 0], [1, 1]] } }, opaque_linearize: fixed(0.9),
  radius_logarithmic: fixed(2), hardness: fixed(0.8), anti_aliasing: fixed(1), dabs_per_actual_radius: fixed(2),
  speed1_slowness: fixed(0.04), speed2_slowness: fixed(0.8), speed1_gamma: fixed(4), speed2_gamma: fixed(4),
  offset_by_speed_slowness: fixed(1), smudge_length: fixed(0.5), stroke_duration_logarithmic: fixed(4),
  elliptical_dab_ratio: fixed(1), elliptical_dab_angle: fixed(90), direction_filter: fixed(2),
  gridmap_scale_x: fixed(1), gridmap_scale_y: fixed(1), posterize_num: fixed(0.05),
});
/**
 * Settings left out. The engine has no `softness` or `smudge_bucket`. A layer is grey, so a brush can't change its hue
 * or saturation: left in, those would only darken it, and `colorize` would paint nothing.
 */
const LEFT_OUT = ["softness", "smudge_bucket", "change_color_h", "change_color_hsl_s", "change_color_hsv_s", "colorize", "paint_mode"];
/** How far a setting may go where more would make the app hang: dabs beyond counting, or a dab as big as the world. */
const LIMITS: Record<string, number> = { dabs_per_basic_radius: 50, dabs_per_actual_radius: 50, dabs_per_second: 200, radius_logarithmic: 8, elliptical_dab_ratio: 20, offset_by_random: 25 };

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const need = (yes: boolean): void => { if (!yes) throw new Error("not a MyPaint brush"); };

/** MyPaint's file since 2013: JSON, version 3. */
function fromJson(text: string): Settings {
  const file: unknown = JSON.parse(text);
  need(isObject(file) && isObject(file.settings) && isNumber(file.version) && file.version >= 3);
  const out: Settings = {};
  for (const [name, one] of Object.entries((file as { settings: Record<string, unknown> }).settings)) {
    need(isObject(one) && isNumber(one.base_value));
    const { base_value, inputs } = one as { base_value: number; inputs?: unknown };
    out[name] = fixed(base_value);
    for (const [by, points] of Object.entries(isObject(inputs) ? inputs : {})) {
      need(Array.isArray(points) && points.length <= MOST_POINTS && points.every((p) => Array.isArray(p) && isNumber(p[0]) && isNumber(p[1])));
      if ((points as Points).length) out[name].inputs[by] = (points as Points).map(([x, y]) => [x, y]);
    }
  }
  return out;
}

/** Names that changed since, and what their numbers are multiplied by. */
const RENAMED: Record<string, [string, number]> = {
  color_hue: ["change_color_h", 64 / 360], color_saturation: ["change_color_hsv_s", 0.5], color_value: ["change_color_v", 0.5],
  speed_slowness: ["speed1_slowness", 1], change_color_s: ["change_color_hsv_s", 1], stroke_treshold: ["stroke_threshold", 1],
};
/** Gone since, or words and not settings. */
const GONE = ["color", "change_radius", "adapt_color_from_image", "painting_time", "parent_brush_name", "group", "comment", "notes", "description"];
/**
 * The older file, versions 1 and 2: a setting on each line, `opaque 0.5 | pressure (0.0 0.0), (1.0 1.0)`. Version 1 has
 * its points bare, `| pressure 0.5 0.2 1.0 1.0`, from 0 0 on, until an x of 0. As in MyPaint, a line that makes no sense is skipped.
 */
function fromLines(text: string): Settings {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const version = Number(lines.find((l) => l.startsWith("version "))?.slice(8) ?? 1);
  need(version === 1 || version === 2);
  // These brushes were made before edges were smoothed.
  const out: Settings = { anti_aliasing: fixed(0) };
  let read = 0;
  for (const line of lines) {
    const [, was, rest] = /^([a-z0-9_]+) (.*)$/.exec(line) ?? [];
    if (!was || !rest || was === "version" || GONE.includes(was)) continue;
    const [name, by] = RENAMED[version === 1 && was === "speed" ? "speed1" : was] ?? [was, 1], [base, ...curves] = rest.split("|");
    const one = fixed(Number(base) * by);
    if (!base?.trim() || !isNumber(one.base_value)) continue;
    let whole = true;
    for (const curve of curves) {
      const [input, ...more] = curve.trim().split(" "), points: Points = [];
      const flat = more.join(" ").replace(/[(),]/g, " ").trim().split(/\s+/).map(Number);
      if (version === 1) points.push([0, 0]);
      for (let i = 0; i + 1 < flat.length; i += 2) {
        if (version === 1 && flat[i] === 0) break;
        points.push([flat[i]!, flat[i + 1]! * by]);
      }
      if (!input || points.length < 2 || points.length > MOST_POINTS || !points.flat().every(isNumber)) whole = false;
      else one.inputs[input] = points;
    }
    if (whole) { out[name] = one; read++; }
  }
  need(read > 0);
  return out;
}

/** A `.myb` file of any version as one the engine paints with: every setting there, and nothing in it that breaks. Throws when it isn't one. */
export function readBrush(file: string): string {
  const text = file.replace(/^\uFEFF/, "").trim();
  const settings = { ...usual(), ...(text.startsWith("{") ? fromJson(text) : fromLines(text)) };
  for (const name of LEFT_OUT) delete settings[name];
  for (const [name, most] of Object.entries(LIMITS)) {
    const s = settings[name], within = (v: number) => Math.min(most, Math.max(-most, v));
    if (s) settings[name] = { base_value: within(s.base_value), inputs: Object.fromEntries(Object.entries(s.inputs).map(([by, points]) => [by, points.map(([x, y]): [number, number] => [x, within(y)])])) };
  }
  return JSON.stringify({ version: 3, settings });
}

const isBrush = (path: string) => /\.myb$/i.test(path), isSet = (path: string) => /\.(abr|kpp)$/i.test(path);
/** What Krita's brushes stamp with, in the folders a set keeps them in. */
const isPart = (path: string) => /(^|\/)(brushes|patterns)\/[^/]+\.(png|gbr|gih|pat)$/i.test(path);
const fileOf = (path: string) => path.split(/[\\/]/).pop() ?? path;
/** A file's name as a brush's: `classic/dry_brush#1.myb` is "dry brush". */
export const nameOf = (path: string) => fileOf(path).replace(/\.(myb|abr|kpp|zip|bundle|png)$/i, "").replace(/#\d+$/, "").replace(/_+/g, " ").trim() || fileOf(path);

/** MyPaint's list of what is in a set: "Group: name", then its brushes' paths without the ending. */
function groupsOf(order: string, folder: string): Map<string, string> {
  const groups = new Map<string, string>();
  let group: string | undefined;
  for (const line of order.split(/[\r\n]+/).map((l) => l.trim())) {
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("Group: ")) group = line.slice(7).trim();
    else if (group && !groups.has(folder + line)) groups.set(folder + line, group);
  }
  return groups;
}

/** Zips made on old systems don't say their names are UTF-8, and come out garbled. */
function plainPath(path: string): string {
  if (!/[\x80-\xff]/.test(path) || /[^\x00-\xff]/.test(path)) return path;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(path, (c) => c.charCodeAt(0))); } catch { return path; }
}

/** The folder a brush is in. In Krita's bundles, which are zips too, they are all in one that says nothing. */
const folderOf = (path: string) => { const name = path.split("/").at(-2); return name === "paintoppresets" ? undefined : name; };

/** The brushes in a zip, by group: MyPaint's own list of them where there is one, else the folder, else the zip's name. */
function readZip(zip: string, bytes: Uint8Array, fail: (path: string) => void, read: (path: string, text: string) => ReadBrush | undefined, readSet: (path: string, bytes: Uint8Array) => ReadSet[], readPreset: (path: string, bytes: Uint8Array, files: Files) => ReadBrush | undefined): ReadSet[] {
  let count = 0, all = 0;
  const files = unzipSync(bytes, { filter: (f) => {
    const list = fileOf(f.name) === "order.conf";
    if ((!list && !isBrush(f.name) && !isSet(f.name) && !isPart(f.name)) || f.name.startsWith("__MACOSX/")) return false;
    if (!isPart(f.name) && ++count > MOST_BRUSHES) throw new Error("too many");
    if (f.originalSize > (isSet(f.name) || isPart(f.name) ? MOST_UNPACKED : MOST_BYTES) || (all += f.originalSize) > MOST_UNPACKED) { fail(f.name); return false; }
    return true;
  } });
  const paths = Object.entries(files).map(([path, data]) => ({ path: plainPath(path), data }));
  const groups = new Map<string, string>();
  for (const { path, data } of paths) if (fileOf(path) === "order.conf") for (const [at, group] of groupsOf(strFromU8(data), path.slice(0, path.length - "order.conf".length))) if (!groups.has(at)) groups.set(at, group);
  const place = [...groups.keys()], sets = new Map<string, ReadBrush[]>();
  const of = (path: string) => { const i = place.indexOf(path.replace(/\.myb$/i, "")); return i < 0 ? place.length : i; };
  for (const { path, data } of paths.filter((f) => isBrush(f.path)).sort((a, b) => of(a.path) - of(b.path))) {
    const brush = read(path, strFromU8(data));
    if (!brush) continue;
    const name = groups.get(path.replace(/\.myb$/i, "")) ?? folderOf(path) ?? nameOf(zip);
    sets.set(name, [...(sets.get(name) ?? []), brush]);
  }
  const beside = new Map(paths.filter((f) => isPart(f.path)).map((f) => [fileOf(f.path), f.data]));
  for (const { path, data } of paths.filter((f) => /\.kpp$/i.test(f.path)).sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const brush = readPreset(path, data, (name) => beside.get(fileOf(name)));
    const name = folderOf(path) ?? nameOf(zip);
    if (brush) sets.set(name, [...(sets.get(name) ?? []), brush]);
  }
  return [...[...sets].map(([name, brushes]) => ({ name, brushes })), ...paths.filter((f) => /\.abr$/i.test(f.path)).flatMap((f) => readSet(f.path, f.data))];
}

/** How brushes are tried before they are let in, each on its engine: gives how wide it paints, or `undefined` when it can't. */
export type Tries = { myb: (text: string) => number | undefined; stamp: (brush: StampBrush, pics: Pics) => number | undefined };

/** A picture opened as it is, to stamp with. */
function pictureBrush(name: string, bytes: Uint8Array, tries: Tries): ReadBrush {
  const tip = trimmed(solidOf(readPng(bytes)));
  if (!tip) throw new Error("empty");
  return stampBrush(name, PLAIN_STAMP, { tips: [fitted(tip)] }, Math.max(tip.w, tip.h), tries);
}
function stampBrush(name: string, brush: StampBrush, pics: Pics, size: number, tries: Tries): ReadBrush {
  const wide = tries.stamp(brush, pics);
  if (wide === undefined) throw new Error("paints nothing");
  return { name, text: JSON.stringify(brush), wide, pics, size };
}

/**
 * Everything that can be read in the files picked; one that can't doesn't stop the others.
 */
export function readFiles(files: readonly { name: string; bytes: Uint8Array }[], tries: Tries): Opened {
  const sets: ReadSet[] = [], failed: string[] = [], alone: ReadBrush[] = [];
  const read = (path: string, file: string): ReadBrush | undefined => {
    try {
      const text = readBrush(file);
      const wide = tries.myb(text);
      if (wide !== undefined) return { name: nameOf(path), text, wide };
    } catch { /* Said below. */ }
    failed.push(fileOf(path));
    return undefined;
  };
  /** One of Krita's. Those it can't open are named as Krita names them. */
  const readPreset = (path: string, bytes: Uint8Array, files: Files, preset = presetIn(bytes)): ReadBrush | undefined => {
    try {
      const found = readKpp(preset ?? "", files), name = nameOf(found.name ?? path);
      if (!("myb" in found)) return stampBrush(name, found.brush, found.pics, found.size, tries);
      const text = readBrush(found.myb), wide = tries.myb(text);
      if (wide !== undefined) return { name, text, wide };
    } catch { /* Said below. */ }
    failed.push(nameOf(path));
    return undefined;
  };
  /** A file with several in it: by its folders, else by its name. */
  const readSet = (path: string, bytes: Uint8Array): ReadSet[] => {
    const its = new Map<string, ReadBrush[]>(), before = failed.length;
    let count = 0;
    try {
      for (const { name, brush, pics, size, folder } of readAbr(bytes, (n) => failed.push(n))) {
        if (++count > MOST_BRUSHES) break;
        const set = folder ?? nameOf(path);
        try { its.set(set, [...(its.get(set) ?? []), stampBrush(name, brush, pics, size, tries)]); } catch { failed.push(name); }
      }
    } catch { failed.push(fileOf(path)); }
    if (!its.size && failed.length === before) failed.push(fileOf(path));
    return [...its].map(([name, brushes]) => ({ name, brushes }));
  };
  for (const { name, bytes } of files) {
    // By what is in it: an iPad may give a file another ending.
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const before = failed.length;
      try {
        const its = readZip(name, bytes, (path) => failed.push(fileOf(path)), read, readSet, readPreset);
        if (its.length) sets.push(...its);
        else if (failed.length === before) failed.push(name);
      } catch { failed.push(name); }
    } else if (isAbr(bytes)) sets.push(...readSet(name, bytes));
    else if (isPng(bytes)) {
      const preset = presetIn(bytes);
      if (preset) { const brush = readPreset(name, bytes, () => undefined, preset); if (brush) alone.push(brush); }
      else try { alone.push(pictureBrush(nameOf(name), bytes, tries)); } catch { failed.push(name); }
    } else if (bytes.length > MOST_BYTES) failed.push(name);
    else { const brush = read(name, strFromU8(bytes)); if (brush) alone.push(brush); }
  }
  if (alone.length) sets.push({ brushes: alone });
  return { sets, failed };
}
