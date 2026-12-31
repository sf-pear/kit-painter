import { useEffect, useRef, useState, type ReactNode } from "react";
import { TIPS, brushTester, type BuiltIn, type TipId } from "./brushes";
import { addSets, ownBrush, useOwnSets } from "./brushes/own";
import { readFiles } from "./brushes/reading";
import { AddButton } from "./AddButton";
import type { Ask } from "./Ask";
import { Beside } from "./Beside";
import { BrushSample } from "./BrushStroke";
import { COPY } from "./copy";
import { ChevronDownIcon, ChevronRightIcon } from "./icons";
import { MoreButton, type OpenMenu } from "./MoreButton";

export const brushName = (tip: TipId): string => ownBrush(tip)?.name ?? COPY.brushKinds[tip in TIPS ? tip as BuiltIn : "ink"];

/** A stroke of the brush, painted only once it is scrolled to: a set can have a hundred. */
function LazySample({ tip }: { tip: TipId }) {
  const box = useRef<HTMLSpanElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const look = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) { setSeen(true); look.disconnect(); } }, { rootMargin: "60px" });
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  return <span ref={box} className="brushline">{seen && <BrushSample tip={tip} />}</span>;
}

/** Brush dropdown where every brush shows its name beside a stroke of it: the app's own, then the sets opened from files. */
export function BrushPicker({ value, onChange, menu, ask }: { value: TipId; onChange: (tip: TipId) => void; menu: OpenMenu; ask: Ask }) {
  const [open, setOpen] = useState(false), [shut, setShut] = useState<readonly string[]>([]), [busy, setBusy] = useState(false);
  const btn = useRef<HTMLButtonElement>(null), files = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null);
  const sets = useOwnSets();
  /** The set just opened: it is scrolled to. */
  const [fresh, setFresh] = useState<string>();
  useEffect(() => {
    const at = fresh && sets.find((s) => s.name === fresh);
    if (!at) return;
    setFresh(undefined);
    setShut((now) => now.filter((id) => id !== at.id));
    list.current?.querySelector(`[data-set="${at.id}"]`)?.scrollIntoView({ block: "start" });
  }, [fresh, sets]);

  const openFiles = async (picked: File[]) => {
    if (!picked.length) return;
    setBusy(true);
    try {
      const read = await Promise.all(picked.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer().then((b) => new Uint8Array(b), () => new Uint8Array()) })));
      const paints = await brushTester().catch(() => undefined);
      if (!paints) { await ask.tell(COPY.brushFailed); return; }
      const { sets: found, failed } = readFiles(read, paints);
      if (found.length) {
        try { await addSets(found, COPY.looseBrushes); } catch { await ask.tell(COPY.brushesNotKept); return; }
        setFresh(found[0]!.name ?? COPY.looseBrushes);
      }
      if (failed.length) await ask.tell(COPY.brushesUnread(failed));
    } finally { setBusy(false); }
  };

  const row = (id: TipId, name: string, more?: ReactNode) => (
    <div key={id} className="brushrow" role="presentation" data-thing>
      <button type="button" role="option" aria-selected={id === value} className={`brushopt${id === value ? " on" : ""}`} onClick={() => { onChange(id); setOpen(false); }}>
        <span className="brushname">{name}</span>
        <LazySample tip={id} />
      </button>
      {more}
    </div>
  );
  return (
    <>
      <button ref={btn} type="button" className="small brushbtn" aria-label={COPY.brushKind} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="brushname">{brushName(value)}</span>
        <BrushSample tip={value} />
        <ChevronDownIcon />
      </button>
      {/* No `accept`: an iPad greys out files whose ending it doesn't know. */}
      <input ref={files} type="file" multiple hidden aria-label={COPY.openBrushes} onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ""; void openFiles(picked); }} />
      {open && (
        <Beside button={btn} label={COPY.brushKind}>
          <div className="heading brushhead"><span>{COPY.brushes}</span><AddButton label={COPY.openBrushes} disabled={busy} add={() => files.current?.click()} /></div>
          <div ref={list} className="brushlist" role="listbox" aria-label={COPY.brushKind}>
            {(Object.keys(TIPS) as BuiltIn[]).map((id) => row(id, COPY.brushKinds[id]))}
            {sets.map((s) => {
              const folded = shut.includes(s.id);
              return (
                <div key={s.id} className="brushset" role="group" aria-label={s.name} data-set={s.id}>
                  <div className="brushrow" data-thing>
                    <button type="button" className="brushsetname" aria-expanded={!folded} onClick={() => setShut(folded ? shut.filter((id) => id !== s.id) : [...shut, s.id])}>
                      {folded ? <ChevronRightIcon /> : <ChevronDownIcon />}<span className="brushname">{s.name}</span>
                    </button>
                    <MoreButton name={s.name} on={{ kind: "brushset", id: s.id }} open={menu} />
                  </div>
                  {!folded && s.brushes.map((b) => row(b.id, b.name, <MoreButton name={b.name} on={{ kind: "brush", id: b.id }} open={menu} />))}
                </div>
              );
            })}
          </div>
        </Beside>
      )}
    </>
  );
}
