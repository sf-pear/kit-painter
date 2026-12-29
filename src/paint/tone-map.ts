/**
 * Shows a grey painting through a tone's ramp, on the graphics card: the same look-up a Godot shader does in the
 * game, so what is drawn here is what the game shows. One hidden WebGL canvas does every view (the big one and
 * each small preview) and hands the result to that view's own canvas.
 */
const VERT = `
attribute vec2 pos;
varying vec2 uv;
void main() { uv = pos * 0.5 + 0.5; gl_Position = vec4(pos, 0.0, 1.0); }`;

// The painting arrives premultiplied (so shrinking it for a preview never darkens its edges); grey is read back out.
const FRAG = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src;
uniform sampler2D ramp;
void main() {
  vec4 s = texture2D(src, uv);
  if (s.a <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float grey = clamp(s.r / s.a, 0.0, 1.0);
  vec3 c = texture2D(ramp, vec2((grey * 255.0 + 0.5) / 256.0, 0.5)).rgb;
  gl_FragColor = vec4(c * s.a, s.a);
}`;

export type ToneMapper = {
  /** Takes the painting as it is now. Call once per redraw, before `draw`. */
  setSource: (painting: HTMLCanvasElement) => void;
  /** Draws the painting through `ramp` (256 RGBA colours) onto `target`, at the target's own size. */
  draw: (ramp: Uint8Array, target: HTMLCanvasElement) => void;
};

export function createToneMapper(size: number): ToneMapper {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true });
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

  const texture = (unit: number, filter: number) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  // Smaller copies (mipmaps) of the painting keep the small previews smooth; they need a power-of-two size.
  const mips = (size & (size - 1)) === 0;
  texture(0, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  texture(1, gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program, "src"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "ramp"), 1);
  gl.clearColor(0, 0, 0, 0);

  return {
    setSource(painting) {
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, painting);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    },
    draw(ramp, target) {
      const w = Math.min(size, target.width), h = Math.min(size, target.height);
      gl.activeTexture(gl.TEXTURE1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, ramp);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const ctx = target.getContext("2d")!;
      ctx.clearRect(0, 0, target.width, target.height);
      // WebGL counts rows from the bottom, so what was just drawn sits in the hidden canvas's bottom-left corner.
      ctx.drawImage(canvas, 0, size - h, w, h, 0, 0, target.width, target.height);
    },
  };
}
