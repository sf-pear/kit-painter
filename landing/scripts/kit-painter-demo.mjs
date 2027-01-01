/* global process, Buffer, console, ImageData */
/*
 * Makes the Kit Painter page's demos from kits, with the app's own colour code: one for each theme below.
 * Run it again when a kit changes: node scripts/kit-painter-demo.mjs [path to kit-painter]
 * The page shows a switch between themes once there is more than one, in this order.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const app = resolve(process.argv[2] ?? '..');
/** The kit's own size: there is nothing sharper to show. */
const SIDE = 768;
/**
 * `kit`: an exported kit, from the app's folder. `colours`: the palettes a visitor can pick from, by id, and the
 * page's words for them. `mixed`: the features that are mixed, in the page's order; the rest stays as the kit's
 * character wears it. `share`: the first theme's three characters in the picture for shared links.
 */
const THEMES = [
  {
    id: 'fantasy',
    name: 'Fantasy RPG',
    kit: 'public/kits/sample.kit.json',
    colours: {
      skin: 'Skin colour',
      hair: 'Hair colour',
      eyes: 'Eye colour',
      headwear: 'Headwear colour',
      lipstick: 'Lipstick colour',
      'eye-makeup': 'Eye makeup colour',
      blush: 'Blush colour',
    },
    // Palettes that belong to one feature, and are only shown with it.
    own: { headwear: 'headwear', lipstick: 'lipstick', 'eye-makeup': 'eyemakeup', blush: 'blush' },
    mixed: [
      'hair',
      'headwear',
      'tattoos',
      'bodytattoos',
      'accessories',
      'beard',
      'face',
      'eyes',
      'brows',
      'nose',
      'mouth',
      'lipstick',
      'eyemakeup',
      'blush',
      'ears',
      'clothes',
    ],
    // How strongly makeup shows, which each character in the app sets for itself.
    fades: { eyemakeup: 0.85, blush: 0.6, 'mouth-lipstick': 0.9 },
  },
];

const { createServer } = await import(
  pathToFileURL(createRequire(`${app}/package.json`).resolve('vite')).href
);
const server = await createServer({
  root: app,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});

/** The app's own code for tuning a ramp, as one file the page can load. */
async function takeTuning() {
  const { rolldown } = await import(
    pathToFileURL(createRequire(`${app}/package.json`).resolve('rolldown')).href
  );
  const entry = 'kit-painter-tuning';
  const bundle = await rolldown({
    input: entry,
    cwd: app,
    plugins: [
      {
        name: 'entry',
        resolveId: (id) => (id === entry ? id : null),
        load: (id) =>
          id === entry
            ? `export { rampOf, rampMaterial, spotsOf, stripOf } from ${JSON.stringify(`${app}/src/paint/ramp.ts`)};
               export { withShadeAt, untuned } from ${JSON.stringify(`${app}/src/paint/tuning.ts`)};
               export { levelledRamp } from ${JSON.stringify(`${app}/src/paint/levels.ts`)};`
            : null,
      },
    ],
    treeshake: {
      manualPureFunctions: ['shades', 'shift', 'fixed', 'coloursOf', 'seedRamp', 'templates'],
    },
  });
  await bundle.write({
    file: resolve('src/scripts/kit-painter-tuning.js'),
    format: 'es',
    banner:
      '/* eslint-disable */\n// Kit Painter’s own code, made by scripts/kit-painter-demo.mjs. Change it in the app.',
  });
  await bundle.close();
}

/** A picture's pixels, from the data URL a kit keeps it in. */
const pixelsOf = (url, side) =>
  sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
    .resize(side)
    .ensureAlpha()
    .raw()
    .toBuffer();

/** The box round everything that can be seen in a square picture. */
function boundsOf(pixels, side, least = 1) {
  const box = { left: side, top: side, right: -1, bottom: -1 };
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < least) continue;
    const at = (i - 3) / 4;
    const x = at % side;
    const y = Math.floor(at / side);
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  }
  if (box.right < 0) return { left: 0, top: 0, width: 1, height: 1 };
  return {
    left: box.left,
    top: box.top,
    width: box.right - box.left + 1,
    height: box.bottom - box.top + 1,
  };
}

/** How much the app's own exports hold for a kit: the pictures that go in, and those that come out. */
async function exported(doc, pictures) {
  const side = 256;
  const load = (file) => server.ssrLoadModule(`/src/${file}`);
  const [images, game] = await Promise.all(['export-images.ts', 'export.ts'].map(load));
  globalThis.ImageData ??= class {
    constructor(data, width, height) {
      if (typeof data === 'number')
        [data, width, height] = [new Uint8ClampedArray(data * width * 4), data, width];
      Object.assign(this, { data, width, height: height ?? data.length / 4 / width });
    }
  };
  const greys = new Map(
    await Promise.all(
      Object.entries(pictures).map(async ([key, url]) => [key, await pixelsOf(url, side)])
    )
  );
  const painting = {
    w: side,
    h: side,
    has: (key) => greys.has(key),
    layer: (key) => ({
      bounds: () => (greys.get(key).some((v, i) => i % 4 === 3 && v > 0) ? {} : undefined),
      snapshot: () => new ImageData(new Uint8ClampedArray(greys.get(key)), side, side),
    }),
  };
  const plan = images.planRenpy(doc, painting);
  const { ramps } = game.rampsFor(doc);
  return {
    painted: greys.size,
    ramps: ramps.size,
    out: plan.pictures.size,
  };
}

/** The mouth's lipstick as a feature of its own, so that the page can offer it with or without. */
function splitLipstick(doc) {
  const mouth = doc.parts.find((p) => p.id === 'mouth');
  const layer = mouth?.layers.find((l) => l.id === 'mouth-lipstick');
  if (!layer) return;
  doc.lipstick = { layer: layer.id, on: 'mouth' };
}

/** Puts drawings on top of each other, as the app does. */
function painter(blended) {
  return (sheets, length) => {
    const out = new Uint8ClampedArray(length);
    for (let i = 0; i < length; i += 4) {
      const under = [0, 0, 0];
      let a = 0;
      for (const { pixels, ramp, opacity, clip, exclude, blend = 'normal' } of sheets) {
        let top = (pixels[i + 3] / 255) * opacity;
        if (clip) top *= clip[i + 3] / 255;
        if (exclude) top *= 1 - exclude[i + 3] / 255;
        if (top === 0) continue;
        const all = top + a * (1 - top);
        for (let n = 0; n < 3; n++) {
          const own = (ramp ? ramp[pixels[i] * 3 + n] : pixels[i + n]) / 255;
          const mixed =
            blend === 'normal' ? own : (1 - a) * own + a * blended(blend, under[n], own);
          under[n] = (mixed * top + under[n] * a * (1 - top)) / all;
        }
        a = all;
      }
      for (let n = 0; n < 3; n++) out[i + n] = under[n] * 255;
      out[i + 3] = a * 255;
    }
    return out;
  };
}

async function make(theme, order) {
  const { colours: COLOURS, mixed: MIXED } = theme;
  const out = resolve(`src/assets/kit-painter/demo/${theme.id}`);
  for (const folder of ['parts', 'people']) mkdirSync(`${out}/${folder}`, { recursive: true });
  const kit = await server.ssrLoadModule('/src/kit.ts');
  const text = readFileSync(resolve(app, theme.kit), 'utf8');
  const { doc } = kit.readKitFile(text);
  const { pictures } = JSON.parse(text);
  const { shadeName } = await server.ssrLoadModule('/src/copy.ts');
  const { blended } = await server.ssrLoadModule('/src/paint/blend.ts');
  splitLipstick(doc);
  const worn = { ...doc.character, fades: theme.fades };
  const palettes = Object.keys(COLOURS).map((id) => doc.palettes.find((p) => p.id === id));

  const stackFor = (picks, palette, colour) => {
    const from = new Set(palette?.colours.map((c) => c.id));
    const colours = Object.fromEntries(
      Object.entries(worn.colours).map(([key, id]) => [key, from.has(id) ? colour : id])
    );
    const character = { ...worn, colours, picks: { ...worn.picks, ...picks } };
    return kit.stackOf(doc, character, kit.skinOf(doc, character)).filter((l) => l.opacity > 0);
  };
  const ramps = [];
  const rampIndex = (rgba) => {
    const text64 = Buffer.from(rgba.filter((_, i) => i % 4 !== 3)).toString('base64');
    const at = ramps.indexOf(text64);
    return at < 0 ? ramps.push(text64) - 1 : at;
  };
  const files = new Map();
  const fileOf = (id) => {
    if (!files.has(id)) files.set(id, id.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
    return files.get(id);
  };

  const paint = painter(blended);
  const lipstick = {
    id: 'lipstick',
    name: 'Lipstick',
    canBeEmpty: true,
    options: [{ id: 'lipstick', name: 'Lipstick' }],
  };
  const parts = MIXED.map((id) =>
    id === 'lipstick' && doc.lipstick ? lipstick : doc.parts.find((p) => p.id === id)
  );
  const layerPart = (id) => doc.parts.find((p) => p.layers.some((l) => l.id === id));
  /** What cuts other layers to its shape, or keeps them out: its drawings by option. */
  const masks = {};
  const maskOf = (key) => {
    const layer = key.slice(key.indexOf(':') + 1);
    masks[layer] ??= {
      part: layerPart(layer).id,
      // For a feature that isn't mixed.
      first: layerPart(layer).options[0].id,
      files: Object.fromEntries(
        layerPart(layer).options.map((o) => [o.id, fileOf(`${o.id}:${layer}`)])
      ),
    };
    return layer;
  };
  /** Every sheet by layer, then by option: '' for a feature that isn't mixed. */
  const sheets = {};
  const add = (picks, only) => {
    for (const sheet of stackFor(picks)) {
      const layer = sheet.id.slice(sheet.id.indexOf(':') + 1);
      const part = layerPart(layer);
      if (only ? part.id !== only : MIXED.includes(part.id)) continue;
      if (!pictures[sheet.id]) continue;
      if (sheet.snap || sheet.build) throw new Error(`The page's demo can't show ${sheet.id} yet.`);
      const palette = kit.materialOf(
        doc,
        part.layers.find((l) => l.id === layer)
      ).id;
      const by = palettes.find((p) => p.id === palette);
      const colour = sheet.keep
        ? {}
        : by
          ? {
              by: by.id,
              ramps: Object.fromEntries(
                by.colours.map((c) => [
                  c.id,
                  rampIndex(stackFor(picks, by, c.id).find((l) => l.id === sheet.id).ramp),
                ])
              ),
            }
          : { ramp: rampIndex(sheet.ramp) };
      (sheets[layer] ??= {})[only ? sheet.id.slice(0, sheet.id.indexOf(':')) : ''] = {
        file: fileOf(sheet.id),
        opacity: sheet.opacity,
        ...(sheet.blend && sheet.blend !== 'normal' ? { blend: sheet.blend } : {}),
        ...(by && doc.levels?.[sheet.id] ? { levels: doc.levels[sheet.id] } : {}),
        ...(sheet.clip ? { clip: maskOf(sheet.clip) } : {}),
        ...(sheet.exclude ? { exclude: maskOf(sheet.exclude) } : {}),
        ...colour,
      };
    }
  };
  add({});
  for (const p of parts) {
    if (p === lipstick) continue;
    for (const o of p.options) add({ [p.id]: p.many ? [o.id] : o.id }, p.id);
  }

  /** Where each drawing sits on the canvas: only the part with something on it is kept. */
  const boxes = {};
  await Promise.all(
    [...files].map(async ([id, file]) => {
      const image = await pixelsOf(pictures[id], SIDE);
      const box = boundsOf(image, SIDE);
      boxes[file] = [box.left, box.top, box.width, box.height];
      await sharp(image, { raw: { width: SIDE, height: SIDE, channels: 4 } })
        .extract(box)
        .webp({ quality: 86, alphaQuality: 90 })
        .toFile(`${out}/${file}.webp`);
    })
  );

  const start = {
    colours: Object.fromEntries(
      palettes.map((p) => [
        p.id,
        Object.values(worn.colours).find((id) => p.colours.some((c) => c.id === id)) ??
          p.colours[0].id,
      ])
    ),
    picks: Object.fromEntries(parts.map((p) => [p.id, [worn.picks[p.id]].flat()[0] ?? null])),
  };
  const features = parts.map((p) => ({
    id: p.id,
    name: p.name,
    options: [...(p.canBeEmpty || p.many ? [null] : []), ...p.options.map((o) => o.id)],
  }));
  const data = {
    id: theme.id,
    name: theme.name,
    order,
    side: SIDE,
    boxes,
    /** Drawn options that are mixed, and how many characters they make in the colours below. */
    drawings: parts.reduce((n, p) => n + p.options.length, 0),
    shapes: features.reduce((n, f) => n * f.options.length, 1),
    characters:
      features.reduce((n, f) => n * f.options.length, 1) *
      palettes.reduce((n, p) => n * p.colours.length, 1),
    start,
    choices: palettes.map((p) => ({
      id: p.id,
      label: COLOURS[p.id],
      ...(theme.own?.[p.id] ? { only: theme.own[p.id] } : {}),
      colours: p.colours.map(({ id, name, colour }) => ({ id, name, hex: colour })),
      /** Its shades by the app's names, and the value each sits at, 0 to 1. */
      shades: p.colours[0].ramp.shades.map((s) => ({ id: s.id, name: shadeName(s), at: s.at })),
    })),
    /** The palette that can be tuned on the page, as the kit has it. */
    palette: palettes.find((p) => p.id === 'hair'),
    features,
    masks,
    ramps,
    layers: doc.stack
      .filter((id) => sheets[id])
      .map((id) => ({
        id,
        part: layerPart(id).id,
        ...(id === doc.lipstick?.layer ? { needs: 'lipstick' } : {}),
        sheets: sheets[id],
      })),
  };
  // Finished pictures, for before the script runs and for link previews.
  const idOf = new Map([...files].map(([id, file]) => [file, id]));
  const raw = async (file) => new Uint8ClampedArray(await pixelsOf(pictures[idOf.get(file)], SIDE));
  const bytes = ramps.map((r) => new Uint8Array(Buffer.from(r, 'base64')));
  const picture = async ({ picks, colours }) => {
    const list = [];
    const mask = async (id) => id && raw(masks[id].files[picks[masks[id].part] ?? masks[id].first]);
    for (const layer of data.layers) {
      const s = layer.sheets[''] ?? layer.sheets[picks[layer.part]];
      if (!s || (layer.needs && !picks[layer.needs])) continue;
      list.push({
        pixels: await raw(s.file),
        opacity: s.opacity,
        blend: s.blend,
        clip: await mask(s.clip),
        exclude: await mask(s.exclude),
        ramp:
          s.by || s.ramp !== undefined ? bytes[s.by ? s.ramps[colours[s.by]] : s.ramp] : undefined,
      });
    }
    return sharp(Buffer.from(paint(list, SIDE * SIDE * 4)), {
      raw: { width: SIDE, height: SIDE, channels: 4 },
    });
  };
  const colour = (id, n) => palettes.find((p) => p.id === id).colours[n].id;
  const option = (id, n) => features.find((f) => f.id === id).options.at(n);
  const person = (hair, picks, colours) => ({
    picks: { ...start.picks, hair: option('hair', hair), ...picks },
    colours: Object.fromEntries(palettes.map((p, i) => [p.id, colour(p.id, colours[i] ?? 0)])),
  });
  // Each part by itself, in the greys it is painted in. One feature's parts share a frame, so sizes can be compared.
  const THUMB = 192;
  // Except what is worn in different places, such as tattoos: each of those fills its own.
  const alone = new Set(['tattoos', 'bodytattoos']);
  const frames = features.flatMap((f) =>
    alone.has(f.id) ? f.options.filter(Boolean).map((o) => ({ ...f, options: [o] })) : [f]
  );
  for (const f of frames) {
    const own = await Promise.all(
      f.options.filter(Boolean).map(async (id) => {
        const list = [];
        for (const layer of data.layers) {
          const s =
            f.id === 'lipstick'
              ? layer.needs && layer.sheets[start.picks.mouth]
              : layer.part === f.id && !layer.needs && layer.sheets[id];
          if (s) list.push({ pixels: await raw(s.file), opacity: 1 });
        }
        return { id, pixels: paint(list, SIDE * SIDE * 4) };
      })
    );
    const box = { left: SIDE, top: SIDE, right: 0, bottom: 0 };
    for (const { pixels } of own)
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 6) continue;
        const x = ((i - 3) / 4) % SIDE;
        const y = Math.floor((i - 3) / 4 / SIDE);
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
      }
    const width = box.right - box.left + 1;
    const height = box.bottom - box.top + 1;
    const side = Math.round(Math.max(width, height) * 1.08);
    const pad = { x: Math.floor((side - width) / 2), y: Math.floor((side - height) / 2) };
    await Promise.all(
      own.map(async ({ id, pixels }) => {
        const cut = await sharp(Buffer.from(pixels), {
          raw: { width: SIDE, height: SIDE, channels: 4 },
        })
          .extract({ left: box.left, top: box.top, width, height })
          .extend({
            left: pad.x,
            right: side - width - pad.x,
            top: pad.y,
            bottom: side - height - pad.y,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .png()
          .toBuffer();
        await sharp(cut)
          .resize(THUMB, THUMB)
          .webp({ quality: 90 })
          .toFile(`${out}/parts/${id}.webp`);
      })
    );
  }
  data.names = Object.fromEntries(parts.flatMap((p) => p.options.map((o) => [o.id, o.name])));
  // The row of characters: as different as the kit makes them, in no order of skin colour.
  const pick = (id, n) => ({ [id]: option(id, n) });
  data.cast = [
    person(
      1,
      {
        ...pick('headwear', 1),
        ...pick('accessories', 1),
        ...pick('lipstick', 1),
        ...pick('brows', 4),
        ...pick('mouth', 1),
        ...pick('clothes', 1),
      },
      [0, 1, 1, 2, 1]
    ),
    person(
      4,
      {
        ...pick('accessories', 1),
        ...pick('eyemakeup', 1),
        ...pick('lipstick', 1),
        ...pick('nose', 2),
        ...pick('brows', 5),
        ...pick('clothes', 2),
      },
      [3, 1, 3, 0, 2, 2]
    ),
    person(6, { ...pick('bodytattoos', 1), ...pick('clothes', 0) }, [1, 2, 0]),
    person(
      5,
      {
        ...pick('face', 2),
        ...pick('ears', 1),
        ...pick('beard', 1),
        ...pick('eyes', 1),
        ...pick('mouth', 1),
        ...pick('nose', 3),
        ...pick('brows', 3),
        ...pick('clothes', 2),
      },
      [2, 0, 2]
    ),
    person(
      3,
      {
        ...pick('face', 1),
        ...pick('beard', 2),
        ...pick('tattoos', 1),
        ...pick('eyes', 2),
        ...pick('mouth', 2),
        ...pick('brows', 2),
        ...pick('nose', 1),
      },
      [1, 3, 1]
    ),
  ];
  // The hairstyle they all wear as the page opens.
  data.shared = option('hair', 2);
  data.exported = await exported(doc, pictures);
  writeFileSync(`${out}/demo.json`, `${JSON.stringify(data)}\n`);

  const cast = await Promise.all(
    data.cast.map(async (who) =>
      (await picture({ ...who, picks: { ...who.picks, hair: data.shared } })).png().toBuffer()
    )
  );
  await Promise.all(
    cast.map((image, i) => sharp(image).webp({ quality: 88 }).toFile(`${out}/people/${i}.webp`))
  );
  // The picture for shared links.
  if (order === 0)
    await sharp({ create: { width: 1200, height: 630, channels: 4, background: '#b9c4ff' } })
      .composite(
        await Promise.all(
          [1, 3, 2].map(async (n) => ({
            input: await sharp(cast[n]).resize(620).toBuffer(),
            left: 290 + (n - 2) * 350,
            top: 10,
          }))
        )
      )
      .flatten({ background: '#b9c4ff' })
      .jpeg({ quality: 88 })
      .toFile(resolve('src/assets/kit-painter/share.jpg'));
  console.log(
    `${theme.name}: ${data.drawings} drawings, ${data.shapes} characters, ${data.exported.painted} pictures in, ${data.exported.out} out`
  );
}

try {
  rmSync(resolve('src/assets/kit-painter/demo'), { recursive: true, force: true });
  await takeTuning();
  for (const [order, theme] of THEMES.entries()) await make(theme, order);
} finally {
  await server.close();
}
