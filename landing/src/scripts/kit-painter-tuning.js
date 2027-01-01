/* eslint-disable */
// Kit Painter’s own code, made by scripts/kit-painter-demo.mjs. Change it in the app.
//#region src/paint/ramp.ts
/** A colour owns its stops. The palette template seeds new colours only. */
function rampMaterial(material, id) {
  const ramp = material.colours?.find((c) => c.id === id)?.ramp;
  return ramp
    ? {
        ...material,
        ...ramp,
      }
    : material;
}
const isFixed = (s) => 'fixed' in s;
function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const byte = (v) => Math.min(255, Math.max(0, Math.round(v)));
const mix = (a, b, t) => [
  byte(a[0] + (b[0] - a[0]) * t),
  byte(a[1] + (b[1] - a[1]) * t),
  byte(a[2] + (b[2] - a[2]) * t),
];
/** A ramp's fixed points filled in to 256 colours (RGBA bytes), grey 0 first: what the shader looks colours up in. */
function build(stops) {
  const out = new Uint8Array(256 * 4);
  let seg = 0;
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    while (seg < stops.length - 2 && t > stops[seg + 1][0]) seg++;
    const [t0, c0] = stops[seg],
      [t1, c1] = stops[seg + 1];
    out.set(
      [...mix(c0, c1, t1 === t0 ? 0 : Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))), 255],
      i * 4
    );
  }
  return out;
}
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function rgbLab([r8, g8, b8]) {
  const r = toLinear(r8 / 255),
    g = toLinear(g8 / 255),
    b = toLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
/** Red, green and blue in linear light; outside 0–1 where no screen can show the colour. */
function labLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
function labRgb(lab) {
  const [r, g, b] = labLinear(lab),
    out = (v) => byte(toGamma(Math.min(1, Math.max(0, v))) * 255);
  return [out(r), out(g), out(b)];
}
/** The source colour after a step's changes. */
function shifted(base, s) {
  if (s.light === 1 && s.white === 0 && s.chroma === 1 && s.hue === 0) return base;
  const [L, a, b] = rgbLab(base);
  const L2 = Math.min(0.97, L * s.light + (1 - L) * s.white);
  const grown = s.white === 0 ? s.light : L > 0 ? L2 / L : 1;
  const C = Math.hypot(a, b) * Math.min(s.limit, grown) * s.chroma,
    h = Math.atan2(b, a) + (s.hue * Math.PI) / 180;
  return labRgb([L2, C * Math.cos(h), C * Math.sin(h)]);
}
const NONE = {
  value: 0,
  saturation: 0,
  temperature: 0,
};
/** A shade's change for a colour: everyone's and its own together. */
const changeAt = (m, id, shade) => {
  const a = m.tune?.all?.[shade] ?? NONE,
    b = (id !== void 0 && m.tune?.colours?.[id]?.[shade]) || NONE;
  return {
    value: a.value + b.value,
    saturation: a.saturation + b.saturation,
    temperature: a.temperature + b.temperature,
  };
};
const WARM = (75 * Math.PI) / 180;
const COOL = (295 * Math.PI) / 180;
/** A colour more muted or vivid, cooler or warmer. Value is not in here: it is where the shade is along the strip. */
function changed(colour, by) {
  if (!by.saturation && !by.temperature) return colour;
  const [L2, a, b] = rgbLab(colour),
    more = Math.max(0, 1 + by.saturation);
  const tint = 0.075 * Math.abs(by.temperature),
    hue = by.temperature > 0 ? WARM : COOL;
  const A = a * more + tint * Math.cos(hue),
    B = b * more + tint * Math.sin(hue);
  const fits = (k) => labLinear([L2, A * k, B * k]).every((v) => v > -5e-4 && v < 1.0005);
  let k = 1;
  if (!fits(1)) {
    let low = 0,
      high = 1;
    for (let i = 0; i < 10; i++) {
      k = (low + high) / 2;
      if (fits(k)) low = k;
      else high = k;
    }
    k = low;
  }
  return labRgb([L2, A * k, B * k]);
}
/**
 * The strip is a palette's colours in one line: black, its shades dark to light, white, each the same way from the
 * next. A shade untouched is at its own spot. Value moves it along: 1 is all the way to white, -1 to black, and
 * on the way it takes the colours the strip has there. It stops short of its neighbours, so shades never cross.
 */
const GAP = 0.02;
const within$1 = (v, min, max) => Math.min(max, Math.max(min, v));
/** A shade's own spot on the strip, 0 (black) to 1 (white). */
const spot = (m, i) => (i + 1) / (m.shades.length + 1);
/** Where Value puts something from its spot. */
const moved = (u, value) => {
  const v = within$1(value, -1, 1);
  return u + v * (v > 0 ? 1 - u : u);
};
/** The Value that puts something from its spot at a place. */
const valueTo = (u, at) => (at > u ? (at - u) / (1 - u) : (at - u) / u);
/** Where every shade is along the strip for a colour: as tuned, and apart from each other whatever was kept. */
function spotsOf(m, id) {
  const at = m.shades.map((s, i) => moved(spot(m, i), changeAt(m, id, s.id).value));
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + GAP);
  for (let i = at.length - 2; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1] - GAP);
  return at.map((v) => within$1(v, 0, 1));
}
/**
 * How far a shade's Value can go, for every colour (`who` absent) or for one colour's own on top of that: up to just
 * short of the shades beside it as they are now; the first can go to black and the last to white.
 */
function valueRoom(m, who, shade) {
  const i = m.shades.findIndex((s) => s.id === shade);
  if (i < 0) return [0, 0];
  const at = spotsOf(m, who),
    u = spot(m, i),
    shared = who === void 0 ? 0 : (m.tune?.all?.[shade]?.value ?? 0);
  const low = i ? at[i - 1] + GAP : 0,
    high = i < at.length - 1 ? at[i + 1] - GAP : 1;
  return [
    Math.max(-1, Math.min(0, valueTo(u, Math.min(low, u)) - shared)),
    Math.min(1, Math.max(0, valueTo(u, Math.max(high, u)) - shared)),
  ];
}
/** The Value that puts a shade at a place on the strip: for every colour, or for one on top of what everyone has. */
function valueAt(m, who, shade, at) {
  const i = m.shades.findIndex((s) => s.id === shade);
  if (i < 0) return 0;
  return (
    valueTo(spot(m, i), within$1(at, 0, 1)) -
    (who === void 0 ? 0 : (m.tune?.all?.[shade]?.value ?? 0))
  );
}
/** The colour the strip has at a place: `own` are the shades' own colours, in order. */
function stripAt(own, at) {
  const line = [[0, 0, 0], ...own, [255, 255, 255]],
    x = within$1(at, 0, 1) * (line.length - 1),
    k = Math.min(line.length - 2, Math.floor(x));
  return mix(line[k], line[k + 1], x - k);
}
const LIMIT = 1.3;
const shift = (light, chroma, hue, white = 0, limit = LIMIT) => ({
  light,
  white,
  chroma,
  hue,
  limit,
});
/** The picked colour as it is. */
const PICKED = shift(1, 1, 0);
/** Halfway (`t`) between two shades' colourings: both the picked colour changed, or both fixed. */
function between(a, b, t) {
  if (isFixed(a) || isFixed(b)) {
    const hex = (x) => hexRgb(isFixed(x) ? x.fixed : '#808080');
    return {
      fixed: `#${mix(hex(a), hex(b), t)
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')}`,
    };
  }
  const mixed = (k) => a[k] + (b[k] - a[k]) * t;
  return {
    light: mixed('light'),
    white: mixed('white'),
    chroma: mixed('chroma'),
    hue: mixed('hue'),
    limit: mixed('limit'),
  };
}
/** Shades from their ids, greys and colourings, dark to light. No colouring: halfway between its neighbours'. */
function shades(...all) {
  const given = all.flatMap(([id, at, c]) =>
    c
      ? [
          {
            id,
            at,
            ...c,
          },
        ]
      : []
  );
  return all.map(([id, at, c]) => {
    if (c)
      return {
        id,
        at,
        ...c,
      };
    const a = given.filter((x) => x.at < at).at(-1),
      b = given.find((x) => x.at > at);
    return {
      id,
      at,
      ...between(a, b, (at - a.at) / (b.at - a.at)),
    };
  });
}
const coloursOf = (list, start) =>
  start.map(([name, colour]) => ({
    id: `${list}-${colour.slice(1).toLowerCase()}`,
    name,
    colour,
  }));
/** The colours a new kit has, by the list they were once kept in: the ids stay as they were. */
const START = {
  skin: [
    {
      id: 'pale',
      name: 'Pale',
      colour: '#f4d8c8',
    },
    {
      id: 'medium',
      name: 'Medium',
      colour: '#c89068',
    },
    {
      id: 'brown',
      name: 'Brown',
      colour: '#8a5a3c',
    },
    {
      id: 'deep',
      name: 'Deep',
      colour: '#45271b',
    },
  ],
  hair: coloursOf('hair', [
    ['Brown', '#4a3022'],
    ['Black', '#242026'],
    ['Auburn', '#9e4324'],
    ['Blonde', '#c99b52'],
  ]),
  eyes: coloursOf('eyes', [
    ['Green', '#3c8c5c'],
    ['Blue', '#4b7cb5'],
    ['Brown', '#7a5332'],
    ['Amber', '#c4822e'],
  ]),
  eyeball: coloursOf('eyeball', [
    ['Natural', '#ece6e0'],
    ['Bloodshot', '#e0b4ae'],
    ['Amber', '#e0c581'],
    ['Black', '#2c2634'],
  ]),
  pupil: coloursOf('pupil', [
    ['Dark', '#120e12'],
    ['Crimson', '#7c1a20'],
    ['Golden', '#c9962e'],
    ['Pale', '#d8d4d0'],
  ]),
  clothes: coloursOf('clothes', [
    ['Blue', '#35507f'],
    ['Red', '#a83840'],
    ['Cream', '#e8e4dc'],
    ['Charcoal', '#2b2b33'],
  ]),
  headwear: coloursOf('headwear', [
    ['Plum', '#5a3d66'],
    ['Rust', '#7a3b34'],
    ['Slate', '#324c5c'],
    ['Moss', '#3e5942'],
  ]),
  accessories: coloursOf('accessories', [
    ['Gold', '#b9a063'],
    ['Copper', '#c9803a'],
    ['Red', '#a83840'],
    ['Charcoal', '#2b2b33'],
  ]),
  makeup: coloursOf('makeup', [
    ['Rose', '#a65152'],
    ['Berry', '#8c2f39'],
    ['Wine', '#591a26'],
    ['Terracotta', '#9c5844'],
  ]),
};
const HAIR = {
  shades: shades(
    ['occlusion', 0, shift(0.24, 0.9, -16)],
    ['core', 0.24, shift(0.56, 1.1, -8)],
    ['halftone', 0.39],
    ['base', 0.54, PICKED],
    ['highlight', 0.76, shift(1.15, 1, 6, 0.1, 1.5)],
    ['shine', 0.94, shift(1.3, 0.75, 10, 0.3, 1.25)]
  ),
  base: 'base',
  opacity: 1,
};
/** Blush, eye makeup: how much is painted is how strongly it covers, and the skin shows through. Soft shades, no shine. */
const MAKEUP = {
  each: true,
  usual: true,
  base: 'base',
  opacity: 0.5,
  shades: shades(
    ['occlusion', 0, shift(0.35, 1, -6)],
    ['core', 0.28, shift(0.66, 1.04, -4)],
    ['halftone', 0.44],
    ['base', 0.6, PICKED],
    ['highlight', 0.84, shift(1.15, 0.88, 3, 0.15)],
    ['light', 1, shift(1.22, 0.8, 4, 0.25)]
  ),
};
(START.skin,
  START.hair,
  { ...HAIR },
  START.eyes,
  START.eyeball,
  START.pupil,
  START.clothes,
  { ...HAIR },
  START.clothes,
  START.clothes,
  START.clothes,
  START.makeup,
  { ...MAKEUP },
  START.makeup,
  { ...MAKEUP },
  START.makeup,
  START.accessories,
  { ...HAIR },
  START.headwear,
  { ...HAIR });
const num = (v, min, max, otherwise) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : otherwise;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Saved changes without what can't be read or changes nothing; nothing where none are left. */
function readChanges(v) {
  if (!isObj(v)) return void 0;
  const read = Object.entries(v).flatMap(([shade, c]) => {
    if (!isObj(c)) return [];
    const by = {
      value: num(c['value'], -1, 1, 0),
      saturation: num(c['saturation'], -1, 1, 0),
      temperature: num(c['temperature'], -1, 1, 0),
    };
    return by.value || by.saturation || by.temperature ? [[shade, by]] : [];
  });
  return read.length ? Object.fromEntries(read) : void 0;
}
/** What was tuned, made whole; nothing where nothing was. */
function readTune(v) {
  if (!isObj(v)) return void 0;
  const all = readChanges(v['all']),
    colours = Object.entries(isObj(v['colours']) ? v['colours'] : {}).flatMap(([id, c]) => {
      const read = readChanges(c);
      return read ? [[id, read]] : [];
    });
  return all || colours.length
    ? {
        ...(all ? { all } : {}),
        ...(colours.length ? { colours: Object.fromEntries(colours) } : {}),
      }
    : void 0;
}
build([
  [0, [0, 0, 0]],
  [1, [255, 255, 255]],
]);
const cache = /* @__PURE__ */ new WeakMap();
/** The ramp a material is shown through, in a colour (nothing: it takes none). `id`: its colour's, for what is tuned on that one only. Never change a material in place: a changed one is a new object. */
function rampOf(material, colour = '', id) {
  const its =
    id !== void 0 &&
    (material.tune?.colours?.[id] || material.colours?.some((c) => c.id === id && c.ramp))
      ? id
      : void 0;
  const key = its === void 0 ? colour : `${colour} ${its}`;
  let known = cache.get(material);
  if (!known) cache.set(material, (known = /* @__PURE__ */ new Map()));
  let r = known.get(key);
  if (!r) {
    material = rampMaterial(material, id);
    const base = colour ? hexRgb(colour) : [0, 0, 0];
    if (known.size >= 300) known.clear();
    const own = material.shades.map((s) => (isFixed(s) ? hexRgb(s.fixed) : shifted(base, s)));
    const at = material.tune ? spotsOf(material, its) : void 0;
    known.set(
      key,
      (r = build(
        material.shades.map((s, i) => {
          if (!at) return [s.at, own[i]];
          const by = changeAt(material, its, s.id);
          return [
            s.at,
            changed(Math.abs(at[i] - spot(material, i)) < 1e-9 ? own[i] : stripAt(own, at[i]), by),
          ];
        })
      ))
    );
  }
  return r;
}
/** The strip itself, black to white, as 256 colours: what a shade's Value moves it along. Tuning doesn't change it. */
function stripOf(material, colour = '', id) {
  const m = rampMaterial(material, id),
    base = colour ? hexRgb(colour) : [0, 0, 0];
  return build([
    [0, [0, 0, 0]],
    ...m.shades
      .map((s) => (isFixed(s) ? hexRgb(s.fixed) : shifted(base, s)))
      .map((c, i) => [spot(m, i), c]),
    [1, [255, 255, 255]],
  ]);
}
//#endregion
//#region src/paint/tuning.ts
/**
 * Changing a palette: what is tuned on its shades, for every colour or for one.
 * Each gives back a new palette; one tuned back to nothing is as if it never was. No screens or React in here.
 */
const changesOf = (m, who) => (who === void 0 ? m.tune?.all : m.tune?.colours?.[who]);
/** What is changed on a shade for everyone, or for one colour on top of that. */
const changeOf = (m, who, shade) =>
  changesOf(m, who)?.[shade] ?? {
    value: 0,
    saturation: 0,
    temperature: 0,
  };
const isTuned = (m, who) => !!changesOf(m, who);
const withChanges = (m, who, to) => {
  const tune = readTune(
    who === void 0
      ? {
          ...m.tune,
          all: to,
        }
      : {
          ...m.tune,
          colours: {
            ...m.tune?.colours,
            [who]: to,
          },
        }
  );
  const { tune: _was, ...rest } = m;
  return tune
    ? {
        ...rest,
        tune,
      }
    : rest;
};
/** A slider set on a shade. Value stops where the shade would meet the one beside it. */
function withChange(m, who, shade, slider, to) {
  if (!m.shades.some((s) => s.id === shade)) return m;
  const [min, max] = slider === 'value' ? valueRoom(m, who, shade) : [-1, 1];
  return withChanges(m, who, {
    ...changesOf(m, who),
    [shade]: {
      ...changeOf(m, who, shade),
      [slider]: Math.min(max, Math.max(min, to)),
    },
  });
}
/** A slider set on a shade for one colour (or all), and moved as much for the colours linked with it. */
function withSlider(m, who, shade, slider, to, linked = []) {
  const [min, max] = slider === 'value' ? valueRoom(rampMaterial(m, who), who, shade) : [-1, 1];
  const by = Math.min(max, Math.max(min, to)) - changeOf(m, who, shade)[slider];
  return [who, ...linked].reduce((out, id) => {
    const { tune } = withChange(
        rampMaterial(out, id),
        id,
        shade,
        slider,
        changeOf(out, id, shade)[slider] + by
      ),
      { tune: _was, ...rest } = out;
    return tune
      ? {
          ...rest,
          tune,
        }
      : rest;
  }, m);
}
/** A shade dragged to a place on the strip: toward white is lighter, toward black darker. Its grey stays what it was. */
const withShadeAt = (m, who, shade, at, linked) =>
  withSlider(m, who, shade, 'value', valueAt(rampMaterial(m, who), who, shade, at), linked);
/** Everyone's changes taken back, or one colour made the same as the others again. */
const untuned = (m, who) => (isTuned(m, who) ? withChanges(m, who, void 0) : m);
//#endregion
//#region src/paint/levels.ts
const within = (v, min, max) => Math.min(max, Math.max(min, v));
const isPlain = (l) => !l || (l.black === 0 && l.white === 255 && l.gamma === 1);
const tables = /* @__PURE__ */ new WeakMap();
/** What each grey becomes. */
function levelsTable(l) {
  let t = tables.get(l);
  if (!t)
    tables.set(
      l,
      (t = Uint8Array.from({ length: 256 }, (_, g) =>
        Math.round(255 * within((g - l.black) / (l.white - l.black), 0, 1) ** (1 / l.gamma))
      ))
    );
  return t;
}
const ramps = /* @__PURE__ */ new WeakMap();
/** A ramp as seen by a drawing with these levels: grey in, levels, then colour, in one look-up. */
function levelledRamp(ramp, l) {
  if (!l || isPlain(l)) return ramp;
  let known = ramps.get(ramp);
  if (!known) ramps.set(ramp, (known = /* @__PURE__ */ new WeakMap()));
  let out = known.get(l);
  if (!out) {
    const t = levelsTable(l);
    out = new Uint8Array(256 * 4);
    for (let g = 0; g < 256; g++) out.set(ramp.subarray(t[g] * 4, t[g] * 4 + 4), g * 4);
    known.set(l, out);
  }
  return out;
}
//#endregion
export { levelledRamp, rampMaterial, rampOf, spotsOf, stripOf, untuned, withShadeAt };
