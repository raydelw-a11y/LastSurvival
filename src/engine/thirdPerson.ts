import { BiomeType } from '../types/game';

/**
 * THIRD PERSON view ("Tercera persona"): the 360° battlefield seen from just behind the hero.
 *
 * The battle itself is still the flat map of the SIEGE mode: world (x, y), where y is ground depth.
 * Here the ground is a plane (X, Z) with X = x and Z = y * depthW (the same depth weight the
 * battle uses for distances, so circles of the 2.5D art come out round), seen through a pinhole
 * camera that orbits the hero. Sprites stand on it as billboards.
 */
export const TPS = {
  /** Distance from the hero to the camera, and how high the camera orbits (radians, default/min/max). */
  dist: 295,
  elev: 0.3,
  /** Below orbitMin the camera stays where it is (it does not sink) and only tilts up, toward the sky. */
  elevMin: -1.2,
  elevMax: 1.45,
  orbitMin: 0.3,
  /** The camera looks at a point this far ahead of the hero, at this height. */
  lookAhead: 150,
  lookH: 32,
  /** Over-the-shoulder: the camera sits this far to the hero's right (the hero shows left of centre). */
  shoulder: 44,
  /** Focal length in logical px (≈100° field of view across the 720 px screen). */
  focal: 300,
  /** Nothing closer than this to the camera is drawn. */
  near: 10,
  /** Mouse held by the game (pointer lock): radians per pixel moved (turn / tilt). */
  yawPerPx: 0.0042,
  elevPerPx: 0.0028,
  /** Free mouse: radians per screen pixel the pointer moves over the battlefield (turn / tilt). */
  mouseYawPerPx: 0.0055,
  mouseElevPerPx: 0.0022,
  /** Free mouse resting this close to the left / right edge (share of the width) keeps turning, up to edgeYaw rad/s. */
  edge: 0.09,
  edgeYaw: 1.9,
  /** Keys: radians per second. */
  keyYaw: 2.3,
  keyElev: 1.1,
  /** Touch: radians per logical px dragged on the right side of the screen. */
  touchYawPerPx: 0.011,
  touchElevPerPx: 0.006,
  /** How fast the camera catches up with the hero (per second). */
  follow: 12,
} as const;

/** The camera of one frame: everything needed to project the world on screen and back. */
export interface TpsCam {
  /** Camera position on the ground plane and height. */
  x: number;
  z: number;
  h: number;
  /** Ground direction it looks along (unit vector), and its pitch (looking down) as cos / sin. */
  fx: number;
  fz: number;
  cos: number;
  sin: number;
  yaw: number;
  f: number;
  /** Screen point the camera looks at (logical px). */
  cx: number;
  cy: number;
  depthW: number;
}

export interface TpsPoint {
  sx: number;
  sy: number;
  /** Screen px per world px at that depth. */
  s: number;
  /** Depth in front of the camera. */
  z: number;
}

/** Camera orbiting the world point (tx, ty) from behind, looking along `yaw` (0 = east, −π/2 = north). */
export function makeTpsCam(
  tx: number,
  ty: number,
  yaw: number,
  elev: number,
  depthW: number,
  cx: number,
  cy: number
): TpsCam {
  const fx = Math.cos(yaw);
  const fz = Math.sin(yaw);
  // Orbit high to look down (almost straight down at the top); at the bottom of the orbit the
  // camera stays just behind the hero and tilts up toward the sky instead
  const orbit = Math.max(TPS.orbitMin, elev);
  const tiltUp = Math.min(0, elev - TPS.orbitMin);
  const horiz = TPS.dist * Math.cos(orbit);
  const h = TPS.lookH + TPS.dist * Math.sin(orbit);
  const pitch = Math.atan2(h - TPS.lookH, horiz + TPS.lookAhead * Math.max(0.12, Math.cos(orbit))) + tiltUp;
  return {
    x: tx - fx * horiz - fz * TPS.shoulder,
    z: ty * depthW - fz * horiz + fx * TPS.shoulder,
    h,
    fx,
    fz,
    cos: Math.cos(pitch),
    sin: Math.sin(pitch),
    yaw,
    f: TPS.focal,
    cx,
    cy,
    depthW,
  };
}

/** Where the world point (x, y) at height `h` lands on screen, or null if it is behind the camera. */
export function tpsProject(cam: TpsCam, x: number, y: number, h = 0): TpsPoint | null {
  const dx = x - cam.x;
  const dz = y * cam.depthW - cam.z;
  const d = dx * cam.fx + dz * cam.fz;
  const l = dz * cam.fx - dx * cam.fz;
  const up = h - cam.h;
  const zc = d * cam.cos - up * cam.sin;
  if (zc < TPS.near) return null;
  const yc = d * cam.sin + up * cam.cos;
  const s = cam.f / zc;
  return { sx: cam.cx + l * s, sy: cam.cy - yc * s, s, z: zc };
}

/** The world point (x, y, height) that projects to screen (sx, sy) at camera depth `zc` (inverse of tpsProject). */
export function tpsUnproject(cam: TpsCam, sx: number, sy: number, zc: number): { x: number; y: number; h: number } {
  const s = cam.f / zc;
  const l = (sx - cam.cx) / s;
  const yc = (cam.cy - sy) / s;
  const d = zc * cam.cos + yc * cam.sin;
  const up = -zc * cam.sin + yc * cam.cos;
  const dx = d * cam.fx - l * cam.fz;
  const dz = d * cam.fz + l * cam.fx;
  return { x: cam.x + dx, y: (cam.z + dz) / cam.depthW, h: cam.h + up };
}

/** Depth of a world point in front of the camera (negative behind it). */
export function tpsDepth(cam: TpsCam, x: number, y: number): number {
  const dx = x - cam.x;
  const dz = y * cam.depthW - cam.z;
  return (dx * cam.fx + dz * cam.fz) * cam.cos + cam.h * cam.sin;
}

/** The ground point under a screen point (a point near the horizon when it is above it). */
export function tpsScreenToGround(cam: TpsCam, sx: number, sy: number): { x: number; y: number } {
  const a = (sx - cam.cx) / cam.f;
  const b = (cam.cy - sy) / cam.f;
  // Ray = right·a + up·b + forward, with up = (F·sin, cos) and forward = (F·cos, −sin)
  const vert = Math.min(-0.035, b * cam.cos - cam.sin);
  const t = cam.h / -vert;
  const g = b * cam.sin + cam.cos;
  const X = cam.x + t * (g * cam.fx - a * cam.fz);
  const Z = cam.z + t * (g * cam.fz + a * cam.fx);
  return { x: X, y: Z / cam.depthW };
}

/** Screen height of the horizon. */
export function tpsHorizon(cam: TpsCam): number {
  return cam.cy - (cam.f * cam.sin) / cam.cos;
}

/** Sky colours (top, horizon), haze over the far ground and the silhouette on the horizon. */
const SKIES: Record<BiomeType, { top: string; low: string; fog: [number, number, number]; hills: string; far: string }> = {
  forest_highway: { top: '#5f8fae', low: '#c9d8c4', fog: [178, 196, 176], hills: '#4c6046', far: '#7f9585' },
  farm_crossing: { top: '#6c9ccc', low: '#efdcb4', fog: [214, 202, 168], hills: '#7a6a3e', far: '#a99d77' },
  graveyard: { top: '#161424', low: '#4a4560', fog: [70, 66, 90], hills: '#1d1b29', far: '#34304a' },
  junkyard_city: { top: '#3c3129', low: '#c08756', fog: [150, 112, 82], hills: '#2c2520', far: '#5c4a3c' },
};

/** Sky gradient plus two bands of hills / skyline on the horizon that turn with the camera. */
export function drawTpsSky(ctx: CanvasRenderingContext2D, cam: TpsCam, biome: BiomeType, w: number, h: number) {
  const sky = SKIES[biome] ?? SKIES.forest_highway;
  const hz = tpsHorizon(cam);
  const g = ctx.createLinearGradient(0, Math.min(0, hz - 220), 0, hz + 2);
  g.addColorStop(0, sky.top);
  g.addColorStop(1, sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, Math.max(0, Math.min(h, hz + 3)));
  if (hz <= 0) return;
  const band = (color: string, amp: number, k: number, phase: number, lift: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, hz + 2);
    for (let x = 0; x <= w; x += 6) {
      const a = cam.yaw + Math.atan((x - cam.cx) / cam.f);
      const hh =
        lift +
        amp *
          (0.55 +
            0.25 * Math.sin(a * k + phase) +
            0.14 * Math.sin(a * k * 2.3 + phase * 1.7) +
            0.06 * Math.sin(a * k * 5.1 + phase * 0.3));
      ctx.lineTo(x, hz - hh);
    }
    ctx.lineTo(w, hz + 2);
    ctx.closePath();
    ctx.fill();
  };
  band(sky.far, 16, 3, 0.7, 4);
  band(sky.hills, 10, 5, 2.1, 1);
}

export function tpsFogColor(biome: BiomeType): [number, number, number] {
  return (SKIES[biome] ?? SKIES.forest_highway).fog;
}

const VS = `
attribute vec2 aPos;
uniform vec2 uCam;
uniform vec2 uFwd;
uniform vec2 uPitch;
uniform float uH;
uniform float uFocal;
uniform vec2 uCenter;
uniform vec2 uView;
uniform float uNear;
uniform vec2 uWorld;
varying vec2 vUV;
varying float vDepth;
void main() {
  vec2 rel = aPos - uCam;
  float d = dot(rel, uFwd);
  float l = rel.y * uFwd.x - rel.x * uFwd.y;
  float up = -uH;
  float zc = d * uPitch.x - up * uPitch.y;
  float yc = d * uPitch.y + up * uPitch.x;
  gl_Position = vec4(
    (2.0 * uCenter.x / uView.x - 1.0) * zc + 2.0 * uFocal * l / uView.x,
    (1.0 - 2.0 * uCenter.y / uView.y) * zc + 2.0 * uFocal * yc / uView.y,
    zc - 2.0 * uNear,
    zc
  );
  vUV = aPos / uWorld;
  vDepth = zc;
}`;

const FS = `
precision mediump float;
uniform sampler2D uTex;
uniform sampler2D uDecal;
uniform float uHasDecal;
uniform vec3 uFog;
uniform vec2 uFogRange;
varying vec2 vUV;
varying float vDepth;
void main() {
  vec2 uv = clamp(vUV, 0.0, 1.0);
  vec3 col = texture2D(uTex, uv).rgb;
  float inside = step(0.0, vUV.x) * step(vUV.x, 1.0) * step(0.0, vUV.y) * step(vUV.y, 1.0);
  if (uHasDecal > 0.5) {
    vec4 dc = texture2D(uDecal, uv);
    col = mix(col, dc.rgb, dc.a * inside);
  }
  // Outside the battlefield: plain land in the field's average colour (its smallest mip level),
  // a little darker, blended in just past the edge (the edge row stretched out looked like a dark band)
  vec3 land = texture2D(uTex, vec2(0.5, 0.5), 14.0).rgb * 0.78;
  float past = max(max(-vUV.x, vUV.x - 1.0), max(-vUV.y, vUV.y - 1.0));
  col = mix(col, land, smoothstep(0.0, 0.03, past));
  // (the land outside the battlefield melts into the haze sooner, so its stretched edge
  // never shows as a dark band under the hills)
  float f = max(
    smoothstep(uFogRange.x, uFogRange.y, vDepth),
    (1.0 - inside) * smoothstep(uFogRange.x * 0.35, uFogRange.y * 0.6, vDepth)
  );
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

/**
 * The ground of the third-person view: the baked battlefield as a textured plane drawn with
 * WebGL on an offscreen canvas (then copied into the 2D frame), hazed toward the horizon.
 */
export class TpsGround {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private decal: WebGLTexture | null = null;
  private texSource: HTMLCanvasElement | null = null;
  private hasDecal = false;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private buf: WebGLBuffer | null = null;
  private worldW = 1;
  private worldZ = 1;

  constructor() {
    this.canvas = document.createElement('canvas');
    try {
      const opts = { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false };
      this.gl =
        (this.canvas.getContext('webgl2', opts) as WebGLRenderingContext | null) ??
        (this.canvas.getContext('webgl', opts) as WebGLRenderingContext | null);
    } catch {
      this.gl = null;
    }
    if (this.gl) this.init(this.gl);
  }

  get ok() {
    return !!this.gl && !!this.prog;
  }

  private init(gl: WebGLRenderingContext) {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('TPS shader', gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VS);
    const fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('TPS program', gl.getProgramInfoLog(prog));
      return;
    }
    this.prog = prog;
    for (const n of [
      'uCam',
      'uFwd',
      'uPitch',
      'uH',
      'uFocal',
      'uCenter',
      'uView',
      'uNear',
      'uWorld',
      'uTex',
      'uDecal',
      'uHasDecal',
      'uFog',
      'uFogRange',
    ]) {
      this.loc[n] = gl.getUniformLocation(prog, n);
    }
    this.buf = gl.createBuffer();
  }

  /** The battlefield picture (copied to a power-of-two texture so it can be mipmapped). */
  setGround(src: HTMLCanvasElement, worldW: number, worldZ: number) {
    const gl = this.gl;
    if (!gl || !this.prog) return;
    if (this.worldW !== worldW || this.worldZ !== worldZ) {
      this.worldW = worldW;
      this.worldZ = worldZ;
      // One big quad: the arena plus a wide margin of land around it
      const m = 4000;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-m, -m, worldW + m, -m, -m, worldZ + m, worldW + m, worldZ + m]),
        gl.STATIC_DRAW
      );
    }
    if (this.texSource === src && this.tex) return;
    this.texSource = src;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const pw = max >= 4096 ? 4096 : 2048;
    const ph = pw / 2;
    const pot = document.createElement('canvas');
    pot.width = pw;
    pot.height = ph;
    const pctx = pot.getContext('2d');
    if (!pctx) return;
    pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(src, 0, 0, pw, ph);
    if (!this.tex) this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pot);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    const aniso =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    if (aniso) {
      const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
    }
  }

  /** Blood, scorch marks and brass laid over the ground (call again when it has changed). */
  setDecals(src: HTMLCanvasElement) {
    const gl = this.gl;
    if (!gl || !this.prog) return;
    if (!this.decal) this.decal = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.decal);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.hasDecal = true;
  }

  /** Renders the ground for this camera at `pxW`×`pxH` device pixels (`viewW`×`viewH` logical). */
  render(
    cam: TpsCam,
    pxW: number,
    pxH: number,
    viewW: number,
    viewH: number,
    fog: [number, number, number],
    fogNear: number,
    fogFar: number
  ) {
    const gl = this.gl;
    if (!gl || !this.prog || !this.tex) return false;
    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }
    gl.viewport(0, 0, pxW, pxH);
    gl.clearColor(fog[0] / 255, fog[1] / 255, fog[2] / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    const L = this.loc;
    gl.uniform2f(L.uCam, cam.x, cam.z);
    gl.uniform2f(L.uFwd, cam.fx, cam.fz);
    gl.uniform2f(L.uPitch, cam.cos, cam.sin);
    gl.uniform1f(L.uH, cam.h);
    gl.uniform1f(L.uFocal, cam.f);
    gl.uniform2f(L.uCenter, cam.cx, cam.cy);
    gl.uniform2f(L.uView, viewW, viewH);
    gl.uniform1f(L.uNear, TPS.near);
    gl.uniform2f(L.uWorld, this.worldW, this.worldZ);
    gl.uniform3f(L.uFog, fog[0] / 255, fog[1] / 255, fog[2] / 255);
    gl.uniform2f(L.uFogRange, fogNear, fogFar);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(L.uTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.hasDecal ? this.decal : this.tex);
    gl.uniform1i(L.uDecal, 1);
    gl.uniform1f(L.uHasDecal, this.hasDecal ? 1 : 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const aPos = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.decal) gl.deleteTexture(this.decal);
    if (this.buf) gl.deleteBuffer(this.buf);
    if (this.prog) gl.deleteProgram(this.prog);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }
}
