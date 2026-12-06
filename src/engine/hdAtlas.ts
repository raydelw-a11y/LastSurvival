import { HERO_OUTFITS, HeroOutfitType, SurvivorType, ZombieType } from '../types/game';

export const INK = '#121014';
export const ATLAS_SCALE = 4; // 4x supersampled vector baking for razor-sharp Retina sprites

export interface UnitPartAtlas {
  head: HTMLCanvasElement;
  headFlash: HTMLCanvasElement;
  torso: HTMLCanvasElement;
  torsoFlash: HTMLCanvasElement;
  weapon: HTMLCanvasElement;
  weaponFlash: HTMLCanvasElement;
  skinColor: string;
  shirtColor: string;
  pantColor: string;
  bootColor: string;
  scale: number;
  widthFactor: number;
}

const atlasCache = new Map<string, UnitPartAtlas>();

export function inkedRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  highlight?: string,
  shadow?: string,
  lineW = 1.55
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();

  if (shadow) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shadow;
    ctx.fillRect(x, y + h * 0.62, w, h * 0.42);
    ctx.restore();
  }
  if (highlight) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = highlight;
    ctx.fillRect(x, y, w, Math.max(1.5, h * 0.26));
    ctx.restore();
  }

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.lineWidth = lineW;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

export function inkedCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  highlight?: string,
  lineW = 1.5
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (highlight) {
    ctx.beginPath();
    ctx.arc(cx - r * 0.24, cy - r * 0.26, r * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = highlight;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = lineW;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function makeCanvas(logicalW: number, logicalH: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.round(logicalW * ATLAS_SCALE);
  c.height = Math.round(logicalH * ATLAS_SCALE);
  const ctx = c.getContext('2d')!;
  ctx.scale(ATLAS_SCALE, ATLAS_SCALE);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [c, ctx];
}

function makeWhiteFlashClone(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function drawHumanEyes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angry = false,
  visorColor?: string
) {
  if (visorColor) {
    inkedRoundRect(ctx, cx - 1, cy - 2.2, 8.2, 4.2, 1.6, visorColor, '#ffffff', undefined, 1.2);
    return;
  }
  // Whites + pupils + determined brow
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx + 0.5, cy - 1.5, 2.5, 2.4);
  ctx.fillRect(cx + 4.3, cy - 1.5, 2.4, 2.4);
  ctx.fillStyle = INK;
  ctx.fillRect(cx + 1.6, cy - 1.1, 1.4, 1.8);
  ctx.fillRect(cx + 5.2, cy - 1.1, 1.4, 1.8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, angry ? cy - 2.4 : cy - 2.0);
  ctx.lineTo(cx + 7.2, angry ? cy - 1.3 : cy - 2.0);
  ctx.stroke();
}

function drawZombieEyes(ctx: CanvasRenderingContext2D, cx: number, cy: number, glow: string) {
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(cx + 1.6, cy - 0.5, 1.9, 0, Math.PI * 2);
  ctx.arc(cx + 5.4, cy - 0.5, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx + 1.8, cy - 0.5, 1.05, 0, Math.PI * 2);
  ctx.arc(cx + 5.5, cy - 0.5, 0.95, 0, Math.PI * 2);
  ctx.fill();
}

export function getUnitAtlas(subType: SurvivorType | ZombieType): UnitPartAtlas {
  const cached = atlasCache.get(subType);
  if (cached) return cached;

  // Head canvas: 24x24 logical (origin center at 12,13)
  const [head, hctx] = makeCanvas(24, 24);
  // Torso canvas: 24x24 logical (origin center at 12,12)
  const [torso, tctx] = makeCanvas(24, 24);
  // Weapon canvas: 34x20 logical (grip at 8,10)
  const [weapon, wctx] = makeCanvas(34, 20);

  let skinColor = '#f1b88a';
  let shirtColor = '#3b82f6';
  let pantColor = '#1e3a5f';
  let bootColor = '#27272a';
  let scale = 1.0;
  let widthFactor = 1.0;

  switch (subType) {
    case 'redneck': {
      skinColor = '#f2b888';
      shirtColor = '#c2410c';
      pantColor = '#1d4ed8';
      // Head + iconic blue trucker cap
      inkedRoundRect(hctx, 7, 7.5, 10.5, 10.5, 4.2, skinColor, '#fed7aa', '#d99564');
      drawHumanEyes(hctx, 10, 12.2, true);
      // Stubble jaw
      hctx.fillStyle = 'rgba(87, 65, 47, 0.35)';
      hctx.fillRect(8.5, 14.5, 8, 2.8);
      // Blue cap + white front patch + curved brim
      inkedRoundRect(hctx, 6.2, 4.2, 11.2, 5.2, 2.6, '#1d4ed8', '#60a5fa', '#1e3a8a');
      inkedRoundRect(hctx, 11.5, 4.8, 4.8, 3.2, 1, '#f8fafc');
      inkedRoundRect(hctx, 13.5, 7.6, 7.2, 2.2, 1, '#1e40af');
      // Torso: plaid work shirt + denim overalls with brass buttons
      inkedRoundRect(tctx, 6.5, 4.5, 11, 13.5, 3.2, '#dc2626', '#f87171', '#991b1b');
      inkedRoundRect(tctx, 7, 10.5, 10, 7.5, 2.2, '#1d4ed8', '#3b82f6', '#1e3a8a');
      tctx.fillStyle = '#1d4ed8';
      tctx.fillRect(8.2, 5, 2, 6);
      tctx.fillRect(13.8, 5, 2, 6);
      tctx.fillStyle = '#fbbf24';
      tctx.fillRect(8.6, 10.2, 1.4, 1.4);
      tctx.fillRect(14.0, 10.2, 1.4, 1.4);
      // Weapon: steel combat shovel
      inkedRoundRect(wctx, 3, 8.8, 18, 2.5, 1, '#92400e', '#d97706');
      inkedRoundRect(wctx, 20, 5.8, 9.5, 8.4, 2, '#94a3b8', '#e2e8f0', '#475569');
      break;
    }

    case 'farmer': {
      skinColor = '#ebb082';
      shirtColor = '#dc2626';
      pantColor = '#334155';
      inkedRoundRect(hctx, 7, 7.5, 10.5, 10.5, 4.2, skinColor, '#fed7aa', '#c98a5b');
      drawHumanEyes(hctx, 10, 12.2, false);
      // White bushy mustache & beard
      inkedRoundRect(hctx, 9.5, 14.0, 7.5, 3.8, 1.6, '#e2e8f0', '#ffffff', '#94a3b8', 1.1);
      // Golden straw hat
      inkedRoundRect(hctx, 3.2, 7.0, 17.8, 2.6, 1.2, '#eab308', '#fef08a', '#a16207');
      inkedRoundRect(hctx, 7.0, 3.4, 10.2, 4.4, 2, '#facc15', '#fef08a', '#ca8a04');
      hctx.fillStyle = '#991b1b';
      hctx.fillRect(7.4, 6.4, 9.4, 1.3);
      // Torso: flannel + suspenders
      inkedRoundRect(tctx, 6.5, 4.5, 11, 13.5, 3.2, '#b91c1c', '#ef4444', '#7f1d1d');
      inkedRoundRect(tctx, 6.8, 11.5, 10.4, 6.5, 2, '#334155', '#64748b', '#1e293b');
      // Double-barrel coach shotgun
      inkedRoundRect(wctx, 3, 9.2, 10, 4.2, 1.4, '#78350f', '#b45309');
      inkedRoundRect(wctx, 12, 7.8, 17, 3.4, 1, '#475569', '#cbd5e1', '#1e293b');
      break;
    }

    case 'gunslinger': {
      skinColor = '#f6c29d';
      shirtColor = '#1d4ed8';
      pantColor = '#0f172a';
      bootColor = '#09090b';
      scale = 0.99;
      widthFactor = 0.9;
      // Flowing dark-chestnut ponytail behind neck
      inkedRoundRect(hctx, 2.8, 8.6, 5.2, 7.2, 2.4, '#3b1d14', '#6b3423', '#1c0d08');
      // Female face + tactical police visor shades
      inkedRoundRect(hctx, 7.2, 7.4, 10.2, 10.2, 4.3, skinColor, '#ffedd5', '#d49a73');
      drawHumanEyes(hctx, 10.3, 12.1, true, '#0f172a');
      // Navy police peaked officer cap + gold star badge + dark visor
      inkedRoundRect(hctx, 6.2, 3.6, 12.2, 5.0, 2.2, '#1e3a8a', '#3b82f6', '#172554');
      inkedRoundRect(hctx, 13.4, 7.2, 6.6, 2.0, 1.0, '#09090b', '#334155');
      inkedCircle(hctx, 13.2, 5.6, 1.35, '#fbbf24', '#fef08a');
      // Fitted navy police shirt + dark tie + gold badge + dual-holster tactical belt
      inkedRoundRect(tctx, 6.8, 4.6, 10.4, 13.4, 3.3, '#1e40af', '#3b82f6', '#172554');
      tctx.fillStyle = '#0f172a';
      tctx.fillRect(11.3, 5.6, 1.8, 7.6);
      inkedCircle(tctx, 14.3, 8.0, 1.4, '#fbbf24', '#fef08a');
      inkedRoundRect(tctx, 6.3, 13.8, 11.4, 3.2, 1.1, '#09090b', '#334155');
      tctx.fillStyle = '#fbbf24';
      tctx.fillRect(11.0, 14.3, 2.3, 2.1);
      // Sleek semi-auto 9mm tactical police pistol (silver slide + black grip)
      inkedRoundRect(wctx, 7.2, 9.6, 4.4, 6.2, 1.3, '#18181b', '#3f3f46');
      inkedRoundRect(wctx, 7.0, 6.8, 13.2, 4.0, 1.2, '#64748b', '#e2e8f0', '#1e293b');
      wctx.fillStyle = '#38bdf8';
      wctx.fillRect(17.8, 7.3, 1.5, 1.1);
      break;
    }

    case 'builder': {
      skinColor = '#eab084';
      shirtColor = '#f97316';
      pantColor = '#374151';
      scale = 1.05;
      widthFactor = 1.08;
      inkedRoundRect(hctx, 6.8, 7.5, 11, 10.5, 4.2, skinColor, '#fed7aa', '#c6885c');
      drawHumanEyes(hctx, 10, 12.4, true, '#38bdf8'); // Safety goggles
      // Yellow construction hard-hat with ridge
      inkedRoundRect(hctx, 5.2, 3.6, 14.2, 5.8, 2.8, '#facc15', '#fef08a', '#ca8a04');
      inkedRoundRect(hctx, 8.5, 2.4, 7.2, 2.2, 1, '#fde047');
      // Torso: Kevlar vest + high-vis reflective stripes
      inkedRoundRect(tctx, 5.8, 4.2, 12.4, 14, 3.4, '#ea580c', '#fb923c', '#9a3412');
      tctx.fillStyle = '#fde047';
      tctx.fillRect(6.5, 12.5, 11, 2.2);
      tctx.fillRect(8.2, 5, 2.1, 8);
      tctx.fillRect(13.7, 5, 2.1, 8);
      // Heavy sledgehammer / rebar club
      inkedRoundRect(wctx, 4, 8.8, 17, 2.6, 1, '#78350f', '#b45309');
      inkedRoundRect(wctx, 19.5, 4.8, 8.5, 10.4, 1.8, '#52525b', '#a1a1aa', '#27272a');
      break;
    }

    case 'mechanic': {
      skinColor = '#edb489';
      shirtColor = '#1e40af';
      pantColor = '#1e293b';
      inkedRoundRect(hctx, 7, 7.5, 10.5, 10.5, 4.2, skinColor, '#fed7aa', '#c98a5b');
      drawHumanEyes(hctx, 10, 12.4, true);
      // Grease smudge + backwards red welder cap
      inkedRoundRect(hctx, 6.4, 4.2, 11, 5.0, 2.4, '#dc2626', '#f87171', '#991b1b');
      inkedRoundRect(hctx, 3.6, 7.4, 5.5, 2.2, 1, '#991b1b');
      // Blue mechanic jumpsuit + toolbelt
      inkedRoundRect(tctx, 6.5, 4.5, 11, 13.5, 3.2, '#2563eb', '#60a5fa', '#1e3a8a');
      inkedRoundRect(tctx, 6.2, 13.8, 11.6, 3.2, 1, '#78350f', '#b45309');
      tctx.fillStyle = '#fbbf24';
      tctx.fillRect(11, 14.2, 2.5, 2.2);
      // Heavy steel pipe wrench
      inkedRoundRect(wctx, 4, 8.5, 17, 3.0, 1.2, '#dc2626', '#f87171');
      inkedRoundRect(wctx, 19.5, 5.5, 8.2, 8.8, 2, '#cbd5e1', '#ffffff', '#64748b');
      wctx.fillStyle = INK;
      wctx.fillRect(23.5, 8.2, 4.5, 3.2);
      break;
    }

    case 'policeman': {
      skinColor = '#e8ac7e';
      shirtColor = '#1e3a8a';
      pantColor = '#0f172a';
      scale = 1.07;
      widthFactor = 1.15;
      inkedRoundRect(hctx, 6.4, 7.2, 11.6, 11, 4.5, skinColor, '#fed7aa', '#c08256');
      drawHumanEyes(hctx, 10.2, 12.2, true, '#0f172a'); // Police aviators
      // Police peaked cap + gold badge
      inkedRoundRect(hctx, 5.5, 3.5, 13, 5.2, 2.2, '#1e3a8a', '#3b82f6', '#172554');
      inkedRoundRect(hctx, 13.5, 7.2, 6.8, 2.2, 1, '#0f172a');
      inkedCircle(hctx, 13.2, 5.6, 1.5, '#fbbf24');
      // Heavy tactical armor vest + sheriff star
      inkedRoundRect(tctx, 5.4, 4.0, 13.2, 14.4, 3.6, '#1e3a8a', '#3b82f6', '#0f172a');
      inkedRoundRect(tctx, 6.4, 5.5, 11.2, 9.5, 2.4, '#1e293b', '#475569', '#09090b');
      inkedCircle(tctx, 14.5, 8.2, 1.6, '#fbbf24');
      // Tactical pump riot shotgun with flashlight
      inkedRoundRect(wctx, 3, 8.8, 9, 4.4, 1.4, '#1e293b', '#475569');
      inkedRoundRect(wctx, 11, 7.5, 18, 3.6, 1.2, '#334155', '#94a3b8', '#0f172a');
      inkedRoundRect(wctx, 15, 10.8, 8, 2.6, 1, '#f97316');
      break;
    }

    case 'sniper': {
      skinColor = '#f7c8a4';
      shirtColor = '#3f6212';
      pantColor = '#1e293b';
      scale = 0.98;
      widthFactor = 0.92;
      // Ponytail + hood/cap + precision optics
      inkedRoundRect(hctx, 3.4, 9.2, 4.5, 6.5, 2.2, '#78350f', '#b45309');
      inkedRoundRect(hctx, 7.2, 7.5, 10, 10.2, 4.2, skinColor, '#ffedd5', '#d69e76');
      drawHumanEyes(hctx, 10.2, 12.2, true);
      inkedRoundRect(hctx, 6.6, 4.2, 11, 4.8, 2.4, '#365314', '#65a30d', '#1a2e05');
      inkedRoundRect(hctx, 13.5, 7.4, 6.5, 2, 1, '#1a2e05');
      // Ranger cloak & chest rig
      inkedRoundRect(tctx, 6.8, 4.6, 10.4, 13.4, 3.2, '#3f6212', '#65a30d', '#1a2e05');
      inkedRoundRect(tctx, 7.5, 6.5, 9, 6.5, 1.8, '#451a03', '#78350f');
      // Long .50-caliber sniper rifle with telescopic scope & muzzle brake
      inkedRoundRect(wctx, 1, 8.8, 10, 4.2, 1.4, '#451a03', '#92400e');
      inkedRoundRect(wctx, 10, 8.0, 22.5, 2.8, 1, '#334155', '#cbd5e1', '#0f172a');
      inkedRoundRect(wctx, 12, 4.8, 10.5, 2.8, 1.2, '#0f172a', '#38bdf8');
      break;
    }

    case 'flamethrower': {
      skinColor = '#52525b';
      shirtColor = '#991b1b';
      pantColor = '#27272a';
      scale = 1.05;
      widthFactor = 1.12;
      // Full NBC Pyro Gas Mask + Amber Reflective Visor
      inkedRoundRect(hctx, 6.5, 6.2, 11.2, 11.8, 5, '#27272a', '#52525b', '#09090b');
      drawHumanEyes(hctx, 10, 11.5, true, '#f59e0b');
      inkedCircle(hctx, 16.5, 15.2, 3.0, '#52525b', '#94a3b8');
      // Pressurized dorsal fuel tanks + fireproof suit
      inkedRoundRect(tctx, 2.5, 4.0, 5.5, 12.5, 2.4, '#ef4444', '#fca5a5', '#991b1b');
      inkedRoundRect(tctx, 6.4, 4.5, 11.6, 13.8, 3.4, '#7f1d1d', '#dc2626', '#450a0a');
      // Heavy flamethrower nozzle with pilot flame tip
      inkedRoundRect(wctx, 4, 7.8, 21, 4.4, 1.6, '#3f3f46', '#a1a1aa', '#18181b');
      inkedRoundRect(wctx, 24, 7.0, 5.5, 5.8, 1.4, '#f97316', '#fde047');
      break;
    }

    case 'juggernaut': {
      skinColor = '#27272a';
      shirtColor = '#1e293b';
      pantColor = '#0f172a';
      scale = 1.18;
      widthFactor = 1.24;
      // Heavy EOD Spec-Ops Helmet with glowing cyan/red slit
      inkedRoundRect(hctx, 5.5, 5.2, 13.2, 12.8, 4.5, '#334155', '#64748b', '#0f172a');
      inkedRoundRect(hctx, 9.2, 9.6, 8.8, 4.2, 1.5, '#09090b');
      inkedRoundRect(hctx, 10.2, 10.6, 7.0, 2.0, 0.8, '#38bdf8', '#e0f2fe');
      // Massive ceramic-titanium chest & pauldrons
      inkedRoundRect(tctx, 4.5, 3.5, 15, 15, 4, '#1e293b', '#475569', '#09090b');
      inkedRoundRect(tctx, 6.8, 5.8, 10.4, 8.5, 2.2, '#334155', '#94a3b8');
      tctx.fillStyle = '#eab308';
      tctx.fillRect(8.5, 8.5, 7, 1.8);
      // Seismic kinetic warhammer
      inkedRoundRect(wctx, 2, 8.5, 18, 3.2, 1.2, '#475569', '#94a3b8');
      inkedRoundRect(wctx, 18.5, 3.2, 12.5, 13.6, 2.4, '#1e293b', '#64748b', '#09090b');
      inkedRoundRect(wctx, 28, 4.5, 3.2, 11, 1, '#38bdf8', '#bae6fd');
      break;
    }

    // ==================== BARRACKS TROOPS (army olive drab) ====================
    case 'soldier': {
      skinColor = '#e9b48a';
      shirtColor = '#556b2f';
      pantColor = '#3f4f24';
      bootColor = '#1c1917';
      scale = 0.95;
      inkedRoundRect(hctx, 7, 7.8, 10.4, 10.2, 4.2, skinColor, '#fed7aa', '#c98a5b');
      drawHumanEyes(hctx, 10, 12.6, false);
      // Steel pot helmet + chin strap
      inkedRoundRect(hctx, 5.6, 3.8, 13.2, 6.4, 3.2, '#4d5d2a', '#7a8f45', '#2f3a18');
      hctx.fillStyle = '#1c1917';
      hctx.fillRect(8.2, 10, 1.1, 6.6);
      // Field jacket + webbing belt and ammo pouches
      inkedRoundRect(tctx, 6.5, 4.5, 11, 13.5, 3.2, '#556b2f', '#7a8f45', '#33401a');
      inkedRoundRect(tctx, 6.6, 12.2, 10.8, 2.4, 1, '#3b2f1e', '#6b5a3a');
      inkedRoundRect(tctx, 8, 13.4, 3, 3.2, 0.8, '#4a3b25');
      inkedRoundRect(tctx, 13, 13.4, 3, 3.2, 0.8, '#4a3b25');
      // Service rifle: wooden stock, black receiver, thin barrel
      inkedRoundRect(wctx, 2.5, 9.2, 9, 3.6, 1.3, '#6b4423', '#9a6a3a');
      inkedRoundRect(wctx, 10.5, 8.2, 11, 3.4, 1, '#27272a', '#71717a', '#09090b');
      inkedRoundRect(wctx, 21, 8.8, 9.5, 1.9, 0.8, '#3f3f46', '#a1a1aa');
      inkedRoundRect(wctx, 14.5, 11.2, 2.6, 4.6, 0.8, '#18181b');
      break;
    }

    case 'guard': {
      skinColor = '#dba57c';
      shirtColor = '#374151';
      pantColor = '#1f2937';
      bootColor = '#09090b';
      scale = 0.99;
      widthFactor = 1.1;
      inkedRoundRect(hctx, 6.6, 7.4, 11.2, 10.8, 4.4, skinColor, '#fed7aa', '#b98258');
      // Riot helmet with a clear face shield
      inkedRoundRect(hctx, 5.4, 3.4, 13.4, 7, 3.4, '#374151', '#6b7280', '#111827');
      inkedRoundRect(hctx, 9.2, 8.6, 9.4, 6.4, 2, 'rgba(186, 230, 253, 0.55)', 'rgba(255,255,255,0.7)', undefined, 1.1);
      // Padded vest with an olive unit patch
      inkedRoundRect(tctx, 5.6, 4.2, 12.8, 14, 3.4, '#374151', '#6b7280', '#111827');
      inkedRoundRect(tctx, 7, 6, 10, 7.5, 2, '#4b5563', '#9ca3af', '#1f2937');
      inkedRoundRect(tctx, 13, 6.8, 3.2, 2.4, 0.6, '#65a30d');
      // Baton behind a rectangular riot shield
      inkedRoundRect(wctx, 3, 9, 15, 2.6, 1.1, '#18181b', '#52525b');
      inkedRoundRect(wctx, 17.5, 1.5, 8.5, 17, 2.2, '#64748b', '#cbd5e1', '#334155');
      inkedRoundRect(wctx, 19.4, 4, 4.6, 3.4, 0.8, 'rgba(186, 230, 253, 0.8)');
      break;
    }

    case 'sapper': {
      skinColor = '#c98f66';
      shirtColor = '#a3875a';
      pantColor = '#6b5a3a';
      bootColor = '#292524';
      scale = 0.96;
      inkedRoundRect(hctx, 7, 7.8, 10.4, 10.2, 4.2, skinColor, '#f0c9a6', '#a56f49');
      drawHumanEyes(hctx, 10, 12.6, true, '#f59e0b'); // amber blast goggles
      // Desert helmet + goggle strap
      inkedRoundRect(hctx, 5.8, 3.8, 12.8, 6.2, 3.2, '#b59a66', '#dcc693', '#7c6a43');
      hctx.fillStyle = '#292524';
      hctx.fillRect(6.4, 9.2, 4, 1.1);
      // Khaki shirt + shell bandolier across the chest
      inkedRoundRect(tctx, 6.5, 4.5, 11, 13.5, 3.2, '#a3875a', '#cdb489', '#6b5a3a');
      tctx.save();
      tctx.translate(12, 11);
      tctx.rotate(-0.6);
      inkedRoundRect(tctx, -7, -1.4, 14, 2.8, 1, '#3b2f1e', '#6b5a3a', undefined, 1.1);
      tctx.fillStyle = '#dc2626';
      for (let i = -5; i <= 4; i += 3) tctx.fillRect(i, -0.9, 1.6, 1.8);
      tctx.restore();
      // Sawn-off pump shotgun
      inkedRoundRect(wctx, 3, 9, 8.5, 4.2, 1.4, '#6b4423', '#9a6a3a');
      inkedRoundRect(wctx, 10.5, 7.6, 13.5, 3.6, 1.1, '#3f3f46', '#a1a1aa', '#18181b');
      inkedRoundRect(wctx, 13.5, 10.9, 6.5, 2.6, 1, '#78350f', '#b45309');
      break;
    }

    case 'gunner': {
      skinColor = '#b5794f';
      shirtColor = '#4d5d2a';
      pantColor = '#374220';
      bootColor = '#1c1917';
      scale = 1.03;
      widthFactor = 1.12;
      inkedRoundRect(hctx, 6.6, 7.6, 11.2, 10.6, 4.4, skinColor, '#e0a77c', '#8d5a36');
      drawHumanEyes(hctx, 10.2, 12.4, true);
      // Maroon beret + cap badge, cigar stub
      inkedRoundRect(hctx, 5.2, 4.2, 12.6, 4.8, 2.4, '#7f1d1d', '#b91c1c', '#450a0a');
      inkedCircle(hctx, 14.6, 6.2, 1.3, '#fbbf24');
      hctx.fillStyle = '#78350f';
      hctx.fillRect(16.6, 15.4, 3.4, 1.3);
      // Sleeveless vest + crossed brass ammo belt
      inkedRoundRect(tctx, 5.6, 4.2, 12.8, 14, 3.4, '#4d5d2a', '#7a8f45', '#2f3a18');
      tctx.save();
      tctx.translate(12, 10.5);
      tctx.rotate(0.62);
      inkedRoundRect(tctx, -7.5, -1.5, 15, 3, 1, '#a16207', '#fde047', undefined, 1.1);
      tctx.restore();
      // Light machine gun: stock, boxy receiver with drum, long barrel + bipod
      inkedRoundRect(wctx, 1.5, 9, 8, 4, 1.4, '#3f3f46', '#71717a');
      inkedRoundRect(wctx, 9, 7.2, 12, 5, 1.2, '#27272a', '#71717a', '#09090b');
      inkedRoundRect(wctx, 11.5, 11.6, 6.5, 5.6, 1.6, '#4d5d2a', '#7a8f45', '#2f3a18');
      inkedRoundRect(wctx, 20.5, 8.4, 11.5, 2.4, 0.9, '#3f3f46', '#a1a1aa');
      inkedRoundRect(wctx, 27, 10.4, 1.6, 5, 0.6, '#52525b');
      break;
    }

    case 'marksman': {
      skinColor = '#f0c39c';
      shirtColor = '#3f4f24';
      pantColor = '#2c3a1a';
      bootColor = '#1c1917';
      scale = 0.94;
      widthFactor = 0.94;
      inkedRoundRect(hctx, 7.2, 7.8, 10, 10, 4.2, skinColor, '#ffedd5', '#cf9b72');
      drawHumanEyes(hctx, 10.2, 12.6, true);
      // Face paint stripe + wide boonie hat with leaf scrim
      hctx.fillStyle = 'rgba(39, 54, 21, 0.75)';
      hctx.fillRect(8.4, 13.8, 8, 1.3);
      inkedRoundRect(hctx, 3.6, 7.2, 17, 2.4, 1.2, '#3f4f24', '#65803a', '#243016');
      inkedRoundRect(hctx, 6.8, 3.6, 10.6, 4.4, 2.2, '#4d5d2a', '#7a8f45', '#2f3a18');
      hctx.fillStyle = '#8a9a4a';
      hctx.fillRect(8.2, 4.4, 2, 1.4);
      hctx.fillRect(13.2, 5.2, 2.2, 1.4);
      // Ghillie smock: ragged camo strips
      inkedRoundRect(tctx, 6.6, 4.5, 10.8, 13.6, 3.2, '#3f4f24', '#65803a', '#243016');
      tctx.fillStyle = '#8a9a4a';
      tctx.fillRect(8, 6.5, 2.4, 1.6);
      tctx.fillRect(12.6, 9, 3, 1.6);
      tctx.fillStyle = '#5b4a2a';
      tctx.fillRect(9.4, 11.6, 2.8, 1.6);
      tctx.fillRect(13.6, 14, 2.2, 1.6);
      // Designated marksman rifle: wooden stock, long barrel, scope
      inkedRoundRect(wctx, 1.2, 9, 10, 4, 1.4, '#6b4423', '#9a6a3a');
      inkedRoundRect(wctx, 10.5, 8.2, 21.5, 2.6, 1, '#27272a', '#a1a1aa', '#09090b');
      inkedRoundRect(wctx, 12.5, 5.2, 9.5, 2.6, 1.2, '#18181b', '#a3e635');
      break;
    }

    case 'hound':
    case 'turret':
    case 'drone':
    case 'tesla':
    case 'barricade':
    case 'watchtower':
    case 'barracks':
    case 'zombie_dog':
    case 'raptor':
    case 'trike':
    case 'rex':
    case 'zombie_raptor':
    case 'zombie_rex':
    case 'infested_bus':
    case 'flyer': {
      // Dinosaurs only take their footprint (shadow width) and overall size from here
      if (subType === 'barracks') widthFactor = 2.7;
      else if (subType === 'raptor' || subType === 'zombie_raptor') widthFactor = 1.8;
      else if (subType === 'trike') widthFactor = 2.7;
      else if (subType === 'rex') widthFactor = 3.0;
      else if (subType === 'zombie_rex') {
        scale = 1.15;
        widthFactor = 3.0;
      }
      // Custom non-humanoid rigs rendered directly in PixelArtRenderer, bake fallback badge
      inkedCircle(hctx, 12, 12, 6, '#475569', '#94a3b8');
      inkedRoundRect(tctx, 6, 6, 12, 12, 3, '#334155', '#64748b');
      inkedRoundRect(wctx, 6, 7, 18, 5, 2, '#64748b', '#cbd5e1');
      break;
    }

    // ==================== ZOMBIES ====================
    case 'walker': {
      skinColor = '#7c9a6d';
      shirtColor = '#64748b';
      pantColor = '#334155';
      inkedRoundRect(hctx, 7, 7.2, 10.5, 10.8, 4.4, skinColor, '#a3be8c', '#4d6643');
      drawZombieEyes(hctx, 10, 12.2, '#ef4444');
      // Bloodied jaw
      hctx.fillStyle = '#991b1b';
      hctx.fillRect(11.5, 14.8, 5.2, 2.6);
      // Torn bloody civilian shirt exposing ribs
      inkedRoundRect(tctx, 6.5, 4.6, 11, 13.4, 3.2, '#64748b', '#94a3b8', '#334155');
      tctx.fillStyle = '#991b1b';
      tctx.beginPath();
      tctx.arc(13, 11, 3.2, 0, Math.PI * 2);
      tctx.fill();
      break;
    }

    case 'runner': {
      skinColor = '#84a976';
      shirtColor = '#b91c1c';
      pantColor = '#1e293b';
      scale = 0.97;
      inkedRoundRect(hctx, 7.2, 7.4, 10.2, 10.4, 4.2, skinColor, '#b5d6a7', '#4f6d44');
      drawZombieEyes(hctx, 10.4, 12.0, '#fbbf24');
      hctx.fillStyle = '#dc2626';
      hctx.fillRect(11.5, 14.4, 5.5, 3);
      // Shredded crimson track jacket
      inkedRoundRect(tctx, 6.8, 4.8, 10.4, 13, 3.2, '#dc2626', '#f87171', '#7f1d1d');
      tctx.fillStyle = '#fef08a';
      tctx.fillRect(10.5, 5.5, 2, 11);
      break;
    }

    case 'crit_zombie': {
      skinColor = '#6d8764';
      shirtColor = '#581c87';
      pantColor = '#18181b';
      scale = 1.06;
      widthFactor = 1.08;
      inkedRoundRect(hctx, 6.8, 7.0, 11, 11, 4.4, skinColor, '#95b08b', '#3f5239');
      drawZombieEyes(hctx, 10.2, 12.0, '#ff2a55');
      // Glowing crimson veins & feral fangs
      hctx.fillStyle = '#ef4444';
      hctx.fillRect(11, 14.5, 6, 3.2);
      inkedRoundRect(tctx, 6.0, 4.4, 12, 13.8, 3.4, '#4c1d95', '#7c3aed', '#2e1065');
      tctx.fillStyle = '#ef4444';
      tctx.fillRect(9, 7.5, 6, 4.5);
      break;
    }

    case 'armored': {
      skinColor = '#6b8763';
      shirtColor = '#1e293b';
      pantColor = '#0f172a';
      scale = 1.1;
      widthFactor = 1.16;
      inkedRoundRect(hctx, 6.4, 7.0, 11.4, 11, 4.4, skinColor, '#93ad8b', '#44593e');
      // Cracked SWAT riot helmet + ballistic visor
      inkedRoundRect(hctx, 5.4, 4.0, 13.2, 7.2, 3.4, '#1e293b', '#475569', '#09090b');
      inkedRoundRect(hctx, 10.5, 8.2, 8.5, 4.6, 1.4, 'rgba(56, 189, 248, 0.65)', '#e0f2fe');
      drawZombieEyes(hctx, 10.5, 12.0, '#ef4444');
      // Heavy SWAT armor torso
      inkedRoundRect(tctx, 5.2, 4.0, 13.6, 14.4, 3.6, '#1e293b', '#475569', '#09090b');
      tctx.fillStyle = '#94a3b8';
      tctx.fillRect(7.5, 7.2, 9, 2.2);
      break;
    }

    case 'skeleton': {
      skinColor = '#e2e8f0';
      shirtColor = '#cbd5e1';
      pantColor = '#64748b';
      scale = 0.94;
      widthFactor = 0.86;
      // Crisp bone skull
      inkedRoundRect(hctx, 7.4, 7.0, 9.6, 10.2, 4.4, '#e2e8f0', '#ffffff', '#94a3b8');
      drawZombieEyes(hctx, 10.2, 11.8, '#ef4444');
      hctx.fillStyle = INK;
      hctx.fillRect(11, 14.8, 5, 1.4);
      // Ribcage torso
      inkedRoundRect(tctx, 7.8, 5.0, 8.4, 12.5, 2.6, '#cbd5e1', '#f8fafc', '#64748b');
      tctx.fillStyle = INK;
      for (let ry = 7; ry <= 14; ry += 2.6) {
        tctx.fillRect(8.8, ry, 6.4, 1.1);
      }
      break;
    }

    case 'hero': {
      // The player's commander: red bandana, tactical shades, black jacket with gold badge
      skinColor = '#e9b48a';
      shirtColor = '#111827';
      pantColor = '#334155';
      bootColor = '#1c1917';
      // The hero stands clearly taller and broader than every other unit
      scale = 1.45;
      widthFactor = 1.3;
      inkedRoundRect(hctx, 6.6, 7.4, 11.2, 10.8, 4.4, skinColor, '#fed7aa', '#c88b61');
      drawHumanEyes(hctx, 10.2, 12.2, true, '#0f172a');
      // Red bandana with trailing knot
      inkedRoundRect(hctx, 5.6, 4.6, 12.6, 4.6, 2, '#dc2626', '#f87171', '#7f1d1d');
      inkedRoundRect(hctx, 3.2, 6.4, 3.4, 5.6, 1.2, '#b91c1c', undefined, undefined, 1);
      // Stubble
      hctx.fillStyle = 'rgba(80, 55, 35, 0.35)';
      hctx.fillRect(9, 15, 8, 2.4);
      // Black tactical jacket, gold commander badge, ammo strap
      inkedRoundRect(tctx, 5.6, 4.2, 12.8, 14, 3.4, '#111827', '#374151', '#030712');
      tctx.strokeStyle = '#a16207';
      tctx.lineWidth = 2;
      tctx.beginPath();
      tctx.moveTo(7, 5.5);
      tctx.lineTo(17, 16.5);
      tctx.stroke();
      inkedCircle(tctx, 14.6, 8, 1.8, '#facc15', '#fef9c3', 0.9);
      // Default weapon art (the real one is swapped live from getHeroWeaponArt)
      inkedRoundRect(wctx, 10, 8.4, 20, 2.8, 1, '#cbd5e1', '#ffffff', '#64748b');
      break;
    }

    case 'acid_spitter': {
      skinColor = '#7a9a52';
      shirtColor = '#3f6212';
      pantColor = '#292524';
      scale = 1.04;
      widthFactor = 1.06;
      inkedRoundRect(hctx, 6.6, 7.2, 11.2, 11, 4.4, skinColor, '#a3c27a', '#4d6133');
      drawZombieEyes(hctx, 10.2, 11.8, '#a3e635');
      // Swollen acid gland throat + dripping green drool
      inkedCircle(hctx, 14.5, 16.6, 3.4, '#84cc16', '#d9f99d', 1.1);
      hctx.fillStyle = '#a3e635';
      hctx.fillRect(15.4, 18.8, 1.6, 3.8);
      // Hazmat rags stained with corrosive splashes
      inkedRoundRect(tctx, 6.2, 4.4, 11.6, 13.8, 3.2, '#3f6212', '#65a30d', '#1a2e05');
      inkedCircle(tctx, 10, 9, 2.2, '#a3e635', '#ecfccb', 0.9);
      inkedCircle(tctx, 14.5, 13, 1.6, '#a3e635', undefined, 0.8);
      break;
    }

    case 'bloated': {
      skinColor = '#84a370';
      shirtColor = '#0284c7';
      pantColor = '#1e293b';
      scale = 1.22;
      widthFactor = 1.38;
      inkedRoundRect(hctx, 5.8, 6.8, 12.4, 11.4, 5.2, skinColor, '#b5d49c', '#526b42');
      drawZombieEyes(hctx, 10.5, 11.8, '#84cc16');
      // Massive swollen paramedic belly with glowing volatile pustules
      inkedRoundRect(tctx, 3.4, 3.6, 17.2, 15.8, 6.5, '#0369a1', '#38bdf8', '#0c4a6e');
      inkedCircle(tctx, 13.5, 12.5, 4.8, '#84cc16', '#d9f99d');
      inkedCircle(tctx, 9.2, 9.2, 2.4, '#a3e635', '#ecfccb');
      break;
    }

    case 'kamikaze': {
      skinColor = '#8aa37a';
      shirtColor = '#44403c';
      pantColor = '#292524';
      scale = 0.98;
      inkedRoundRect(hctx, 7.2, 7.4, 10.2, 10.4, 4.2, skinColor, '#b7cfa6', '#51683f');
      drawZombieEyes(hctx, 10.4, 12.0, '#fb923c');
      // Singed hair and a manic grin
      hctx.fillStyle = '#1c1917';
      hctx.fillRect(7.6, 6.4, 9.4, 2.2);
      hctx.fillStyle = '#fef3c7';
      hctx.fillRect(11.2, 15.2, 5.6, 1.4);
      // Dynamite vest: dark harness, three red sticks, a blinking detonator
      inkedRoundRect(tctx, 6.4, 4.6, 11.2, 13.4, 3.2, '#44403c', '#78716c', '#1c1917');
      for (let k = 0; k < 3; k++) {
        inkedRoundRect(tctx, 7.4 + k * 3.2, 7.2, 2.6, 7.6, 1, '#dc2626', '#fca5a5', '#7f1d1d', 0.9);
      }
      tctx.fillStyle = '#fde047';
      tctx.fillRect(7.4, 9.8, 9, 1.2);
      inkedCircle(tctx, 12, 16.2, 1.5, '#f97316', '#fef08a', 0.8);
      break;
    }

    case 'leaper': {
      skinColor = '#93a889';
      shirtColor = '#134e4a';
      pantColor = '#1f2937';
      scale = 0.92;
      widthFactor = 0.84;
      inkedRoundRect(hctx, 7.6, 7.6, 9.6, 10, 4.2, skinColor, '#c3d6b8', '#55694b');
      drawZombieEyes(hctx, 10.6, 12.2, '#fde047');
      // Dark hood pulled over the skull, jaw hanging open
      inkedRoundRect(hctx, 6.2, 4.6, 12, 6.6, 3.4, '#134e4a', '#2dd4bf', '#042f2e');
      hctx.fillStyle = '#7f1d1d';
      hctx.fillRect(11.6, 15, 4.6, 2.4);
      // Lean torso in a torn teal hoodie with a pale stripe
      inkedRoundRect(tctx, 7.4, 4.8, 9.2, 12.8, 3, '#134e4a', '#14b8a6', '#042f2e');
      tctx.fillStyle = '#99f6e4';
      tctx.fillRect(8.6, 8.4, 6.8, 1.2);
      tctx.fillStyle = '#7f1d1d';
      tctx.fillRect(12.4, 12.4, 2.6, 3);
      break;
    }

    case 'brute': {
      skinColor = '#7d8f86';
      shirtColor = '#c2410c';
      pantColor = '#9a3412';
      bootColor = '#1c1917';
      scale = 1.5;
      widthFactor = 1.55;
      inkedRoundRect(hctx, 6.2, 7.2, 11.8, 10.6, 4.6, skinColor, '#a9bab1', '#48564f');
      drawZombieEyes(hctx, 10.4, 11.8, '#f97316');
      // Heavy brow, broken iron muzzle over the jaw
      hctx.fillStyle = '#3f4a44';
      hctx.fillRect(8.2, 9.2, 9.4, 1.6);
      inkedRoundRect(hctx, 10, 14, 8, 3.8, 1.2, '#52525b', '#a1a1aa', '#18181b', 1);
      hctx.fillStyle = INK;
      hctx.fillRect(11.6, 14.6, 0.9, 2.6);
      hctx.fillRect(13.8, 14.6, 0.9, 2.6);
      hctx.fillRect(16, 14.6, 0.9, 2.6);
      // Barrel chest in a ripped orange prison jumpsuit, chain across it
      inkedRoundRect(tctx, 3.8, 3.6, 16.4, 15.4, 5, '#c2410c', '#fb923c', '#7c2d12');
      tctx.fillStyle = skinColor;
      tctx.fillRect(9.4, 5, 5.6, 5.2);
      tctx.strokeStyle = '#a1a1aa';
      tctx.lineWidth = 1.6;
      tctx.setLineDash([2.2, 1.4]);
      tctx.beginPath();
      tctx.moveTo(5, 6);
      tctx.lineTo(19, 16.5);
      tctx.stroke();
      tctx.setLineDash([]);
      tctx.fillStyle = '#18181b';
      tctx.fillRect(6, 13.2, 6.4, 2.6);
      break;
    }

    case 'screamer': {
      skinColor = '#c9d3c4';
      shirtColor = '#e7e5e4';
      pantColor = '#a8a29e';
      scale = 1.02;
      widthFactor = 0.92;
      inkedRoundRect(hctx, 7.2, 7.4, 10.2, 10.6, 4.4, skinColor, '#eef2ec', '#8a9684');
      drawZombieEyes(hctx, 10.4, 11.6, '#e879f9');
      // Long black hair down the back, mouth torn wide open in a scream
      inkedRoundRect(hctx, 4.6, 4.2, 9.4, 15.4, 3.6, '#18181b', '#3f3f46', '#09090b');
      inkedRoundRect(hctx, 7, 4.4, 10.6, 4.2, 2.2, '#18181b', '#3f3f46', '#09090b');
      inkedRoundRect(hctx, 12, 14, 4.6, 4.6, 2, '#450a0a', '#7f1d1d', undefined, 0.9);
      // Stained hospital gown
      inkedRoundRect(tctx, 6.6, 4.6, 10.8, 14, 3.2, '#e7e5e4', '#ffffff', '#a8a29e');
      tctx.fillStyle = '#7f1d1d';
      tctx.fillRect(10.4, 5.4, 4.4, 4.6);
      tctx.fillStyle = 'rgba(127, 29, 29, 0.55)';
      tctx.fillRect(8.2, 13, 3, 3.6);
      break;
    }
  }

  const entry: UnitPartAtlas = {
    head,
    headFlash: makeWhiteFlashClone(head),
    torso,
    torsoFlash: makeWhiteFlashClone(torso),
    weapon,
    weaponFlash: makeWhiteFlashClone(weapon),
    skinColor,
    shirtColor,
    pantColor,
    bootColor,
    scale,
    widthFactor,
  };
  atlasCache.set(subType, entry);
  return entry;
}


// =============================================================================
// HERO ARSENAL ART — swapped live onto the hero's arm (34x20 logical, grip ~8,10)
// =============================================================================
const heroWeaponCache = new Map<string, { img: HTMLCanvasElement; flash: HTMLCanvasElement }>();

export function getHeroWeaponArt(weapon: string): { img: HTMLCanvasElement; flash: HTMLCanvasElement } {
  const hit = heroWeaponCache.get(weapon);
  if (hit) return hit;
  const [img, w] = makeCanvas(34, 20);
  switch (weapon) {
    case 'sword': {
      inkedRoundRect(w, 3, 8.6, 6.5, 2.8, 1, '#7c2d12', '#b45309');
      inkedRoundRect(w, 9, 6, 2.4, 8, 1, '#facc15', '#fef9c3', '#a16207', 1.1);
      w.beginPath();
      w.moveTo(11.4, 8.4);
      w.lineTo(31, 9.2);
      w.lineTo(33, 10);
      w.lineTo(31, 10.8);
      w.lineTo(11.4, 11.6);
      w.closePath();
      w.fillStyle = '#e2e8f0';
      w.fill();
      w.strokeStyle = INK;
      w.lineWidth = 1.2;
      w.stroke();
      w.strokeStyle = '#ffffff';
      w.lineWidth = 0.7;
      w.beginPath();
      w.moveTo(12, 9.4);
      w.lineTo(30, 9.6);
      w.stroke();
      break;
    }
    case 'bow': {
      w.strokeStyle = INK;
      w.lineWidth = 2.6;
      w.beginPath();
      w.arc(4, 10, 9, -1.15, 1.15);
      w.stroke();
      w.strokeStyle = '#a16207';
      w.lineWidth = 1.5;
      w.stroke();
      w.strokeStyle = '#e5e7eb';
      w.lineWidth = 0.6;
      w.beginPath();
      w.moveTo(7.7, 1.8);
      w.lineTo(7.7, 18.2);
      w.stroke();
      // Nocked arrow
      w.strokeStyle = '#78350f';
      w.lineWidth = 1.2;
      w.beginPath();
      w.moveTo(6, 10);
      w.lineTo(28, 10);
      w.stroke();
      w.fillStyle = '#cbd5e1';
      w.beginPath();
      w.moveTo(28, 8);
      w.lineTo(32, 10);
      w.lineTo(28, 12);
      w.closePath();
      w.fill();
      break;
    }
    case 'pistol':
    case 'dual_pistol': {
      inkedRoundRect(w, 7.2, 9.6, 4.4, 6.2, 1.3, '#18181b', '#3f3f46');
      inkedRoundRect(w, 7, 6.8, 13.2, 4, 1.2, '#1f2937', '#9ca3af', '#030712');
      break;
    }
    case 'm16': {
      inkedRoundRect(w, 1, 8.6, 8, 4, 1.2, '#18181b', '#3f3f46');
      inkedRoundRect(w, 8, 7.6, 18, 4, 1.2, '#27272a', '#71717a', '#09090b');
      inkedRoundRect(w, 25.5, 8.6, 7.5, 1.8, 0.8, '#09090b');
      inkedRoundRect(w, 11, 4.6, 6, 2.6, 1, '#27272a', '#52525b'); // carry handle
      inkedRoundRect(w, 14, 11.2, 3.6, 6.6, 1, '#18181b', '#3f3f46'); // magazine
      break;
    }
    case 'ak47': {
      inkedRoundRect(w, 1, 8.4, 8, 4.4, 1.4, '#92400e', '#c2410c', '#451a03'); // wooden stock
      inkedRoundRect(w, 8, 7.6, 12, 4, 1.2, '#3f3f46', '#a1a1aa', '#18181b');
      inkedRoundRect(w, 19, 8, 7, 3, 1, '#92400e', '#c2410c'); // wooden handguard
      inkedRoundRect(w, 25.5, 8.6, 7.5, 1.8, 0.8, '#18181b');
      // Curved banana magazine
      w.beginPath();
      w.moveTo(13.4, 11.4);
      w.quadraticCurveTo(14.4, 16, 17.6, 18.2);
      w.lineTo(19.8, 17.2);
      w.quadraticCurveTo(17, 15, 16.6, 11.4);
      w.closePath();
      w.fillStyle = '#27272a';
      w.fill();
      w.strokeStyle = INK;
      w.lineWidth = 1.1;
      w.stroke();
      break;
    }
    case 'uzi': {
      inkedRoundRect(w, 7, 7, 13, 5, 1.4, '#18181b', '#52525b', '#09090b');
      inkedRoundRect(w, 19.5, 8.4, 4, 2, 0.8, '#09090b');
      inkedRoundRect(w, 10.4, 11.4, 3.4, 8, 1, '#27272a', '#52525b'); // long grip magazine
      break;
    }
    case 'shotgun': {
      inkedRoundRect(w, 3, 8.8, 9, 4.4, 1.4, '#78350f', '#b45309');
      inkedRoundRect(w, 11, 7.5, 19, 3.6, 1.2, '#334155', '#94a3b8', '#0f172a');
      inkedRoundRect(w, 15, 10.8, 8, 2.6, 1, '#57534e', '#a8a29e');
      break;
    }
    case 'bazooka': {
      inkedRoundRect(w, 0, 6.4, 33.5, 6.4, 3, '#3f6212', '#65a30d', '#1a2e05', 1.4);
      inkedRoundRect(w, 29, 5.4, 4.6, 8.4, 1.6, '#1a2e05', '#365314');
      inkedRoundRect(w, 12, 3, 6, 3.4, 1, '#1f2937', '#38bdf8'); // sight
      inkedRoundRect(w, 9, 12.4, 3, 5, 1, '#1f2937');
      w.fillStyle = '#facc15';
      w.fillRect(4, 7.6, 2, 4);
      break;
    }
    case 'katana': {
      inkedRoundRect(w, 2, 8.8, 8, 2.4, 1, '#18181b', '#dc2626'); // wrapped grip
      inkedRoundRect(w, 10, 7.2, 1.8, 5.6, 0.8, '#facc15', '#fef9c3'); // guard
      w.beginPath();
      w.moveTo(11.8, 9);
      w.quadraticCurveTo(24, 7.4, 33.4, 6);
      w.quadraticCurveTo(25, 10.6, 11.8, 11.2);
      w.closePath();
      w.fillStyle = '#f1f5f9';
      w.fill();
      w.strokeStyle = INK;
      w.lineWidth = 1.1;
      w.stroke();
      break;
    }
    case 'chainsaw': {
      inkedRoundRect(w, 2, 6, 11, 8.4, 2, '#ea580c', '#fdba74', '#7c2d12', 1.3); // engine body
      inkedRoundRect(w, 4, 3.4, 7, 2.6, 1, '#18181b', '#52525b'); // top handle
      inkedRoundRect(w, 12.6, 7.6, 20.4, 5, 2.4, '#94a3b8', '#e2e8f0', '#334155', 1.2); // guide bar
      w.fillStyle = '#18181b';
      for (let k = 0; k < 7; k++) {
        w.fillRect(14.4 + k * 2.7, 6.8, 1.3, 1.2);
        w.fillRect(14.4 + k * 2.7, 12.2, 1.3, 1.2);
      }
      break;
    }
    case 'sniper': {
      inkedRoundRect(w, 0, 8.8, 9, 4.2, 1.4, '#3f3f46', '#71717a'); // stock
      inkedRoundRect(w, 8, 8, 13, 3.4, 1.2, '#1f2937', '#6b7280', '#030712');
      inkedRoundRect(w, 20.5, 8.8, 13, 1.8, 0.8, '#09090b'); // long barrel
      inkedRoundRect(w, 10, 4, 10, 3, 1.4, '#111827', '#38bdf8'); // scope
      inkedRoundRect(w, 13, 11.2, 3, 4.4, 1, '#18181b', '#3f3f46'); // magazine
      break;
    }
    case 'minigun': {
      inkedRoundRect(w, 2, 6.4, 12, 7.6, 2, '#27272a', '#71717a', '#09090b', 1.3); // motor housing
      inkedRoundRect(w, 5, 13.4, 5, 5, 1.2, '#a16207', '#facc15'); // ammo box
      inkedRoundRect(w, 13.5, 6.6, 19.5, 1.9, 0.8, '#3f3f46', '#a1a1aa');
      inkedRoundRect(w, 13.5, 9.1, 19.5, 1.9, 0.8, '#3f3f46', '#a1a1aa');
      inkedRoundRect(w, 13.5, 11.6, 19.5, 1.9, 0.8, '#3f3f46', '#a1a1aa');
      inkedRoundRect(w, 29, 5.8, 2.6, 8.6, 1, '#18181b', '#52525b'); // barrel clamp
      break;
    }
    case 'launcher': {
      inkedRoundRect(w, 1, 8.6, 8, 4, 1.4, '#3f3f46', '#71717a'); // stock
      inkedRoundRect(w, 20, 6.8, 12.5, 5.4, 2, '#365314', '#65a30d', '#1a2e05', 1.2); // fat barrel
      inkedCircle(w, 14.5, 10.6, 5.6, '#27272a', '#71717a', 1.3); // revolving drum
      inkedCircle(w, 14.5, 10.6, 1.6, '#09090b');
      inkedRoundRect(w, 9, 13.6, 3, 4.4, 1, '#18181b');
      break;
    }
    case 'molotov': {
      inkedRoundRect(w, 10, 8, 6.4, 9.6, 2, '#92400e', '#f59e0b', '#451a03', 1.2); // bottle
      inkedRoundRect(w, 11.8, 4.6, 2.8, 4, 0.8, '#b45309', '#fcd34d');
      inkedRoundRect(w, 12, 2.6, 2.4, 2.6, 0.6, '#e5e7eb'); // rag
      w.fillStyle = '#f97316';
      w.beginPath();
      w.ellipse(13.2, 1.6, 2.2, 1.8, 0, 0, Math.PI * 2);
      w.fill();
      w.fillStyle = '#fde047';
      w.beginPath();
      w.arc(13.2, 1.9, 1, 0, Math.PI * 2);
      w.fill();
      break;
    }
    case 'dynamite': {
      inkedRoundRect(w, 6, 6, 14, 3.4, 1, '#b91c1c', '#f87171', '#7f1d1d', 1.1);
      inkedRoundRect(w, 6, 9.2, 14, 3.4, 1, '#b91c1c', '#f87171', '#7f1d1d', 1.1);
      inkedRoundRect(w, 6, 12.4, 14, 3.4, 1, '#b91c1c', '#f87171', '#7f1d1d', 1.1);
      inkedRoundRect(w, 11.6, 5.4, 2.8, 11, 0.8, '#27272a'); // strap
      w.strokeStyle = '#a8a29e';
      w.lineWidth = 0.9;
      w.beginPath();
      w.moveTo(20, 7.4);
      w.quadraticCurveTo(24, 3, 26.5, 5);
      w.stroke();
      w.fillStyle = '#fde047';
      w.beginPath();
      w.arc(27, 5, 1.6, 0, Math.PI * 2);
      w.fill();
      break;
    }
    case 'grenade': {
      inkedCircle(w, 13, 11, 4.4, '#3f6212', '#84cc16', 1.2);
      w.strokeStyle = 'rgba(26, 46, 5, 0.6)';
      w.lineWidth = 0.7;
      w.beginPath();
      w.moveTo(9, 11);
      w.lineTo(17, 11);
      w.moveTo(13, 7);
      w.lineTo(13, 15);
      w.stroke();
      inkedRoundRect(w, 11.4, 5, 4, 2.6, 0.8, '#9ca3af', '#e5e7eb');
      w.strokeStyle = '#facc15';
      w.lineWidth = 0.9;
      w.beginPath();
      w.arc(17.4, 5.6, 1.8, 0, Math.PI * 2);
      w.stroke();
      break;
    }
  }
  const entry = { img, flash: makeWhiteFlashClone(img) };
  heroWeaponCache.set(weapon, entry);
  return entry;
}


// =============================================================================
// HERO OUTFITS — one atlas per armor / clothing set (head + torso + palette)
// =============================================================================
export function getHeroAtlas(outfit: HeroOutfitType = 'commander'): UnitPartAtlas {
  const key = `hero:${outfit}`;
  const cached = atlasCache.get(key);
  if (cached) return cached;
  const look = (HERO_OUTFITS[outfit] ?? HERO_OUTFITS.commander).look;
  const [head, hctx] = makeCanvas(24, 24);
  const [torso, tctx] = makeCanvas(24, 24);
  const [weapon, wctx] = makeCanvas(34, 20);
  const skin = '#e9b48a';

  // ---------------- Head + headgear
  if (look.headgear === 'gasmask') {
    inkedRoundRect(hctx, 5.6, 4.2, 12.8, 7, 3, look.jacket, look.jacketHi, look.jacketDark); // hazmat hood
    inkedRoundRect(hctx, 6.4, 7.2, 11.6, 11, 4.4, '#27272a', '#52525b', '#09090b');
    inkedCircle(hctx, 10.6, 11.6, 1.9, look.accent, '#ecfccb', 0.9);
    inkedCircle(hctx, 15, 11.6, 1.9, look.accent, '#ecfccb', 0.9);
    inkedCircle(hctx, 13.6, 16.6, 2.4, '#a1a1aa', '#e4e4e7', 1);
  } else {
    inkedRoundRect(hctx, 6.6, 7.4, 11.2, 10.8, 4.4, skin, '#fed7aa', '#c88b61');
    drawHumanEyes(hctx, 10.2, 12.2, true, look.headgear === 'hood' ? undefined : '#0f172a');
    switch (look.headgear) {
      case 'bandana':
        inkedRoundRect(hctx, 5.6, 4.6, 12.6, 4.6, 2, look.headColor, '#f87171', '#7f1d1d');
        inkedRoundRect(hctx, 3.2, 6.4, 3.4, 5.6, 1.2, look.headColor, undefined, undefined, 1);
        hctx.fillStyle = 'rgba(80, 55, 35, 0.35)';
        hctx.fillRect(9, 15, 8, 2.4);
        break;
      case 'cap':
        inkedRoundRect(hctx, 5.8, 4.2, 12.2, 5.4, 2.6, look.headColor, look.jacketHi, look.jacketDark);
        inkedRoundRect(hctx, 13.4, 7.8, 6.6, 2, 1, look.jacketDark);
        break;
      case 'hood':
        inkedRoundRect(hctx, 5.2, 3.6, 13.4, 8.4, 3.6, look.headColor, look.jacketHi, look.jacketDark);
        inkedRoundRect(hctx, 8.4, 13.2, 9.8, 4.8, 1.6, look.headColor, undefined, undefined, 1.1);
        hctx.fillStyle = look.accent;
        hctx.fillRect(5.6, 9.2, 12.4, 1.2);
        break;
      case 'helmet':
        inkedRoundRect(hctx, 5, 3, 14, 7.6, 4, look.headColor, look.jacketHi, look.jacketDark);
        hctx.fillStyle = look.accent;
        hctx.fillRect(12.4, 8.4, 6, 1.3);
        break;
      case 'beret':
        inkedRoundRect(hctx, 5.4, 3.6, 12, 4.8, 2.4, look.headColor, '#b91c1c', '#450a0a');
        inkedCircle(hctx, 8, 5.8, 1.3, look.accent, '#fef9c3', 0.8);
        hctx.fillStyle = 'rgba(80, 55, 35, 0.3)';
        hctx.fillRect(9, 15, 8, 2.4);
        break;
    }
  }

  // ---------------- Torso + outfit details
  inkedRoundRect(tctx, 5.6, 4.2, 12.8, 14, 3.4, look.jacket, look.jacketHi, look.jacketDark);
  switch (outfit) {
    case 'commander':
      tctx.strokeStyle = '#a16207';
      tctx.lineWidth = 2;
      tctx.beginPath();
      tctx.moveTo(7, 5.5);
      tctx.lineTo(17, 16.5);
      tctx.stroke();
      inkedCircle(tctx, 14.6, 8, 1.8, look.accent, '#fef9c3', 0.9);
      break;
    case 'scout':
      tctx.strokeStyle = '#78350f';
      tctx.lineWidth = 1.6;
      tctx.beginPath();
      tctx.moveTo(16.5, 5);
      tctx.lineTo(7.5, 16.5);
      tctx.stroke();
      inkedRoundRect(tctx, 7, 12.5, 4.4, 3.6, 1, '#a16207', '#ca8a04');
      break;
    case 'tactical':
      inkedRoundRect(tctx, 6.6, 5.6, 10.8, 9.6, 2.2, '#1e293b', '#475569', '#09090b');
      inkedRoundRect(tctx, 7.4, 12.4, 3, 3, 0.8, '#334155');
      inkedRoundRect(tctx, 11.2, 12.4, 3, 3, 0.8, '#334155');
      inkedRoundRect(tctx, 15, 12.4, 2.2, 3, 0.8, '#334155');
      tctx.fillStyle = look.accent;
      tctx.fillRect(8, 7, 3, 1.4);
      break;
    case 'ninja':
      tctx.strokeStyle = look.accent;
      tctx.lineWidth = 2.2;
      tctx.beginPath();
      tctx.moveTo(6.5, 12);
      tctx.lineTo(17.5, 12.8);
      tctx.stroke();
      inkedRoundRect(tctx, 4, 11.4, 3.4, 4.6, 1, look.accent, undefined, undefined, 0.9);
      break;
    case 'hazmat':
      inkedCircle(tctx, 12, 10.5, 3.2, '#18181b', undefined, 1);
      tctx.fillStyle = look.accent;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3 - Math.PI / 2;
        tctx.beginPath();
        tctx.arc(12 + Math.cos(a) * 1.6, 10.5 + Math.sin(a) * 1.6, 1, 0, Math.PI * 2);
        tctx.fill();
      }
      break;
    case 'heavy':
      inkedRoundRect(tctx, 3.6, 3.4, 6.6, 5.6, 2.4, '#a8a29e', '#e7e5e4', '#57534e');
      inkedRoundRect(tctx, 13.8, 3.4, 6.6, 5.6, 2.4, '#a8a29e', '#e7e5e4', '#57534e');
      inkedRoundRect(tctx, 7.4, 8, 9.2, 8.6, 2, '#78716c', '#d6d3d1', '#44403c');
      tctx.fillStyle = look.accent;
      tctx.fillRect(10.4, 10.6, 3.4, 1.4);
      break;
    case 'commando':
      tctx.strokeStyle = '#a16207';
      tctx.lineWidth = 1.8;
      tctx.beginPath();
      tctx.moveTo(7, 5.5);
      tctx.lineTo(17, 16.5);
      tctx.moveTo(17, 5.5);
      tctx.lineTo(7, 16.5);
      tctx.stroke();
      tctx.fillStyle = '#facc15';
      for (let k = 0; k < 4; k++) {
        tctx.fillRect(8.6 + k * 2.2, 7.6 + k * 2.2, 1, 1.6);
      }
      break;
  }

  inkedRoundRect(wctx, 10, 8.4, 20, 2.8, 1, '#cbd5e1', '#ffffff', '#64748b');

  const bulky = outfit === 'heavy';
  const entry: UnitPartAtlas = {
    head,
    headFlash: makeWhiteFlashClone(head),
    torso,
    torsoFlash: makeWhiteFlashClone(torso),
    weapon,
    weaponFlash: makeWhiteFlashClone(weapon),
    skinColor: skin,
    shirtColor: look.jacket,
    pantColor: look.pants,
    bootColor: look.boots,
    scale: bulky ? 1.52 : 1.45,
    widthFactor: bulky ? 1.5 : outfit === 'scout' || outfit === 'ninja' ? 1.2 : 1.3,
  };
  atlasCache.set(key, entry);
  return entry;
}

// =============================================================================
// BACK VIEW PARTS — the head and torso seen from behind, made from the side-view
// parts (THIRD PERSON shows units walking away from the camera)
// =============================================================================
export interface BackParts {
  head: HTMLCanvasElement;
  headFlash: HTMLCanvasElement;
  torso: HTMLCanvasElement;
  torsoFlash: HTMLCanvasElement;
}
const backCache = new WeakMap<UnitPartAtlas, BackParts>();

/** Darker shade of a #rrggbb colour (0..1). */
function shade(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - k))));
  return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

/**
 * Back of the head: whatever the head wears on top stays, and the face below the brow line
 * becomes the back of the head (hair, or rotten scalp on the infected), with its own ink rim.
 * Back of the torso: the chest details (badges, ties, buttons) are covered by plain cloth with a seam.
 */
export function getBackParts(atlas: UnitPartAtlas, hairColor: string): BackParts {
  const cached = backCache.get(atlas);
  if (cached) return cached;
  const S = ATLAS_SCALE;
  const W = atlas.head.width;
  const H = atlas.head.height;
  const HAIRLINE = 9.3 * S;

  // Head: face filled with hair below the hairline
  const filled = document.createElement('canvas');
  filled.width = W;
  filled.height = H;
  const fctx = filled.getContext('2d')!;
  fctx.drawImage(atlas.head, 0, 0);
  fctx.globalCompositeOperation = 'source-atop';
  fctx.fillStyle = hairColor;
  fctx.fillRect(0, HAIRLINE, W, H - HAIRLINE);
  // a few darker strands and a lighter crown so it reads as hair, not a blob
  fctx.strokeStyle = shade(hairColor.startsWith('#') ? hairColor : '#3b2416', 0.35);
  fctx.lineWidth = 0.7 * S;
  for (let i = 0; i < 4; i++) {
    const x = (8.6 + i * 2.2) * S;
    fctx.beginPath();
    fctx.moveTo(x, HAIRLINE + 0.6 * S);
    fctx.quadraticCurveTo(x + 0.8 * S, 13.5 * S, x - 0.3 * S, 17 * S);
    fctx.stroke();
  }
  const ink = document.createElement('canvas');
  ink.width = W;
  ink.height = H;
  const ictx = ink.getContext('2d')!;
  ictx.drawImage(atlas.head, 0, 0);
  ictx.globalCompositeOperation = 'source-in';
  ictx.fillStyle = INK;
  ictx.fillRect(0, 0, W, H);

  const head = document.createElement('canvas');
  head.width = W;
  head.height = H;
  const hctx = head.getContext('2d')!;
  // ink silhouette, then the hair a touch smaller inside it (an outline around the back of the
  // head) and the original headgear on top, above the hairline
  hctx.drawImage(ink, 0, 0);
  hctx.save();
  hctx.beginPath();
  hctx.rect(0, HAIRLINE, W, H - HAIRLINE);
  hctx.clip();
  const cx = 12.2 * S;
  const cy = 12.8 * S;
  const k = 0.88;
  hctx.translate(cx, cy);
  hctx.scale(k, k);
  hctx.translate(-cx, -cy);
  hctx.drawImage(filled, 0, 0);
  hctx.restore();
  hctx.save();
  hctx.beginPath();
  hctx.rect(0, 0, W, HAIRLINE);
  hctx.clip();
  hctx.drawImage(atlas.head, 0, 0);
  hctx.restore();

  // Torso: plain cloth over the chest details, with a back seam
  const torso = document.createElement('canvas');
  torso.width = atlas.torso.width;
  torso.height = atlas.torso.height;
  const tctx = torso.getContext('2d')!;
  tctx.drawImage(atlas.torso, 0, 0);
  tctx.globalCompositeOperation = 'source-atop';
  tctx.globalAlpha = 0.9;
  tctx.fillStyle = atlas.shirtColor;
  tctx.beginPath();
  tctx.roundRect(7.4 * S, 5.2 * S, 9.4 * S, 12 * S, 2.6 * S);
  tctx.fill();
  tctx.globalAlpha = 1;
  tctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  tctx.fillRect(11.7 * S, 6 * S, 0.7 * S, 10.5 * S); // seam
  tctx.fillRect(8 * S, 5.2 * S, 8.2 * S, 0.9 * S); // collar shadow

  const entry: BackParts = {
    head,
    headFlash: makeWhiteFlashClone(head),
    torso,
    torsoFlash: makeWhiteFlashClone(torso),
  };
  backCache.set(atlas, entry);
  return entry;
}

/** Hair colour seen from behind (infected: a darker, rotten scalp). */
export function backHairColor(subType: string, isZombie: boolean, skinColor: string): string {
  if (isZombie) return shade(skinColor.startsWith('#') ? skinColor : '#7c8c5a', 0.28);
  if (subType === 'farmer') return '#e2e8f0';
  if (subType === 'gunslinger') return '#4a2418';
  if (subType === 'medic' || subType === 'nurse') return '#7c4a1e';
  return '#3b2416';
}
