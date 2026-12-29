import type { CSSProperties } from "react";
import { COPY } from "./copy";

/** Compare: what is being drawn, on many people at once, where the canvas is. A tap puts one of them on the canvas. */
export function Crowd({ count, small, size, choose }: {
  count: number;
  small: (key: string) => (el: HTMLCanvasElement | null) => void;
  size: { width: number; height: number };
  choose: (i: number) => void;
}) {
  return (
    <div className="crowd" role="group" aria-label={COPY.compare}>
      <div className="crowdgrid" style={{ "--shape": size.width / size.height } as CSSProperties}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} className="face" aria-label={COPY.person(i + 1)} title={COPY.putOnCanvas} onClick={() => choose(i)}><canvas {...size} ref={small(`guest:${i}`)} /></button>
        ))}
      </div>
    </div>
  );
}
