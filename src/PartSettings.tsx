import type { Dispatch, SetStateAction } from "react";
import { Check } from "./Check";
import { CloseButton } from "./CloseButton";
import { COPY, materialName } from "./copy";
import { PencilIcon } from "./icons";
import { canDeleteLayer, materialOf, withFading, type Doc, type Layer, type Part } from "./kit";
import { LayerBlend } from "./LayerBlend";
import { withLayerPalette } from "./lists";
import { Masks } from "./Masks";

/** Among the lists: one of the layer's own. */
const NEW_LIST = "new:";

/** One layer's settings, from its menu in Draw. A feature's are on its page in Kit. */
export function LayerWindow({ doc, part, layer: l, setDoc, changeColours, keepLayer, remove, fixed, ownPalette, openMaterials, close }: {
  doc: Doc;
  part: Part;
  layer: Layer;
  setDoc: Dispatch<SetStateAction<Doc>>;
  /** Changes the colour lists, or who uses them, as an undo step. */
  changeColours: (change: (d: Doc) => Doc) => void;
  /** Makes a layer keep its pictures' colours, or turns them grey. */
  keepLayer: (layer: Layer, keep: boolean) => void;
  /** Asks, then deletes the layer. False: it stays. */
  remove: (l: Layer) => Promise<boolean>;
  fixed: (layer: Layer) => void;
  /** Gives a layer a new palette of its own. */
  ownPalette: (p: Part, l: Layer) => void;
  /** Opens the materials, on a layer's. */
  openMaterials: (id: string) => void;
  close: () => void;
}) {
  const edit = (to: Partial<Layer>) => setDoc((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: p.layers.map((x) => (x.id === l.id ? { ...x, ...to } : x)) } : p)) }));
  const its = materialOf(doc, l).id;
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="window" role="dialog" aria-label={COPY.partSettings(l.name)}>
        <div className="heading"><span>{COPY.partSettings(l.name)}</span><CloseButton onClick={close} /></div>
        <label className="row two"><span>{COPY.name}</span><input type="text" value={l.name} onChange={(e) => edit({ name: e.target.value })} /></label>
        {!l.mask && <>
          {!l.keep && <label className="row two"><span>{COPY.palette}</span>
            <select value={l.palette} onChange={(e) => { const to = e.target.value; if (to === "fixed:") fixed(l); else if (to === NEW_LIST) ownPalette(part, l); else changeColours((d) => withLayerPalette(d, l, to)); }}>
              <option value="">{COPY.featureColour}</option>
              {doc.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
              <option value="fixed:">{COPY.fixedColour}</option>
              <option value={NEW_LIST}>{COPY.ownList}</option>
            </select>
          </label>}
          {!l.keep && its && <button className="small withicon" onClick={() => openMaterials(its)}><PencilIcon /><span>{COPY.editPalette}</span></button>}
          <Check label={COPY.keepColours} checked={!!l.keep} set={(on) => keepLayer(l, on)} />
          {l.keep && <LayerBlend doc={doc} layer={l} change={setDoc} />}
          {part.layers.filter((x) => !x.mask).length > 1 && <Check label={COPY.layerFades} checked={!!l.fades} set={(on) => setDoc((d) => withFading(d, l.id, on))} />}
          <Check label={COPY.warpsWithBuild} checked={!!l.warpsWithBuild} set={(on) => edit({ warpsWithBuild: on || undefined })} />
          <Masks doc={doc} part={part} only={l} change={setDoc} />
        </>}
        <button className="small danger" disabled={!canDeleteLayer(part, l)} onClick={() => void remove(l).then((gone) => { if (gone) close(); })}>{COPY.deleteIt(l.name)}</button>
      </div>
    </div>
  );
}
