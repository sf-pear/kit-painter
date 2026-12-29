import type { Cast } from "./people";
import { COPY } from "./copy";
import { CloseUpIcon, DiceIcon, GridIcon, PinIcon } from "./icons";

/** The test characters, under the canvas: all wear what is being drawn. A tap puts one on the canvas. */
export function People({ cast, small, size, closeUp, setCloseUp, choose, keep, roll, compare }: {
  cast: Cast;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  size: { width: number; height: number };
  /** Zoomed to what is being drawn. */
  closeUp: boolean;
  setCloseUp: (on: boolean) => void;
  choose: (i: number) => void;
  keep: (i: number) => void;
  roll: () => void;
  compare: () => void;
}) {
  return (
    <div className="people" role="group" aria-label={COPY.people}>
      {cast.people.map((p, i) => (
        <div className="person" key={i}>
          <button className="face" aria-pressed={i === cast.on} aria-label={COPY.person(i + 1)} title={i === cast.on ? COPY.onCanvas : COPY.putOnCanvas} onClick={() => choose(i)}><canvas {...size} ref={small(`person:${i}`)} /></button>
          <button className="bare pin" aria-pressed={!!p.kept} aria-label={COPY.keepPerson} title={COPY.keepPerson} onClick={() => keep(i)}><PinIcon /></button>
        </div>
      ))}
      <div className="peopletools">
        <button className="small withicon" title={COPY.rollPeople} onClick={roll}><DiceIcon /><span>{COPY.random}</span></button>
        <button className="small withicon" aria-pressed={closeUp} onClick={() => setCloseUp(!closeUp)}><CloseUpIcon /><span>{COPY.closeUp}</span></button>
        <button className="small withicon" onClick={compare}><GridIcon /><span>{COPY.compare}</span></button>
      </div>
    </div>
  );
}
