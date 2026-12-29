import { Fragment } from "react";
import type { KitEntry } from "./kit";
import { COPY } from "./copy";
import { ChevronDownIcon, DownloadIcon, TrashIcon } from "./icons";

/** How much room something takes, in words: 340 KB, 4.2 MB, 1.8 GB. */
const roomOf = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : bytes < 1e9 ? `${(bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);
/** What the kits take of the room this browser gives the app. */
export type Space = { used: number; quota: number; kits: Record<string, number> };

/**
 * The kit's name in the header, and under it everything done to kits as a whole: the kits kept in this browser
 * (tap one to open it), a new one, this one's name and canvas size, and files in and out.
 */
export function KitMenu({ space, downloadKit, kits, currentId, name, open, setOpen, openKit, deleteKit, newKit, rename, size, sizeText, importKit, importImages, importFolder, exportKit, exports }: {
  /** Absent until it has been measured. */
  space: Space | undefined;
  downloadKit: (kit: KitEntry) => void;
  kits: KitEntry[];
  currentId: string;
  name: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  openKit: (id: string) => void;
  deleteKit: (kit: KitEntry) => void;
  newKit: () => void;
  rename: () => void;
  size: () => void;
  sizeText: string;
  importKit: () => void;
  importImages: () => void;
  importFolder: () => void;
  exportKit: () => void;
  /** The kit for another program, each by name. */
  exports: { name: string; about: string; run: () => void }[];
}) {
  const item = (label: string, act: () => void, about?: string) => (
    <button className="menuitem" role="menuitem" onClick={() => { setOpen(false); act(); }}><span>{label}</span>{about && <span className="status">{about}</span>}</button>
  );
  return (
    <div className="menuwrap">
      <button className="small withicon kitname" aria-haspopup="menu" aria-expanded={open} title={COPY.kitMenu} onClick={() => setOpen(!open)}>
        <span>{name || COPY.unnamedKit}</span><ChevronDownIcon />
      </button>
      {open && (
        <>
          <div className="veil clear" onPointerDown={() => setOpen(false)} />
          <div className="menu" role="menu" aria-label={COPY.kitMenu}>
            <div className="heading">{COPY.kits}</div>
            <div className="kitlist">
              {kits.map((k) => (
                <div className="kitrow" key={k.id}>
                  <button className="menuitem" role="menuitemradio" aria-checked={k.id === currentId} onClick={() => { setOpen(false); if (k.id !== currentId) openKit(k.id); }}>
                    <span className="tick">{k.id === currentId ? "●" : ""}</span><span className="kitlabel">{k.name || COPY.unnamedKit}</span><span className="status">{k.width} × {k.height}{space?.kits[k.id] ? ` · ${roomOf(space.kits[k.id]!)}` : ""}</span>
                  </button>
                  <button className="bare" title={COPY.downloadIt(k.name || COPY.unnamedKit)} aria-label={COPY.downloadIt(k.name || COPY.unnamedKit)} onClick={() => downloadKit(k)}><DownloadIcon /></button>
                  <button className="bare" disabled={kits.length < 2} title={COPY.deleteIt(k.name || COPY.unnamedKit)} aria-label={COPY.deleteIt(k.name || COPY.unnamedKit)} onClick={() => { setOpen(false); deleteKit(k); }}><TrashIcon /></button>
                </div>
              ))}
            </div>
            {space && (
              <div className="space">
                {space.quota > 0 && <div className="spacebar"><i style={{ width: `${Math.min(100, Math.max(1, (space.used / space.quota) * 100))}%` }} className={space.used / space.quota > 0.8 ? "full" : undefined} /></div>}
                <span>{space.quota > 0 ? COPY.spaceUsed(roomOf(space.used), roomOf(space.quota)) : COPY.spaceKits(roomOf(Object.values(space.kits).reduce((a, b) => a + b, 0)))}</span>
              </div>
            )}
            {item(COPY.newKitMenu, newKit)}
            <hr />
            {item(COPY.renameKit, rename)}
            {item(COPY.canvasSizeMenu, size, sizeText)}
            <hr />
            {item(COPY.openKitMenu, importKit)}
            {item(COPY.importImagesOpen, importImages)}
            {item(COPY.importFolderOpen, importFolder)}
            <hr />
            {item(COPY.saveKit, exportKit)}
            <div className="heading">{COPY.exportFor}</div>
            {exports.map((x) => <Fragment key={x.name}>{item(x.name, x.run, x.about)}</Fragment>)}
          </div>
        </>
      )}
    </div>
  );
}
