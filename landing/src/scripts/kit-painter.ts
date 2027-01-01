import {
  levelledRamp,
  rampMaterial,
  rampOf,
  spotsOf,
  stripOf,
  untuned,
  withShadeAt,
  type Levels,
  type Palette,
} from './kit-painter-tuning.js';

type Picks = Record<string, string | null>;
interface DrawnSheet {
  file: string;
  opacity: number;
  /** The mask it shows only inside, and the one it is hidden inside. */
  clip?: string;
  exclude?: string;
  blend?: GlobalCompositeOperation;
  by?: string;
  ramps?: Record<string, number>;
  ramp?: number;
  /** Its own levels, already in its ramps. */
  levels?: Levels;
}
interface Look {
  picks: Picks;
  colours: Record<string, string>;
}
interface Data {
  side: number;
  boxes: Record<string, [x: number, y: number, width: number, height: number]>;
  start: Look;
  cast: Look[];
  shared: string;
  choices: { id: string; only?: string; colours: { id: string }[] }[];
  features: { id: string; options: (string | null)[] }[];
  masks: Record<string, { part: string; first: string; files: Record<string, string> }>;
  ramps: string[];
  palette: Palette;
  layers: { id: string; part: string; needs?: string; sheets: Record<string, DrawnSheet> }[];
}
/** A drawing in colour, and where it goes. */
interface Coloured {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
}

const FOLDER = '../assets/kit-painter/demo';
const kits = import.meta.glob<Data>('../assets/kit-painter/demo/*/demo.json', {
  import: 'default',
});
const urls = import.meta.glob<string>('../assets/kit-painter/demo/*/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});
const GREY = Uint8Array.from({ length: 768 }, (_, i) => Math.floor(i / 3));
/** Coloured drawings kept ready. The oldest goes first, so that a tablet doesn't run out of memory. */
const KEPT = 90;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const oneOf = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width, height });

/** A kit, ready to show characters from. */
async function openKit(theme: string) {
  const data = await kits[`${FOLDER}/${theme}/demo.json`]!();
  const ramps = data.ramps.map((text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));

  const drawings = new Map<string, Promise<ImageData>>();
  /** A drawing's pixels, fetched the first time it is worn. */
  const drawing = (file: string) => {
    let pixels = drawings.get(file);
    if (!pixels) {
      pixels = (async () => {
        const image = new Image();
        image.src = urls[`${FOLDER}/${theme}/${file}.webp`]!;
        await image.decode();
        const { width, height } = image;
        const context = canvasOf(width, height).getContext('2d', { willReadFrequently: true })!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height);
      })();
      drawings.set(file, pixels);
      pixels.catch(() => drawings.delete(file));
    }
    return pixels;
  };

  const ready = new Map<string, Promise<Coloured>>();
  /** A drawing with each grey looked up in a ramp, cut by the masks it has. */
  const colour = (
    file: string,
    ramp: number | 'grey' | Uint8Array | undefined,
    clip?: string,
    exclude?: string
  ) => {
    // One being tuned changes all the time: not kept.
    const passing = ramp instanceof Uint8Array;
    const key = `${file} ${ramp} ${clip} ${exclude}`;
    let made = passing ? undefined : ready.get(key);
    ready.delete(key);
    made ??= (async () => {
      const from = await drawing(file);
      const [x, y] = data.boxes[file]!;
      const picture = new ImageData(new Uint8ClampedArray(from.data), from.width, from.height);
      const d = picture.data;
      const table =
        ramp === undefined
          ? undefined
          : passing
            ? ramp
            : ramp === 'grey'
              ? GREY
              : ramps[ramp as number]!;
      if (table)
        for (let i = 0; i < d.length; i += 4) {
          const at = d[i]! * 3;
          d[i] = table[at]!;
          d[i + 1] = table[at + 1]!;
          d[i + 2] = table[at + 2]!;
        }
      for (const mask of [clip, exclude]) {
        if (!mask) continue;
        const hole = await drawing(mask);
        const [left, top] = data.boxes[mask]!;
        for (let i = 3; i < d.length; i += 4) {
          const at = (i - 3) / 4;
          const hx = (at % from.width) + x - left;
          const hy = Math.floor(at / from.width) + y - top;
          const inside = hx >= 0 && hy >= 0 && hx < hole.width && hy < hole.height;
          const held = inside ? hole.data[(hy * hole.width + hx) * 4 + 3]! / 255 : 0;
          d[i] = d[i]! * (mask === clip ? held : 1 - held);
        }
      }
      const canvas = canvasOf(from.width, from.height);
      canvas.getContext('2d')!.putImageData(picture, 0, 0);
      return { canvas, x, y };
    })();
    if (passing) return made;
    ready.set(key, made);
    made.catch(() => ready.delete(key));
    if (ready.size > KEPT) ready.delete(ready.keys().next().value!);
    return made;
  };

  const turns = new WeakMap<HTMLCanvasElement, number>();
  /**
   * Shows a character on a canvas: the last one asked for, however the pictures arrive.
   * `grey`: a feature shown as it is painted. `through`: another ramp for a drawing.
   */
  const show = async (
    canvas: HTMLCanvasElement,
    { picks, colours }: Look,
    {
      grey,
      through,
    }: {
      grey?: string | undefined;
      through?: (sheet: DrawnSheet) => Uint8Array | undefined;
    } = {}
  ) => {
    const turn = (turns.get(canvas) ?? 0) + 1;
    turns.set(canvas, turn);
    try {
      const maskFile = (id?: string) =>
        id && data.masks[id]!.files[picks[data.masks[id]!.part] ?? data.masks[id]!.first];
      const sheets = await Promise.all(
        data.layers.flatMap(({ part, needs, sheets }) => {
          const s = sheets[''] ?? sheets[picks[part] ?? ''];
          if (!s || (needs && !picks[needs])) return [];
          // One without a ramp keeps the colours it was painted in.
          const own = s.by ? s.ramps![colours[s.by]!] : s.ramp;
          const ramp = part === grey && own !== undefined ? 'grey' : (through?.(s) ?? own);
          return colour(s.file, ramp, maskFile(s.clip), maskFile(s.exclude)).then((c) => ({
            ...c,
            opacity: s.opacity,
            blend: s.blend,
          }));
        })
      );
      if (turns.get(canvas) !== turn) return;
      const context = canvas.getContext('2d')!;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.scale(canvas.width / data.side, canvas.height / data.side);
      for (const { canvas: sheet, x, y, opacity, blend } of sheets) {
        context.globalCompositeOperation = blend ?? 'source-over';
        context.globalAlpha = opacity;
        context.drawImage(sheet, x, y);
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
      canvas.hidden = false;
    } catch {
      // A picture didn't load: what is on screen stays.
    }
  };
  return { data, drawing, show };
}
type Kit = Awaited<ReturnType<typeof openKit>>;

/** Once, when a section is about to be seen. */
const near = (root: Element) =>
  new Promise<void>((done) => {
    new IntersectionObserver(
      (seen, watcher) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        watcher.disconnect();
        done();
      },
      { rootMargin: '600px' }
    ).observe(root);
  });

const picked = (form: HTMLElement, name: string) =>
  form.querySelector<HTMLInputElement>(`[name="${name}"]:checked`)!;
/** Shows the options of the feature that is picked. */
const openOptions = (form: HTMLElement, feature: string) =>
  form.querySelectorAll<HTMLElement>('[data-options]').forEach((box) => {
    box.hidden = box.dataset['options'] !== feature;
  });
/** Everyone as they are, but wearing the same one of a feature. */
const sharing = (cast: readonly Look[], feature: string, option: string): Look[] =>
  cast.map((who) => ({ ...who, picks: { ...who.picks, [feature]: option } }));

/** The first screen: one drawing on everyone, grey as it is painted and then in colour. */
async function mountCast(form: HTMLFormElement, { data, show }: Kit) {
  const canvases = [...form.querySelectorAll('canvas')];
  const next = canvases.map((c) => canvasOf(c.width, c.height));
  const word = form.querySelector('[data-word]')!;
  let turn = 0;
  const update = async () => {
    const mine = ++turn;
    const share = picked(form, 'share');
    openOptions(form, share.value);
    word.textContent = share.dataset['says']!;
    form.style.setProperty('--size', share.dataset['size']!);
    const cast = sharing(data.cast, share.value, picked(form, share.value).value);
    // A coat would hide what is on the shoulders.
    if (share.value === 'bodytattoos') for (const who of cast) who.picks['clothes'] = null;
    if (calm.matches) {
      await Promise.all(canvases.map((c, i) => show(c, cast[i]!)));
      return;
    }
    // The colours are made while the grey is looked at, so that nobody waits for them.
    for (const c of next) c.hidden = true;
    await Promise.all([
      Promise.all(canvases.map((c, i) => show(c, cast[i]!, { grey: share.value }))).then(() =>
        wait(260)
      ),
      Promise.all(next.map((c, i) => show(c, cast[i]!))),
    ]);
    for (const [i, canvas] of canvases.entries()) {
      if (mine !== turn) return;
      if (!next[i]!.hidden) {
        const context = canvas.getContext('2d')!;
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(next[i]!, 0, 0);
      }
      await wait(35);
    }
  };
  form.addEventListener('change', () => void update());
  form.reset();
  form.inert = false;
  await update();
}

/** The hair's ramp, tuned as in the app: each shade is a line, dragged along the strip. */
async function mountLookup(form: HTMLFormElement, { data, drawing, show }: Kit) {
  const painted = form.querySelector<HTMLCanvasElement>('[data-grey]')!;
  const worn = form.querySelector<HTMLCanvasElement>('[data-worn]')!;
  const strip = form.querySelector<HTMLCanvasElement>('[data-ramp]')!;
  const reset = form.querySelector<HTMLButtonElement>('[data-reset]')!;
  const lines = [...form.querySelectorAll<HTMLButtonElement>('[data-shade]')];
  const track = form.querySelector<HTMLElement>('.ramp')!;
  const { side } = data;
  form.reset();
  form.inert = false;
  await near(form);

  const layers = data.layers.filter((l) => l.part === 'hair');
  const sheets = layers.flatMap((l) => l.sheets[data.start.picks['hair']!] ?? []);
  // The hair flattened to one layer of greys: how grey and how solid it is at each pixel.
  const flat = canvasOf(side, side).getContext('2d', { willReadFrequently: true })!;
  for (const s of sheets) {
    const pixels = await drawing(s.file);
    const [x, y] = data.boxes[s.file]!;
    const one = canvasOf(pixels.width, pixels.height);
    one.getContext('2d')!.putImageData(pixels, 0, 0);
    flat.drawImage(one, x, y);
  }
  const hair = flat.getImageData(0, 0, side, side).data;
  const inked: number[] = [];
  for (let i = 0; i < hair.length; i += 4) if (hair[i + 3]) inked.push(i);
  const bare = canvasOf(side, side);

  let palette = data.palette;
  const colourOf = () => picked(form, 'colour').value;
  const hexOf = (id: string) => palette.colours!.find((c) => c.id === id)!.colour;
  const threeOf = (ramp: Uint8Array) => ramp.filter((_, i) => i % 4 !== 3);

  const lay = canvasOf(side, side);
  const draw = async () => {
    const id = colourOf();
    const full = rampOf(palette, hexOf(id), id);
    const ramp = threeOf(full);
    // Eyebrows take the hair's colour too.
    await show(
      bare,
      {
        picks: { ...data.start.picks, hair: null },
        colours: { ...data.start.colours, hair: id },
      },
      { through: (s) => (s.by === 'hair' ? threeOf(levelledRamp(full, s.levels)) : undefined) }
    );
    for (const [canvas, table] of [
      [painted, GREY],
      [worn, ramp],
    ] as const) {
      const context = lay.getContext('2d')!;
      const picture = context.createImageData(side, side);
      const d = picture.data;
      for (const i of inked) {
        const g = hair[i]! * 3;
        d[i] = table[g]!;
        d[i + 1] = table[g + 1]!;
        d[i + 2] = table[g + 2]!;
        d[i + 3] = hair[i + 3]!;
      }
      context.putImageData(picture, 0, 0);
      const out = canvas.getContext('2d')!;
      out.clearRect(0, 0, side, side);
      if (canvas === worn) out.drawImage(bare, 0, 0);
      out.drawImage(lay, 0, 0);
    }
  };
  let waiting = false;
  const soon = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      void draw();
    });
  };
  /** The strip, and each line where its shade is now, with the colour it has there. */
  const place = () => {
    const id = colourOf();
    const strip4 = stripOf(palette, hexOf(id), id);
    const ramp = rampOf(palette, hexOf(id), id);
    const context = strip.getContext('2d')!;
    context.putImageData(new ImageData(new Uint8ClampedArray(strip4), 256, 1), 0, 0);
    const spots = spotsOf(rampMaterial(palette, id), id);
    for (const [i, line] of lines.entries()) {
      const at = Math.round(palette.shades[i]!.at * 255) * 4;
      line.style.setProperty('--at', String(spots[i]));
      line.style.setProperty('--now', `rgb(${ramp[at]} ${ramp[at + 1]} ${ramp[at + 2]})`);
      line.setAttribute('aria-valuenow', String(Math.round(spots[i]! * 100)));
    }
    reset.disabled = untuned(palette, id) === palette;
    // A name that would lie over another goes a row down; none sticks out at the ends.
    const wide = track.clientWidth;
    const ends: number[] = [];
    for (const [i, line] of lines.entries()) {
      const name = line.firstElementChild as HTMLElement;
      const x = spots[i]! * wide;
      const half = name.offsetWidth / 2;
      const left = Math.min(wide - 8 - half * 2, Math.max(8, x - half));
      let row = 0;
      while (ends[row] !== undefined && ends[row]! + 12 > left) row++;
      ends[row] = left + half * 2;
      name.style.setProperty('--shift', `${left - (x - half)}px`);
      name.style.setProperty('--row', String(row));
    }
    form.style.setProperty('--rows', String(ends.length));
  };
  const move = (line: HTMLElement, at: number) => {
    palette = withShadeAt(palette, colourOf(), line.dataset['shade']!, at);
    place();
    soon();
  };
  for (const line of lines) {
    // Each finger holds its own line.
    let off = 0;
    const along = (x: number) => {
      const box = track.getBoundingClientRect();
      return (x - box.left) / box.width;
    };
    line.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      line.setPointerCapture(event.pointerId);
      off = Number(line.style.getPropertyValue('--at')) - along(event.clientX);
    });
    line.addEventListener('pointermove', (event) => {
      if (line.hasPointerCapture(event.pointerId)) move(line, along(event.clientX) + off);
    });
    line.addEventListener('keydown', (event) => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
      if (!by) return;
      event.preventDefault();
      const at = Number(line.style.getPropertyValue('--at'));
      move(line, at + (by * (event.shiftKey ? 10 : 1)) / 100);
    });
  }
  form.addEventListener('change', () => {
    place();
    soon();
  });
  reset.addEventListener('click', () => {
    palette = untuned(palette, colourOf());
    place();
    soon();
  });
  new ResizeObserver(place).observe(track);
  place();
  await draw();
}

/** Random leaves these on. Anything else that can be left off mostly is. */
const ALWAYS = new Set(['hair', 'clothes']);

/** A character builder, with the choice the app gives over what can be left off. */
async function mountBuilder(form: HTMLFormElement, { data, show }: Kit) {
  const canvas = form.querySelector('canvas')!;
  const total = form.querySelector('[data-count]')!;
  const look = structuredClone(data.start);
  const input = (name: string, value: string) =>
    form.querySelector<HTMLInputElement>(`[name="${name}"][value="${value}"]`)!;
  const allowed = (id: string) =>
    form.querySelector<HTMLInputElement>(`[data-allow="${id}"]`)!.checked;
  const drawn = (id: string) =>
    data.features.find((f) => f.id === id)!.options.filter((o) => o !== null);
  const update = () => {
    openOptions(form, picked(form, 'feature').value);
    for (const { id, only } of data.choices)
      if (only)
        input(`${id}-colour`, look.colours[id]!).closest('fieldset')!.hidden =
          picked(form, 'feature').value !== only;
    let count = 1;
    for (const { id } of data.features) {
      const none = allowed(id);
      input(id, '').closest('label')!.hidden = !none;
      if (!none) look.picks[id] ??= drawn(id)[0]!;
      input(id, look.picks[id] ?? '').checked = true;
      count *= drawn(id).length + Number(none);
    }
    for (const { id } of data.choices) input(`${id}-colour`, look.colours[id]!).checked = true;
    total.textContent = count.toLocaleString('en');
    void show(canvas, look);
  };
  form.addEventListener('change', (event) => {
    const { name, value } = event.target as HTMLInputElement;
    if (name in look.picks) look.picks[name] = value || null;
    else if (name.endsWith('-colour')) look.colours[name.replace('-colour', '')] = value;
    update();
  });
  form.querySelector('[data-random]')!.addEventListener('click', () => {
    for (const { id } of data.features)
      look.picks[id] =
        !ALWAYS.has(id) && allowed(id) && Math.random() < 0.65 ? null : oneOf(drawn(id));
    for (const { id, colours } of data.choices) look.colours[id] = oneOf(colours).id;
    update();
  });
  form.reset();
  form.inert = false;
  await near(form);
  update();
}

function mountSignup(form: HTMLFormElement) {
  const status = form.querySelector<HTMLElement>('[role=status]')!;
  const button = form.querySelector('button')!;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const action = form.getAttribute('action');
    if (!action) {
      status.textContent = 'Not connected yet.';
      return;
    }
    button.disabled = true;
    status.textContent = '';
    try {
      const response = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams([...new FormData(form)].map(([k, v]) => [k, String(v)])),
      });
      if (response.status === 429) throw new Error('Too many tries. Please wait a minute.');
      const answer = (await response.json()) as { success?: boolean };
      if (!response.ok || !answer.success) throw new Error("That didn't work. Please try again.");
      form.reset();
      status.textContent = "Thanks, you're on the list.";
    } catch (error) {
      status.textContent =
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : "That didn't work. Please try again.";
    } finally {
      button.disabled = false;
    }
  });
}

const mount = (selector: string, fn: (root: HTMLFormElement, kit: Kit) => unknown, kit: Kit) => {
  const root = document.querySelector<HTMLFormElement>(selector);
  if (root) fn(root, kit);
};
const signup = document.querySelector<HTMLFormElement>('[data-signup]');
if (signup) mountSignup(signup);
void openKit(document.querySelector<HTMLElement>('[data-kit]')!.dataset['kit']!).then((kit) => {
  mount('[data-cast]', mountCast, kit);
  mount('[data-lookup]', mountLookup, kit);
  mount('[data-builder]', mountBuilder, kit);
});
