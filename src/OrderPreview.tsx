import { useEffect, useRef, useState } from "react";
import { randomCharacter, type Character, type Doc } from "./kit";
import { COPY } from "./copy";
import { DiceIcon } from "./icons";

export function OrderPreview({ doc, all, render, reset }: {
  doc: Doc;
  /** Whether every layer shows. */
  all: boolean;
  render: (canvas: HTMLCanvasElement, character: Character) => void;
  reset: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 640, height: 480 });
  const [compare, setCompare] = useState(false);
  const [single, setSingle] = useState(doc.character);
  const roll = () => Array.from({ length: 24 }, () => randomCharacter(doc));
  const [group, setGroup] = useState(roll);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => { if (entry) setSize(entry.contentRect); });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const ratio = doc.width / doc.height;
  const cols = compare ? Math.min(6, Math.max(1, Math.floor(size.width / 90))) : 1;
  const rows = compare ? Math.min(4, Math.max(1, Math.floor(size.height / 100))) : 1;
  const width = Math.max(1, Math.min(size.width / cols - 8, (size.height / rows - 8) * ratio));
  const pixels = Math.min(doc.width, Math.ceil(width * devicePixelRatio));
  return <>
    <div className="seeing">
      <div className="pill">{["Single","Compare"].map((name,i) => <button key={name} aria-pressed={compare === !!i} onClick={() => setCompare(!!i)}>{name}</button>)}</div>
      <button className="square" title={COPY.tips.random} aria-label={COPY.tips.random} onClick={() => compare ? setGroup(roll()) : setSingle(randomCharacter(doc))}><DiceIcon/></button>
      {!all && <button onClick={reset}>Show all</button>}
    </div>
    <div className="orderpreviews" ref={box} style={{gridTemplateColumns:'repeat('+cols+', '+width+'px)'}}>
      {(compare ? group.slice(0,rows*cols) : [single]).map((c,i) =>
        <button key={i} disabled={!compare} aria-label={'Inspect character '+(i+1)} onClick={() => {setSingle(c); setCompare(false);}}>
          <canvas width={pixels} height={Math.max(1, Math.round(pixels/ratio))} ref={canvas => {if(canvas) render(canvas,c);}}/>
        </button>)}
    </div>
  </>;
}
