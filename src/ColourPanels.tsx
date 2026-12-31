import { ColourPick, axisName, type ColourActions } from "./ColourLists";
import { COPY, materialName } from "./copy";
import { AddButton } from "./AddButton";
import { alwaysOn, fadeIds, fadeOf, layersOf, type Doc, type Layer, type Option, type Part } from "./kit";
import { axisOf, colourOf, listFor, materialOf } from "./lists";

/** The colours of what is being drawn, one row for each palette it has, in the same order whichever layer is painted on. */
export function PalettePanel({ doc, part, option, layer, actions, open, addFirst }: {
  doc: Doc;
  part: Part;
  option: Option | undefined;
  layer: Layer;
  actions: ColourActions;
  /** Opens a palette's window, on what is being drawn. */
  open: (palette: string, colour: string) => void;
  /** Another colour for a layer that has one look. */
  addFirst: (layer: Layer, by: DOMRect) => void;
}) {
  const axes = [...new Set(layersOf(part, option).filter((l) => !l.mask).flatMap((l) => axisOf(doc, l) ?? []))];
  const m = materialOf(doc, layer), plain = !layer.mask && !layer.keep && !axisOf(doc, layer);
  /** What has an opacity, each once: under the colours it goes with, or on its own where it has none. */
  const ids = fadeIds(part, (l) => !!option && layersOf(part, option).includes(l)), named = [part, ...part.layers];
  const axisFor = (id: string) => (id === part.id ? axes[0] : axes.find((a) => part.layers.some((l) => l.id === id && axisOf(doc, l) === a)));
  const opacity = (axis: string | undefined) => ids.filter((id) => axisFor(id) === axis).map((id) => {
    const of = named.find((x) => x.id === id)!, now = Math.round(fadeOf(doc.character, of) * 100);
    return <label className="row" key={id}>
      <span>{COPY.opacity}</span>
      <input type="range" min={of === part && alwaysOn(part) ? 5 : 0} max={100} value={now} onChange={(e) => actions.fade(id, Number(e.target.value) / 100)} />
      <span className="num">{now}%</span>
    </label>;
  });
  return <>
    {plain && <div className="colourpick">
      <div className="heading"><span>{m.id ? materialName(m) : COPY.palette}</span><span className="colourname">{COPY.oneLook}</span><AddButton label={COPY.addColour} add={(by) => addFirst(layer, by)} /></div>
    </div>}
    {layer.keep && !layer.mask && <p className="about">{COPY.ownColours}</p>}
    {axes.map((axis) => <ColourPick key={axis} doc={doc} character={doc.character} axis={axis} title={axisName(doc, axis)} actions={actions} canAdd after={opacity(axis)}
      edit={() => open(listFor(doc, axis).id, colourOf(doc, doc.character, axis).id)} />)}
    {opacity(undefined)}
  </>;
}

/** What is being drawn, side by side: in every colour it can have, or every option in the colour it has. */
export function ComparePanel({ doc, part, option, layer, by, setBy, small, pick, go }: {
  doc: Doc;
  part: Part;
  option: Option | undefined;
  layer: Layer;
  by: "colours" | "options";
  setBy: (by: "colours" | "options") => void;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  pick: (axis: string, id: string) => void;
  go: (p: Part, o: Option) => void;
}) {
  const axis = layer.mask ? undefined : axisOf(doc, layer), colours = axis ? listFor(doc, axis).colours : [];
  const on = axis && colourOf(doc, doc.character, axis).id;
  return <>
    <div className="pill wide" role="group" aria-label={COPY.compare}>
      {(["colours", "options"] as const).map((x) => <button key={x} className="small" aria-pressed={by === x} onClick={() => setBy(x)}>{COPY.compareBy[x]}</button>)}
    </div>
    <div className="tiles compared">
      {by === "colours"
        ? colours.map((c) => <button key={c.id} className="option" aria-pressed={c.id === on} onClick={() => pick(axis!, c.id)}><canvas width={220} height={220} ref={small(`compare:${c.id}`)} /><span>{c.name || COPY.unnamedColour}</span></button>)
        : part.options.map((o) => <button key={o.id} className="option" aria-pressed={o.id === option?.id} onClick={() => go(part, o)}><canvas width={220} height={220} ref={small(`compare:${o.id}`)} /><span>{o.name}</span></button>)}
    </div>
    {by === "colours" && !colours.length && <p className="about">{COPY.oneLookAbout}</p>}
  </>;
}
