import type { CSSProperties } from "react";
import { CloseButton } from "./CloseButton";
import { COPY } from "./copy";
import { DiceIcon } from "./icons";

/** Compare: what is being drawn, on many people at once, where the canvas is. A tap puts one of them on the canvas. */
export function Crowd({ count, small, size, choose, roll, close }: {
  count: number;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  size: { width: number; height: number };
  choose: (i: number) => void;
  roll: () => void;
  close: () => void;
}) {
  return (
    <div className="crowdview" role="group" aria-label={COPY.compare}>
      <div className="crowdbar"><b>{COPY.compare}</b><button className="small withicon" onClick={roll}><DiceIcon /><span>{COPY.random}</span></button><CloseButton onClick={close} /></div>
      <div className="crowd">
      <div className="crowdgrid" style={{ "--shape": size.width / size.height } as CSSProperties}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} className="face" aria-label={COPY.person(i + 1)} title={COPY.putOnCanvas} onClick={() => choose(i)}><canvas {...size} ref={small(`guest:${i}`)} /></button>
        ))}
      </div>
      </div>
    </div>
  );
}
