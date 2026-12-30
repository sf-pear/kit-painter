import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { groupsOf, oneOf, wornOf, type Doc, type Layer, type Option, type Part } from "./kit";
import { axesOf } from "./lists";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, CopyIcon, EraserIcon, EyeIcon, EyeOffIcon, FoldAwayIcon, FolderIcon, GearIcon, GripIcon, GuideIcon, LayersIcon, MaskIcon, PlusIcon, RenameIcon, TrashIcon } from "./icons";
import { useHold } from "./useHold";

export type BuilderActions = {
  fold: () => void;
  layerOrder: () => void;
  addSlot: () => void;
  /** Goes to a slot, to draw on it; on one of its layers, or the front one. */
  choose: (p: Part, l?: Layer) => void;
  settings: () => void;
  /** Hides slots or layers while drawing, by id, or shows them again when they all are hidden. */
  hide: (ids: string[]) => void;
  /** Shows only this slot, or all of them again. */
  only: (p: Part) => void;
  tap: (o: Option) => void;
  takeOff: () => void;
  newOption: () => void;
  duplicate: () => void;
  guide: () => void;
  rename: () => void;
  clear: () => void;
  remove: () => void;
  strength: (v: number) => void;
  menu: (e: MouseEvent, kind: "option" | "part", choose: () => void) => void;
  chooseOption: (o: Option) => void;
  /** Reorders a slot (and its drawn layers in `doc.stack`) to another slot's position. */
  reorder: (fromPartId: string, toPartId: string) => void;
};

/** Draw's right side, in two sections: what the chosen slot can wear, and the slots as a list of layers. */
export function BuilderPanel({ doc, part, layer, option, open, setOpen, wornOnly, setWornOnly, folded, foldGroup, unseen, reference, canDraw, small, thumb, colourPick, slider, act }: {
  doc: Doc;
  part: Part;
  layer: Layer;
  /** The option being drawn. */
  option: Option | undefined;
  /** Whether the chosen slot's options are shown. */
  open: boolean;
  setOpen: (open: boolean) => void;
  wornOnly: boolean;
  setWornOnly: (on: boolean) => void;
  /** The headings folded away. */
  folded: ReadonlySet<string>;
  foldGroup: (name: string) => void;
  /** The slots and layers that don't show on the canvas just now. */
  unseen: ReadonlySet<string>;
  /** The option used as a guide. */
  reference: string | undefined;
  canDraw: boolean;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  /** The size of an option's little picture. */
  thumb: number;
  colourPick: (axis: string, title?: string, beside?: ReactNode) => ReactNode;
  slider: (name: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => ReactNode;
  act: BuilderActions;
}) {
  const c = doc.character, worn = wornOf(c, part);
  const hold = useHold((id) => { const p = doc.parts.find((x) => x.id === id || x.layers.some((l) => l.id === id)); if (p) act.only(p); });
  const [dragId, setDragId] = useState<string>();
  const [overId, setOverId] = useState<string>();

  // The row being drawn on stays in sight.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { void row.current?.scrollIntoView({ block: "nearest" }); }, [part.id, layer.id, open]);

  const tool = (name: string, icon: ReactNode, run: () => void, more: { disabled?: boolean; on?: boolean; about?: string | undefined } = {}) => (
    <button className="bare" title={more.about ?? name} aria-label={name} disabled={more.disabled} aria-pressed={more.on} onClick={run}>{icon}</button>
  );
  /** An eye: hides what `ids` name. `p`: the slot that Alt-click or a hold shows alone. */
  const eye = (name: string, ids: string[], off: boolean, disabled: boolean, p?: Part) => (
    <button
      className="bare eye" disabled={disabled} aria-pressed={off} title={`${off ? COPY.showPart(name) : COPY.hidePart(name)}${p ? `\n${COPY.showOnlyHow}` : ""}`} aria-label={off ? COPY.showPart(name) : COPY.hidePart(name)}
      {...(p ? hold.bind(p.id) : {})} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (hold.swallow()) return; if (e.altKey && p) act.only(p); else act.hide(ids); }}
    >{off ? <EyeOffIcon /> : <EyeIcon />}</button>
  );

  const slot = (p: Part, inGroup = false) => {
    const on = wornOf(c, p), chosen = p.id === part.id, off = unseen.has(p.id), many = p.layers.length > 1;
    const deep = inGroup ? " in1" : "";
    return (
      <div
        className="slot"
        key={p.id}
        draggable
        onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); setDragId(p.id); }}
        onDragOver={(e) => { if (dragId && dragId !== p.id) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOverId(p.id); } }}
        onDragLeave={() => { if (overId === p.id) setOverId(undefined); }}
        onDrop={(e) => {
          e.preventDefault();
          const from = dragId ?? e.dataTransfer.getData("text/plain");
          setDragId(undefined); setOverId(undefined);
          if (from && from !== p.id) act.reorder(from, p.id);
        }}
        onDragEnd={() => { setDragId(undefined); setOverId(undefined); }}
      >
        <div className={`layerline${deep}${chosen ? (many ? " open" : " on") : ""}${off || !on.length ? " off" : ""}${overId === p.id ? " dropover" : ""}`} ref={chosen && !many ? row : undefined}>
          {eye(p.name, [p.id], off, !on.length, p)}
          <button className="linename" aria-current={(chosen && !many) || undefined} onClick={() => act.choose(p)} onContextMenu={(e) => act.menu(e, "part", () => act.choose(p))}>
            <canvas className="mini" width={72} height={72} ref={small(`slot:${p.id}`)} />
            <span className="names"><span>{p.name}</span><span className="worn">{on.length ? on.map((o) => o.name).join(", ") : COPY.none}</span></span>
          </button>
          <span className="grip" title={COPY.dragLayer(p.name)} aria-hidden="true"><GripIcon /></span>
        </div>
        {/* Front first, as they lie. */}
        {many && [...p.layers].reverse().map((l) => {
          const here = chosen && l.id === layer.id, gone = off || unseen.has(l.id);
          const isMask = !!l.mask || l.material === "lipstick";
          return (
            <div key={l.id} className={`layerline sub${deep}${here ? " on" : ""}${gone || !on.length ? " off" : ""}`} ref={here ? row : undefined}>
              {l.mask ? <span className="noeye" /> : eye(`${p.name} ${l.name}`, [l.id], gone, off || !on.length)}
              <button className="linename" aria-current={here || undefined} onClick={() => act.choose(p, l)} onContextMenu={(e) => act.menu(e, "part", () => act.choose(p, l))}>
                <canvas className="mini" width={72} height={72} ref={small(`layer:${l.id}`)} />
                <span className="names"><span>{l.name}{isMask && <span className="maskbadge"><MaskIcon />{COPY.maskBadge}</span>}</span></span>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside className="side builder">
      <section className="panelpart wears">
        <header className="partbar">
          <button className="bare" aria-expanded={open} title={open ? COPY.foldPanel : COPY.showPanel} onClick={() => setOpen(!open)}>{open ? <ChevronDownIcon /> : <ChevronRightIcon />}</button>
          <select
            className="slotpick"
            aria-label={COPY.category}
            value={part.id}
            onChange={(e) => { const next = doc.parts.find((x) => x.id === e.target.value); if (next) act.choose(next); }}
          >
            {groupsOf([...doc.parts].reverse()).map((g) => (
              g.name ? (
                <optgroup key={g.name} label={g.name}>
                  {g.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </optgroup>
              ) : (
                g.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)
              )
            ))}
          </select>
          <span className="barabout">{option?.name ?? COPY.none}</span>
          {tool(COPY.foldPanel, <FoldAwayIcon />, act.fold)}
        </header>
        {open && (
          <>
            <div className="partbody">
              {axesOf(doc, part).map((a) => colourPick(a))}
              {part.fades && slider(COPY.partStrength, Math.round((c.fades?.[part.id] ?? 1) * 100), 0, 100, (v) => act.strength(v / 100), `${Math.round((c.fades?.[part.id] ?? 1) * 100)}%`)}
              <div className="tiles">
                {part.canBeEmpty && !part.many && (
                  <button className="option" aria-pressed={!option} onClick={act.takeOff}><span className="empty" /><span>{COPY.none}</span></button>
                )}
                {part.options.map((o) => (
                  <button key={o.id} title={o.name} className={`option${o.id === option?.id ? " drawing" : ""}`} aria-pressed={worn.some((w) => w.id === o.id)} onClick={() => act.tap(o)} onContextMenu={(e) => act.menu(e, "option", () => act.chooseOption(o))}>
                    <canvas width={thumb} height={thumb} ref={small(`option:${o.id}`)} /><span>{o.name}</span>
                    {reference === o.id && <span className="reftag">{COPY.reference}</span>}
                  </button>
                ))}
                <button className="option add" onClick={act.newOption}><span className="empty">+</span><span>{COPY.newOne(oneOf(part))}</span></button>
              </div>
            </div>
            <footer className="parttools">
              {tool(COPY.useAsGuide, <GuideIcon />, act.guide, { disabled: !option, on: !!option && reference === option.id, about: option && (reference === option.id ? COPY.stopGuide(option.name) : COPY.useAsGuideAbout(option.name)) })}
              {tool(COPY.duplicate, <CopyIcon />, act.duplicate, { disabled: !option, about: option && COPY.copyOf(option.name) })}
              {tool(COPY.rename, <RenameIcon />, act.rename, { disabled: !option, about: option && COPY.renameIt(option.name) })}
              {tool(COPY.clearLayerShort, <EraserIcon />, act.clear, { disabled: !canDraw })}
              <span className="gap" />
              {tool(COPY.remove, <TrashIcon />, act.remove, { disabled: !option || part.options.length < 2, about: option && COPY.deleteIt(option.name) })}
            </footer>
          </>
        )}
      </section>

      <section className="panelpart slotspart">
        <header className="partbar">
          <span className="barname">{COPY.slots}</span>
          <button className="small" aria-pressed={wornOnly} onClick={() => setWornOnly(!wornOnly)}>{COPY.wornOnly}</button>
        </header>
        <div className="layerlist">
          {/* Front on top, back on bottom — matching Photoshop/Procreate and Layer Order. */}
          {groupsOf([...doc.parts].reverse()).map((g) => {
            // The slot being drawn stays listed, worn or not.
            const listed = g.parts.filter((p) => !wornOnly || p.id === part.id || wornOf(c, p).length);
            if (!listed.length) return null;
            const name = g.name;
            if (name === undefined) return listed.map((p) => slot(p));
            const shown = !folded.has(name), ids = g.parts.filter((p) => wornOf(c, p).length).map((p) => p.id), off = ids.length > 0 && ids.every((id) => unseen.has(id));
            return (
              <div role="group" aria-label={name} key={`group:${name}`}>
                <div className={`layerline folder${off ? " off" : ""}${!shown && g.parts.includes(part) ? " open" : ""}`}>
                  {eye(name, ids, off, !ids.length)}
                  <button className="linename" aria-expanded={shown} onClick={() => foldGroup(name)}>{shown ? <ChevronDownIcon /> : <ChevronRightIcon />}<FolderIcon /><span className="names"><span>{name}</span></span></button>
                </div>
                {shown && listed.map((p) => slot(p, true))}
              </div>
            );
          })}
        </div>
        <footer className="parttools">
          <span className="gap" />
          {tool(COPY.partSettings(part.name), <GearIcon />, act.settings)}
          {tool(COPY.layerOrder, <LayersIcon />, act.layerOrder)}
          {tool(COPY.addPart, <PlusIcon />, act.addSlot)}
        </footer>
      </section>
    </aside>
  );
}
