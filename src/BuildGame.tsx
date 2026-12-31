import { useState, type CSSProperties, type ReactNode } from "react";
import { MAX_BUILD, MIN_BUILD, backAt, buildGroups, clampBuild, fadeOf, hasLayer, isOff, optionDrawn, ownLayers, toggled, withFades, withPick, withSwitch, wornOf, type Character, type Doc, type Layer, type Part } from "./kit";
import { axisOf, colourOf, listFor, withPicked } from "./lists";
import { Check } from "./Check";
import { COPY } from "./copy";
import { ChevronRightIcon, CloseUpIcon, DiceIcon, ExportIcon, UndoIcon, ZoomOutIcon } from "./icons";
import "./kit-build.css";

type Small = (key: string) => (el: HTMLCanvasElement | null) => void;
type Drawn = (key: string) => boolean;
const drawable = (p: Part) => p.layers.filter((l) => !l.mask);

/** The colours a feature asks for. What several share is asked once, on the first of them; and again on one that can be left off, which has a look of its own (hair, a hat). */
function asked(doc: Doc, c: Character, part: Part, layers: Layer[]): string[] {
  const every = buildGroups(doc).flatMap((g) => g.parts).flatMap((p) => drawable(p).flatMap((l) => axisOf(doc, l) ?? []).map((axis) => ({ p, axis })));
  return [...new Set(layers.flatMap((l) => axisOf(doc, l) ?? []))].filter((axis) => {
    if (listFor(doc, axis).colours.length < 2) return false;
    const with_ = c.links?.find((x) => x.includes(axis)) ?? [axis];
    return (!!part.canBeEmpty && !part.many) || every.find((x) => with_.includes(x.axis))?.p === part;
  });
}

/** Build, as a player of the game would have it: a start, then one category at a time, with everything in it on one page. */
export function BuildGame({ doc, who: c, resume, small, size, scene, isDrawn, crop, at, go, started, start, name, act }: {
  doc: Doc;
  /** The character being made, and whether there was one already. */
  who: Character;
  resume: boolean;
  small: Small;
  /** The small pictures of a whole character. */
  size: { width: number; height: number };
  scene: { width: number; height: number };
  isDrawn: Drawn;
  /** Where on the picture a feature is, as fractions: left, top, width, height. */
  crop: (p: Part) => readonly number[] | undefined;
  /** The feature being chosen. */
  at: string | undefined;
  go: (p: Part) => void;
  started: boolean;
  start: (how: "default" | "random" | "same" | { saved: string } | undefined) => void;
  /** The name of the kept character being changed. */
  name: string | undefined;
  act: { /** What is changed for a feature; `label` and `key` as for a change to the kit. */ set: (p: Part, to: (c: Character) => Character, label: string, key?: string) => void; random: () => void; tap: (x: number, y: number) => void; finish: (name: string) => void; picture: (canvas: HTMLCanvasElement | null) => void };
}) {
  const [near, setNear] = useState(true), [naming, setNaming] = useState(false);
  const warps = buildGroups(doc).flatMap((g) => g.parts).find((p) => p.layers.some((l) => l.warpsWithBuild));
  const ready = (p: Part) => p.options.filter((o) => optionDrawn(p, o, isDrawn));
  const picks = (p: Part) => ready(p).length > 1 || (ready(p).length > 0 && (!!p.canBeEmpty || !!p.many));
  const switches = (p: Part) => drawable(p).filter((l) => l.optional && !l.fades);
  // Only what there is something to choose in.
  const groups = buildGroups(doc).map((g) => ({ name: g.name ?? COPY.other, parts: g.parts.filter((p) => ready(p).length && (picks(p) || asked(doc, c, p, drawable(p)).length || p.fades || ownLayers(p).length || switches(p).length || p === warps)) })).filter((g) => g.parts.length);
  const all = groups.flatMap((g) => g.parts), part = all.find((p) => p.id === at) ?? all[0];

  if (!part) return <main className="buildstart"><p className="about">{COPY.empty}</p></main>;
  if (!started) {
    const way = (key: string, label: string, pick: () => void, dice?: boolean) => <button className="way" key={key} onClick={pick}>{dice ? <span className="dice"><DiceIcon /></span> : <canvas {...size} ref={small(key)} />}<b>{label}</b></button>;
    return (
      <main className="buildstart">
        <h1>{COPY.newPreset}</h1>
        <div className="ways">
          {way("start:default", COPY.defaultOne, () => start("default"))}
          {way("start:random", COPY.random, () => start("random"), true)}
          {resume && way("start:same", COPY.goOn, () => start("same"))}
        </div>
        {doc.saved.length > 0 && <>
          <div className="heading">{COPY.presets}</div>
          <div className="faceslist">{doc.saved.map((s) => <button key={s.id} className="facecard" onClick={() => start({ saved: s.id })}><canvas {...size} ref={small(`saved:${s.id}`)} /><span>{s.name}</span></button>)}</div>
        </>}
      </main>
    );
  }

  const group = groups.find((g) => g.parts.includes(part))!, i = groups.indexOf(group), next = groups[i + 1];
  const setFade = (p: Part, x: Part | Layer, n: number, label: string, key?: string) => act.set(p, (c) => withFades(c, [x.id], n), COPY.stepIn(x.name, label), key);
  const opacityOf = (p: Part, x: Part | Layer = p) => <label className="gameslide"><span>{COPY.opacity}</span><input type="range" min={5} max={100} value={Math.round(fadeOf(c, x) * 100)} onChange={(e) => setFade(p, x, Number(e.target.value) / 100, COPY.opacity, `fade:${x.id}`)} /></label>;
  /** Everything a player chooses for one feature. */
  const section = (p: Part) => {
    const worn = wornOf(c, p), own = ownLayers(p), rest = drawable(p).filter((l) => !own.includes(l)), on = worn.length > 0 || !picks(p);
    const colours = (layers: Layer[]): ReactNode => asked(doc, c, p, layers.filter((l) => !worn.length || worn.some((o) => hasLayer(l, o)))).map((axis) => {
      const now = colourOf(doc, c, axis);
      return (
        <div className="gamecolours" key={axis}>
          <div className="planline"><span>{COPY.inColour}</span><small>{now.name}</small></div>
          <div className="gameswatches">{listFor(doc, axis).colours.map((x) => <button key={x.id} title={x.name} aria-label={x.name} aria-pressed={x.id === now.id} style={{ background: x.colour }} onClick={() => act.set(p, (y) => withPicked(doc, y, axis, x.id), COPY.stepIn(p.name, x.name || COPY.unnamedColour))} />)}</div>
        </div>
      );
    });
    return (
      <section className="gamepart" key={p.id} id={`build-${p.id}`} aria-label={p.name}>
        <h3>{p.name}</h3>
        {picks(p) && <div className="gametiles">
          {(p.canBeEmpty || p.many) && <button aria-pressed={!worn.length} onClick={() => act.set(p, (x) => ({ ...x, picks: { ...x.picks, [p.id]: p.many ? [] : null } }), COPY.stepIn(p.name, COPY.none))}><span className="nothing" /><span>{COPY.none}</span></button>}
          {ready(p).map((o) => <button key={o.id} aria-pressed={worn.includes(o)} onClick={() => act.set(p, (x) => {
            const to = p.many ? toggled(x, p, o.id) : withPick(x, p.id, o.id);
            // Something faded to nothing would not be seen: it comes on.
            return p.fades && fadeOf(x, p) <= 0 ? withFades(to, [p.id], backAt(p, p.id)) : to;
          }, COPY.stepIn(p.name, o.name))}><canvas width={240} height={240} ref={small(`build:${o.id}`)} /><span>{o.name}</span></button>)}
        </div>}
        {p === warps && <label className="gameslide"><span>{COPY.shoulders}</span><input type="range" min={MIN_BUILD} max={MAX_BUILD} value={clampBuild(c.build ?? 0)} onChange={(e) => act.set(p, (x) => ({ ...x, build: Number(e.target.value) || undefined }), COPY.shoulders, "build")} /></label>}
        {on && colours(rest)}
        {on && switches(p).map((l) => <Check key={l.id} label={l.name} checked={!isOff(c, l)} set={(yes) => act.set(p, (x) => withSwitch(x, l.id, yes), COPY.stepIn(p.name, l.name))} />)}
        {on && p.fades && opacityOf(p)}
        {on && own.filter((l) => !worn.length || worn.some((o) => hasLayer(l, o))).map((l) => <div className="apart" key={l.id}><Check label={l.name} checked={fadeOf(c, l) > 0} set={(yes) => setFade(p, l, yes ? backAt(p, l.id) : 0, yes ? COPY.show : COPY.hide)} />{fadeOf(c, l) > 0 && <>{colours([l])}{opacityOf(p, l)}</>}</div>)}
      </section>
    );
  };

  // Close enough to see all of the category.
  const boxes = near ? group.parts.flatMap((p) => { const b = crop(p); return b ? [b] : []; }) : [];
  const x0 = Math.min(...boxes.map((b) => b[0]!)), y0 = Math.min(...boxes.map((b) => b[1]!)), x1 = Math.max(...boxes.map((b) => b[0]! + b[2]!)), y1 = Math.max(...boxes.map((b) => b[1]! + b[3]!));
  const [cx, cy, cw, ch] = boxes.length ? [x0, y0, x1 - x0, y1 - y0] as const : [0, 0, 1, 1] as const, zoom = boxes.length ? Math.max(1, Math.min(2.1, 0.63 / Math.max(cw, ch))) : 1;
  const shift = (mid: number) => Math.min(0, Math.max(1 - zoom, 0.5 - mid * zoom)) * 100;
  return (
    <main className="buildgame">
      <nav className="rail" aria-label={COPY.categories}>
        {groups.map((g) => { const face = g.parts.find((p) => wornOf(c, p).length) ?? g.parts[0]!; return <button key={g.name} aria-pressed={g === group} onClick={() => go(g.parts[0]!)}><canvas width={120} height={120} ref={small(`rail:${face.id}`)} /><span>{g.name}</span></button>; })}
      </nav>
      <div className="scene"><div className="frame">
        <canvas {...scene} ref={small("scene")} style={{ transform: `translate(${shift(cx + cw / 2)}%, ${shift(cy + ch / 2)}%) scale(${zoom})` } as CSSProperties}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); act.tap(((e.clientX - r.left) / r.width) * scene.width, ((e.clientY - r.top) / r.height) * scene.height); }} />
      </div></div>
      <div className="gametools">
        <button className="withicon" onClick={() => start(undefined)}><UndoIcon /><span>{COPY.startOver}</span></button>
        <button className="withicon" onClick={act.random}><DiceIcon /><span>{COPY.random}</span></button>
        <button className="withicon" onClick={() => setNear(!near)}>{near ? <ZoomOutIcon /> : <CloseUpIcon />}<span>{near ? COPY.zoomOut : COPY.closeUp}</span></button>
      </div>
      <section className="choice">
        <h2>{group.name}</h2>
        <div className="choices" key={group.name}>{group.parts.map(section)}</div>
        <footer>
          <button className="square backstep" aria-label={COPY.backTo} title={COPY.backTo} disabled={!i} onClick={() => go(groups[i - 1]!.parts[0]!)}><ChevronRightIcon /></button>
          <span className="num">{i + 1} / {groups.length}</span>
          {next && <button className="withicon" onClick={() => go(next.parts[0]!)}><span>{next.name}</span><ChevronRightIcon /></button>}
          <button className="primary" onClick={() => setNaming(true)}>{COPY.finish}</button>
        </footer>
      </section>
      {naming && <div className="reveal"><form onSubmit={(e) => { e.preventDefault(); act.finish(String(new FormData(e.currentTarget).get("name")).trim() || COPY.character(doc.saved.length + 1)); }}>
        <canvas className="bigface" {...scene} ref={small("reveal")} />
        <input type="text" name="name" autoFocus placeholder={COPY.name} aria-label={COPY.name} defaultValue={name} />
        <button className="primary">{COPY.save}</button>
        <button type="button" className="withicon" onClick={(e) => act.picture(e.currentTarget.form!.querySelector("canvas"))}><ExportIcon /><span>{COPY.savePicture}</span></button>
        <button type="button" onClick={() => setNaming(false)}>{COPY.backTo}</button>
      </form></div>}
    </main>
  );
}
