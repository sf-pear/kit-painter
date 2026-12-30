import type { MouseEvent } from "react";
import type { Cast } from "./people";
import { COPY } from "./copy";
import { CloseUpIcon, DiceIcon, GridIcon, LockIcon, MoreIcon } from "./icons";

/** The test characters, under the canvas: all wear what is being drawn. A tap puts one on the canvas. */
export function People({ cast, small, size, closeUp, setCloseUp, choose, keep, menu, roll, comparing, compare }: {
  cast: Cast;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  size: { width: number; height: number };
  /** Zoomed to what is being drawn. */
  closeUp: boolean;
  setCloseUp: (on: boolean) => void;
  choose: (i: number) => void;
  keep: (i: number) => void;
  menu: (e: MouseEvent, i: number) => void;
  roll: () => void;
  /** Compare is open: it shows its own people, and only the buttons stay here. */
  comparing: boolean;
  compare: () => void;
}) {
  return (
    <div className={`people${comparing ? " comparing" : ""}`} role="group" aria-label={COPY.people}>
      {!comparing && cast.people.map((p, i) => (
        <div className="person" key={i}>
          <button className="face" aria-pressed={i === cast.on} aria-label={COPY.person(i + 1)} title={i === cast.on ? COPY.onCanvas : COPY.putOnCanvas} onClick={() => choose(i)} onContextMenu={(e) => menu(e, i)}><canvas {...size} ref={small(`person:${i}`)} /></button>
          <button className="bare pin" aria-pressed={!!p.kept} aria-label={COPY.keepPerson} title={COPY.keepPerson} onClick={() => keep(i)}><LockIcon /></button>
          <button className="bare more" aria-haspopup="menu" aria-label={COPY.menuFor(COPY.person(i + 1))} title={COPY.menuFor(COPY.person(i + 1))} onClick={(e) => menu(e, i)}><MoreIcon /></button>
        </div>
      ))}
      <div className="peopletools">
        <button className="small withicon" title={COPY.rollPeople} onClick={roll}><DiceIcon /><span>{COPY.random}</span></button>
        <button className="small withicon" aria-pressed={closeUp} onClick={() => setCloseUp(!closeUp)}><CloseUpIcon /><span>{COPY.closeUp}</span></button>
        <button className="small withicon" aria-pressed={comparing} title={`${COPY.compare} (P)`} onClick={compare}><GridIcon /><span>{COPY.compare}</span></button>
      </div>
    </div>
  );
}
