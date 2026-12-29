import type { PointerEvent as ReactPointerEvent } from "react";

/**
 * A trace image: a photo or sketch shown faintly on the canvas to draw over. Never part of a picture or an
 * export, and kept only while the app is open. The same shape and placing as Pixel Forge's trace image
 * (its ReferenceLayer), so one maps onto the other: `scale` is over fitting the canvas, `x` and `y` are the
 * distance from the canvas's middle in canvas pixels.
 */
export type TraceImage = {
  src: string;
  label: string;
  visible: boolean;
  placement: "behind" | "above";
  opacity: number;
  scale: number;
  x: number;
  y: number;
  /** The picture's own size, read when it was brought in. */
  width: number;
  height: number;
};
export const MIN_TRACE_OPACITY = 0.1, MAX_TRACE_OPACITY = 1, MIN_TRACE_SCALE = 0.2, MAX_TRACE_SCALE = 4;

/** Where the picture sits on a canvas, in canvas pixels. */
export function traceImageRect(canvasW: number, canvasH: number, t: TraceImage) {
  const fit = Math.min(canvasW / t.width, canvasH / t.height);
  const w = t.width * fit * t.scale, h = t.height * fit * t.scale;
  return { x: (canvasW - w) / 2 + t.x, y: (canvasH - h) / 2 + t.y, w, h };
}

/** Reads a picture file as a trace image, fitted to the canvas and half see-through. */
export function readTraceImage(file: File): Promise<TraceImage | undefined> {
  return new Promise((done) => {
    const reader = new FileReader();
    reader.onerror = () => done(undefined);
    reader.onload = () => {
      const src = String(reader.result), img = new Image();
      img.onerror = () => done(undefined);
      img.onload = () => done(img.naturalWidth && img.naturalHeight ? { src, label: file.name, visible: true, placement: "behind", opacity: 0.5, scale: 1, x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight } : undefined);
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/** The picture in the canvas's box. */
export function TraceStageImage({ trace, width, height }: { trace: TraceImage; width: number; height: number }) {
  const r = traceImageRect(width, height, trace);
  return <img className={`trace ${trace.placement}`} src={trace.src} alt="" draggable={false} style={{ left: `${(r.x / width) * 100}%`, top: `${(r.y / height) * 100}%`, width: `${(r.w / width) * 100}%`, height: `${(r.h / height) * 100}%`, opacity: trace.opacity }} />;
}

/** Over the canvas while the picture is being placed: a drag moves it, and nothing is painted. */
export function TraceMover({ trace, width, change }: { trace: TraceImage; width: number; change: (patch: Partial<TraceImage>) => void }) {
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const k = width / e.currentTarget.getBoundingClientRect().width;
    change({ x: trace.x + e.movementX * k, y: trace.y + e.movementY * k });
  };
  return <div className="tracemove" onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} />;
}
