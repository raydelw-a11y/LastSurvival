/**
 * THIRD PERSON buses: the convoy bus and the Infested Bus drawn as 3D models — the two long
 * sides are the usual side-view art (mapped in perspective, a strip at a time), plus a front
 * (windscreen and nose), a back, the roof and the hood top, and what rides on the roof standing
 * up on it. Only the faces turned toward the camera are drawn.
 */
import { INK, inkedCircle, inkedRoundRect } from './hdAtlas';
import { renderArmoredBus, renderInfestedBus } from './hdEnvironment';
import { TpsCam, tpsProject } from './thirdPerson';

/** Bus frame in the side-view art: x along the bus (hood toward +x), y down, the ground at GROUND. */
const ART = { x0: -6, x1: 178, top: -48, ground: 78, roofTop: -7, hoodTop: 26, mid: 79 };
/** The model, in ground units: across the bus, and the lengths/heights of its boxes. */
export const TPS_BUS = {
  width: 84,
  back: 0 - ART.mid, // u of the back face
  cabinFront: 128 - ART.mid, // u of the windscreen
  nose: 157 - ART.mid, // u of the grille
  roofH: ART.ground - ART.roofTop,
  hoodH: ART.ground - ART.hoodTop,
  bumperH: 4,
};
const K = 2; // texture supersampling

export type BusKind = 'convoy' | 'infested';
export interface TpsBusState {
  kind: BusKind;
  /** Middle of the footprint on the ground (world x, y) and which way the hood points along x. */
  cx: number;
  cy: number;
  dir: 1 | -1;
  hp: number;
  maxHp: number;
  time: number;
  flash: boolean;
  door: number;
  ramming: boolean;
  billFiring: number;
  /** Convoy: where Bill last fired (world x, y); his rifle points there. */
  billAim?: { x: number; y: number } | null;
  spiked: boolean;
  welded: boolean;
}

interface P3 {
  x: number;
  y: number;
  h: number;
}

// ---------------------------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------------------------
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * K);
  c.height = Math.ceil(h * K);
  const g = c.getContext('2d')!;
  g.scale(K, K);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  return [c, g];
}

/** The side art, live (door, Bill, blood, slime): hood to the right, and mirrored (hood to the left). */
const sideCache = new Map<string, { right: HTMLCanvasElement; left: HTMLCanvasElement }>();
function sideArt(st: TpsBusState, key: string) {
  let e = sideCache.get(key);
  const W = ART.x1 - ART.x0;
  const H = ART.ground - ART.top;
  if (!e) {
    e = { right: canvas(W, H)[0], left: canvas(W, H)[0] };
    sideCache.set(key, e);
  }
  for (const mirrored of [false, true]) {
    const c = mirrored ? e.left : e.right;
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(K, 0, 0, K, 0, 0);
    if (mirrored) {
      g.translate(W, 0);
      g.scale(-1, 1);
    }
    g.translate(-ART.x0, -ART.top);
    if (st.kind === 'convoy') {
      renderArmoredBus(g, 0, 0, st.hp, st.maxHp, st.time, 0, st.billFiring, st.spiked, st.welded, st.door, {
        bodyOnly: true,
        mirrorText: mirrored,
      });
    } else {
      // (its own frame: the middle of the wheels on the ground)
      renderInfestedBus(g, 80, 74, 1, st.hp, st.maxHp, st.time, st.flash, st.door, st.ramming, false, true);
    }
  }
  return e;
}

interface Faces {
  back: HTMLCanvasElement;
  wind: HTMLCanvasElement;
  nose: HTMLCanvasElement;
  roof: HTMLCanvasElement;
  hood: HTMLCanvasElement;
}
const faceCache = new Map<string, Faces>();
const flashCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** White hit-flash copy of a face. */
function flashOf(src: HTMLCanvasElement): HTMLCanvasElement {
  const hit = flashCache.get(src);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255, 255, 255, 0.88)';
  g.fillRect(0, 0, c.width, c.height);
  flashCache.set(src, c);
  return c;
}

/** Front, back, roof and hood art of a bus (drawn once). */
function faces(kind: BusKind, spiked: boolean, welded: boolean): Faces {
  const key = `${kind}:${spiked ? 1 : 0}:${welded ? 1 : 0}`;
  const hit = faceCache.get(key);
  if (hit) return hit;
  const W = TPS_BUS.width;
  const rotten = kind === 'infested';
  const body = rotten ? '#8a8a3c' : '#eab308';
  const bodyHi = rotten ? '#a6a659' : '#fde047';
  const bodyLo = rotten ? '#4f4f22' : '#b45309';
  const glass = rotten ? '#0c0a09' : '#1e293b';
  const rust = 'rgba(124, 45, 18, 0.75)';
  const blood = 'rgba(127, 29, 29, 0.82)';

  // BACK: rear windows, emergency door, tail lights, bumper, tires peeking under it
  const backH = TPS_BUS.roofH - TPS_BUS.bumperH + 4;
  const [back, b] = canvas(W, backH);
  inkedRoundRect(b, 1, 1, W - 2, backH - 12, 5, body, bodyHi, bodyLo, 1.6);
  inkedRoundRect(b, 6, 9, 20, 22, 2.5, glass, '#334155', '#0f172a', 1.3);
  inkedRoundRect(b, W - 26, 9, 20, 22, 2.5, glass, '#334155', '#0f172a', 1.3);
  inkedRoundRect(b, W / 2 - 13, 6, 26, backH - 22, 2.5, rotten ? '#3f3f1a' : '#d97706', rotten ? '#6b6b2c' : '#fbbf24', '#270e02', 1.4);
  inkedRoundRect(b, W / 2 - 9, 10, 18, 16, 2, glass, '#334155', '#0f172a', 1.2);
  b.fillStyle = INK;
  b.fillRect(W / 2 + 7, 38, 4, 2.2); // door handle
  b.fillStyle = '#18181b';
  b.fillRect(3, 41, W - 6, 2.2);
  b.fillRect(3, 52, W - 6, 2.2);
  inkedCircle(b, 9, backH - 24, 3.4, '#dc2626', '#fca5a5', 1.1);
  inkedCircle(b, W - 9, backH - 24, 3.4, rotten ? '#450a0a' : '#dc2626', rotten ? '#7f1d1d' : '#fca5a5', 1.1);
  inkedCircle(b, 9, 6, 2, '#f59e0b', '#fde68a', 0.9);
  inkedCircle(b, W - 9, 6, 2, '#f59e0b', '#fde68a', 0.9);
  if (welded) {
    inkedRoundRect(b, 4, 56, 22, 10, 2, '#64748b', '#cbd5e1', '#334155', 1.2);
    inkedRoundRect(b, W - 26, 56, 22, 10, 2, '#64748b', '#cbd5e1', '#334155', 1.2);
  }
  for (const tx of [6, W - 20]) inkedRoundRect(b, tx, backH - 14, 14, 13, 3, '#18181b', '#3f3f46', undefined, 1.4);
  inkedRoundRect(b, 0, backH - 15, W, 6, 2, '#27272a', '#52525b', '#09090b', 1.3);
  if (!rotten) {
    b.fillStyle = INK;
    b.font = '800 5.6px "Chakra Petch", sans-serif';
    b.textAlign = 'center';
    b.fillText('SCHOOL BUS', W / 2, 4.6);
    b.font = '800 3.6px "Chakra Petch", sans-serif';
    b.fillText('EMERGENCY EXIT', W / 2, backH - 18);
  } else {
    b.fillStyle = rust;
    for (const [rx, ry, rw, rh] of [
      [14, 48, 8, 6],
      [62, 18, 7, 9],
      [40, 60, 10, 4],
    ]) {
      b.beginPath();
      b.ellipse(rx, ry, rw, rh, 0.3, 0, Math.PI * 2);
      b.fill();
    }
    b.fillStyle = blood;
    b.beginPath();
    b.ellipse(W / 2 + 4, 34, 7, 10, 0.2, 0, Math.PI * 2);
    b.fill();
    // a hand on the rear window
    inkedCircle(b, W / 2 - 2, 18, 3.2, '#7c9a6d', '#a3be8c', 0.9);
  }

  // WINDSCREEN (the front of the cabin, above the hood)
  const windH = TPS_BUS.roofH - TPS_BUS.hoodH;
  const [wind, w] = canvas(W, windH);
  inkedRoundRect(w, 1, 1, W - 2, windH - 1, 4, body, bodyHi, bodyLo, 1.6);
  inkedRoundRect(w, 5, 8, W / 2 - 7, windH - 11, 2.5, glass, '#334155', '#0f172a', 1.3);
  inkedRoundRect(w, W / 2 + 2, 8, W / 2 - 7, windH - 11, 2.5, glass, '#334155', '#0f172a', 1.3);
  if (rotten) {
    // smashed glass and infected pressed against it
    for (const fx of [W / 2 - 14, W / 2 + 15]) {
      inkedCircle(w, fx, windH - 10, 4.6, '#7c9a6d', '#a3be8c', 1);
      w.fillStyle = '#ef4444';
      w.fillRect(fx - 2.6, windH - 11.6, 1.6, 1.6);
      w.fillRect(fx + 1, windH - 11.6, 1.6, 1.6);
    }
    w.strokeStyle = 'rgba(214, 211, 209, 0.6)';
    w.lineWidth = 0.8;
    w.beginPath();
    w.moveTo(10, 10);
    w.lineTo(18, 18);
    w.lineTo(14, 26);
    w.moveTo(18, 18);
    w.lineTo(30, 15);
    w.stroke();
  } else {
    w.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    w.lineWidth = 2;
    for (const gx of [9, W / 2 + 6]) {
      w.beginPath();
      w.moveTo(gx + 3, windH - 6);
      w.lineTo(gx + 14, 11);
      w.stroke();
    }
    inkedRoundRect(w, W / 2 - 16, 1.6, 32, 5.4, 1.5, '#18181b', '#3f3f46');
    w.fillStyle = '#fbbf24';
    w.font = '800 4.4px "Chakra Petch", sans-serif';
    w.textAlign = 'center';
    w.fillText('CONVOY', W / 2, 5.6);
  }
  inkedCircle(w, 6, 4.5, 2.2, '#f59e0b', '#fde68a', 0.9);
  inkedCircle(w, W - 6, 4.5, 2.2, rotten ? '#57534e' : '#f59e0b', rotten ? '#78716c' : '#fde68a', 0.9);
  // mirrors
  inkedRoundRect(w, -2, 12, 4, 9, 1.4, '#27272a', '#71717a', undefined, 1);
  inkedRoundRect(w, W - 2, 12, 4, 9, 1.4, '#27272a', '#71717a', undefined, 1);

  // NOSE (the front of the hood): grille, headlights, bumper, plow
  const noseH = TPS_BUS.hoodH - TPS_BUS.bumperH + 4;
  const [nose, n] = canvas(W, noseH);
  inkedRoundRect(n, 1, 1, W - 2, noseH - 12, 5, body, bodyHi, bodyLo, 1.6);
  inkedRoundRect(n, W / 2 - 15, 6, 30, noseH - 22, 2.5, rotten ? '#1c1917' : '#27272a', rotten ? '#44403c' : '#52525b', undefined, 1.3);
  n.strokeStyle = rotten ? '#a8a29e' : '#71717a';
  n.lineWidth = 1;
  for (let gx = W / 2 - 11; gx <= W / 2 + 11; gx += 4.4) {
    n.beginPath();
    n.moveTo(gx, 8);
    n.lineTo(gx, noseH - 18);
    n.stroke();
  }
  if (rotten) {
    // bones stuffed in the grille
    inkedRoundRect(n, W / 2 - 10, 14, 20, 3, 1.5, '#e7e5e4', '#ffffff', undefined, 0.8);
    inkedRoundRect(n, W / 2 - 6, 20, 14, 3, 1.5, '#d6d3d1', '#ffffff', undefined, 0.8);
  }
  inkedCircle(n, 11, noseH - 22, 5, rotten ? '#d9f99d' : '#fef08a', '#ffffff', 1.3);
  inkedCircle(n, W - 11, noseH - 22, 5, rotten ? '#1c1917' : '#fef08a', rotten ? '#44403c' : '#ffffff', 1.3);
  n.fillStyle = blood;
  n.beginPath();
  n.ellipse(W / 2 + 12, 16, 10, 8, -0.3, 0, Math.PI * 2);
  n.fill();
  for (const tx of [6, W - 20]) inkedRoundRect(n, tx, noseH - 14, 14, 13, 3, '#18181b', '#3f3f46', undefined, 1.4);
  inkedRoundRect(n, 0, noseH - 15, W, 7, 2, '#52525b', '#94a3b8', '#18181b', 1.3);
  inkedRoundRect(n, W / 2 - 7, noseH - 14, 14, 5, 1, '#f8fafc', '#ffffff', undefined, 0.8); // plate
  if (spiked || rotten) {
    // plow spikes pointing at whoever is in front
    for (let k = 0; k < 6; k++) {
      const sx = 8 + k * ((W - 16) / 5);
      n.beginPath();
      n.moveTo(sx - 3.4, noseH - 9);
      n.lineTo(sx, noseH - 1);
      n.lineTo(sx + 3.4, noseH - 9);
      n.closePath();
      n.fillStyle = k % 2 ? (rotten ? '#e7e5e4' : '#e2e8f0') : rotten ? '#7f1d1d' : '#dc2626';
      n.fill();
      n.lineWidth = 1;
      n.strokeStyle = INK;
      n.stroke();
    }
  }

  // ROOF: crown, luggage rack, hatch (u along x, across along y)
  const roofL = TPS_BUS.cabinFront - TPS_BUS.back;
  const [roof, r] = canvas(roofL, W);
  inkedRoundRect(r, 1, 1, roofL - 2, W - 2, 6, rotten ? '#a6a659' : '#facc15', rotten ? '#c4c47a' : '#fef08a', rotten ? '#5c5c28' : '#eab308', 1.6);
  r.strokeStyle = INK;
  r.lineWidth = 1.4;
  r.strokeRect(4, W / 2 - 18, 56, 36); // rack
  r.lineWidth = 0.8;
  for (let rx = 12; rx < 60; rx += 8) {
    r.beginPath();
    r.moveTo(rx, W / 2 - 18);
    r.lineTo(rx, W / 2 + 18);
    r.stroke();
  }
  inkedRoundRect(r, 74, W / 2 - 12, 24, 24, 3, rotten ? '#1a2e05' : '#57534e', rotten ? '#3f6212' : '#a8a29e', '#1c1917', 1.3); // hatch
  if (rotten) {
    r.fillStyle = rust;
    for (const [rx, ry, rw, rh] of [
      [30, 14, 12, 7],
      [100, 62, 9, 8],
      [60, 70, 14, 5],
    ]) {
      r.beginPath();
      r.ellipse(rx, ry, rw, rh, 0.4, 0, Math.PI * 2);
      r.fill();
    }
  }

  // HOOD TOP
  const hoodL = TPS_BUS.nose - TPS_BUS.cabinFront;
  const [hood, h] = canvas(hoodL, W);
  inkedRoundRect(h, 0.5, 1, hoodL - 1, W - 2, 4, body, bodyHi, bodyLo, 1.5);
  h.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  h.lineWidth = 1;
  for (let vy = W / 2 - 10; vy <= W / 2 + 10; vy += 5) {
    h.beginPath();
    h.moveTo(8, vy);
    h.lineTo(hoodL - 8, vy);
    h.stroke();
  }
  if (rotten) {
    h.fillStyle = blood;
    h.beginPath();
    h.ellipse(hoodL / 2, W / 2 + 10, 9, 12, 0.3, 0, Math.PI * 2);
    h.fill();
  }

  const f = { back, wind, nose, roof, hood };
  faceCache.set(key, f);
  return f;
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------
/**
 * Maps the part (sx, sy, sw, sh) of an image onto a quad in the world (top-left, top-right,
 * bottom-left, bottom-right), a vertical strip at a time so it bends with the perspective.
 */
function texQuad(
  ctx: CanvasRenderingContext2D,
  cam: TpsCam,
  img: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  p00: P3,
  p10: P3,
  p01: P3,
  p11: P3,
  strips: number
) {
  const lerp = (a: P3, b: P3, t: number): P3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, h: a.h + (b.h - a.h) * t });
  for (let i = 0; i < strips; i++) {
    const t0 = i / strips;
    const t1 = (i + 1) / strips;
    const tA = lerp(p00, p10, t0);
    const tB = lerp(p00, p10, t1);
    const bA = lerp(p01, p11, t0);
    const bB = lerp(p01, p11, t1);
    const a = tpsProject(cam, tA.x, tA.y, tA.h);
    const b = tpsProject(cam, tB.x, tB.y, tB.h);
    const c = tpsProject(cam, bA.x, bA.y, bA.h);
    const d = tpsProject(cam, bB.x, bB.y, bB.h);
    if (!a || !b || !c || !d) continue;
    const srcX = sx + sw * t0;
    const srcW = sw * (t1 - t0);
    // (top edge from a to b; the left edge from a to c, leaning toward the right edge's lean)
    const lx = (c.sx - a.sx + (d.sx - b.sx)) / 2;
    const ly = (c.sy - a.sy + (d.sy - b.sy)) / 2;
    ctx.save();
    ctx.transform((b.sx - a.sx) / srcW, (b.sy - a.sy) / srcW, lx / sh, ly / sh, a.sx, a.sy);
    // (a hair wider than the strip so the seams never show)
    ctx.drawImage(img, srcX, sy, srcW, sh, 0, 0, srcW * 1.04 + 0.4, sh);
    ctx.restore();
  }
}

/** Draws a bus as a 3D model. Returns its screen top (for a health bar) or null when out of view. */
export function drawTpsBus(ctx: CanvasRenderingContext2D, cam: TpsCam, depthW: number, st: TpsBusState) {
  const f0 = faces(st.kind, st.spiked, st.welded);
  const f = st.flash
    ? { back: flashOf(f0.back), wind: flashOf(f0.wind), nose: flashOf(f0.nose), roof: flashOf(f0.roof), hood: flashOf(f0.hood) }
    : f0;
  const side = sideArt(st, st.kind);
  const B = TPS_BUS;
  const halfW = B.width / 2;
  const shake = st.ramming ? (Math.random() - 0.5) * 2.4 : 0;
  // ground point at (u along the hood, v across to its right), height h → world point
  const P = (u: number, v: number, h: number): P3 => ({
    x: st.cx + shake + st.dir * u,
    y: st.cy + (st.dir * v) / depthW,
    h,
  });
  // the camera in the bus's own frame
  const camU = (cam.x - st.cx) * st.dir;
  const camV = (cam.z - st.cy * depthW) * st.dir;
  const camH = cam.h;
  const S = K; // source pixels per art unit

  // FAR → NEAR doesn't matter for a box: draw the faces that look at the camera
  // Back / windscreen / nose / hood top
  if (camU < B.back) {
    texQuad(ctx, cam, f.back, 0, 0, f.back.width, f.back.height, P(B.back, -halfW, B.roofH), P(B.back, halfW, B.roofH), P(B.back, -halfW, 0), P(B.back, halfW, 0), 4);
  }
  if (camH > B.hoodH && camU > B.cabinFront) {
    texQuad(ctx, cam, f.hood, 0, 0, f.hood.width, f.hood.height, P(B.cabinFront, -halfW, B.hoodH), P(B.nose, -halfW, B.hoodH), P(B.cabinFront, halfW, B.hoodH), P(B.nose, halfW, B.hoodH), 3);
  }
  if (camU > B.cabinFront) {
    texQuad(ctx, cam, f.wind, 0, 0, f.wind.width, f.wind.height, P(B.cabinFront, halfW, B.roofH), P(B.cabinFront, -halfW, B.roofH), P(B.cabinFront, halfW, B.hoodH), P(B.cabinFront, -halfW, B.hoodH), 4);
  }
  if (camU > B.nose) {
    texQuad(ctx, cam, f.nose, 0, 0, f.nose.width, f.nose.height, P(B.nose, halfW, B.hoodH), P(B.nose, -halfW, B.hoodH), P(B.nose, halfW, 0), P(B.nose, -halfW, 0), 4);
  }
  // Long sides: the side art as the road game shows it (seen from the bus's right-hand side the
  // hood is on the viewer's right) and the mirrored art from the other side, lettering readable
  const sx0 = 0;
  const sy0 = (ART.roofTop - 1 - ART.top) * S;
  const sw = side.right.width;
  const sh = (ART.ground - (ART.roofTop - 1)) * S;
  const uA = ART.x0 - ART.mid;
  const uB = ART.x1 - ART.mid;
  const hTop = ART.ground - (ART.roofTop - 1);
  if (camV > halfW) {
    texQuad(ctx, cam, side.right, sx0, sy0, sw, sh, P(uA, halfW, hTop), P(uB, halfW, hTop), P(uA, halfW, 0), P(uB, halfW, 0), 12);
  } else if (camV < -halfW) {
    texQuad(ctx, cam, side.left, sx0, sy0, sw, sh, P(uB, -halfW, hTop), P(uA, -halfW, hTop), P(uB, -halfW, 0), P(uA, -halfW, 0), 12);
  }
  // Roof
  if (camH > B.roofH) {
    texQuad(ctx, cam, f.roof, 0, 0, f.roof.width, f.roof.height, P(B.back, -halfW, B.roofH), P(B.cabinFront, -halfW, B.roofH), P(B.back, halfW, B.roofH), P(B.cabinFront, halfW, B.roofH), 6);
  }
  // What rides on the roof (Bill, the drum and crate / the infected in the hatch), built in 3D
  drawRoofRiders(ctx, cam, st, P, camU, camV, camH);
  return tpsProject(cam, st.cx, st.cy, B.roofH + 44);
}

// ---------------------------------------------------------------------------------------------
// Roof riders: small solid shapes (boxes, upright cylinders, balls, rods) in the bus's frame
// ---------------------------------------------------------------------------------------------
type BusPt = (u: number, v: number, h: number) => P3;
interface Scr {
  sx: number;
  sy: number;
  s: number;
}
const ROOF = TPS_BUS.roofH;
/** Bill in the roof hatch: his spot (u along the hood, v across), and his rifle's length. */
const BILL = { u: 11, v: 0, rifle: 26, shoulderH: ROOF + 9 };

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${ch((n >> 16) & 255)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

/** Which way Bill's rifle points, in the bus's frame (unit vector along u, v). */
function billDir(st: TpsBusState, depthW: number) {
  if (!st.billAim) return { du: 1, dv: 0.25 };
  const du = (st.billAim.x - st.cx) * st.dir - BILL.u;
  const dv = (st.billAim.y - st.cy) * depthW * st.dir - BILL.v;
  const l = Math.hypot(du, dv);
  return l > 1 ? { du: du / l, dv: dv / l } : { du: 1, dv: 0 };
}

/** THIRD PERSON: the tip of Bill's rifle in the world (shots leave from it). */
export function tpsBillMuzzle(st: TpsBusState, depthW: number): P3 {
  const d = billDir(st, depthW);
  const u = BILL.u + d.du * (BILL.rifle + 4) - d.dv * 4;
  const v = BILL.v + d.dv * (BILL.rifle + 4) + d.du * 4;
  return { x: st.cx + st.dir * u, y: st.cy + (st.dir * v) / depthW, h: BILL.shoulderH };
}

function drawRoofRiders(
  ctx: CanvasRenderingContext2D,
  cam: TpsCam,
  st: TpsBusState,
  P: BusPt,
  camU: number,
  camV: number,
  camH: number
) {
  const fl = st.flash;
  const col = (c: string) => (fl ? '#ffffff' : c);
  const pr = (u: number, v: number, h: number): Scr | null => {
    const q = P(u, v, h);
    return tpsProject(cam, q.x, q.y, q.h);
  };
  const dist = (u: number, v: number, h: number) => Math.hypot(u - camU, v - camV, h - camH);
  const poly = (pts: (Scr | null)[], fill: string, lw: number, ink = true) => {
    if (pts.some((q) => !q)) return;
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q!.sx, q!.sy) : ctx.moveTo(q!.sx, q!.sy)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (ink) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  };
  const lwAt = (u: number, v: number, h: number, w: number) => Math.max(0.6, w * (pr(u, v, h)?.s ?? 0.3));
  /** A box from (u0, v0, h0) to (u1, v1, h1): the faces the camera sees, lit from above. */
  const box = (u0: number, u1: number, v0: number, v1: number, h0: number, h1: number, c: string) => {
    const lw = lwAt((u0 + u1) / 2, (v0 + v1) / 2, h1, 1.1);
    const base = col(c);
    if (camU < u0) poly([pr(u0, v0, h1), pr(u0, v1, h1), pr(u0, v1, h0), pr(u0, v0, h0)], fl ? base : shade(c, -0.18), lw);
    if (camU > u1) poly([pr(u1, v0, h1), pr(u1, v1, h1), pr(u1, v1, h0), pr(u1, v0, h0)], fl ? base : shade(c, -0.08), lw);
    if (camV < v0) poly([pr(u0, v0, h1), pr(u1, v0, h1), pr(u1, v0, h0), pr(u0, v0, h0)], fl ? base : shade(c, -0.25), lw);
    if (camV > v1) poly([pr(u0, v1, h1), pr(u1, v1, h1), pr(u1, v1, h0), pr(u0, v1, h0)], base, lw);
    if (camH > h1) poly([pr(u0, v0, h1), pr(u1, v0, h1), pr(u1, v1, h1), pr(u0, v1, h1)], fl ? base : shade(c, 0.22), lw);
  };
  /** An upright cylinder: its side (shaded round) and its top. */
  const cyl = (u: number, v: number, r: number, h0: number, h1: number, c: string, top: string, ribs: number[] = []) => {
    const N = 16;
    const lw = lwAt(u, v, h1, 1.1);
    const toCam = Math.atan2(camV - v, camU - u);
    const vis: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      if (Math.cos(a - toCam) > 0) vis.push(i);
    }
    // (start the visible run where it begins, so it is one strip)
    while (vis.length && vis.length < N && vis[0] === 0 && vis[vis.length - 1] === N - 1) vis.unshift(vis.pop()! - N);
    const ring = (i: number, h: number) => {
      const a = (i / N) * Math.PI * 2;
      return pr(u + Math.cos(a) * r, v + Math.sin(a) * r, h);
    };
    for (const i of vis) {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      const lit = Math.cos(a - toCam - 0.7);
      poly([ring(i, h1), ring(i + 1, h1), ring(i + 1, h0), ring(i, h0)], fl ? '#ffffff' : shade(c, lit * 0.22 - 0.06), 0, false);
    }
    if (vis.length) {
      const first = vis[0];
      const last = vis[vis.length - 1] + 1;
      for (const hr of ribs) {
        const pts: (Scr | null)[] = [];
        for (let i = first; i <= last; i++) pts.push(ring(i, hr));
        if (pts.every((q) => q)) {
          ctx.beginPath();
          pts.forEach((q, k) => (k ? ctx.lineTo(q!.sx, q!.sy) : ctx.moveTo(q!.sx, q!.sy)));
          ctx.lineWidth = lw * 0.8;
          ctx.strokeStyle = INK;
          ctx.stroke();
        }
      }
      const outline: (Scr | null)[] = [];
      for (let i = first; i <= last; i++) outline.push(ring(i, h1));
      for (let i = last; i >= first; i--) outline.push(ring(i, h0));
      if (outline.every((q) => q)) {
        ctx.beginPath();
        outline.forEach((q, k) => (k ? ctx.lineTo(q!.sx, q!.sy) : ctx.moveTo(q!.sx, q!.sy)));
        ctx.closePath();
        ctx.lineWidth = lw;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    }
    if (camH > h1) {
      const pts: (Scr | null)[] = [];
      for (let i = 0; i < N; i++) pts.push(ring(i, h1));
      poly(pts, col(top), lw);
    }
  };
  const ball = (u: number, v: number, h: number, r: number, c: string, hi: string) => {
    const q = pr(u, v, h);
    if (!q) return null;
    const R = Math.max(0.8, r * q.s);
    ctx.beginPath();
    ctx.arc(q.sx, q.sy, R, 0, Math.PI * 2);
    ctx.fillStyle = col(c);
    ctx.fill();
    ctx.lineWidth = Math.max(0.6, 1.1 * q.s);
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (!fl) {
      ctx.beginPath();
      ctx.arc(q.sx - R * 0.3, q.sy - R * 0.35, R * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = hi;
      ctx.fill();
    }
    return { q, R };
  };
  const rod = (a: P3, b: P3, w: number, c: string) => {
    const qa = pr(a.x, a.y, a.h);
    const qb = pr(b.x, b.y, b.h);
    if (!qa || !qb) return;
    const W = Math.max(0.8, w * (qa.s + qb.s) * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(qa.sx, qa.sy);
    ctx.lineTo(qb.sx, qb.sy);
    ctx.strokeStyle = INK;
    ctx.lineWidth = W + Math.max(1, 1.8 * qa.s);
    ctx.stroke();
    ctx.strokeStyle = col(c);
    ctx.lineWidth = W;
    ctx.stroke();
  };
  // (rods and balls take bus-frame points: x = u, y = v, h)
  const at = (u: number, v: number, h: number): P3 => ({ x: u, y: v, h });

  const parts: { d: number; draw: () => void }[] = [];
  if (st.kind === 'convoy') {
    // Luggage rack (rails on short legs) with the red drum and the military crate on it
    parts.push({
      d: dist(-48, 0, ROOF) + 60,
      draw: () => {
        const h = ROOF + 4;
        const c = '#3f3f46';
        for (const [u, v] of [[-76, -32], [-22, -32], [-76, 32], [-22, 32]]) rod(at(u, v, ROOF), at(u, v, h), 1.4, c);
        rod(at(-76, -32, h), at(-22, -32, h), 1.6, c);
        rod(at(-76, 32, h), at(-22, 32, h), 1.6, c);
        rod(at(-76, -32, h), at(-76, 32, h), 1.6, c);
        rod(at(-22, -32, h), at(-22, 32, h), 1.6, c);
        for (const u of [-58, -40]) rod(at(u, -32, h), at(u, 32, h), 1.2, c);
      },
    });
    parts.push({
      d: dist(-64, -14, ROOF + 14),
      draw: () => {
        cyl(-64, -14, 9, ROOF + 4, ROOF + 24, '#dc2626', '#f87171', [ROOF + 10, ROOF + 17]);
        // hazard diamond on the side facing the camera
        const a = Math.atan2(camV + 14, camU + 64);
        const c = pr(-64 + Math.cos(a) * 9.2, -14 + Math.sin(a) * 9.2, ROOF + 13.5);
        if (c && !fl) {
          const r = 3.4 * c.s;
          ctx.beginPath();
          ctx.moveTo(c.sx, c.sy - r);
          ctx.lineTo(c.sx + r * 0.9, c.sy);
          ctx.lineTo(c.sx, c.sy + r);
          ctx.lineTo(c.sx - r * 0.9, c.sy);
          ctx.closePath();
          ctx.fillStyle = '#fde047';
          ctx.fill();
          ctx.lineWidth = Math.max(0.5, 0.9 * c.s);
          ctx.strokeStyle = INK;
          ctx.stroke();
        }
      },
    });
    parts.push({ d: dist(-41, 10, ROOF + 9), draw: () => box(-51, -31, 2, 18, ROOF + 4, ROOF + 14, '#4d5c3b') });
    // Sheriff Bill in the roof hatch, his rifle toward what he shoots
    const bd = billDir(st, cam.depthW);
    const rec = st.billFiring > 0 ? -2.8 : 0;
    const bu = BILL.u + bd.du * rec;
    const bv = BILL.v + bd.dv * rec;
    parts.push({
      d: dist(BILL.u, BILL.v, ROOF + 10),
      draw: () => {
        box(BILL.u - 13, BILL.u + 11, -12, 12, ROOF, ROOF + 3, '#eab308'); // hatch rim
        // (across = to Bill's left, the side his rifle is held)
        const su = bu - bd.dv * 4;
        const sv = bv + bd.du * 4;
        const tipU = su + bd.du * BILL.rifle;
        const tipV = sv + bd.dv * BILL.rifle;
        const gripBack = at(su - bd.du * 5, sv - bd.dv * 5, BILL.shoulderH);
        const tip = at(tipU, tipV, BILL.shoulderH);
        const rifleFar = dist(tipU, tipV, BILL.shoulderH) > dist(bu, bv, BILL.shoulderH);
        const rifle = () => {
          rod(gripBack, tip, 3.0, '#334155');
          rod(at(su + bd.du * 4, sv + bd.dv * 4, BILL.shoulderH), at(su + bd.du * 4, sv + bd.dv * 4, BILL.shoulderH - 4), 2.2, '#57534e');
          if (st.billFiring > 0) {
            ball(tipU + bd.du * 5, tipV + bd.dv * 5, BILL.shoulderH, 5, '#f97316', '#fef08a');
          }
        };
        if (rifleFar) rifle();
        cyl(bu, bv, 6, ROOF + 1, ROOF + 13, '#57534e', '#78716c'); // coat
        // arms out to the rifle
        rod(at(bu + bd.dv * 5, bv - bd.du * 5, ROOF + 11), at(su + bd.du * 9, sv + bd.dv * 9, BILL.shoulderH - 1), 2.6, '#57534e');
        rod(at(su, sv, ROOF + 11), at(su + bd.du * 2, sv + bd.dv * 2, BILL.shoulderH - 1), 2.6, '#57534e');
        ball(bu, bv, ROOF + 18, 5, '#f2b888', '#fed7aa'); // head
        cyl(bu, bv, 9.5, ROOF + 21.5, ROOF + 23, '#e7e5e4', '#ffffff'); // hat brim
        cyl(bu, bv, 5.5, ROOF + 23, ROOF + 28.5, '#f8fafc', '#ffffff'); // crown
        if (!rifleFar) rifle();
      },
    });
  } else {
    // Infested Bus: the torn hatch with two heads in it, and arms clawing out of the roof
    parts.push({
      d: dist(-14, 0, ROOF + 6),
      draw: () => {
        box(-27, -1, -10, 10, ROOF, ROOF + 4, '#3f6212');
        const heads: [number, number, number, number, string][] = [
          [-20, -3, ROOF + 8, 5, '#7c9a6d'],
          [-8, 3, ROOF + 7.5, 4.6, '#6d8764'],
        ];
        heads.sort((a, b) => dist(b[0], b[1], b[2]) - dist(a[0], a[1], a[2]));
        for (const [u, v, h, r, c] of heads) {
          const hb = ball(u, v, h, r, c, '#a3be8c');
          if (hb && !fl) {
            ctx.fillStyle = '#ef4444';
            const e = Math.max(0.9, 1.4 * hb.q.s);
            ctx.fillRect(hb.q.sx - hb.R * 0.45 - e / 2, hb.q.sy - hb.R * 0.15, e, e);
            ctx.fillRect(hb.q.sx + hb.R * 0.25 - e / 2, hb.q.sy - hb.R * 0.15, e, e);
          }
        }
      },
    });
    for (let k = 0; k < 3; k++) {
      const u0 = -59 + k * 30;
      const v0 = [-14, 9, -5][k];
      const reach = Math.sin(st.time * 4 + k * 1.7) * 3;
      const rot = -0.5 + k * 0.45 + Math.sin(st.time * 3 + k) * 0.15;
      const len = 15 + reach;
      const tu = u0 + Math.sin(rot) * len;
      const tv = v0 + Math.sin(rot * 1.7 + k) * 3;
      const th = ROOF + Math.cos(rot) * len;
      parts.push({
        d: dist(u0, v0, ROOF + 8),
        draw: () => {
          rod(at(u0, v0, ROOF), at(tu, tv, th), 4.0, '#7c9a6d');
          ball(tu, tv, th + 1, 2.6, '#7c9a6d', '#a3be8c');
        },
      });
    }
  }
  parts.sort((a, b) => b.d - a.d);
  ctx.save();
  ctx.lineJoin = 'round';
  for (const p of parts) p.draw();
  ctx.restore();
}

/** Health bar (and the Infested Bus's name) over a bus model, at the screen point `at`. */
export function drawTpsBusBar(ctx: CanvasRenderingContext2D, at: { sx: number; sy: number; s: number }, st: TpsBusState) {
  const ratio = Math.max(0, st.hp / Math.max(1, st.maxHp));
  const k = Math.max(0.55, Math.min(1.3, at.s * 1.6));
  const barW = (st.kind === 'convoy' ? 60 : 80) * k;
  const barH = 6 * k;
  const x = at.sx - barW / 2;
  const y = at.sy;
  inkedRoundRect(ctx, x, y, barW, barH, 2.5, '#09090b');
  if (ratio > 0) {
    const col =
      st.kind === 'infested' ? '#dc2626' : ratio >= 0.85 ? '#22c55e' : ratio >= 0.45 ? '#eab308' : '#ef4444';
    inkedRoundRect(ctx, x + 1, y + 1, Math.max(3, (barW - 2) * ratio), barH - 2, 1.8, col, '#ffffff');
  }
  if (st.kind === 'infested') {
    ctx.save();
    ctx.font = `800 ${(7 * k).toFixed(1)}px "Chakra Petch", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    ctx.strokeText('🚌 BUS INFESTADO', at.sx, y - 3);
    ctx.fillStyle = '#bef264';
    ctx.fillText('🚌 BUS INFESTADO', at.sx, y - 3);
    ctx.restore();
  }
}
