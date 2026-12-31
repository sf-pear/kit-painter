import type { ChangeKit } from "./stepping";
import { Check } from "./Check";
import { CloseButton } from "./CloseButton";
import { COPY } from "./copy";
import type { Doc, Layer, Part } from "./kit";
import { PaletteDropdown, type PaletteActs } from "./PaletteDropdown";
import { LayerBlend } from "./LayerBlend";
import { Dropdown } from "./Dropdown";

/** One layer's settings, from its menu. A feature's are on its page in Kit. */
export function LayerWindow({ doc, part, layer: l, change, palette, close }: {
  doc: Doc;
  part: Part;
  layer: Layer;
  change: ChangeKit;
  palette: PaletteActs;
  close: () => void;
}) {
  const edit = (to: Partial<Layer>, label: string, key?: string) => change((d) => ({ ...d, parts: d.parts.map((p) => (p.id === part.id ? { ...p, layers: p.layers.map((x) => (x.id === l.id ? { ...x, ...to } : x)) } : p)) }), label, key);
  // Only a mask has an edge to follow (lashes on the eye shape worn).
  const masks = doc.parts.flatMap((p) => p.layers.filter((x) => x.mask).map((x) => ({ id: x.id, name: `${p.name} · ${x.name}` })));
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="window" role="dialog" aria-label={COPY.layerWindow}>
        <div className="heading"><span>{COPY.layerWindow}</span><CloseButton onClick={close} /></div>
        <label className="row two"><span>{COPY.name}</span><input type="text" value={l.name} onChange={(e) => edit({ name: e.target.value }, COPY.stepRenamed(e.target.value), `name:${l.id}`)} /></label>
        {!l.mask && <>
          <div className="row two"><span>{COPY.palette}</span><PaletteDropdown doc={doc} part={part} layer={l} act={palette} /></div>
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
