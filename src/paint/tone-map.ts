/**
 * Shows grey layers through colour ramps, stacked back to front, on the graphics card: the same look-up a Godot
 * shader does in the game, so what is drawn here is what the game shows. One hidden WebGL canvas does every view
 * (the big one and each small preview) and hands the result to that view's own canvas. Each layer is sent to the
 * card only when it changed, so a kit of many slots costs no more per stroke than one.
 */
import { BLENDS, type Blend } from "./blend";
import { SnapCache } from "./snap";

const VERT = `
attribute vec2 pos;
uniform vec4 rect;
varying vec2 uv;
varying highp vec2 at;
void main() { at = pos * 0.5 + 0.5; uv = rect.xy + at * rect.zw; gl_Position = vec4(pos, 0.0, 1.0); }`;

// A layer arrives premultiplied (so shrinking it for a preview never darkens its edges); grey is read back out.
const FRAG = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src;
uniform sampler2D ramp;
uniform float opacity;
uniform sampler2D mask;
uniform float rest;
uniform sampler2D exclude;
uniform float hasExclude;
uniform float keep;
// Overlay, Soft light, Skin ink and Skin makeup need to see what is under them: a copy of the picture so far.
varying highp vec2 at;
uniform sampler2D under;
uniform float blend;
uniform float skinLum;
uniform float build;
uniform vec2 buildBand;
void main() {
  vec2 wuv = uv;
  if (abs(build) > 0.0001) {
    float t = smoothstep(buildBand.x, buildBand.y, 1.0 - uv.y);
    float sx = 1.0 + build * t;
    wuv.x = (uv.x - 0.5) / sx + 0.5;
  }
  // A crop or build warp may reach past the picture's edge: nothing is there.
  if (wuv.x < 0.0 || wuv.x > 1.0 || wuv.y < 0.0 || wuv.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec4 s = texture2D(src, wuv);
  if (s.a <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float grey = clamp(s.r / s.a, 0.0, 1.0);
  // Keep colours: the picture as it is, no ramp.
  vec3 c = keep > 0.5 ? s.rgb / s.a : texture2D(ramp, vec2((grey * 255.0 + 0.5) / 256.0, 0.5)).rgb;
  // An opening cuts the layer: where it isn't painted, only "rest" of the layer is left.
  float a = s.a * opacity * mix(rest, 1.0, texture2D(mask, wuv).a);
  if (hasExclude > 0.5) a *= (1.0 - texture2D(exclude, wuv).a);
  if (blend > 1.5) {
    vec4 u = texture2D(under, at);
    vec3 b = u.a > 0.0 ? min(u.rgb / u.a, 1.0) : vec3(0.0);
    if (blend > 3.5) {
      float a1 = (blend < 4.5 ? 0.80 : 0.68) * a;
      float a2 = (blend < 4.5 ? (0.08 + 0.24 * (1.0 - skinLum)) : (0.14 + 0.28 * (1.0 - skinLum))) * a;
      float outA = a1 + a2 - a1 * a2;
      vec3 premul = c * (b * a1 * (1.0 - a2) + a2) * u.a;
      gl_FragColor = vec4(premul, outA);
      return;
    }
    vec3 over = mix(1.0 - 2.0 * (1.0 - b) * (1.0 - c), 2.0 * b * c, step(b, vec3(0.5)));
    vec3 soft = mix(2.0 * b * (1.0 - c) + sqrt(b) * (2.0 * c - 1.0), 2.0 * b * c + b * b * (1.0 - 2.0 * c), step(c, vec3(0.5)));
    c = (blend > 2.5 ? soft : over) * u.a;
  }
  gl_FragColor = vec4(c * a, a);
}`;

/** A layer as it is shown: through `ramp` (256 RGBA colours), `opacity` see-through; `blend`: how it is mixed with what is under it. */
export type MappedLayer = {
  id: string;
  ramp: Uint8Array;
  opacity?: number;
  blend?: Blend;
  /** It keeps its own colours: `ramp` isn't used. */
  keep?: boolean;
  /** The picture that cuts it: it shows only where that one is painted. One with nothing on it cuts nothing. */
  clip?: string | undefined;
  /** The picture that punches a hole in it: it shows only where that one is NOT painted (e.g. makeup over the eye cutout). */
  exclude?: string | undefined;
  /** How much of what is cut off is still shown. */
  rest?: number;
  /** Perceived skin luminance (0–1) for skin-ink / skin-makeup blends. */
  skinLum?: number;
  /** Opening id whose upper curve this layer snaps to. */
  snap?: string | undefined;
  /** Horizontal neck/shoulder warp factor (e.g. -0.12 to +0.18). */
  build?: number;
  /** Normalized vertical band [start, end] from top where `build` ramps in. */
  buildBand?: readonly [number, number];
};
/** A piece of the picture to show filling the target: left, top, width and height as parts of the whole (0–1). */
export type Crop = readonly [x: number, y: number, w: number, h: number];
export type ToneMapper = {
  /** Takes a layer as it is now. Call when it changed, before `render`. */
  setLayer: (id: string, layer: HTMLCanvasElement) => void;
  dropLayer: (id: string) => void;
  /** Draws the layers, back to front, each through its ramp, onto `target` at the target's own size. */
  render: (layers: MappedLayer[], target: HTMLCanvasElement, crop?: Crop) => void;
  /** Another picture size: every layer it holds goes, send them again. */
  resize: (w: number, h: number) => void;
};

export function createToneMapper(width: number, height: number): ToneMapper {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const options = { premultipliedAlpha: true, preserveDrawingBuffer: true };
  // WebGL 2 where there is one: it makes smaller copies (mipmaps) of a picture of any size, which keep the small previews smooth.
  const gl2 = canvas.getContext("webgl2", options) as WebGL2RenderingContext | null;
  const gl: WebGLRenderingContext | null = gl2 ?? (canvas.getContext("webgl", options) as WebGLRenderingContext | null);
  if (!gl) throw new Error("This browser can't show the colour previews (no WebGL).");

  const shader = (type: number, code: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const pow2 = (n: number) => (n & (n - 1)) === 0;
  const mips = () => !!gl2 || (pow2(canvas.width) && pow2(canvas.height));
  const texture = (unit: number, filter: number) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  // bounded: one per slot of the kit, removed with its slot (dropLayer)
  const layers = new Map<string, WebGLTexture>();
  const snapCache = new SnapCache();
  const snapTextures = new Map<string, { tex: WebGLTexture; canvas: HTMLCanvasElement }>();
  const dropSnaps = (id: string) => {
    snapCache.invalidate(id);
    for (const [key, entry] of [...snapTextures.entries()]) {
      const body = key.slice(5);
      const sep = body.indexOf("|");
      if (body.slice(0, sep) === id || body.slice(sep + 1) === id) {
        gl.deleteTexture(entry.tex);
        snapTextures.delete(key);
      }
    }
  };
  /** What the textures were made from, and whether there is anything on the ones asked about. */
  const from = new Map<string, HTMLCanvasElement>(), blank = new Map<string, boolean>();
  const probe = document.createElement("canvas");
  probe.width = probe.height = 64;
  const isBlank = (id: string) => {
    let is = blank.get(id);
    if (is === undefined) {
      const ctx = probe.getContext("2d", { willReadFrequently: true })!;
      ctx.clearRect(0, 0, 64, 64);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(from.get(id)!, 0, 0, 64, 64);
      is = !ctx.getImageData(0, 0, 64, 64).data.some((v, i) => i % 4 === 3 && v > 0);
      blank.set(id, is);
    }
    return is;
  };
  texture(1, gl.LINEAR);
  const under = texture(3, gl.NEAREST);
  gl.uniform1i(gl.getUniformLocation(program, "src"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "ramp"), 1);
  gl.uniform1i(gl.getUniformLocation(program, "mask"), 2);
  gl.uniform1i(gl.getUniformLocation(program, "under"), 3);
  gl.uniform1i(gl.getUniformLocation(program, "exclude"), 4);
  const blendAt = gl.getUniformLocation(program, "blend");
  const skinLumAt = gl.getUniformLocation(program, "skinLum");
  const buildAt = gl.getUniformLocation(program, "build");
  const buildBandAt = gl.getUniformLocation(program, "buildBand");
  const restAt = gl.getUniformLocation(program, "rest");
  const hasExcludeAt = gl.getUniformLocation(program, "hasExclude");
  const keepAt = gl.getUniformLocation(program, "keep");
  const opacityAt = gl.getUniformLocation(program, "opacity");
  const rectAt = gl.getUniformLocation(program, "rect");
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);

  return {
    setLayer(id, layer) {
      from.set(id, layer);
      blank.delete(id);
      dropSnaps(id);
      let t = layers.get(id);
      if (!t) layers.set(id, (t = texture(0, mips() ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer);
      if (mips()) gl.generateMipmap(gl.TEXTURE_2D);
    },
    dropLayer(id) {
      const t = layers.get(id);
      if (t) gl.deleteTexture(t);
      layers.delete(id);
      from.delete(id);
      blank.delete(id);
      dropSnaps(id);
    },
    render(stack, target, crop) {
      // The picture's rows were turned over when it was sent, so "top" is counted from the other end here.
      if (crop) gl.uniform4f(rectAt, crop[0], 1 - crop[1] - crop[3], crop[2], crop[3]);
      else gl.uniform4f(rectAt, 0, 0, 1, 1);
      const w = Math.min(canvas.width, target.width), h = Math.min(canvas.height, target.height);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const { id, ramp, opacity = 1, blend = "normal", keep, clip, exclude, rest = 0, skinLum = 0.5, snap, build = 0, buildBand } of stack) {
        const t = layers.get(id);
        if (!t) continue;
        let srcTex = t;
        if (snap !== undefined && from.has(id) && from.has(snap) && !isBlank(snap)) {
          const snapped = snapCache.get(id, snap, from.get(id)!, from.get(snap)!);
          const sKey = `snap:${id}|${snap}`;
          let entry = snapTextures.get(sKey);
          if (!entry || entry.canvas !== snapped) {
            const tex = entry?.tex ?? texture(0, mips() ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapped);
            if (mips()) gl.generateMipmap(gl.TEXTURE_2D);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            entry = { tex, canvas: snapped };
            snapTextures.set(sKey, entry);
          }
          srcTex = entry.tex;
        }
        const blendIdx = BLENDS.indexOf(blend);
        const mixes = blendIdx > 1;
        if (mixes) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, under);
          gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0);
        }
        gl.uniform1f(blendAt, mixes ? blendIdx : 0);
        gl.uniform1f(skinLumAt, skinLum);
        gl.uniform1f(buildAt, build);
        gl.uniform2f(buildBandAt, buildBand?.[0] ?? 485 / 768, buildBand?.[1] ?? 635 / 768);
        // On what is under it, and no more solid than that was.
        if (mixes) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        // Multiply: what is under it times the layer's colour.
        else if (blend === "multiply") gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(opacityAt, opacity);
        gl.uniform1f(keepAt, keep ? 1 : 0);
        const cut = clip !== undefined && layers.has(clip) && !isBlank(clip) ? layers.get(clip)! : undefined;
        gl.uniform1f(restAt, cut ? rest : 1);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, cut ?? srcTex);
        const hole = exclude !== undefined && layers.has(exclude) && !isBlank(exclude) ? layers.get(exclude)! : undefined;
        gl.uniform1f(hasExcludeAt, hole ? 1 : 0);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, hole ?? srcTex);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, srcTex);
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, ramp);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      const ctx = target.getContext("2d")!;
      ctx.clearRect(0, 0, target.width, target.height);
      // WebGL counts rows from the bottom, so what was just drawn sits in the hidden canvas's bottom-left corner.
      ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, target.width, target.height);
    },
    resize(w, h) {
      for (const t of layers.values()) gl.deleteTexture(t);
      layers.clear();
      for (const entry of snapTextures.values()) gl.deleteTexture(entry.tex);
      snapTextures.clear();
      snapCache.clear();
      from.clear();
      blank.clear();
      canvas.width = w;
      canvas.height = h;
    },
  };
}
