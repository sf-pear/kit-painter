/**
 * The drawing guide: where a face's features sit, as lines over the canvas. Only something to look at while
 * drawing: never part of a picture or an export. Kept with the kit, so every option is drawn to the same guide.
 * No screens or React in here.
 */
export type GuideStyle = "realistic" | "stylised" | "anime" | "chibi";
export const GUIDE_LINES = ["hairline", "brows", "eyes", "nose", "mouth"] as const;
export type GuideLine = (typeof GUIDE_LINES)[number];
/**
 * `top`, `chin` and `cx` are parts of the canvas (0–1): where the head sits. `width` is the head's width over its
 * height; `lines` are parts of the head (0 its top, 1 the chin). All of them absent: the style's own.
 */
export type Guide = { on: boolean; style: GuideStyle; top?: number | undefined; chin?: number | undefined; cx?: number | undefined; width?: number | undefined; /** How full the jaw is: 0 a point, 1 almost square. */ jaw?: number | undefined; /** The shoulders, in heads from the top. */ shoulders?: number | undefined; lines?: Partial<Record<GuideLine, number>> | undefined; /** The preset of your own it came from, if any. */ preset?: string | undefined; /** Its lines have been moved since the style or preset was picked. */ changed?: boolean | undefined };
/** A guide of your own, kept in this browser to use in any kit. `shape`: the kind of canvas it was made on (its head is placed the same only on that kind). */
export type GuidePreset = { id: string; name: string; shape: number; guide: Omit<Guide, "on" | "preset" | "changed"> };
/** 0 a bust (about square), 1 a half body, 2 a whole body. */
export const shapeOf = (width: number, height: number) => (height / width >= 1.4 ? 2 : height / width >= 1.2 ? 1 : 0);

type Style = {
  /** How many heads tall the whole figure is. */
  heads: number;
  width: number;
  /** An eye's middle, from the head's middle, as a part of the head's width. */
  eyeGap: number;
  /** The shoulders, in heads from the top. */
  shoulders: number;
  /** The head's height as a part of the canvas: on a bust, on a half body (a whole body goes by `heads`). */
  head: readonly [number, number];
  /** Where the top of the head sits on a bust, when not the usual place. */
  bustTop?: number;
  lines: Record<GuideLine, number>;
};
/**
 * Realistic is Loomis's head: eyes halfway down, the face in thirds from the hairline to the chin. Stylised was
 * measured from the witch faces kit (semi-realistic, Disney-like: lower eyes, a narrower head, a shorter lower
 * face). Anime and Chibi follow what the published guides agree on: anime eyes a little under halfway, the nose
 * halfway from the eyes to the chin and the mouth a little under that, 6½–7 heads tall; chibi eyes about a
 * third up from the chin on a head as wide as it is tall, 2–3 heads tall.
 */
export const GUIDE_STYLES: Record<GuideStyle, Style> = {
  stylised: { heads: 7, width: 0.6, eyeGap: 0.235, shoulders: 1.3, head: [0.578, 0.3], bustTop: 0.137, lines: { hairline: 0.14, brows: 0.47, eyes: 0.545, nose: 0.755, mouth: 0.84 } },
  realistic: { heads: 7.5, width: 0.72, eyeGap: 0.2, shoulders: 1.38, head: [0.54, 0.28], lines: { hairline: 0.16, brows: 0.42, eyes: 0.5, nose: 0.71, mouth: 0.81 } },
  anime: { heads: 6.5, width: 0.8, eyeGap: 0.22, shoulders: 1.3, head: [0.56, 0.32], lines: { hairline: 0.17, brows: 0.47, eyes: 0.57, nose: 0.78, mouth: 0.87 } },
  chibi: { heads: 3, width: 0.98, eyeGap: 0.24, shoulders: 1.12, head: [0.62, 0.44], lines: { hairline: 0.2, brows: 0.53, eyes: 0.65, nose: 0.79, mouth: 0.86 } },
};
/** The jaw of a plain oval. */
export const JAW = 0.5;
/** The head is widest this far down. */
const WIDEST = 0.42;
/** How far the chin's curve reaches out sideways, for a jaw: 0.5523 makes an oval. */
const chinArm = (jaw: number) => jaw * 1.1046;
/** Where the outline passes halfway round the jaw: how far out (parts of half the head's width), how far down the head. */
export const jawSpot = (jaw: number) => ({ out: (4 + 3 * chinArm(jaw)) / 8, down: WIDEST + (1 - WIDEST) * 0.7071 });
/** The jaw whose outline passes that far out. */
export const jawAt = (out: number) => Math.min(1, Math.max(0, (out * 8 - 4) / 3 / 1.1046));
/** The head's outline as an SVG path, in a box 1 wide and 1 high. */
export function headPath(jaw: number): string {
  const n = (v: number) => +v.toFixed(4), arm = 0.5523 / 2, up = WIDEST * (1 - 0.5523), low = WIDEST + (1 - WIDEST) * 0.5523, chin = chinArm(jaw) / 2;
  return `M0 ${WIDEST}C0 ${n(up)} ${n(0.5 - arm)} 0 .5 0S1 ${n(up)} 1 ${WIDEST}C1 ${n(low)} ${n(0.5 + chin)} 1 .5 1S0 ${n(low)} 0 ${WIDEST}Z`;
}

export const readGuide = (v: unknown): Guide | undefined => {
  if (!v || typeof v !== "object") return undefined;
  const g = v as Guide;
  return g.style in GUIDE_STYLES ? { ...g, on: !!g.on } : undefined;
};

/** The guide worked out for a canvas: every place as a part of the canvas (x of its width, y of its height). */
export type Placed = {
  top: number; chin: number; cx: number;
  /** Half the head's width. */
  half: number;
  lines: { id: GuideLine; y: number }[];
  shoulders: number;
  jaw: number;
  /** The eyes' middles. */
  eyes: [number, number];
  /** Where each further head of the figure's height ends, with its count (2, 3…), and the feet. */
  heads: { n: number; y: number }[];
  feet: number | undefined;
};
export function placeGuide(g: Guide, width: number, height: number): Placed {
  const s = GUIDE_STYLES[g.style];
  const shape = shapeOf(width, height);
  const top = g.top ?? (shape === 0 && s.bustTop !== undefined ? s.bustTop : [0.18, 0.08, 0.04][shape]!);
  const chin = g.chin ?? top + (shape === 2 ? 0.93 / s.heads : s.head[shape]!);
  const head = chin - top, cx = g.cx ?? 0.5;
  const half = ((g.width ?? s.width) * head * height) / width / 2;
  const heads: Placed["heads"] = [];
  for (let n = 2; n < s.heads && top + n * head < 1; n++) heads.push({ n, y: top + n * head });
  const feet = top + s.heads * head;
  return {
    top, chin, cx, half,
    lines: GUIDE_LINES.map((id) => ({ id, y: top + (g.lines?.[id] ?? s.lines[id]) * head })),
    shoulders: top + (g.shoulders ?? s.shoulders) * head,
    jaw: g.jaw ?? JAW,
    eyes: [cx - s.eyeGap * 2 * half, cx + s.eyeGap * 2 * half],
    heads,
    feet: feet <= 1 ? feet : undefined,
  };
}
