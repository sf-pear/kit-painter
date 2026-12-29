import { TIPS, myPaint, type TipId } from "./brushes";
import type { MyPaint } from "./paint/mypaint";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
import { GREY, hexRgb, isKept, rampCss, rampGradient } from "./paint/ramp";
import { MAX_STEPS, Painting } from "./paint/painting";
import { pngOf, type Brush } from "./paint/surface";
import { greysOf, levelsTable, unlevelled, type Levels } from "./paint/levels";
import { LevelsPanel } from "./LevelsPanel";
import { ImportImages, type Import } from "./ImportImages";
import { droppedFiles, pickedFiles, type Incoming } from "./import-names";
import { createToneMapper, type Crop } from "./paint/tone-map";
import { read, remove, write } from "./store";
import { dropKept, keep, readKept } from "./kept";
import {
  FORMAT, START, clipOf, groupsOf, hasOwnColour, materialOf, columnsOf, greyOf, withKeep, greyRamp, withLevels, newPart, pickOf, pictureKey, pictureKeys,
  oneOf, randomCharacter, readDoc, readKitFile, skinOf, stackOf, toggled, wearingOnly, withPick, wornOf,
  type Character, type Doc, type KitEntry, type KitFile, type Layer, type Option, type OwnPart, type Part,
} from "./kit";
import { useAsk } from "./Ask";
import { KitMenu, type Space } from "./KitMenu";
import { HeaderMenu, MenuItem } from "./HeaderMenu";
import { kitPicture } from "./kit-picture";
import { LayerOrder } from "./LayerOrder";
import { GuideLines } from "./Guides";
import { MAX_TRACE_OPACITY, MAX_TRACE_SCALE, MIN_TRACE_OPACITY, MIN_TRACE_SCALE, TraceMover, TraceStageImage, readTraceImage, type TraceImage } from "./Trace";
import { GuidePicker, styleKey } from "./GuidePicker";
import { ContextMenu, type MenuRow } from "./ContextMenu";
import { GUIDE_STYLES, placeGuide, shapeOf, type Guide, type GuidePreset, type GuideStyle } from "./guide";
import { CanvasSize, NewKit, type Keep } from "./NewKit";
import { COPY, shadeWord } from "./copy";
import { readStarterKit } from "./starter";
import { exportForGodot } from "./export";
import { LayerBlend } from "./LayerBlend";
import { exportPicrew, make, planPngs, planRenpy } from "./export-images";
import { exportPsd } from "./export-psd";
import { PartSettings } from "./PartSettings";
import { NewPart } from "./NewPart";
import { ColourEditor, ColourPick, DeleteColour, axisName, type ColourActions, type Editing } from "./ColourLists";
import { SKIN, axesOf, axisOf, colourOf, layerRamp, listFor, newColourName, steppedBack, withColour, withColours, withoutColour } from "./lists";
import { Materials, startLineup, type Shown } from "./Materials";
import { SlidersIcon, LassoIcon, MirrorIcon, RulerIcon, ChevronDownIcon, ChevronUpIcon, LayersIcon, BrushIcon, BurnIcon, DodgeIcon, LiquifyIcon, DiceIcon, EraserIcon, EyeIcon, EyeOffIcon, TrashIcon, GearIcon, FitIcon, FoldAwayIcon, FoldOutIcon, GridIcon, MoveIcon, RedoIcon, UndoIcon } from "./icons";
import { Compare, WHOLE, clampView, cropOfView, type View } from "./Compare";

const CELL = 192;
const THUMB = 144;
/** How full the browser's room is before the kit switcher says so. */
const LOW_ROOM = 0.8;

/**
 * A touch this wide or tall (CSS px) is a resting palm, not a fingertip: fingertips on an iPad report 40 to 60.
 * The same limit, and the same rules while a pen is down, as Pixel Forge's canvas.
 */
const PALM_PX = 100;
type Mode = "draw" | "build";
const NO_ZOOM = { z: 1, x: 0, y: 0 };
const MAX_ZOOM = 16;
/** The grey a layer is started with: where its material shows the picked colour itself. */
const baseShade = (doc: Doc, l: Layer) => Math.round(materialOf(doc, l).base * 255);
/** What a drag on the canvas does. */
type Use = Brush["kind"] | "lasso" | "move";
/** `retouch`: the strength of dodge and burn, which want far less than the brush. `push`: liquify's. */
/** `tip`: which of the brushes. */
type Tool = { use: Use; tip: TipId; size: number; soft: number; strength: number; retouch: number; push: number; shade: number };
/** Which of its strengths a tool uses. */
const strengthOf = (use: Use) => (use === "dodge" || use === "burn" ? "retouch" : use === "push" ? "push" : "strength");
/** A shade was picked: back to the brush from the tools that don't paint with one. The lasso and Move stay. */
const toPaint = (use: Use): Use => (use === "lasso" || use === "move" ? use : "paint");
/** How long one frame may spend on a stroke (liquify with a big brush): the rest waits for the next. */
const WORK_MS = 6;
const START_TOOL: Tool = { use: "paint", tip: "ink", size: TIPS.ink.size, soft: 0.2, strength: 1, retouch: 0.2, push: 1, shade: baseShade(START, START.parts[0]!.layers[0]!) };

/** A kit's name from the file or address it came from. */
const nameFromFile = (path: string) => decodeURIComponent(path.split(/[\\/]/).pop() ?? "").replace(/(\.kit)?\.json$/i, "").replace(/[-_]+/g, " ").trim();
const fileName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const flipped = (set: ReadonlySet<string>, one: string): ReadonlySet<string> => { const next = new Set(set); if (!next.delete(one)) next.add(one); return next; };

export function App() {
  const [painting] = useState(() => new Painting(START.width, START.height));
  const [mapper] = useState(() => createToneMapper(START.width, START.height));
  const [doc, setDoc] = useState<Doc>(START);
  const [mode, setMode] = useState<Mode>("draw");
  const [tool, setTool] = useState<Tool>(START_TOOL);
  const [steps, setSteps] = useState({ undo: false, redo: false });
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  /** Counts the changes to pictures, for what is worked out from their pixels. */
  const [edits, setEdits] = useState(0);
  const [settings, setSettings] = useState(false);
  const [adding, setAdding] = useState(false);
  const [comparing, setComparing] = useState(false);
  /** The New kit window: `first` when nothing has been made here yet. */
  const [creating, setCreating] = useState<"first" | "new">();
  const [sizing, setSizing] = useState(false);
  /** The kits kept in this browser, and which of them is open. */
  const [kits, setKits] = useState<KitEntry[]>([]);
  const kitId = useRef("");
  /** A picture of the open kit, as it is kept in this browser. */
  const stored = (key: string) => `picture:${kitId.current}:${key}`;
  /** Which of the header's menus is open. */
  const [menu, setMenu] = useState<"kits" | "import" | "export">();
  const closeMenu = () => setMenu(undefined);
  /** The kits whose picture in the switcher is up to date; the open one's never counts as it. */
  const pictured = useRef(new Set<string>());
  /** Images on their way in, and the kit they are guessed against. */
  const [incoming, setIncoming] = useState<{ files: Incoming[]; doc: Doc }>();
  /** The Materials window: which material it is on, the characters it shows, and whether they are zoomed to it. */
  const [tuning, setTuning] = useState<string>();
  const [lineup, setLineup] = useState<Shown[]>([]);
  const [tuneClose, setTuneClose] = useState(false);
  const openMaterials = (id: string) => { setSettings(false); setLineup(startLineup(doc)); setTuneClose(false); setTuning(id); };
  const [ordering, setOrdering] = useState(false);
  /** The categories under the canvas, folded away to give a tall canvas the room. */
  const [dockOpen, setDockOpen] = useState(true);
  const [askWindow, ask] = useAsk();
  /** The colour whose panel is open, and the one being deleted. */
  const [editing, setEditing] = useState<Editing>();
  const [deleting, setDeleting] = useState<{ listId: string; colourId: string }>();
  /** The drawing guide's little panel, and whether its lines are being dragged (nothing is painted meanwhile). */
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMove, setGuideMove] = useState(false);
  const closeGuide = () => setGuideOpen(false);
  /** The levels of the drawing being worked on, in the same corner as the guide's panel. */
  const [levelsOpen, setLevelsOpen] = useState(false);
  const openLevels = () => { setGuideOpen(false); setLevelsOpen(true); };
  /** A photo or sketch to draw over, and whether it is being dragged into place. */
  const [trace, setTrace] = useState<TraceImage>();
  const [traceMove, setTraceMove] = useState(false);
  const tracePicker = useRef<HTMLInputElement>(null);
  const patchTrace = (patch: Partial<TraceImage>) => setTrace((t) => (t ? { ...t, ...patch } : t));
  const openTrace = async (file: File | undefined) => {
    if (!file) return;
    const t = await readTraceImage(file);
    if (t) setTrace(t); else await ask.tell(COPY.traceUnreadable);
  };
  /** Reference: an option kept faintly on the canvas while another one of its category is drawn. */
  const [reference, setReference] = useState<{ partId: string; optionId: string }>();
  const setGuide = (patch: Partial<Guide>) => setDoc((d) => ({ ...d, guide: { on: true, style: "stylised", ...d.guide, ...patch, changed: true } }));
  /** A style as it comes: the head and every line back where the style puts them. */
  const guideStyle = (style: GuideStyle) => setDoc((d) => ({ ...d, guide: { on: true, style } }));
  /** Guides of your own, kept in this browser for every kit. */
  const [presets, setPresets] = useState<GuidePreset[]>([]);
  const presetsRead = useRef(false);
  useEffect(() => { void read<GuidePreset[]>("guide-presets").then((list) => { presetsRead.current = true; if (Array.isArray(list)) setPresets(list); }); }, []);
  useEffect(() => { if (presetsRead.current) void write("guide-presets", presets); }, [presets]);
  /** The guide as it stands now, lines and head where they were dragged, under a name. */
  const savePreset = async () => {
    const g = now.current.doc.guide;
    if (!g) return;
    const name = await ask.name(COPY.guideNamePreset, COPY.guidePresetName(presets.length + 1));
    if (!name) return;
    const { on: _on, preset: _preset, changed: _changed, ...kept } = g;
    const id = crypto.randomUUID();
    setPresets((list) => [...list, { id, name, shape: shapeOf(now.current.doc.width, now.current.doc.height), guide: kept }]);
    setDoc((d) => (d.guide ? { ...d, guide: { ...d.guide, preset: id, changed: false } } : d));
  };
  /** On another kind of canvas the lines come along, and the head is placed as the style places it. */
  const fromPreset = (p: GuidePreset, width: number, height: number): Guide => ({ on: true, ...p.guide, preset: p.id, ...(p.shape === shapeOf(width, height) ? {} : { top: undefined, chin: undefined, cx: undefined }) });
  const usePreset = (p: GuidePreset) => setDoc((d) => ({ ...d, guide: fromPreset(p, d.width, d.height) }));
  /** The starred guide: what a new kit starts with, and what G turns on where no guide has been chosen. */
  const [favourite, setFavouriteNow] = useState(styleKey("stylised"));
  useEffect(() => { void read<string>("guide-default").then((key) => { if (typeof key === "string") setFavouriteNow(key); }); }, []);
  const setFavourite = (key: string) => { setFavouriteNow(key); void write("guide-default", key); };
  const defaultGuide = (width: number, height: number): Guide => {
    const p = presets.find((x) => x.id === favourite);
    if (p) return fromPreset(p, width, height);
    const style = (Object.keys(GUIDE_STYLES) as GuideStyle[]).find((s) => styleKey(s) === favourite) ?? "stylised";
    return { on: true, style };
  };
  const defaultGuideNow = useRef(defaultGuide);
  defaultGuideNow.current = defaultGuide;
  const deletePreset = async (p: GuidePreset) => { if (await ask.confirm(COPY.guideDeletePreset(p.name), COPY.remove)) setPresets((list) => list.filter((x) => x.id !== p.id)); };
  const [tonesOpen, setTonesOpen] = useState(true);
  /** The headings of categories that are open in the list under the canvas, and folded away in Build. */
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const [foldedGroups, setFoldedGroups] = useState<ReadonlySet<string>>(new Set());
  /** Asking what a new option starts from. */
  const [starting, setStarting] = useState(false);
  /** The canvas as the plain grey that is really painted, instead of through the colour ramps. */
  const [greyView, setGreyView] = useState(false);
  /** The picture just chosen to draw on: for a moment everything else on the canvas is faint, so it shows. */
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef(0);
  const flashLayer = () => { setFlash(true); clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setFlash(false), 900); };
  const [view, setView] = useState<View>(WHOLE);
  /** Of a part worn several at once: the option being drawn. */
  const [drawnId, setDrawnId] = useState<string>();

  const main = useRef<HTMLCanvasElement>(null);
  const grey = useRef<HTMLCanvasElement>(null);
  /** The small canvases: grid cells ("cell:<column>:<tone>") and option thumbnails ("option:<id>"). */
  const smalls = useRef(new Map<string, HTMLCanvasElement>());
  const small = (key: string) => (el: HTMLCanvasElement | null) => { if (el) smalls.current.set(key, el); else smalls.current.delete(key); };
  /** Categories hidden from the drawing canvas while you work: only a view, the character still wears them. */
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const now = useRef({ doc, tool, drawnId, view, greyView, flash, hidden, mode, reference, tuning, lineup, tuneClose });
  now.current = { doc, tool, drawnId, view, greyView, flash, hidden, mode, reference, tuning, lineup, tuneClose };

  const part = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  const layer = part.layers.find((l) => l.id === doc.layerId) ?? part.layers[0]!;
  const character = doc.character;
  const worn = wornOf(character, part);
  const option = worn.find((o) => o.id === drawnId) ?? pickOf(character, part);
  const target = option ? pictureKey(option, layer) : undefined;
  const tone = colourOf(doc, character, SKIN);
  const material = materialOf(doc, layer);
  /** Its pictures keep their own colours: no shades or levels, and the brushes, which are grey, leave it alone. */
  const keeps = isKept(material);
  const levels = target && !keeps ? doc.levels?.[target] : undefined;
  const colourRamp = layerRamp(doc, character, layer);
  // Ink darkens what is under it: its shades are shown as they look on the skin.
  const onSkin = useMemo(() => {
    const [r, g, b] = hexRgb(tone.colour), out = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) out.set([(r * colourRamp[i * 4]!) / 255, (g * colourRamp[i * 4 + 1]!) / 255, (b * colourRamp[i * 4 + 2]!) / 255, 255], i * 4);
    return out;
  }, [tone.colour, colourRamp]);
  const ramp = greyView ? GREY : material.multiply ? onSkin : colourRamp;
  const greys = useMemo(() => (levelsOpen && target && painting.has(target) ? greysOf(painting.layer(target).snapshot()) : levelsOpen ? new Float64Array(256) : undefined), [levelsOpen, target, painting, edits, ready]);
  const columns = columnsOf(doc);
  /** The swatches for what is being drawn: the steps of its own ramp. The one the brush is on, by name. */
  const shades = material.shades;
  const strength = tool[strengthOf(tool.use)];
  const shadeless = tool.use === "erase" || strengthOf(tool.use) !== "strength";
  const shadeOn = shadeless ? undefined : shades.find((sh) => Math.abs(tool.shade - Math.round(sh.at * 255)) < 6);
  const shadeName = shadeOn?.name ? shadeWord(shadeOn.name) : shadeless ? "" : COPY.shadeAt(Math.round((tool.shade / 255) * 100));

  // ----- showing: every view is a character's layers stacked, each through its material's ramp -----
  const frame = useRef(0);
  /** The layer a stroke is on, and whether the pen has lifted: a frame does a little of what the stroke still needs. */
  const working = useRef<{ id: string; lifted: boolean } | null>(null);
  const lifted = useRef<() => void>(() => undefined);
  /** Pictures that changed since the graphics card last got them. */
  const stale = useRef(new Set<string>());
  // bounded: one per picture of the kit, removed when its picture changes or goes
  const boxes = useRef(new Map<string, { x: number; y: number; w: number; h: number } | undefined>());
  /** The square piece of the picture that holds an option, so a small nose still fills its thumbnail. */
  const cropOf = useCallback((p: Part, o: Option): Crop | undefined => {
    const W = painting.w, H = painting.h;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const l of p.layers) {
      const key = pictureKey(o, l);
      if (!painting.has(key)) continue;
      if (!boxes.current.has(key)) boxes.current.set(key, painting.layer(key).bounds());
      const b = boxes.current.get(key);
      if (!b) continue;
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    if (x1 <= x0) return undefined;
    const side = Math.max(x1 - x0, y1 - y0, 120) * 1.2;
    // Kept inside the picture where the square fits; where it is bigger (a tall body), the picture sits in its middle.
    const from = (mid: number, full: number) => (side >= full ? (full - side) / 2 : Math.min(full - side, Math.max(0, mid - side / 2)));
    return [from((x0 + x1) / 2, W) / W, from((y0 + y1) / 2, H) / H, side / W, side / H];
  }, [painting]);
  /** The whole picture inside a square, for a tile of an option nothing is drawn on yet. */
  const wholeCrop = useCallback((): Crop => {
    const W = painting.w, H = painting.h, side = Math.max(W, H);
    return [(W - side) / 2 / W, (H - side) / 2 / H, side / W, side / H];
  }, [painting]);

  const viewOfRef = useRef<(d: Doc, wanted: (p: Part, l: Layer) => boolean) => View>(() => WHOLE);
  const show = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const job = working.current;
      if (job) {
        const more = painting.has(job.id) && painting.layer(job.id).work(WORK_MS);
        stale.current.add(job.id);
        if (more) show(); else if (job.lifted) lifted.current();
      }
      for (const id of stale.current) if (painting.has(id)) mapper.setLayer(id, painting.layer(id).canvas);
      stale.current.clear();
      const d = now.current.doc;
      const p = d.parts.find((x) => x.id === d.partId) ?? d.parts[0]!;
      const l = p.layers.find((x) => x.id === d.layerId) ?? p.layers[0]!;
      const c = d.character;
      const drawn = wornOf(c, p).find((o) => o.id === now.current.drawnId) ?? pickOf(c, p);
      const drawnKey = drawn && pictureKey(drawn, l);
      if (main.current) {
        // The reference: another option of the category being drawn, faint, over everything.
        const ref = now.current.reference, refOption = now.current.mode === "draw" && ref?.partId === p.id && ref.optionId !== drawn?.id ? p.options.find((o) => o.id === ref.optionId) : undefined;
        const faint = refOption ? stackOf(d, wearingOnly(c, p, refOption.id), skinOf(d, c), p).map((x) => ({ ...x, opacity: (x.opacity ?? 1) * 0.4 })) : [];
        // While an opening or something it cuts is drawn, what it cuts off stays faintly there.
        const cutting = now.current.mode !== "draw" || !drawnKey ? undefined : l.mask ? drawnKey : l.clip && clipOf(d, c, l);
        mapper.render(
          [...stackOf(d, c, skinOf(d, c)).filter((x) => now.current.mode !== "draw" || !d.parts.some((q) => now.current.hidden.has(q.id) && q.layers.some((y) => x.id.endsWith(`:${y.id}`))))
          .map((x) => ({
            ...x,
            ...(cutting && x.clip === cutting && (l.mask || x.id === drawnKey) ? { rest: 0.25 } : {}),
            ...(now.current.greyView ? { ramp: greyRamp(d, x.id) } : {}),
            ...(now.current.flash && x.id !== drawnKey ? { opacity: (x.opacity ?? 1) * 0.2 } : {}),
          })), ...faint],
          main.current,
        );
      }
      if (grey.current) mapper.render(greyOf(d, drawn, l), grey.current);
      for (const t of d.tones) {
        const card = smalls.current.get(`tone:${t.id}`);
        if (card) mapper.render(stackOf(d, c, t.colour), card);
      }
      const crop = cropOfView(now.current.view);
      for (const column of columnsOf(d)) {
        for (const t of d.tones) {
          const cell = smalls.current.get(`cell:${column.key}:${t.id}`);
          if (cell) mapper.render(stackOf(d, column.character, t.colour), cell, crop);
        }
      }
      // The Materials window's characters.
      if (now.current.tuning) {
        const close = now.current.tuneClose ? cropOfView(viewOfRef.current(d, (_, x) => x.material === now.current.tuning && !x.keep)) : undefined;
        now.current.lineup.forEach((one, i) => {
          const card = smalls.current.get(`tune:${i}`);
          if (card) mapper.render(stackOf(d, one.character, skinOf(d, one.character)), card, close);
        });
      }
      // Build's tiles: every part's options, each on the character and zoomed to the option.
      for (const bp of d.parts) {
        for (const o of bp.options) {
          const tile = smalls.current.get(`build:${o.id}`);
          if (tile) mapper.render(stackOf(d, wearingOnly(c, bp, o.id), skinOf(d, c)), tile, cropOf(bp, o) ?? wholeCrop());
        }
      }
      for (const o of p.options) {
        const thumb = smalls.current.get(`option:${o.id}`);
        if (thumb) mapper.render(stackOf(d, wearingOnly(c, p, o.id), skinOf(d, c)), thumb, cropOf(p, o) ?? wholeCrop());
      }
    });
  }, [mapper, painting, cropOf, wholeCrop]);
  useEffect(show, [show, doc, mode, ready, drawnId, comparing, view, greyView, flash, hidden, reference, tuning, lineup, tuneClose]);

  /** The view that fills the pictures with everything drawn on the layers asked for. */
  const viewOf = useCallback((d: Doc, wanted: (p: Part, l: Layer) => boolean): View => {
    const W = painting.w, H = painting.h;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const p of d.parts) {
      for (const l of p.layers) {
        if (!wanted(p, l)) continue;
        for (const o of p.options) {
          const key = pictureKey(o, l);
          if (!painting.has(key)) continue;
          if (!boxes.current.has(key)) boxes.current.set(key, painting.layer(key).bounds());
          const b = boxes.current.get(key);
          if (!b) continue;
          x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
        }
      }
    }
    if (x1 <= x0) return WHOLE;
    const z = Math.min(W / (x1 - x0), H / (y1 - y0)) / 1.25;
    return z < 1.25 ? WHOLE : clampView({ x: (x0 + x1) / 2 / W, y: (y0 + y1) / 2 / H, z });
  }, [painting]);
  viewOfRef.current = viewOf;
  /** The view of what is being compared (a part's drawings, the hair, the irises). */
  const focusOn = (d: Doc, compare: string): View => {
    const axis = compare.startsWith("colour:") ? compare.slice(7) : undefined;
    return viewOf(d, (p, l) => (axis ? axisOf(d, l) === axis : p.id === compare));
  };
  const openCompare = () => { setView(focusOn(doc, doc.compare)); setComparing(true); };

  // ----- saving: in this browser, a moment after the last change; each picture is its own file -----
  const saveTimer = useRef(0);
  const unsaved = useRef(new Set<string>());
  /** Writes what is waiting, now: before another kit is opened. */
  const flush = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const ids = [...unsaved.current];
    unsaved.current.clear();
    try {
      for (const one of ids) if (painting.has(one)) await write(stored(one), await painting.layer(one).png());
    } finally {
      if (!unsaved.current.size) setSaving(false);
    }
  }, [painting]);
  const saveSoon = useCallback((id: string) => {
    unsaved.current.add(id);
    setSaving(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void flush(), 600);
  }, [flush]);

  const forget = useCallback((ids: string[]) => {
    setDoc((d) => (d.levels && ids.some((id) => d.levels![id]) ? { ...d, levels: Object.fromEntries(Object.entries(d.levels).filter(([key]) => !ids.includes(key))) } : d));
    for (const id of ids) { painting.drop(id); mapper.dropLayer(id); unsaved.current.delete(id); boxes.current.delete(id); void remove(stored(id)); }
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
  }, [painting, mapper]);

  /** Empties the canvas and gives it a size: what a new or opened kit starts from. */
  const startOver = useCallback((width: number, height: number) => {
    unsaved.current.clear();
    painting.resize(width, height);
    mapper.resize(width, height);
    boxes.current.clear();
    stale.current.clear();
    setSteps({ undo: false, redo: false });
    setHidden(new Set());
    setDrawnId(undefined);
    setView(WHOLE);
    setTrace(undefined);
    setTraceMove(false);
    setReference(undefined);
  }, [painting, mapper]);

  /** Shows a kit kept in this browser. False: it is from a newer app, and nothing was opened. */
  const loadKit = useCallback(async (id: string): Promise<boolean> => {
    const found = await readKept(id);
    if (found === "newer") return false;
    const d = found ?? START;
    kitId.current = id;
    void write("current", id);
    startOver(d.width, d.height);
    for (const key of pictureKeys(d)) {
      const picture = await read<Blob>(stored(key));
      if (!picture) continue;
      painting.layer(key).load(await createImageBitmap(picture));
      stale.current.add(key);
    }
    setDoc(d);
    setZoom(NO_ZOOM);
    const l = d.parts.find((p) => p.id === d.partId)?.layers.find((x) => x.id === d.layerId);
    if (l) setTool((t) => ({ ...t, use: toPaint(t.use), shade: baseShade(d, l) }));
    return true;
  }, [painting, startOver]);
  /** Keeps a kit from a file in this browser, beside the others, and says what it is kept as. */
  const keepKitFile = useCallback(async (kit: KitFile): Promise<KitEntry> => {
    const id = crypto.randomUUID();
    for (const [key, url] of Object.entries(kit.pictures)) await write(`picture:${id}:${key}`, await (await fetch(url)).blob());
    await keep(id, kit.doc);
    return { id, name: kit.doc.name, width: kit.doc.width, height: kit.doc.height };
  }, []);

  useEffect(() => {
    void (async () => {
      let list = (await read<KitEntry[]>("kits")) ?? [];
      // From before several kits were kept: the one kit there was becomes the first of them.
      const old = list.length ? undefined : readDoc(await read<unknown>("kit"));
      if (old) {
        const id = crypto.randomUUID();
        for (const key of pictureKeys(old)) {
          const picture = await read<Blob>(`picture:${key}`);
          if (picture) await write(`picture:${id}:${key}`, picture);
        }
        await keep(id, old);
        list = [{ id, name: old.name, width: old.width, height: old.height }];
        await write("kits", list);
        await write("current", id);
        for (const key of pictureKeys(old)) void remove(`picture:${key}`);
        void remove("kit");
      }
      let current = await read<string>("current");
      // ?kit=<address>: a kit file from the web (how an example is linked to), kept beside the kits already here.
      const linked = new URLSearchParams(location.search).get("kit");
      if (linked) {
        history.replaceState(null, "", location.pathname);
        const kit = readKitFile(await fetch(linked).then((r) => r.text()).catch(() => ""));
        if (kit === "newer") void ask.tell(COPY.newerKit);
        else if (kit) {
          if (!kit.doc.name) kit.doc.name = nameFromFile(linked);
          const entry = await keepKitFile(kit);
          list = [...list, entry];
          current = entry.id;
        }
      }
      // Nothing made here yet: the ready-made faces, kept as a kit like any other.
      const starter = list.length ? undefined : await readStarterKit();
      if (starter) {
        const entry = await keepKitFile(starter);
        list = [entry];
        current = entry.id;
      }
      setKits(list);
      const first = list.find((k) => k.id === current);
      let open = false;
      for (const k of [...(first ? [first] : []), ...list.filter((k) => k !== first)]) if ((open = await loadKit(k.id))) break; else if (k === first) void ask.tell(COPY.newerKit);
      if (!open) {
        // The ready-made faces couldn't be fetched: the welcome asks what to start, and nothing is kept until it is answered.
        kitId.current = crypto.randomUUID();
        painting.resize(START.width, START.height);
        mapper.resize(START.width, START.height);
        setCreating("first");
      }
      setReady(true);
    })();
  }, [painting, mapper, loadKit, keepKitFile]);
  // Kept a moment after every change; the list of kits follows the open kit's name and size.
  useEffect(() => {
    if (!ready || creating === "first") return;
    const id = kitId.current;
    void keep(id, doc);
    void write("current", id);
    setKits((list) => {
      const entry = { id, name: doc.name, width: doc.width, height: doc.height };
      const was = list.find((k) => k.id === id);
      if (was && was.name === entry.name && was.width === entry.width && was.height === entry.height) return list;
      return was ? list.map((k) => (k.id === id ? entry : k)) : [...list, entry];
    });
  }, [doc, ready, creating]);
  useEffect(() => { if (ready) void write("kits", kits); }, [kits, ready]);

  /** Opens another of the kits kept here. */
  const switchKit = async (id: string) => {
    setReady(false);
    await flush();
    const from = kitId.current;
    if (await loadKit(id)) pictured.current.delete(from); else await ask.tell(COPY.newerKit);
    setReady(true);
  };
  /** A new, empty kit, beside the others. */
  const createKit = async (d: Doc) => {
    await flush();
    // Together, after the wait: the welcome's stand-in kit is never kept as one.
    setCreating(undefined);
    pictured.current.delete(kitId.current);
    kitId.current = crypto.randomUUID();
    startOver(d.width, d.height);
    setDoc({ ...d, guide: defaultGuide(d.width, d.height) });
    setMode("draw");
    setZoom(NO_ZOOM);
    const l = d.parts[0]!.layers.at(-1)!;
    setTool((t) => ({ ...t, use: toPaint(t.use), shade: baseShade(d, l) }));
  };
  const deleteKit = async (kit: KitEntry) => {
    const gone = await readKept(kit.id);
    if (gone === "newer") { await ask.tell(COPY.newerKit); return; }
    if (kits.length < 2 || !(await ask.confirm(COPY.deleteKit(kit.name || COPY.unnamedKit), COPY.remove))) return;
    if (kit.id === kitId.current) await switchKit(kits.find((k) => k.id !== kit.id)!.id);
    for (const key of gone ? pictureKeys(gone) : []) void remove(`picture:${kit.id}:${key}`);
    void dropKept(kit.id);
    setKits((list) => list.filter((k) => k.id !== kit.id));
  };
  /** Any kit kept here as a file, the open one or not: so one can be put away before it is deleted. */
  const downloadKit = async (kit: KitEntry) => {
    if (kit.id === kitId.current) await flush();
    const d = kit.id === kitId.current ? now.current.doc : await readKept(kit.id);
    if (d === "newer") { await ask.tell(COPY.newerKit); return; }
    if (!d) return;
    const pictures: Record<string, string> = {};
    for (const key of pictureKeys(d)) {
      const picture = await read<Blob>(`picture:${kit.id}:${key}`);
      if (picture) pictures[key] = await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsDataURL(picture); });
    }
    download(new Blob([JSON.stringify({ kit: FORMAT, size: d.width, doc: d, pictures } satisfies KitFile)], { type: "application/json" }), `${fileName(d.name || COPY.unnamedKit)}.kit.json`);
  };
  /** A second one of a kit, kept right after it: to try things on, with the first left as it is. */
  const duplicateKit = async (kit: KitEntry) => {
    const open = kit.id === kitId.current;
    if (open) await flush();
    const d = open ? now.current.doc : await readKept(kit.id);
    if (d === "newer") { await ask.tell(COPY.newerKit); return; }
    if (!d) return;
    const id = crypto.randomUUID(), name = COPY.kitCopy(d.name || COPY.unnamedKit);
    for (const key of pictureKeys(d)) {
      const picture = await read<Blob>(`picture:${kit.id}:${key}`);
      if (picture) await write(`picture:${id}:${key}`, picture);
    }
    await keep(id, { ...d, name });
    setKits((list) => list.flatMap((k) => (k.id === kit.id ? [k, { ...k, id, name }] : [k])));
  };
  // What the kit switcher shows, worked out when it opens: each kit's character, and the room they take once it runs out.
  const [kitPictures, setKitPictures] = useState<Record<string, string>>({});
  const [room, setRoom] = useState<Space>();
  useEffect(() => {
    if (menu !== "kits") return;
    let live = true;
    void (async () => {
      await flush();
      for (const k of kits) {
        const open = k.id === kitId.current;
        if (!open && pictured.current.has(k.id)) continue;
        const picture = await kitPicture(k.id, open ? now.current.doc : undefined);
        if (!live) return;
        pictured.current.add(k.id);
        if (picture) setKitPictures((all) => ({ ...all, [k.id]: picture }));
      }
      const { usage = 0, quota = 0 } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
      if (!quota || usage / quota < LOW_ROOM) { if (live) setRoom(undefined); return; }
      const sizes: Record<string, number> = {};
      for (const k of kits) {
        const d = await readKept(k.id);
        let bytes = 0;
        for (const key of d && d !== "newer" ? pictureKeys(d) : []) bytes += (await read<Blob>(`picture:${k.id}:${key}`))?.size ?? 0;
        sizes[k.id] = bytes;
      }
      if (live) setRoom({ used: usage, quota, kits: sizes });
    })();
    return () => { live = false; };
  }, [menu, kits, flush]);
  const renameKit = async (kit: KitEntry) => {
    const name = await ask.name(COPY.nameKit, kit.name || COPY.unnamedKit);
    if (!name) return;
    if (kit.id === kitId.current) { setDoc((d) => ({ ...d, name })); return; }
    const d = await readKept(kit.id);
    if (d === "newer") { await ask.tell(COPY.newerKit); return; }
    if (!d) return;
    await keep(kit.id, { ...d, name });
    setKits((list) => list.map((k) => (k.id === kit.id ? { ...k, name } : k)));
  };
  /** The canvas at another size, every drawing kept where `keep` says. */
  const resizeCanvas = (width: number, height: number, keep: Keep) => {
    const ow = painting.w, oh = painting.h;
    const old = painting.ids().map((id) => [id, painting.layer(id).canvas] as const);
    painting.resize(width, height);
    mapper.resize(width, height);
    boxes.current.clear();
    const k = keep === "scale" ? Math.min(width / ow, height / oh) : 1;
    const w = ow * k, h = oh * k;
    const y = keep === "top" ? 0 : keep === "bottom" ? height - h : (height - h) / 2;
    for (const [id, picture] of old) {
      painting.layer(id).place(picture, Math.round((width - w) / 2), Math.round(y), w, h);
      stale.current.add(id);
      saveSoon(id);
    }
    setSteps({ undo: false, redo: false });
    setDoc((d) => ({ ...d, width, height }));
    setSizing(false);
    setZoom(NO_ZOOM);
    setView(WHOLE);
  };

  const changed = useCallback((id: string | undefined) => {
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
    if (!id) return;
    boxes.current.delete(id);
    stale.current.add(id);
    setEdits((n) => n + 1);
    show();
    saveSoon(id);
  }, [painting, show, saveSoon]);
  const stepped = useCallback((ids: string[]) => { changed(undefined); for (const id of ids) changed(id); }, [changed]);
  const undo = useCallback(() => { if (working.current?.lifted) { painting.layer(working.current.id).forget(); lifted.current(); } stepped(painting.undo()); }, [painting, stepped]);
  const redo = useCallback(() => stepped(painting.redo()), [painting, stepped]);

  // ----- the view: the canvas zoomed and moved on screen; the picture and where strokes land are untouched -----
  const [zoom, setZoom] = useState(NO_ZOOM);
  const stage = useRef<HTMLDivElement>(null);
  const kept = (v: { z: number; x: number; y: number }) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, v.z));
    if (z === 1) return NO_ZOOM;
    const across = ((main.current?.offsetWidth ?? 0) * z) / 2, down = ((main.current?.offsetHeight ?? 0) * z) / 2;
    return { z, x: Math.min(across, Math.max(-across, v.x)), y: Math.min(down, Math.max(-down, v.y)) };
  };
  /** Zooms by a factor, the point at (mx, my) on screen staying where it is. */
  const zoomAt = useCallback((mx: number, my: number, factor: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    setZoom((v) => {
      const z = Math.min(MAX_ZOOM, Math.max(1, v.z * factor)), k = z / v.z;
      return kept({ z, x: v.x + (mx - cx - v.x) * (1 - k), y: v.y + (my - cy - v.y) * (1 - k) });
    });
  }, []);
  /** Zooms to an amount, what is in the middle of the view staying there. */
  const zoomTo = (z: number) => setZoom((v) => kept({ z, x: (v.x * Math.min(MAX_ZOOM, Math.max(1, z))) / v.z, y: (v.y * Math.min(MAX_ZOOM, Math.max(1, z))) / v.z }));
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt]);
  // bounded: the fingers on the screen
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; cx: number; cy: number } | null>(null);
  const pan = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const space = useRef(false);
  /** The Move tool: a drag moves the view and paints nothing. */
  const moving = tool.use === "move";
  /** The Lasso tool: a drag draws a loop round part of the layer, to move it to another layer. */
  const lasso = tool.use === "lasso";
  const choose = useCallback((use: Use) => setTool((t) => ({ ...t, use })), []);
  /** The brushes' engine, there a moment after the app opens, and the size each brush was last used at. */
  const engine = useRef<MyPaint | null>(null);
  useEffect(() => { myPaint().then((e) => { engine.current = e; }, () => void ask.tell(COPY.brushFailed)); }, []);
  const tipSizes = useRef<Partial<Record<TipId, number>>>({});
  const chooseTip = (tip: TipId) => {
    tipSizes.current[tool.tip] = tool.size;
    setTool({ ...tool, tip, size: tipSizes.current[tip] ?? TIPS[tip].size });
  };
  const [loop, setLoop] = useState<(readonly [number, number])[] | null>(null);
  const looping = useRef<{ pointer: number; points: (readonly [number, number])[] } | null>(null);
  const movingNow = useRef(moving);
  movingNow.current = moving;
  const measure = () => {
    const [a, b] = [...touches.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };
  /** The pen on the canvas, while it is down: every touch is a resting hand then. */
  const pen = useRef<number | null>(null);
  useEffect(() => {
    const lifted = (e: PointerEvent) => { if (e.pointerId === pen.current) pen.current = null; };
    window.addEventListener("pointerup", lifted);
    window.addEventListener("pointercancel", lifted);
    return () => { window.removeEventListener("pointerup", lifted); window.removeEventListener("pointercancel", lifted); };
  }, []);
  const isPalm = (e: ReactPointerEvent) => e.pointerType === "touch" && (e.width > PALM_PX || e.height > PALM_PX);
  /** The pen has lifted and the picture has caught up with it: the stroke is done. */
  const finishStroke = () => {
    const job = working.current;
    working.current = null;
    if (!job) return;
    painting.layer(job.id).end();
    changed(job.id);
  };
  lifted.current = finishStroke;
  /** The stroke under way was never meant: as if it hadn't been. */
  const dropStroke = () => {
    const d = drawing.current;
    drawing.current = null;
    if (d) working.current = null;
    if (d && !d.begin) painting.layer(d.id).forget();
    if (d && !d.begin) { painting.layer(d.id).end(); stepped(painting.takeBack()); }
    if (looping.current) { looping.current = null; setLoop(null); }
  };
  /** What the fingers were doing was a hand coming to rest: taken back, and forgotten until they lift. */
  const dropTouches = () => {
    if (!touches.current.size) return;
    touches.current.clear();
    pinch.current = pan.current = null;
    dropStroke();
  };
  const stageDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, input, .zoombar, .guidepanel")) return;
    if (e.pointerType === "pen") { dropTouches(); pen.current = e.pointerId; }
    if (e.pointerType === "touch") {
      if (pen.current !== null || isPalm(e)) { e.stopPropagation(); return; }
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size !== 2) {
        // The Move tool: one finger moves the view.
        if (movingNow.current && touches.current.size === 1) { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pan.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY }; }
        return;
      }
      pan.current = null;
      // A second finger: the first one wasn't drawing after all.
      dropStroke();
      pinch.current = measure();
    } else if (e.button === 1 || space.current || (movingNow.current && e.button === 0)) {
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      pan.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
    }
  };
  const stageMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pan.current;
    if (p?.pointer === e.pointerId) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      pan.current = { ...p, x: e.clientX, y: e.clientY };
      setZoom((v) => kept({ ...v, x: v.x + dx, y: v.y + dy }));
      return;
    }
    if (!touches.current.has(e.pointerId)) return;
    if (isPalm(e)) { dropTouches(); e.stopPropagation(); return; }
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = pinch.current;
    if (!g || touches.current.size < 2) return;
    e.stopPropagation();
    const m = measure();
    zoomAt(m.cx, m.cy, m.d / g.d);
    setZoom((v) => kept({ ...v, x: v.x + m.cx - g.cx, y: v.y + m.cy - g.cy }));
    pinch.current = m;
  };
  const stageUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pan.current?.pointer === e.pointerId) pan.current = null;
    // iPadOS cancels a touch it has worked out to be a palm.
    if (e.type === "pointercancel" && touches.current.has(e.pointerId)) dropTouches();
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target instanceof HTMLInputElement && e.target.type === "text") || e.target instanceof HTMLSelectElement) return;
      e.preventDefault();
      space.current = e.type === "keydown";
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); };
  }, []);

  // ----- drawing: on the chosen layer of the option the character shows for the chosen part -----
  const drawing = useRef<{ pointer: number; id: string; /** How hard a mouse presses with this brush. */ mouse?: number | undefined; /** What is still to be done when the drag starts. */ begin?: (() => void) | undefined } | null>(null);
  const penSeen = useRef(false);
  const at = (e: { clientX: number; clientY: number }) => {
    const box = main.current!.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * painting.w, ((e.clientY - box.top) / box.height) * painting.h] as const;
  };
  // Only a pen says how hard it is pressed; a mouse or finger always presses the same.
  const pressure = (e: { pointerType: string; pressure: number }, mouse = 1) => (e.pointerType === "pen" ? e.pressure : mouse);
  const penMore = (e: { timeStamp: number; tiltX: number; tiltY: number }) => ({ time: e.timeStamp, tiltX: (e.tiltX || 0) / 90, tiltY: (e.tiltY || 0) / 90 });

  /** Mirror: what is drawn on one side of the middle line is drawn on the other too. The line is the face guide's middle when a guide is on, else the canvas's. */
  const [mirror, setMirror] = useState(false);
  const mirrorAt = doc.guide?.on ? placeGuide(doc.guide, doc.width, doc.height).cx : 0.5;

  // ----- the brush's outline: a circle where the pointer is, as big as what it paints (and its mirror image) -----
  const rings = useRef<(HTMLDivElement | null)[]>([]);
  /** Where the pointer is on the screen, and how big the brush is there; nothing when it is off the canvas. */
  const ringAt = useRef<{ clientX: number; clientY: number; p: number } | null>(null);
  const showRing = () => {
    const spot = ringAt.current, el = main.current, on = !!spot && !!el && mode === "draw" && !!target && !lasso && !moving;
    let across = 0;
    if (on) {
      const [x, y] = at(spot), d = Math.max(1, tool.size * (tool.use === "paint" ? 1 : 0.15 + 0.85 * spot.p));
      across = (d / painting.w) * el.getBoundingClientRect().width;
      rings.current.forEach((ring, i) => {
        if (!ring) return;
        ring.style.left = `${((i ? 2 * mirrorAt * painting.w - x : x) / painting.w) * 100}%`;
        ring.style.top = `${(y / painting.h) * 100}%`;
        ring.style.width = `${(d / painting.w) * 100}%`;
      });
    }
    // Too small a circle to find: the crosshair stays.
    const seen = across >= 10;
    for (const ring of rings.current) if (ring) ring.style.display = seen ? "block" : "none";
    if (el) el.style.cursor = seen ? "none" : "";
  };
  /** A finger only has an outline while it paints; a mouse, and a pen that can hover, always do. */
  const followRing = (e: ReactPointerEvent) => {
    const painting = drawing.current?.pointer === e.pointerId;
    ringAt.current = e.type === "pointerleave" || (e.pointerType === "touch" && !painting) ? null : { clientX: e.clientX, clientY: e.clientY, p: painting ? pressure(e) : 1 };
    showRing();
  };
  useEffect(showRing);
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "pen") penSeen.current = true;
    // Once a pen has drawn, a touch is a resting hand, not a stroke.
    if (mode !== "draw" || !target || (e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current || space.current || touches.current.size > 1) return;
    // The stroke before is still catching up: it is finished first.
    if (working.current) finishStroke();
    // Capture can be refused (the pointer already gone); the stroke still works while it stays over the canvas.
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture */ }
    if (lasso) {
      looping.current = { pointer: e.pointerId, points: [at(e)] };
      setLoop(null);
      return;
    }
    // The shade picked is the one shown: with levels on, the grey under it is another.
    const { use: chosen, tip, size, soft, shade } = now.current.tool;
    // Alt held: dodge burns and burn dodges.
    const use = !e.altKey ? chosen : chosen === "dodge" ? "burn" : chosen === "burn" ? "dodge" : chosen;
    if (use === "lasso" || use === "move" || (keeps && use !== "erase")) return;
    const brush: Brush = { kind: use, size, soft, strength: now.current.tool[strengthOf(use)], shade: unlevelled(levels, shade), mirror: mirror ? mirrorAt * painting.w : undefined };
    if (use === "paint") {
      if (!engine.current) return;
      brush.myPaint = { engine: engine.current, text: TIPS[tip].text };
    }
    const [x, y] = at(e), p = pressure(e, brush.myPaint && TIPS[tip].mouse), more = penMore(e);
    const begin = () => { painting.remember(target); painting.layer(target).begin(brush, x, y, p, more); };
    // A tap with liquify changes nothing, so it is no undo step: it begins with the first drag.
    drawing.current = { pointer: e.pointerId, id: target, mouse: brush.myPaint && TIPS[tip].mouse, begin: use === "push" ? begin : undefined };
    working.current = { id: target, lifted: false };
    if (use === "push") return;
    begin();
    show();
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const lp = looping.current;
    if (lp?.pointer === e.pointerId) {
      const [x, y] = at(e), [px, py] = lp.points.at(-1)!;
      if (Math.hypot(x - px, y - py) >= 2) { lp.points.push([x, y]); setLoop([...lp.points]); }
      return;
    }
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    if (d.begin) { d.begin(); d.begin = undefined; }
    const native = e.nativeEvent;
    const points = native.getCoalescedEvents?.() ?? [];
    for (const p of points.length ? points : [native]) painting.layer(d.id).move(...at(p), pressure(p, d.mouse), penMore(p));
    show();
  };
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const lp = looping.current;
    if (lp?.pointer === e.pointerId) {
      looping.current = null;
      setLoop(lp.points.length >= 3 ? lp.points : null);
      return;
    }
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    if (e.type === "pointercancel") { dropStroke(); return; }
    drawing.current = null;
    if (d.begin) { working.current = null; return; }
    // A liquify that is behind catches up over the next frames; anything else is done now.
    if (working.current && painting.layer(d.id).busy) { working.current.lifted = true; show(); } else finishStroke();
  };

  // A loop belongs to the layer it was drawn on.
  useEffect(() => setLoop(null), [target, lasso]);
  /** Where a loop's content can go: every layer of what the character has on, but the one being drawn on. */
  const elsewhere = doc.parts.flatMap((p) => wornOf(character, p).flatMap((o) => p.layers.map((l) => ({ key: pictureKey(o, l), name: [p.name, o.name, ...(p.layers.length > 1 ? [l.name] : [])].join(" · ") })))).filter((d) => d.key !== target);
  const moveLoop = (to: string) => {
    if (!loop || !target || !to) return;
    // It keeps its look: from this drawing's levels to the other's.
    const toKept = doc.parts.some((p) => p.layers.some((l) => l.keep && !l.mask && to.endsWith(`:${l.id}`))), there = toKept ? undefined : doc.levels?.[to];
    const greys = levels || there ? Uint8Array.from({ length: 256 }, (_, g) => unlevelled(there, levels ? levelsTable(levels)[g]! : g)) : undefined;
    painting.moveInside(loop, target, to, greys, keeps && !toKept);
    setLoop(null);
    stepped([target, to]);
  };

  // ----- right-click menus: what can be done to the thing under the pointer -----
  const [ctx, setCtx] = useState<{ x: number; y: number; kind: "option" | "part" | "tone" | "canvas" } | null>(null);
  const closeCtx = useCallback(() => setCtx(null), []);
  /** Opens a menu where the pointer is, after choosing the thing pressed, so the menu's rows act on it. */
  const openCtx = (e: { preventDefault: () => void; clientX: number; clientY: number }, kind: NonNullable<typeof ctx>["kind"], choose?: () => void) => {
    e.preventDefault();
    choose?.();
    setCtx({ x: e.clientX, y: e.clientY, kind });
  };
  /** An option chosen to act on: worn and drawn on, never taken off (as a second tap would). */
  const chooseOption = (o: Option) => {
    if (!part.many) setCharacter((c) => withPick(c, part.id, o.id));
    else { if (!worn.some((w) => w.id === o.id)) setCharacter((c) => toggled(c, part, o.id)); setDrawnId(o.id); }
  };
  const ctxRows = (): MenuRow[] => {
    if (!ctx) return [];
    if (ctx.kind === "option") {
      const isRef = !!option && reference?.optionId === option.id;
      return [
        { name: isRef ? COPY.stopGuideShort : COPY.useAsGuide, disabled: !option, pick: () => option && setReference(isRef ? undefined : { partId: part.id, optionId: option.id }) },
        "-",
        { name: COPY.renameShort, disabled: !option, pick: () => void renameOption() },
        { name: COPY.duplicate, disabled: !option, pick: () => option && addOption(option) },
        "-",
        { name: COPY.levelsOpen, disabled: !target || keeps, pick: openLevels },
        { name: COPY.clearLayerShort, disabled: !target, pick: () => void clearLayer() },
        { name: COPY.remove, danger: true, disabled: !option || part.options.length < 2, pick: () => void deleteOption() },
      ];
    }
    if (ctx.kind === "part") return [
      { name: COPY.newOne(oneOf(part)), pick: () => (part.options.some((o) => cropOf(part, o)) ? setStarting(true) : addOption()) },
      "-",
      { name: COPY.settingsShort, pick: () => setSettings(true) },
      { name: COPY.materialsOpen, disabled: keeps, pick: () => openMaterials(layer.material) },
      { name: COPY.layerOrderOpen, pick: () => setOrdering(true) },
    ];
    if (ctx.kind === "tone") return [
      { name: COPY.compareShort, pick: openCompare },
      "-",
      { name: COPY.remove, danger: true, disabled: doc.tones.length < 2, pick: () => setDeleting({ listId: SKIN, colourId: tone.id }) },
    ];
    return [
      { name: COPY.undo, hint: "Ctrl Z", disabled: !steps.undo, pick: undo },
      { name: COPY.redo, hint: "Ctrl Y", disabled: !steps.redo, pick: redo },
      "-",
      { name: COPY.brush, hint: "B", on: tool.use === "paint", pick: () => choose("paint") },
      { name: COPY.eraser, hint: "E", on: tool.use === "erase", pick: () => choose("erase") },
      { name: COPY.dodge, hint: "O", on: tool.use === "dodge", pick: () => choose("dodge") },
      { name: COPY.burn, hint: "Shift O", on: tool.use === "burn", pick: () => choose("burn") },
      { name: COPY.liquify, hint: "W", on: tool.use === "push", pick: () => choose("push") },
      { name: COPY.lasso, hint: "L", on: lasso, pick: () => choose("lasso") },
      "-",
      { name: COPY.mirror, hint: "M", on: mirror, pick: () => setMirror(!mirror) },
      { name: COPY.faceGuide2, hint: "G", on: !!doc.guide?.on, pick: () => setDoc((d) => ({ ...d, guide: d.guide ? { ...d.guide, on: !d.guide.on } : defaultGuideNow.current(d.width, d.height) })) },
      { name: COPY.fitShort, hint: "0", pick: () => setZoom(NO_ZOOM) },
      "-",
      { name: COPY.importShort, disabled: !target, pick: () => picker.current?.click() },
      { name: COPY.levelsOpen, disabled: !target || keeps, pick: openLevels },
      { name: COPY.clearLayerShort, danger: true, disabled: !target, pick: () => void clearLayer() },
    ];
  };

  // Escape closes whichever window is open.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setLoop(null);
      setStarting(false); setAdding(false); setSettings(false); setComparing(false); setCreating(undefined); setSizing(false); setMenu(undefined); setOrdering(false); setGuideOpen(false); setLevelsOpen(false); setGuideMove(false); setTraceMove(false); setTuning(undefined); setIncoming(undefined); setEditing(undefined); setDeleting(undefined);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const windowOpen = settings || adding || comparing || starting || sizing || !!creating || !!menu || ordering || !!tuning || !!incoming || !!editing || !!deleting || !!askWindow;
  const windowOpenNow = useRef(windowOpen);
  windowOpenNow.current = windowOpen;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (windowOpenNow.current || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      // Alt swaps dodge and burn: it shouldn't open the browser's menu too.
      if (k === "alt") { if (strengthOf(now.current.tool.use) === "retouch") e.preventDefault(); return; }
      if ((e.metaKey || e.ctrlKey) && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.metaKey || e.ctrlKey) && k === "y") { e.preventDefault(); redo(); }
      else if (k === "b") choose("paint");
      else if (k === "e") choose("erase");
      else if (k === "o") choose(e.shiftKey ? "burn" : "dodge");
      else if (k === "w") choose("push");
      else if (k === "h") choose("move");
      else if (k === "l") choose("lasso");
      else if (k === "m") setMirror((m) => !m);
      else if (k === "[") setTool((t) => ({ ...t, size: Math.max(1, t.size - 4) }));
      else if (k === "]") setTool((t) => ({ ...t, size: Math.min(300, t.size + 4) }));
      else if (k === "0") setZoom(NO_ZOOM);
      else if (k === "g") setDoc((d) => ({ ...d, guide: d.guide ? { ...d.guide, on: !d.guide.on } : defaultGuideNow.current(d.width, d.height) }));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo, choose]);

  // ----- the shade: where on the ramp the brush paints -----
  const pickShade = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setTool((t) => ({ ...t, shade: Math.round(f * 255), use: toPaint(t.use) }));
  };
  /** A layer of another material starts on that material's own colour. */
  const shadeFor = (next: Layer) => { const m = materialOf(doc, next); if (!isKept(m) && m.id !== material.id) setTool((t) => ({ ...t, shade: baseShade(doc, next) })); };

  // ----- the character, parts and options -----
  const setCharacter = (change: (c: Character) => Character) => setDoc((d) => ({ ...d, character: change(d.character) }));
  const choosePart = (p: Part) => {
    const next = p.layers[p.layers.length - 1]!;
    setDoc((d) => ({ ...d, partId: p.id, layerId: next.id }));
    shadeFor(next);
    flashLayer();
  };
  const chooseLayer = (l: Layer) => { setDoc((d) => ({ ...d, layerId: l.id })); shadeFor(l); flashLayer(); };
  const addPart = (name: string, own?: OwnPart) => { setAdding(false); setDoc((d) => newPart(d, name, own)); };
  /** A tap on an option's tile: wears it; of a part worn several at once, a tap on the one being drawn takes it off. */
  const tapOption = (o: Option) => {
    if (!part.many) setCharacter((c) => withPick(c, part.id, o.id));
    else if (!worn.some((w) => w.id === o.id)) { setCharacter((c) => toggled(c, part, o.id)); setDrawnId(o.id); }
    else if (o.id === option?.id) setCharacter((c) => toggled(c, part, o.id));
    else setDrawnId(o.id);
  };
  /** A new option: empty, or starting as a copy of one the part already has. */
  const addOption = (from?: Option) => {
    setStarting(false);
    const id = crypto.randomUUID();
    if (from) {
      for (const l of part.layers) {
        const source = pictureKey(from, l), copy = pictureKey({ id, name: "" }, l);
        if (!painting.has(source)) continue;
        painting.layer(copy).load(painting.layer(source).canvas);
        const was = doc.levels?.[source];
        if (was) setDoc((d) => withLevels(d, copy, was));
        stale.current.add(copy);
        saveSoon(copy);
      }
    }
    const taken = new Set(part.options.map((o) => o.name));
    let n = part.options.length + 1;
    while (taken.has(`${part.name} ${n}`)) n++;
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, options: [...p.options, { id, name: `${part.name} ${n}` }] } : p)),
      character: part.many ? toggled(d.character, part, id) : withPick(d.character, part.id, id),
    }));
    setDrawnId(id);
  };
  const editPart = (change: (p: Part) => Part) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? change(p) : p)) }));
  const renameOption = async () => {
    if (!option) return;
    const name = await ask.name(COPY.renameIt(option.name), option.name);
    if (name) editPart((p) => ({ ...p, options: p.options.map((o) => (o.id === option.id ? { ...o, name } : o)) }));
  };
  const clearLayer = async () => {
    if (!target || !option || !(await ask.confirm(COPY.askClear(option.name), COPY.clearShort))) return;
    painting.remember(target);
    painting.layer(target).clear();
    changed(target);
  };
  const deleteOption = async () => {
    if (!option || part.options.length < 2 || !(await ask.confirm(COPY.deleteOption(option.name), COPY.remove))) return;
    forget(part.layers.map((l) => pictureKey(option, l)));
    editPart((p) => ({ ...p, options: p.options.filter((o) => o.id !== option.id) }));
  };
  const picker = useRef<HTMLInputElement>(null);
  const kitPicker = useRef<HTMLInputElement>(null);
  const bringIn = async (file: File | undefined) => {
    if (!file || !target) return;
    const picture = await createImageBitmap(file);
    painting.remember(target);
    painting.layer(target).bringIn(picture, picture.width, picture.height, keeps);
    changed(target);
  };

  // ----- many images at once: dropped on the window, or picked from the kit's menu -----
  const [dropping, setDropping] = useState(false);
  const imagesPicker = useRef<HTMLInputElement>(null);
  const folderPicker = useRef<HTMLInputElement>(null);
  const openImages = async (files: Incoming[]) => {
    if (files.length) setIncoming({ files, doc: now.current.doc });
    else await ask.tell(COPY.importNone);
  };
  const openImagesNow = useRef(openImages);
  openImagesNow.current = openImages;
  const openKitFilesNow = useRef(async (_files: File[]) => {});
  openKitFilesNow.current = async (files) => { for (const f of files) await openKitFile(f); };
  useEffect(() => {
    const isFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const over = (e: DragEvent) => { if (!isFiles(e)) return; e.preventDefault(); if (windowOpenNow.current) e.dataTransfer!.dropEffect = "none"; else setDropping(true); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDropping(false); };
    const drop = (e: DragEvent) => {
      if (!isFiles(e)) return;
      e.preventDefault();
      setDropping(false);
      if (windowOpenNow.current) return;
      // Kit files open as kits. Among images a .json is something else, and is left out: an export's folder has one.
      const files = [...e.dataTransfer!.files];
      if (files.length && files.every((f) => /\.json$/i.test(f.name))) void openKitFilesNow.current(files);
      else void droppedFiles(e.dataTransfer!).then((images) => openImagesNow.current(images));
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); };
  }, []);
  const noteKeep = (before: Record<string, boolean>, after: Record<string, boolean>) => painting.note({ before, after, apply: (_, to) => setDoc((d) => withKeep(d, to as Record<string, boolean>)) });
  const filled = (key: string) => painting.has(key) && !!painting.layer(key).bounds();
  /** A layer that keeps its pictures' colours, or one that is grey: turning it grey takes the colours out of its pictures. One undo step, where there is room for it. */
  const keepLayer = async (l: Layer, keep: boolean) => {
    const keys = part.options.map((o) => pictureKey(o, l)).filter(filled), coloured = keys.filter((k) => painting.layer(k).hasColour);
    if (!keep && coloured.length && !(await ask.confirm(COPY.askGrey(l.name), COPY.greyscale))) return;
    const undoable = keep || coloured.length < MAX_STEPS;
    if (undoable) noteKeep({ [l.id]: !keep }, { [l.id]: keep });
    setDoc((d) => withKeep(d, { [l.id]: keep }));
    setLevelsOpen(false);
    if (!keep) for (const k of coloured) { if (undoable) painting.remember(k, true); painting.layer(k).turnGrey(); changed(k); }
    changed(undefined);
    if (keep && keys.length && !coloured.length) await ask.tell(COPY.stillGrey);
  };
  /** The images into their places: one undo step for the drawings they take the place of, where there is room for it. */
  const importImages = async ({ doc: next, files }: Import) => {
    // Layers that were there and now keep their colours, or no longer do, go back with their drawings.
    const was: Record<string, boolean> = {}, is: Record<string, boolean> = {};
    for (const l of now.current.doc.parts.flatMap((p) => p.layers)) {
      const after = next.parts.flatMap((p) => p.layers).find((x) => x.id === l.id);
      if (after && !!after.keep !== !!l.keep) { was[l.id] = !!l.keep; is[l.id] = !!after.keep; }
    }
    const turned = Object.keys(is).length > 0;
    const undoable = files.filter((f) => painting.has(f.key)).length + (turned ? 1 : 0) <= MAX_STEPS;
    let first = !turned;
    if (undoable && turned) noteKeep(was, is);
    const keys: string[] = [];
    for (const { file, key, keep } of files) {
      const picture = await createImageBitmap(file).catch(() => undefined);
      if (!picture) continue;
      if (undoable && painting.has(key)) { painting.remember(key, !first); first = false; }
      painting.layer(key).bringIn(picture, picture.width, picture.height, keep);
      picture.close();
      keys.push(key);
    }
    setDoc(next);
    setIncoming(undefined);
    const l = next.parts.flatMap((p) => p.layers).find((x) => x.id === next.layerId);
    if (l && !l.keep) setTool((t) => ({ ...t, use: toPaint(t.use), shade: baseShade(next, l) }));
    for (const key of keys) changed(key);
  };

  // ----- colour lists, skin tones among them -----
  /** Changes the lists, or who wears what, as one undo step. `key`: goes with the change before it that has the same one. */
  const changeColours = (change: (d: Doc) => Doc, key?: string) => {
    const before = now.current.doc, after = change(before);
    // Seen at once: a second change before the next drawing of the screen starts from this one.
    now.current.doc = after;
    setDoc(after);
    painting.note({ key, before, after, apply: (from, to) => setDoc((d) => steppedBack(d, from as Doc, to as Doc)) });
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
  };
  const listCalled = (id: string) => (id === SKIN ? listFor(doc, SKIN) : doc.lists.find((l) => l.id === id));
  const colourActions: ColourActions = {
    pick: (axis, id) => setCharacter((c) => withColour(c, axis, id)),
    add: (axis, by) => {
      const list = listFor(doc, axis), id = crypto.randomUUID(), colour = { id, name: newColourName(list.colours, axis === SKIN ? COPY.newTone : COPY.newColour), colour: colourOf(doc, character, axis).colour };
      changeColours((d) => { const next = withColours(d, list.id, (all) => [...all, colour]); return { ...next, character: withColour(next.character, axis, id) }; });
      setEditing({ listId: list.id, colourId: id, by, visit: crypto.randomUUID() });
    },
    edit: (listId, colourId, by) => setEditing({ listId, colourId, by, visit: crypto.randomUUID() }),
  };
  const colourPick = (axis: string, title = axisName(doc, axis), beside?: ReactNode) => <ColourPick key={axis} doc={doc} character={character} axis={axis} title={title} actions={colourActions}>{beside}</ColourPick>;
  /** What is being painted has these choices of colour, beside its skin. */
  const partAxes = axesOf(doc, part).filter((a) => a !== SKIN);
  const stripAxis = axisOf(doc, layer);

  // ----- files -----
  const pictures = () => Object.fromEntries(pictureKeys(doc).filter((k) => painting.has(k)).map((k) => [k, painting.layer(k).canvas.toDataURL("image/png")]));
  const saveKit = () => download(new Blob([JSON.stringify({ kit: FORMAT, size: doc.width, doc, pictures: pictures() } satisfies KitFile)], { type: "application/json" }), `${fileName(doc.name || COPY.unnamedKit)}.kit.json`);
  const openKitFile = async (file: File | undefined) => {
    if (!file) return;
    const kit = readKitFile(await file.text());
    if (kit === "newer") { await ask.tell(COPY.newerKit); return; }
    if (!kit) { await ask.tell(COPY.notAKit); return; }
    if (!kit.doc.name) kit.doc.name = nameFromFile(file.name);
    await addKit(kit);
  };
  const openStarter = async () => {
    const kit = await readStarterKit();
    if (kit) await addKit(kit); else await ask.tell(COPY.readyMadeFailed);
  };
  /** Kept beside the kits already here, and opened: an import never takes the place of anything. */
  const addKit = async (kit: KitFile) => {
    const entry = await keepKitFile(kit);
    setKits((list) => [...list, entry]);
    await switchKit(entry.id);
    setCreating(undefined);
  };
  const savePicture = () => main.current?.toBlob((b) => b && download(b, `${fileName(character.name?.trim() || `character-${tone.name}`)}.png`), "image/png");
  const saveGrey = async () => target && option && download(await pngOf(painting.layer(target).baked(levels)), `${fileName(part.name)}-${fileName(option.name)}-${fileName(layer.name)}.png`);

  const [exporting, setExporting] = useState(false);
  const exportTo = async (to: keyof typeof COPY.exports) => {
    if (exporting) return;
    // PNGs in every colour can be a great many: how many, before any is made.
    const plan = to === "png" ? planPngs(doc, painting) : to === "renpy" ? planRenpy(doc, painting) : undefined;
    if (plan && !(await ask.agree(COPY.pictureCount(COPY.exports[to], plan.pictures.size), COPY.exportKit))) return;
    setExporting(true);
    // A moment for the header to say so: a big kit keeps the page busy.
    await new Promise((r) => setTimeout(r, 30));
    try {
      if (plan) await make(doc, painting, plan);
      else await { godot: exportForGodot, picrew: exportPicrew, psd: exportPsd }[to as "godot" | "picrew" | "psd"](doc, painting);
    } catch (e) {
      console.error(e);
      await ask.tell(COPY.exportFailed);
    } finally {
      setExporting(false);
    }
  };

  // ----- characters kept in Build -----
  const keepCharacter = async () => {
    const name = character.name?.trim() || (await ask.name(COPY.nameCharacter, COPY.character(doc.saved.length + 1)));
    if (name) setDoc((d) => ({ ...d, saved: [...d.saved, { ...d.character, id: crypto.randomUUID(), name }] }));
  };

  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => (
    <label className="row">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} />
      <span className="num">{shown}</span>
    </label>
  );
  const W = doc.width, H = doc.height;
  /** A small picture of the whole canvas, this wide, in the canvas's own shape. */
  const tall = (wide: number) => Math.max(1, Math.round((wide * H) / W));
  return (
    <div className={`app ${mode}${mode === "draw" && !tonesOpen ? " narrow" : ""}`} style={{ "--ar": `${W} / ${H}`, "--arn": W / H } as CSSProperties}>
      <header className="top">
        <strong>{COPY.app}</strong>
        <div className="pill">
          <button className="small" aria-pressed={mode === "draw"} onClick={() => setMode("draw")}>{COPY.draw}</button>
          <button className="small" aria-pressed={mode === "build"} onClick={() => setMode("build")}>{COPY.build}</button>
        </div>
        <KitMenu
          space={room} pictures={kitPictures} kits={kits} currentId={kitId.current} name={doc.name} open={menu === "kits"} setOpen={(open) => setMenu(open ? "kits" : undefined)}
          openKit={(id) => void switchKit(id)} renameKit={(k) => void renameKit(k)} duplicateKit={(k) => void duplicateKit(k)} downloadKit={(k) => void downloadKit(k)} deleteKit={(k) => void deleteKit(k)}
          newKit={() => setCreating("new")} openFile={() => kitPicker.current?.click()}
        />
        <button className="small quiet num" title={COPY.canvasSizeTitle(W, H)} aria-label={COPY.canvasSizeTitle(W, H)} onClick={() => setSizing(true)}>{COPY.canvasSizeIs(W, H)}</button>
        <span className="status">{!ready ? COPY.opening : exporting ? COPY.exporting : saving ? COPY.saving : COPY.saved}</span>
        <span className="gap" />
        <span className="credit">
          {COPY.madeBy} <a href="https://github.com/sf-pear" target="_blank" rel="noreferrer">Sabrina Pereira</a> {COPY.at} <a href="https://tinydevhouse.com" target="_blank" rel="noreferrer">Tiny Dev House</a>
        </span>
        <HeaderMenu label={COPY.importKitArt} title={COPY.importInto} open={menu === "import"} setOpen={(open) => setMenu(open ? "import" : undefined)}>
          <div className="heading">{COPY.importInto}</div>
          <MenuItem label={COPY.importImagesOpen} close={closeMenu} act={() => imagesPicker.current?.click()} />
          <MenuItem label={COPY.importFolderOpen} close={closeMenu} act={() => folderPicker.current?.click()} />
        </HeaderMenu>
        <HeaderMenu label={COPY.exportKit} title={COPY.exportFor} disabled={exporting} open={menu === "export"} setOpen={(open) => setMenu(open ? "export" : undefined)}>
          <div className="heading">{COPY.exportFor}</div>
          {(["godot", "renpy", "picrew", "psd", "png"] as const).map((to) => <MenuItem key={to} label={COPY.exports[to]} about={COPY.exportsAbout[to]} close={closeMenu} act={() => void exportTo(to)} />)}
          <hr />
          <MenuItem label={COPY.kitFile} about={COPY.kitFileAbout} close={closeMenu} act={saveKit} />
        </HeaderMenu>
        <input ref={kitPicker} type="file" accept=".json,application/json" hidden onChange={(e) => { void openKitFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={imagesPicker} type="file" accept="image/*" multiple hidden onChange={(e) => { const files = pickedFiles(e.target.files ?? []); e.target.value = ""; void openImages(files); }} />
        <input ref={folderPicker} type="file" multiple hidden {...{ webkitdirectory: "" }} onChange={(e) => { const files = pickedFiles(e.target.files ?? []); e.target.value = ""; void openImages(files); }} />
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void bringIn(e.target.files?.[0]); e.target.value = ""; }} />
      </header>

      {mode === "draw" && (
        <aside className="tools">
          <div className="toolrow">
            <button className="square" disabled={keeps} title={`${COPY.brush} (B)`} aria-label={COPY.brush} aria-pressed={tool.use === "paint"} onClick={() => choose("paint")}><BrushIcon /></button>
            <button className="square" title={`${COPY.eraser} (E)`} aria-label={COPY.eraser} aria-pressed={tool.use === "erase"} onClick={() => choose("erase")}><EraserIcon /></button>
            <button className="square" disabled={keeps} title={COPY.altFor(COPY.dodge, "O", COPY.burn)} aria-label={COPY.dodge} aria-pressed={tool.use === "dodge"} onClick={() => choose("dodge")}><DodgeIcon /></button>
            <button className="square" disabled={keeps} title={COPY.altFor(COPY.burn, "Shift+O", COPY.dodge)} aria-label={COPY.burn} aria-pressed={tool.use === "burn"} onClick={() => choose("burn")}><BurnIcon /></button>
            <button className="square" disabled={keeps} title={`${COPY.liquify} (W)`} aria-label={COPY.liquify} aria-pressed={tool.use === "push"} onClick={() => choose("push")}><LiquifyIcon /></button>
            <button className="square" title={COPY.undo} aria-label={COPY.undo} disabled={!steps.undo} onClick={undo}><UndoIcon /></button>
            <button className="square" title={COPY.redo} aria-label={COPY.redo} disabled={!steps.redo} onClick={redo}><RedoIcon /></button>
            <button className="square" title={`${COPY.mirror} (M)`} aria-label={COPY.mirror} aria-pressed={mirror} onClick={() => setMirror(!mirror)}><MirrorIcon /></button>
            <button className="square" title={`${COPY.lasso} (L)`} aria-label={COPY.lasso} aria-pressed={lasso} onClick={() => choose("lasso")}><LassoIcon /></button>
          </div>
          <div className="pill wide" role="group" aria-label={COPY.showAs}>
            <button className="small" aria-pressed={!greyView} onClick={() => setGreyView(false)}>{COPY.inColour}</button>
            <button className="small" aria-pressed={greyView} onClick={() => setGreyView(true)}>{COPY.inGrey}</button>
          </div>
          {keeps ? <div className="group">
            <p className="about">{COPY.keptAbout}</p>
            <LayerBlend layer={layer} change={(patch) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, layers: p.layers.map((l) => (l.id === layer.id ? { ...l, ...patch } : l)) })) }))} />
          </div> : <div className="group">
            <div className="heading"><span>{COPY.shade}</span><span className="status plain">{shadeName}</span><button className="bare" title={COPY.materialsOpen} aria-label={COPY.materialsOpen} onClick={() => openMaterials(layer.material)}><SlidersIcon /></button></div>
            <div className="shades" style={{ gridTemplateColumns: `repeat(${shades.length}, 1fr)` }}>
              {shades.map((sh) => {
                const g = Math.round(sh.at * 255), label = sh.name ? shadeWord(sh.name) : COPY.shadeAt(Math.round(sh.at * 100));
                return <button key={g} className={`swatch${sh.name ? " named" : ""}`} style={{ background: rampCss(ramp, g) }} aria-pressed={!shadeless && Math.abs(tool.shade - g) < 6} aria-label={label} title={label} onClick={() => setTool({ ...tool, shade: g, use: toPaint(tool.use) })} />;
              })}
            </div>
            <div className="ramp" style={{ background: rampGradient(ramp) }} onPointerDown={pickShade} onPointerMove={pickShade}>
              <div className="mark" style={{ left: `${(tool.shade / 255) * 100}%`, background: rampCss(ramp, tool.shade) }} />
            </div>
            <div className="ends"><span>{COPY.shadow}</span><span>{COPY.highlight}</span></div>
          </div>}
          <div className="group">
            <div className="heading">
              <span>{COPY.brush}</span>
              {tool.use === "paint" && (
                <select className="tip" aria-label={COPY.brushKind} value={tool.tip} onChange={(e) => chooseTip(e.target.value as TipId)}>
                  {(Object.keys(TIPS) as TipId[]).map((id) => <option key={id} value={id}>{COPY.brushKinds[id]}</option>)}
                </select>
              )}
            </div>
            {slider(COPY.size, tool.size, 1, 300, (size) => setTool({ ...tool, size }), `${tool.size}`)}
            {tool.use !== "paint" && slider(COPY.soft, Math.round(tool.soft * 100), 0, 100, (v) => setTool({ ...tool, soft: v / 100 }), `${Math.round(tool.soft * 100)}%`)}
            {slider(COPY.strength, Math.round(strength * 100), 5, 100, (v) => setTool({ ...tool, [strengthOf(tool.use)]: v / 100 }), `${Math.round(strength * 100)}%`)}
          </div>
          <div className="group end">
            <div className="heading"><span>{COPY.wearing}</span><button className="bare" title={COPY.layerOrder} aria-label={COPY.layerOrder} onClick={() => setOrdering(true)}><LayersIcon /></button></div>
            <div className="wearing">
              {doc.parts.filter((p) => wornOf(character, p).length).map((p) => (
                <div className="cat" key={p.id}>
                  <button className="small" aria-pressed={p.id === part.id} onClick={() => choosePart(p)} onContextMenu={(e) => openCtx(e, "part", () => choosePart(p))}>
                    <span className="kind">{p.name}</span><span className="on">{wornOf(character, p).map((o) => o.name).join(", ")}</span>
                  </button>
                  <button className="bare" aria-pressed={hidden.has(p.id)} title={hidden.has(p.id) ? COPY.showPart(p.name) : COPY.hidePart(p.name)} aria-label={hidden.has(p.id) ? COPY.showPart(p.name) : COPY.hidePart(p.name)} onClick={() => setHidden((h) => { const n = new Set(h); if (!n.delete(p.id)) n.add(p.id); return n; })}>
                    {hidden.has(p.id) ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              ))}
            </div>
            <div className="heading">{[part.name, option?.name, part.layers.length > 1 ? layer.name : undefined].filter(Boolean).join(" · ")}</div>
            <canvas ref={grey} className="grey" width={CELL} height={tall(CELL)} />
            <button className="small" disabled={!target || keeps} aria-pressed={levelsOpen} onClick={() => (levelsOpen ? setLevelsOpen(false) : openLevels())}>{COPY.levelsOpen}</button>
            <div className="pair">
              <button className="small" disabled={!target} title={keeps ? COPY.openKeptAbout : COPY.openPictureAbout} onClick={() => picker.current?.click()}>{COPY.importIt}</button>
              <button className="small" disabled={!target} title={keeps ? COPY.exportKeptAbout : COPY.exportAbout} onClick={() => void saveGrey()}>{COPY.exportIt}</button>
            </div>
          </div>
        </aside>
      )}

      <main className="middle">
        <div className="stage" ref={stage} onPointerDownCapture={stageDown} onPointerMoveCapture={stageMove} onPointerUpCapture={stageUp} onPointerCancelCapture={stageUp}>
          <div className="sheet" style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.z})` }}>
          {mode === "draw" && trace?.visible && trace.placement === "behind" && <TraceStageImage trace={trace} width={W} height={H} />}
          <canvas
            ref={main}
            className={`painting${moving ? " moving" : ""}`}
            width={W}
            height={H}
            onPointerDown={(e) => { down(e); followRing(e); }}
            onPointerMove={(e) => { move(e); followRing(e); }}
            onPointerUp={(e) => { up(e); followRing(e); }}
            onPointerCancel={(e) => { up(e); followRing(e); }}
            onPointerLeave={followRing}
            // A mouse's right button opens the menu. A finger or pen held still is drawing, never a menu.
            onContextMenu={(e) => { const by = (e.nativeEvent as PointerEvent).pointerType; if (mode === "draw" && by !== "touch" && by !== "pen") openCtx(e, "canvas"); else e.preventDefault(); }}
          />
          {mode === "draw" && trace?.visible && trace.placement === "above" && <TraceStageImage trace={trace} width={W} height={H} />}
          {mode === "draw" && trace?.visible && traceMove && <TraceMover trace={trace} width={W} change={patchTrace} />}
          {mode === "draw" && loop && (
            <svg className="lassoloop" viewBox={`0 0 ${doc.width} ${doc.height}`} preserveAspectRatio="none" aria-hidden="true">
              <polygon points={loop.map(([x, y]) => `${x},${y}`).join(" ")} className="under" />
              <polygon points={loop.map(([x, y]) => `${x},${y}`).join(" ")} />
            </svg>
          )}
          {mode === "draw" && [0, ...(mirror ? [1] : [])].map((i) => <div key={i} className="brushring" style={{ "--z": zoom.z } as CSSProperties} ref={(el) => { rings.current[i] = el; }} />)}
          {mode === "draw" && mirror && <div className="mirrorline" style={{ left: `${mirrorAt * 100}%` }} />}
          {mode === "draw" && doc.guide?.on && <GuideLines guide={doc.guide} width={W} height={H} z={zoom.z} move={guideMove} change={setGuide} />}
          </div>
          {mode === "draw" && <button className="square onstage second" title={`${COPY.guide} (G)`} aria-label={COPY.guide} aria-pressed={!!doc.guide?.on} aria-expanded={guideOpen} onClick={() => { setLevelsOpen(false); setGuideOpen(!guideOpen); }}><RulerIcon /></button>}
          {mode === "draw" && levelsOpen && !keeps && target && greys && (
            <div className="guidepanel">
              <div className="heading"><span>{COPY.levels}</span><button className="small" onClick={() => setLevelsOpen(false)}>{COPY.done}</button></div>
              <span className="status">{[part.name, option?.name, part.layers.length > 1 ? layer.name : undefined].filter(Boolean).join(" · ")}</span>
              <LevelsPanel levels={levels} greys={greys} base={material.base} set={(l: Levels | undefined) => setDoc((d) => withLevels(d, target, l))} />
            </div>
          )}
          {mode === "draw" && guideOpen && (
            <div className="guidepanel">
              <div className="heading"><span>{COPY.guide}</span><button className="small" onClick={closeGuide}>{COPY.done}</button></div>
              <div className="heading">{COPY.faceGuide}</div>
              <GuidePicker
                guide={doc.guide} presets={presets} favourite={favourite} setFavourite={setFavourite}
                off={() => { setGuideMove(false); setDoc((d) => ({ ...d, guide: { style: "stylised", ...d.guide, on: false } })); }}
                pickStyle={guideStyle} pickPreset={usePreset} deletePreset={(p) => void deletePreset(p)} save={() => void savePreset()}
              />
              {doc.guide?.on && (
                <>
                  <div className="pair">
                    <button className="small" aria-pressed={guideMove} onClick={() => { setTraceMove(false); setGuideMove(!guideMove); }}>{COPY.guideMove}</button>
                    <button className="small" onClick={() => { const p = presets.find((x) => x.id === doc.guide?.preset); if (p) usePreset(p); else guideStyle(doc.guide!.style); }}>{COPY.guideReset}</button>
                  </div>
                </>
              )}
              <div className="heading">
                <span>{COPY.trace}</span>
                {trace && <button className="small" role="switch" aria-checked={trace.visible} aria-pressed={trace.visible} onClick={() => patchTrace({ visible: !trace.visible })}>{COPY.traceShow}</button>}
              </div>
              {trace && (
                <>
                  <div className="status tracename">{trace.label}</div>
                  <div className="pill wide" role="group" aria-label={COPY.tracePlacement}>
                    {(["behind", "above"] as const).map((where) => <button key={where} className="small" aria-pressed={trace.placement === where} onClick={() => patchTrace({ placement: where })}>{COPY.tracePlacements[where]}</button>)}
                  </div>
                  {slider(COPY.traceOpacity, Math.round(trace.opacity * 100), MIN_TRACE_OPACITY * 100, MAX_TRACE_OPACITY * 100, (v) => patchTrace({ opacity: v / 100 }), `${Math.round(trace.opacity * 100)}%`)}
                  {slider(COPY.traceSize, Math.round(trace.scale * 100), MIN_TRACE_SCALE * 100, MAX_TRACE_SCALE * 100, (v) => patchTrace({ scale: v / 100 }), `${Math.round(trace.scale * 100)}%`)}
                  <div className="pair">
                    <button className="small" aria-pressed={traceMove} onClick={() => { setGuideMove(false); setTraceMove(!traceMove); }}>{COPY.traceMove}</button>
                    <button className="small" disabled={trace.x === 0 && trace.y === 0 && trace.scale === 1} onClick={() => patchTrace({ x: 0, y: 0, scale: 1 })}>{COPY.guideReset}</button>
                  </div>
                </>
              )}
              <div className="pair">
                <button className="small" onClick={() => tracePicker.current?.click()}>{trace ? COPY.traceChange : COPY.traceFile}</button>
                {trace ? <button className="small" onClick={() => { setTrace(undefined); setTraceMove(false); }}>{COPY.traceRemove}</button> : <span />}
              </div>
              <input ref={tracePicker} type="file" accept="image/*" hidden onChange={(e) => { void openTrace(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          )}
          {mode === "draw" && <button className="square onstage" title={COPY.random} aria-label={COPY.random} onClick={() => setDoc({ ...doc, character: { ...randomCharacter(doc), toneId: character.toneId, name: character.name } })}><DiceIcon /></button>}
          <div className="zoombar onstage">
            <button className="square" title={COPY.move} aria-label={COPY.move} aria-pressed={moving} onClick={() => choose("move")}><MoveIcon /></button>
            <button className="square" title={COPY.zoomOut} aria-label={COPY.zoomOut} disabled={zoom.z <= 1} onClick={() => zoomTo(zoom.z / 1.5)}>−</button>
            <input type="range" aria-label={COPY.zoom} min={100} max={MAX_ZOOM * 100} value={Math.round(zoom.z * 100)} onChange={(e) => zoomTo(Number(e.target.value) / 100)} />
            <button className="square" title={COPY.zoomIn} aria-label={COPY.zoomIn} disabled={zoom.z >= MAX_ZOOM} onClick={() => zoomTo(zoom.z * 1.5)}>+</button>
            <span className="num">{Math.round(zoom.z * 100)}%</span>
            <button className="square" title={COPY.fit(Math.round(zoom.z * 100))} aria-label={COPY.fit(Math.round(zoom.z * 100))} disabled={zoom.z === 1} onClick={() => setZoom(NO_ZOOM)}><FitIcon /></button>
          </div>
          {mode === "draw" && traceMove && trace && !guideOpen && <div className="hint live">{COPY.traceMoving} <button className="small" onClick={() => setTraceMove(false)}>{COPY.done}</button></div>}
          {mode === "draw" && lasso && loop && !looping.current && (
            <div className="hint live">
              <select className="small" aria-label={COPY.lassoMoveTo} value="" onChange={(e) => moveLoop(e.target.value)}>
                <option value="" disabled>{COPY.lassoMoveTo}</option>
                {elsewhere.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
              </select>
              <button className="small" onClick={() => setLoop(null)}>{COPY.cancel}</button>
            </div>
          )}
          {mode === "draw" && guideMove && !guideOpen && <div className="hint live">{COPY.guideMoving} <button className="small" onClick={() => setGuideMove(false)}>{COPY.done}</button></div>}
          {mode === "draw" && !target && <div className="hint">{COPY.nothingToDraw(part.name)}</div>}
        </div>

        {mode === "draw" && (
          <div className={dockOpen ? "dock" : "dock folded"}>
            {dockOpen && <div className="cats">
              {groupsOf(doc.parts).map((g) => {
                const list = g.parts.map((p) => (
                  <button key={p.id} className="small" aria-pressed={p.id === part.id} onClick={() => choosePart(p)} onContextMenu={(e) => openCtx(e, "part", () => choosePart(p))}><span>{p.name}</span><span className="count">{p.options.length}</span></button>
                ));
                const name = g.name;
                if (name === undefined) return list;
                const open = openGroups.has(name);
                return (
                  <div className="catgroup" role="group" aria-label={name} key={`group:${name}`}>
                    <button className="small" aria-expanded={open} aria-pressed={!open && g.parts.includes(part)} onClick={() => { setOpenGroups(flipped(openGroups, name)); if (!open && !g.parts.includes(part)) choosePart(g.parts[0]!); }}><span>{name}</span>{open ? <ChevronUpIcon /> : <ChevronDownIcon />}</button>
                    {open && <div className="catlist">{list}</div>}
                  </div>
                );
              })}
              <button className="small add" onClick={() => setAdding(true)}>{COPY.addPart}</button>
            </div>}
            <div className="dockmain">
            <div className="tabs">
              <span className="heading">{dockOpen ? part.name : [part.name, option?.name].filter(Boolean).join(" · ")}</span>
              <span className="gap" />
              {part.layers.length > 1 && (
                <div className="pill" role="group" aria-label={COPY.drawingOn}>
                  {part.layers.map((l) => (
                    <button key={l.id} className="small" aria-pressed={l.id === layer.id} onClick={() => chooseLayer(l)}>{l.name}</button>
                  ))}
                </div>
              )}
              <button className="bare" title={COPY.partSettings(part.name)} aria-label={COPY.partSettings(part.name)} onClick={() => setSettings(true)}><GearIcon /></button>
              <button className="bare" title={dockOpen ? COPY.foldDock : COPY.unfoldDock} aria-label={dockOpen ? COPY.foldDock : COPY.unfoldDock} aria-expanded={dockOpen} onClick={() => setDockOpen(!dockOpen)}>{dockOpen ? <ChevronDownIcon /> : <ChevronUpIcon />}</button>
            </div>
            {dockOpen && <div className="optionsrow">
            <div className="options">
              {part.canBeEmpty && !part.many && (
                <button className="option" aria-pressed={!option} onClick={() => setCharacter((c) => withPick(c, part.id, null))}>
                  <span className="empty" /><span>{COPY.none}</span>
                </button>
              )}
              {part.options.map((o) => (
                <button key={o.id} className={`option${o.id === option?.id ? " drawing" : ""}`} aria-pressed={worn.some((w) => w.id === o.id)} onClick={() => tapOption(o)} onContextMenu={(e) => openCtx(e, "option", () => chooseOption(o))}>
                  <canvas width={THUMB} height={THUMB} ref={small(`option:${o.id}`)} /><span>{o.name}</span>
                  {reference?.optionId === o.id && <span className="reftag">{COPY.reference}</span>}
                </button>
              ))}
              <button className="option add" onClick={() => (part.options.some((o) => cropOf(part, o)) ? setStarting(true) : addOption())}><span className="empty">+</span><span>{COPY.newOne(oneOf(part))}</span></button>
            </div>
              <div className="stackv">
                <button className="small" disabled={!option} aria-pressed={!!option && reference?.optionId === option.id} title={option && (reference?.optionId === option.id ? COPY.stopGuide(option.name) : COPY.useAsGuideAbout(option.name))} onClick={() => option && setReference(reference?.optionId === option.id ? undefined : { partId: part.id, optionId: option.id })}>{COPY.useAsGuide}</button>
                <button className="small" disabled={!option} title={option && COPY.renameIt(option.name)} onClick={() => void renameOption()}>{COPY.rename}</button>
                <button className="small" disabled={!target} onClick={() => void clearLayer()}>{COPY.clearShort}</button>
                <button className="small" disabled={!option || part.options.length < 2} title={option && COPY.deleteIt(option.name)} onClick={() => void deleteOption()}>{COPY.remove}</button>
              </div>
            </div>}
            </div>
          </div>
        )}
      </main>

      {mode === "draw" ? (
        <aside className={tonesOpen ? "side" : "side strip"}>
          {tonesOpen ? (
            <div className="heading">
              <span>{COPY.colours}</span>
              <button className="square" title={COPY.hideTones} aria-label={COPY.hideTones} aria-expanded onClick={() => setTonesOpen(false)}><FoldAwayIcon /></button>
            </div>
          ) : (
            <>
              <button className="square" title={COPY.showTones} aria-label={COPY.showTones} aria-expanded={false} onClick={() => setTonesOpen(true)}><FoldOutIcon /></button>
              {[...(stripAxis && stripAxis !== SKIN ? [stripAxis] : []), SKIN].map((a, i) => {
                const list = listFor(doc, a), on = colourOf(doc, character, a).id;
                return (
                  <Fragment key={a}>
                    {i > 0 && <span className="rule" />}
                    {/* A tap picks; a tap on the one worn opens it. */}
                    {list.colours.map((c) => <button key={c.id} className="dot" style={{ background: c.colour }} title={c.name} aria-label={c.name} aria-pressed={c.id === on} onClick={(e) => (c.id === on ? colourActions.edit(list.id, c.id, e.currentTarget.getBoundingClientRect()) : colourActions.pick(a, c.id))} />)}
                    <button className="dot plus" title={a === SKIN ? COPY.addTone : COPY.addColour} aria-label={a === SKIN ? COPY.addTone : COPY.addColour} onClick={(e) => colourActions.add(a, e.currentTarget.getBoundingClientRect())}>+</button>
                  </Fragment>
                );
              })}
              <button className="square" title={COPY.openCompare} aria-label={COPY.openCompare} onClick={openCompare}><GridIcon /></button>
            </>
          )}
          {tonesOpen && (
            <>
          {partAxes.map((a) => colourPick(a, undefined, a === "brows" || a === "beard" ? <button className="small" aria-pressed={!character[a]} onClick={() => setCharacter((c) => ({ ...c, [a]: undefined }))}>{COPY.matchHair}</button> : undefined))}
          <div className="heading">{COPY.tones}</div>
          <div className="tonecards">
            {doc.tones.map((t) => (
              <div className="tonecard" key={t.id}>
                <button className="option" aria-pressed={t.id === tone.id} onClick={() => setCharacter((c) => ({ ...c, toneId: t.id }))} onContextMenu={(e) => openCtx(e, "tone", () => setCharacter((c) => ({ ...c, toneId: t.id })))}>
                  <canvas width={CELL} height={tall(CELL)} ref={small(`tone:${t.id}`)} /><span>{t.name}</span>
                </button>
                <button className="dot" style={{ background: t.colour }} title={COPY.editColour(t.name)} aria-label={COPY.editColour(t.name)} onClick={(e) => colourActions.edit(SKIN, t.id, e.currentTarget.getBoundingClientRect())} />
              </div>
            ))}
            <button className="option add" onClick={(e) => colourActions.add(SKIN, e.currentTarget.getBoundingClientRect())}><span className="empty">+</span><span>{COPY.addTone}</span></button>
          </div>
          <button className="small withicon" disabled={doc.tones.length < 2} onClick={() => setDeleting({ listId: SKIN, colourId: tone.id })}><TrashIcon /><span>{COPY.deleteTone(tone.name)}</span></button>
            </>
          )}
          {tonesOpen && <button className="withicon" onClick={openCompare}><GridIcon /><span>{COPY.openCompare}</span></button>}
        </aside>
      ) : (
        <aside className="side">
          <div className="pair">
            <button onClick={() => setDoc({ ...doc, character: randomCharacter(doc) })}>{COPY.random}</button>
            <button onClick={savePicture}>{COPY.savePicture}</button>
          </div>
          <label className="row two">
            <span>{COPY.name}</span>
            <input type="text" value={character.name ?? ""} placeholder={COPY.unnamed} onChange={(e) => setCharacter((c) => ({ ...c, name: e.target.value || undefined }))} />
          </label>
          {colourPick(SKIN)}
          {colourPick("hair")}
          {colourPick("eyes")}
          {(["brows", "beard"] as const).filter((a) => axesOf(doc).includes(a)).map((a) => colourPick(a, undefined, <button className="small" aria-pressed={!character[a]} onClick={() => setCharacter((c) => ({ ...c, [a]: undefined }))}>{COPY.matchHair}</button>))}

          {groupsOf(doc.parts).map((g) => {
            const list = g.parts.map((p) => (
            <div className="group" key={p.id}>
              <div className="heading">{p.name}</div>
              {p.layers.filter((l) => !l.mask && hasOwnColour(doc, l)).map((l, _, own) => colourPick(l.id, own.length > 1 ? l.name : COPY.colour))}
              {p.fades && slider(COPY.partStrength, Math.round((character.fades?.[p.id] ?? 1) * 100), 0, 100, (v) => setCharacter((c) => ({ ...c, fades: { ...c.fades, [p.id]: v / 100 } })), `${Math.round((character.fades?.[p.id] ?? 1) * 100)}%`)}
              <div className="tiles">
                {p.canBeEmpty && !p.many && (
                  <button className="option" aria-pressed={!pickOf(character, p)} onClick={() => setCharacter((c) => withPick(c, p.id, null))}>
                    <span className="empty" /><span>{COPY.none}</span>
                  </button>
                )}
                {p.options.map((o) => (
                  <button key={o.id} className="option" aria-pressed={wornOf(character, p).some((w) => w.id === o.id)} onClick={() => setCharacter((c) => (p.many ? toggled(c, p, o.id) : withPick(c, p.id, o.id)))}>
                    <canvas width={THUMB} height={THUMB} ref={small(`build:${o.id}`)} /><span>{o.name}</span>
                  </button>
                ))}
              </div>
            </div>
            ));
            const name = g.name;
            if (name === undefined) return list;
            const open = !foldedGroups.has(name);
            return (
              <div className="buildgroup" role="group" aria-label={name} key={`group:${name}`}>
                <button className="small" aria-expanded={open} onClick={() => setFoldedGroups(flipped(foldedGroups, name))}><span>{name}</span>{open ? <ChevronUpIcon /> : <ChevronDownIcon />}</button>
                {open && list}
              </div>
            );
          })}

          <div className="group">
            <div className="heading">
              <span>{COPY.characters}</span>
              <button className="small" onClick={() => void keepCharacter()}>{COPY.keepCharacter}</button>
            </div>
            {doc.saved.map((s) => (
              <div className="kept" key={s.id}>
                <button className="small" onClick={() => setDoc({ ...doc, character: (({ id: _id, ...c }) => c)(s) })}>{s.name}</button>
                <button className="small" aria-label={COPY.deleteCharacter(s.name)} title={COPY.deleteCharacter(s.name)} onClick={() => void ask.confirm(COPY.askDelete(s.name), COPY.remove).then((yes) => yes && setDoc((d) => ({ ...d, saved: d.saved.filter((x) => x.id !== s.id) })))}>×</button>
              </div>
            ))}
          </div>
        </aside>
      )}

      {comparing && (
        <Compare
          doc={doc}
          columns={columns}
          view={view}
          setView={setView}
          setCompare={(compare) => { setDoc({ ...doc, compare }); setView(focusOn(doc, compare)); }}
          wear={(c) => setDoc({ ...doc, character: c })}
          small={small}
          ratio={W / H}
          focus={() => setView(focusOn(doc, doc.compare))}
          close={() => setComparing(false)}
        />
      )}
      {incoming && <ImportImages doc={incoming.doc} files={incoming.files} drawn={(key) => painting.has(key)} filled={filled} ask={ask} done={importImages} close={() => setIncoming(undefined)} />}
      {dropping && <div className="veil dropping">{COPY.importDrop}</div>}
      {tuning && (
        <Materials
          doc={doc} setDoc={setDoc} id={tuning} choose={setTuning} ask={ask} small={small} ratio={W / H}
          lineup={lineup} setLineup={setLineup} zoomed={tuneClose} setZoomed={setTuneClose} close={() => setTuning(undefined)}
        />
      )}
      {starting && (
        <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) setStarting(false); }}>
          <div className="window" role="dialog" aria-label={COPY.startFrom}>
            <div className="heading"><span>{COPY.startFrom}</span><button className="small" onClick={() => setStarting(false)}>{COPY.cancel}</button></div>
            <button onClick={() => addOption()}>{COPY.blank}</button>
            {part.options.filter((o) => cropOf(part, o)).map((o) => <button key={o.id} onClick={() => addOption(o)}>{COPY.copyOf(o.name)}</button>)}
          </div>
        </div>
      )}
      {creating && <NewKit first={creating === "first"} create={(d) => void createKit(d)} readyMade={() => void openStarter()} importKit={() => kitPicker.current?.click()} close={() => setCreating(undefined)} />}
      {sizing && <CanvasSize doc={doc} resize={resizeCanvas} close={() => setSizing(false)} />}
      {adding && <NewPart doc={doc} add={addPart} close={() => setAdding(false)} />}
      {ctx && <ContextMenu x={ctx.x} y={ctx.y} rows={ctxRows()} close={closeCtx} />}
      {editing && listCalled(editing.listId) && <ColourEditor key={editing.visit} list={listCalled(editing.listId)!} editing={editing} change={changeColours} remove={() => { setDeleting(editing); setEditing(undefined); }} close={() => setEditing(undefined)} />}
      {deleting && listCalled(deleting.listId) && <DeleteColour doc={doc} list={listCalled(deleting.listId)!} colourId={deleting.colourId} change={changeColours} close={() => setDeleting(undefined)} />}
      {settings && <PartSettings doc={doc} part={part} setDoc={setDoc} changeColours={changeColours} keepLayer={(l, keep) => void keepLayer(l, keep)} forget={forget} confirm={(text) => ask.confirm(text, COPY.remove)} openMaterials={openMaterials} openOrder={() => { setSettings(false); setOrdering(true); }} close={() => setSettings(false)} />}
      {ordering && <LayerOrder doc={doc} setDoc={setDoc} partId={part.id} close={() => setOrdering(false)} />}
      {!ready && <div className="veil clear" />}
      {askWindow}
    </div>
  );
}
