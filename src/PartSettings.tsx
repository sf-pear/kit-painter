import type { ChangeKit } from "./stepping";
import { Check } from "./Check";
import { CloseButton } from "./CloseButton";
import { COPY } from "./copy";
import { PencilIcon } from "./icons";
import { materialOf, type Doc, type Layer, type Part } from "./kit";
import { PaletteDropdown, type PaletteActs } from "./PaletteDropdown";
import { LayerBlend } from "./LayerBlend";
import { Dropdown } from "./Dropdown";

/** One layer's settings, from its menu. A feature's are on its page in Kit. */
export function LayerWindow({ doc, part, layer: l, change, palette, openMaterials, close }: {
  doc: Doc;
  part: Part;
  layer: Layer;
  change: ChangeKit;
  palette: PaletteActs;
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
      <div className="window" role="dialog" aria-label={COPY.layerWindow}>
        <div className="heading"><span>{COPY.layerWindow}</span><CloseButton onClick={close} /></div>
        <label className="row two"><span>{COPY.name}</span><input type="text" value={l.name} onChange={(e) => edit({ name: e.target.value }, COPY.stepRenamed(e.target.value), `name:${l.id}`)} /></label>
        {!l.mask && <>
          <div className="row two"><span>{COPY.palette}</span><div className="layercolour">
            <PaletteDropdown doc={doc} part={part} layer={l} act={palette} />
            {!l.keep && its && <button className="bare" title={COPY.tips.edit} aria-label={COPY.editPalette} onClick={() => openMaterials(its)}><PencilIcon /></button>}
          </div></div>
          {l.keep && <LayerBlend layer={l} change={change} />}
          <Check label={COPY.warpsWithBuild} checked={!!l.warpsWithBuild} set={(on) => edit({ warpsWithBuild: on || undefined }, COPY.stepIn(l.name, COPY.warpsWithBuild))} />
          {masks.length > 0 && <div className="row two"><span>{COPY.follow}</span>
            <Dropdown label={COPY.follow} value={l.snap ?? ""} choices={[{ id: "", name: COPY.none }, ...masks]} pick={(id) => edit({ snap: id || undefined }, COPY.stepIn(l.name, COPY.follow))} />
          </div>}
        </>}
      </div>
    </div>
  );
}
