import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { COPY } from "./copy";
import { MenuItem } from "./HeaderMenu";
import { ChevronDownIcon, ChevronRightIcon, GripIcon } from "./icons";
import { Check } from "./Check";
import { CloseButton } from "./CloseButton";
import { PANELS, READY, layoutNamed, panelAt, sideOf, withFold, withPanel, withSize, type Layout, type Layouts, type PanelId, type Side } from "./layouts";

/** Where a dragged panel would land. */
export type Landing = { id: PanelId; side: Side; to: number };
/** What is in each panel. `name`: beside the panel's own, what it is about just now. */
export type PanelBody = { /** What it is called just now, if not by its own name. */ name?: string; about?: string; /** The plus of what is listed in it. */ add?: ReactNode; body: ReactNode };

/** Panels dragged by their grip to another place, on any side. They stay put until let go: only a line shows where. */
export function usePanelDrag(change: (to: (l: Layout) => Layout) => void) {
  const [landing, setLanding] = useState<Landing>(), [held, setHeld] = useState<PanelId>();
  const at = (id: PanelId, x: number, y: number): Landing | undefined => {
    for (const el of document.querySelectorAll<HTMLElement>(".sidebar[data-side]")) {
      const r = el.getBoundingClientRect(), side = el.dataset.side as Side;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const others = [...el.querySelectorAll<HTMLElement>("[data-panel]")].filter((p) => p.dataset.panel !== id);
      const to = others.findIndex((p) => { const b = p.getBoundingClientRect(); return side === "bottom" ? x < b.left + b.width / 2 : y < b.top + b.height / 2; });
      return { id, side, to: to < 0 ? others.length : to };
    }
    return undefined;
  };
  const done = () => { setLanding(undefined); setHeld(undefined); };
  const grip = (id: PanelId, side: Side, index: number, last: boolean) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (!e.button && e.isPrimary) { e.currentTarget.setPointerCapture(e.pointerId); setHeld(id); } },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setLanding(at(id, e.clientX, e.clientY)); },
    onPointerUp: () => { if (landing) change((l) => panelAt(l, id, landing.side, landing.to)); done(); },
    onPointerCancel: done,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const back: [Side, number] = [side, Math.max(0, index - 1)], on: [Side, number] = [side, index + 1];
      const keys: Record<string, [Side, number]> = side === "bottom"
        ? { ArrowLeft: back, ArrowRight: on, ArrowUp: ["right", Infinity] }
        : { ArrowUp: back, ArrowDown: last ? ["bottom", Infinity] : on, ArrowLeft: ["left", Infinity], ArrowRight: ["right", Infinity] };
      const go = keys[e.key];
      if (!go || (side !== "bottom" && go[0] === side && (e.key === "ArrowLeft" || e.key === "ArrowRight"))) return;
      e.preventDefault();
      change((l) => panelAt(l, id, ...go));
    },
  });
  return { landing, held, grip };
}

/** One side of Draw: its panels, each with a bar that folds, moves and hides it. The inner edge makes the side bigger. */
export function Sidebar({ side, layout, change, drag, panels }: {
  side: Side;
  layout: Layout;
  change: (to: (l: Layout) => Layout) => void;
  drag: ReturnType<typeof usePanelDrag>;
  panels: Record<PanelId, PanelBody>;
}) {
  const from = useRef<{ at: number; size: number }>(undefined), { landing, held, grip } = drag;
  const list = layout[side], rest = list.filter((p) => p.id !== landing?.id), flat = side === "bottom";
  // An empty bottom takes no room, until something could be dropped there.
  if (layout.away.includes(side) || (flat && !list.length && !held)) return null;
  const line = landing?.side === side ? rest[landing.to]?.id ?? "end" : undefined;
  const shut = list.every((p) => p.folded), way = side === "left" ? 1 : -1;
  return (
    <aside className={`sidebar ${side}${line === "end" ? " landing" : ""}${shut ? " shut" : ""}`} data-side={side} aria-label={COPY.sides[side]} style={{ "--w": `${layout.size[side]}px` } as CSSProperties}>
      <div className="panels">
        {list.map((p, i) => (
          <section className={`panel${landing?.id === p.id ? " held" : ""}${line === p.id ? " before" : ""}${p.folded ? " folded" : ""}`} data-panel={p.id} key={p.id} aria-label={COPY.panels[p.id]}>
            <header className="panelbar">
              <button className="barname" aria-expanded={!p.folded} onClick={() => change((l) => withFold(l, p.id, !p.folded))}>
                {p.folded ? <ChevronRightIcon /> : <ChevronDownIcon />}<span>{panels[p.id].name ?? COPY.panels[p.id]}</span>
                {panels[p.id].about && <span className="about">{panels[p.id].about}</span>}
              </button>
              {!p.folded && panels[p.id].add}
              <button className="grip" title={COPY.tips.move} aria-label={COPY.dragPanel(COPY.panels[p.id])} {...grip(p.id, side, i, i === list.length - 1)}><GripIcon /></button>
              <CloseButton label={COPY.hide} onClick={() => change((l) => withPanel(l, p.id, false))} />
            </header>
            {!p.folded && <div className={`panelbody ${p.id}${p.id === "layers" || p.id === "canvas" ? " builder" : ""}`}>{panels[p.id].body}</div>}
          </section>
        ))}
        {!list.length && <p className="about nopanels">{COPY.noPanels}</p>}
      </div>
      {!(flat && shut) && <div className="sideedge" role="separator" aria-orientation={flat ? "horizontal" : "vertical"} aria-label={flat ? COPY.height : COPY.sideWidth} tabIndex={0}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { at: flat ? e.clientY : e.clientX, size: layout.size[side] }; }}
        onPointerMove={(e) => { const was = from.current, now = flat ? e.clientY : e.clientX; if (was && e.currentTarget.hasPointerCapture(e.pointerId)) change((l) => withSize(l, side, was.size + way * (now - was.at))); }}
        onPointerUp={() => { from.current = undefined; }} onPointerCancel={() => { from.current = undefined; }}
        onKeyDown={(e) => { const by = { [flat ? "ArrowUp" : "ArrowLeft"]: -16, [flat ? "ArrowDown" : "ArrowRight"]: 16 }[e.key]; if (by) { e.preventDefault(); change((l) => withSize(l, side, l.size[side] + way * by)); } }} />}
    </aside>
  );
}

/** The menu of layouts: the ones kept, a new one from how things are now, and which panels show. */
export function LayoutMenu({ all, use, save, remove, change, close }: {
  all: Layouts;
  use: (l: Layout) => void;
  save: () => void;
  remove: (name: string) => void;
  change: (to: (l: Layout) => Layout) => void;
  close: () => void;
}) {
  const row = (l: Layout, own: boolean) => (
    <div className="layoutrow" key={l.name}>
      <button className="menuitem" role="menuitemradio" aria-checked={l.name === all.now.name} onClick={() => { close(); use(layoutNamed(all, l.name)!); }}>{l.name}</button>
      {own && <CloseButton label={COPY.deleteIt(l.name)} onClick={() => remove(l.name)} />}
    </div>
  );
  return <>
    <div className="heading">{COPY.layouts}</div>
    {READY.map((l) => row(l, false))}
    {all.own.map((l) => row(l, true))}
    <MenuItem label={COPY.saveLayout} close={close} act={save} />
    <hr />
    <div className="heading">{COPY.showPanels}</div>
    {PANELS.map((id) => <Check key={id} label={COPY.panels[id]} checked={!!sideOf(all.now, id)} set={(on) => change((l) => withPanel(l, id, on))} />)}
  </>;
}
