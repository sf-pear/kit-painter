import { OrderPreview } from "./OrderPreview";
import { featureAxis, paletteFor, linkColour, unlinkColour } from "./lists";
import { CloseButton } from "./CloseButton";
import { TIPS, canvasPaint, isStamp, painterFor, softOfTip, tipOf, widthOf, type Painters, type TipId } from "./brushes";
import { changeSets, holdPics, ownBrush, useOwnSets } from "./brushes/own";
import { withBrushNamed, withSetNamed, withoutBrush, withoutSet } from "./brushes/sets";
import { BrushPicker, brushName } from "./BrushPicker";
import { BrushStroke } from "./BrushStroke";
import { maskFrom, trimmed } from "./paint/auto-mask";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { baseAt, blendOf, hexRgb, isKept, rampCss } from "./paint/ramp";
import { MAX_STEPS, Painting } from "./paint/painting";
import { Steps } from "./paint/steps";
import { changedAt, drawingsMoved, lookingAt, savedAt, spotOf, stepTo, stillThere, strays, type ChangeKit, type Spot } from "./stepping";
import { keyHint, listenForEscape, listenForKeys, listenForSpace, tip, watchHolds, type KeyId } from "./keys";
import { pngOf, type Brush } from "./paint/surface";
import { commonGrey, greysOf, levelsTable, unlevelled, type Levels } from "./paint/levels";
import { LevelsPanel } from "./LevelsPanel";
import { People } from "./People";
import { around, castOf, crowd, models, rolled, wearing, withGuest, withKept, withNewPerson, withPerson, bareOn, seenOn, usersOf } from "./people";
import { ImportImages, type Import } from "./ImportImages";
import { droppedFiles, pickedFiles, type Incoming } from "./import-names";
import { createToneMapper, type Crop } from "./paint/tone-map";
import { carriedFrom, carryOf, edgesOf, type Carry } from "./paint/snap";
import { read, remove, write } from "./store";
import { dropDeleted, dropKept, keep, noteDeleted, readKept } from "./kept";
import { keepsShowing, layerCalled, DEFAULT_BUILD_BAND, FORMAT, START, clampBuild, clipOf, withMask, withLayerInBuild, withoutLayer, canDeleteLayer, inFolder, movedFolder, renamedFolder, ungrouped, withKeptFolder, withKeptPart, withNewCategory, newFeature, withPlanned, defaultCharacter, drawnCharacter, ownLayers, fadeIds, backAt, withFades, layerFade, withoutPart, isMakeupLayer, materialOf, greyOf, withKeep, brushRamp, greyRamp, withLevels, withoutStrayLevels, pickOf, swapWorn, pictureKey, pictureKeys, drawnOnOf, snapOf, withDrawnOn, readKitFile, skinOf, stackOf, toggled, wearingOnly, withPick, wornOf, type Character, type Doc, type KitEntry, type KitFile, type Layer, type Option, type Part, fadeOf, movedInBuild, artworkLayer, artworkLayers, hasLayer, layersOf, withNewLayer, withBlankOption, drawingOption, withoutOption, isOff, isOn } from "./kit";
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
import { KitCharacters, KitFeature, KitFeatures, KitOrder, KitPalettes, KitPerson, type KitOn } from "./KitPanel";
import { BuildGame } from "./BuildGame";
import { Crumbs } from "./Crumbs";
import { ComparePanel, PalettePanel } from "./ColourPanels";
import { Check } from "./Check";
import { LayoutMenu, Sidebar, usePanelDrag, type PanelBody } from "./Sidebar";
import { SIDES, START_LAYOUTS, isOpen, readLayouts, savedAs, withSide, type Layout, type Layouts, type PanelId } from "./layouts";
import { ColourBar } from "./ColourDot";
import { COPY, materialName } from "./copy";
import { RampStrip, marksOf } from "./RampStrip";
import { readSampleKit } from "./sample";
import { exportForGodot } from "./export";
import { LayerBlend } from "./LayerBlend";
import type { PaletteActs } from "./PaletteDropdown";
import { AddLayer, CanvasPanel, LayersPanel, type ListProps } from "./LayerLists";
import { exportPicrew, make, planPngs, planRenpy } from "./export-images";
import { exportPsd } from "./export-psd";
import { LayerWindow } from "./PartSettings";
import { NewPart } from "./NewPart";
import { axisName, ColourEditor, DeleteColour, type ColourActions, type Editing } from "./ColourLists";
import { menuRows, type MenuOn } from "./menus";
import { NO_TRAIL, leftFrom, samePlace, stepFrom, type Place, type Trail, type Way } from "./places";
import { canHide, previewOf, type Preview, WHOLE_CHARACTER, drawnIn, folderKey, showOnly, unseenOf, withEyes, withKeptEyes, withLayerEye, type Showing } from "./showing";
import { SKIN, everyCharacter, axesOf, axisOf, newPalette, withFeaturePalette, withPaletteOn, withoutUnused, withFirstColour, drawingMaterial, colourOf, listFor, newColourName, withColourAt, withColours, withCopy, withLayerPalette, withPicked, type ColourList } from "./lists";
import { download } from "./download";
import { Materials } from "./Materials";
import { PEOPLE, comparisons, lineupOf, type CompareBy, type Lineup } from "./comparing";
import { History } from "./History";
import { nameOnHold } from "./holdname";
import { MoreButton, type OpenMenu } from "./MoreButton";
import { keepPageStill, keepPencilDragging } from "./pencil";
import { Touches } from "./touches";
import { FinishButtons, SelectOptions, TransformOptions } from "./ToolOptions";
import { SelectOverlay, useSelecting } from "./useSelecting";
import { keptMask, within } from "./edit/piece";
import { placingOf } from "./paint/placing";
import { CheckerIcon, EyeIcon, EyeOffIcon, MinusIcon, PlusIcon, PointerIcon, SideBottomIcon, SideLeftIcon, SideRightIcon, DropperIcon, ExportIcon, HistoryIcon, ImportIcon, MaskIcon, PencilIcon, SmudgeIcon, LassoIcon, TransformIcon, RulerIcon, BrushIcon, BurnIcon, DodgeIcon, LiquifyIcon, DiceIcon, EraserIcon, FitIcon, HandIcon, RedoIcon, UndoIcon, BackIcon, ForwardIcon } from "./icons";
import { WHOLE, clampView, cropOfView, type View } from "./view";
import { Crowd } from "./Crowd";

/** How much of a drawing something may hide before it comes off in a picture of it. */
const COVERED = 0.2;
const CELL = 192;
const THUMB = 144;
/** How full the browser's room is before the kit switcher says so. */
const LOW_ROOM = 0.8;

/**
 * A touch this wide or tall (CSS px) is a resting palm, not a fingertip: fingertips on an iPad report 40 to 60.
 * The same limit, and the same rules while a pen is down, as Pixel Forge's canvas.
 */
const PALM_PX = 100;
/** How far (CSS px) a finger moves before it paints. */
const FINGER_SLACK = 5;
const NO_ZOOM = { z: 1, x: 0, y: 0 };
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 16;
/** Quick-Mask tint ramp (soft purple) shown over the character while a mask is painted. */
/** What the picker is over. */
const PICK_TINT = Uint8Array.from({ length: 256 * 4 }, (_, i) => [255, 214, 51, 255][i & 3]!);
const MASK_TINT = Uint8Array.from({ length: 256 * 4 }, (_, i) => [148, 118, 224, 255][i & 3]!);
/** The grey a layer is started with: where its material shows the picked colour itself. */
const baseShade = (doc: Doc, l: Layer) => Math.round(baseAt(drawingMaterial(doc, l)) * 255);
/** The grey the brush starts with on a layer. Lines along the eye (eyelashes, liner) start on the darkest: the material's own colour can be as pale as the face. */
const startShade = (doc: Doc, l: Layer) => (l.snap ? Math.round(drawingMaterial(doc, l).shades[0]!.at * 255) : baseShade(doc, l));
/** What a drag on the canvas does. */
type Use = Brush["kind"] | "select" | "transform" | "move" | "dropper" | "pick";
/** What the Palettes window shows a palette on. */
type TuneOn = { part: string; option?: string | undefined; layer?: string | undefined };
/** `retouch`: the strength of dodge and burn, which want far less than the brush. `push`: liquify's. */
/** `tip`: which of the brushes. */
type Tool = { use: Use; tip: TipId; size: number; soft: number; strength: number; retouch: number; push: number; shade: number };
/** Which of its strengths a tool uses. */
const strengthOf = (use: Use) => (use === "dodge" || use === "burn" ? "retouch" : use === "push" ? "push" : "strength");
/** A shade was picked: back to the brush from the tools that don't paint with one. Select, Transform and Hand stay. */
const toPaint = (use: Use): Use => (use === "select" || use === "transform" || use === "move" ? use : "paint");
/** The tools that work with a brush: they have a size, a soft edge and a flow. */
const hasBrush = (use: Use): use is Brush["kind"] => use === "paint" || use === "erase" || use === "smudge" || use === "push" || use === "dodge" || use === "burn";
/** The smallest circle shown round the pointer, in screen pixels. */
const SMALLEST_RING = 5;
/** How near Close up goes: something tiny keeps a little of the face round it. */
const CLOSEST = 4;
/** How long one frame may spend on a stroke (liquify with a big brush): the rest waits for the next. */
const WORK_MS = 6;
/** How often the small pictures follow a stroke. */
const SMALLS_MS = 150;
const START_TOOL: Tool = { use: "paint", tip: "ink", size: TIPS.ink.size, soft: softOfTip("ink"), strength: 1, retouch: 0.2, push: 1, shade: baseShade(START, START.parts[0]!.layers[0]!) };
/** The zoom's slider: each part of it zooms by as many times, so half as big is as easy to reach as twice. */
const zoomToSlider = (z: number) => Math.round((Math.log(z / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM)) * 1000);
const sliderToZoom = (v: number) => MIN_ZOOM * (MAX_ZOOM / MIN_ZOOM) ** (v / 1000);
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
  /** The place: Kit says what there is, Draw paints it, Build tries it. */
  const [sideTab, setSideTab] = useState<"kit" | "draw" | "build">("draw");
  const inDraw = sideTab === "draw";
  /** What is picked in Kit; nothing: the kit itself. */
  const [kitOn, setKitOn] = useState<KitOn>({});
  /** Build: whether a character is being made, and the kept one it is, where it is one. */
  const [started, setStarted] = useState(false), [changing, setChanging] = useState<string>();
  /** Who is being made in Build, and the feature chosen there. Nothing Build does shows in Draw. */
  const [playing, setPlaying] = useState<Character>(), [playAt, setPlayAt] = useState<string>();
  /** Build's own undo: what is tried on there is not the kit's. */
  const [tries] = useState(() => new Steps());
  /** Draw's panels: where each is, and the arrangements kept in this browser. */
  const [layouts, setLayouts] = useState<Layouts>(START_LAYOUTS);
  const layoutsRead = useRef(false), layout = layouts.now;
  useEffect(() => { void read<unknown>("layouts").then((kept) => { layoutsRead.current = true; if (kept) setLayouts(readLayouts(kept)); }); }, []);
  useEffect(() => { if (layoutsRead.current) void write("layouts", layouts); }, [layouts]);
  /** The checkers behind the drawing: dark, or light for dark drawings. Kept in this browser. */
  const [lightBack, setLightBack] = useState(false);
  useEffect(() => { void read<boolean>("light-back").then((kept) => { if (kept) setLightBack(true); }); }, []);
  const flipBack = () => { setLightBack(!lightBack); void write("light-back", !lightBack); };
  const setLayout = (to: (l: Layout) => Layout) => setLayouts((all) => ({ ...all, now: to(all.now) }));
  const panelDrag = usePanelDrag(setLayout);
  const [compareBy, setCompareBy] = useState<"colours" | "options">("colours");
  const [hiddenOrder, hideOrder] = useState(new Set<string>());
  /** The colour painted with on a layer that keeps its colours. */
  const [ink, setInk] = useState("#b03a2e");
  /** Colours the drawing is shown in while drawing, by colour list: only a view, the character wears what it wore. */
  const [tool, setTool] = useState<Tool>(START_TOOL);
  /** New each time a step is made, undone or redone. */
  const [steps, setSteps] = useState({});
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  /** Counts the changes to pictures, for what is worked out from their pixels. */
  const [edits, setEdits] = useState(0);
  /** The window for one layer is open; `at`: which. */
  const [settings, setSettings] = useState<false | { at: string }>(false);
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
  const [menu, setMenu] = useState<"kits" | "import" | "export" | "feature" | "option" | "layout">();
  const closeMenu = () => setMenu(undefined);
  /** The kits whose picture in the switcher is up to date; the open one's never counts as it. */
  const pictured = useRef(new Set<string>());
  /** Images on their way in, and the kit they are guessed against. */
  const [incoming, setIncoming] = useState<{ files: Incoming[]; doc: Doc }>();
  /** The Palettes window: which palette it is on, who its people are but for their colour, and whether they are seen close up. */
  const [tuning, setTuning] = useState<string>();
  const [tunePeople, setTunePeople] = useState<Character[]>([]);
  const [tuneClose, setTuneClose] = useState(true);
  /** How many undo steps there were when the window opened: it undoes only what came after. */
  const [tuneFrom, setTuneFrom] = useState(0);
  /** The colour changed by itself in the Palettes window. */
  const [tuneOnly, setTuneOnly] = useState<string>();
  /** What it is seen on: what it was opened from, or the feature it colours that has the most options. */
  const [tuneOn, setTuneOn] = useState<TuneOn>();
  /** What its pictures differ in. */
  const [tuneBy, setTuneBy] = useState<CompareBy>("own");
  const newModels = (id: string, from?: TuneOn) => {
    const d = now.current.doc, users = usersOf(d, id), wanted = (l: Layer) => !l.keep && materialOf(d, l).id === id;
    const isOn = (p: Part, o: Option) => layersOf(p, o).some((l) => !l.mask && wanted(l) && painting.has(pictureKey(o, l)));
    const p = users.find((x) => x.id === from?.part) ?? users[0];
    const its = p && (p.options.find((o) => o.id === from?.option) ?? (p.id === d.partId ? drawingOption(d, p) : pickOf(d.character, p)));
    const o = its && p && isOn(p, its) ? its : p?.options.find((x) => isOn(p, x)) ?? its ?? p?.options[0];
    setTuneOn(p && { part: p.id, option: o?.id, layer: from?.part === p.id ? from.layer : undefined });
    const seen = (c: Character, option: Option | undefined) => (p && option ? seenOn(d, c, p, option, covers, wanted) : c);
    setTunePeople([seen(d.character, o), ...models(d, id, PEOPLE, isOn, p).map((c) => seen(c, p && pickOf(c, p)))]);
  };
  const showPalette = (id: string, from?: TuneOn) => { newModels(id, from); setTuneBy("own"); setTuning(id); };
  const openMaterials = (id: string, selected?: string, from?: TuneOn) => {
    setSettings(false);
    setTuneFrom(painting.made);
    setTuneOnly(selected ?? now.current.doc.palettes.find(m => m.id === id)?.colours?.[0]?.id);
    showPalette(id, from);
  };

  const [askWindow, ask] = useAsk();
  /** The colour whose panel is open, and the one being deleted. */
  const [editing, setEditing] = useState<Editing>();
  const [deleting, setDeleting] = useState<{ listId: string; colourId: string }>();
  /** The drawing guide's little panel, and whether its lines are being dragged (nothing is painted meanwhile). */
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideMove, setGuideMove] = useState(false);
  const closeGuide = () => setGuideOpen(false);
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
  const setGuide = (patch: Partial<Guide>) => change((d) => ({ ...d, guide: { on: true, style: "stylised", ...d.guide, ...patch, changed: true } }), COPY.stepMoved(COPY.faceGuide), "guide");
  /** A style as it comes: the head and every line back where the style puts them. */
  const guideStyle = (style: GuideStyle) => change((d) => ({ ...d, guide: { on: true, style } }), COPY.faceGuide);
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
    put((d) => (d.guide ? { ...d, guide: { ...d.guide, preset: id, changed: false } } : d));
  };
  /** On another kind of canvas the lines come along, and the head is placed as the style places it. */
  const fromPreset = (p: GuidePreset, width: number, height: number): Guide => ({ on: true, ...p.guide, preset: p.id, ...(p.shape === shapeOf(width, height) ? {} : { top: undefined, chin: undefined, cx: undefined }) });
  const usePreset = (p: GuidePreset) => change((d) => ({ ...d, guide: fromPreset(p, d.width, d.height) }), COPY.faceGuide);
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
  /** The headings of slots folded away, in Draw and in Build. */
  const [foldedGroups, setFoldedGroups] = useState<ReadonlySet<string>>(new Set());
  /** The canvas as the plain grey that is really painted, instead of through the colour ramps. */
  const [greyView, setGreyView] = useState(true);
  /** The picture just chosen to draw on: for a moment everything else on the canvas is faint, so it shows. */
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef(0);
  const flashLayer = () => { setFlash(true); clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setFlash(false), 900); };
  /** Of a part worn several at once: the option being drawn. */

  const main = useRef<HTMLCanvasElement>(null);
  const grey = useRef<HTMLCanvasElement>(null);
  /** The small canvases: grid cells ("cell:<column>:<tone>") and option thumbnails ("option:<id>"). */
  const smalls = useRef(new Map<string, HTMLCanvasElement>());
  const small = (key: string) => (el: HTMLCanvasElement | null) => { if (el) { smalls.current.set(key, el); show(); } else smalls.current.delete(key); };
  /** What shows on the canvas while drawing: at first only the slot being drawn, on the base. */
  const [showing, setShowing] = useState<Showing>(WHOLE_CHARACTER);
  const [preview, setPreview] = useState<Preview>("character");
  const unseen = useMemo(() => unseenOf(doc, showing), [doc, showing]);
  const filtered = useMemo(() => unseenOf(doc, previewOf(doc, showing, preview)), [doc, showing, preview]);
  const now = useRef({ playing, ink, doc, tool, sideTab, preview, greyView, flash, hidden: filtered, reference, tuning, tuneOn, tunePeople, tuneClose, tuneOnly, tuneBy, comparing, guests, closeView: WHOLE });
  now.current = { ...now.current, playing, ink, doc, tool, sideTab, preview, greyView, flash, hidden: filtered, reference, tuning, tuneOn, tunePeople, tuneClose, tuneOnly, tuneBy, comparing, guests };
  /** The kit as it is from now on, seen at once. By itself for what is no step: what is picked, a kit opened. Anything else goes through `change`. */
  const put = (to: Doc | ((d: Doc) => Doc)) => { now.current.doc = typeof to === "function" ? to(now.current.doc) : to; setDoc(now.current.doc); };
  /** Goes up when something is taken hold of: what one drag, or one visit to a text box, does is one step. */
  const hold = useRef(0);
  useEffect(() => watchHolds(() => { hold.current++; }), []);
  const noted = () => setSteps({});
  /** The ends of the kit's step last undone or redone. */
  const stepEnds = useRef<{ from: Doc; to: Doc }>(undefined);
  painting.where = sideTab === "draw" ? "draw" : "kit";
  /** Every change to the kit, wherever it is made: one step, undone and redone in its turn. `key`: while something is held, changes with the same one are one step. */
  const change: ChangeKit = (edit, label, key) => {
    const before = now.current.doc, edited = edit(before);
    if (edited === before) return;
    const after = withoutStrayLevels(edited);
    put(after);
    for (const id of keepDrawings(before, after)) saveSoon(id);
    painting.note({
      key: key && `${key}:${hold.current}`, label, before, after,
      apply: (from, to) => {
        const ends = { from: from as Doc, to: to as Doc }, was = now.current.doc;
        stepEnds.current = ends;
        put(stepTo(was, ends.from, ends.to));
        keepDrawings(was, now.current.doc);
      },
    });
    dropDrawings(strays(painting.ids(), after, () => painting.held()));
    noted();
  };
  /** What is worked out from a picture, when it changed or went. */
  const forgetSeen = (id: string) => { boxes.current.delete(id); prints.current.delete(id); };
  /** The drawings deleted that undo can still bring back: they stay in this browser until it can't, or the kit is opened again. */
  const deleted = useRef(new Set<string>());
  const keepDrawings = (from: Doc, to: Doc) => {
    const { gone, back } = drawingsMoved(from, to);
    for (const id of gone) { mapper.dropLayer(id); forgetSeen(id); if (painting.has(id)) deleted.current.add(id); }
    for (const id of back) { deleted.current.delete(id); if (painting.has(id)) { stale.current.add(id); forgetSeen(id); } }
    if (gone.length || back.length) { void noteDeleted(kitId.current, [...deleted.current]); setEdits((n) => n + 1); }
    return back.filter((id) => painting.has(id));
  };
  /** Nothing can bring these back. */
  const dropDrawings = (ids: string[]) => {
    for (const id of ids) { painting.drop(id); mapper.dropLayer(id); forgetSeen(id); unsaved.current.delete(id); deleted.current.delete(id); void remove(stored(id)); }
    if (ids.length) void noteDeleted(kitId.current, [...deleted.current]);
  };

  const part = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  const character = doc.character;
  const worn = wornOf(character, part);
  const option = drawingOption(doc, part);
  // A layer only another option has can't be drawn on here: the front one this option has is.
  const availableLayer = artworkLayer(doc, part, option);
  const layer = availableLayer ?? part.layers[0]!;
  const target = option && availableLayer ? pictureKey(option, layer) : undefined;
  const wornSlots = doc.parts.filter((p) => wornOf(character, p).length).length;
  const hiddenWorn = doc.parts.filter((p) => unseen.has(p.id) && wornOf(character, p).length).length;
  const tone = colourOf(doc, character, SKIN);
  const material = drawingMaterial(doc, layer);
  /** Its pictures keep their own colours: no shades or levels, and the brush paints in a colour. */
  const keeps = isKept(material);
  const levels = target && !keeps ? doc.levels?.[target] : undefined;
  const ramp = brushRamp(doc, layer, greyView);
  /** The drawing the Palettes window shows its colours on. */
  const tunePart = tuning ? doc.parts.find((p) => p.id === tuneOn?.part) : undefined, tuneOption = tunePart?.options.find((o) => o.id === tuneOn?.option);
  const tuneLayers = tunePart && tuneOption ? layersOf(tunePart, tuneOption).filter((l) => !l.mask && !l.keep && materialOf(doc, l).id === tuning) : [];
  const tuneLayer = tuneLayers.find((l) => l.id === tuneOn?.layer) ?? tuneLayers.find((l) => tuneOption && painting.has(pictureKey(tuneOption, l))) ?? tuneLayers[0];
  const tuneTarget = tuneOption && tuneLayer && pictureKey(tuneOption, tuneLayer);
  /** The drawing whose levels are on screen, and how its greys are spread. */
  const levelled = tuning ? tuneTarget : inDraw && !keeps && isOpen(layout, "levels") ? target : undefined;
  const greys = useMemo(() => (levelled && painting.has(levelled) ? greysOf(painting.layer(levelled).snapshot()) : new Float64Array(256)), [levelled, painting, edits, ready]);
  /** The places marked on what is being drawn. The one the brush is on, by name. */
  const marks = marksOf(material);
  const strength = tool[strengthOf(tool.use)];
  const shadeless = tool.use === "erase" || strengthOf(tool.use) !== "strength";
  const shadeOn = shadeless ? undefined : marks.find((x) => Math.abs(tool.shade - Math.round(x.at * 255)) < 2);
  const shadeName = shadeOn ? shadeOn.name : shadeless ? "" : COPY.shadeAt(COPY.greyNumber(tool.shade / 255));

  // ----- showing: every view is a character's layers stacked, each through its material's ramp -----
  const frame = useRef(0), smallsAt = useRef(0);
  /** The layer a stroke is on, and whether the pen has lifted: a frame does a little of what the stroke still needs. */
  const working = useRef<{ id: string; lifted: boolean } | null>(null);
  const lifted = useRef<() => void>(() => undefined);
  /** Pictures that changed since the graphics card last got them. */
  const stale = useRef(new Set<string>());
  // bounded: the one drawing being moved or painted inside a selection, removed when that is done
  /** What is shown in a drawing's place for now. */
  const standIns = useRef(new Map<string, HTMLCanvasElement>());
  /** A stroke that stays inside what is selected: the drawing before it, and the mask for it. */
  const fenced = useRef<{ id: string; before: ImageData; mask: Uint8Array; canvas: HTMLCanvasElement } | undefined>(undefined);
  // bounded: one per picture of the kit, removed when its picture changes or goes
  const boxes = useRef(new Map<string, { x: number; y: number; w: number; h: number } | undefined>());
  /** The square piece of the picture that holds an option, so a small nose still fills its thumbnail. */
  const cropOf = useCallback((p: Part, o: Option): Crop | undefined => {
    const W = painting.w, H = painting.h;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    // A mask isn't seen: it says nothing about where the option is, unless there is nothing else.
    const seen = p.layers.filter((l) => !l.mask && painting.has(pictureKey(o, l)) && painting.layer(pictureKey(o, l)).bounds());
    for (const l of seen.length ? seen : p.layers) {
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
  /** Where a picture is painted, coarsely, for telling what covers what. One per picture; it goes with its box. */
  const prints = useRef(new Map<string, Uint8Array>());
  const covers = useCallback((over: string, under: string) => {
    const print = (key: string) => {
      let its = prints.current.get(key);
      if (its || !painting.has(key)) return its;
      const small = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), at = small.getContext("2d", { willReadFrequently: true })!;
      at.drawImage(painting.layer(key).canvas, 0, 0, 64, 64);
      its = at.getImageData(0, 0, 64, 64).data.filter((_, i) => i % 4 === 3) as unknown as Uint8Array;
      prints.current.set(key, its);
      return its;
    };
    const a = print(over), b = print(under);
    let all = 0, both = 0;
    if (a && b) for (let i = 0; i < b.length; i++) if (b[i]! > 40) { all++; if (a[i]! > 40) both++; }
    return all > 0 && both / all > COVERED;
  }, [painting]);
  /** The palette window's pictures: what is picked in it, and who and what there is to show it on. */
  const tuneLineup = useCallback((d: Doc): Lineup => {
    const { tuning: palette = "", tuneOnly: who, tuneBy: by, tunePeople: people, tuneOn: seen } = now.current, p = d.parts.find((x) => x.id === seen?.part), wanted = (l: Layer) => !l.keep && materialOf(d, l).id === palette;
    const options = p?.options.filter((o) => layersOf(p, o).some((l) => !l.mask && wanted(l) && painting.has(pictureKey(o, l)))) ?? [];
    // What it was compared by can be gone, after an undo.
    const can = comparisons(d, palette, people[0] ?? d.character, options);
    return { palette, who, by: can.includes(by) ? by : "own", people, options, wear: (c, o) => (p ? seenOn(d, c, p, o, covers, wanted) : c) };
  }, [covers, painting]);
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
        const f = fenced.current;
        if (f?.id === job.id && painting.has(job.id)) { f.canvas.getContext("2d")!.putImageData(new ImageData(within(f.before.data, painting.layer(job.id).canvas.getContext("2d")!.getImageData(0, 0, painting.w, painting.h).data, f.mask) as Uint8ClampedArray<ArrayBuffer>, painting.w), 0, 0); standIns.current.set(job.id, f.canvas); }
        if (more) show(); else if (job.lifted) lifted.current();
      }
      // While a stroke is under way the canvas is shown every frame, and the small pictures a few times a second.
      const time = performance.now(), smallToo = !working.current || time - smallsAt.current >= SMALLS_MS;
      if (smallToo) smallsAt.current = time;
      for (const id of stale.current) if (painting.has(id)) mapper.setLayer(id, standIns.current.get(id) ?? painting.layer(id).canvas);
      stale.current.clear();
      const d = now.current.doc;
      const p = d.parts.find((x) => x.id === d.partId) ?? d.parts[0]!;

      const c = d.character;
      const drawn = drawingOption(d, p);
      const l = artworkLayer(d, p, drawn) ?? p.layers[0]!;
      const drawnKey = drawn && pictureKey(drawn, l);
      if (main.current) {
        const drawingView = now.current.sideTab === "draw";
        // What is drawn is seen on the character though it isn't worn. Lashes stay on the character's own eyes: the stroke is carried back to where they were painted.
        const posed = drawn && !wornOf(c, p).includes(drawn) ? wearingOnly(c, p, drawn.id) : c;
        // The reference: another option of the category being drawn, faint, over everything.
        const ref = now.current.reference, refOption = drawingView && ref?.partId === p.id && ref.optionId !== drawn?.id ? p.options.find((o) => o.id === ref.optionId) : undefined;
        const faint = refOption ? stackOf(d, wearingOnly(posed, p, refOption.id), skinOf(d, c), p).map((x) => ({ ...x, opacity: (x.opacity ?? 1) * 0.4 })) : [];
        // While an opening or something it cuts is drawn, what it cuts off stays faintly there.
        // An opening whose slot is hidden cuts nothing: an eyeball without its lids is whole.
        const uncut = new Set(d.parts.filter((q) => drawingView && now.current.hidden.has(q.id)).flatMap((q) => wornOf(posed, q).flatMap((o) => q.layers.filter((y) => y.mask).map((y) => pictureKey(o, y)))));
        const cutting = !drawingView || !drawnKey ? undefined : l.mask ? drawnKey : l.clip && clipOf(d, posed, l, drawn);
        const away = drawingView ? now.current.hidden : new Set<string>();
        const seen = stackOf(d, posed, skinOf(d, c)).filter((x) => !d.parts.some((q) => q.layers.some((y) => (away.has(q.id) || away.has(y.id)) && x.id.endsWith(`:${y.id}`))));
        // Ink and blends need something under them. With what was there hidden, they are shown as they are, or nothing would be.
        const ground = away.size ? seen.findIndex((x) => (x.blend ?? "normal") === "normal") : 0;
        // Quick-Mask rose-violet overlay when a mask is painted, so it is clearly visible on the character.
        const maskOverlay = drawingView && l.mask && drawnKey ? [{ id: drawnKey, ramp: MASK_TINT, opacity: 0.45 }] : [];
        const activeLayers = new Set(p.layers.map((l) => l.id));
        mapper.render(
          [...seen.map((x, i) => ({
            ...x,
            ...(x.clip && uncut.has(x.clip) ? { clip: undefined } : {}),
            ...(ground < 0 || i < ground ? { blend: "normal" as const } : {}),
            ...(cutting && x.clip === cutting && (l.mask || (x.id === drawnKey && layerCalled(d, l.clip)?.layer.mask)) ? { rest: 0.25 } : {}),
            ...(drawingView && (now.current.greyView || (now.current.preview === "focus" && !activeLayers.has(x.id.split(":")[1]!))) ? { ramp: greyRamp(d, x.id) } : {}),
            ...(now.current.flash && now.current.sideTab !== "build" && x.id !== drawnKey ? { opacity: (x.opacity ?? 1) * 0.2 } : {}),
          })), ...maskOverlay, ...faint],
          main.current,
        );
      }
      if (!smallToo) return;
      if (grey.current) {
        const isolated = drawn && !l.mask && !now.current.greyView
          ? stackOf(d, wearingOnly(c, p, drawn.id), skinOf(d, c), p).filter((x) => x.id === drawnKey).map((x) => ({ ...x, blend: "normal" as const, clip: undefined }))
          : greyOf(d, drawn, l);
        mapper.render(isolated, grey.current);
      }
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
        const close = now.current.tuneClose ? cropOfView(viewOfRef.current(d, (q, x) => (!now.current.tuneOn || q.id === now.current.tuneOn.part) && materialOf(d, x).id === now.current.tuning && !x.keep)) : undefined;
        for (const one of lineupOf(d, tuneLineup(d))) {
          const card = smalls.current.get(`tune:${one.key}`);
          if (!card) continue;
          const seen = stackOf(d, one.character, skinOf(d, one.character)).map((x) => (one.grey ? { ...x, ramp: greyRamp(d, x.id) } : x));
          mapper.render(seen, card, close);
        }
      }
      // The tiles: every feature's options, zoomed to the option. In Build on who is being made, in Kit on the plain one: Kit is about the option.
      const drawnKeyed = (key: string) => {
        if (!boxes.current.has(key)) boxes.current.set(key, painting.has(key) ? painting.layer(key).bounds() : undefined);
        return !!boxes.current.get(key);
      };
      const whole = (key: string, who: () => Character) => { const to = smalls.current.get(key); if (to) { const as = who(); mapper.render(stackOf(d, as, skinOf(d, as)), to); } };
      const basic = now.current.sideTab === "draw" ? c : defaultCharacter(d, drawnKeyed), mine = now.current.playing ?? basic;
      for (const bp of d.parts) {
        for (const o of bp.options) {
          for (const place of ["build", "pick", "compare", "kit", "plan"]) {
            const tile = smalls.current.get(`${place}:${o.id}`);
            if (!tile || (job && place !== "build")) continue;
            const cr = cropOf(bp, o), on = seenOn(d, place === "kit" || place === "plan" ? basic : place === "build" ? mine : c, bp, o, covers);
            // In Build a layer turned on by itself (lipstick) shows only where it is on.
            const as = place === "build" ? withFades(on, ownLayers(bp).map((l) => l.id), (id) => mine.fades?.[id] ?? 0) : place === "kit" || place === "plan" ? bareOn(on, bp, o, drawnKeyed) : on;
            if (cr) mapper.render(stackOf(d, as, skinOf(d, as)), tile, cr);
            else tile.getContext("2d")?.clearRect(0, 0, tile.width, tile.height);
          }
          // On its card in Kit, each of its layers alone.
          if (!job) for (const x of bp.layers) {
            const own = smalls.current.get(`card:${o.id}:${x.id}`);
            if (own) mapper.render((x.mask ? greyOf(d, o, x) : stackOf(d, withFades(wearingOnly(basic, bp, o.id), fadeIds(bp), 1), skinOf(d, basic), bp).filter((y) => y.id === pictureKey(o, x))).map((y) => ({ ...y, blend: "normal" as const, clip: undefined, exclude: undefined })), own, cropOf(bp, o));
          }
        }
        const rail = smalls.current.get(`rail:${bp.id}`), on = rail && (pickOf(mine, bp) ?? bp.options.find((o) => cropOf(bp, o)));
        if (rail && on) mapper.render(stackOf(d, mine, skinOf(d, mine)), rail, cropOf(bp, on));
      }
      for (const kept of d.saved) { whole(`saved:${kept.id}`, () => kept); whole(`big:${kept.id}`, () => kept); }
      whole("scene", () => mine); whole("reveal", () => mine); whole("start:same", () => mine); whole("start:default", () => basic);
      // Compare: what is being drawn, in every colour it can have. Between strokes, so the pen never waits for it.
      const axis = l.mask ? undefined : axisOf(d, l);
      if (axis && drawn && !job) for (const colour of listFor(d, axis).colours) {
        const tile = smalls.current.get(`compare:${colour.id}`);
        if (!tile) continue;
        const as = withPicked(d, seenOn(d, c, p, drawn, covers), axis, colour.id);
        mapper.render(stackOf(d, as, skinOf(d, as)), tile, cropOf(p, drawn));
      }
      // The list of slots: each one's own drawing, and each of its layers'. A stroke changes only the slot it is on.
      for (const sp of d.parts) {
        if (job && sp !== p) continue;
        // In Kit on the plain one too, as its options are.
        const inKit = now.current.sideTab === "kit", who = inKit ? basic : c;
        const wears = sp === p && now.current.sideTab !== "build" ? drawn : pickOf(who, sp) ?? sp.options.find((o) => cropOf(sp, o)) ?? sp.options[0], crop = wears && cropOf(sp, wears);
        // Its own drawing, in full, though the character has none of it on or has it faded away.
        const on = wears && (sp.many || !wornOf(who, sp).includes(wears)) ? wearingOnly(who, sp, wears.id) : who, full = withFades(on, fadeIds(sp), 1), dressed = inKit && wears ? bareOn(full, sp, wears, drawnKeyed) : full;
        const alone = (l?: Layer) => (l?.mask ? greyOf(d, wears, l) : stackOf(d, dressed, skinOf(d, who), sp).filter((x) => !l || x.id.endsWith(`:${l.id}`))).map((x) => ({ ...x, blend: "normal" as const, clip: undefined }));
        const mini = smalls.current.get(`slot:${sp.id}`);
        if (mini) mapper.render(alone(), mini, crop);
        for (const l of sp.layers) {
          // Its own row, the lists of what can cut a layer, and the button of each layer it cuts.
          const uses = p.layers.flatMap((x) => [...(x.clip === l.id ? [`by:${x.id}:clip`] : []), ...(x.exclude === l.id ? [`by:${x.id}:exclude`] : [])]);
          for (const key of [`layer:${l.id}`, `shape:${l.id}`, ...uses]) { const own = smalls.current.get(key); if (own) mapper.render(alone(l), own, crop); }
        }
      }
      for (const sp of d.parts) {
        if (!sp.many || (job && sp !== p)) continue;
        for (const o of wornOf(c, sp)) {
          const thumb = smalls.current.get(`worn:${o.id}`);
          if (thumb) mapper.render(stackOf(d, wearingOnly(c, sp, o.id), skinOf(d, c), sp), thumb, cropOf(sp, o));
        }
      }
    });
  }, [mapper, painting, cropOf, wholeCrop, covers, tuneLineup]);
  useEffect(show, [show, doc, layouts, compareBy, kitOn, started, playing, playAt, ready, comparing, greyView, flash, filtered, preview, reference, tuning, tunePeople, tuneClose, tuneOnly, tuneBy, tuneOn, foldedGroups, sideTab]);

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
  useEffect(() => { if (ready && !doc.cast) put((d) => (d.cast ? d : { ...d, cast: rolled(d) })); }, [ready, doc.cast]);

  // ----- saving: in this browser, a moment after the last change; each picture is its own file -----
  const saveTimer = useRef(0);
  const unsaved = useRef(new Set<string>());
  const writing = useRef<Promise<void>>(Promise.resolve());
  /** Writes what is waiting, now: before another kit is opened. */
  const writeWaiting = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const ids = [...unsaved.current];
    unsaved.current.clear();
    try {
      for (const one of ids) {
        if (!painting.has(one)) continue;
        const at = stored(one), png = await painting.layer(one).png();
        // Dropped for good while its file was made: it isn't kept.
        if (painting.has(one)) await write(at, png);
      }
    } finally {
      if (!unsaved.current.size) setSaving(false);
    }
  }, [painting]);
  /** One after another, so whoever waits for this knows that all of it is written. */
  const flush = useCallback(() => (writing.current = writing.current.then(writeWaiting, writeWaiting)), [writeWaiting]);
  const saveSoon = useCallback((id: string) => {
    unsaved.current.add(id);
    setSaving(true);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void flush(), 600);
  }, [flush]);

  /** Empties the canvas and gives it a size: what a new or opened kit starts from. */
  const startOver = useCallback((width: number, height: number) => {
    setKitOn({}); setPlaying(undefined); setStarted(false); setChanging(undefined); hideOrder(new Set());
    unsaved.current.clear();
    tries.clear();
    deleted.current.clear();
    painting.resize(width, height);
    mapper.resize(width, height);
    boxes.current.clear(); prints.current.clear();
    stale.current.clear();
    noted();
    setShowing(WHOLE_CHARACTER);
    setPreview("character");
    setComparing(false);
    setGuests([]);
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
    startOver(d.width, d.height);
    await dropDeleted(id, d);
    for (const key of pictureKeys(d)) {
      const picture = await read<Blob>(stored(key));
      if (!picture) continue;
      painting.layer(key).load(await createImageBitmap(picture));
      stale.current.add(key);
    }
    // Measured while they were still coming in, some would count as empty.
    boxes.current.clear(); prints.current.clear();
    put(d);
    toFit();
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
        if (kit) {
          if (!kit.doc.name) kit.doc.name = nameFromFile(linked);
          const entry = await keepKitFile(kit);
          list = [...list, entry];
          current = entry.id;
        }
      }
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
    selectingNow.current.putDown();
    setReady(false);
    await flush();
    const from = kitId.current;
    if (await loadKit(id)) pictured.current.delete(from); else await ask.tell(COPY.cantOpenKit);
    setReady(true);
  };
  /** A new, empty kit, beside the others. */
  const createKit = async (d: Doc) => {
    selectingNow.current.putDown();
    await flush();
    // Together, after the wait: the welcome's stand-in kit is never kept as one.
    setCreating(undefined);
    pictured.current.delete(kitId.current);
    kitId.current = crypto.randomUUID();
    startOver(d.width, d.height);
    put({ ...d, guide: defaultGuide(d.width, d.height) });
    setSideTab("kit"); setKitOn({});
    toFit();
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
    if (!d) { await ask.tell(COPY.cantOpenKit); return; }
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
    if (!d) { await ask.tell(COPY.cantOpenKit); return; }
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
    if (kit.id === kitId.current) { change((d) => (d.name === name ? d : { ...d, name }), COPY.stepRenamed(name)); return; }
    const d = await readKept(kit.id);
    if (!d) { await ask.tell(COPY.cantOpenKit); return; }
    await keep(kit.id, { ...d, name });
    setKits((list) => list.map((k) => (k.id === kit.id ? { ...k, name } : k)));
  };
  /** The canvas at another size, every drawing kept where `keep` says. */
  const resizeCanvas = (width: number, height: number, keep: Keep) => {
    selectingNow.current.putDown();
    const ow = painting.w, oh = painting.h;
    const its = new Set(pictureKeys(now.current.doc)), old = painting.ids().filter((id) => its.has(id)).map((id) => [id, painting.layer(id).canvas] as const);
    painting.resize(width, height);
    mapper.resize(width, height);
    boxes.current.clear(); prints.current.clear();
    const k = keep === "scale" ? Math.min(width / ow, height / oh) : 1;
    const w = ow * k, h = oh * k;
    const y = keep === "top" ? 0 : keep === "bottom" ? height - h : (height - h) / 2;
    for (const [id, picture] of old) {
      painting.layer(id).place(picture, Math.round((width - w) / 2), Math.round(y), w, h);
      stale.current.add(id);
      saveSoon(id);
    }
    noted();
    put((d) => ({ ...d, width, height }));
    setSizing(false);
    toFit();
  };

  /** A picture changed. */
  const changed = useCallback((id: string) => {
    // Changed by something else while a piece of it is in hand: the piece is let go of, never the change.
    if (selectingNow.current.holds() === id) selectingNow.current.letGo();
    setSteps({});
    boxes.current.delete(id); prints.current.delete(id);
    stale.current.add(id);
    setEdits((n) => n + 1);
    show();
    saveSoon(id);
  }, [show, saveSoon]);
  const stepped = (ids: string[]) => { noted(); for (const id of ids) changed(id); };
  /** Undo, redo, and a tap in History, in all three places: steps back or on, then shows what that changed. */
  const goSteps = (go: (steps: Steps) => string[], way?: "undo" | "redo") => {
    if (sideTab === "build") { go(tries); noted(); return; }
    // Not in the middle of a stroke; one that is still catching up is let go of first.
    if (drawing.current) return;
    if (!tuning) { if (way && inDraw && selectingNow.current.step(way)) return; selectingNow.current.letGo(); }
    if (working.current?.lifted) { painting.layer(working.current.id).forget(); lifted.current(); }
    stepEnds.current = undefined;
    const ids = go(painting);
    stepped(ids);
    const ends = stepEnds.current as { from: Doc; to: Doc } | undefined, d = now.current.doc;
    setShowing((s) => (s.alone && !stillThere(d, s.alone.by, folderKey) ? { hidden: s.hidden } : s));
    // The Palettes window shows its own.
    if (tuning) return;
    const place = painting.went === "draw" ? "draw" : "kit";
    if (place !== sideTab) { if (place === "kit") leaveDraw(); setSideTab(place); }
    if (ends && place === "kit") { const saved = savedAt(ends.from, ends.to); setKitOn(saved ? { saved } : {}); }
    look((ends && changedAt(d, ends.from, ends.to)) ?? (ids.length ? spotOf(d, ids.at(-1)!) : undefined));
  };
  /** Picks what a step changed. */
  const look = (at: Spot | undefined) => {
    if (!at) return;
    const was = now.current.doc.layerId;
    put((d) => lookingAt(d, at));
    const d = now.current.doc, p = d.parts.find((x) => x.id === d.partId), l = p?.layers.find((x) => x.id === d.layerId);
    if (l && l.id !== was) shadeFor(l, p);
  };
  const goStepsNow = useRef(goSteps);
  goStepsNow.current = goSteps;
  const undo = useCallback(() => goStepsNow.current((s) => s.undo(), "undo"), []), redo = useCallback(() => goStepsNow.current((s) => s.redo(), "redo"), []);
  const jump = (n: number) => goSteps((s) => s.jumpTo(n));
  /** The steps of the place one is in. */
  const past = sideTab === "build" ? tries : painting;
  /** What was done since the Palettes window opened: it offers to undo only that. */
  const done = tuning ? painting.entries().filter((x) => x.made > tuneFrom) : [];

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
  /** The whole picture, as big as fits; or a view there was before. Put on the sheet here too: where fingers left it, React may not know it moved. */
  const toFit = () => viewAt(NO_ZOOM);
  const viewAt = (v: typeof NO_ZOOM) => { gliding.current = null; if (sheet.current) sheet.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`; setZoom(v); };
  useEffect(() => keepPencilDragging(), []);
  useEffect(() => keepPageStill(), []);
  useEffect(() => nameOnHold(), []);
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
  const [touches] = useState(() => new Touches());
  const pan = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const space = useRef(false);
  /** The Move tool: a drag moves the view and paints nothing. */
  const moving = tool.use === "move";
  /** Select and Transform: presses go to `selecting`. */
  const selects = tool.use === "select" || tool.use === "transform", picking = tool.use === "pick";
  const choose = useCallback((use: Use) => setTool((t) => ({ ...t, use })), []);
  /** The brushes' engine, there a moment after the app opens, and the size each brush was last used at. */
  const engine = useRef<Painters | null>(null);
  useEffect(() => { canvasPaint().then((e) => { engine.current = e; }, () => void ask.tell(COPY.brushFailed)); }, []);
  const tipSizes = useRef<Partial<Record<TipId, number>>>({});
  const chooseTip = (tip: TipId) => {
    holdPics(tip);
    tipSizes.current[tool.tip] = tool.size;
    setTool({ ...tool, tip, size: tipSizes.current[tip] ?? tipOf(tip).size, soft: softOfTip(tip) });
  };
  const brushSets = useOwnSets();
  // The brush in hand was deleted: back to the first one.
  useEffect(() => { setTool((t) => (t.tip in TIPS || ownBrush(t.tip) ? t : { ...t, tip: "ink", size: TIPS.ink.size, soft: softOfTip("ink") })); }, [brushSets]);
  const movingNow = useRef(moving);
  movingNow.current = moving;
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
    const f = fenced.current;
    fenced.current = undefined;
    standIns.current.delete(job.id);
    if (f?.id === job.id) painting.layer(job.id).restore(new ImageData(within(f.before.data, painting.layer(job.id).snapshot().data, f.mask) as Uint8ClampedArray<ArrayBuffer>, painting.w));
    changed(job.id);
  };
  lifted.current = finishStroke;
  /** The stroke under way was never meant: as if it hadn't been. */
  const dropStroke = () => {
    const d = drawing.current;
    drawing.current = null;
    if (d) { working.current = null; fenced.current = undefined; standIns.current.delete(d.id); }
    if (d && !d.begin) painting.layer(d.id).forget();
    if (d && !d.begin) { painting.layer(d.id).end(); stepped(painting.takeBack()); }
    selecting.forget();
  };
  /** What the fingers were doing was a hand coming to rest: taken back, and forgotten until they lift. */
  const dropTouches = () => {
    if (!touches.count) return;
    touches.clear();
    pan.current = null;
    land();
    dropStroke();
  };
  const fingerOf = (e: ReactPointerEvent) => ({ id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp });
  const stageDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, input, .zoombar, .guidepanel")) return;
    if (e.pointerType === "pen") { dropTouches(); pen.current = e.pointerId; }
    if (e.pointerType === "touch") {
      if (pen.current !== null || isPalm(e)) { e.stopPropagation(); return; }
      touches.down(fingerOf(e), e.isPrimary);
      if (touches.count !== 2) {
        // The Move tool: one finger moves the view.
        if (movingNow.current && touches.count === 1) { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pan.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY }; }
        return;
      }
      pan.current = null;
      // A second finger: the first one wasn't drawing after all.
      dropStroke();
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
    if (!touches.has(e.pointerId)) return;
    // A thumb lies flatter as two fingers close: once they are zooming, a wide touch is no palm.
    if (!touches.pinching && isPalm(e)) { dropTouches(); e.stopPropagation(); return; }
    const g = touches.move(fingerOf(e));
    if (touches.count > 1) e.stopPropagation();
    if (!g) return;
    const r = stage.current!.getBoundingClientRect(), mx = g.from.x - r.left - r.width / 2, my = g.from.y - r.top - r.height / 2;
    // What was between the fingers stays between them.
    glide((v) => { const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.z * g.by)), k = z / v.z; return { z, x: v.x + (mx - v.x) * (1 - k) + g.to.x - g.from.x, y: v.y + (my - v.y) * (1 - k) + g.to.y - g.from.y }; });
  };
  const stageUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pan.current?.pointer === e.pointerId) { pan.current = null; land(); }
    if (!touches.has(e.pointerId)) return;
    // iPadOS cancels a touch it has worked out to be a palm.
    const lost = e.type === "pointercancel";
    if (lost && !touches.pinching) { dropTouches(); return; }
    const tapped = touches.up({ id: e.pointerId, time: e.timeStamp }, lost);
    if (touches.count < 2) land();
    if (tapped && inDraw && !noUndoNow.current) (tapped === 2 ? undo : redo)();
  };
  useEffect(() => listenForSpace((held) => { space.current = held; }), []);

  // ----- drawing: on the chosen layer of the option the character shows for the chosen part -----
  const drawing = useRef<{ pointer: number; id: string; /** How hard a mouse presses with this brush. */ mouse?: number | undefined; /** What is still to be done when the drag starts. */ begin?: (() => void) | undefined; /** Where a finger came down: it paints once it has moved, as a second one may follow. */ finger?: { x: number; y: number } | undefined } | null>(null);
  const penSeen = useRef(false);
  /** Where a press is on the canvas, as it is shown. */
  const shownAt = (e: { clientX: number; clientY: number }) => {
    const box = main.current!.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * painting.w, ((e.clientY - box.top) / box.height) * painting.h] as const;
  };
  const at = (e: { clientX: number; clientY: number }) => {
    let [x, y] = shownAt(e);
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
  /** What is drawn on follows the eyes (lashes): where on its own picture a place on the canvas is. Set as a stroke begins. */
  const fit = useRef<Carry | undefined>(undefined);
  const fitTo = () => {
    const by = option && target && painting.has(target) && painting.layer(target).bounds() ? snapOf(doc, character, layer, option) : undefined;
    fit.current = by && painting.has(by.drawn) && painting.has(by.worn) ? carryOf(edgesOf(painting.layer(by.drawn).snapshot()), edgesOf(painting.layer(by.worn).snapshot()), painting.w) : undefined;
  };
  const fitted = ([x, y]: readonly [number, number]) => fit.current ? carriedFrom(fit.current, x, y) : [x, y] as const;
  // Only a pen says how hard it is pressed; a mouse or finger always presses the same.
  const pressure = (e: { pointerType: string; pressure: number }, mouse = 1) => (e.pointerType === "pen" ? e.pressure : mouse);
  const penMore = (e: { timeStamp: number; tiltX: number; tiltY: number }) => ({ time: e.timeStamp, tiltX: (e.tiltX || 0) / 90, tiltY: (e.tiltY || 0) / 90 });

  /** Symmetry: what is drawn on one side of the middle line is drawn on the other too. The line is the face guide's middle when a guide is on, else the canvas's. */
  const [mirror, setMirrorNow] = useState(false);
  // It stays as it was left, in this browser.
  useEffect(() => { void read<boolean>("symmetry").then((kept) => { if (kept) setMirrorNow(true); }); }, []);
  const setMirror = (on: boolean) => { setMirrorNow(on); void write("symmetry", on); };
  const mirrorAt = doc.guide?.on ? placeGuide(doc.guide, doc.width, doc.height).cx : 0.5;

  // ----- the brush's outline: a circle where the pointer is, as big as what it paints (and its mirror image) -----
  const rings = useRef<(HTMLDivElement | null)[]>([]);
  /** Where the pointer is on the screen, and how hard a pen presses there; nothing when it is off the canvas. */
  const ringAt = useRef<{ clientX: number; clientY: number; p?: number | undefined; pen: boolean } | null>(null);
  const showRing = () => {
    const spot = ringAt.current, el = main.current, st = stage.current, on = !!spot && !!el && !!st && inDraw && !!target && hasBrush(tool.use);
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
  /** Where each drawing is painted, kept while the picker is on: asking the canvas at every move is slow. */
  const solids = useRef(new Map<string, Uint8Array>());
  const solidAt = (key: string, at: number) => {
    let its = solids.current.get(key);
    if (!its) {
      const d = painting.layer(key).snapshot().data;
      its = new Uint8Array(d.length / 4);
      for (let i = 0; i < its.length; i++) its[i] = d[i * 4 + 3]!;
      if (picking) solids.current.set(key, its);
    }
    return its[at]! > 40;
  };
  /** The front-most drawing a character has on at a spot. */
  const drawingAt = (x: number, y: number, who: Character): { p: Part; o: Option; l: Layer } | undefined => {
    const px = Math.round(x), py = Math.round(y);
    if (px < 0 || py < 0 || px >= painting.w || py >= painting.h) return undefined;
    for (const id of [...doc.stack].reverse()) {
      const p = doc.parts.find((q) => q.layers.some((l) => l.id === id)), l = p?.layers.find((q) => q.id === id);
      if (!p || !l || l.mask || isOff(who, l) || (inDraw && (filtered.has(p.id) || filtered.has(l.id))) || layerFade(who, p, l) <= 0) continue;
      for (const o of wornOf(who, p)) {
        const key = pictureKey(o, l);
        if (hasLayer(l, o) && painting.has(key) && solidAt(key, py * painting.w + px)) return { p, o, l };
      }
    }
    return undefined;
  };
  /** Goes to the front-most drawing the character has on there. */
  const tapped = (x: number, y: number, who: Character = character, to: (p: Part, o: Option, l: Layer) => void = go) => {
    const hit = drawingAt(x, y, who);
    if (!hit) return;
    if (picking) choose("paint");
    to(hit.p, hit.o, hit.l);
  };
  // ----- the picker over the canvas: what a click would go to, in yellow with a box around it. A finger has no hover. -----
  const [over, setOver] = useState<string>();
  const [overBox, setOverBox] = useState<{ x: number; y: number; w: number; h: number }>();
  const overlay = useRef<HTMLCanvasElement>(null);
  const followPick = (e: ReactPointerEvent) => {
    if (!inDraw || !picking || moving || e.type === "pointerleave" || e.pointerType === "touch") { setOver(undefined); return; }
    const hit = drawingAt(...at(e), character);
    setOver(hit && pictureKey(hit.o, hit.l));
  };
  useEffect(() => { solids.current.clear(); if (!picking) setOver(undefined); }, [picking, edits, steps, ready, painting]);
  useEffect(() => {
    const to = overlay.current, its = over ? stackOf(doc, character, skinOf(doc, character)).find((x) => x.id === over) : undefined;
    if (!to || !its) { setOverBox(undefined); return; }
    mapper.render([{ ...its, ramp: PICK_TINT, opacity: 1, blend: "normal", keep: false }], to);
    // The box is around what shows: cut by the eyelids, widened with the build.
    const d = to.getContext("2d")!.getImageData(0, 0, to.width, to.height).data;
    let x0 = to.width, y0 = to.height, x1 = -1, y1 = -1;
    for (let y = 0, i = 3; y < to.height; y++) for (let x = 0; x < to.width; x++, i += 4) if (d[i]! > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
    setOverBox(x1 < 0 ? undefined : { x: x0 / to.width, y: y0 / to.height, w: (x1 - x0 + 1) / to.width, h: (y1 - y0 + 1) / to.height });
  }, [over, doc, character, mapper]);
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "pen") penSeen.current = true;
    // Once a pen has drawn, a touch is a resting hand, not a stroke.
    // In Kit and Build, and with the pick tool in Draw, a tap goes to what is under it.
    if (inDraw && selects) return;
    if ((!inDraw || picking) && !e.button && !space.current && !moving && touches.count < 2) { tapped(...at(e)); return; }
    if (!inDraw || !target || (e.pointerType === "touch" && penSeen.current) || e.button !== 0 || drawing.current || space.current || touches.count > 1) return;
    // The stroke before is still catching up: it is finished first.
    if (working.current) finishStroke();
    // Capture can be refused (the pointer already gone); the stroke still works while it stays over the canvas.
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture */ }
    fitTo();
    // The shade picked is the one shown: with levels on, the grey under it is another.
    const { use: chosen, tip, size, soft, shade } = now.current.tool;
    if (chosen === "dropper") {
      const [sx, sy] = fitted(at(e));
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
    if (!hasBrush(use) || (keeps && use !== "erase" && use !== "smudge" && use !== "paint")) return;
    const made = use === "paint" && engine.current ? painterFor(tip, size, soft, engine.current) : undefined;
    // The brush isn't here yet: its pictures are fetched when it is picked, and again here in case that was long ago.
    if (use === "paint" && !made) { holdPics(tip); return; }
    const brush: Brush = { kind: use, size: made?.size ?? size, soft, strength: now.current.tool[strengthOf(use)], shade: unlevelled(levels, shade), mirror: mirror ? mirrorAt * painting.w : undefined, ...(keeps && use === "paint" ? { colour: hexRgb(now.current.ink) } : {}) };
    if (made) brush.painter = made.painter;
    const [x, y] = fitted(at(e)), p = pressure(e, brush.painter && tipOf(tip).mouse), more = penMore(e);
    const toolName = use === "paint" ? brushName(tip) : use === "erase" ? COPY.eraser : use === "dodge" ? COPY.dodge : use === "burn" ? COPY.burn : use === "smudge" ? COPY.smudge : COPY.liquify;
    const stepLabel = `${toolName} · ${part.name}`;
    const begin = () => { painting.remember(target, false, stepLabel); noteShape(); fence(); painting.layer(target).begin(brush, x, y, p, more); };
    const fence = () => {
      if (!selecting.mask) return;
      const canvas = document.createElement("canvas");
      canvas.width = painting.w; canvas.height = painting.h;
      fenced.current = { id: target, before: painting.layer(target).snapshot(), mask: keptMask(selecting.mask, painting.w, painting.h, placingFor(target)), canvas };
    };
    // The first stroke of a layer that snaps: it is drawn on the eye shape worn now. Undone with the stroke.
    const noteShape = () => {
      const on = option && drawnOnOf(doc, layer, option), wears = on && pickOf(character, on.part)?.id;
      if (!option || !wears || wears === option.drawnOn || painting.layer(target).bounds()) return;
      const set = (to: object) => put((d) => withDrawnOn(d, option.id, (to as { drawnOn?: string }).drawnOn));
      painting.note({ tied: true, label: stepLabel, before: { drawnOn: option.drawnOn }, after: { drawnOn: wears }, apply: (_, to) => set(to) });
      set({ drawnOn: wears });
    };
    // A tap with liquify changes nothing, so it is no undo step: it begins with the first drag.
    const finger = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY } : undefined;
    drawing.current = { pointer: e.pointerId, id: target, mouse: brush.painter && tipOf(tip).mouse, begin: use === "push" || finger ? begin : undefined, finger };
    working.current = { id: target, lifted: false };
    if (drawing.current.begin) return;
    begin();
    show();
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    if (d.begin && d.finger && Math.hypot(e.clientX - d.finger.x, e.clientY - d.finger.y) < FINGER_SLACK) return;
    if (d.begin) { d.begin(); d.begin = undefined; }
    const native = e.nativeEvent;
    const points = native.getCoalescedEvents?.() ?? [];
    for (const p of points.length ? points : [native]) painting.layer(d.id).move(...fitted(at(p)), pressure(p, d.mouse), penMore(p));
    show();
  };
  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (d?.pointer !== e.pointerId) return;
    if (e.type === "pointercancel") { dropStroke(); return; }
    drawing.current = null;
    // A finger that didn't move paints a dot. Liquify needs a drag.
    if (d.begin && d.finger && now.current.tool.use !== "push") { d.begin(); d.begin = undefined; show(); }
    if (d.begin) { working.current = null; return; }
    // A liquify that is behind catches up over the next frames; anything else is done now.
    if (working.current && painting.layer(d.id).busy) { working.current.lifted = true; show(); } else finishStroke();
  };

  /** Where what is selected can go: every layer of what the character has on, but the one being drawn on. */
  const elsewhere = doc.parts.flatMap((p) => wornOf(character, p).flatMap((o) => p.layers.map((l) => ({ key: pictureKey(o, l), name: [p.name, o.name, ...(p.layers.length > 1 ? [l.name] : [])].join(" · ") })))).filter((d) => d.key !== target);
  /** The layer and feature a drawing is of. */
  const ownerOf = (key: string) => { for (const p of now.current.doc.parts) for (const o of p.options) for (const l of p.layers) if (pictureKey(o, l) === key) return { p, o, l }; return undefined; };
  /** Where a drawing is shown, if not where it is kept: lashes follow the eyes, clothes the build. */
  const placingFor = (key: string) => {
    const d = now.current.doc, its = ownerOf(key);
    if (!its) return undefined;
    const { o, l } = its, by = painting.has(key) && painting.layer(key).bounds() ? snapOf(d, d.character, l, o) : undefined;
    const carry = by && painting.has(by.drawn) && painting.has(by.worn) ? carryOf(edgesOf(painting.layer(by.drawn).snapshot()), edgesOf(painting.layer(by.worn).snapshot()), painting.w) : undefined;
    const build = l.warpsWithBuild && d.character.build ? clampBuild(d.character.build) / 100 : 0;
    return placingOf(painting.w, painting.h, carry, build ? { by: build, band: d.buildBand ?? DEFAULT_BUILD_BAND } : undefined);
  };
  /** The tool before Transform, to go back to. */
  const beforeTransform = useRef<Use>("select");
  useEffect(() => { if (tool.use !== "transform") beforeTransform.current = tool.use; }, [tool.use]);
  const selecting = useSelecting({
    width: doc.width, height: doc.height, target: inDraw && ready ? target : undefined,
    use: tool.use === "select" || tool.use === "transform" ? tool.use : "other",
    choose: (use) => choose(use === "back" ? beforeTransform.current : use),
    mid: mirrorAt * doc.width, both: mirror,
    at: shownAt,
    perPixel: () => painting.w / main.current!.getBoundingClientRect().width,
    read: (id) => painting.layer(id).snapshot(), has: (id) => painting.has(id), placing: placingFor,
    stand: (id, canvas) => { if (canvas) standIns.current.set(id, canvas); else standIns.current.delete(id); stale.current.add(id); show(); },
    commit: (changes, what) => {
      const its = ownerOf(changes[0]!.id), label = `${what === "transform" ? COPY.transform : what === "clear" ? COPY.clearShort : COPY.moveInto.replace("…", "")} · ${its?.p.name ?? ""}`;
      changes.forEach(({ id, data }, i) => { painting.remember(id, i > 0, label); painting.layer(id).restore(data); });
      stepped(changes.map((c) => c.id));
    },
    // It keeps its look: from one drawing's levels to the other's, and grey where the other isn't in colours of its own.
    suited: (cut, from, to) => {
      const d = now.current.doc, own = (key: string) => { const l = ownerOf(key)?.l; return !!l?.keep && !l.mask; }, toOwn = own(to), was = d.levels?.[from], there = toOwn ? undefined : d.levels?.[to];
      const grey = own(from) && !toOwn, table = was ? levelsTable(was) : undefined;
      if (from === to || (!grey && !was && !there)) return cut;
      const data = new Uint8ClampedArray(cut.data);
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3]) continue;
        const g = grey ? Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) : data[i]!;
        data[i] = data[i + 1] = data[i + 2] = unlevelled(there, table ? table[g]! : g);
      }
      return { ...cut, data, grey: true };
    },
  });
  const selectingNow = useRef(selecting);
  selectingNow.current = selecting;
  /** With a piece in hand, undo and redo go through what was done to it. */
  const inHand = inDraw && !tuning && !!selecting.piece;
  const canUndo = inHand || (tuning ? done.some((x) => !x.undone) : past.canUndo), canRedo = inHand ? selecting.canRedo : tuning ? done.some((x) => x.undone) : past.canRedo;
  /** Select and Transform hear a press anywhere on the stage: a handle can be off the canvas. */
  const selectDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!inDraw || !selects || !target || comparing || (e.pointerType === "touch" && penSeen.current) || e.button !== 0 || touches.count > 1) return;
    const on = e.target as Element;
    if (on !== e.currentTarget && on !== main.current && on !== sheet.current) return;
    if (e.pointerType === "pen") penSeen.current = true;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture */ }
    selecting.down(e);
  };
  const selectUp = (e: ReactPointerEvent<HTMLDivElement>) => { if (e.type === "pointercancel") selecting.forget(); else selecting.up(e); };

  // ----- right-click menus: what can be done to the thing under the pointer -----
  const [ctx, setCtx] = useState<{ x: number; y: number; on: MenuOn; by: DOMRect } | null>(null);
  const closeCtx = useCallback(() => setCtx(null), []);
  const openCtx: OpenMenu = (at, on) => setCtx({ ...at, on });
  /** What is pinned, hidden or shown again. */
  const togglePinned = () => setShowing((s) => withKeptEyes(doc, s));
  const toggleFaceGuide = () => put((d) => ({ ...d, guide: d.guide ? { ...d.guide, on: !d.guide.on } : defaultGuideNow.current(d.width, d.height) }));
  /** Goes to a layer, unless it is the one being drawn. */
  const goTo = (p: Part, l: Layer) => { if (p.id !== part.id || l.id !== layer.id) choosePart(p, l); };
  const keepFolder = (name: string) => change((d) => withKeptFolder(d, name), COPY.stepIn(name, COPY.pin));
  const keepPerson = (i: number) => change((d) => withKept(d, i), COPY.keepShort);
  const setBrushes = (to: Parameters<typeof changeSets>[0]) => void changeSets(to).catch(() => ask.tell(COPY.brushesNotKept));
  const ctxRows = (): MenuRow[] => ctx ? menuRows(doc, ctx.on, {
    showing, guide: reference?.optionId, comparing, undo: canUndo, redo: canRedo, grey: greyView, mirror,
    kept: castOf(doc).people.map((p) => !!p.kept),
  }, {
    only,
    useAsMask: (p, l) => {
      change((d) => withMask(d, l.id, !l.mask), COPY.stepIn(l.name, COPY.useAsMask));
      if (l.id === layer.id) shadeFor({ ...l, mask: l.mask ? undefined : true, snap: undefined }, p);
    },
    newOption: (p, from) => addOption(from, p),
    renameSlot: (p) => void renameSlot(p),
    toFolder: (p, to) => change((d) => inFolder(d, p.id, to), COPY.stepMoved(p.name)),
    toNewFolder: (p) => void ask.name(COPY.nameFolder, "").then((name) => name?.trim() && change((d) => inFolder(withNewCategory(d, name), p.id, name), COPY.newFolder)),
    settings: (p, l) => { if (l) { goTo(p, l); setSettings({ at: l.id }); } else { setKitOn({}); go(p); goPlace("kit"); } },
    deleteSlot: (p) => void deleteSlot(p),
    renameFolder: (name) => void ask.name(COPY.renameIt(name), name).then((to) => {
      if (!to?.trim() || to.trim() === name) return;
      const next = to.trim();
      change((d) => renamedFolder(d, name, next), COPY.stepRenamed(next));
      setShowing((s) => (s.alone?.by === folderKey(name) ? { ...s, alone: { ...s.alone, by: folderKey(next) } } : s));
    }),
    pinSlot: (p) => change((d) => withKeptPart(d, p.id), COPY.stepIn(p.name, COPY.pin)),
    moveFolder: (name, by, kit) => change((d) => (kit ? movedInBuild : movedFolder)(d, name, by), COPY.stepMoved(name)),
    addSlot: (folder) => setAdding({ folder }),
    ungroup: (name) => { change((d) => ungrouped(d, name), COPY.stepIn(name, COPY.ungroup)); setShowing((s) => (s.alone?.by === folderKey(name) ? WHOLE_CHARACTER : s)); },
    clear: (p, l) => void clearLayer(p, l), deleteLayer: (p, l) => void deleteLayer(l, p),
    guide: (p, o) => setReference(reference?.optionId === o.id ? undefined : { partId: p.id, optionId: o.id }),
    compare: (o) => { if (o) { chooseOption(o); if (!comparing) toggleCompare(); } else toggleCompare(); },
    renameOption: (p, o) => void renameOption(p, o), duplicateOption: (p, o) => addOption(o, p), deleteOption: (p, o) => void deleteOption(p, o),
    changeColour: (listId, id) => colourActions.edit(listId, id, ctx.by), duplicateColour: (axis, id) => duplicateColour(listFor(doc, axis).id, id, ctx.by, axis), deleteColour: (listId, colourId) => setDeleting({ listId, colourId }),
    renameBrush: (id) => { const b = ownBrush(id); if (b) void ask.name(COPY.renameIt(b.name), b.name).then((to) => to && setBrushes((s) => withBrushNamed(s, id, to))); },
    deleteBrush: (id) => { const b = ownBrush(id); if (b) void ask.confirm(COPY.askDelete(b.name), COPY.remove).then((yes) => yes && setBrushes((s) => withoutBrush(s, id))); },
    renameBrushSet: (id) => { const s = brushSets.find((x) => x.id === id); if (s) void ask.name(COPY.renameIt(s.name), s.name).then((to) => to && setBrushes((all) => withSetNamed(all, id, to))); },
    deleteBrushSet: (id) => { const s = brushSets.find((x) => x.id === id); if (s) void ask.confirm(COPY.askDeleteBrushes(s.name, s.brushes.length), COPY.remove).then((yes) => yes && setBrushes((all) => withoutSet(all, id))); },
    keep: keepPerson, newPerson: (i) => change((d) => withNewPerson(d, i, part), COPY.newPerson), savePerson: (i) => void savePerson(i),
    undo, redo, whole: () => choosePreview("character"), justThis: () => choosePreview("isolate"), grey: setGreyView,
    mirror: () => setMirror(!mirror), faceGuide: toggleFaceGuide, fit: () => toFit(),
  }) : [];
  /** An option chosen to act on: worn and drawn on, never taken off (as a second tap would). */
  const chooseOption = (o: Option) => {
    if (!part.many) setCharacter((c) => withPick(c, part.id, o.id));
    else if (!worn.some((w) => w.id === o.id)) setCharacter((c) => toggled(c, part, o.id));
    selectArtwork(part, o);
  };

  // Escape closes whichever window is open.
  useEffect(() => listenForEscape(() => {
    if (!windowOpenNow.current) selectingNow.current.escape();
    setAdding(false); setSettings(false); setComparing(false); setCreating(undefined); setSizing(false); setMenu(undefined);  setGuideOpen(false); setGuideMove(false); setTraceMove(false); setTuning(undefined); setIncoming(undefined); setEditing(undefined); setDeleting(undefined);
  }), []);
  const windowOpen = settings || adding || sizing || !!creating || !!menu || !!tuning || !!incoming || !!editing || !!deleting || !!askWindow;
  const windowOpenNow = useRef(windowOpen);
  windowOpenNow.current = windowOpen;
  /** A window that has nothing to undo, or asks something first. In the others undo works as it does without them. */
  const noUndoNow = useRef(false);
  noUndoNow.current = !ready || !!adding || sizing || !!creating || !!incoming || !!deleting || !!askWindow;

  /** What each key does: what its button does. */
  const keyActs: Record<KeyId, () => void> = {
    undo: () => { if (canUndo) undo(); }, redo: () => { if (canRedo) redo(); }, back: () => step("back"), forward: () => step("forward"),
    pick: () => choose("pick"), paint: () => choose("paint"), erase: () => choose("erase"), dodge: () => choose("dodge"), burn: () => choose("burn"), push: () => choose("push"),
    smudge: () => choose("smudge"), dropper: () => choose("dropper"), move: () => choose("move"), select: () => choose("select"), transform: () => choose("transform"), mirror: () => setMirror(!mirror),
    smaller: () => setTool((t) => ({ ...t, size: Math.max(1, t.size - 4) })), larger: () => setTool((t) => ({ ...t, size: Math.min(300, t.size + 4) })),
    fit: toFit, whole: () => choosePreview(preview === "character" ? "isolate" : "character"), pinned: togglePinned,
    grey: () => setGreyView((on) => !on), compare: toggleCompare, guide: toggleFaceGuide,
  };
  const keyActsNow = useRef(keyActs);
  keyActsNow.current = keyActs;
  useEffect(() => listenForKeys(() => keyActsNow.current, { steps: () => !noUndoNow.current, rest: () => !windowOpenNow.current, alt: () => strengthOf(now.current.tool.use) === "retouch" }), []);

  /** Something that fades and is at nothing can't be seen while it is drawn: it is put on. */
  const putOn = (l: Layer, p?: Part) => { if (p) setCharacter((c) => withFades(c, fadeIds(p, (x) => x.id === l.id).filter((id) => (c.fades?.[id] ?? (id === p.id ? 1 : 0)) <= 0), (id) => backAt(p, id))); };
  /** To Kit, Draw or Build; what was picked stays picked. */
  const goPlace = (to: typeof sideTab) => {
    if (to === "draw" && !inDraw) {
      // A lipstick that isn't on is left off: what is drawn is then what does show, the lips.
      const seen = isOn(character, layer) ? undefined : artworkLayer({ ...doc, layerId: "" }, part, option);
      if (seen && seen !== layer && isOn(character, seen)) choosePart(part, seen); else putOn(layer, part);
    }
    if (to !== "draw") leaveDraw();
    setSideTab(to);
  };

  // ----- back and forward: where one has been (`src/places.ts`) -----
  /** What Draw gets back when one returns to it. */
  type DrawView = { tool: Tool; ink: string; mirror: boolean; greyView: boolean; zoom: typeof NO_ZOOM; showing: Showing; preview: Preview };
  const here: Place<DrawView> = { tab: sideTab, part: part.id, option: option?.id, layer: layer.id, saved: sideTab === "kit" ? kitOn.saved : undefined, view: { tool, ink, mirror, greyView, zoom, showing, preview } };
  const [trail, setTrail] = useState<Trail<DrawView>>(NO_TRAIL);
  /** Where one was when the screen was last drawn, and in which kit. */
  const wasAt = useRef<{ kit: string; place: Place<DrawView> }>(undefined);
  // Seen from where one is, not told by whatever went there: so no way to go somewhere can be forgotten.
  useEffect(() => {
    if (!ready || creating === "first") { wasAt.current = undefined; return; }
    const was = wasAt.current, kit = kitId.current;
    wasAt.current = { kit, place: here };
    if (was && was.kit === kit && !samePlace(was.place, here)) setTrail((t) => leftFrom(t, was.place));
  });
  // Another kit has other places.
  useEffect(() => setTrail(NO_TRAIL), [kitId.current]);
  const canStep = { back: !!stepFrom(trail, here, "back", doc), forward: !!stepFrom(trail, here, "forward", doc) };
  const step = (way: Way) => {
    const next = ready && !drawing.current && stepFrom(trail, here, way, doc);
    if (!next) return;
    const { to } = next, { view } = to;
    setTrail(next.trail);
    // Already there, for the effect above: this is no new place.
    wasAt.current = { kit: kitId.current, place: to };
    setMenu(undefined);
    if (to.tab !== "draw") leaveDraw();
    setSideTab(to.tab);
    if (to.tab === "build") return;
    setKitOn(to.saved ? { saved: to.saved } : {});
    look(to);
    if (to.tab === "kit") return;
    const d = now.current.doc, p = d.parts.find((x) => x.id === to.part)!, o = p.options.find((x) => x.id === to.option);
    if (o && !wornOf(d.character, p).includes(o)) setCharacter((c) => (p.many ? toggled(c, p, o.id) : withPick(c, p.id, o.id)));
    const l = p.layers.find((x) => x.id === d.layerId);
    if (l) putOn(l, p);
    setTool(view.tool); setInk(view.ink); setMirror(view.mirror); setGreyView(view.greyView); setPreview(view.preview);
    setShowing(view.showing.alone && !stillThere(d, view.showing.alone.by, folderKey) ? { hidden: view.showing.hidden } : view.showing);
    viewAt(view.zoom);
  };
  const leaveDraw = () => { setGuideOpen(false); setComparing(false); selecting.putDown(); selecting.deselect(); };
  /** Build as it stands: who is being made, whether that has begun, the kept character it is, and the feature looked at. */
  type Trial = { who?: Character | undefined; started: boolean; changing?: string | undefined; at?: string | undefined };
  const trial = useRef<Trial>({ started: false });
  trial.current = { who: playing, started, changing, at: playAt };
  const showTrial = (to: Trial) => { trial.current = to; setPlaying(to.who); setStarted(to.started); setChanging(to.changing); setPlayAt(to.at); };
  const toBuildPart = (id: string | undefined) => { if (id) setTimeout(() => document.getElementById(`build-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 30); };
  /** Every change in Build: one step of its own undo. `on`: the feature it is made on, shown again when it is undone; none: one stays where one is. */
  const tryOut = (to: Partial<Trial>, label: string, key?: string, on?: string) => {
    const before = trial.current, after = { ...before, ...to };
    showTrial(after);
    tries.note({
      key: key && `${key}:${hold.current}`, label, before, after,
      apply: (_, end) => { showTrial({ ...(end as Trial), at: on ?? trial.current.at }); toBuildPart(on); },
    });
    noted();
  };
  /** Build begins with someone, or goes back to its start. */
  const startBuild = (how: "default" | "random" | "same" | { saved: string } | undefined, as?: string) => {
    if (how === "same") { showTrial({ ...trial.current, started: true }); return; }
    if (!how) { if (trial.current.started) tryOut({ started: false, changing: undefined }, COPY.startOver); return; }
    const kept = typeof how === "object" ? doc.saved.find((x) => x.id === how.saved) : undefined;
    const who = how === "default" ? defaultCharacter(doc, isDrawn) : how === "random" ? drawnCharacter(doc, isDrawn) : kept && (({ id: _, name: __, ...c }) => c)(kept);
    if (who) tryOut({ who, started: true, changing: as }, how === "default" ? COPY.defaultOne : how === "random" ? COPY.random : kept!.name);
  };
  const changeKept = (id: string) => { startBuild({ saved: id }, id); goPlace("build"); };
  const finishBuild = (name: string) => {
    const was = changing ? doc.saved.find((x) => x.id === changing) : undefined, id = was?.id ?? crypto.randomUUID(), kept = { ...(playing ?? defaultCharacter(doc, isDrawn)), id, name };
    change((d) => ({ ...d, saved: was ? d.saved.map((x) => (x.id === id ? kept : x)) : [...d.saved, kept] }), was ? COPY.stepChanged(name) : COPY.stepAdded(name));
    showTrial({ ...trial.current, started: false, changing: undefined }); setKitOn({ saved: id }); goPlace("kit");
  };
  /** Goes to a feature, or to one of its options, which the character then has on. In Build its choices are brought into view. */
  const go = (p: Part, o?: Option, l?: Layer) => {
    if (sideTab === "kit") setKitOn({});
    if (o) {
      // Kit is about what there is, not who wears it.
      if (sideTab !== "kit" && !wornOf(character, p).includes(o)) setCharacter((c) => (p.many ? toggled(c, p, o.id) : withPick(c, p.id, o.id)));
      if (l) choosePart(p, l, o); else selectArtwork(p, o);
    } else choosePart(p);
  };
  /** A layer of another material starts on that material's own colour; makeup, masks and eyelashes start with their own brush too. */
  const shadeFor = (next: Layer, nextPart?: Part) => {
    const d = now.current.doc, m = materialOf(d, next);
    if (isMakeupLayer(next)) {
      const tip: TipId = "airbrush";
      setTool((t) => ({ ...t, use: "paint", shade: baseShade(d, next), tip, size: TIPS[tip].size, soft: softOfTip(tip) }));
      setGreyView(false);
      if (inDraw) putOn(next, nextPart);
      return;
    }
    if (next.mask) {
      setTool((t) => ({ ...t, use: "paint", shade: 255, tip: "solid", size: TIPS.solid.size, soft: softOfTip("solid") }));
      return;
    }
    if (isKept(m)) return;
    const shade = startShade(d, next);
    if (next.snap) { if (next.id !== layer.id) setTool((t) => ({ ...t, shade, tip: "liner", size: TIPS.liner.size, soft: softOfTip("liner") })); return; }
    // The same material can still start on another shade, after a mask or eyelashes.
    if (m.id !== material.id || layer.mask || shade !== startShade(doc, layer)) setTool((t) => ({ ...t, shade }));
  };

  /** Fills a mask, or a layer that is turned on by itself, from the first other layer of its feature. */
  const guessMask = () => {
    selecting.putDown();
    if (!option) return;
    const sibling = part.layers.find((x) => !x.mask && x.id !== layer.id);
    if (!sibling) return;
    const srcKey = pictureKey(option, sibling), dstKey = pictureKey(option, layer);
    if (!painting.has(srcKey) || !painting.layer(srcKey).bounds()) return;
    const derived = layer.mask ? maskFrom(painting.layer(srcKey).canvas) : trimmed(painting.layer(srcKey).canvas);
    painting.remember(dstKey, false, COPY.stepIn(COPY.autofill, part.name));
    painting.layer(dstKey).load(derived);
    changed(dstKey);
  };

  // ----- the character, parts and options -----
  /** The character on the canvas, in what is picked to be drawn: no step, only where one is. */
  const setCharacter = (to: (c: Character) => Character) => put((d) => ({ ...d, character: to(d.character) }));
  /** The character on the canvas, changed. */
  const dress = (to: (c: Character) => Character, label: string, key?: string) => change((d) => ({ ...d, character: to(d.character) }), label, key);
  const choosePart = (p: Part, l?: Layer, o = drawingOption(doc, p)) => {
    const next = l ?? artworkLayer(doc, p, o) ?? p.layers[0]!;
    put((d) => ({ ...d, partId: p.id, optionId: o?.id, layerId: next.id }));
    shadeFor(next, p);
    flashLayer();
  };
  /** Shows only a slot, or a folder, with the base; asked again, everything. What is being drawn always shows, so it moves there. */
  const only = (what: Part | string) => {
    setPreview("character");
    const to = typeof what === "string" ? drawnIn(doc, what) : what, next = showOnly(doc, showing, what);
    if (to && next.alone && to.id !== part.id) choosePart(to);
    setShowing(next);
  };
  const addPart = (name: string, category: string | undefined) => {
    const next = newFeature(category ? withNewCategory(now.current.doc, category) : now.current.doc, name, category);
    setAdding(false);
    if (sideTab === "kit") setKitOn({}); else setSideTab("draw");
    change(() => next, COPY.stepAdded(name));
    setTool((t) => ({ ...t, use: toPaint(t.use), shade: startShade(next, next.parts.at(-1)!.layers[0]!) }));
  };
  const renameSlot = async (p: Part) => {
    const name = await ask.name(COPY.renameIt(p.name), p.name);
    if (name?.trim() && name.trim() !== p.name) editPart(p.id, (x) => ({ ...x, name: name.trim() }), COPY.stepRenamed(name.trim()));
  };
  /** Asks, then deletes a slot and everything drawn for it. */
  const deleteSlot = async (p: Part): Promise<boolean> => {
    if (doc.parts.length < 2 || !(await ask.confirm(COPY.deletePart(p.name), COPY.remove))) return false;
    change((d) => withoutPart(d, p.id), COPY.stepDeleted(p.name));
    return true;
  };
  const settingsLayer = settings ? part.layers.find((l) => l.id === settings.at) : undefined;
  /** Asks, then deletes a layer of the feature picked. False: it stays. */
  const deleteLayer = async (l: Layer, p = part): Promise<boolean> => {
    if (!canDeleteLayer(p, l) || !(await ask.confirm(COPY.deleteLayer(l.name), COPY.remove))) return false;
    change((d) => withoutLayer(d, l.id), COPY.stepDeleted(l.name));
    return true;
  };
  const selectArtwork = (p: Part, o: Option, l?: Layer) => {
    const available = layersOf(p, o);
    const next = l ?? available.find((x) => x.id === doc.layerId && !showing.hidden.has(x.id))
      ?? artworkLayers(doc, p, o).find((x) => !x.mask && !showing.hidden.has(x.id) && isOn(character, x))
      ?? artworkLayer(doc, p, o);
    if (next) choosePart(p, next, o);
  };
  const swapArtwork = (p: Part, from: Option, to: Option) => {
    if (wornOf(character, p).includes(from)) dress((c) => swapWorn(c, p, from, to), COPY.stepIn(p.name, to.name));
    if (p === part && from === option) selectArtwork(p, to);
  };
  /** A new option with nothing drawn yet, planned in Kit. */
  const planOption = () => {
    const id = crypto.randomUUID(), taken = new Set(part.options.map((o) => o.name));
    let n = part.options.length + 1;
    while (taken.has(`${part.name} ${n}`)) n++;
    change((d) => withPlanned(d, part.id, { id, name: `${part.name} ${n}` }), COPY.stepAdded(`${part.name} ${n}`));
    return id;
  };
  /** A new option: empty, or starting as a copy of one the part already has. */
  const addOption = (from?: Option, to: Part = part) => {
    const id = crypto.randomUUID();
    if (from) {
      for (const l of layersOf(to, from)) {
        const source = pictureKey(from, l), copy = pictureKey({ id, name: "" }, l);
        if (!painting.has(source)) continue;
        painting.layer(copy).load(painting.layer(source).canvas);
      }
    }
    const taken = new Set(to.options.map((o) => o.name));
    let n = to.options.length + 1;
    while (taken.has(`${to.name} ${n}`)) n++;
    const created = { id, name: `${to.name} ${n}`, ...(from?.drawnOn ? { drawnOn: from.drawnOn } : {}) };
    /** The levels of the drawings copied go with them. */
    const levels = from && doc.levels && { ...doc.levels, ...Object.fromEntries(layersOf(to, from).flatMap((l) => { const was = doc.levels![pictureKey(from, l)]; return was ? [[pictureKey(created, l), was]] : []; })) };
    const next: Doc = from ? {
      ...doc, ...(levels ? { levels } : {}),
      parts: doc.parts.map((p) => p.id === to.id ? { ...p, options: [...p.options, created], layers: p.layers.map((l) => l.only?.includes(from.id) ? { ...l, only: [...l.only, id] } : l) } : p),
      // In place of the one it was made from: worn together they would look like one.
      character: sideTab === "kit" ? character : to.many ? toggled(wornOf(character, to).some((o) => o.id === from.id) ? toggled(character, to, from.id) : character, to, id) : withPick(character, to.id, id),
      partId: to.id, optionId: id, layerId: artworkLayer(doc, to, from)!.id,
    } : withBlankOption(doc, to.id, created);
    change(() => next, from ? COPY.stepCopied(from.name) : COPY.stepAdded(created.name));
    const its = next.parts.find((p) => p.id === to.id)!.layers.find((l) => l.id === next.layerId);
    if (its && !from) setTool((t) => ({ ...t, use: toPaint(t.use), shade: startShade(next, its) }));
    if (sideTab !== "kit" || !from) setSideTab("draw");
  };
  const editPart = (id: string, to: (p: Part) => Part, label: string) => change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === id ? to(p) : p)) }), label);
  const renameOption = async (p: Part, o: Option) => {
    const name = await ask.name(COPY.renameIt(o.name), o.name);
    if (name && name !== o.name) editPart(p.id, (x) => ({ ...x, options: x.options.map((y) => (y.id === o.id ? { ...y, name } : y)) }), COPY.stepRenamed(name));
  };
  /** The option of a slot that is drawn on, or would be. */
  const drawnOf = (p: Part) => (p.id === part.id ? option : pickOf(character, p));
  const clearLayer = async (p: Part = part, l: Layer = layer) => {
    selecting.putDown();
    const o = drawnOf(p);
    if (!o || !(await ask.confirm(COPY.askClear(p.layers.length > 1 ? `${o.name}, ${l.name}` : o.name), COPY.clearShort))) return;
    const key = pictureKey(o, l);
    painting.remember(key, false, COPY.stepIn(COPY.clearShort, o.name));
    painting.layer(key).clear();
    changed(key);
  };
  const deleteOption = async (p: Part, o: Option) => {
    if (p.options.length < 2 || !(await ask.confirm(COPY.deleteOption(o.name), COPY.remove))) return;
    change((d) => withoutOption(d, p.id, o.id), COPY.stepDeleted(o.name));
  };
  /** A layer only the option being drawn has: a coat's buttons. */
  /** From Kit: a layer every option of the feature has. */
  const newFeatureLayer = (): string => {
    const id = crypto.randomUUID(), names = part.layers.map((l) => l.name);
    let n = names.length + 1;
    while (names.includes(COPY.newLayer(n))) n++;
    change((d) => withNewLayer(d, part.id, id, COPY.newLayer(n)), COPY.stepAdded(COPY.newLayer(n)));
    return id;
  };
  const newOptionLayer = (as?: "part" | "behind") => {
    if (!option) return;
    const id = crypto.randomUUID(), names = layersOf(part, option).map((l) => l.name);
    let n = names.length + 1;
    while (names.includes(COPY.newLayer(n))) n++;
    const name = as === "behind" && !names.includes(COPY.backLayer) ? COPY.backLayer : COPY.newLayer(n);
    change((d) => {
      const next = withNewLayer({ ...d, layerId: layer.id }, part.id, id, name, option.id, as === "part");
      return { ...next, ...(as === "behind" ? { stack: [id, ...next.stack.filter((x) => x !== id)] } : {}), layerId: id };
    }, COPY.stepAdded(name));
  };
  const renameArtPart = async (id: string) => {
    const current = part.components?.find((x) => x.id === id);
    if (!current) return;
    const name = (await ask.name(COPY.renameArtPart, current.name))?.trim();
    if (name && name !== current.name) editPart(part.id, (p) => ({ ...p, components: p.components?.map((x) => (x.id === id ? { ...x, name } : x)) }), COPY.stepRenamed(name));
  };
  const savePerson = async (i: number) => {
    const { on, people } = castOf(doc), who = people[i];
    if (!who) return;
    // As they are seen: in what is being drawn.
    const as = i === on ? character : wearing(doc, who.character, part, option);
    const name = await ask.name(COPY.nameCharacter, as.name?.trim() || COPY.character(doc.saved.length + 1));
    if (name) change((d) => ({ ...d, saved: [...d.saved, { ...as, id: crypto.randomUUID(), name }] }), COPY.stepAdded(name));
  };
  const picker = useRef<HTMLInputElement>(null);
  const kitPicker = useRef<HTMLInputElement>(null);
  const bringIn = async (file: File | undefined) => {
    if (!file || !target) return;
    const picture = await createImageBitmap(file);
    painting.remember(target, false, COPY.stepIn(COPY.importIt, part.name));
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
  const filled = (key: string) => painting.has(key) && !!painting.layer(key).bounds();
  /** More pictures changed at once than undo has room for: it starts again from here, as going back half way would be worse. */
  const noStepsLeft = () => { painting.clear(); noted(); };
  /** A layer that keeps its pictures' colours, or one that is grey: turning it grey takes the colours out of its pictures. One undo step, where there is room for it. */
  const keepLayer = async (l: Layer, keep: boolean, also: { edit: (d: Doc) => Doc; label: string } = { edit: (d) => d, label: COPY.stepIn(l.name, COPY.ownColours) }): Promise<void> => {
    const owner = doc.parts.find((p) => p.layers.some((x) => x.id === l.id)) ?? part;
    const keys = owner.options.map((o) => pictureKey(o, l)).filter(filled), coloured = keys.filter((k) => painting.layer(k).hasColour);
    if (!keep && coloured.length && !(await ask.confirm(COPY.askGrey(l.name), COPY.greyscale))) return;
    const { label } = also, room = keep || coloured.length <= MAX_STEPS;
    change((d) => also.edit(withKeep(d, { [l.id]: keep })), label);
    if (!keep) for (const k of coloured) { if (room) painting.remember(k, true, label); painting.layer(k).turnGrey(); changed(k); }
    if (!room) noStepsLeft();
    if (keep && keys.length && !coloured.length) await ask.tell(COPY.stillGrey);
  };
  /** Gives a layer a palette. One that kept its colours turns grey first, if that is wanted, in the same step. */
  const paletteOn = async (p: Part, l: Layer, id: string) => {
    const label = COPY.stepIn(p.layers.length > 1 ? l.name : p.name, COPY.palette);
    const edit = (d: Doc): Doc => { const now = d.parts.find((x) => x.id === p.id), its = now?.layers.find((x) => x.id === l.id); return now && its ? withPaletteOn(d, now, its, id) : d; };
    if (l.keep) await keepLayer(l, false, { edit, label });
    else change(edit, label);
  };
  /** The images into their places: one undo step for the drawings they take the place of, where there is room for it. */
  const importImages = async ({ doc: next, files }: Import) => {
    const room = files.filter((f) => painting.has(f.key)).length <= MAX_STEPS;
    change(() => next, COPY.importIt);
    const keys: string[] = [];
    for (const { file, key, keep } of files) {
      const picture = await createImageBitmap(file).catch(() => undefined);
      if (!picture) continue;
      if (room && painting.has(key)) painting.remember(key, true, COPY.importIt);
      painting.layer(key).bringIn(picture, picture.width, picture.height, keep);
      picture.close();
      keys.push(key);
    }
    if (!room) noStepsLeft();
    setIncoming(undefined);
    const l = next.parts.flatMap((p) => p.layers).find((x) => x.id === next.layerId);
    if (l && !l.keep) setTool((t) => ({ ...t, use: toPaint(t.use), shade: startShade(next, l) }));
    for (const key of keys) changed(key);
  };

  // ----- colour lists, skin tones among them -----
  const tuned = tuning ? tuneLineup(doc) : undefined;
  const tuneView = tuning ? viewOf(doc, (p, x) => (!tuneOn || p.id === tuneOn.part) && materialOf(doc, x).id === tuning && !x.keep) : WHOLE;
  const listCalled = (id: string): ColourList | undefined => { const m = doc.palettes.find((x) => x.id === id); return m?.colours ? { id: m.id, name: materialName(m), colours: m.colours } : undefined; };
  const colourActions: ColourActions = {
    // A colour picked for something that fades and is at nothing (lipstick) puts it on too.
    pick: (axis, id) => dress((c) => {
      const off = new Map(doc.parts.flatMap((p) => [p, ...ownLayers(p)].filter((x) => fadeOf(c, x) <= 0 && fadeIds(p, (l) => axisOf(doc, l) === axis).includes(x.id)).map((x) => [x.id, backAt(p, x.id)] as const)));
      return withFades(withPicked(doc, c, axis, id), [...off.keys()], (x) => off.get(x)!);
    }, COPY.stepIn(axisName(doc, axis), listFor(doc, axis).colours.find((x) => x.id === id)?.name || COPY.unnamedColour)),
    fade: (id, to) => dress((c) => withFades(c, [id], to), COPY.stepIn(doc.parts.flatMap((p) => [p, ...p.layers]).find((x) => x.id === id)?.name ?? "", COPY.opacity), `fade:${id}`),
    add: (axis, by) => {
      const list = listFor(doc, axis), id = crypto.randomUUID(), colour = { id, name: newColourName(list.colours, axis === SKIN ? COPY.newTone : COPY.newColour), colour: colourOf(doc, character, axis).colour };
      change((d) => { const next = withColours(d, list.id, (all) => [...all, colour]); return { ...next, character: withPicked(next, next.character, axis, id) }; }, COPY.stepAdded(colour.name));
      setEditing({ listId: list.id, colourId: id, by, visit: crypto.randomUUID() });
    },
    edit: (listId, colourId, by) => setEditing({ listId, colourId, by, visit: crypto.randomUUID() }),
    menu: openCtx,
    move: (listId, id, to, drag) => change((d) => withColourAt(d, listId, id, to), COPY.stepIn(listCalled(listId)?.name ?? COPY.colours, COPY.stepOrder), `order:${drag}`),
  };
  /** A layer that had one look gets colours: the one it had, and another to change at once. */
  const addFirstColour = (l: Layer, by: DOMRect) => {
    const p = doc.parts.find((x) => x.layers.some((y) => y.id === l.id)) ?? part, palette = crypto.randomUUID(), id = crypto.randomUUID();
    let name = p.name;
    for (let n = 2; doc.palettes.some((x) => materialName(x) === name); n++) name = `${p.name} ${n}`;
    // The colour it had is the one most of the drawing shows: black for lashes painted dark.
    const its = drawnOf(p), key = its && pictureKey(its, l), common = key && painting.has(key) ? commonGrey(greysOf(painting.layer(key).snapshot())) : undefined;
    const shown = common === undefined ? undefined : (key && doc.levels?.[key] ? levelsTable(doc.levels[key]!)[common]! : common) / 255;
    change((d) => {
      const first = withFirstColour(d, l, palette, name, COPY.newColour(1), shown), axis = axisOf(first, first.parts.flatMap((x) => x.layers).find((x) => x.id === l.id)!);
      const next = withColours(first, palette, (all) => [...all, { id, name: COPY.newColour(2), colour: all[0]!.colour }]);
      return axis ? { ...next, character: withPicked(next, next.character, axis, id) } : next;
    }, COPY.addColour);
    setGreyView(false);
    setEditing({ listId: palette, colourId: id, by, visit: crypto.randomUUID() });
  };
  /** A copy of a colour beside it, worn at once and open to change. `axis`: the choice it was made from; none: one that has it, what is drawn first. */
  const duplicateColour = (listId: string, from: string, by: DOMRect, axis = [...axesOf(doc, part), ...axesOf(doc)].find((a) => listFor(doc, a).id === listId)) => {
    const list = listCalled(listId), was = list?.colours.find((c) => c.id === from), id = crypto.randomUUID();
    if (!list || !was) return;
    let n = 2;
    while (list.colours.some((c) => c.name === `${was.name} ${n}`)) n++;
    change((d) => { const next = withCopy(d, list.id, from, { id, name: `${was.name} ${n}`.trim() }); return axis ? { ...next, character: withPicked(next, next.character, axis, id) } : next; }, COPY.stepCopied(was.name || COPY.unnamedColour));
    setEditing({ listId, colourId: id, by, visit: crypto.randomUUID() });
  };
  const paletteActs: PaletteActs = { keep: (l) => void keepLayer(l, true), assign: (l, id) => void paletteOn(part, l, id) };
  const createPalette = async (p?: Part) => {
    const name = (await ask.name(COPY.nameMaterial, p?.name ?? ""))?.trim();
    if (!name) return;
    const palette = newPalette(crypto.randomUUID(), name, COPY.newColour(1));
    change((d) => {
      const next = { ...d, palettes: [...d.palettes, palette] };
      return p ? withFeaturePalette(next, p.id, palette.id) : next;
    }, COPY.stepNew(name));
    openMaterials(palette.id, palette.colours?.[0]?.id, { part: (p ?? part).id, option: option?.id });
  };

  /** Whether a picture has anything painted on it. */
  const isDrawn = (key: string) => {
    if (!boxes.current.has(key)) boxes.current.set(key, painting.has(key) ? painting.layer(key).bounds() : undefined);
    return !!boxes.current.get(key);
  };
  const choosePreview = (next: Preview) => {
    setPreview(next);
    setShowing((s) => ({ hidden: s.hidden }));
  };
  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void, shown: string, title?: string) => (
    <label className="row" title={title}>
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} />
      <span className="num">{shown}</span>
    </label>
  );
  const W = doc.width, H = doc.height, kitPerson = doc.saved.find((x) => x.id === kitOn.saved), player = playing ?? defaultCharacter(doc, isDrawn);
  /** A small picture of the whole canvas, this wide, in the canvas's own shape. */
  const tall = (wide: number) => Math.max(1, Math.round((wide * H) / W));
  const sideTabs = (
    <div className="pill places" role="tablist" aria-label={COPY.sideTabs}>
      {([["kit", COPY.kitTab], ["draw", COPY.drawTab], ["build", COPY.build]] as const).map(([id, name]) => <button key={id} role="tab" aria-selected={sideTab === id} onClick={() => goPlace(id)}>{name}</button>)}
    </div>
  );
  /** What is being drawn, for a palette's window to show it on. */
  const drawnOn: TuneOn = { part: part.id, option: option?.id, layer: layer.id };
  /** What the brush paints in, as it looks on the canvas. The other tools have no colour: white. */
  const shadeAt = Math.min(255, Math.max(0, Math.round(tool.shade))) * 4;
  const strokeColour: readonly [number, number, number] = tool.use !== "paint" ? [255, 255, 255] : layer.mask ? [148, 118, 224] : keeps ? hexRgb(ink) : [ramp[shadeAt]!, ramp[shadeAt + 1]!, ramp[shadeAt + 2]!];
  const palettePanel = <PalettePanel doc={doc} part={part} option={option} layer={layer} actions={colourActions} addFirst={addFirstColour} open={(id, colour) => openMaterials(id, colour, drawnOn)} />;
  const nameOf = (id: string) => doc.parts.find((p) => p.id === id)?.name ?? "";
  /** The levels of a drawing. */
  const setLevels = (key: string) => (l: Levels | undefined) => { const at = spotOf(doc, key); change((d) => withLevels(d, key, l), COPY.stepIn(doc.parts.flatMap((p) => p.options).find((o) => o.id === at?.option)?.name ?? "", COPY.levels), `levels:${key}`); };
  const lists: ListProps = {
    doc, part, layer, option, folded: foldedGroups, foldGroup: (name) => setFoldedGroups(flipped(foldedGroups, name)), unseen, alone: showing.alone?.by, small,
    act: {
      keepFolder,
      choose: selectArtwork, swap: swapArtwork,
      hide: (ids) => setShowing((s) => withEyes(doc, s, ids)), hideLayer: (id) => setShowing((s) => withLayerEye(s, id)), only,
      newLayer: newOptionLayer, renamePart: (id) => void renameArtPart(id), menu: openCtx,
      toFolder: (id, name, drag) => change((d) => inFolder(d, id, name), COPY.stepMoved(nameOf(id)), `draw:${drag}`),
      reorder: (fromId, toId, drag) => change((d) => {
        const fromIdx = d.parts.findIndex((x) => x.id === fromId), toIdx = d.parts.findIndex((x) => x.id === toId);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return d;
        const target = d.parts[toIdx]!, moved = { ...d.parts[fromIdx]!, group: target.group };
        const parts = d.parts.filter((x) => x.id !== fromId);
        parts.splice(toIdx, 0, moved);
        return { ...d, parts };
      }, COPY.stepMoved(nameOf(fromId)), `draw:${drag}`),
    },
  };
  /** What is pinned and can be hidden, and whether all of it is. */
  const pinned = doc.parts.filter((p) => keepsShowing(doc, p) && wornOf(character, p).length && canHide(doc, p)), pinnedGone = pinned.every((p) => unseen.has(p.id));
  const toolName = { pick: COPY.pickTool, select: COPY.select, transform: COPY.transform, paint: COPY.brush, erase: COPY.eraser, smudge: COPY.smudge, push: COPY.liquify, dodge: COPY.dodge, burn: COPY.burn, dropper: COPY.dropper, move: COPY.move }[tool.use];
  /** Draw's panels, whichever side each is on. */
  const panels: Record<PanelId, PanelBody> = {
    shade: { about: keeps ? ink : shadeName, body: keeps ? <div className="group">
            <ColourBar label={COPY.inkColour} value={ink} onChange={(hex) => { setInk(hex); setTool((t) => ({ ...t, use: toPaint(t.use) })); }} />
            <p className="about">{COPY.ownColours}</p>
            <LayerBlend layer={layer} change={change} />
          </div> : <div className="group">
            <div className="shaderow"><div className="shades" role="group" aria-label={COPY.shades}>
              {marks.map((x) => <button key={x.id} className="shadebox" style={{ background: rampCss(ramp, x.at * 255) }} aria-pressed={x.id === shadeOn?.id} aria-label={x.name} title={x.name} onClick={() => setTool((t) => ({ ...t, shade: Math.round(x.at * 255), use: toPaint(t.use) }))} />)}
            </div><button className="bare" title={COPY.fineTuneShading} aria-label={COPY.fineTuneShading} onClick={() => { const axis = axisOf(doc, layer); if (material.id) openMaterials(material.id, axis ? colourOf(doc, character, axis).id : undefined, drawnOn); else void createPalette(part); }}><PencilIcon /></button></div>
            <RampStrip bare ramps={[ramp]} marks={marks} at={shadeless ? undefined : tool.shade / 255} label={COPY.shade} pick={(at) => setTool((t) => ({ ...t, shade: Math.round(at * 255), use: toPaint(t.use) }))} />
          </div> },
    brush: { name: toolName, body: tool.use === "select" ? <SelectOptions on={selecting} ready={!!target && painting.has(target)} elsewhere={elsewhere} slider={slider} />
          : tool.use === "transform" ? <TransformOptions on={selecting} />
          : !hasBrush(tool.use) ? <div className="group"><p className="about">{COPY.noOptions}</p></div>
          : <div className="group">
            {tool.use === "paint" && <BrushPicker value={tool.tip} onChange={chooseTip} menu={openCtx} ask={ask} />}
            <BrushStroke tip={tool.use === "paint" ? tool.tip : undefined} size={tool.size} soft={tool.soft} strength={strength} colour={strokeColour} />
            {slider(COPY.size, sizeToSlider(tool.size), 0, 1000, (v) => setTool({ ...tool, size: sliderToSize(v) }), `${tool.size}px`, `${COPY.size} (${keyHint("smaller")} ${keyHint("larger")})`)}
            {!(tool.use === "paint" && isStamp(tool.tip)) && slider(COPY.soft, Math.round(tool.soft * 100), 0, 100, (v) => setTool({ ...tool, soft: v / 100 }), `${Math.round(tool.soft * 100)}%`)}
            {slider(COPY.strength, Math.round(strength * 100), 5, 100, (v) => setTool({ ...tool, [strengthOf(tool.use)]: v / 100 }), `${Math.round(strength * 100)}%`)}
          </div> },
    preview: { body: <div className="group nowdrawing" data-thing>
                <MoreButton name={layer.name} on={{ kind: "layer", id: layer.id }} open={openCtx} />
                <canvas ref={grey} className="grey" width={CELL * 2} height={tall(CELL * 2)} />
                {(layer.mask || layer.fades) && part.layers.length > 1 && (
                  <button className="small withicon" disabled={!target} onClick={guessMask}><MaskIcon /><span>{COPY.autofill}</span></button>
                )}
                <div className="pair">
                  <button className="small withicon" disabled={!target} title={keeps ? COPY.openKeptAbout : COPY.openPictureAbout} onClick={() => picker.current?.click()}><ImportIcon /><span>{COPY.importIt}</span></button>
                  <button className="small withicon" disabled={!target} title={keeps ? COPY.exportKeptAbout : COPY.exportAbout} onClick={() => void saveGrey()}><ExportIcon /><span>{COPY.exportIt}</span></button>
                </div>
              </div> },
    layers: { add: <AddLayer option={option} act={lists.act} />, body: <LayersPanel {...lists} /> },
    canvas: { add: pinned.length > 0 && <button className="bare" title={tip("pinned", pinnedGone ? COPY.showPinned : COPY.hidePinned)} aria-label={pinnedGone ? COPY.showPinned : COPY.hidePinned} aria-pressed={pinnedGone} onClick={togglePinned}>{pinnedGone ? <EyeOffIcon /> : <EyeIcon />}</button>, body: <CanvasPanel {...lists} /> },
    palette: { body: palettePanel },
    levels: { body: keeps || !target ? <p className="about">{keeps ? COPY.ownColours : COPY.nothingToDraw}</p>
      : <LevelsPanel levels={levels} greys={greys} base={baseAt(material)} set={setLevels(target)} /> },
    compare: { body: <ComparePanel doc={doc} part={part} option={option} layer={layer} by={compareBy} setBy={setCompareBy} small={small} go={go} pick={(axis, id) => { setGreyView(false); colourActions.pick(axis, id); }} /> },
    people: { body: <People
      cast={castOf(doc)} small={small} size={{ width: CELL, height: tall(CELL) }} closeUp={closeUp} setCloseUp={setCloseUp} compare={toggleCompare}
      choose={(i) => {
        setGreyView(false);
        if (i !== castOf(doc).on) change((d) => withPerson(d, i, part, option), COPY.stepPerson);
      }}
      keep={keepPerson} menu={openCtx}
      roll={() => change((d) => ({ ...d, cast: rolled(d) }), COPY.random)}
    /> },
  };

  // ----- files -----
  const pictures = () => Object.fromEntries(pictureKeys(doc).filter((k) => painting.has(k)).map((k) => [k, painting.layer(k).canvas.toDataURL("image/png")]));
  const saveKit = () => { selecting.putDown(); download(new Blob([JSON.stringify({ kit: FORMAT, doc, pictures: pictures() } satisfies KitFile)], { type: "application/json" }), `${fileName(doc.name || COPY.unnamedKit)}.kit.json`); };
  const openKitFile = async (file: File | undefined) => {
    if (!file) return;
    const kit = readKitFile(await file.text());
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
  const savePicture = (canvas: HTMLCanvasElement | null) => canvas?.toBlob((b) => b && download(b, `${fileName(doc.saved.find((x) => x.id === changing)?.name || doc.name || "character")}.png`), "image/png");
  const saveGrey = async (p: Part = part, l: Layer = layer) => {
    const o = drawnOf(p), key = o && pictureKey(o, l);
    if (key) download(await pngOf(painting.layer(key).baked(l.keep && !l.mask ? undefined : doc.levels?.[key])), `${fileName(p.name)}-${fileName(o.name)}-${fileName(l.name)}.png`);
  };

  const [exporting, setExporting] = useState(false);
  const exportTo = async (to: keyof typeof COPY.exports) => {
    if (exporting) return;
    selectingNow.current.putDown();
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

  return (
    <div className={`app ${sideTab}${inDraw ? layout.away.map((x) => ` no${x}`).join("") : ""}`} style={{ "--ar": `${W} / ${H}`, "--arn": W / H } as CSSProperties}>
      <header className="top">
        <div className="where">
        <button className="square" title={tip("back")} aria-label={COPY.goBack} disabled={!canStep.back} onClick={() => step("back")}><BackIcon /></button>
        <button className="square" title={tip("forward")} aria-label={COPY.goForward} disabled={!canStep.forward} onClick={() => step("forward")}><ForwardIcon /></button>
        <KitMenu
          space={room} pictures={kitPictures} kits={kits} currentId={kitId.current} name={doc.name} open={menu === "kits"} setOpen={(open) => setMenu(open ? "kits" : undefined)}
          openKit={(id) => void switchKit(id)} renameKit={(k) => void renameKit(k)} duplicateKit={(k) => void duplicateKit(k)} downloadKit={(k) => void downloadKit(k)} deleteKit={(k) => void deleteKit(k)}
          newKit={() => setCreating("new")} openFile={() => kitPicker.current?.click()}
          update={() => void flush().then(() => location.reload())} size={COPY.canvasSizeIs(W, H)} resize={() => setSizing(true)}
        />
        {inDraw && <Crumbs
          doc={doc} part={part} option={option} open={menu === "feature" || menu === "option" ? menu : undefined} setOpen={setMenu} small={small} go={go}
          newOption={(p, from) => addOption(from, p)} newFeature={(folder) => setAdding({ folder })}
        />}
        </div>
        {sideTabs}
        <div className="doing">
        <span className="status">{!ready ? COPY.opening : exporting ? COPY.exporting : saving ? COPY.saving : COPY.saved}</span>
        <button className="square" title={tip("undo")} aria-label={COPY.undo} disabled={!canUndo} onClick={undo}><UndoIcon /></button>
        <button className="square" title={tip("redo")} aria-label={COPY.redo} disabled={!canRedo} onClick={redo}><RedoIcon /></button>
        <button ref={historyButton} className="square" title={COPY.history} aria-label={COPY.history} aria-pressed={historyOpen} aria-expanded={historyOpen} onClick={() => setHistoryOpen((o) => !o)}><HistoryIcon /></button>
        {inDraw && <>
          <HeaderMenu label={COPY.layout} title={COPY.layouts} open={menu === "layout"} setOpen={(open) => setMenu(open ? "layout" : undefined)}>
            <LayoutMenu
              all={layouts} close={closeMenu} change={setLayout} use={(l) => setLayouts((all) => ({ ...all, now: l }))} remove={(name) => setLayouts((all) => ({ ...all, own: all.own.filter((l) => l.name !== name) }))}
              save={() => void ask.name(COPY.nameLayout, "").then((name) => name?.trim() && setLayouts((all) => savedAs(all, name.trim())))}
            />
          </HeaderMenu>
          {SIDES.map((x) => { const shown = !layout.away.includes(x); return <button key={x} className="square" title={COPY.sideShown[x]} aria-label={COPY.sideShown[x]} aria-pressed={shown} onClick={() => setLayout((l) => withSide(l, x, !shown))}>{x === "left" ? <SideLeftIcon /> : x === "right" ? <SideRightIcon /> : <SideBottomIcon />}</button>; })}
        </>}
        <HeaderMenu icon={<ImportIcon />} label={COPY.importKitArt} title={COPY.importInto} open={menu === "import"} setOpen={(open) => setMenu(open ? "import" : undefined)}>
          <div className="heading">{COPY.importInto}</div>
          <MenuItem label={COPY.importImagesOpen} close={closeMenu} act={() => imagesPicker.current?.click()} />
          <MenuItem label={COPY.importFolderOpen} close={closeMenu} act={() => folderPicker.current?.click()} />
        </HeaderMenu>
        <HeaderMenu icon={<ExportIcon />} label={COPY.exportKit} title={COPY.exportFor} disabled={exporting} open={menu === "export"} setOpen={(open) => setMenu(open ? "export" : undefined)}>
          <div className="heading">{COPY.exportFor}</div>
          {(["godot", "renpy", "picrew", "psd", "png"] as const).map((to) => <MenuItem key={to} label={COPY.exports[to]} close={closeMenu} act={() => void exportTo(to)} />)}
          <hr />
          <MenuItem label={COPY.kitFile} close={closeMenu} act={saveKit} />
        </HeaderMenu>
        </div>
        <input ref={kitPicker} type="file" accept=".json,application/json" hidden onChange={(e) => { void openKitFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={imagesPicker} type="file" accept="image/*" multiple hidden onChange={(e) => { const files = pickedFiles(e.target.files ?? []); e.target.value = ""; void openImages(files); }} />
        <input ref={folderPicker} type="file" multiple hidden {...{ webkitdirectory: "" }} onChange={(e) => { const files = pickedFiles(e.target.files ?? []); e.target.value = ""; void openImages(files); }} />
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void bringIn(e.target.files?.[0]); e.target.value = ""; }} />
      </header>

      {inDraw && <>
        <nav className="toolbar" aria-label={COPY.tools}>
            <button className="square" title={tip("pick")} aria-label={COPY.pickTool} aria-pressed={tool.use === "pick"} onClick={() => choose("pick")}><PointerIcon /></button>
            <button className="square" title={tip("select")} aria-label={COPY.select} aria-pressed={tool.use === "select"} onClick={() => choose("select")}><LassoIcon /></button>
            <button className="square" title={tip("transform")} aria-label={COPY.transform} aria-pressed={tool.use === "transform"} onClick={() => choose("transform")}><TransformIcon /></button>
            <hr />
            <button className="square" title={tip("paint")} aria-label={COPY.brush} aria-pressed={tool.use === "paint"} onClick={() => choose("paint")}><BrushIcon /></button>
            <button className="square" title={tip("erase")} aria-label={COPY.eraser} aria-pressed={tool.use === "erase"} onClick={() => choose("erase")}><EraserIcon /></button>
            <button className="square" title={tip("smudge")} aria-label={COPY.smudge} aria-pressed={tool.use === "smudge"} onClick={() => choose("smudge")}><SmudgeIcon /></button>
            <button className="square" disabled={keeps} title={tip("push")} aria-label={COPY.liquify} aria-pressed={tool.use === "push"} onClick={() => choose("push")}><LiquifyIcon /></button>
            <hr />
            <button className="square" disabled={keeps} title={tip("dodge")} aria-label={COPY.dodge} aria-pressed={tool.use === "dodge"} onClick={() => choose("dodge")}><DodgeIcon /></button>
            <button className="square" disabled={keeps} title={tip("burn")} aria-label={COPY.burn} aria-pressed={tool.use === "burn"} onClick={() => choose("burn")}><BurnIcon /></button>
            <hr />
            <button className="square" title={tip("dropper")} aria-label={COPY.dropper} aria-pressed={tool.use === "dropper"} onClick={() => choose("dropper")}><DropperIcon /></button>
        </nav>
        {(["left", "right"] as const).map((x) => <Sidebar key={x} side={x} layout={layout} change={setLayout} drag={panelDrag} panels={panels} />)}
      </>}

      <main className="middle" hidden={!inDraw}>
        <div className={`stage${comparing ? " away" : ""}`} ref={stage} onPointerDownCapture={stageDown} onPointerMoveCapture={stageMove} onPointerUpCapture={stageUp} onPointerCancelCapture={stageUp} onPointerDown={selectDown} onPointerMove={selecting.move} onPointerUp={selectUp} onPointerCancel={selectUp}>
          <div className={`sheet${lightBack ? " light" : ""}`} ref={sheet} style={{ ...(inDraw && showing.alone && blendOf(material) !== "normal" && hiddenWorn === wornSlots - 1 ? { background: tone.colour } : {}), transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.z})` }}>
          {inDraw && trace?.visible && trace.placement === "behind" && <TraceStageImage trace={trace} width={W} height={H} />}
          <canvas
            ref={main}
            className={`painting${moving ? " moving" : !inDraw || picking ? " picking" : ""}`}
            width={W}
            height={H}
            onPointerDown={(e) => { down(e); followRing(e); }}
            onPointerMove={(e) => { move(e); followRing(e); followPick(e); }}
            onPointerUp={(e) => { up(e); followRing(e); }}
            onPointerCancel={(e) => { up(e); followRing(e); }}
            onPointerLeave={(e) => { followRing(e); followPick(e); }}
            // A mouse's right button opens the menu. A finger or pen held still is drawing, never a menu.
            onContextMenu={(e) => { const by = (e.nativeEvent as PointerEvent).pointerType; e.preventDefault(); if (inDraw && by !== "touch" && by !== "pen") openCtx({ x: e.clientX, y: e.clientY, by: e.currentTarget.getBoundingClientRect() }, { kind: "canvas" }); }}
          />
          {inDraw && trace?.visible && trace.placement === "above" && <TraceStageImage trace={trace} width={W} height={H} />}
          {inDraw && trace?.visible && traceMove && <TraceMover trace={trace} width={W} change={patchTrace} />}
          {inDraw && <SelectOverlay on={selecting} width={W} height={H} z={zoom.z} perPixel={W / ((main.current?.offsetWidth || W) * zoom.z)} painting={hasBrush(tool.use)} />}
          {inDraw && over && <canvas ref={overlay} className="pickover" width={W} height={H} aria-hidden="true" />}
          {inDraw && over && overBox && <div className="pickbox" aria-hidden="true" style={{ left: `${overBox.x * 100}%`, top: `${overBox.y * 100}%`, width: `${overBox.w * 100}%`, height: `${overBox.h * 100}%`, outlineWidth: 2 / zoom.z }} />}
          {inDraw && mirror && <div className="mirrorline" style={{ left: `${mirrorAt * 100}%` }} />}
          {inDraw && doc.guide?.on && <GuideLines guide={doc.guide} width={W} height={H} z={zoom.z} move={guideMove} change={setGuide} />}
          </div>
          {inDraw && [0, ...(mirror ? [1] : [])].map((i) => <div key={i} className="brushring" ref={(el) => { rings.current[i] = el; }} />)}
          {inDraw && <button className="square onstage second" title={tip("guide")} aria-label={COPY.guide} aria-pressed={!!doc.guide?.on} aria-expanded={guideOpen} onClick={() => setGuideOpen(!guideOpen)}><RulerIcon /></button>}
          {inDraw && guideOpen && (
            <div className="guidepanel">
              <div className="heading"><span>{COPY.guide}</span><CloseButton onClick={closeGuide} /></div>
              <div className="heading">{COPY.faceGuide}</div>
              <GuidePicker
                guide={doc.guide} presets={presets} favourite={favourite} setFavourite={setFavourite}
                off={() => { setGuideMove(false); put((d) => ({ ...d, guide: { style: "stylised", ...d.guide, on: false } })); }}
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
                <span>{COPY.mirror}</span>
                <button className="small" role="switch" title={tip("mirror")} aria-label={COPY.mirror} aria-checked={mirror} aria-pressed={mirror} onClick={() => setMirror(!mirror)}>{mirror ? COPY.on : COPY.off}</button>
              </div>
              <p className="about">{COPY.symmetryAbout}</p>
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
          {inDraw && <button className="square onstage" title={COPY.tips.random} aria-label={COPY.randomAround(part.name)} onClick={() => change((d) => ({ ...d, character: around(d, part) }), COPY.random)}><DiceIcon /></button>}
          <div className="zoombar onstage">
            <button className="square" title={tip("move")} aria-label={COPY.move} aria-pressed={moving} onClick={() => choose("move")}><HandIcon /></button>
            <button className="square" title={COPY.zoomOut} aria-label={COPY.zoomOut} disabled={zoom.z <= MIN_ZOOM} onClick={() => zoomTo(zoom.z / 1.5)}><MinusIcon /></button>
            <input type="range" aria-label={COPY.zoom} min={0} max={1000} value={zoomToSlider(zoom.z)} aria-valuetext={`${Math.round(zoom.z * 100)}%`} onChange={(e) => zoomTo(sliderToZoom(Number(e.target.value)))} />
            <button className="square" title={COPY.zoomIn} aria-label={COPY.zoomIn} disabled={zoom.z >= MAX_ZOOM} onClick={() => zoomTo(zoom.z * 1.5)}><PlusIcon /></button>
            <span className="num">{Math.round(zoom.z * 100)}%</span>
            <button className="square" title={tip("fit")} aria-label={COPY.fit(Math.round(zoom.z * 100))} disabled={zoom.z === 1 && !zoom.x && !zoom.y} onClick={() => toFit()}><FitIcon /></button>
          </div>
          {inDraw && traceMove && trace && !guideOpen && <div className="hint live">{COPY.traceMoving} <CloseButton onClick={() => setTraceMove(false)} /></div>}
          {inDraw && selecting.piece && <div className="hint live"><FinishButtons on={selecting} /></div>}
          {inDraw && !selecting.piece && selecting.mask && <div className="hint live"><button className="small" onClick={selecting.deselect}>{COPY.deselect}</button></div>}
          {inDraw && guideMove && !guideOpen && <div className="hint live">{COPY.guideMoving} <CloseButton onClick={() => setGuideMove(false)} /></div>}
          {inDraw && !target && <div className="hint">{COPY.nothingToDraw}</div>}
        </div>
        {inDraw && comparing && <Crowd count={guests.length} small={small} size={{ width: 320, height: tall(320) }} choose={(i) => { change((d) => withGuest(d, part, wearing(d, guests[i]!, part, option)), COPY.stepPerson); setComparing(false); }} roll={newGuests} close={() => setComparing(false)} />}
        {inDraw && !comparing && (
          <div className="seeing">
            <div className="pill" role="group" aria-label={COPY.showOnCanvas}>
              {([["character", COPY.wholeCharacter], ["focus", COPY.focus], ["base", COPY.basePreview], ["isolate", COPY.isolate]] as const).map(([id, name]) =>
                <button key={id} className="small" aria-pressed={!showing.alone && preview === id} title={id === "character" ? tip("whole") : undefined} onClick={() => choosePreview(id)}>{name}</button>
              )}
            </div>
            <div className="pill" role="group" aria-label={COPY.showAs}>
              <button className="small" aria-pressed={!greyView} title={tip("grey", COPY.inColour)} onClick={() => setGreyView(false)}>{COPY.inColour}</button>
              <button className="small" aria-pressed={greyView} title={tip("grey")} onClick={() => setGreyView(true)}>{COPY.inGrey}</button>
            </div>
            <button className="square" title={COPY.lightBack} aria-label={COPY.lightBack} aria-pressed={lightBack} onClick={flipBack}><CheckerIcon /></button>
          </div>
        )}
        {inDraw && <Sidebar side="bottom" layout={layout} change={setLayout} drag={panelDrag} panels={panels} />}
      </main>

      {sideTab === "kit" && <>
        <KitFeatures
          doc={doc} part={kitPerson ? undefined : part} isDrawn={isDrawn} small={small} folded={foldedGroups} fold={(name) => setFoldedGroups(flipped(foldedGroups, name))}
          act={{
            pick: (p) => go(p), menu: openCtx, newFeature: (folder) => setAdding({ folder }),
            newCategory: () => void ask.name(COPY.nameFolder, "").then((name) => name?.trim() && change((d) => withNewCategory(d, name), COPY.stepAdded(name.trim()))),
            moved: (to, name, drag) => change(to, COPY.stepMoved(name), `kit:${drag}`),
          }}
        />
        {kitPerson ? <KitPerson
          key={kitPerson.id} saved={kitPerson} small={small} size={{ width: 600, height: tall(600) }}
          act={{
            close: () => setKitOn({}), edit: () => changeKept(kitPerson.id),
            rename: (name) => change((d) => ({ ...d, saved: d.saved.map((x) => (x.id === kitPerson.id ? { ...x, name } : x)) }), COPY.stepRenamed(name)),
            duplicate: () => { const id = crypto.randomUUID(); change((d) => ({ ...d, saved: [...d.saved, { ...kitPerson, id, name: `${kitPerson.name} 2` }] }), COPY.stepCopied(kitPerson.name)); setKitOn({ saved: id }); },
            remove: () => void ask.confirm(COPY.askDelete(kitPerson.name), COPY.remove).then((yes) => { if (yes) { change((d) => ({ ...d, saved: d.saved.filter((x) => x.id !== kitPerson.id) }), COPY.stepDeleted(kitPerson.name)); setKitOn({}); } }),
          }}
        /> : <KitFeature
          key={part.id} doc={doc} part={part} option={option} isDrawn={isDrawn} small={small} ask={ask}
          act={{
            pick: (o) => go(part, o), draw: (o) => { selectArtwork(part, o); goPlace("draw"); }, plan: planOption, menu: openCtx, remove: () => void deleteSlot(part), newLayer: newFeatureLayer, drawLayer: (o, l) => { goPlace("draw"); selectArtwork(part, o, l); }, change,
            palette: paletteActs,
          }}
        />}
        <KitPalettes doc={doc} act={{ createPalette: () => void createPalette(), removeUnused: () => change(withoutUnused, COPY.stepUnused), openPalette: (id) => openMaterials(id) }} />
        <KitCharacters doc={doc} on={kitOn} small={small} size={{ width: 220, height: tall(220) }} act={{ pick: (id) => setKitOn({ saved: id }), add: () => { startBuild(undefined); goPlace("build"); } }} />
        <KitOrder>
          <OrderPreview doc={doc} all={!hiddenOrder.size} reset={() => hideOrder(new Set())} render={(canvas, c) => mapper.render(stackOf(doc, c, skinOf(doc, c)).filter((x) => !hiddenOrder.has(x.id.split(":").at(-1)!)), canvas)} />
          <LayerOrder doc={doc} small={small} hidden={hiddenOrder} toggle={(id) => hideOrder(new Set(flipped(hiddenOrder, id)))}
            change={change} />
        </KitOrder>
      </>}
      {sideTab === "build" && <BuildGame
        doc={doc} who={player} resume={!!playing} small={small} size={{ width: 320, height: tall(320) }} scene={{ width: W, height: H }} isDrawn={isDrawn}
        crop={(p) => { const o = pickOf(player, p) ?? p.options.find((x) => cropOf(p, x)); return o && cropOf(p, o); }}
        at={playAt} go={(p) => setPlayAt(p.id)} started={started} start={startBuild} name={doc.saved.find((x) => x.id === changing)?.name}
        act={{ set: (p, to, label, key) => tryOut({ who: to(trial.current.who ?? player) }, label, key, p.id), random: () => tryOut({ who: drawnCharacter(doc, isDrawn) }, COPY.random), tap: (x, y) => tapped(x, y, player, (p) => { setPlayAt(p.id); toBuildPart(p.id); }), finish: finishBuild, picture: savePicture }}
      />}

      {incoming && <ImportImages doc={incoming.doc} files={incoming.files} drawn={(key) => painting.has(key)} filled={filled} ask={ask} done={importImages} close={() => setIncoming(undefined)} />}
      {dropping && <div className="veil dropping">{COPY.importDrop}</div>}
      {tuning && tuned && (
        <Materials
          doc={doc} change={change} colourActs={colourActions} only={tuneOnly} setOnly={setTuneOnly} id={tuning} choose={(id) => showPalette(id)} ask={ask} small={small} ratio={W / H}
          undo={canUndo ? undo : undefined} redo={canRedo ? redo : undefined} history={done} jump={jump}
          users={usersOf(doc, tuning)} shownOn={tunePart} showOn={(p) => newModels(tuning, { part: p.id })}
          levels={tuneTarget && tuneOption && tuneLayer && <details className="fold" open={inDraw}>
            <summary>{COPY.levels}</summary>
            <LevelsPanel levels={doc.levels?.[tuneTarget]} greys={greys} base={baseAt(materialOf(doc, tuneLayer))} set={setLevels(tuneTarget)} />
          </details>}
          compareBy={tuned.by} setCompareBy={setTuneBy} compares={comparisons(doc, tuning, tunePeople[0] ?? doc.character, tuned.options)} pictures={lineupOf(doc, tuned)}
          reroll={() => newModels(tuning, tuneOn)} closeUp={tuneView === WHOLE ? undefined : tuneClose} setCloseUp={setTuneClose} close={() => setTuning(undefined)}
        />
      )}
      {creating && <NewKit first={creating === "first"} create={(d) => void createKit(d)} readyMade={() => void openSample()} importKit={() => kitPicker.current?.click()} close={() => setCreating(undefined)} />}
      {sizing && <CanvasSize doc={doc} resize={resizeCanvas} close={() => setSizing(false)} />}
      {adding && <NewPart doc={doc} folder={adding.folder} add={addPart} ask={ask} close={() => setAdding(false)} />}
      {historyOpen && (
        <History below button={historyButton} entries={past.entries()} start={COPY.historyStart} jump={jump} close={() => setHistoryOpen(false)} />
      )}
      {ctx && <ContextMenu x={ctx.x} y={ctx.y} rows={ctxRows()} close={closeCtx} />}
      {editing && listCalled(editing.listId) && <ColourEditor key={editing.visit} list={listCalled(editing.listId)!} editing={editing} change={change} duplicate={() => duplicateColour(editing.listId, editing.colourId, editing.by)} remove={() => { setDeleting(editing); setEditing(undefined); }} close={() => setEditing(undefined)} />}
      {deleting && listCalled(deleting.listId) && <DeleteColour doc={doc} list={listCalled(deleting.listId)!} colourId={deleting.colourId} change={change} close={() => setDeleting(undefined)} />}
      {settings && settingsLayer && <LayerWindow doc={doc} part={part} layer={settingsLayer} change={change} palette={paletteActs} close={() => setSettings(false)} />}
      {!ready && <div className="veil clear" />}
      {askWindow}
    </div>
  );
}
