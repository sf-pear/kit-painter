import { CloseButton } from "./CloseButton";
import type { Dispatch, SetStateAction } from "react";
import { withLayerPalette } from "./lists";
import { folderOf, inFolder, materialOf, pictureKey, type Doc, type Layer, type Part } from "./kit";
import { Fragment, useEffect, useRef } from "react";
import type { Ask } from "./Ask";
import { FolderPick } from "./FolderPick";
import { LayerBlend } from "./LayerBlend";
import { LayersIcon, SlidersIcon } from "./icons";
import { COPY, materialAbout, materialName } from "./copy";

/** Among the materials: the layer is an opening, not a picture. */
const OPENING = "opening:";
/** Among the lists: one of the layer's own. */
const NEW_LIST = "new:";

/**
 * What is set once per part, kept out of the way behind the part's settings button: its name, whether it can be
 * left off, the layers it is drawn on (and how each is coloured), and where those layers sit among all the others.
 */
export function PartSettings({ doc, part, setDoc, at, changeColours, keepLayer, forget, deleteSlot, ask, openOrder, openMaterials, ownPalette, close }: {
  doc: Doc;
  part: Part;
  setDoc: Dispatch<SetStateAction<Doc>>;
  /** Changes the colour lists, or who uses them, as an undo step. */
  changeColours: (change: (d: Doc) => Doc) => void;
  /** Makes a layer keep its pictures' colours, or turns them grey. */
  keepLayer: (layer: Layer, keep: boolean) => void;
  /** The layer it was opened for. */
  at?: string | undefined;
  /** Asks, then deletes a slot. False: it stays. */
  deleteSlot: (p: Part) => Promise<boolean>;
  /** Drops pictures that no longer belong to anything. */
  forget: (keys: string[]) => void;
  /** Asks before something is deleted, and for names. */
  ask: Ask;
  /** Opens the list of what is in front of what. */
  openOrder: () => void;
  /** Gives a layer a new palette of its own. */
  ownPalette: (p: Part, l: Layer) => void;
  /** Opens the materials, on a layer's. */
  openMaterials: (id: string) => void;
  close: () => void;
}) {
  const edit = (change: (p: Part) => Part) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? change(p) : p)) }));
  const editLayer = (id: string, change: Partial<Layer>) => edit((p) => ({ ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
  /** Every opening of the kit, for layers to be cut by. */
  const openings = doc.parts.flatMap((p) => p.layers.filter((l) => l.mask).map((l) => ({ id: l.id, name: `${p.name} · ${l.name}` })));
  const addLayer = () => {
    const id = crypto.randomUUID();
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: [...p.layers, { id, name: COPY.newLayer(p.layers.length + 1), palette: (d.palettes.find((m) => m.id === "plain") ?? d.palettes.find((m) => m.id === p.layers.at(-1)?.palette) ?? d.palettes[0]!).id }] } : p)),
      // In front of the part's front-most layer.
      stack: (() => {
        const at = Math.max(...part.layers.map((l) => d.stack.indexOf(l.id)));
        return [...d.stack.slice(0, at + 1), id, ...d.stack.slice(at + 1)];
      })(),
    }));
  };
  const deleteLayer = async (l: Layer) => {
    if (part.layers.length < 2 || !(await ask.confirm(COPY.deleteLayer(l.name), COPY.remove))) return;
    forget(part.options.map((o) => pictureKey(o, l)));
    setDoc((d) => ({
      ...d,
      parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: p.layers.filter((x) => x.id !== l.id) } : p)),
      stack: d.stack.filter((id) => id !== l.id),
      layerId: d.layerId === l.id ? part.layers.find((x) => x.id !== l.id)!.id : d.layerId,
    }));
  };
  const deletePart = async () => {
    if (await deleteSlot(part)) close();
  };
  // Asked for from a layer's menu: that layer, among the others.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.scrollIntoView({ block: "center" }); }, []);
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="window" role="dialog" aria-label={COPY.partSettings(part.name)}>
        <div className="heading"><span>{COPY.partSettings(part.name)}</span><CloseButton onClick={close} /></div>

        <label className="row two">
          <span>{COPY.name}</span>
          <input type="text" value={part.name} onChange={(e) => edit((p) => ({ ...p, name: e.target.value }))} />
        </label>
        <label className="check">
          <input type="checkbox" checked={!!part.many || !!part.canBeEmpty} disabled={!!part.many} onChange={(e) => edit((p) => ({ ...p, canBeEmpty: e.target.checked || undefined }))} />
          {COPY.canBeEmpty}
        </label>
        <label className="check">
          <input type="checkbox" checked={!!part.many} onChange={(e) => edit((p) => ({ ...p, many: e.target.checked || undefined }))} />
          {COPY.many}
        </label>

        <label className="check">
          <input type="checkbox" checked={!!part.fades} onChange={(e) => edit((p) => ({ ...p, fades: e.target.checked || undefined }))} />
          {COPY.fades}
        </label>
        <FolderPick doc={doc} value={folderOf(part)} ask={ask} pick={(to) => setDoc((d) => inFolder(d, part.id, to))} />

        <div className="heading"><span>{COPY.layers}</span><button className="small" onClick={addLayer}>{COPY.addLayer}</button></div>
        {part.layers.map((l) => (
          <Fragment key={l.id}>
          <div ref={l.id === at ? row : undefined} className={`layerrow${l.keep && !l.mask ? " kept" : ""}${l.id === at ? " asked" : ""}`}>
            <input type="text" aria-label={COPY.name} value={l.name} onChange={(e) => editLayer(l.id, { name: e.target.value })} />
            {(!l.keep || l.mask) && <select aria-label={COPY.material} title={l.mask ? COPY.openingAbout : materialAbout(materialOf(doc, l))} value={l.mask ? OPENING : l.palette} onChange={(e) => { const to = e.target.value; if (to === NEW_LIST) ownPalette(part, l); else if (to === OPENING) editLayer(l.id, { palette: "plain", mask: true, clip: undefined, keep: undefined }); else changeColours((d) => withLayerPalette(d, { ...l, mask: undefined }, to)); if (to !== OPENING && to !== NEW_LIST && l.mask) editLayer(l.id, { mask: undefined }); }}>
              {doc.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
              {!l.mask && <option value={NEW_LIST}>{COPY.ownList}</option>}
              <option value={OPENING}>{COPY.openingLayer}</option>
            </select>}
            <button className="small" disabled={part.layers.length < 2} onClick={() => void deleteLayer(l)}>{COPY.remove}</button>
          </div>
          {!l.mask && (
            <label className="row two">
              <span>{COPY.colours}</span>
              <select value={l.keep ? "keep" : "grey"} onChange={(e) => keepLayer(l, e.target.value === "keep")}>
                <option value="grey">{COPY.greyscale}</option>
                <option value="keep">{COPY.keepColours}</option>
              </select>
            </label>
          )}
          {!l.mask && l.keep && (
            <LayerBlend doc={doc} layer={l} change={setDoc} />
          )}
          {!l.mask && openings.length > 0 && (
            <>
              <label className="row two">
                <span>{COPY.cutBy}</span>
                <select value={openings.some((o) => o.id === l.clip) ? l.clip : ""} onChange={(e) => editLayer(l.id, { clip: e.target.value || undefined })}>
                  <option value="">{COPY.notCut}</option>
                  {openings.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
              <label className="row two">
                <span>{COPY.snapTo}</span>
                <select value={openings.some((o) => o.id === l.snap) ? l.snap : ""} onChange={(e) => editLayer(l.id, { snap: e.target.value || undefined })}>
                  <option value="">{COPY.notSnapped}</option>
                  {openings.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
            </>
          )}
          {!l.mask && (
            <label className="check">
              <input type="checkbox" checked={!!l.warpsWithBuild} onChange={(e) => editLayer(l.id, { warpsWithBuild: e.target.checked || undefined })} />
              {COPY.warpsWithBuild}
            </label>
          )}
          </Fragment>
        ))}

        <button className="small withicon" disabled={part.layers.every((l) => l.keep)} onClick={() => openMaterials((part.layers.find((l) => l.id === doc.layerId && !l.keep) ?? part.layers.find((l) => !l.keep)!).palette)}><SlidersIcon /><span>{COPY.materialsOpen}</span></button>
        <button className="small withicon" onClick={openOrder}><LayersIcon /><span>{COPY.layerOrderOpen}</span></button>

        <button className="small danger" disabled={doc.parts.length < 2} onClick={() => void deletePart()}>{COPY.deleteThisPart(part.name)}</button>
      </div>
    </div>
  );
}
