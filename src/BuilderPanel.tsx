import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { groupsOf, oneOf, wornOf, type Doc, type Layer, type Option, type Part } from "./kit";
import { SKIN, axesOf, colourOf } from "./lists";
import type { ColourActions } from "./ColourLists";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronRightIcon, EraserIcon, EyeIcon, EyeOffIcon, FoldAwayIcon, FolderIcon, GearIcon, GridIcon, GuideIcon, LayersIcon, PlusIcon, RenameIcon, TrashIcon } from "./icons";
import { useHold } from "./useHold";

export type BuilderActions = {
  fold: () => void;
  compare: () => void;
  layerOrder: () => void;
  addSlot: () => void;
  /** Goes to a slot, to draw on it; on one of its layers, or the front one. */
  choose: (p: Part, l?: Layer) => void;
  settings: () => void;
  /** Hides slots or layers while drawing, by id, or shows them again when they all are hidden. */
  hide: (ids: string[]) => void;
  /** Shows only this slot, or all of them again. */
  only: (p: Part) => void;
  /** What the canvas shows: everything, the chosen slot, or all under its heading. */
  show: (what: false | "slot" | "group") => void;
  tap: (o: Option) => void;
  takeOff: () => void;
  newOption: () => void;
  guide: () => void;
  rename: () => void;
  clear: () => void;
  remove: () => void;
  strength: (v: number) => void;
  menu: (e: MouseEvent, kind: "option" | "part" | "tone", choose: () => void) => void;
  chooseOption: (o: Option) => void;
};

/** Draw's right side, in three sections: the skin tones, what the chosen slot can wear, and the slots as a list of layers. */
export function BuilderPanel({ doc, part, layer, option, open, setOpen, wornOnly, setWornOnly, bigTones, setBigTones, folded, foldGroup, unseen, showing, reference, canDraw, small, thumb, card, colours, colourPick, slider, act }: {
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
  /** The skin tones' pictures: big, to see a stroke in every tone, or small, to give the slots the room. */
  bigTones: boolean;
  setBigTones: (big: boolean) => void;
  /** The headings folded away. */
  folded: ReadonlySet<string>;
  foldGroup: (name: string) => void;
  /** The slots and layers that don't show on the canvas just now. */
  unseen: ReadonlySet<string>;
  /** What the canvas shows, as `act.show` sets it; nothing when slots are hidden one by one. */
  showing: false | "slot" | "group" | undefined;
  /** The option used as a guide. */
  reference: string | undefined;
  canDraw: boolean;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  /** Sizes of the little pictures: an option's square, and a whole character. */
  thumb: number;
  card: { width: number; height: number };
  colours: ColourActions;
  colourPick: (axis: string, title?: string, beside?: ReactNode) => ReactNode;
  slider: (name: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => ReactNode;
  act: BuilderActions;
}) {
  const c = doc.character, worn = wornOf(c, part), skin = colourOf(doc, c, SKIN).id;
  const hold = useHold((id) => { const p = doc.parts.find((x) => x.id === id || x.layers.some((l) => l.id === id)); if (p) act.only(p); });

  // The row being drawn on stays in sight.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { void row.current?.scrollIntoView({ block: "nearest" }); }, [part.id, layer.id, open, bigTones]);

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
      <div className="slot" key={p.id}>
        <div className={`layerline${deep}${chosen ? (many ? " open" : " on") : ""}${off || !on.length ? " off" : ""}`} ref={chosen && !many ? row : undefined}>
          {eye(p.name, [p.id], off, !on.length, p)}
          <button className="linename" aria-current={(chosen && !many) || undefined} onClick={() => act.choose(p)} onContextMenu={(e) => act.menu(e, "part", () => act.choose(p))}>
            <canvas className="mini" width={72} height={72} ref={small(`slot:${p.id}`)} />
            <span className="names"><span>{p.name}</span><span className="worn">{on.length ? on.map((o) => o.name).join(", ") : COPY.none}</span></span>
          </button>
        </div>
        {/* Front first, as they lie. */}
        {many && [...p.layers].reverse().map((l) => {
          const here = chosen && l.id === layer.id, gone = off || unseen.has(l.id);
          return (
            <div key={l.id} className={`layerline sub${deep}${here ? " on" : ""}${gone || !on.length ? " off" : ""}`} ref={here ? row : undefined}>
              {l.mask ? <span className="noeye" /> : eye(`${p.name} ${l.name}`, [l.id], gone, off || !on.length)}
              <button className="linename" aria-current={here || undefined} onClick={() => act.choose(p, l)} onContextMenu={(e) => act.menu(e, "part", () => act.choose(p, l))}>
                <canvas className="mini" width={72} height={72} ref={small(`layer:${l.id}`)} /><span className="names"><span>{l.name}</span></span>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside className="side builder">
      <section className="panelpart">
        <header className="partbar">
          <button className="barname" aria-expanded={bigTones} title={bigTones ? COPY.smallTones : COPY.bigTones} onClick={() => setBigTones(!bigTones)}>{bigTones ? <ChevronDownIcon /> : <ChevronRightIcon />}<span>{COPY.tones}</span></button>
          <button className="bare" title={COPY.addTone} aria-label={COPY.addTone} onClick={(e) => colours.add(SKIN, e.currentTarget.getBoundingClientRect())}><PlusIcon /></button>
          {tool(COPY.openCompare, <GridIcon />, act.compare)}
          {tool(COPY.foldPanel, <FoldAwayIcon />, act.fold)}
        </header>
        <div className={bigTones ? "tonecards big" : "tonecards"}>
          {doc.tones.map((t) => (
            <div className="tonecard" key={t.id}>
              <button className="option" aria-pressed={t.id === skin} onClick={() => colours.pick(SKIN, t.id)} onContextMenu={(e) => act.menu(e, "tone", () => colours.pick(SKIN, t.id))}>
                <canvas {...card} ref={small(`tone:${t.id}`)} /><span>{t.name}</span>
              </button>
              <button className="dot" style={{ background: t.colour }} title={COPY.editColour(t.name)} aria-label={COPY.editColour(t.name)} onClick={(e) => colours.edit(SKIN, t.id, e.currentTarget.getBoundingClientRect())} />
            </div>
          ))}
        </div>
      </section>

      <section className="panelpart wears">
        <header className="partbar">
          <button className="barname" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronDownIcon /> : <ChevronRightIcon />}<span>{part.name}</span></button>
          <span className="barabout">{option?.name ?? COPY.none}</span>
        </header>
        {open && (
          <>
            <div className="partbody">
              {axesOf(doc, part).filter((a) => a !== SKIN).map((a) => colourPick(a))}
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
              </div>
            </div>
            <footer className="parttools">
              {tool(COPY.useAsGuide, <GuideIcon />, act.guide, { disabled: !option, on: !!option && reference === option.id, about: option && (reference === option.id ? COPY.stopGuide(option.name) : COPY.useAsGuideAbout(option.name)) })}
              {tool(COPY.rename, <RenameIcon />, act.rename, { disabled: !option, about: option && COPY.renameIt(option.name) })}
              {tool(COPY.clearLayerShort, <EraserIcon />, act.clear, { disabled: !canDraw })}
              <span className="gap" />
              {tool(COPY.newOne(oneOf(part)), <PlusIcon />, act.newOption)}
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
          {groupsOf(doc.parts).map((g) => {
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
          <div className="pill showing" role="group" aria-label={COPY.showOnCanvas}>
            <button className="small" aria-pressed={showing === "slot"} disabled={!worn.length} title={COPY.onlyShown(part.name)} onClick={() => act.show("slot")}>{COPY.onlyThis}</button>
            {part.group?.trim() && <button className="small" aria-pressed={showing === "group"} title={COPY.onlyShown(part.group.trim())} onClick={() => act.show("group")}>{COPY.onlyShown(part.group.trim())}</button>}
            <button className="small" aria-pressed={showing === false} onClick={() => act.show(false)}>{COPY.showEverything}</button>
          </div>
          <span className="gap" />
          {tool(COPY.partSettings(part.name), <GearIcon />, act.settings)}
          {tool(COPY.layerOrder, <LayersIcon />, act.layerOrder)}
          {tool(COPY.addPart, <PlusIcon />, act.addSlot)}
        </footer>
      </section>
    </aside>
  );
}
