import { buildOrderOf, canBeMask, canDeleteLayer, folderOf, keepsShowing, wornOf, type Doc, type Layer, type Option, type Part } from "./kit";
import { listFor } from "./lists";
import { isJustThis, isWhole, type Showing } from "./showing";
import type { MenuRow } from "./ContextMenu";
import { COPY } from "./copy";
import { keyHint } from "./keys";

/** What a menu is opened on. Everything by id, so it is still right when the kit changes under it. */
export type MenuOn =
  | { kind: "slot"; id: string; /** From Kit: nothing about the canvas. */ kit?: true }
  | { kind: "folder"; name: string; /** From Kit: moves are in the order Kit and Build share. */ kit?: true }
  | { kind: "layer"; id: string; /** From Kit: nothing about the canvas. */ kit?: true }
  | { kind: "option"; id: string; kit?: true }
  | { kind: "colour"; axis: string; id: string }
  | { kind: "person"; i: number }
  | { kind: "brush"; id: string }
  | { kind: "brushset"; id: string }
  | { kind: "canvas" };

/** What the menus read of the app beside the kit. */
export type MenuState = {
  showing: Showing;
  /** The option used as a guide. */
  guide: string | undefined;
  comparing: boolean;
  undo: boolean;
  redo: boolean;
  grey: boolean;
  mirror: boolean;
  /** Which of the test characters stay. */
  kept: readonly boolean[];
};
export type MenuActs = {
  only: (what: Part | string) => void;
  /** A layer made a mask, or a layer again. */
  useAsMask: (p: Part, l: Layer) => void;
  /** `from`: it starts as a copy of that one. */
  newOption: (p: Part, from?: Option) => void;
  renameSlot: (p: Part) => void;
  /** Nothing: to no folder. */
  toFolder: (p: Part, to: string | undefined) => void;
  toNewFolder: (p: Part) => void;
  /** A layer: its window. None: the feature's page in Kit. */
  settings: (p: Part, l?: Layer) => void;
  deleteSlot: (p: Part) => void;
  renameFolder: (name: string) => void;
  pinSlot: (p: Part) => void;
  moveFolder: (name: string, by: -1 | 1, kit?: true) => void;
  addSlot: (folder: string) => void;
  ungroup: (name: string) => void;
  clear: (p: Part, l: Layer) => void;
  deleteLayer: (p: Part, l: Layer) => void;
  guide: (p: Part, o: Option) => void;
  compare: (o?: Option) => void;
  renameOption: (p: Part, o: Option) => void;
  duplicateOption: (p: Part, o: Option) => void;
  deleteOption: (p: Part, o: Option) => void;
  changeColour: (listId: string, id: string) => void;
  duplicateColour: (axis: string, id: string) => void;
  deleteColour: (listId: string, id: string) => void;
  renameBrush: (id: string) => void;
  deleteBrush: (id: string) => void;
  renameBrushSet: (id: string) => void;
  deleteBrushSet: (id: string) => void;
  keep: (i: number) => void;
  newPerson: (i: number) => void;
  savePerson: (i: number) => void;
  undo: () => void;
  redo: () => void;
  whole: () => void;
  justThis: () => void;
  grey: (on: boolean) => void;
  mirror: () => void;
  faceGuide: () => void;
  fit: () => void;
};

/** The ways to add an option to a feature: with nothing on it, or from one it has. */
export const newOptionRows = (p: Part, add: MenuActs["newOption"]): MenuRow[] => [
  { name: COPY.newOption, pick: () => add(p) },
  { name: COPY.newOptionFrom, disabled: !p.options.length, rows: p.options.map((o) => ({ name: o.name, pick: () => add(p, o) })) },
];
/**
 * The rows of the menu for the thing under the pointer. No React here. In Draw: what shows, what can be added, the thing
 * itself, then Delete. What has a button on the same line (the eye, the target, a category's pin) is not in the menu too.
 */
export function menuRows(doc: Doc, on: MenuOn, s: MenuState, act: MenuActs): MenuRow[] {
  const drawn = doc.parts.find((p) => p.id === doc.partId) ?? doc.parts[0]!;
  switch (on.kind) {
    case "slot": {
      const p = doc.parts.find((x) => x.id === on.id);
      if (!p) return [];
      const none = !wornOf(doc.character, p).length, now = folderOf(p);
      const place = (name: string, to: string | undefined): MenuRow => ({ name, on: now === to, pick: () => act.toFolder(p, to) });
      const rename: MenuRow = { name: COPY.renameOpen, pick: () => act.renameSlot(p) };
      const last: MenuRow[] = ["-", { name: COPY.remove, danger: true, disabled: doc.parts.length < 2, pick: () => act.deleteSlot(p) }];
      // The feature's page has the rest.
      if (on.kit) return [
        rename,
        { name: COPY.moveToFolder, rows: [
          ...doc.folders.map((f) => place(f.name, f.name)), place(COPY.noFolder, undefined),
          "-", { name: COPY.newFolderOpen, pick: () => act.toNewFolder(p) },
        ] },
        ...last,
      ];
      return [
        { name: COPY.showOnly, on: s.showing.alone?.by === p.id, disabled: none, pick: () => act.only(p) },
        // In a pinned category it is pinned with the rest.
        { name: COPY.pin, on: keepsShowing(doc, p), disabled: !p.keep && keepsShowing(doc, p), pick: () => act.pinSlot(p) },
        "-",
        ...newOptionRows(p, act.newOption),
        "-",
        rename,
        { name: COPY.slotSettings, pick: () => act.settings(p) },
        ...last,
      ];
    }
    case "folder": {
      const order = on.kit ? buildOrderOf(doc) : doc.folders.map((f) => f.name), place = order.indexOf(on.name);
      return [
        { name: COPY.addPart, pick: () => act.addSlot(on.name) },
        "-",
        { name: COPY.renameOpen, pick: () => act.renameFolder(on.name) },
        { name: COPY.moveUp, disabled: place < 1, pick: () => act.moveFolder(on.name, -1, on.kit) },
        { name: COPY.moveDown, disabled: place === order.length - 1, pick: () => act.moveFolder(on.name, 1, on.kit) },
        "-",
        { name: COPY.ungroup, pick: () => act.ungroup(on.name) },
      ];
    }
    case "layer": {
      const p = doc.parts.find((x) => x.layers.some((l) => l.id === on.id)), l = p?.layers.find((x) => x.id === on.id);
      if (!p || !l) return [];
      const none = !wornOf(doc.character, p).length && p.id !== drawn.id;
      if (on.kit) return [
        { name: COPY.useAsMask, on: !!l.mask, disabled: !l.mask && !canBeMask(p, l), pick: () => act.useAsMask(p, l) },
        { name: COPY.layerSettings, pick: () => act.settings(p, l) },
        "-",
        { name: COPY.remove, danger: true, disabled: !canDeleteLayer(p, l), pick: () => act.deleteLayer(p, l) },
      ];
      return [
        { name: COPY.clearShort, disabled: none, pick: () => act.clear(p, l) },
        "-",
        { name: COPY.layerSettings, pick: () => act.settings(p, l) },
        "-",
        { name: COPY.remove, danger: true, disabled: !canDeleteLayer(p, l), pick: () => act.deleteLayer(p, l) },
      ];
    }
    case "option": {
      const p = doc.parts.find((x) => x.options.some((o) => o.id === on.id)), o = p?.options.find((x) => x.id === on.id);
      if (!p || !o) return [];
      return [
        ...(on.kit ? [] : [
        { name: COPY.useAsGuide, on: s.guide === o.id, pick: () => act.guide(p, o) },
        { name: COPY.compare, pick: () => act.compare(o) },
        "-" as const,
        ]),
        { name: COPY.renameOpen, pick: () => act.renameOption(p, o) },
        { name: COPY.duplicate, pick: () => act.duplicateOption(p, o) },
        "-",
        { name: COPY.remove, danger: true, disabled: p.options.length < 2, pick: () => act.deleteOption(p, o) },
      ];
    }
    case "colour": {
      const list = listFor(doc, on.axis);
      if (!list.colours.some((c) => c.id === on.id)) return [];
      return [
        { name: COPY.changeShort, pick: () => act.changeColour(list.id, on.id) },
        { name: COPY.duplicate, pick: () => act.duplicateColour(on.axis, on.id) },
        "-",
        { name: COPY.remove, danger: true, disabled: list.colours.length < 2, pick: () => act.deleteColour(list.id, on.id) },
      ];
    }
    case "person": return [
      { name: COPY.keepShort, on: !!s.kept[on.i], pick: () => act.keep(on.i) },
      { name: COPY.newPerson, pick: () => act.newPerson(on.i) },
      { name: COPY.savePreset, pick: () => act.savePerson(on.i) },
    ];
    case "brush": return [
      { name: COPY.renameOpen, pick: () => act.renameBrush(on.id) },
      "-",
      { name: COPY.remove, danger: true, pick: () => act.deleteBrush(on.id) },
    ];
    case "brushset": return [
      { name: COPY.renameOpen, pick: () => act.renameBrushSet(on.id) },
      "-",
      { name: COPY.remove, danger: true, pick: () => act.deleteBrushSet(on.id) },
    ];
    // Every row has a key, so it has a button too (`src/keys.ts`): there is no "…" for the canvas.
    case "canvas": return [
      { name: COPY.undo, hint: keyHint("undo"), disabled: !s.undo, pick: act.undo },
      { name: COPY.redo, hint: keyHint("redo"), disabled: !s.redo, pick: act.redo },
      "-",
      { name: COPY.wholeCharacter, hint: keyHint("whole"), on: isWhole(s.showing), pick: act.whole },
      { name: COPY.justThis, hint: keyHint("whole"), on: isJustThis(s.showing, drawn.id), pick: act.justThis },
      "-",
      { name: COPY.inColour, hint: keyHint("grey"), on: !s.grey, pick: () => act.grey(false) },
      { name: COPY.inGrey, hint: keyHint("grey"), on: s.grey, pick: () => act.grey(true) },
      "-",
      { name: COPY.mirror, hint: keyHint("mirror"), on: s.mirror, pick: act.mirror },
      { name: COPY.faceGuide2, hint: keyHint("guide"), on: !!doc.guide?.on, pick: act.faceGuide },
      { name: COPY.fitShort, hint: keyHint("fit"), pick: act.fit },
      { name: COPY.compare, hint: keyHint("compare"), on: s.comparing, pick: () => act.compare() },
    ];
  }
}
