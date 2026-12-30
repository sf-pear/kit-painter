import { MAX_BLACK, MAX_GAMMA, MAX_WHITE, MIN_GAMMA, NO_LEVELS, commonGrey, fitLevels, isPlain, type Levels } from "./paint/levels";
import { COPY } from "./copy";

/** How a drawing's greys are spread, black on the left: tall where a grey covers a lot. */
function Spread({ greys }: { greys: Float64Array }) {
  const bars = Array.from({ length: 64 }, (_, i) => Math.sqrt(greys[i * 4]! + greys[i * 4 + 1]! + greys[i * 4 + 2]! + greys[i * 4 + 3]!));
  const most = Math.max(...bars, 1);
  return (
    <svg className="spread" viewBox="0 0 64 24" preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b, i) => <rect key={i} x={i} width={1} y={24 - (24 * b) / most} height={(24 * b) / most} />)}
    </svg>
  );
}

/** One drawing's levels: the same panel over the canvas and in the import window. */
export function LevelsPanel({ levels = NO_LEVELS, set, greys, base, mode, onAuto, onRaw }: {
  levels: Levels | undefined;
  /** Nothing: as drawn. */
  set: (levels: Levels | undefined) => void;
  greys: Float64Array;
  /** Where Fit puts the most common grey: the material's base. */
  base: number;
  mode?: "auto" | "raw" | "manual";
  onAuto?: () => void;
  onRaw?: () => void;
}) {
  const to = (patch: Partial<Levels>) => { const l = { ...levels, ...patch }; set(isPlain(l) ? undefined : l); };
  const fitted = fitLevels(greys, base, levels), empty = commonGrey(greys) === undefined;
  const row = (label: string, value: number, min: number, max: number, by: number, shown: string, change: (v: number) => void) => (
    <label className="row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={by} value={value} onChange={(e) => change(Number(e.target.value))} />
      <span className="num">{shown}</span>
    </label>
  );
  return (
    <div className="levels">
      <div>
        <Spread greys={greys} />
        <div className="strip" style={{ background: "linear-gradient(to right, #000, #fff)" }} />
      </div>
      {row(COPY.blackPoint, levels.black, 0, MAX_BLACK, 1, `${levels.black}`, (black) => to({ black, white: Math.max(black + 1, levels.white) }))}
      {row(COPY.whitePoint, levels.white, 1, MAX_WHITE, 1, `${levels.white}`, (white) => to({ white, black: Math.min(white - 1, levels.black) }))}
      {/* Evenly spread to the eye: as far from ½ to 1 as from 1 to 2. */}
      {row(COPY.gamma, Math.log10(levels.gamma), Math.log10(MIN_GAMMA), Math.log10(MAX_GAMMA), 0.01, levels.gamma.toFixed(2), (v) => to({ gamma: Math.abs(v) < 0.005 ? 1 : 10 ** v }))}
      {mode ? (
        <>
          <div className="pill wide" role="group" aria-label={COPY.levels}>
            <button type="button" className="small" title={COPY.fitAbout} aria-pressed={mode === "auto"} disabled={!fitted} onClick={() => onAuto?.()}>{COPY.autoLevels}</button>
            <button type="button" className="small" aria-pressed={mode === "raw"} disabled={isPlain(levels) && mode === "raw"} onClick={() => onRaw?.()}>{COPY.rawLevels}</button>
          </div>
          {mode === "manual" && (
            <button type="button" className="small" title={COPY.fitAbout} disabled={!fitted} onClick={() => onAuto?.()}>{COPY.snapToAuto}</button>
          )}
        </>
      ) : (
        <div className="pair">
          <button type="button" className="small" title={COPY.fitAbout} disabled={!fitted} onClick={() => fitted && set(fitted)}>{COPY.fitLevels}</button>
          <button type="button" className="small" disabled={isPlain(levels)} onClick={() => set(undefined)}>{COPY.reset}</button>
        </div>
      )}
      {!fitted && !empty && <p className="about">{COPY.tooBlack}</p>}
    </div>
  );
}
