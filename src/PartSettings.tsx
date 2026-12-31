import type { ChangeKit } from "./stepping";
import { Check } from "./Check";
import { CloseButton } from "./CloseButton";
import { COPY, materialName } from "./copy";
import { PencilIcon } from "./icons";
import { canDeleteLayer, materialOf, type Doc, type Layer, type Part } from "./kit";
import { LayerBlend } from "./LayerBlend";
import { withLayerPalette } from "./lists";

/** Among the lists: one of the layer's own. */
const NEW_LIST = "new:";

/** One layer's settings, from its menu in Draw. A feature's are on its page in Kit. */
export function LayerWindow({ doc, part, layer: l, change, keepLayer, remove, fixed, ownPalette, openMaterials, close }: {
  doc: Doc;
  part: Part;
  layer: Layer;
  change: ChangeKit;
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
  const edit = (to: Partial<Layer>, label: string, key?: string) => change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: p.layers.map((x) => (x.id === l.id ? { ...x, ...to } : x)) } : p)) }), label, key);
  const its = materialOf(doc, l).id;
  // Only a mask has an edge to follow (lashes on the eye shape worn).
  const masks = doc.parts.flatMap((p) => p.layers.filter((x) => x.mask).map((x) => ({ id: x.id, name: `${p.name} · ${x.name}` })));
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="window" role="dialog" aria-label={COPY.partSettings(l.name)}>
        <div className="heading"><span>{COPY.partSettings(l.name)}</span><CloseButton onClick={close} /></div>
        <label className="row two"><span>{COPY.name}</span><input type="text" value={l.name} onChange={(e) => edit({ name: e.target.value }, COPY.stepRenamed(e.target.value), `name:${l.id}`)} /></label>
        {!l.mask && <>
          {!l.keep && <label className="row two"><span>{COPY.palette}</span>
            <select value={l.palette} onChange={(e) => { const to = e.target.value; if (to === "fixed:") fixed(l); else if (to === NEW_LIST) ownPalette(part, l); else change((d) => withLayerPalette(d, l, to), COPY.stepIn(l.name, COPY.palette)); }}>
              <option value="">{COPY.featureColour}</option>
              {doc.palettes.map((m) => <option key={m.id} value={m.id}>{materialName(m)}</option>)}
              <option value="fixed:">{COPY.fixedColour}</option>
              <option value={NEW_LIST}>{COPY.ownList}</option>
            </select>
          </label>}
          {!l.keep && its && <button className="small withicon" onClick={() => openMaterials(its)}><PencilIcon /><span>{COPY.editPalette}</span></button>}
          <Check label={COPY.keepColours} checked={!!l.keep} set={(on) => keepLayer(l, on)} />
          {l.keep && <LayerBlend layer={l} change={change} />}
          <Check label={COPY.warpsWithBuild} checked={!!l.warpsWithBuild} set={(on) => edit({ warpsWithBuild: on || undefined }, COPY.stepIn(l.name, COPY.warpsWithBuild))} />
          {masks.length > 0 && <label className="row two"><span>{COPY.follow}</span>
            <select value={l.snap ?? ""} onChange={(e) => edit({ snap: e.target.value || undefined }, COPY.stepIn(l.name, COPY.follow))}>
              <option value="">{COPY.none}</option>
              {masks.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>}
        </>}
        <button className="small danger" disabled={!canDeleteLayer(part, l)} onClick={() => void remove(l).then((gone) => { if (gone) close(); })}>{COPY.deleteIt(l.name)}</button>
      </div>
    </div>
  );
}
