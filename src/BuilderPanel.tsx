import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { groupsOf, oneOf, wornOf, type Character, type Doc, type Layer, type Option, type Part } from "./kit";
import { SKIN, axesOf, colourOf } from "./lists";
import type { ColourActions } from "./ColourLists";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronUpIcon, EyeIcon, EyeOffIcon, FoldAwayIcon, GearIcon, GridIcon, LayersIcon } from "./icons";
import { useHold } from "./useHold";

export type BuilderActions = {
  fold: () => void;
  compare: () => void;
  layerOrder: () => void;
  addSlot: () => void;
  /** Goes to a slot, to draw on it. */
  choose: (p: Part) => void;
  chooseLayer: (l: Layer) => void;
  settings: () => void;
  /** Hides a slot while drawing, or shows it again. */
  hide: (id: string) => void;
  /** Shows only this slot, or all of them again. */
  only: (p: Part) => void;
  tap: (o: Option) => void;
  takeOff: () => void;
  newOption: () => void;
  guide: () => void;
  rename: () => void;
  clear: () => void;
  remove: () => void;
  levels: () => void;
  importIt: () => void;
  exportIt: () => void;
  strength: (v: number) => void;
  menu: (e: MouseEvent, kind: "option" | "part" | "tone", choose: () => void) => void;
  chooseOption: (o: Option) => void;
};

/** Draw's right side: the skin tones, then every slot; the one being drawn is open, with its colours and options. */
export function BuilderPanel({ doc, part, layer, option, open, setOpen, wornOnly, setWornOnly, bigTones, setBigTones, folded, foldGroup, unseen, only, reference, canDraw, keeps, levelsOpen, small, thumb, card, greyRef, colours, colourPick, slider, act }: {
  doc: Doc;
  part: Part;
  layer: Layer;
  /** The option being drawn. */
  option: Option | undefined;
  /** Whether the chosen slot is open. */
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
  /** The slots that don't show on the canvas just now, and whether that is because only the chosen one does. */
  unseen: ReadonlySet<string>;
  only: boolean;
  /** The option used as a guide. */
  reference: string | undefined;
  canDraw: boolean;
  keeps: boolean;
  levelsOpen: boolean;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  /** Sizes of the little pictures: an option's square, and a whole character. */
  thumb: number;
  card: { width: number; height: number };
  greyRef: React.Ref<HTMLCanvasElement>;
  colours: ColourActions;
  colourPick: (axis: string, title?: string, beside?: ReactNode) => ReactNode;
  slider: (name: string, value: number, min: number, max: number, set: (v: number) => void, shown: string) => ReactNode;
  act: BuilderActions;
}) {
  const c: Character = doc.character, worn = wornOf(c, part), skin = colourOf(doc, c, SKIN).id;
  const hold = useHold((id) => { const p = doc.parts.find((x) => x.id === id); if (p) act.only(p); });

  // Opening a slot closes the one before it, which moves the list: the one opened stays in sight, its row first.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
    box.current?.firstElementChild?.scrollIntoView({ block: "nearest" });
  }, [part.id, open]);

  const body = () => (
    <div className="slotbody">
      <div className="slotbar">
        {part.layers.length > 1 && (
          <div className="pill" role="group" aria-label={COPY.drawingOn}>
            {part.layers.map((l) => <button key={l.id} className="small" aria-pressed={l.id === layer.id} onClick={() => act.chooseLayer(l)}>{l.name}</button>)}
          </div>
        )}
        <button className="small" aria-pressed={only} disabled={!worn.length} onClick={() => act.only(part)}>{COPY.showOnly}</button>
      </div>
      {axesOf(doc, part).filter((a) => a !== SKIN).map((a) => colourPick(a))}
      {part.fades && slider(COPY.partStrength, Math.round((c.fades?.[part.id] ?? 1) * 100), 0, 100, (v) => act.strength(v / 100), `${Math.round((c.fades?.[part.id] ?? 1) * 100)}%`)}
      <div className="tiles">
        {part.canBeEmpty && !part.many && (
          <button className="option" aria-pressed={!option} onClick={act.takeOff}><span className="empty" /><span>{COPY.none}</span></button>
        )}
        {part.options.map((o) => (
          <button key={o.id} className={`option${o.id === option?.id ? " drawing" : ""}`} title={o.name} aria-pressed={worn.some((w) => w.id === o.id)} onClick={() => act.tap(o)} onContextMenu={(e) => act.menu(e, "option", () => act.chooseOption(o))}>
            <canvas width={thumb} height={thumb} ref={small(`option:${o.id}`)} /><span>{o.name}</span>
            {reference === o.id && <span className="reftag">{COPY.reference}</span>}
          </button>
        ))}
        <button className="option add" onClick={act.newOption}><span className="empty">+</span><span>{COPY.newOne(oneOf(part))}</span></button>
      </div>
      <div className="drawingbar">
        <canvas ref={greyRef} className="grey" {...card} />
        <div className="drawingbuttons">
          <button className="small" disabled={!option} aria-pressed={!!option && reference === option.id} title={option && (reference === option.id ? COPY.stopGuide(option.name) : COPY.useAsGuideAbout(option.name))} onClick={act.guide}>{COPY.useAsGuide}</button>
          <button className="small" disabled={!canDraw || keeps} aria-pressed={levelsOpen} onClick={act.levels}>{COPY.levelsOpen}</button>
          <button className="small" disabled={!canDraw} title={keeps ? COPY.openKeptAbout : COPY.openPictureAbout} onClick={act.importIt}>{COPY.importIt}</button>
          <button className="small" disabled={!canDraw} title={keeps ? COPY.exportKeptAbout : COPY.exportAbout} onClick={act.exportIt}>{COPY.exportIt}</button>
          <button className="small" disabled={!option} title={option && COPY.renameIt(option.name)} onClick={act.rename}>{COPY.rename}</button>
          <button className="small" disabled={!canDraw} onClick={act.clear}>{COPY.clearShort}</button>
          <button className="small" disabled={!option || part.options.length < 2} title={option && COPY.deleteIt(option.name)} onClick={act.remove}>{COPY.remove}</button>
        </div>
      </div>
    </div>
  );

  const slot = (p: Part) => {
    const on = wornOf(c, p), chosen = p.id === part.id, opened = chosen && open, off = unseen.has(p.id);
    return (
      <div className={`slot${opened ? " open" : ""}`} key={p.id} ref={chosen ? box : undefined}>
        <div className="slotrow">
          <button className="small slotname" aria-expanded={opened} aria-current={chosen || undefined} onClick={() => { if (chosen) setOpen(!open); else act.choose(p); }} onContextMenu={(e) => act.menu(e, "part", () => act.choose(p))}>
            <span className="kind">{p.name}</span><span className="on">{on.length ? on.map((o) => o.name).join(", ") : COPY.none}</span>
          </button>
          {opened && <button className="bare" title={COPY.partSettings(p.name)} aria-label={COPY.partSettings(p.name)} onClick={act.settings}><GearIcon /></button>}
          <button
            className="bare eye" disabled={!on.length} aria-pressed={off} title={`${off ? COPY.showPart(p.name) : COPY.hidePart(p.name)}\n${COPY.showOnlyHow}`} aria-label={off ? COPY.showPart(p.name) : COPY.hidePart(p.name)}
            {...hold.bind(p.id)} onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => { if (hold.swallow()) return; if (e.altKey) act.only(p); else act.hide(p.id); }}
          >{off ? <EyeOffIcon /> : <EyeIcon />}</button>
        </div>
        {opened && body()}
      </div>
    );
  };

  return (
    <aside className="side builder">
      <div className="heading">
        <span>{COPY.tones}</span>
        <button className="bare" title={bigTones ? COPY.smallTones : COPY.bigTones} aria-label={bigTones ? COPY.smallTones : COPY.bigTones} aria-expanded={bigTones} onClick={() => setBigTones(!bigTones)}>{bigTones ? <ChevronUpIcon /> : <ChevronDownIcon />}</button>
        <span className="gap" />
        <button className="bare plus" title={COPY.addTone} aria-label={COPY.addTone} onClick={(e) => colours.add(SKIN, e.currentTarget.getBoundingClientRect())}>+</button>
        <button className="bare" title={COPY.openCompare} aria-label={COPY.openCompare} onClick={act.compare}><GridIcon /></button>
        <button className="bare" title={COPY.foldPanel} aria-label={COPY.foldPanel} aria-expanded onClick={act.fold}><FoldAwayIcon /></button>
      </div>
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
      <div className="heading">
        <span>{COPY.slots}</span>
        <span className="gap" />
        <button className="small" aria-pressed={wornOnly} onClick={() => setWornOnly(!wornOnly)}>{COPY.wornOnly}</button>
        <button className="bare" title={COPY.layerOrder} aria-label={COPY.layerOrder} onClick={act.layerOrder}><LayersIcon /></button>
      </div>
      <div className="slots">
        {groupsOf(doc.parts).map((g) => {
          // The slot being drawn stays listed, worn or not.
          const listed = g.parts.filter((p) => !wornOnly || p.id === part.id || wornOf(c, p).length);
          if (!listed.length) return null;
          const name = g.name;
          if (name === undefined) return listed.map(slot);
          const shown = !folded.has(name);
          return (
            <div className="slotgroup" role="group" aria-label={name} key={`group:${name}`}>
              <button className="small groupname" aria-expanded={shown} onClick={() => foldGroup(name)}><span>{name}</span>{shown ? <ChevronUpIcon /> : <ChevronDownIcon />}</button>
              {shown && listed.map(slot)}
            </div>
          );
        })}
        <button className="small add" onClick={act.addSlot}>{COPY.addPart}</button>
      </div>
    </aside>
  );
}
