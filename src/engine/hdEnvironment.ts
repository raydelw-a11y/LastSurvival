import { BiomeType } from '../types/game';
import { INK, inkedCircle, inkedRoundRect } from './hdAtlas';

export const LOGICAL_WIDTH = 720; // Camera viewport width (what fits on screen)
export const LOGICAL_HEIGHT = 336;
/** The battlefield is 2x wider than the screen; a camera scrolls across it. */
export const WORLD_WIDTH = 1440;
/** Extra road depth added below the original band: the camera also scrolls vertically over it. */
export const ROAD_EXTRA_DEPTH = 84;
/** Full world height (the screen shows LOGICAL_HEIGHT of it at a time). */
/** Extra verge below the road so the camera can lift the bottom lane clear of the unit cards. */
export const BOTTOM_VERGE_EXTRA = 24;
export const WORLD_HEIGHT = LOGICAL_HEIGHT + ROAD_EXTRA_DEPTH + BOTTOM_VERGE_EXTRA;
export const ROAD_Y_MAX = 278 + ROAD_EXTRA_DEPTH;
export const ROAD_Y_MIN = 98; // road band is ROAD_Y_MIN..ROAD_Y_MAX (264 px deep)
/** Refinery flare stacks of the junkyard skyline (baked towers + live flames share these). */
const JUNKYARD_STACKS = [303, 331, 513, 840, 1215];
/** How far the horizon scenery (guardrail, trees, buildings) moved up to make room. */
const HORIZON_SHIFT = 180 - ROAD_Y_MIN; // 49

/**
 * Battlefield geometry. NORMAL is the highway (bus at the left end); SIEGE is a larger stretch of
 * open country with the bus parked in the middle, seen from further away so every side can be watched.
 */
export interface FieldGeom {
  /** World size in logical px. */
  w: number;
  h: number;
  /** Walkable band (top / bottom of the ground the units can stand on). */
  yMin: number;
  yMax: number;
  /** Camera zoom: 1 = normal, below 1 shows more of the map. */
  zoom: number;
  /** Resolution of the offscreen background bake (px per world px). */
  bakeScale: number;
  /** Bus in the middle, infected arriving from every side. */
  siege: boolean;
}
// bakeScale 2.5 → 3600x1110 crisp offscreen cache of the highway
export const NORMAL_FIELD: FieldGeom = {
  w: WORLD_WIDTH,
  h: WORLD_HEIGHT,
  yMin: ROAD_Y_MIN,
  yMax: ROAD_Y_MAX,
  zoom: 1,
  bakeScale: 2.5,
  siege: false,
};
// A lower bake scale is enough here: the zoomed-out camera never magnifies it
export const SIEGE_FIELD: FieldGeom = {
  w: 1800,
  h: 1130,
  // No horizon here: the ground fills the whole map (the margins are what the HUD covers)
  yMin: 58,
  yMax: 1012,
  zoom: 0.62,
  bakeScale: 1.6,
  siege: true,
};
const bakedBiomeCache = new Map<string, HTMLCanvasElement>();

export function syncCanvasHiDPI(
  canvas: HTMLCanvasElement,
  logicalW: number,
  logicalH: number,
  maxDpr = 2.75
): CanvasRenderingContext2D | null {
  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const dpr = Math.min(maxDpr, Math.max(1.5, rawDpr));
  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

function hash32(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function drawSoftShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.34
) {
  ctx.save();
  ctx.fillStyle = `rgba(10, 10, 14, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(0.8, ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderOilDrumHD(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dark: string,
  mid: string,
  hi = '#94a3b8',
  dmgState: 0 | 1 | 2 = 0,
  isExplosive = false
) {
  drawSoftShadow(ctx, x + 9, y + 21, 9.5, 3.2, 0.36);
  ctx.save();
  if (dmgState >= 2) {
    ctx.translate(x + 9, y + 11);
    ctx.rotate(0.08);
    ctx.translate(-(x + 9), -(y + 11));
  }
  inkedRoundRect(ctx, x, y + 2, 18, 19, 3, mid, hi, dark, 1.4);
  // Top oval rim
  ctx.beginPath();
  ctx.ellipse(x + 9, y + 3.2, 8.6, 2.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = hi;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Horizontal steel ribs
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  for (const ry of [y + 8.5, y + 14.5]) {
    ctx.beginPath();
    ctx.moveTo(x + 0.8, ry);
    ctx.lineTo(x + 17.2, ry);
    ctx.stroke();
  }

  if (isExplosive) {
    // Yellow hazard diamond
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(x + 9, y + 9);
    ctx.lineTo(x + 12.5, y + 12.2);
    ctx.lineTo(x + 9, y + 15.4);
    ctx.lineTo(x + 5.5, y + 12.2);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  if (dmgState >= 1) {
    ctx.fillStyle = isExplosive ? '#18181b' : '#0f172a';
    ctx.beginPath();
    ctx.arc(x + 6, y + 11, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPineTreeHD(ctx: CanvasRenderingContext2D, x: number, baseY: number, scale: number, tint: string, dark: string) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);
  inkedRoundRect(ctx, -3, -14, 6, 15, 1.2, '#451a03', '#78350f', '#270e02', 1.1);
  for (let tier = 0; tier < 3; tier++) {
    const w = 28 - tier * 5.5;
    const yTop = -48 - tier * 12;
    const yBot = -12 - tier * 13;
    ctx.beginPath();
    ctx.moveTo(0, yTop);
    ctx.lineTo(w * 0.5, yBot);
    ctx.lineTo(-w * 0.5, yBot);
    ctx.closePath();
    ctx.fillStyle = tier % 2 === 0 ? tint : dark;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  ctx.restore();
}

function drawWreckedSedanHD(ctx: CanvasRenderingContext2D, x: number, y: number, bodyCol: string, roofCol: string) {
  drawSoftShadow(ctx, x + 31, y + 23, 33, 5.5, 0.4);
  inkedRoundRect(ctx, x, y + 8, 62, 14, 4, bodyCol, roofCol, '#18181b', 1.4);
  inkedRoundRect(ctx, x + 12, y, 34, 11, 4, roofCol, '#f8fafc', bodyCol, 1.3);
  inkedRoundRect(ctx, x + 15, y + 2, 12, 6.5, 1.5, '#1e293b', '#64748b');
  inkedRoundRect(ctx, x + 29, y + 2, 13, 6.5, 1.5, '#0f172a', '#475569');
  inkedCircle(ctx, x + 13, y + 21, 5.8, '#18181b', '#52525b');
  inkedCircle(ctx, x + 48, y + 21, 5.8, '#18181b', '#52525b');
}

/**
 * SIEGE ground: open country in every direction — no roads and no horizon. The bus is camped in
 * the middle of it and the rim fades into the dark, which is where the infected walk out of.
 */
function bakeSiegeGround(ctx: CanvasRenderingContext2D, biome: BiomeType, seed: number, field: FieldGeom) {
  const W = field.w;
  const H = field.h;
  const cx = W / 2;
  const cy = (field.yMin + field.yMax) / 2;
  const pal =
    biome === 'graveyard'
      ? { base: '#1c2430', dark: '#121924', light: '#2a3646', tuft: '#3b4d66', rock: '#475569', rockHi: '#7c8ba1' }
      : biome === 'forest_highway'
      ? { base: '#38472f', dark: '#27341f', light: '#4a5d3b', tuft: '#6c8c58', rock: '#6b7280', rockHi: '#a8b0bc' }
      : biome === 'farm_crossing'
      ? { base: '#5b4a2d', dark: '#44361f', light: '#74603a', tuft: '#a8923f', rock: '#78716c', rockHi: '#b5ada6' }
      : { base: '#453a31', dark: '#31281f', light: '#5a4c3f', tuft: '#7a6a5c', rock: '#52525b', rockHi: '#8b8b95' };
  /** Is (x, y) inside the trampled camp around the bus? (kept clear of scenery) */
  const inCamp = (x: number, y: number, pad = 0) =>
    ((x - cx) / (215 + pad)) ** 2 + ((y - cy) / (125 + pad)) ** 2 < 1;

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, W, H);

  // Broad patches of lighter and darker ground so the plain does not look flat
  for (let i = 0; i < 110; i++) {
    const px = hash32(i, 71, seed) % W;
    const py = hash32(i, 72, seed) % H;
    ctx.globalAlpha = 0.16 + (hash32(i, 73, seed) % 14) / 100;
    ctx.fillStyle = i % 2 === 0 ? pal.light : pal.dark;
    ctx.beginPath();
    ctx.ellipse(px, py, 70 + (hash32(i, 74, seed) % 150), 26 + (hash32(i, 75, seed) % 50), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Fine mottling
  for (let i = 0; i < 620; i++) {
    const px = hash32(i, 51, seed) % W;
    const py = hash32(i, 52, seed) % H;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(0, 0, 0, 0.11)' : i % 3 === 1 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.06)';
    ctx.beginPath();
    ctx.ellipse(px, py, 14 + (i % 24), 4 + (i % 7), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Biome ground cover (all of it flat: units walk over it)
  if (biome === 'farm_crossing') {
    // Ploughed plots with furrows
    for (let f = 0; f < 9; f++) {
      const fx = 60 + (hash32(f, 81, seed) % (W - 420));
      const fy = 70 + (hash32(f, 82, seed) % (H - 300));
      const fw = 220 + (hash32(f, 83, seed) % 160);
      const fh = 110 + (hash32(f, 84, seed) % 80);
      if (inCamp(fx + fw / 2, fy + fh / 2, 190)) continue;
      ctx.fillStyle = 'rgba(58, 42, 22, 0.42)';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.strokeStyle = 'rgba(160, 130, 62, 0.35)';
      ctx.lineWidth = 1.6;
      for (let ry = fy + 6; ry < fy + fh - 2; ry += 9) {
        ctx.beginPath();
        ctx.moveTo(fx + 4, ry);
        ctx.lineTo(fx + fw - 4, ry + ((hash32(f, ry, seed) % 5) - 2));
        ctx.stroke();
      }
    }
  } else if (biome === 'junkyard_city') {
    // Cracked concrete slabs, oil puddles and half-buried tyres
    for (let f = 0; f < 34; f++) {
      const fx = hash32(f, 81, seed) % W;
      const fy = hash32(f, 82, seed) % H;
      if (inCamp(fx, fy, 40)) continue;
      const fw = 46 + (hash32(f, 83, seed) % 70);
      ctx.fillStyle = 'rgba(113, 113, 122, 0.3)';
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.rect(fx, fy, fw, fw * 0.42);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx + fw * 0.3, fy);
      ctx.lineTo(fx + fw * 0.45, fy + fw * 0.2);
      ctx.lineTo(fx + fw * 0.38, fy + fw * 0.42);
      ctx.stroke();
    }
    for (let f = 0; f < 46; f++) {
      const fx = hash32(f, 85, seed) % W;
      const fy = hash32(f, 86, seed) % H;
      if (inCamp(fx, fy, 20)) continue;
      if (f % 2 === 0) {
        ctx.fillStyle = 'rgba(10, 10, 14, 0.5)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 16 + (f % 14), 5 + (f % 5), 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 9, 4.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (biome === 'graveyard') {
    // Sunken grave slabs and freshly turned earth
    for (let f = 0; f < 60; f++) {
      const fx = hash32(f, 81, seed) % W;
      const fy = hash32(f, 82, seed) % H;
      if (inCamp(fx, fy, 30)) continue;
      if (f % 3 === 0) {
        ctx.fillStyle = 'rgba(10, 14, 22, 0.5)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 20, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        inkedRoundRect(ctx, fx, fy, 24, 11, 2, '#334155', '#475569', '#0f172a', 1.1);
      }
    }
  } else {
    // Forest clearing: fallen leaves, moss and bare earth
    for (let f = 0; f < 240; f++) {
      const fx = hash32(f, 81, seed) % W;
      const fy = hash32(f, 82, seed) % H;
      ctx.fillStyle = f % 4 === 0 ? 'rgba(180, 120, 50, 0.32)' : f % 4 === 1 ? 'rgba(96, 140, 70, 0.28)' : 'rgba(40, 30, 20, 0.2)';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 3 + (f % 6), 1.6 + (f % 3), (f % 7) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The camp: ground trampled bare around the bus, and the ruts it left driving in from the west
  const camp = ctx.createRadialGradient(cx, cy, 30, cx, cy, 215);
  camp.addColorStop(0, 'rgba(20, 16, 12, 0.34)');
  camp.addColorStop(0.7, 'rgba(20, 16, 12, 0.2)');
  camp.addColorStop(1, 'rgba(20, 16, 12, 0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.58);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = camp;
  ctx.beginPath();
  ctx.arc(cx, cy, 215, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(12, 10, 8, 0.3)';
  ctx.lineWidth = 4;
  for (const off of [26, 48]) {
    ctx.beginPath();
    ctx.moveTo(-10, cy + 150 + off);
    ctx.bezierCurveTo(W * 0.14, cy + 170 + off, W * 0.27, cy - 20 + off, cx - 110, cy + off);
    ctx.stroke();
  }

  // Grass tufts / dry weeds everywhere but the camp
  ctx.strokeStyle = pal.tuft;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 900; i++) {
    const px = hash32(i, 61, seed) % W;
    const py = 8 + (hash32(i, 62, seed) % (H - 10));
    if (inCamp(px, py, -40)) continue;
    ctx.beginPath();
    ctx.moveTo(px - 3, py);
    ctx.lineTo(px - 4.5, py - 5);
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - 6.5);
    ctx.moveTo(px + 3, py);
    ctx.lineTo(px + 4.5, py - 4.5);
    ctx.stroke();
  }
  // Stones
  for (let i = 0; i < 150; i++) {
    const px = hash32(i, 91, seed) % W;
    const py = 10 + (hash32(i, 92, seed) % (H - 20));
    if (inCamp(px, py)) continue;
    const r = 2.5 + (hash32(i, 93, seed) % 5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(px + 1, py + r * 0.5, r * 1.15, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.rock;
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.rockHi;
    ctx.beginPath();
    ctx.ellipse(px - r * 0.25, py - r * 0.2, r * 0.45, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The edge of the map: whatever stands there is what the infected come out from behind
  for (let i = 0; i < 64; i++) {
    const along = hash32(i, 95, seed);
    const side = i % 4;
    const depth = 6 + (hash32(i, 96, seed) % 40);
    const ex = side === 0 ? depth : side === 1 ? W - depth : 30 + (along % (W - 60));
    const ey = side === 2 ? 34 + depth : side === 3 ? H - 6 - depth * 0.5 : 40 + (along % (H - 70));
    if (biome === 'forest_highway') {
      drawPineTreeHD(ctx, ex, ey, 0.8 + (hash32(i, 97, seed) % 40) / 100, '#244735', '#173023');
    } else if (biome === 'graveyard') {
      inkedRoundRect(ctx, ex - 7, ey - 18, 14, 19, 5, '#475569', '#94a3b8', '#1e293b', 1.1);
    } else if (biome === 'farm_crossing') {
      inkedRoundRect(ctx, ex - 10, ey - 13, 20, 14, 5, '#ca8a04', '#facc15', '#854d0e', 1.2);
    } else if (i % 3 === 0) {
      drawWreckedSedanHD(ctx, ex - 31, ey - 24, i % 2 === 0 ? '#3b5d7a' : '#7f1d1d', i % 2 === 0 ? '#64748b' : '#991b1b');
    } else {
      renderOilDrumHD(ctx, ex, ey, '#2d3325', '#464f39', '#6b7857');
    }
  }

  // ...and it all fades into the dark on every side
  const fade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(6, 7, 10, 0.72)');
    g.addColorStop(1, 'rgba(6, 7, 10, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  fade(0, 0, 110, 0, 0, 0, 110, H);
  fade(W, 0, W - 110, 0, W - 110, 0, 110, H);
  fade(0, 0, 0, 96, 0, 0, W, 96);
  fade(0, H, 0, H - 96, 0, H - 96, W, 96);
}

export function getBakedBiomeCanvas(biome: BiomeType, seed: number, field: FieldGeom = NORMAL_FIELD): HTMLCanvasElement {
  const key = `${biome}_${seed}_${field.siege ? 'siege' : 'road'}`;
  const existing = bakedBiomeCache.get(key);
  if (existing) return existing;
  // Geometry of the field being baked (these shadow the highway constants of the module)
  const WORLD_WIDTH = field.w;
  const WORLD_HEIGHT = field.h;
  const ROAD_Y_MAX = field.yMax;

  // Each bake is a large bitmap: keep only the two most recent ones in memory
  while (bakedBiomeCache.size >= 2) {
    const oldestKey = bakedBiomeCache.keys().next().value as string;
    const oldest = bakedBiomeCache.get(oldestKey);
    if (oldest) {
      oldest.width = 0;
      oldest.height = 0;
    }
    bakedBiomeCache.delete(oldestKey);
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WORLD_WIDTH * field.bakeScale);
  canvas.height = Math.round(WORLD_HEIGHT * field.bakeScale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(field.bakeScale, field.bakeScale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // SIEGE has no sky, skyline or road: just open ground
  if (field.siege) {
    bakeSiegeGround(ctx, biome, seed, field);
    bakedBiomeCache.set(key, canvas);
    return canvas;
  }

  // 1. Atmospheric Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 152 - HORIZON_SHIFT);
  if (biome === 'forest_highway') {
    skyGrad.addColorStop(0, '#1e3a4c');
    skyGrad.addColorStop(0.55, '#49747a');
    skyGrad.addColorStop(1, '#9ab59e');
  } else if (biome === 'farm_crossing') {
    skyGrad.addColorStop(0, '#4a2c40');
    skyGrad.addColorStop(0.5, '#b4533c');
    skyGrad.addColorStop(1, '#f59e56');
  } else if (biome === 'graveyard') {
    skyGrad.addColorStop(0, '#090d1c');
    skyGrad.addColorStop(0.55, '#1b2845');
    skyGrad.addColorStop(1, '#364968');
  } else {
    skyGrad.addColorStop(0, '#231f28');
    skyGrad.addColorStop(0.55, '#594238');
    skyGrad.addColorStop(1, '#9e6b49');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, ROAD_Y_MIN);

  // Sun / Moon disc with soft atmospheric halo
  const sunX = biome === 'graveyard' ? 560 : 510;
  const sunY = biome === 'farm_crossing' ? 50 : 36;
  const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 75);
  halo.addColorStop(0, biome === 'graveyard' ? 'rgba(224,242,254,0.65)' : 'rgba(254,240,138,0.55)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = biome === 'graveyard' ? '#f0f9ff' : '#fef9c3';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 15, 0, Math.PI * 2);
  ctx.fill();

  // Horizon scenery (ridges, landmarks, shoulder, guardrail) sits higher so the road can be deeper
  ctx.save();
  ctx.translate(0, -HORIZON_SHIFT);

  // 2. Distant Parallax Ridges / Skyline
  ctx.fillStyle =
    biome === 'forest_highway'
      ? '#2b4743'
      : biome === 'farm_crossing'
      ? '#5c3435'
      : biome === 'graveyard'
      ? '#141e33'
      : '#2d262c';
  ctx.beginPath();
  ctx.moveTo(0, 152);
  for (let x = 0; x <= WORLD_WIDTH; x += 45) {
    const h = 34 + (hash32(x, 1, seed) % 34);
    ctx.lineTo(x, 146 - h);
  }
  ctx.lineTo(WORLD_WIDTH, 152);
  ctx.closePath();
  ctx.fill();

  // 3. Midground Biome Landmarks
  if (biome === 'forest_highway') {
    // Distant steel truss bridge + dense layered conifers
    ctx.strokeStyle = 'rgba(30,41,59,0.55)';
    ctx.lineWidth = 2;
    for (let bx = 260; bx < 520; bx += 26) {
      ctx.strokeRect(bx, 98, 26, 26);
    }
    for (let bx = 780; bx < 960; bx += 26) {
      ctx.strokeRect(bx, 104, 26, 20);
    }
    for (let bx = 1170; bx < 1378; bx += 26) {
      ctx.strokeRect(bx, 100, 26, 24);
    }
    for (let i = 0; 18 + i * 38 < WORLD_WIDTH + 10; i++) {
      const tx = 18 + i * 38 + ((hash32(i, 3, seed) % 14) - 7);
      const sc = 0.72 + (hash32(i, 4, seed) % 35) / 100;
      drawPineTreeHD(ctx, tx, 154, sc, '#244735', '#173023');
    }
  } else if (biome === 'farm_crossing') {
    // Classic Red Barn, Grain Silo & Windmill Tower at x=440
    inkedRoundRect(ctx, 250, 94, 24, 58, 8, '#cbd5e1', '#f8fafc', '#64748b');
    inkedRoundRect(ctx, 270, 104, 72, 48, 3, '#991b1b', '#dc2626', '#450a0a');
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(292, 122, 26, 28);
    // Eastern fields: second grain silo + hay bales
    inkedRoundRect(ctx, 820, 100, 22, 52, 8, '#cbd5e1', '#f8fafc', '#64748b');
    for (const hx of [760, 880, 905, 1120, 1145, 1350]) {
      inkedRoundRect(ctx, hx, 138, 18, 13, 5, '#ca8a04', '#facc15', '#854d0e', 1.2);
    }
    // Far-east homestead: a smaller barn with its own silo
    inkedRoundRect(ctx, 1216, 100, 20, 52, 8, '#cbd5e1', '#f8fafc', '#64748b');
    inkedRoundRect(ctx, 1234, 110, 60, 42, 3, '#7f1d1d', '#b91c1c', '#450a0a');
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(1253, 126, 22, 24);
    // Windmill tower centered at 440, hub at (440,56)
    ctx.strokeStyle = '#3f2e26';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(430, 150);
    ctx.lineTo(440, 56);
    ctx.lineTo(450, 150);
    ctx.stroke();
    for (let fx = 10; fx < WORLD_WIDTH; fx += 24) {
      inkedRoundRect(ctx, fx, 142, 4, 12, 1, '#573b26');
    }
    ctx.fillStyle = '#573b26';
    ctx.fillRect(0, 146, WORLD_WIDTH, 2.2);
  } else if (biome === 'graveyard') {
    // Gothic stone chapel, wrought-iron fence, streetlamps & tombstones
    inkedRoundRect(ctx, 286, 84, 68, 66, 3, '#1e293b', '#334155', '#0f172a');
    for (let gx = 16; gx < WORLD_WIDTH; gx += 14) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(gx, 132, 2.2, 22);
    }
    for (let tx = 45; tx < WORLD_WIDTH - 40; tx += 52) {
      inkedRoundRect(ctx, tx, 136, 13, 17, 4, '#475569', '#94a3b8', '#1e293b', 1.1);
    }
    // Eastern mausoleum
    inkedRoundRect(ctx, 1196, 98, 54, 52, 3, '#1e293b', '#334155', '#0f172a');
    for (const lx of [200, 444, 700, 930, 1150, 1385]) {
      inkedRoundRect(ctx, lx - 2, 112, 4, 40, 1, '#0f172a');
      inkedCircle(ctx, lx, 112, 4.5, '#fef08a', '#ffffff');
    }
  } else {
    // Ruined city skyscrapers & refinery flare towers at [303, 331, 513]
    const bldgs = [
      [30, 62, 54],
      [96, 78, 48],
      [165, 54, 58],
      [365, 68, 62],
      [555, 58, 56],
      [626, 74, 52],
      [705, 64, 60],
      [790, 52, 50],
      [868, 76, 58],
      [955, 60, 56],
      [1030, 70, 48],
      [1104, 58, 54],
      [1176, 74, 46],
      [1258, 62, 58],
      [1334, 54, 50],
      [1398, 72, 46],
    ];
    for (const [bx, topY, bw] of bldgs) {
      inkedRoundRect(ctx, bx, topY, bw, 152 - topY, 2, '#27272a', '#3f3f46', '#18181b');
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      for (let wy = topY + 8; wy < 142; wy += 11) {
        for (let wx = bx + 6; wx < bx + bw - 8; wx += 10) {
          if ((hash32(wx, wy, seed) & 3) === 0) ctx.fillRect(wx, wy, 5, 6);
        }
      }
    }
    for (const sx of JUNKYARD_STACKS) {
      inkedRoundRect(ctx, sx - 4, 38, 8, 114, 1.5, '#3f3f46', '#71717a', '#18181b');
    }
  }

  // 4. Upper & Lower Shoulders + Steel Guardrail
  const dirtCol =
    biome === 'graveyard' ? '#1e2631' : biome === 'forest_highway' ? '#3d4a35' : '#4a3b2f';
  ctx.fillStyle = dirtCol;
  ctx.fillRect(0, 148, WORLD_WIDTH, 34);

  // Highway W-beam Steel Guardrail along top edge of road
  for (let gx = 8; gx < WORLD_WIDTH; gx += 36) {
    inkedRoundRect(ctx, gx, 166, 4.5, 13, 1, '#334155');
  }
  inkedRoundRect(ctx, -4, 168, WORLD_WIDTH + 8, 6.5, 1.5, '#94a3b8', '#e2e8f0', '#475569', 1.2);

  // Background abandoned vehicles behind guardrail
  drawWreckedSedanHD(ctx, 168, 150, '#3b5d7a', '#64748b');
  drawWreckedSedanHD(ctx, 476, 149, '#7f1d1d', '#991b1b');
  drawWreckedSedanHD(ctx, 812, 150, '#3f6212', '#4d7c0f');
  drawWreckedSedanHD(ctx, 1136, 149, '#854d0e', '#a16207');

  ctx.restore();

  // Lower shoulder below the road (not shifted)
  ctx.fillStyle = dirtCol;
  ctx.fillRect(0, ROAD_Y_MAX - 2, WORLD_WIDTH, WORLD_HEIGHT - ROAD_Y_MAX + 4);

  // 5. Rich Multi-Layered Asphalt Roadway (ROAD_Y_MIN..ROAD_Y_MAX)
  const roadGrad = ctx.createLinearGradient(0, ROAD_Y_MIN, 0, ROAD_Y_MAX);
  roadGrad.addColorStop(0, '#2c3038');
  roadGrad.addColorStop(0.5, '#363b44');
  roadGrad.addColorStop(1, '#262a31');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, ROAD_Y_MIN, WORLD_WIDTH, ROAD_Y_MAX - ROAD_Y_MIN);

  // Subtle shoulder curb lines
  ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
  ctx.fillRect(0, ROAD_Y_MIN + 2, WORLD_WIDTH, 2);
  ctx.fillRect(0, ROAD_Y_MAX - 4, WORLD_WIDTH, 2);

  // Weathered center yellow dashed highway divider
  const midY = (ROAD_Y_MIN + ROAD_Y_MAX) * 0.5;
  for (let lx = 14; lx < WORLD_WIDTH; lx += 44) {
    inkedRoundRect(ctx, lx, midY - 2, 24, 4, 1, '#eab308', '#fef08a', '#a16207', 0.8);
  }

  // Deterministic asphalt aggregate, oil stains, skid marks & branching cracks
  for (let i = 0; i < 140; i++) {
    const ox = hash32(i, 11, seed) % WORLD_WIDTH;
    const oy = ROAD_Y_MIN + 8 + (hash32(i, 12, seed) % (ROAD_Y_MAX - ROAD_Y_MIN - 16));
    ctx.fillStyle = i % 3 === 0 ? 'rgba(15, 17, 21, 0.34)' : 'rgba(148, 163, 184, 0.12)';
    ctx.beginPath();
    ctx.ellipse(ox, oy, 6 + (i % 9), 2 + (i % 3), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(15, 17, 22, 0.55)';
  ctx.lineWidth = 1.1;
  for (let c = 0; c < 52; c++) {
    let cx = (c * 41 + (hash32(c, 21, seed) % 25)) % WORLD_WIDTH;
    let cy = ROAD_Y_MIN + 6 + (hash32(c, 22, seed) % (ROAD_Y_MAX - ROAD_Y_MIN - 14));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += 5 + ((hash32(c, s + 30, seed) % 9) - 3);
      cy += (hash32(c, s + 40, seed) % 9) - 4;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Tire skid tracks near bus & barricade zones
  ctx.strokeStyle = 'rgba(12, 12, 15, 0.32)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(95, 238);
  ctx.bezierCurveTo(180, 236, 250, 244, 330, 241);
  ctx.stroke();

  bakedBiomeCache.set(key, canvas);
  return canvas;
}

export function renderBiomeBackground(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType,
  time: number,
  seed = 1,
  field: FieldGeom = NORMAL_FIELD
) {
  // Geometry of the field on screen (these shadow the highway constants of the module)
  const WORLD_WIDTH = field.w;
  const WORLD_HEIGHT = field.h;
  const ROAD_Y_MAX = field.yMax;
  const baked = getBakedBiomeCanvas(biome, seed, field);
  ctx.drawImage(baked, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  if (field.siege) {
    // Open country: no skyline to animate, only ground mist drifting over the graveyard
    if (biome === 'graveyard') {
      ctx.save();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.07)';
      const shift = (time * 12) % 360;
      for (let i = -1; i <= Math.ceil(WORLD_WIDTH / 360); i++) {
        for (let r = 0; r < 4; r++) {
          ctx.beginPath();
          ctx.ellipse(
            i * 360 + (r % 2 === 0 ? shift : 360 - shift) + r * 90,
            140 + r * ((WORLD_HEIGHT - 240) / 3),
            170,
            16,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
      ctx.restore();
    }
  } else if (biome === 'farm_crossing') {
    const hubX = 440;
    const hubY = 56 - HORIZON_SHIFT;
    ctx.save();
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 2.2;
    for (let b = 0; b < 4; b++) {
      const ang = time * 1.3 + (b * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(hubX + Math.cos(ang) * 21, hubY + Math.sin(ang) * 21);
      ctx.stroke();
    }
    inkedCircle(ctx, hubX, hubY, 3, '#dc2626');
    ctx.restore();
  } else if (biome === 'graveyard') {
    ctx.save();
    const shift = (time * 14) % WORLD_WIDTH;
    const mistGrad = ctx.createLinearGradient(0, 150 - HORIZON_SHIFT, 0, ROAD_Y_MAX + 4);
    mistGrad.addColorStop(0, 'rgba(148, 163, 184, 0.14)');
    mistGrad.addColorStop(0.5, 'rgba(148, 163, 184, 0.04)');
    mistGrad.addColorStop(1, 'rgba(148, 163, 184, 0.16)');
    ctx.fillStyle = mistGrad;
    for (let i = -1; i <= Math.ceil(WORLD_WIDTH / 130); i++) {
      ctx.beginPath();
      ctx.ellipse(i * 250 + shift * 0.45 - WORLD_WIDTH * 0.45, 164 - HORIZON_SHIFT, 110, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(i * 270 - shift * 0.35, ROAD_Y_MAX - 6, 125, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (biome === 'junkyard_city') {
    JUNKYARD_STACKS.forEach((sx, idx) => {
      const flk = Math.sin(time * 16 + idx * 2.1) * 2.4;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
      ctx.beginPath();
      ctx.ellipse(sx, 33 - HORIZON_SHIFT + 14 - flk * 0.5, 4.2, 6.5 + flk, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(sx, 34 - HORIZON_SHIFT + 14 - flk * 0.3, 2, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Smooth drifting atmospheric dust motes
  ctx.fillStyle =
    biome === 'graveyard' ? 'rgba(186, 230, 253, 0.34)' : 'rgba(254, 240, 138, 0.30)';
  for (let m = 0; m < (field.siege ? 70 : 30); m++) {
    const mx = (m * 67 + time * (9 + (m % 4) * 2.5)) % WORLD_WIDTH;
    const my =
      (field.siege ? 30 : 84) +
      ((m * 37) % (ROAD_Y_MAX - (field.siege ? 30 : ROAD_Y_MIN))) +
      Math.sin(time * 2 + m) * 4.5;
    ctx.beginPath();
    ctx.arc(mx, my, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderForegroundLeftProps(ctx: CanvasRenderingContext2D) {
  // Anchored to the lower shoulder: it moves down together with the deeper road
  ctx.save();
  ctx.translate(0, ROAD_EXTRA_DEPTH);
  const tx = -6;
  const ty = 212;
  drawSoftShadow(ctx, tx + 42, ty + 84, 48, 10, 0.42);
  inkedRoundRect(ctx, tx, ty, 56, 44, 5, '#4b533b', '#657050', '#313726', 1.6);
  inkedRoundRect(ctx, tx + 9, ty + 11, 36, 22, 3, '#18201c', '#334155', '#090d0b', 1.3);
  inkedRoundRect(ctx, tx, ty + 38, 72, 46, 5, '#3f4632', '#586246', '#262b1e', 1.6);
  inkedRoundRect(ctx, tx + 44, ty + 49, 23, 25, 3, '#1f2419', '#3f4632');
  inkedCircle(ctx, tx + 22, ty + 82, 13, '#18181b', '#475569', 1.6);

  renderOilDrumHD(ctx, 56, 282, '#2d3325', '#464f39', '#6b7857');
  renderOilDrumHD(ctx, 76, 278, '#363d2c', '#525c43', '#788762');
  renderOilDrumHD(ctx, 66, 294, '#272c20', '#3d4532', '#5f6b4e');
  ctx.restore();
}

export function renderArmoredBus(
  ctx: CanvasRenderingContext2D,
  busX: number,
  busY: number,
  hp: number,
  maxHp: number,
  time: number,
  _billCooldown: number,
  billFiringTimer: number,
  spikedBumper: boolean,
  weldedArmor: boolean,
  doorOpenTimer: number,
  /**
   * THIRD PERSON: draw only the bus itself (no shadow, headlight beam or health bar), for the
   * sides of its 3D model; `mirrorText` keeps the lettering readable on a mirrored side.
   */
  opts?: { bodyOnly?: boolean; mirrorText?: boolean }
) {
  const x = busX;
  const y = busY;
  const engineBob = Math.sin(time * 16) * 0.65;
  const ratio = Math.max(0, hp / Math.max(1, maxHp));
  const bodyOnly = !!opts?.bodyOnly;

  if (!bodyOnly) drawSoftShadow(ctx, x + 80, y + 74, 88, 11, 0.48);

  // Volumetric Warm Headlight Beam
  ctx.save();
  if (bodyOnly) ctx.globalAlpha = 0;
  const beamGrad = ctx.createLinearGradient(x + 154, y + 56, x + 280, y + 66);
  beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.38)');
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(x + 154, y + 52 + engineBob);
  ctx.lineTo(x + 282, y + 36);
  ctx.lineTo(x + 282, y + 90);
  ctx.lineTo(x + 154, y + 62 + engineBob);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Roof Luggage Rack + Explosive Red Drum & Military Crate
  renderOilDrumHD(ctx, x + 6, y - 28 + engineBob, '#991b1b', '#dc2626', '#f87171', 0, true);
  inkedRoundRect(ctx, x + 28, y - 19 + engineBob, 20, 10, 2, '#4d5c3b', '#748a59', '#2e3823', 1.3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x + 2, y - 12 + engineBob, 56, 5);

  // Crowned Yellow Bus Roof & Main Chassis
  inkedRoundRect(ctx, x + 2, y - 7 + engineBob, 120, 12, 5, '#facc15', '#fef08a', '#eab308', 1.5);
  inkedRoundRect(ctx, x, y + engineBob, 128, 67, 5, '#eab308', '#fde047', '#b45309', 1.7);

  // Protruding Front Engine Hood
  inkedRoundRect(ctx, x + 122, y + 26 + engineBob, 35, 41, 5, '#eab308', '#fde047', '#a16207', 1.7);
  // Apocalypse blood splatter on nose
  ctx.fillStyle = 'rgba(153, 27, 27, 0.78)';
  ctx.beginPath();
  ctx.ellipse(x + 144, y + 46 + engineBob, 11, 13, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Grille, Bumper & Bright Halogen Headlight
  inkedRoundRect(ctx, x + 150, y + 33 + engineBob, 7, 21, 2, '#27272a', '#52525b');
  inkedCircle(ctx, x + 154, y + 56 + engineBob, 3.8, '#fef08a', '#ffffff', 1.3);
  inkedRoundRect(ctx, x + 146, y + 60 + engineBob, 14, 7.5, 2, '#52525b', '#94a3b8', '#18181b');

  // Black Rub-Rails & Crisp Stencil Typography
  ctx.fillStyle = '#18181b';
  ctx.fillRect(x + 2, y + 33 + engineBob, 94, 2.2);
  ctx.fillRect(x + 2, y + 46 + engineBob, 94, 2.2);
  ctx.fillStyle = '#18181b';
  ctx.font = '800 6.2px "Chakra Petch", sans-serif';
  if (opts?.mirrorText) {
    ctx.save();
    ctx.translate(x + 5 + 47, 0);
    ctx.scale(-1, 1);
    ctx.textAlign = 'center';
    ctx.fillText('BOARD OF EDUCATION', 0, y + 42 + engineBob);
    ctx.restore();
  } else {
    ctx.textAlign = 'left';
    ctx.fillText('BOARD OF EDUCATION', x + 5, y + 42 + engineBob);
  }

  // Welded Steel Hull Armor
  if (weldedArmor) {
    inkedRoundRect(ctx, x + 6, y + 49 + engineBob, 86, 12, 2.5, '#64748b', '#cbd5e1', '#334155', 1.3);
  }

  // Reinforced Tinted Windows with Diagonal Specular Glass Reflections
  for (let wx = x + 6; wx <= x + 74; wx += 17) {
    inkedRoundRect(ctx, wx, y + 8 + engineBob, 14, 20, 2.5, '#1e293b', '#334155', '#0f172a', 1.3);
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx + 3, y + 24 + engineBob);
    ctx.lineTo(wx + 11, y + 11 + engineBob);
    ctx.stroke();
    ctx.restore();
    if (weldedArmor) {
      inkedRoundRect(ctx, wx - 1, y + 13 + engineBob, 16, 3, 1, '#94a3b8', '#e2e8f0');
      inkedRoundRect(ctx, wx - 1, y + 20 + engineBob, 16, 3, 1, '#64748b', '#cbd5e1');
    }
  }

  // Accordion Deployment Door
  const doorOpen = doorOpenTimer > 0;
  inkedRoundRect(
    ctx,
    x + 96,
    y + 8 + engineBob,
    20,
    55,
    2.5,
    doorOpen ? '#451a03' : '#92400e',
    doorOpen ? '#fbbf24' : '#d97706',
    '#270e02',
    1.4
  );
  if (doorOpen) {
    const glow = ctx.createLinearGradient(x + 98, y + 10, x + 114, y + 60);
    glow.addColorStop(0, '#fef08a');
    glow.addColorStop(1, '#f59e0b');
    ctx.fillStyle = glow;
    ctx.fillRect(x + 99, y + 11 + engineBob, 14, 49);
  }

  // Heavy Round Rubber Tires & Steel Alloy Rims
  for (const wx of [x + 30, x + 134]) {
    inkedCircle(ctx, wx, y + 65, 13, '#18181b', '#3f3f46', 1.7);
    inkedCircle(ctx, wx, y + 65, 7.2, '#64748b', '#cbd5e1', 1.3);
    inkedCircle(ctx, wx, y + 65, 2.6, '#1e293b');
  }

  // Spiked Steel Cowcatcher Plow
  if (spikedBumper) {
    inkedRoundRect(ctx, x + 156, y + 45 + engineBob, 8, 23, 2, '#475569', '#94a3b8', '#1e293b');
    for (const sy of [48, 54, 60]) {
      ctx.beginPath();
      ctx.moveTo(x + 162, y + sy + engineBob);
      ctx.lineTo(x + 174, y + sy + 2.2 + engineBob);
      ctx.lineTo(x + 162, y + sy + 4.4 + engineBob);
      ctx.closePath();
      ctx.fillStyle = sy === 54 ? '#e2e8f0' : '#dc2626';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }

  // Exhaust & Low-HP Engine Smoke
  const smokePhase = (time * 18) % 24;
  ctx.fillStyle = ratio < 0.45 ? 'rgba(15, 15, 18, 0.62)' : 'rgba(51, 65, 85, 0.30)';
  ctx.beginPath();
  ctx.arc(x + 132, y + 4 - smokePhase, 6.5, 0, Math.PI * 2);
  ctx.arc(x + 126, y - 8 - smokePhase * 1.1, 8.2, 0, Math.PI * 2);
  ctx.fill();

  // Sheriff Bill HD in Roof Hatch
  const recoil = billFiringTimer > 0 ? -2.8 : 0;
  const bx = x + 84 + recoil;
  const by = y - 19 + engineBob;
  inkedRoundRect(ctx, x + 77, by + 11, 24, 4.5, 1.5, '#eab308', '#fef08a');
  inkedRoundRect(ctx, bx, by + 1, 12, 11, 3, '#57534e', '#a8a29e', '#292524');
  inkedRoundRect(ctx, bx + 1, by - 8, 10, 9.5, 4, '#f2b888', '#fed7aa');
  // Sheriff Stetson Hat
  inkedRoundRect(ctx, bx - 4, by - 10, 19, 3.2, 1.5, '#e7e5e4', '#ffffff');
  inkedRoundRect(ctx, bx, by - 15, 11.5, 6, 2.5, '#f8fafc', '#ffffff', '#cbd5e1');
  // Hunting Rifle + Muzzle Flash
  inkedRoundRect(ctx, bx + 5, by + 2.2, 26, 3.2, 1, '#334155', '#94a3b8');
  if (billFiringTimer > 0) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(bx + 38, by + 3.8, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(bx + 36, by + 3.8, 5.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (bodyOnly) return;
  // Crisp Bus Integrity Bar above hood
  const barW = 56;
  const barX = x + 106;
  const barY = by + 14;
  inkedRoundRect(ctx, barX, barY, barW, 6.5, 2.5, '#09090b');
  const hpCol = ratio >= 0.85 ? '#22c55e' : ratio >= 0.45 ? '#eab308' : '#ef4444';
  if (ratio > 0) {
    inkedRoundRect(ctx, barX + 1, barY + 1, Math.max(3, (barW - 2) * ratio), 4.5, 1.8, hpCol, '#ffffff');
  }
}

/**
 * The INFESTED BUS: an enemy school bus as big as the convoy's, rotten and packed with infected.
 * (cx, footY) is the middle of its wheels on the ground; `facing` is the way its hood points.
 */
export function renderInfestedBus(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  facing: number,
  hp: number,
  maxHp: number,
  time: number,
  flash: boolean,
  /** Seconds left with the door thrown open (infected spilling out). */
  doorTimer: number,
  /** Ramming: the whole hull shudders. */
  ramming: boolean,
  /** Draw the health bar and name tag (off for small portraits). */
  showBar = true,
  /** THIRD PERSON: only the bus itself (no shadow or headlight beam), for the sides of its 3D model. */
  bodyOnly = false
) {
  const ratio = Math.max(0, hp / Math.max(1, maxHp));
  if (!bodyOnly) drawSoftShadow(ctx, cx, footY, 88, 11, 0.5);

  ctx.save();
  ctx.translate(cx, footY);
  if (ramming) ctx.translate((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.2);
  ctx.scale(facing >= 0 ? 1 : -1, 1);
  // Same frame as the convoy bus: (x, y) is its top-left corner, the hood points to +x
  const x = -80;
  const y = -74;
  const bob = Math.sin(time * 7) * 0.8;
  const body = flash ? '#ffffff' : '#8a8a3c';
  const bodyHi = flash ? '#ffffff' : '#a6a659';
  const bodyLo = flash ? '#e5e5e5' : '#4f4f22';

  // Sickly flickering headlight (the other one is smashed)
  const flick = 0.18 + Math.abs(Math.sin(time * 11)) * 0.12 * (Math.sin(time * 2.3) > -0.3 ? 1 : 0);
  const beam = ctx.createLinearGradient(x + 154, y + 56, x + 250, y + 66);
  beam.addColorStop(0, `rgba(190, 242, 100, ${(bodyOnly ? 0 : flick).toFixed(3)})`);
  beam.addColorStop(1, 'rgba(190, 242, 100, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x + 154, y + 52 + bob);
  ctx.lineTo(x + 250, y + 40);
  ctx.lineTo(x + 250, y + 84);
  ctx.lineTo(x + 154, y + 62 + bob);
  ctx.closePath();
  ctx.fill();

  // Infected clawing out of the torn roof hatch
  for (let k = 0; k < 3; k++) {
    const ax = x + 20 + k * 30;
    const reach = Math.sin(time * 4 + k * 1.7) * 3;
    ctx.save();
    ctx.translate(ax, y - 6 + bob);
    ctx.rotate(-0.5 + k * 0.45 + Math.sin(time * 3 + k) * 0.15);
    inkedRoundRect(ctx, -2, -14 - reach, 4.4, 15 + reach, 2, '#7c9a6d', '#a3be8c', '#4d6643', 1.1);
    inkedCircle(ctx, 0.2, -15 - reach, 2.6, '#7c9a6d', '#a3be8c', 1);
    ctx.restore();
  }
  inkedRoundRect(ctx, x + 52, y - 13 + bob, 26, 8, 3, '#3f6212', '#65a30d', '#1a2e05', 1.2);
  inkedCircle(ctx, x + 59, y - 14 + bob, 5, '#7c9a6d', '#a3be8c', 1.1);
  inkedCircle(ctx, x + 71, y - 13 + bob, 4.6, '#6d8764', '#95b08b', 1.1);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x + 57, y - 15.5 + bob, 1.6, 1.6);
  ctx.fillRect(x + 60.5, y - 15.5 + bob, 1.6, 1.6);
  ctx.fillRect(x + 69.5, y - 14.5 + bob, 1.6, 1.6);
  ctx.fillRect(x + 72.5, y - 14.5 + bob, 1.6, 1.6);

  // Rotten roof and chassis (the old yellow paint under grime, rust and slime)
  inkedRoundRect(ctx, x + 2, y - 7 + bob, 120, 12, 5, body, bodyHi, bodyLo, 1.5);
  inkedRoundRect(ctx, x, y + bob, 128, 67, 5, body, bodyHi, bodyLo, 1.7);
  inkedRoundRect(ctx, x + 122, y + 26 + bob, 35, 41, 5, body, bodyHi, bodyLo, 1.7);
  if (!flash) {
    ctx.fillStyle = 'rgba(124, 45, 18, 0.75)';
    for (const [rx, ry, rw, rh] of [
      [18, 52, 14, 8],
      [70, 8, 10, 6],
      [104, 48, 9, 12],
      [136, 34, 8, 7],
      [44, 60, 18, 5],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x + rx, y + ry + bob, rw, rh, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Green slime dripping down the flanks
    ctx.fillStyle = 'rgba(77, 124, 15, 0.85)';
    for (let k = 0; k < 6; k++) {
      const dx = x + 8 + k * 19;
      const drip = 6 + ((time * 6 + k * 5) % 12);
      ctx.fillRect(dx, y + 2 + bob, 3, drip);
      ctx.beginPath();
      ctx.arc(dx + 1.5, y + 2 + drip + bob, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Blood smeared over the hood and the side
    ctx.fillStyle = 'rgba(127, 29, 29, 0.82)';
    ctx.beginPath();
    ctx.ellipse(x + 142, y + 44 + bob, 13, 15, -0.3, 0, Math.PI * 2);
    ctx.ellipse(x + 86, y + 40 + bob, 9, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grille stuffed with bones, smashed headlight, spiked plow of rebar and bone
  inkedRoundRect(ctx, x + 150, y + 33 + bob, 7, 21, 2, '#1c1917', '#44403c');
  inkedCircle(ctx, x + 154, y + 56 + bob, 3.8, '#d9f99d', '#f7fee7', 1.3);
  inkedRoundRect(ctx, x + 146, y + 60 + bob, 14, 7.5, 2, '#44403c', '#78716c', '#1c1917');
  for (const sy of [46, 53, 60]) {
    ctx.beginPath();
    ctx.moveTo(x + 157, y + sy + bob);
    ctx.lineTo(x + 170, y + sy + 2.2 + bob);
    ctx.lineTo(x + 157, y + sy + 4.4 + bob);
    ctx.closePath();
    ctx.fillStyle = sy === 53 ? '#e7e5e4' : '#7f1d1d';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Rub-rails
  ctx.fillStyle = '#18181b';
  ctx.fillRect(x + 2, y + 33 + bob, 94, 2.2);
  ctx.fillRect(x + 2, y + 46 + bob, 94, 2.2);

  // Shattered windows full of infected faces glowing green inside
  for (let k = 0, wx = x + 6; wx <= x + 74; wx += 17, k++) {
    inkedRoundRect(ctx, wx, y + 8 + bob, 14, 20, 2.5, '#0c0a09', '#1c1917', '#000000', 1.3);
    ctx.fillStyle = 'rgba(132, 204, 22, 0.22)';
    ctx.fillRect(wx + 1.5, y + 9.5 + bob, 11, 17);
    const sway = Math.sin(time * 5 + k * 1.3) * 1.2;
    const skin = k % 2 === 0 ? '#7c9a6d' : '#6d8764';
    inkedCircle(ctx, wx + 7 + sway, y + 17 + bob, 4.4, skin, '#a3be8c', 1);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(wx + 4.6 + sway, y + 15.6 + bob, 1.6, 1.6);
    ctx.fillRect(wx + 8 + sway, y + 15.6 + bob, 1.6, 1.6);
    // Cracks
    ctx.strokeStyle = 'rgba(214, 211, 209, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(wx + 2, y + 10 + bob);
    ctx.lineTo(wx + 6, y + 14 + bob);
    ctx.lineTo(wx + 4, y + 20 + bob);
    ctx.moveTo(wx + 6, y + 14 + bob);
    ctx.lineTo(wx + 12, y + 12 + bob);
    ctx.stroke();
    // An arm flopping out of every other window
    if (k % 2 === 1) {
      ctx.save();
      ctx.translate(wx + 7, y + 27 + bob);
      ctx.rotate(0.25 + Math.sin(time * 3.5 + k) * 0.25);
      inkedRoundRect(ctx, -1.8, 0, 3.8, 13, 1.6, skin, '#a3be8c', '#4d6643', 1);
      ctx.restore();
    }
  }

  // Door: thrown open with a green glow when the infected pour out
  const doorOpen = doorTimer > 0;
  inkedRoundRect(
    ctx,
    x + 96,
    y + 8 + bob,
    20,
    55,
    2.5,
    doorOpen ? '#1a2e05' : '#3f3f1a',
    doorOpen ? '#84cc16' : '#6b6b2c',
    '#0c0a09',
    1.4
  );
  if (doorOpen) {
    const glow = ctx.createLinearGradient(x + 98, y + 10, x + 114, y + 60);
    glow.addColorStop(0, 'rgba(217, 249, 157, 0.95)');
    glow.addColorStop(1, 'rgba(77, 124, 15, 0.95)');
    ctx.fillStyle = glow;
    ctx.fillRect(x + 99, y + 11 + bob, 14, 49);
    inkedCircle(ctx, x + 106, y + 30 + bob, 4.6, '#6d8764', '#95b08b', 1);
    inkedRoundRect(ctx, x + 102, y + 34 + bob, 8, 16, 2, '#475569', '#64748b', '#1e293b', 1);
  }

  // Tires: one blown flat, rims eaten by rust
  for (const [i, wx] of [x + 30, x + 134].entries()) {
    const flat = i === 0;
    ctx.save();
    ctx.translate(wx, y + 65 + (flat ? 3 : 0));
    ctx.scale(1, flat ? 0.78 : 1);
    inkedCircle(ctx, 0, 0, 13, '#18181b', '#3f3f46', 1.7);
    inkedCircle(ctx, 0, 0, 7.2, '#78350f', '#a16207', 1.3);
    inkedCircle(ctx, 0, 0, 2.6, '#292524');
    ctx.restore();
  }

  // Toxic exhaust
  const smokePhase = (time * 14) % 24;
  ctx.fillStyle = ratio < 0.4 ? 'rgba(12, 10, 9, 0.66)' : 'rgba(77, 124, 15, 0.38)';
  ctx.beginPath();
  ctx.arc(x + 132, y + 4 - smokePhase, 6.5, 0, Math.PI * 2);
  ctx.arc(x + 126, y - 8 - smokePhase * 1.1, 8.2, 0, Math.PI * 2);
  ctx.fill();
  // Burning when nearly wrecked
  if (ratio < 0.35 && !flash) {
    for (let k = 0; k < 3; k++) {
      const fh = 8 + Math.sin(time * 18 + k * 2) * 3;
      ctx.fillStyle = k % 2 ? 'rgba(249, 115, 22, 0.85)' : 'rgba(253, 224, 71, 0.85)';
      ctx.beginPath();
      ctx.ellipse(x + 132 + k * 7, y + 22 + bob - fh / 2, 3.4, fh / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (!showBar) return;
  // Health bar and name tag over the roof (never mirrored)
  const barW = 96;
  const barX = cx - barW / 2;
  const barY = footY - 104;
  inkedRoundRect(ctx, barX, barY, barW, 7, 2.5, '#09090b');
  if (ratio > 0) {
    inkedRoundRect(ctx, barX + 1, barY + 1, Math.max(3, (barW - 2) * ratio), 5, 1.8, '#dc2626', '#fca5a5');
  }
  ctx.save();
  ctx.font = '800 7px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.strokeText('🚌 BUS INFESTADO', cx, barY - 3);
  ctx.fillStyle = '#bef264';
  ctx.fillText('🚌 BUS INFESTADO', cx, barY - 3);
  ctx.restore();
}

export function renderBarricade(
  ctx: CanvasRenderingContext2D,
  x: number,
  hp: number,
  maxHp: number,
  shakeTimer: number,
  time = 0
) {
  const ratio = Math.max(0, hp / Math.max(1, maxHp));
  const shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * 6 : 0;
  const bx = x + shakeX;

  drawSoftShadow(ctx, bx - 6, (ROAD_Y_MIN + ROAD_Y_MAX) * 0.5 + 8, 48, 56, 0.48);

  // Upper section covering the deeper road: jersey barrier, drum & razor wire
  inkedRoundRect(ctx, bx - 22, ROAD_Y_MIN + 6, 36, 22, 3, '#a8a29e', '#d6d3d1', '#57534e');
  ctx.fillStyle = '#dc2626';
  for (const sx of [bx - 17, bx - 5, bx + 7]) {
    ctx.fillRect(sx, ROAD_Y_MIN + 10, 5, 4);
  }
  renderOilDrumHD(ctx, bx + 8, ROAD_Y_MIN + 4, '#7f1d1d', '#dc2626', '#f87171', ratio < 0.4 ? 2 : ratio < 0.7 ? 1 : 0, true);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.4;
  for (let wx = bx - 18; wx <= bx + 14; wx += 7.5) {
    ctx.beginPath();
    ctx.arc(wx, ROAD_Y_MIN + 32, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Angled Steel I-Beam Spikes
  const beamH = ratio > 0.65 ? 42 : ratio > 0.3 ? 30 : 18;
  inkedRoundRect(ctx, bx - 6, 184 - beamH, 22, beamH, 2.5, '#3f3f46', '#71717a', '#18181b');

  // Concrete Hazard Barrier (Stage 1 & 2)
  if (ratio > 0.3) {
    inkedRoundRect(ctx, bx + 2, 174, 30, 19, 3, '#eab308', '#fef08a', '#a16207');
    ctx.fillStyle = INK;
    for (const sx of [bx + 7, bx + 16, bx + 25]) {
      ctx.fillRect(sx, 175, 4, 17);
    }
  }

  // Stacked Oil Drums
  if (ratio > 0.2) {
    const dmg: 0 | 1 | 2 = ratio < 0.35 ? 2 : ratio < 0.65 ? 1 : 0;
    renderOilDrumHD(ctx, bx - 18, 188, '#1e3a5f', '#2563eb', '#60a5fa', dmg);
    if (ratio > 0.55) {
      renderOilDrumHD(ctx, bx + 2, 198, '#574c35', '#786847', '#a38f65', dmg);
    }
  }

  // Overturned Red Car Door / Scrap Plate
  if (ratio > 0.12) {
    const h = ratio > 0.65 ? 46 : ratio > 0.3 ? 34 : 20;
    inkedRoundRect(ctx, bx - 25, 264 - h, 36, h, 4, '#b91c1c', '#ef4444', '#7f1d1d');
  }

  inkedRoundRect(ctx, bx - 46, 244, 28, 22, 3, '#ca8a04', '#facc15', '#713f12');
  renderOilDrumHD(ctx, bx - 56, 260, '#27272a', '#3f3f46', '#71717a', ratio < 0.5 ? 1 : 0);

  // Coiled Razor Wire
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.4;
  for (let wx = bx - 10; wx <= bx + 20; wx += 7.5) {
    ctx.beginPath();
    ctx.arc(wx, 265, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  inkedRoundRect(ctx, bx + 20, 234, 24, 48, 3, '#27272a', '#52525b', '#09090b');

  // Heavy Damage Smoke & Sparks
  if (ratio < 0.65) {
    const puff = (time * 20) % 24;
    ctx.fillStyle = 'rgba(15, 15, 20, 0.50)';
    ctx.beginPath();
    ctx.arc(bx - 10, 208 - puff, 9, 0, Math.PI * 2);
    ctx.fill();
    if (ratio < 0.32 && Math.sin(time * 28) > 0) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(bx - 8, 214, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Barricade Structural Integrity Bar
  const barW = 60;
  const barX = bx - 34;
  const barY = ROAD_Y_MIN - 28;
  inkedRoundRect(ctx, barX, barY, barW, 6.5, 2.5, '#09090b');
  if (ratio > 0) {
    inkedRoundRect(ctx, barX + 1, barY + 1, Math.max(3, (barW - 2) * ratio), 4.5, 1.8, '#f59e0b', '#fef08a');
  }
}
