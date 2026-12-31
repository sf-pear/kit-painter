import { useCallback, useState } from "react";
import type { KitEntry } from "./kit";
import { COPY } from "./copy";
import { ContextMenu } from "./ContextMenu";
import { AddButton } from "./AddButton";
import { HeaderMenu, MenuItem } from "./HeaderMenu";
import { MoreIcon } from "./icons";
import { VERSION, builtOn, newerVersion } from "./version";

/** How much room something takes, in words: 340 KB, 4.2 MB, 1.8 GB. */
const roomOf = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : bytes < 1e9 ? `${(bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);
/** What the kits take of the room this browser gives the app. */
export type Space = { used: number; quota: number; kits: Record<string, number> };

/**
 * The kit's name in the header, and under it the kits kept in this browser: tap one to open it, or its ⋯ for what
 * can be done to it, open or not. Then the two ways to get another: a new one, or one from a file.
 */
export function KitMenu({ space, pictures, kits, currentId, name, open, setOpen, openKit, renameKit, duplicateKit, downloadKit, deleteKit, newKit, openFile, update, size, resize }: {
  /** Only when the room is running out: then it is worth knowing what each kit takes. */
  space: Space | undefined;
  /** Each kit's character, small, by the kit's id. */
  pictures: Record<string, string>;
  kits: KitEntry[];
  currentId: string;
  name: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  openKit: (id: string) => void;
  renameKit: (kit: KitEntry) => void;
  duplicateKit: (kit: KitEntry) => void;
  downloadKit: (kit: KitEntry) => void;
  deleteKit: (kit: KitEntry) => void;
  newKit: () => void;
  openFile: () => void;
  /** Saves, then loads the app again: the published version. */
  update: () => void;
  /** The open kit's canvas size, in words, and the window to change it. */
  size: string;
  resize: () => void;
}) {
  const [more, setMore] = useState<{ kit: KitEntry; x: number; y: number }>();
  const closeMore = useCallback(() => setMore(undefined), []);
  const close = () => setOpen(false);
  /** Whether a newer version is published: not asked yet, asking, or the answer (nothing: it couldn't be asked). */
  const [newer, setNewer] = useState<"unasked" | "asking" | boolean | undefined>("unasked");
  return (
    <>
      <HeaderMenu className="kitname" label={name || COPY.unnamedKit} title={COPY.kitMenu} open={open} setOpen={setOpen}>
        <div className="heading"><span>{COPY.kits}</span><AddButton label={COPY.newKit} add={() => { close(); newKit(); }} /></div>
        <div className="kitlist">
          {kits.map((k) => {
            const label = k.name || COPY.unnamedKit;
            return (
              <div className="kitrow" key={k.id}>
                <button className="menuitem" role="menuitemradio" aria-checked={k.id === currentId} onClick={() => { close(); if (k.id !== currentId) openKit(k.id); }}>
                  <span className="kitpic">{pictures[k.id] && <img src={pictures[k.id]} alt="" />}</span>
                  <span className="kitlabel"><span>{label}</span><span className="status">{COPY.canvasSizeIs(k.width, k.height)}{space?.kits[k.id] ? ` · ${roomOf(space.kits[k.id]!)}` : ""}</span></span>
                  {k.id === currentId && <span className="tick">✓</span>}
                </button>
                <button className="bare" aria-haspopup="menu" title={COPY.tips.more} aria-label={COPY.moreFor(label)} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMore({ kit: k, x: r.left, y: r.bottom + 2 }); }}><MoreIcon /></button>
              </div>
            );
          })}
        </div>
        {space && (
          <div className="space">
            <div className="spacebar"><i style={{ width: `${Math.min(100, (space.used / space.quota) * 100)}%` }} className="full" /></div>
            <span>{COPY.spaceUsed(roomOf(space.used), roomOf(space.quota))}</span>
          </div>
        )}
        <hr />
        <MenuItem label={COPY.openKitMenu} close={close} act={openFile} />
        <hr />
        <MenuItem label={COPY.canvasSizeOpen} about={size} close={close} act={resize} />
        <hr />
        <div className="version">
          <span>{COPY.versionIs(VERSION.version, builtOn(VERSION.built))}</span>
          {newer === true
            ? <><span className="new">{COPY.newVersion}</span><button className="small" onClick={update}>{COPY.update}</button></>
            : <><span>{newer === "asking" ? COPY.checking : newer === false ? COPY.upToDate : newer === undefined ? COPY.cantCheck : ""}</span><button className="small" disabled={newer === "asking"} onClick={() => { setNewer("asking"); void newerVersion().then(setNewer); }}>{COPY.checkUpdates}</button></>}
        </div>
        <div className="credit">
          {COPY.madeBy} <a href="https://github.com/sf-pear" target="_blank" rel="noreferrer">Sabrina Pereira</a> {COPY.at} <a href="https://tinydevhouse.com" target="_blank" rel="noreferrer">Tiny Dev House</a>
        </div>
      </HeaderMenu>
      {open && more && (
        <ContextMenu x={more.x} y={more.y} close={closeMore} rows={[
          { name: COPY.renameKit, pick: () => { close(); renameKit(more.kit); } },
          // The list stays open: the copy shows up in it.
          { name: COPY.duplicate, pick: () => duplicateKit(more.kit) },
          { name: COPY.saveKitFile, pick: () => downloadKit(more.kit) },
          "-",
          { name: COPY.deleteKitOpen, danger: true, disabled: kits.length < 2, pick: () => { close(); deleteKit(more.kit); } },
        ]} />
      )}
    </>
  );
}
