import { CloseButton } from "./CloseButton";
import type { RefObject } from "react";
import { Beside } from "./Beside";
import type { HistoryEntry } from "./paint/painting";
import { COPY } from "./copy";

/** The list of steps, the same in Draw and in a window: tap one to go back or on to it. */
export function History({ button, below, entries, start, jump, close }: {
  button: RefObject<HTMLElement | null>;
  /** Under its button, not beside it. */
  below?: boolean;
  entries: HistoryEntry[];
  /** What the moment before the first step is called. */
  start: string;
  /** To so many steps from the beginning. */
  jump: (index: number) => void;
  close: () => void;
}) {
  const on = entries.filter((e) => !e.undone).at(-1)?.index;
  return (
    <Beside button={button} below={below} label={COPY.history}>
      <div className="heading"><span>{COPY.history}</span><CloseButton onClick={close} /></div>
      {!entries.length ? <p className="about">{COPY.historyEmpty}</p> : (
        <div className="historylist" role="listbox" aria-label={COPY.history}>
          <button type="button" className={`historyopt${on === undefined ? " on" : ""}`} onClick={() => jump(entries[0]!.index - 1)}><span>{start}</span></button>
          {entries.map((e) => (
            <button key={e.index} type="button" className={`historyopt${on === e.index ? " on" : ""}${e.undone ? " undone" : ""}`} onClick={() => jump(e.index)}><span>{e.label}</span></button>
          ))}
        </div>
      )}
    </Beside>
  );
}
