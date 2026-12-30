import { TIPS, brushFor, myPaint, softOfTip, widthOf, type TipId } from "./brushes";
import { BrushPicker } from "./BrushPicker";
import { autoEyeOpening, autoLipMask } from "./paint/auto-mask";
import type { MyPaint } from "./paint/mypaint";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { GREY, baseAt, blendOf, hexRgb, isKept, rampCss } from "./paint/ramp";
import { MAX_STEPS, Painting } from "./paint/painting";
import { pngOf, type Brush } from "./paint/surface";
import { greysOf, levelsTable, unlevelled, type Levels } from "./paint/levels";
import { LevelsPanel } from "./LevelsPanel";
import { Beside } from "./Beside";
import { People } from "./People";
import { around, castOf, crowd, rolled, wearing, withGuest, withKept, withNewPerson, withPerson } from "./people";
import { ImportImages, type Import } from "./ImportImages";
import { droppedFiles, pickedFiles, type Incoming } from "./import-names";
import { createToneMapper, type Crop } from "./paint/tone-map";
import { read, remove, write } from "./store";
import { dropKept, keep, readKept } from "./kept";
import {
  DEFAULT_BUILD_BAND, FORMAT, MAX_BUILD, MIN_BUILD, START, clampBuild, clipOf, groupsOf, inFolder, movedFolder, renamedFolder, ungrouped, withKeptFolder, withKeptPart, withShownWith, withNewFolder, withoutPart, hasBuildWarp, hasOwnColour, isMakeupLayer, materialOf, greyOf, withKeep, greyRamp, withLevels, newPart, pickOf, pictureKey, pictureKeys,
  asDrawn, drawnOnOf, withDrawnOn, oneOf, randomCharacter, readKitFile, skinOf, stackOf, toggled, wearingOnly, withPick, wornOf,
  type Character, type Doc, type KitEntry, type KitFile, type Layer, type Option, type OwnPart, type Part,
  fadeOf, fadingLayers, buildGroups, movedInBuild, charactersOf, hasLayer, layersOf, withNewLayer, withoutOption, isOff, playerAxes, playerPicks, withSwitch,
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
import { KitPanel } from "./KitPanel";
import { ColourBar } from "./ColourDot";
import { COPY, materialName } from "./copy";
import { RampStrip, marksOf } from "./RampStrip";
import { readSampleKit } from "./sample";
import { exportForGodot } from "./export";
import { LayerBlend } from "./LayerBlend";
import { BuilderPanel } from "./BuilderPanel";
import { exportPicrew, make, planPngs, planRenpy } from "./export-images";
import { exportPsd } from "./export-psd";
import { PartSettings } from "./PartSettings";
import { NewPart } from "./NewPart";
import { ColourEditor, ColourPick, DeleteColour, axisName, type ColourActions, type Editing } from "./ColourLists";
import { menuRows, type MenuOn } from "./menus";
import { WHOLE_CHARACTER, drawnIn, folderKey, isJustThis, isWhole, justThis, showOnly, unseenOf, withEyes, withKeptEyes, withLayerEye, type Showing } from "./showing";
import { SKIN, axesOf, axisOf, canLock, colourOf, isLocked, layerRamp, listFor, lockedTo, newColourName, steppedBack, withColour, withColours, withCopy, withLayerPalette, withLock, withOwnPalette, withPicked, withoutColour, type ColourList } from "./lists";
import { download } from "./download";
import { Materials, lineupOf, type SeeOn } from "./Materials";
import { keepPencilDragging } from "./pencil";
import { DropperIcon, ExportIcon, HistoryIcon, ImportIcon, LevelsIcon, LockIcon, UnlockIcon, MaskIcon, SlidersIcon, SmudgeIcon, LassoIcon, MirrorIcon, MoreIcon, RulerIcon, ChevronDownIcon, ChevronUpIcon, ChevronRightIcon, LayersIcon, BrushIcon, BurnIcon, DodgeIcon, LiquifyIcon, DiceIcon, EraserIcon, EyeIcon, EyeOffIcon, TrashIcon, GearIcon, FitIcon, FoldAwayIcon, FoldOutIcon, GridIcon, MoveIcon, RedoIcon, UndoIcon } from "./icons";
import { WHOLE, clampView, cropOfView, type View } from "./view";
import { Crowd } from "./Crowd";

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
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 16;
/** Quick-Mask tint ramp (soft purple) shown over the character while editing a Cutout mask. */
const MASK_TINT = Uint8Array.from({ length: 256 * 4 }, (_, i) => [148, 118, 224, 255][i & 3]!);
/** The grey a layer is started with: where its material shows the picked colour itself. */
const baseShade = (doc: Doc, l: Layer) => Math.round(baseAt(materialOf(doc, l)) * 255);
/** The grey the brush starts with on a layer. Lines along the eye (eyelashes, liner) start on the darkest: the material's own colour can be as pale as the face. */
const startShade = (doc: Doc, l: Layer) => (l.snap ? Math.round(materialOf(doc, l).shades[0]!.at * 255) : baseShade(doc, l));
/** What a drag on the canvas does. */
type Use = Brush["kind"] | "lasso" | "move" | "dropper";
/** `retouch`: the strength of dodge and burn, which want far less than the brush. `push`: liquify's. */
/** `tip`: which of the brushes. */
type Tool = { use: Use; tip: TipId; size: number; soft: number; strength: number; retouch: number; push: number; shade: number };
/** Which of its strengths a tool uses. */
const strengthOf = (use: Use) => (use === "dodge" || use === "burn" ? "retouch" : use === "push" ? "push" : "strength");
/** A shade was picked: back to the brush from the tools that don't paint with one. The lasso and Move stay. */
const toPaint = (use: Use): Use => (use === "lasso" || use === "move" ? use : "paint");
/** The smallest circle shown round the pointer, in screen pixels. */
const SMALLEST_RING = 5;
/** How near Close up goes: something tiny keeps a little of the face round it. */
const CLOSEST = 4;
/** How long one frame may spend on a stroke (liquify with a big brush): the rest waits for the next. */
const WORK_MS = 6;
const START_TOOL: Tool = { use: "paint", tip: "ink", size: TIPS.ink.size, soft: softOfTip("ink"), strength: 1, retouch: 0.2, push: 1, shade: baseShade(START, START.parts[0]!.layers[0]!) };
/** Logarithmic brush-size slider (0..1000 <-> 1..300px) so 1–30px gets smooth 1px precision across the first half. */
const sizeToSlider = (size: number) => Math.round((Math.log(Math.max(1, Math.min(300, size))) / Math.log(300)) * 1000);
const sliderToSize = (v: number) => Math.max(1, Math.min(300, Math.round(300 ** (v / 1000))));

/** A kit's name from the file or address it came from. */
const nameFromFile = (path: string) => decodeURIComponent(path.split(/[\\/]/).pop() ?? "").replace(/(\.kit)?\.json$/i, "").replace(/[-_]+/g, " ").trim();
const fileName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");

const flipped = (set: ReadonlySet<string>, one: string): ReadonlySet<string> => { const next = new Set(set); if (!next.delete(one)) next.add(one); return next; };


export function App() {
  const [painting] = useState(() => new Painting(START.width, START.height));
  const [mapper] = useState(() => createToneMapper(START.width, START.height));
  const [doc, setDoc] = useState<Doc>(START);
  const [mode, setMode] = useState<Mode>("draw");
  /** The right panel: what is being drawn, or what the character wears. */
  const [sideTab, setSideTab] = useState<"kit" | "draw" | "build">("draw");
  /** Build shows everything, or only what the player can change. */
  const [forPlayer, setForPlayer] = useState(false);
  /** The colour painted with on a layer that keeps its colours. */
  const [ink, setInk] = useState("#b03a2e");
  /** Colours the drawing is shown in while drawing, by colour list: only a view, the character wears what it wore. */
  const [tool, setTool] = useState<Tool>(START_TOOL);
  const [steps, setSteps] = useState({ undo: false, redo: false });
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  /** Counts the changes to pictures, for what is worked out from their pixels. */
  const [edits, setEdits] = useState(0);
  /** Slot settings are open; `at`: for one of its layers. */
  const [settings, setSettings] = useState<false | { at?: string | undefined }>(false);
  /** Adding a slot; `folder`: to this one, or the base. */
  const [adding, setAdding] = useState<false | { folder?: string | undefined }>(false);
  /** Compare: what is drawn on many people, in place of the canvas. */
  const [comparing, setComparing] = useState(false);
  /** Who Compare shows: the same people until others are asked for. */
  const [guests, setGuests] = useState<Character[]>([]);
  /** The New kit window: `first` when nothing has been made here yet. */
  const [creating, setCreating] = useState<"first" | "new">();
  const [sizing, setSizing] = useState(false);
  /** The kits kept in this browser, and which of them is open. */
  const [kits, setKits] = useState<KitEntry[]>([]);
  const kitId = useRef("");
  /** A picture of the open kit, as it is kept in this browser. */
  const stored = (key: string) => `picture:${kitId.current}:${key}`;
  /** Which of the header's menus is open. */
  const [menu, setMenu] = useState<"kits" | "import" | "export" | "new">();
  const closeMenu = () => setMenu(undefined);
  /** The kits whose picture in the switcher is up to date; the open one's never counts as it. */
  const pictured = useRef(new Set<string>());
  /** Images on their way in, and the kit they are guessed against. */
  const [incoming, setIncoming] = useState<{ files: Incoming[]; doc: Doc }>();
  /** The Materials window: which material it is on, who its characters are but for their colour, and whether they are zoomed to it. */
  const [tuning, setTuning] = useState<string>();
  const [tuneAs, setTuneAs] = useState<Character>(doc.character);
  const [tuneClose, setTuneClose] = useState(false);
  /** What the Palettes window's pictures are seen on, and the colour changed by itself there. */
  const [tuneOn, setTuneOn] = useState<SeeOn>("options");
  const [tuneOnly, setTuneOnly] = useState<string>();
  const openMaterials = (id: string) => { setSettings(false); setTuneAs(doc.character); setTuneClose(false); setTuning(id); };
  const [ordering, setOrdering] = useState(false);
  const [askWindow, ask] = useAsk();
  /** The colour whose panel is open, and the one being deleted. */
  const [editing, setEditing] = useState<Editing>();
  const [deleting, setDeleting] = useState<{ listId: string; colourId: string }>();
  /** The drawing guide's little panel, and whether its lines are being dragged (nothing is painted meanwhile). */
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMove, setGuideMove] = useState(false);
  const closeGuide = () => setGuideOpen(false);
  /** The levels of the drawing being worked on, beside their button. */
  const levelsButton = useRef<HTMLButtonElement>(null);
  const [levelsOpen, setLevelsOpen] = useState(false);
  const openLevels = () => { setGuideOpen(false); setHistoryOpen(false); setLevelsOpen(true); };
  /** The History popover beside the History button. */
  const historyButton = useRef<HTMLButtonElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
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
  /** Draw's right panel, folded to a strip or not; in it, whether the chosen slot is open. */
  const [panelOpen, setPanelOpen] = useState(true);
  const [slotOpen, setSlotOpen] = useState(true);
  /** The headings of slots folded away, in Draw and in Build. */
  const [foldedGroups, setFoldedGroups] = useState<ReadonlySet<string>>(new Set());
  /** The canvas as the plain grey that is really painted, instead of through the colour ramps. */
  const [greyView, setGreyView] = useState(true);
  /** The picture just chosen to draw on: for a moment everything else on the canvas is faint, so it shows. */
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef(0);
  const flashLayer = () => { setFlash(true); clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setFlash(false), 900); };
  /** Of a part worn several at once: the option being drawn. */
  const [drawnId, setDrawnId] = useState<string>();

  const main = useRef<HTMLCanvasElement>(null);
  const grey = useRef<HTMLCanvasElement>(null);
  /** The small canvases: grid cells ("cell:<column>:<tone>") and option thumbnails ("option:<id>"). */
  const smalls = useRef(new Map<string, HTMLCanvasElement>());
  const small = (key: string) => (el: HTMLCanvasElement | null) => { if (el) smalls.current.set(key, el); else smalls.current.delete(key); };
  /** What shows on the canvas while drawing: at first only the slot being drawn, on the base. */
  const [showing, setShowing] = useState<Showing>(WHOLE_CHARACTER);
  const unseen = useMemo(() => unseenOf(doc, showing), [doc, showing]);
  const now = useRef({ ink, doc, tool, drawnId, greyView, flash, hidden: unseen, mode, reference, tuning, tuneAs, tuneClose, tuneOn, tuneOnly, comparing, guests, closeView: WHOLE });
  now.current = { ...now.current, ink, doc, tool, drawnId, greyView, flash, hidden: unseen, mode, reference, tuning, tuneAs, tuneClose, tuneOn, tuneOnly, comparing, guests };

  const part = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  const character = doc.character;
  const worn = wornOf(character, part);
  const option = worn.find((o) => o.id === drawnId) ?? pickOf(character, part);
  // A layer only another option has can't be drawn on here: the front one this option has is.
  const pickedLayer = part.layers.find((l) => l.id === doc.layerId) ?? part.layers[0]!;
  const layer = hasLayer(pickedLayer, option) ? pickedLayer : layersOf(part, option).at(-1) ?? pickedLayer;
  const target = option ? pictureKey(option, layer) : undefined;
  const wornSlots = doc.parts.filter((p) => wornOf(character, p).length).length;
  const hiddenWorn = doc.parts.filter((p) => unseen.has(p.id) && wornOf(character, p).length).length;
  const tone = colourOf(doc, character, SKIN);
  const material = materialOf(doc, layer);
  /** Its pictures keep their own colours: no shades or levels, and the brush paints in a colour. */
  const keeps = isKept(material);
  const levels = target && !keeps ? doc.levels?.[target] : undefined;
  /** The character as the drawing shows it: in the colours picked beside the shades. */
  const seen = character;
  const colourRamp = layerRamp(doc, seen, layer);
  // Ink darkens what is under it: its shades are shown as they look on the skin.
  const onSkin = useMemo(() => {
    const [r, g, b] = hexRgb(tone.colour), out = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) out.set([(r * colourRamp[i * 4]!) / 255, (g * colourRamp[i * 4 + 1]!) / 255, (b * colourRamp[i * 4 + 2]!) / 255, 255], i * 4);
    return out;
  }, [tone.colour, colourRamp]);
  /** The shades are the greys that are painted, whatever colour they are shown in. */
  const ramp = GREY;
  const greys = useMemo(() => (levelsOpen && target && painting.has(target) ? greysOf(painting.layer(target).snapshot()) : levelsOpen ? new Float64Array(256) : undefined), [levelsOpen, target, painting, edits, ready]);
  /** The places marked on what is being drawn. The one the brush is on, by name. */
  const marks = marksOf(material);
  const strength = tool[strengthOf(tool.use)];
  const shadeless = tool.use === "erase" || strengthOf(tool.use) !== "strength";
  const shadeOn = shadeless ? undefined : marks.find((x) => Math.abs(tool.shade - Math.round(x.at * 255)) < 2);
  const shadeName = shadeOn ? shadeOn.name : shadeless ? "" : COPY.shadeAt(COPY.greyNumber(tool.shade / 255));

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
        // Lashes are drawn on the eye shape they belong to, so the stroke is where the pen is; the people below keep their own. Nothing drawn yet: any shape will do.
        if (drawnKey && l.snap && !boxes.current.has(drawnKey)) boxes.current.set(drawnKey, painting.has(drawnKey) ? painting.layer(drawnKey).bounds() : undefined);
        const posed = now.current.mode === "draw" && drawn && drawnKey && l.snap && (boxes.current.get(drawnKey) || job?.id === drawnKey) ? asDrawn(d, c, l, drawn) : c;
        // The reference: another option of the category being drawn, faint, over everything.
        const ref = now.current.reference, refOption = now.current.mode === "draw" && ref?.partId === p.id && ref.optionId !== drawn?.id ? p.options.find((o) => o.id === ref.optionId) : undefined;
        const faint = refOption ? stackOf(d, wearingOnly(posed, p, refOption.id), skinOf(d, c), p).map((x) => ({ ...x, opacity: (x.opacity ?? 1) * 0.4 })) : [];
        // While an opening or something it cuts is drawn, what it cuts off stays faintly there.
        // An opening whose slot is hidden cuts nothing: an eyeball without its lids is whole.
        const uncut = new Set(d.parts.filter((q) => now.current.mode === "draw" && now.current.hidden.has(q.id)).flatMap((q) => wornOf(posed, q).flatMap((o) => q.layers.filter((y) => y.mask).map((y) => pictureKey(o, y)))));
        const cutting = now.current.mode !== "draw" || !drawnKey ? undefined : l.mask ? drawnKey : l.clip && clipOf(d, posed, l);
        const away = now.current.mode === "draw" ? now.current.hidden : new Set<string>();
        // If a mouth's Lipstick layer is blank, fall back to its sibling Lips picture so +Lipstick works immediately on new mouths!
        const resolveLipFallback = (items: ReturnType<typeof stackOf>) => items.map((x) => {
          const lid = x.id.slice(x.id.indexOf(":") + 1);
          const owner = d.parts.find((q) => q.layers.some((y) => y.id === lid));
          const cur = owner?.layers.find((y) => y.id === lid);
          if (!owner || cur?.palette !== "lipstick") return x;
          if (painting.has(x.id) && painting.layer(x.id).bounds()) return x;
          const base = owner.layers.find((y) => !y.mask && y.id !== cur.id);
          const optId = x.id.slice(0, x.id.indexOf(":"));
          return base ? { ...x, id: `${optId}:${base.id}` } : x;
        });
        const seen = resolveLipFallback(stackOf(d, posed, skinOf(d, c))).filter((x) => !d.parts.some((q) => q.layers.some((y) => (away.has(q.id) || away.has(y.id)) && x.id.endsWith(`:${y.id}`))));
        // Ink and blends need something under them. With what was there hidden, they are shown as they are, or nothing would be.
        const ground = away.size ? seen.findIndex((x) => (x.blend ?? "normal") === "normal") : 0;
        // Quick-Mask rose-violet overlay when editing an Opening mask so the cutout is clearly visible on the character.
        const maskOverlay = now.current.mode === "draw" && l.mask && drawnKey ? [{ id: drawnKey, ramp: MASK_TINT, opacity: 0.45 }] : [];
        mapper.render(
          [...seen.map((x, i) => ({
            ...x,
            ...(x.clip && uncut.has(x.clip) ? { clip: undefined } : {}),
            ...(ground < 0 || i < ground ? { blend: "normal" as const } : {}),
            ...(cutting && x.clip === cutting && (l.mask || x.id === drawnKey) ? { rest: 0.25 } : {}),
            ...(now.current.greyView && now.current.mode === "draw" ? { ramp: greyRamp(d, x.id) } : {}),
            ...(now.current.flash && x.id !== drawnKey ? { opacity: (x.opacity ?? 1) * 0.2 } : {}),
          })), ...maskOverlay, ...faint],
          main.current,
        );
      }
      if (grey.current) mapper.render(greyOf(d, drawn, l), grey.current);
      // The test characters, all in what is being drawn; the one on the canvas as they are there.
      const cast = castOf(d);
      cast.people.forEach((one, i) => {
        const card = smalls.current.get(`person:${i}`), as = i === cast.on ? c : wearing(d, one.character, p, drawn);
        if (card) mapper.render(stackOf(d, as, skinOf(d, as)), card, cropOfView(now.current.closeView));
      });
      if (now.current.comparing) now.current.guests.forEach((one, i) => {
        const cell = smalls.current.get(`guest:${i}`), as = wearing(d, one, p, drawn);
        if (cell) mapper.render(stackOf(d, as, skinOf(d, as)), cell, cropOfView(now.current.closeView));
      });
      // The Materials window's characters.
      if (now.current.tuning) {
        const close = now.current.tuneClose ? cropOfView(viewOfRef.current(d, (_, x) => x.palette === now.current.tuning && !x.keep)) : undefined;
        for (const one of lineupOf(d, now.current.tuneAs, now.current.tuning, now.current.tuneOn, now.current.tuneOnly)) {
          const cards = [smalls.current.get(`tune:${one.key}`), smalls.current.get(`tune:few:${one.key}`)].filter((x) => x !== undefined);
          if (!cards.length) continue;
          const seen = stackOf(d, one.character, skinOf(d, one.character)).map((x) => (one.grey ? { ...x, ramp: greyRamp(d, x.id) } : x));
          for (const card of cards) mapper.render(seen, card, close);
        }
      }
      // Build's tiles: every part's options, each on the character and zoomed to the option (blank square if nothing is drawn yet).
      for (const bp of d.parts) {
        for (const o of bp.options) {
          const tile = smalls.current.get(`build:${o.id}`);
          if (!tile) continue;
          const cr = cropOf(bp, o);
          if (cr) mapper.render(stackOf(d, wearingOnly(c, bp, o.id), skinOf(d, c)), tile, cr);
          else tile.getContext("2d")?.clearRect(0, 0, tile.width, tile.height);
        }
      }
      // The list of slots: each one's own drawing, and each of its layers'. A stroke changes only the slot it is on.
      for (const sp of d.parts) {
        if (job && sp !== p) continue;
        const wears = pickOf(c, sp), crop = wears && cropOf(sp, wears);
        const alone = (l?: Layer) => (l?.mask ? greyOf(d, wears, l) : stackOf(d, c, skinOf(d, c), sp).filter((x) => !l || x.id.endsWith(`:${l.id}`))).map((x) => ({ ...x, blend: "normal" as const, clip: undefined }));
        const mini = smalls.current.get(`slot:${sp.id}`);
        if (mini) mapper.render(alone(), mini, crop);
        for (const l of sp.layers) { const own = smalls.current.get(`layer:${l.id}`); if (own) mapper.render(alone(l), own, crop); }
      }
      for (const o of p.options) {
        const thumb = smalls.current.get(`option:${o.id}`);
        if (!thumb) continue;
        const cr = cropOf(p, o);
        if (cr) mapper.render(stackOf(d, wearingOnly(c, p, o.id), skinOf(d, c)), thumb, cr);
        else thumb.getContext("2d")?.clearRect(0, 0, thumb.width, thumb.height);
      }
    });
  }, [mapper, painting, cropOf, wholeCrop]);
  useEffect(show, [show, doc, mode, ready, drawnId, comparing, greyView, flash, unseen, reference, tuning, tuneAs, tuneClose, tuneOn, tuneOnly, panelOpen, slotOpen, foldedGroups, sideTab]);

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
  const newGuests = () => setGuests(crowd(doc, 3, 3));
  const toggleCompare = () => { if (!comparing && !guests.length) newGuests(); setComparing(!comparing); };
  /** The test characters' pictures, close to what is being drawn: worked out between strokes, so they stay still during one. */
  const [closeUp, setCloseUp] = useState(true);
  const closeView = useMemo(() => {
    if (!closeUp || !ready) return WHOLE;
    const v = viewOf(doc, (p) => p.id === doc.partId);
    return clampView({ ...v, z: Math.max(1, Math.min(CLOSEST, v.z * 0.85)) });
    // `edits` stands for the pictures' own pixels.
  }, [closeUp, ready, viewOf, doc.parts, doc.partId, edits]);
  now.current.closeView = closeView;
  useEffect(show, [show, closeView, comparing, guests]);
  // A kit that has none yet gets its test characters.
  useEffect(() => { if (ready && !doc.cast) setDoc((d) => (d.cast ? d : { ...d, cast: rolled(d) })); }, [ready, doc.cast]);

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
  const startOver = useCallback((width: number, height: number, partId: string) => {
    unsaved.current.clear();
    painting.resize(width, height);
    mapper.resize(width, height);
    boxes.current.clear();
    stale.current.clear();
    setSteps({ undo: false, redo: false });
    setShowing(WHOLE_CHARACTER);
    setComparing(false);
    setGuests([]);
    setDrawnId(undefined);
    setTrace(undefined);
    setTraceMove(false);
    setReference(undefined);
  }, [painting, mapper]);

  /** Shows a kit kept in this browser. False: it can't be opened, and nothing was. */
  const loadKit = useCallback(async (id: string): Promise<boolean> => {
    const d = await readKept(id);
    if (!d) return false;
    kitId.current = id;
    void write("current", id);
    startOver(d.width, d.height, d.partId);
    for (const key of pictureKeys(d)) {
      const picture = await read<Blob>(stored(key));
      if (!picture) continue;
      painting.layer(key).load(await createImageBitmap(picture));
      stale.current.add(key);
    }
    setDoc(d);
    setZoom(NO_ZOOM);
    const l = d.parts.find((p) => p.id === d.partId)?.layers.find((x) => x.id === d.layerId);
    if (l) setTool((t) => ({ ...t, use: toPaint(t.use), shade: startShade(d, l) }));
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
      let current = await read<string>("current");
      // ?kit=<address>: a kit file from the web (how an example is linked to), kept beside the kits already here.
      const linked = new URLSearchParams(location.search).get("kit");
      if (linked) {
        history.replaceState(null, "", location.pathname);
        const kit = readKitFile(await fetch(linked).then((r) => r.text()).catch(() => ""));
        if (kit === "other") void ask.tell(COPY.otherKit);
        else if (kit) {
          if (!kit.doc.name) kit.doc.name = nameFromFile(linked);
          const entry = await keepKitFile(kit);
          list = [...list, entry];
          current = entry.id;
        }
      }
      // While nobody uses the app yet: a kit of another format is not converted, it is taken away, and the sample takes its place.
      for (const k of list) if (!(await readKept(k.id))) { await dropKept(k.id); list = list.filter((x) => x !== k); }
      const first = list.find((k) => k.id === current);
      let open = false;
      for (const k of [...(first ? [first] : []), ...list.filter((k) => k !== first)]) if ((open = await loadKit(k.id))) break;
      // Nothing here that opens: the sample, kept as a kit like any other.
      const sample = open ? undefined : await readSampleKit();
      if (sample) {
        const entry = await keepKitFile(sample);
        list = [...list, entry];
        open = await loadKit(entry.id);
      }
      setKits(list);
      if (!open) {
        // The sample couldn't be fetched: the welcome asks what to start, and nothing is kept until it is answered.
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
    if (await loadKit(id)) pictured.current.delete(from); else await ask.tell(COPY.otherKit);
    setReady(true);
  };
  /** A new, empty kit, beside the others. */
  const createKit = async (d: Doc) => {
    await flush();
    // Together, after the wait: the welcome's stand-in kit is never kept as one.
    setCreating(undefined);
    pictured.current.delete(kitId.current);
    kitId.current = crypto.randomUUID();
    startOver(d.width, d.height, d.partId);
    setDoc({ ...d, guide: defaultGuide(d.width, d.height) });
    setMode("draw");
    setSideTab("kit");
    setPanelOpen(true);
    setZoom(NO_ZOOM);
    const l = d.parts[0]!.layers.at(-1)!;
    setTool((t) => ({ ...t, use: toPaint(t.use), shade: startShade(d, l) }));
  };
  const deleteKit = async (kit: KitEntry) => {
    if (kits.length < 2 || !(await ask.confirm(COPY.deleteKit(kit.name || COPY.unnamedKit), COPY.remove))) return;
    if (kit.id === kitId.current) await switchKit(kits.find((k) => k.id !== kit.id)!.id);
    void dropKept(kit.id);
    setKits((list) => list.filter((k) => k.id !== kit.id));
  };
  /** Any kit kept here as a file, the open one or not: so one can be put away before it is deleted. */
  const downloadKit = async (kit: KitEntry) => {
    if (kit.id === kitId.current) await flush();
    const d = kit.id === kitId.current ? now.current.doc : await readKept(kit.id);
    if (!d) { await ask.tell(COPY.otherKit); return; }
    const pictures: Record<string, string> = {};
    for (const key of pictureKeys(d)) {
      const picture = await read<Blob>(`picture:${kit.id}:${key}`);
      if (picture) pictures[key] = await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsDataURL(picture); });
    }
    download(new Blob([JSON.stringify({ kit: FORMAT, doc: d, pictures } satisfies KitFile)], { type: "application/json" }), `${fileName(d.name || COPY.unnamedKit)}.kit.json`);
  };
  /** A second one of a kit, kept right after it: to try things on, with the first left as it is. */
  const duplicateKit = async (kit: KitEntry) => {
    const open = kit.id === kitId.current;
    if (open) await flush();
    const d = open ? now.current.doc : await readKept(kit.id);
    if (!d) { await ask.tell(COPY.otherKit); return; }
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
        for (const key of d ? pictureKeys(d) : []) bytes += (await read<Blob>(`picture:${k.id}:${key}`))?.size ?? 0;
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
    if (!d) { await ask.tell(COPY.otherKit); return; }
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
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.z));
    const across = ((main.current?.offsetWidth ?? 0) * z) / 2, down = ((main.current?.offsetHeight ?? 0) * z) / 2;
    return { z, x: Math.min(across, Math.max(-across, v.x)), y: Math.min(down, Math.max(-down, v.y)) };
  };
  const sheet = useRef<HTMLDivElement>(null);
  /** Where the view is while fingers move it: put straight on the sheet, and the rest of the screen hears of it when they stop. */
  const gliding = useRef<{ z: number; x: number; y: number } | null>(null);
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  const glide = (to: (v: { z: number; x: number; y: number }) => { z: number; x: number; y: number }) => {
    const v = (gliding.current = kept(to(gliding.current ?? zoomNow.current)));
    if (sheet.current) sheet.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
  };
  const land = () => { const v = gliding.current; gliding.current = null; if (v) setZoom(v); };
  useEffect(() => keepPencilDragging(), []);
  /** Zooms by a factor, the point at (mx, my) on screen staying where it is. */
  const zoomAt = useCallback((mx: number, my: number, factor: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    setZoom((v) => {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.z * factor)), k = z / v.z;
      return kept({ z, x: v.x + (mx - cx - v.x) * (1 - k), y: v.y + (my - cy - v.y) * (1 - k) });
    });
  }, []);
  /** Zooms to an amount, what is in the middle of the view staying there. */
  const zoomTo = (z: number) => setZoom((v) => kept({ z, x: (v.x * z) / v.z, y: (v.y * z) / v.z }));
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
    setTool({ ...tool, tip, size: tipSizes.current[tip] ?? TIPS[tip].size, soft: softOfTip(tip) });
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
    land();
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
      glide((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      return;
    }
    if (!touches.current.has(e.pointerId)) return;
    if (isPalm(e)) { dropTouches(); e.stopPropagation(); return; }
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = pinch.current;
    if (!g || touches.current.size < 2) return;
    e.stopPropagation();
    const m = measure();
    const r = stage.current!.getBoundingClientRect(), mx = g.cx - r.left - r.width / 2, my = g.cy - r.top - r.height / 2;
    // What was between the fingers stays between them.
    glide((v) => { const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (v.z * m.d) / g.d)), k = z / v.z; return { z, x: v.x + (mx - v.x) * (1 - k) + m.cx - g.cx, y: v.y + (my - v.y) * (1 - k) + m.cy - g.cy }; });
    pinch.current = m;
  };
  const stageUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pan.current?.pointer === e.pointerId) { pan.current = null; land(); }
    // iPadOS cancels a touch it has worked out to be a palm.
    if (e.type === "pointercancel" && touches.current.has(e.pointerId)) dropTouches();
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2 && pinch.current) { pinch.current = null; land(); }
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
    let x = ((e.clientX - box.left) / box.width) * painting.w;
    const y = ((e.clientY - box.top) / box.height) * painting.h;
    // Invert the horizontal Build warp when painting/erasing on a Build-warped layer so strokes land exactly under the cursor.
    const d = now.current.doc;
    const curPart = d.parts.find((p) => p.id === d.partId);
    const curLayer = curPart?.layers.find((l) => l.id === d.layerId);
    const build = d.character.build ? clampBuild(d.character.build) / 100 : 0;
    if (curLayer?.warpsWithBuild && build) {
      const band = d.buildBand ?? DEFAULT_BUILD_BAND;
      const ny = y / painting.h;
      const raw = Math.min(1, Math.max(0, (ny - band.start) / Math.max(1e-6, band.end - band.start)));
      const t = raw * raw * (3 - 2 * raw);
      const sx = 1 + build * t;
      x = ((x / painting.w - 0.5) / sx + 0.5) * painting.w;
    }
    return [x, y] as const;
  };
  // Only a pen says how hard it is pressed; a mouse or finger always presses the same.
  const pressure = (e: { pointerType: string; pressure: number }, mouse = 1) => (e.pointerType === "pen" ? e.pressure : mouse);
  const penMore = (e: { timeStamp: number; tiltX: number; tiltY: number }) => ({ time: e.timeStamp, tiltX: (e.tiltX || 0) / 90, tiltY: (e.tiltY || 0) / 90 });

  /** Mirror: what is drawn on one side of the middle line is drawn on the other too. The line is the face guide's middle when a guide is on, else the canvas's. */
  const [mirror, setMirror] = useState(false);
  const mirrorAt = doc.guide?.on ? placeGuide(doc.guide, doc.width, doc.height).cx : 0.5;

  // ----- the brush's outline: a circle where the pointer is, as big as what it paints (and its mirror image) -----
  const rings = useRef<(HTMLDivElement | null)[]>([]);
  /** Where the pointer is on the screen, and how hard a pen presses there; nothing when it is off the canvas. */
  const ringAt = useRef<{ clientX: number; clientY: number; p?: number | undefined; pen: boolean } | null>(null);
  const showRing = () => {
    const spot = ringAt.current, el = main.current, st = stage.current, on = !!spot && !!el && !!st && mode === "draw" && !!target && !lasso && !moving && tool.use !== "dropper";
    let across = 0;
    if (on) {
      const box = el.getBoundingClientRect(), sbox = st.getBoundingClientRect();
      const rawX = ((spot.clientX - box.left) / box.width) * painting.w;
      const rawY = ((spot.clientY - box.top) / box.height) * painting.h;
      const d = tool.use === "paint" ? widthOf(tool.tip, tool.size, tool.soft, spot.p) : Math.max(1, tool.size * (0.15 + 0.85 * (spot.p ?? 1)));
      across = (d / painting.w) * box.width;
      // A pen has no crosshair to fall back on.
      if (spot.pen) across = Math.max(SMALLEST_RING, across);
      rings.current.forEach((ring, i) => {
        if (!ring) return;
        const px = i ? 2 * mirrorAt * painting.w - rawX : rawX;
        ring.style.left = `${box.left - sbox.left + (px / painting.w) * box.width}px`;
        ring.style.top = `${box.top - sbox.top + (rawY / painting.h) * box.height}px`;
        ring.style.width = `${across}px`;
        ring.style.height = `${across}px`;
      });
    }
    // Too small a circle to see: the crosshair stays, never a circle bigger than the stroke.
    const seen = on && across >= SMALLEST_RING;
    for (const ring of rings.current) if (ring) ring.style.display = seen ? "block" : "none";
    if (el) el.style.cursor = seen ? "none" : "";
  };
  /** A finger only has an outline while it paints; a mouse, and a pen that can hover, always do. */
  const followRing = (e: ReactPointerEvent) => {
    const painting = drawing.current?.pointer === e.pointerId;
    ringAt.current = e.type === "pointerleave" || (e.pointerType === "touch" && !painting) ? null : { clientX: e.clientX, clientY: e.clientY, p: painting && e.pointerType === "pen" ? e.pressure : undefined, pen: e.pointerType === "pen" };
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
    if (chosen === "dropper") {
      const [sx, sy] = at(e);
      const px = Math.max(0, Math.min(painting.w - 1, Math.round(sx)));
      const py = Math.max(0, Math.min(painting.h - 1, Math.round(sy)));
      if (painting.has(target)) {
        const d = painting.layer(target).canvas.getContext("2d", { willReadFrequently: true })!.getImageData(px, py, 1, 1).data;
        if (d[3]! > 0 && keeps) { setInk(`#${[d[0]!, d[1]!, d[2]!].map((v) => v.toString(16).padStart(2, "0")).join("")}`); setTool((t) => ({ ...t, use: "paint" })); }
        else if (d[3]! > 0) {
          const shown = levels ? levelsTable(levels)[d[0]!]! : d[0]!;
          setTool((t) => ({ ...t, shade: shown, use: "paint" }));
        }
      }
      return;
    }
    // Alt held: dodge burns and burn dodges.
    const use = !e.altKey ? chosen : chosen === "dodge" ? "burn" : chosen === "burn" ? "dodge" : chosen;
    if (use === "lasso" || use === "move" || (keeps && use !== "erase" && use !== "smudge" && use !== "paint")) return;
    const made = use === "paint" ? brushFor(tip, size, soft) : undefined;
    const brush: Brush = { kind: use, size: made?.size ?? size, soft, strength: now.current.tool[strengthOf(use)], shade: unlevelled(levels, shade), mirror: mirror ? mirrorAt * painting.w : undefined, ...(keeps && use === "paint" ? { colour: hexRgb(now.current.ink) } : {}) };
    if (made) {
      if (!engine.current) return;
      brush.myPaint = { engine: engine.current, text: made.text };
    }
    const [x, y] = at(e), p = pressure(e, brush.myPaint && TIPS[tip].mouse), more = penMore(e);
    const toolName = use === "paint" ? COPY.brushKinds[tip] : use === "erase" ? COPY.eraser : use === "dodge" ? COPY.dodge : use === "burn" ? COPY.burn : use === "smudge" ? COPY.smudge : COPY.liquify;
    const stepLabel = `${toolName} · ${part.name}`;
    const begin = () => { painting.remember(target, false, stepLabel); noteShape(); painting.layer(target).begin(brush, x, y, p, more); };
    // The first stroke of a layer that snaps: it is drawn on the eye shape worn now. Undone with the stroke.
    const noteShape = () => {
      const on = option && drawnOnOf(doc, layer, option), wears = on && pickOf(character, on.part)?.id;
      if (!option || !wears || wears === option.drawnOn || painting.layer(target).bounds()) return;
      const set = (to: object) => setDoc((d) => withDrawnOn(d, option.id, (to as { drawnOn?: string }).drawnOn));
      painting.note({ tied: true, label: stepLabel, before: { drawnOn: option.drawnOn }, after: { drawnOn: wears }, apply: (_, to) => set(to) });
      set({ drawnOn: wears });
    };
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
  const [ctx, setCtx] = useState<{ x: number; y: number; on: MenuOn; by: DOMRect } | null>(null);
  const closeCtx = useCallback(() => setCtx(null), []);
  /** Opens a menu where the pointer is; from a button, or the keyboard, under what was pressed. */
  const openCtx = (e: ReactMouseEvent, on: MenuOn) => {
    e.preventDefault();
    const by = e.currentTarget.getBoundingClientRect(), pointed = e.type === "contextmenu" && (e.clientX || e.clientY);
    setCtx({ x: pointed ? e.clientX : by.left, y: pointed ? e.clientY : by.bottom + 4, on, by });
  };
  const toggleFaceGuide = () => setDoc((d) => ({ ...d, guide: d.guide ? { ...d.guide, on: !d.guide.on } : defaultGuideNow.current(d.width, d.height) }));
  /** Goes to a layer, unless it is the one being drawn. */
  const goTo = (p: Part, l: Layer) => { if (p.id !== part.id || l.id !== layer.id) choosePart(p, l); };
  const ctxRows = (): MenuRow[] => ctx ? menuRows(doc, ctx.on, {
    showing, unseen, guide: reference?.optionId, comparing, undo: steps.undo, redo: steps.redo, grey: greyView, mirror,
    kept: castOf(doc).people.map((p) => !!p.kept),
  }, {
    only, hide: (ids) => setShowing((s) => withEyes(doc, s, ids)), hideLayer: (id) => setShowing((s) => withLayerEye(s, id)),
    switchLayer: (p, l) => setDoc((d) => ({ ...d, parts: d.parts.map((x) => (x.id === p.id ? { ...x, layers: x.layers.map((y) => (y.id === l.id ? { ...y, optional: y.optional ? undefined : true } : y)) } : x)) })),
    newOption: (p) => { if (p.id !== part.id) choosePart(p); addOption(undefined, p); },
    renameSlot: (p) => void renameSlot(p),
    toFolder: (p, to) => setDoc((d) => inFolder(d, p.id, to)),
    toNewFolder: (p) => void ask.name(COPY.nameFolder, "").then((name) => name?.trim() && setDoc((d) => inFolder(d, p.id, name))),
    settings: (p, l) => { goTo(p, l ?? (p.id === part.id ? layer : p.layers.at(-1)!)); setSettings({ at: l?.id }); },
    deleteSlot: (p) => void deleteSlot(p),
    renameFolder: (name) => void ask.name(COPY.renameIt(name), name).then((to) => {
      if (!to?.trim() || to.trim() === name) return;
      const next = to.trim();
      setDoc((d) => renamedFolder(d, name, next));
      setShowing((s) => (s.alone?.by === folderKey(name) ? { ...s, alone: { ...s.alone, by: folderKey(next) } } : s));
    }),
    keepSlot: (p) => setDoc((d) => withKeptPart(d, p.id)),
    showWith: (p, other) => { const next = withShownWith(doc, p.id, other.id); setDoc(next); if (p.id === part.id && isJustThis(showing, part.id, doc)) setShowing((s) => justThis(part.id, next, s)); },
    keepFolder: (name) => setDoc((d) => withKeptFolder(d, name)), moveFolder: (name, by) => setDoc((d) => movedFolder(d, name, by)),
    addSlot: (folder) => setAdding({ folder }),
    ungroup: (name) => { setDoc((d) => ungrouped(d, name)); setShowing((s) => (s.alone?.by === folderKey(name) ? WHOLE_CHARACTER : s)); },
    importTo: (p, l) => { goTo(p, l); picker.current?.click(); },
    exportFrom: (p, l) => void saveGrey(p, l),
    levels: (p, l) => { goTo(p, l); openLevels(); },
    clear: (p, l) => void clearLayer(p, l),
    guide: (p, o) => setReference(reference?.optionId === o.id ? undefined : { partId: p.id, optionId: o.id }),
    compare: (o) => { if (o) { chooseOption(o); if (!comparing) toggleCompare(); } else toggleCompare(); },
    renameOption: (p, o) => void renameOption(p, o), duplicateOption: (p, o) => addOption(o, p), deleteOption: (p, o) => void deleteOption(p, o),
    changeColour: (listId, id) => colourActions.edit(listId, id, ctx.by), duplicateColour, deleteColour: (listId, colourId) => setDeleting({ listId, colourId }),
    keep: (i) => setDoc((d) => withKept(d, i)), newPerson: (i) => setDoc((d) => withNewPerson(d, i, part)), savePerson: (i) => void savePerson(i),
    undo, redo, whole: () => setShowing(WHOLE_CHARACTER), justThis: () => setShowing((s) => justThis(part.id, doc, s)), grey: setGreyView,
    mirror: () => setMirror(!mirror), faceGuide: toggleFaceGuide, fit: () => setZoom(NO_ZOOM),
  }) : [];
  /** An option chosen to act on: worn and drawn on, never taken off (as a second tap would). */
  const chooseOption = (o: Option) => {
    if (!part.many) setCharacter((c) => withPick(c, part.id, o.id));
    else { if (!worn.some((w) => w.id === o.id)) setCharacter((c) => toggled(c, part, o.id)); setDrawnId(o.id); }
  };

  // Escape closes whichever window is open.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setLoop(null);
      setAdding(false); setSettings(false); setComparing(false); setCreating(undefined); setSizing(false); setMenu(undefined); setOrdering(false); setGuideOpen(false); setLevelsOpen(false); setGuideMove(false); setTraceMove(false); setTuning(undefined); setIncoming(undefined); setEditing(undefined); setDeleting(undefined);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const windowOpen = settings || adding || sizing || !!creating || !!menu || ordering || !!tuning || !!incoming || !!editing || !!deleting || !!askWindow;
  const compareNow = useRef(toggleCompare);
  compareNow.current = toggleCompare;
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
      else if (k === "u") choose("smudge");
      else if (k === "i") choose("dropper");
      else if (k === "h") choose("move");
      else if (k === "l") choose("lasso");
      else if (k === "m") setMirror((m) => !m);
      else if (k === "[") setTool((t) => ({ ...t, size: Math.max(1, t.size - 4) }));
      else if (k === "]") setTool((t) => ({ ...t, size: Math.min(300, t.size + 4) }));
      else if (k === "0") setZoom(NO_ZOOM);
      else if (e.metaKey || e.ctrlKey) return;
      else if (k === "s" && e.shiftKey) setShowing((was) => withKeptEyes(now.current.doc, was));
      else if (k === "s") setShowing((was) => (was.alone ? WHOLE_CHARACTER : justThis(now.current.doc.partId, now.current.doc, was)));
      else if (k === "c") setGreyView((on) => !on);
      else if (k === "p") compareNow.current();
      else if (k === "g") setDoc((d) => ({ ...d, guide: d.guide ? { ...d.guide, on: !d.guide.on } : defaultGuideNow.current(d.width, d.height) }));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [undo, redo, choose]);

  /** A layer of another material starts on that material's own colour; makeup, cutouts and eyelashes start with their own brush too. */
  const shadeFor = (next: Layer, nextPart?: Part) => {
    const m = materialOf(doc, next);
    if (isMakeupLayer(doc, next)) {
      const tip: TipId = next.clipToHead ? "powder" : "airbrush";
      setTool((t) => ({ ...t, use: "paint", shade: baseShade(doc, next), tip, size: TIPS[tip].size, soft: softOfTip(tip) }));
      setGreyView(false);
      if (next.clipToHead || next.snap) setMirror(true);
      if (nextPart?.fades && (doc.character.fades?.[nextPart.id] ?? 1) <= 0) {
        setCharacter((c) => ({ ...c, fades: { ...c.fades, [nextPart.id]: next.clipToHead ? 0.35 : 0.65 } }));
      }
      return;
    }
    if (next.mask) {
      setTool((t) => ({ ...t, use: "paint", shade: 255, tip: "solid", size: TIPS.solid.size, soft: softOfTip("solid") }));
      return;
    }
    if (isKept(m)) return;
    const shade = startShade(doc, next);
    if (next.snap) { if (next.id !== layer.id) setTool((t) => ({ ...t, shade, tip: "liner", size: TIPS.liner.size, soft: softOfTip("liner") })); return; }
    // The same material can still start on another shade, after a cutout or eyelashes.
    if (m.id !== material.id || layer.mask || shade !== startShade(doc, layer)) setTool((t) => ({ ...t, shade }));
  };

  /** Auto-fills an Opening mask from its sibling Lids layer, or a Lipstick mask from its sibling Lips layer. */
  const guessMask = () => {
    if (!option) return;
    const sibling = part.layers.find((x) => !x.mask && x.id !== layer.id);
    if (!sibling) return;
    const srcKey = pictureKey(option, sibling), dstKey = pictureKey(option, layer);
    if (!painting.has(srcKey) || !painting.layer(srcKey).bounds()) return;
    const derived = layer.mask ? autoEyeOpening(painting.layer(srcKey).canvas) : autoLipMask(painting.layer(srcKey).canvas);
    painting.remember(dstKey, false, `${layer.mask ? COPY.guessOpening : COPY.guessLipstick} · ${part.name}`);
    painting.layer(dstKey).load(derived);
    changed(dstKey);
  };

  // ----- the character, parts and options -----
  const setCharacter = (change: (c: Character) => Character) => setDoc((d) => ({ ...d, character: change(d.character) }));
  const choosePart = (p: Part, l?: Layer) => {
    const next = l ?? p.layers[p.layers.length - 1]!;
    setDoc((d) => ({ ...d, partId: p.id, layerId: next.id }));
    shadeFor(next, p);
    flashLayer();
  };
  /** Shows only a slot, or a folder, with the base; asked again, everything. What is being drawn always shows, so it moves there. */
  const only = (what: Part | string) => {
    const to = typeof what === "string" ? drawnIn(doc, what) : what, next = showOnly(doc, showing, what);
    if (to && next.alone && to.id !== part.id) choosePart(to);
    setShowing(next);
  };
  const addPart = (name: string, own?: OwnPart) => {
    const to = adding && adding.folder, made = newPart(doc, name, own);
    // A usual slot asked for on a folder goes there; one of your own has said where.
    const next = to && !own ? inFolder(made, made.partId, to) : made;
    setAdding(false);
    setDoc(next);
  };
  const renameSlot = async (p: Part) => {
    const name = await ask.name(COPY.renameIt(p.name), p.name);
    if (name?.trim()) setDoc((d) => ({ ...d, parts: d.parts.map((x) => (x.id === p.id ? { ...x, name: name.trim() } : x)) }));
  };
  /** Asks, then deletes a slot and everything drawn for it. */
  const deleteSlot = async (p: Part): Promise<boolean> => {
    if (doc.parts.length < 2 || !(await ask.confirm(COPY.deletePart(p.name), COPY.remove))) return false;
    forget(p.options.flatMap((o) => p.layers.map((l) => pictureKey(o, l))));
    const next = withoutPart(now.current.doc, p.id);
    setDoc(next);
    return true;
  };
  /** A tap on an option's tile: wears it; of a part worn several at once, a tap on the one being drawn takes it off. */
  const tapOption = (o: Option) => {
    if (!part.many) setCharacter((c) => withPick(c, part.id, o.id));
    else if (!worn.some((w) => w.id === o.id)) { setCharacter((c) => toggled(c, part, o.id)); setDrawnId(o.id); }
    else if (o.id === option?.id) setCharacter((c) => toggled(c, part, o.id));
    else setDrawnId(o.id);
  };
  /** A new option: empty, or starting as a copy of one the part already has. */
  const addOption = (from?: Option, to: Part = part) => {
    const id = crypto.randomUUID();
    if (from) {
      for (const l of layersOf(to, from)) {
        const source = pictureKey(from, l), copy = pictureKey({ id, name: "" }, l);
        if (!painting.has(source)) continue;
        painting.layer(copy).load(painting.layer(source).canvas);
        const was = doc.levels?.[source];
        if (was) setDoc((d) => withLevels(d, copy, was));
        stale.current.add(copy);
        saveSoon(copy);
      }
    }
    const taken = new Set(to.options.map((o) => o.name));
    let n = to.options.length + 1;
    while (taken.has(`${to.name} ${n}`)) n++;
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === to.id ? { ...p, options: [...p.options, { id, name: `${to.name} ${n}`, ...(from?.drawnOn ? { drawnOn: from.drawnOn } : {}) }], layers: p.layers.map((l) => (from && l.only?.includes(from.id) ? { ...l, only: [...l.only, id] } : l)) } : p)),
      character: to.many ? toggled(d.character, to, id) : withPick(d.character, to.id, id),
    }));
    setDrawnId(id);
  };
  const editPart = (id: string, change: (p: Part) => Part) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === id ? change(p) : p)) }));
  const renameOption = async (p: Part, o: Option) => {
    const name = await ask.name(COPY.renameIt(o.name), o.name);
    if (name) editPart(p.id, (x) => ({ ...x, options: x.options.map((y) => (y.id === o.id ? { ...y, name } : y)) }));
  };
  /** The option of a slot that is drawn on, or would be. */
  const drawnOf = (p: Part) => (p.id === part.id ? option : pickOf(character, p));
  const clearLayer = async (p: Part = part, l: Layer = layer) => {
    const o = drawnOf(p);
    if (!o || !(await ask.confirm(COPY.askClear(p.layers.length > 1 ? `${o.name}, ${l.name}` : o.name), COPY.clearShort))) return;
    const key = pictureKey(o, l);
    painting.remember(key);
    painting.layer(key).clear();
    changed(key);
  };
  const deleteOption = async (p: Part, o: Option) => {
    if (p.options.length < 2 || !(await ask.confirm(COPY.deleteOption(o.name), COPY.remove))) return;
    forget(p.layers.map((l) => pictureKey(o, l)));
    setDoc((d) => withoutOption(d, p.id, o.id));
  };
  /** A layer only the option being drawn has: a coat's buttons. */
  const newOptionLayer = async () => {
    if (!option) return;
    const name = (await ask.name(COPY.nameLayerOn(option.name), ""))?.trim(), id = crypto.randomUUID();
    if (name) setDoc((d) => ({ ...withNewLayer(d, part.id, id, name, option.id), layerId: id }));
  };
  const savePerson = async (i: number) => {
    const { on, people } = castOf(doc), who = people[i];
    if (!who) return;
    // As they are seen: in what is being drawn.
    const as = i === on ? character : wearing(doc, who.character, part, option);
    const name = await ask.name(COPY.nameCharacter, as.name?.trim() || COPY.character(doc.saved.length + 1));
    if (name) setDoc((d) => ({ ...d, saved: [...d.saved, { ...as, id: crypto.randomUUID(), name }] }));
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
    if (l && !l.keep) setTool((t) => ({ ...t, use: toPaint(t.use), shade: startShade(next, l) }));
    for (const key of keys) changed(key);
  };

  // ----- colour lists, skin tones among them -----
  /** Changes the lists, the materials, or who wears what, as one undo step. `key`: goes with the change before it that has the same one. */
  const changeColours = (change: (d: Doc) => Doc, key?: string, label: string = COPY.colours) => {
    const before = now.current.doc, after = change(before);
    if (after === before) return;
    // Seen at once: a second change before the next drawing of the screen starts from this one.
    now.current.doc = after;
    setDoc(after);
    painting.note({ key, label, before, after, apply: (from, to) => setDoc((d) => steppedBack(d, from as Doc, to as Doc)) });
    setSteps({ undo: painting.canUndo, redo: painting.canRedo });
  };
  /** The last thing done and the last undone, for the window that offers to undo only its own. */
  const done = tuning ? painting.entries() : [], nextUndone = done.find((x) => x.undone), lastDone = done.filter((x) => !x.undone).at(-1);
  const listCalled = (id: string): ColourList | undefined => { const m = doc.palettes.find((x) => x.id === id); return m?.colours ? { id: m.id, name: materialName(m), colours: m.colours } : undefined; };
  const colourActions: ColourActions = {
    // A colour picked for something that fades and is at nothing (lipstick) puts it on too.
    pick: (axis, id) => setCharacter((c) => {
      const off = doc.parts.filter((p) => fadeOf(c, p) <= 0 && fadingLayers(p).some((l) => axisOf(doc, l) === axis));
      const next = withPicked(doc, c, axis, id);
      return off.length ? { ...next, fades: { ...next.fades, ...Object.fromEntries(off.map((p) => [p.id, 0.65])) } } : next;
    }),
    add: (axis, by) => {
      const list = listFor(doc, axis), id = crypto.randomUUID(), colour = { id, name: newColourName(list.colours, axis === SKIN ? COPY.newTone : COPY.newColour), colour: colourOf(doc, character, axis).colour };
      changeColours((d) => { const next = withColours(d, list.id, (all) => [...all, colour]); return { ...next, character: withPicked(next, next.character, axis, id) }; });
      setEditing({ listId: list.id, colourId: id, by, visit: crypto.randomUUID() });
    },
    edit: (listId, colourId, by) => setEditing({ listId, colourId, by, visit: crypto.randomUUID() }),
    menu: (e, axis, id) => openCtx(e, { kind: "colour", axis, id }),
  };
  /** A copy of a colour beside it, worn at once. */
  const duplicateColour = (axis: string, from: string) => {
    const list = listFor(doc, axis), was = list.colours.find((c) => c.id === from), id = crypto.randomUUID();
    if (!was) return;
    let n = 2;
    while (list.colours.some((c) => c.name === `${was.name} ${n}`)) n++;
    changeColours((d) => { const next = withCopy(d, list.id, from, { id, name: `${was.name} ${n}`.trim() }); return { ...next, character: withPicked(next, next.character, axis, id) }; });
  };
  /** A palette of its own for a layer, called after it: the one it had, with the colours it was offered. */
  const ownPalette = (p: Part, l: Layer) => {
    const plain = p.layers.filter((x) => !x.mask && !x.keep).length > 1 ? `${p.name} · ${l.name}` : p.name, id = crypto.randomUUID();
    let name = plain;
    for (let n = 2; doc.palettes.some((x) => materialName(x) === name); n++) name = `${plain} ${n}`;
    changeColours((d) => withOwnPalette(d, l, id, name));
  };
  const colourPick = (axis: string, title = axisName(doc, axis), beside?: ReactNode) => <ColourPick key={axis} doc={doc} character={character} axis={axis} title={title} actions={colourActions}>{beside}</ColourPick>;
  /** For what follows another palette: whether it changes with it, or has a colour of its own. */
  const hairLock = (axis: string) => {
    const to = lockedTo(doc, axis);
    if (!to) return undefined;
    const locked = isLocked(doc, character, axis), label = (locked ? COPY.unlockFrom : COPY.lockTo)(materialName(to));
    return <button className="bare" title={label} aria-label={`${axisName(doc, axis)}: ${label}`} aria-pressed={locked} onClick={() => setCharacter((c) => withLock(doc, c, axis, !locked))}>{locked ? <LockIcon /> : <UnlockIcon />}</button>;
  };

  const stripAxis = axisOf(doc, layer);
  /** One choice of colour, with its lock where it follows another palette. */
  const colourRow = (a: string) => <ColourPick key={a} doc={doc} character={character} axis={a} title={axisName(doc, a)} actions={colourActions} after={hairLock(a)} locked={isLocked(doc, character, a) ? COPY.lockedTo(materialName(lockedTo(doc, a)!)) : undefined} />;
  /** In Draw, with the slot's options: its colours, and how strongly it shows under the colour that fades. */
  const slotColours = () => {
    const axes = axesOf(doc, part), fading = fadingLayers(part), fadeAxes = fading.map((l) => axisOf(doc, l)), pct = Math.round(fadeOf(character, part) * 100);
    const strength = fading.length > 0 && slider(fading.length === 1 && part.layers.length > 1 ? COPY.strengthOf(fading[0]!.name) : COPY.partStrength, pct, 0, 100, (v) => setCharacter((c) => ({ ...c, fades: { ...c.fades, [part.id]: v / 100 } })), `${pct}%`);
    const last = axes.filter((a) => fadeAxes.includes(a)).at(-1);
    return <>{axes.map((a) => <Fragment key={a}>{colourRow(a)}{a === last && strength}</Fragment>)}{!last && strength}</>;
  };

  /** Where Build has what several slots share: a colour one slot takes is with that slot; one that many take is at the top of the folder where most of them are, the one further back when two have as many. The shoulders' width likewise. */
  const sharedAt = useMemo(() => {
    const groups = buildGroups(doc), slot = new Map<string, string[]>(), folder = new Map<number, string[]>();
    const most = (uses: (p: Part) => boolean) => groups.reduce((best, g, i) => { const n = g.parts.filter(uses).length; return n && n >= best.n ? { i, n } : best; }, { i: -1, n: 0 }).i;
    const add = <K,>(to: Map<K, string[]>, key: K, axis: string) => to.set(key, [...(to.get(key) ?? []), axis]);
    for (const axis of axesOf(doc).filter((a) => !doc.parts.some((p) => p.layers.some((l) => l.id === a)))) {
      const uses = (p: Part) => p.layers.some((l) => !l.mask && axisOf(doc, l) === axis), users = doc.parts.filter(uses);
      if (users.length === 1) add(slot, users[0]!.id, axis); else add(folder, most(uses), axis);
    }
    /** For a slot: the palettes it takes whose colours are picked in another folder, each with that folder's name. */
    const elsewhere = (p: Part): string[] => [...folder].flatMap(([gi, axes]) => (groups[gi]!.parts.includes(p) ? [] : axes.filter((a) => p.layers.some((l) => !l.mask && axisOf(doc, l) === a)).map((a) => COPY.paletteIn(axisName(doc, a), groups[gi]!.name))));
    return { slot, folder, elsewhere, warp: most((p) => p.layers.some((l) => l.warpsWithBuild)) };
  }, [doc]);

  /** Whether a picture has anything painted on it. */
  const isDrawn = (key: string) => {
    if (!boxes.current.has(key)) boxes.current.set(key, painting.has(key) ? painting.layer(key).bounds() : undefined);
    return !!boxes.current.get(key);
  };
  const sideTabs = (
    <div className="sidetabs" role="tablist" aria-label={COPY.sideTabs}>
      <button role="tab" aria-selected={sideTab === "kit"} onClick={() => { setSideTab("kit"); setPanelOpen(true); }}>{COPY.kitTab}</button>
      <button role="tab" aria-selected={sideTab === "draw"} onClick={() => setSideTab("draw")}>{COPY.draw}</button>
      <button role="tab" aria-selected={sideTab === "build"} onClick={() => setSideTab("build")}>{COPY.build}</button>
    </div>
  );

  // ----- files -----
  const pictures = () => Object.fromEntries(pictureKeys(doc).filter((k) => painting.has(k)).map((k) => [k, painting.layer(k).canvas.toDataURL("image/png")]));
  const saveKit = () => download(new Blob([JSON.stringify({ kit: FORMAT, doc, pictures: pictures() } satisfies KitFile)], { type: "application/json" }), `${fileName(doc.name || COPY.unnamedKit)}.kit.json`);
  const openKitFile = async (file: File | undefined) => {
    if (!file) return;
    const kit = readKitFile(await file.text());
    if (kit === "other") { await ask.tell(COPY.otherKit); return; }
    if (!kit) { await ask.tell(COPY.notAKit); return; }
    if (!kit.doc.name) kit.doc.name = nameFromFile(file.name);
    await addKit(kit);
  };
  const openSample = async () => {
    const kit = await readSampleKit();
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
  const saveGrey = async (p: Part = part, l: Layer = layer) => {
    const o = drawnOf(p), key = o && pictureKey(o, l);
    if (key) download(await pngOf(painting.layer(key).baked(l.keep && !l.mask ? undefined : doc.levels?.[key])), `${fileName(p.name)}-${fileName(o.name)}-${fileName(l.name)}.png`);
  };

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
    const name = (await ask.name(COPY.nameCharacter, COPY.character(doc.saved.length + 1)))?.trim();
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
    <div className={`app ${mode}${mode === "draw" && !panelOpen ? " narrow" : ""}`} style={{ "--ar": `${W} / ${H}`, "--arn": W / H } as CSSProperties}>
      <header className="top">
        <strong>{COPY.app}</strong>
        <KitMenu
          space={room} pictures={kitPictures} kits={kits} currentId={kitId.current} name={doc.name} open={menu === "kits"} setOpen={(open) => setMenu(open ? "kits" : undefined)}
          openKit={(id) => void switchKit(id)} renameKit={(k) => void renameKit(k)} duplicateKit={(k) => void duplicateKit(k)} downloadKit={(k) => void downloadKit(k)} deleteKit={(k) => void deleteKit(k)}
          newKit={() => setCreating("new")} openFile={() => kitPicker.current?.click()}
          update={() => void flush().then(() => location.reload())}
        />
        <button className="small quiet num" title={COPY.canvasSizeTitle(W, H)} aria-label={COPY.canvasSizeTitle(W, H)} onClick={() => setSizing(true)}>{COPY.canvasSizeIs(W, H)}</button>
        <span className="status">{!ready ? COPY.opening : exporting ? COPY.exporting : saving ? COPY.saving : COPY.saved}</span>
        <span className="gap" />
        <span className="credit">
          {COPY.madeBy} <a href="https://github.com/sf-pear" target="_blank" rel="noreferrer">Sabrina Pereira</a> {COPY.at} <a href="https://tinydevhouse.com" target="_blank" rel="noreferrer">Tiny Dev House</a>
        </span>
        <HeaderMenu icon={<ImportIcon />} label={COPY.importKitArt} title={COPY.importInto} open={menu === "import"} setOpen={(open) => setMenu(open ? "import" : undefined)}>
          <div className="heading">{COPY.importInto}</div>
          <MenuItem label={COPY.importImagesOpen} close={closeMenu} act={() => imagesPicker.current?.click()} />
          <MenuItem label={COPY.importFolderOpen} close={closeMenu} act={() => folderPicker.current?.click()} />
        </HeaderMenu>
        <HeaderMenu icon={<ExportIcon />} label={COPY.exportKit} title={COPY.exportFor} disabled={exporting} open={menu === "export"} setOpen={(open) => setMenu(open ? "export" : undefined)}>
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
            <button className="square" title={`${COPY.brush} (B)`} aria-label={COPY.brush} aria-pressed={tool.use === "paint"} onClick={() => choose("paint")}><BrushIcon /></button>
            <button className="square" title={`${COPY.eraser} (E)`} aria-label={COPY.eraser} aria-pressed={tool.use === "erase"} onClick={() => choose("erase")}><EraserIcon /></button>
            <button className="square" disabled={keeps} title={COPY.altFor(COPY.dodge, "O", COPY.burn)} aria-label={COPY.dodge} aria-pressed={tool.use === "dodge"} onClick={() => choose("dodge")}><DodgeIcon /></button>
            <button className="square" disabled={keeps} title={COPY.altFor(COPY.burn, "Shift+O", COPY.dodge)} aria-label={COPY.burn} aria-pressed={tool.use === "burn"} onClick={() => choose("burn")}><BurnIcon /></button>
            <button className="square" disabled={keeps} title={`${COPY.liquify} (W)`} aria-label={COPY.liquify} aria-pressed={tool.use === "push"} onClick={() => choose("push")}><LiquifyIcon /></button>
            <button className="square" title={`${COPY.smudge} (U)`} aria-label={COPY.smudge} aria-pressed={tool.use === "smudge"} onClick={() => choose("smudge")}><SmudgeIcon /></button>
            <button className="square" title={`${COPY.dropper} (I)`} aria-label={COPY.dropper} aria-pressed={tool.use === "dropper"} onClick={() => choose("dropper")}><DropperIcon /></button>
            <button className="square" title={COPY.undo} aria-label={COPY.undo} disabled={!steps.undo} onClick={undo}><UndoIcon /></button>
            <button className="square" title={COPY.redo} aria-label={COPY.redo} disabled={!steps.redo} onClick={redo}><RedoIcon /></button>
            <button ref={historyButton} className="square" title={COPY.history} aria-label={COPY.history} aria-pressed={historyOpen} aria-expanded={historyOpen} onClick={() => { setLevelsOpen(false); setHistoryOpen((o) => !o); }}><HistoryIcon /></button>
            <button className="square" title={`${COPY.mirror} (M)`} aria-label={COPY.mirror} aria-pressed={mirror} onClick={() => setMirror(!mirror)}><MirrorIcon /></button>
            <button className="square" title={`${COPY.lasso} (L)`} aria-label={COPY.lasso} aria-pressed={lasso} onClick={() => choose("lasso")}><LassoIcon /></button>
          </div>
          {keeps ? <div className="group">
            <div className="heading"><span>{COPY.inkColour}</span><span className="status plain">{ink}</span></div>
            <ColourBar label={COPY.inkColour} value={ink} onChange={(hex) => { setInk(hex); setTool((t) => ({ ...t, use: toPaint(t.use) })); }} />
            <p className="about">{COPY.keptAbout}</p>
            <LayerBlend doc={doc} layer={layer} change={setDoc} />
          </div> : <div className="group">
            <div className="heading"><span>{COPY.shade}</span><span className="status plain">{shadeName}</span><button className="bare" title={COPY.materialsOpen} aria-label={COPY.materialsOpen} onClick={() => openMaterials(layer.palette)}><SlidersIcon /></button></div>
            <div className="shades" role="group" aria-label={COPY.shades}>
              {marks.map((x) => <button key={x.id} className="shadebox" style={{ background: rampCss(ramp, x.at * 255) }} aria-pressed={x.id === shadeOn?.id} aria-label={x.name} title={x.name} onClick={() => setTool((t) => ({ ...t, shade: Math.round(x.at * 255), use: toPaint(t.use) }))} />)}
            </div>
            <RampStrip bare ramps={[ramp]} marks={marks} at={shadeless ? undefined : tool.shade / 255} label={COPY.shade} pick={(at) => setTool((t) => ({ ...t, shade: Math.round(at * 255), use: toPaint(t.use) }))} />
          </div>}
          <div className="group">
            <div className="heading">
              <span>{COPY.brush}</span>
            </div>
            {tool.use === "paint" && <BrushPicker value={tool.tip} onChange={chooseTip} />}
            <div className="brushpreview" aria-hidden="true">
              {(() => {
                const d = Math.min(40, Math.max(4, tool.size));
                const core = (1 - tool.soft) * 90;
                const span = 100 - core;
                const col = tool.use === "erase" ? "255,255,255" : layer.mask ? "148,118,224" : (() => { const i = Math.min(255, Math.max(0, Math.round(tool.shade))) * 4; return `${ramp[i]},${ramp[i + 1]},${ramp[i + 2]}`; })();
                const grad = tool.soft > 0.05
                  ? `radial-gradient(circle, rgba(${col},1) 0%, rgba(${col},1) ${core.toFixed(0)}%, rgba(${col},${(1 - tool.soft * 0.35).toFixed(2)}) ${(core + span * 0.4).toFixed(0)}%, rgba(${col},${(1 - tool.soft * 0.75).toFixed(2)}) ${(core + span * 0.7).toFixed(0)}%, rgba(${col},0) 100%)`
                  : `radial-gradient(circle, rgba(${col},1) 0%, rgba(${col},1) ${core.toFixed(0)}%, rgba(${col},0) 100%)`;
                return (
                  <span
                    className="brushdab"
                    style={{
                      width: `${d}px`,
                      height: `${d}px`,
                      opacity: Math.max(0.2, strength),
                      background: grad,
                    }}
                  />
                );
              })()}
            </div>
            {slider(COPY.size, sizeToSlider(tool.size), 0, 1000, (v) => setTool({ ...tool, size: sliderToSize(v) }), `${tool.size}px`)}
            {slider(COPY.soft, Math.round(tool.soft * 100), 0, 100, (v) => setTool({ ...tool, soft: v / 100 }), `${Math.round(tool.soft * 100)}%`)}
            {slider(COPY.strength, Math.round(strength * 100), 5, 100, (v) => setTool({ ...tool, [strengthOf(tool.use)]: v / 100 }), `${Math.round(strength * 100)}%`)}
          </div>
          <div className="group nowdrawing">
            <div className="heading">
              <span>{[part.name, option?.name, part.layers.length > 1 ? layer.name : undefined].filter(Boolean).join(" · ")}</span>
              <button className="bare" aria-haspopup="menu" title={COPY.menuFor(layer.name)} aria-label={COPY.menuFor(layer.name)} onClick={(e) => openCtx(e, { kind: "layer", id: layer.id })}><MoreIcon /></button>
            </div>
            <canvas ref={grey} className="grey" onContextMenu={(e) => openCtx(e, { kind: "layer", id: layer.id })} width={CELL * 2} height={tall(CELL * 2)} />
            {(layer.mask || layer.palette === "lipstick") && part.layers.length > 1 && (
              <button className="small withicon" disabled={!target} onClick={guessMask}><MaskIcon /><span>{layer.mask ? COPY.guessOpening : COPY.guessLipstick}</span></button>
            )}
            <button ref={levelsButton} className="small withicon" disabled={!target || keeps} aria-pressed={levelsOpen} aria-expanded={levelsOpen} onClick={() => (levelsOpen ? setLevelsOpen(false) : openLevels())}><LevelsIcon /><span>{COPY.levels}</span></button>
            <div className="pair">
              <button className="small withicon" disabled={!target} title={keeps ? COPY.openKeptAbout : COPY.openPictureAbout} onClick={() => picker.current?.click()}><ImportIcon /><span>{COPY.importIt}</span></button>
              <button className="small withicon" disabled={!target} title={keeps ? COPY.exportKeptAbout : COPY.exportAbout} onClick={() => void saveGrey()}><ExportIcon /><span>{COPY.exportIt}</span></button>
            </div>
          </div>
        </aside>
      )}

      <main className="middle">
        <div className={`stage${mode === "draw" && comparing ? " away" : ""}`} ref={stage} onPointerDownCapture={stageDown} onPointerMoveCapture={stageMove} onPointerUpCapture={stageUp} onPointerCancelCapture={stageUp}>
          <div className="sheet" ref={sheet} style={{ ...(mode === "draw" && showing.alone && blendOf(material) !== "normal" && hiddenWorn === wornSlots - 1 ? { background: tone.colour } : {}), transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.z})` }}>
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
            onContextMenu={(e) => { const by = (e.nativeEvent as PointerEvent).pointerType; if (mode === "draw" && by !== "touch" && by !== "pen") openCtx(e, { kind: "canvas" }); else e.preventDefault(); }}
          />
          {mode === "draw" && trace?.visible && trace.placement === "above" && <TraceStageImage trace={trace} width={W} height={H} />}
          {mode === "draw" && trace?.visible && traceMove && <TraceMover trace={trace} width={W} change={patchTrace} />}
          {mode === "draw" && loop && (
            <svg className="lassoloop" viewBox={`0 0 ${doc.width} ${doc.height}`} preserveAspectRatio="none" aria-hidden="true">
              <polygon points={loop.map(([x, y]) => `${x},${y}`).join(" ")} className="under" />
              <polygon points={loop.map(([x, y]) => `${x},${y}`).join(" ")} />
            </svg>
          )}
          {mode === "draw" && mirror && <div className="mirrorline" style={{ left: `${mirrorAt * 100}%` }} />}
          {mode === "draw" && doc.guide?.on && <GuideLines guide={doc.guide} width={W} height={H} z={zoom.z} move={guideMove} change={setGuide} />}
          </div>
          {mode === "draw" && [0, ...(mirror ? [1] : [])].map((i) => <div key={i} className="brushring" ref={(el) => { rings.current[i] = el; }} />)}
          {mode === "draw" && <button className="square onstage second" title={`${COPY.guide} (G)`} aria-label={COPY.guide} aria-pressed={!!doc.guide?.on} aria-expanded={guideOpen} onClick={() => { setLevelsOpen(false); setGuideOpen(!guideOpen); }}><RulerIcon /></button>}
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
          {mode === "draw" && <button className="square onstage" title={COPY.randomAround(part.name)} aria-label={COPY.randomAround(part.name)} onClick={() => setDoc({ ...doc, character: around(doc, part) })}><DiceIcon /></button>}
          <div className="zoombar onstage">
            <button className="square" title={COPY.move} aria-label={COPY.move} aria-pressed={moving} onClick={() => choose("move")}><MoveIcon /></button>
            <button className="square" title={COPY.zoomOut} aria-label={COPY.zoomOut} disabled={zoom.z <= MIN_ZOOM} onClick={() => zoomTo(zoom.z / 1.5)}>−</button>
            <input type="range" aria-label={COPY.zoom} min={MIN_ZOOM * 100} max={MAX_ZOOM * 100} value={Math.round(zoom.z * 100)} onChange={(e) => zoomTo(Number(e.target.value) / 100)} />
            <button className="square" title={COPY.zoomIn} aria-label={COPY.zoomIn} disabled={zoom.z >= MAX_ZOOM} onClick={() => zoomTo(zoom.z * 1.5)}>+</button>
            <span className="num">{Math.round(zoom.z * 100)}%</span>
            <button className="square" title={COPY.fit(Math.round(zoom.z * 100))} aria-label={COPY.fit(Math.round(zoom.z * 100))} disabled={zoom.z === 1 && !zoom.x && !zoom.y} onClick={() => setZoom(NO_ZOOM)}><FitIcon /></button>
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
        {mode === "draw" && comparing && <Crowd count={guests.length} small={small} size={{ width: 320, height: tall(320) }} choose={(i) => { setDoc((d) => withGuest(d, part, wearing(d, guests[i]!, part, option))); setComparing(false); }} />}
        {mode === "draw" && !comparing && (
          <div className="seeing">
            <div className="pill" role="group" aria-label={COPY.showOnCanvas}>
              <button className="small" aria-pressed={isWhole(showing)} title={`${COPY.wholeCharacter} (S)`} onClick={() => setShowing(WHOLE_CHARACTER)}>{COPY.wholeCharacter}</button>
              <button className="small" aria-pressed={isJustThis(showing, part.id, doc)} title={`${COPY.showOnlyIt(part.name)} (S)`} onClick={() => setShowing((s) => justThis(part.id, doc, s))}>{COPY.justThis}</button>
            </div>
            <div className="pill" role="group" aria-label={COPY.showAs}>
              <button className="small" aria-pressed={!greyView} title={`${COPY.inColour} (C)`} onClick={() => setGreyView(false)}>{COPY.inColour}</button>
              <button className="small" aria-pressed={greyView} title={`${COPY.inGrey} (C)`} onClick={() => setGreyView(true)}>{COPY.inGrey}</button>
            </div>
            <HeaderMenu up icon={<span className="plusmark">+</span>} label={COPY.newThing} title={COPY.newThingAbout} open={menu === "new"} setOpen={(open) => setMenu(open ? "new" : undefined)}>
              {groupsOf(doc, doc.parts).map((g) => (
                <Fragment key={g.name ?? ""}>
                  {g.name && <div className="heading"><span>{g.name}</span></div>}
                  {g.parts.map((p) => <MenuItem key={p.id} label={COPY.newOne(oneOf(p))} close={closeMenu} act={() => { if (p.id !== part.id) choosePart(p); addOption(undefined, p); setSideTab("draw"); setPanelOpen(true); }} />)}
                </Fragment>
              ))}
            </HeaderMenu>
          </div>
        )}
        {mode === "draw" && (
          <People
            cast={castOf(doc)} small={small} size={{ width: CELL, height: tall(CELL) }} closeUp={closeUp} setCloseUp={setCloseUp} comparing={comparing} compare={toggleCompare}
            choose={(i) => {
              setShowing(WHOLE_CHARACTER);
              setGreyView(false);
              if (i !== castOf(doc).on) setDoc((d) => withPerson(d, i, part, option));
            }}
            keep={(i) => setDoc((d) => withKept(d, i))} menu={(e, i) => openCtx(e, { kind: "person", i })}
            roll={() => (comparing ? newGuests() : setDoc((d) => ({ ...d, cast: rolled(d) })))}
          />
        )}
      </main>

      {panelOpen && sideTab === "kit" ? (
          <KitPanel
            tabs={sideTabs} doc={doc} part={part} isDrawn={isDrawn} colours={colourActions} small={small}
            act={{
              draw: (p, o) => {
                if (p.id !== part.id) choosePart(p);
                if (o) { setCharacter((c) => (p.many ? (wornOf(c, p).some((w) => w.id === o.id) ? c : toggled(c, p, o.id)) : withPick(c, p.id, o.id))); setDrawnId(o.id); }
                setSideTab("draw");
              },
              newOption: (p) => { if (p.id !== part.id) choosePart(p); addOption(undefined, p); setSideTab("draw"); },
              palette: (p, l, id) => (id ? changeColours((d) => withLayerPalette(d, l, id)) : ownPalette(p, l)),
              settings: (p) => { if (p.id !== part.id) choosePart(p); setSettings({}); },
              shades: openMaterials,
              keep: (l, keep) => void keepLayer(l, keep),
              menu: openCtx,
              newPart: (folder) => setAdding({ folder }),
              change: (f) => setDoc(f),
              newFolder: () => void ask.name(COPY.nameFolder, "").then((name) => name?.trim() && setDoc((d) => withNewFolder(d, name))),
            }}
          />
      ) : panelOpen && sideTab === "draw" ? (
          <BuilderPanel
            tabs={sideTabs}
            doc={doc} part={part} layer={layer} option={option} open={slotOpen} setOpen={setSlotOpen}
            folded={foldedGroups} foldGroup={(name) => setFoldedGroups(flipped(foldedGroups, name))}
            unseen={unseen} alone={showing.alone?.by} reference={reference?.partId === part.id ? reference.optionId : undefined} canDraw={!!target}
            small={small} thumb={THUMB} colours={slotColours()}
            act={{
              fold: () => setPanelOpen(false), layerOrder: () => setOrdering(true), addSlot: () => setAdding({}),
              keepFolder: (name) => setDoc((d) => withKeptFolder(d, name)), newFolder: () => void ask.name(COPY.nameFolder, "").then((name) => name?.trim() && setDoc((d) => withNewFolder(d, name))),
              choose: choosePart, settings: () => setSettings({}), hide: (ids) => setShowing((s) => withEyes(doc, s, ids)), hideLayer: (id) => setShowing((s) => withLayerEye(s, id)), only,
              tap: tapOption, takeOff: () => setCharacter((c) => withPick(c, part.id, null)), newOption: () => addOption(),
              duplicate: () => option && addOption(option),
              guide: () => option && setReference(reference?.optionId === option.id ? undefined : { partId: part.id, optionId: option.id }),
              newLayer: () => void newOptionLayer(),
              rename: () => option && void renameOption(part, option), clear: () => void clearLayer(), remove: () => option && void deleteOption(part, option),
              menu: openCtx,
              toFolder: (id, name) => setDoc((d) => inFolder(d, id, name)),
              reorder: (fromId, toId) => setDoc((d) => {
                const fromIdx = d.parts.findIndex((x) => x.id === fromId), toIdx = d.parts.findIndex((x) => x.id === toId);
                if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return d;
                const target = d.parts[toIdx]!, moved = { ...d.parts[fromIdx]!, group: target.group };
                const parts = d.parts.filter((x) => x.id !== fromId);
                parts.splice(toIdx, 0, moved);
                // Also move the slot's drawn layers in `stack` relative to the target slot's layers (keeping Back hair at the back).
                const moveIds = moved.layers.filter((l) => !l.mask && l.name.toLowerCase() !== "back").map((l) => l.id);
                const targetIds = target.layers.filter((l) => !l.mask).map((l) => l.id);
                if (!moveIds.length || !targetIds.length) return { ...d, parts };
                const rest = d.stack.filter((id) => !moveIds.includes(id));
                const anchor = fromIdx < toIdx
                  ? Math.max(...targetIds.map((id) => rest.indexOf(id))) + 1
                  : Math.min(...targetIds.map((id) => rest.indexOf(id)).filter((i) => i >= 0));
                if (anchor < 0) return { ...d, parts };
                rest.splice(anchor, 0, ...moveIds);
                return { ...d, parts, stack: rest };
              }),
            }}
          />
      ) : !panelOpen ? (
          <aside className="side strip">
          <button className="square" title={COPY.showPanel} aria-label={COPY.showPanel} aria-expanded={false} onClick={() => setPanelOpen(true)}><FoldOutIcon /></button>
          {stripAxis && stripAxis !== SKIN && (() => {
            const list = listFor(doc, stripAxis), on = colourOf(doc, character, stripAxis).id;
            return (
              <Fragment>
                <span className="rule" />
                {list.colours.map((c) => <button key={c.id} className="dot" style={{ background: c.colour }} title={c.name} aria-label={c.name} aria-pressed={c.id === on} onContextMenu={(e) => colourActions.menu(e, stripAxis, c.id)} onClick={(e) => (c.id === on ? colourActions.edit(list.id, c.id, e.currentTarget.getBoundingClientRect()) : colourActions.pick(stripAxis, c.id))} />)}
                <button className="dot plus" title={COPY.addColour} aria-label={COPY.addColour} onClick={(e) => colourActions.add(stripAxis, e.currentTarget.getBoundingClientRect())}>+</button>
              </Fragment>
            );
          })()}
          <span className="rule" />
          <button className="square" title={COPY.compare} aria-label={COPY.compare} aria-pressed={comparing} onClick={toggleCompare}><GridIcon /></button>
          <button className="square" title={COPY.layerOrder} aria-label={COPY.layerOrder} onClick={() => setOrdering(true)}><LayersIcon /></button>
          <button className="square" title={COPY.partSettings(part.name)} aria-label={COPY.partSettings(part.name)} onClick={() => setSettings({})}><GearIcon /></button>
          </aside>
      ) : (
        <aside className="side">
          {sideTabs}
          <div className="pair">
            <button className="withicon" onClick={() => setDoc({ ...doc, character: randomCharacter(doc) })}><DiceIcon /><span>{COPY.random}</span></button>
            <button className="withicon" onClick={savePicture}><ExportIcon /><span>{COPY.savePicture}</span></button>
          </div>
          <div className="pill" role="group" aria-label={COPY.buildView}>
            <button className="small" aria-pressed={!forPlayer} onClick={() => setForPlayer(false)}>{COPY.viewAll}</button>
            <button className="small" aria-pressed={forPlayer} title={COPY.viewPlayerAbout} onClick={() => setForPlayer(true)}>{COPY.viewPlayer}</button>
          </div>
          {forPlayer && charactersOf(doc) < 2 && <p className="about">{COPY.nothingForPlayer}</p>}

          {buildGroups(doc).map((g, gi, all) => {
            const theirs = new Set(playerAxes(doc));
            const list = g.parts.map((p) => {
              const wornPart = wornOf(character, p);
              const isBlush = p.layers.some((l) => l.clipToHead && l.makeupMask);
              const hasLipMask = p.layers.length > 1 && p.layers.some((l) => l.makeupMask || l.palette === "lipstick");
              const lipOn = hasLipMask && (character.fades?.[p.id] ?? 0) > 0;
              const showMakeupControls = isBlush ? wornPart.length > 0 : hasLipMask ? lipOn : true;
              const fadePct = Math.round((character.fades?.[p.id] ?? (isBlush ? 0.35 : hasLipMask ? 0 : 1)) * 100);
              // For the player: only what is theirs to change, and nothing of how it is made.
              const mine = (a: string) => !forPlayer || theirs.has(a);
              const shared = (sharedAt.slot.get(p.id) ?? []).filter(mine), own = showMakeupControls ? p.layers.filter((l) => !l.mask && hasOwnColour(doc, l) && mine(l.id)) : [];
              const switches = p.layers.filter((l) => l.optional && !l.mask), picks = !forPlayer || playerPicks(p);
              if (forPlayer && !picks && !switches.length && !shared.length && !own.length) return null;
              return (
            <div className="group" key={p.id}>
              <div className="heading">
                <span>{p.name}</span>
                {hasLipMask && !forPlayer && (
                  <button className="small" aria-pressed={lipOn} onClick={() => setCharacter((c) => ({ ...c, fades: { ...c.fades, [p.id]: lipOn ? 0 : 0.65 } }))}>
                    {lipOn ? "Lipstick: On" : "+ Lipstick"}
                  </button>
                )}
              </div>
              {!forPlayer && sharedAt.elsewhere(p).map((said) => <p className="about" key={said}>{said}</p>)}
              {shared.map((a) => (canLock(doc, a)
                ? <ColourPick key={a} doc={doc} character={character} axis={a} title={axisName(doc, a)} actions={colourActions} after={hairLock(a)} locked={isLocked(doc, character, a) ? COPY.lockedTo(materialName(lockedTo(doc, a)!)) : undefined} />
                : colourPick(a)))}
              {own.map((l) => colourPick(l.id, own.filter((x) => x.palette === l.palette).length > 1 ? `${materialName(materialOf(doc, l))} · ${l.name}` : materialName(materialOf(doc, l))))}
              {p.fades && showMakeupControls && !forPlayer && slider(COPY.partStrength, isBlush ? Math.min(50, Math.max(20, fadePct)) : fadePct, isBlush ? 20 : 0, isBlush ? 50 : 100, (v) => setCharacter((c) => ({ ...c, fades: { ...c.fades, [p.id]: v / 100 } })), `${isBlush ? Math.min(50, Math.max(20, fadePct)) : fadePct}%`)}
              {switches.length > 0 && (
                <div className="wrap">
                  {switches.map((l) => { const on = !isOff(character, l); return <button key={l.id} className="small" aria-pressed={on} onClick={() => setCharacter((c) => withSwitch(c, l.id, !on))}>{(on ? COPY.switchOn : COPY.switchOff)(l.name)}</button>; })}
                </div>
              )}
              {picks && (
              <div className="tiles">
                {p.canBeEmpty && !p.many && (
                  <button className="option" aria-pressed={!pickOf(character, p)} onClick={() => setCharacter((c) => withPick(c, p.id, null))}>
                    <span className="empty" /><span>{COPY.none}</span>
                  </button>
                )}
                {p.options.map((o) => (
                  <button key={o.id} className="option" aria-pressed={wornPart.some((w) => w.id === o.id)} onClick={() => setCharacter((c) => (p.many ? toggled(c, p, o.id) : withPick(c, p.id, o.id)))}>
                    <canvas width={THUMB} height={THUMB} ref={small(`build:${o.id}`)} /><span>{o.name}</span>
                  </button>
                ))}
              </div>
              )}
            </div>
              );
            });
            const name = g.name, folderAxes = (sharedAt.folder.get(gi) ?? []).filter((a) => !forPlayer || theirs.has(a));
            if (forPlayer && !folderAxes.length && list.every((x) => x === null)) return null;
            // What the whole folder shares comes first in it: a colour most of its slots take, and the shoulders' width.
            const shared = (
              <Fragment key={`shared:${gi}`}>
                {folderAxes.map((a) => colourPick(a))}
                {sharedAt.warp === gi && !forPlayer && (
            <div className="group">
                  <div className="heading">
                    <span>{COPY.shoulders}</span>
                    <button className="small" disabled={!character.build} onClick={() => setCharacter((c) => ({ ...c, build: undefined }))}>{COPY.reset}</button>
                  </div>
                  <label className="row nolabel">
                    <input type="range" aria-label={COPY.buildAbout} min={MIN_BUILD} max={MAX_BUILD} value={clampBuild(character.build ?? 0)} onChange={(e) => setCharacter((c) => ({ ...c, build: Number(e.target.value) || undefined }))} />
                    <span className="num">{`${(character.build ?? 0) > 0 ? "+" : ""}${character.build ?? 0}%`}</span>
                  </label>
                </div>
                    )}
              </Fragment>
            );
            if (!name) return [shared, ...list];
            const open = !foldedGroups.has(name);
            return (
              <div className="buildgroup" role="group" aria-label={name} key={`group:${name}`}>
                <div className="buildhead">
                  <button className="bare" aria-expanded={open} onClick={() => setFoldedGroups(flipped(foldedGroups, name))}>{open ? <ChevronDownIcon /> : <ChevronRightIcon />}<span>{name}</span></button>
                  {!forPlayer && <button className="bare move" title={COPY.moveUp} aria-label={`${name}: ${COPY.moveUp}`} disabled={!all[gi - 1]?.name} onClick={() => setDoc((d) => movedInBuild(d, name, -1))}><ChevronUpIcon /></button>}
                  {!forPlayer && <button className="bare move" title={COPY.moveDown} aria-label={`${name}: ${COPY.moveDown}`} disabled={gi === all.length - 1} onClick={() => setDoc((d) => movedInBuild(d, name, 1))}><ChevronDownIcon /></button>}
                </div>
                {open && shared}
                {open && list}
              </div>
            );
          })}

          <div className="group">
            <div className="heading">
              <span>{COPY.characters}</span>
              <button className="small" onClick={() => void keepCharacter()}>{COPY.keepCharacter}</button>
            </div>
            <p className="about">{COPY.presetsAbout}</p>
            {doc.saved.map((s) => (
              <div className="kept" key={s.id}>
                <button className="small" onClick={() => setDoc({ ...doc, character: (({ id: _id, ...c }) => c)(s) })}>{s.name}</button>
                <button className="small" aria-label={COPY.deleteCharacter(s.name)} title={COPY.deleteCharacter(s.name)} onClick={() => void ask.confirm(COPY.askDelete(s.name), COPY.remove).then((yes) => yes && setDoc((d) => ({ ...d, saved: d.saved.filter((x) => x.id !== s.id) })))}>×</button>
              </div>
            ))}
          </div>
        </aside>
      )}

      {incoming && <ImportImages doc={incoming.doc} files={incoming.files} drawn={(key) => painting.has(key)} filled={filled} ask={ask} done={importImages} close={() => setIncoming(undefined)} />}
      {dropping && <div className="veil dropping">{COPY.importDrop}</div>}
      {tuning && (
        <Materials
          doc={doc} change={(to, key) => changeColours(to, key, COPY.ramp)} colourActs={colourActions} see={tuneOn} setSee={setTuneOn} only={tuneOnly} setOnly={setTuneOnly} id={tuning} choose={setTuning} ask={ask} small={small} ratio={W / H}
          undo={lastDone?.label === COPY.ramp ? undo : undefined} redo={nextUndone?.label === COPY.ramp ? redo : undefined}
          reroll={() => setTuneAs(randomCharacter(doc))} zoomed={tuneClose} setZoomed={setTuneClose} close={() => setTuning(undefined)}
        />
      )}
      {creating && <NewKit first={creating === "first"} create={(d) => void createKit(d)} readyMade={() => void openSample()} importKit={() => kitPicker.current?.click()} close={() => setCreating(undefined)} />}
      {sizing && <CanvasSize doc={doc} resize={resizeCanvas} close={() => setSizing(false)} />}
      {adding && <NewPart doc={doc} folder={adding.folder} ask={ask} add={addPart} close={() => setAdding(false)} />}
      {mode === "draw" && historyOpen && (
        <Beside button={historyButton} label={COPY.history}>
          <div className="heading"><span>{COPY.history}</span><button className="small" onClick={() => setHistoryOpen(false)}>{COPY.done}</button></div>
          {(() => {
            const list = painting.entries(), pos = painting.position;
            if (!list.length) return <p className="about">{COPY.historyEmpty}</p>;
            const jump = (n: number) => { stepped(painting.jumpTo(n)); };
            return (
              <div className="historylist" role="listbox" aria-label={COPY.history}>
                <button type="button" className={`historyopt${pos === 0 ? " on" : ""}`} onClick={() => jump(0)}><span>{COPY.historyStart}</span></button>
                {list.map((e) => (
                  <button key={e.index} type="button" className={`historyopt${pos === e.index ? " on" : ""}${e.undone ? " undone" : ""}`} onClick={() => jump(e.index)}>
                    <span>{e.label}</span>
                  </button>
                ))}
              </div>
            );
          })()}
        </Beside>
      )}
      {mode === "draw" && levelsOpen && !keeps && target && greys && (
        <Beside button={levelsButton} label={COPY.levels}>
          <div className="heading"><span>{COPY.levels}</span><button className="small" onClick={() => setLevelsOpen(false)}>{COPY.done}</button></div>
          <LevelsPanel levels={levels} greys={greys} base={baseAt(material)} set={(l: Levels | undefined) => setDoc((d) => withLevels(d, target, l))} />
        </Beside>
      )}
      {ctx && <ContextMenu x={ctx.x} y={ctx.y} rows={ctxRows()} close={closeCtx} />}
      {editing && listCalled(editing.listId) && <ColourEditor key={editing.visit} list={listCalled(editing.listId)!} editing={editing} change={changeColours} remove={() => { setDeleting(editing); setEditing(undefined); }} close={() => setEditing(undefined)} />}
      {deleting && listCalled(deleting.listId) && <DeleteColour doc={doc} list={listCalled(deleting.listId)!} colourId={deleting.colourId} change={changeColours} close={() => setDeleting(undefined)} />}
      {settings && <PartSettings doc={doc} part={part} at={settings.at} deleteSlot={deleteSlot} setDoc={setDoc} changeColours={changeColours} keepLayer={(l, keep) => void keepLayer(l, keep)} forget={forget} ask={ask} openMaterials={openMaterials} ownPalette={ownPalette} openOrder={() => { setSettings(false); setOrdering(true); }} close={() => setSettings(false)} />}
      {ordering && <LayerOrder doc={doc} setDoc={setDoc} partId={part.id} close={() => setOrdering(false)} />}
      {!ready && <div className="veil clear" />}
      {askWindow}
    </div>
  );
}
