/**
 * THIRD PERSON hero: a solid 3D figure (legs, boots, body, arms, head and headgear in the
 * outfit's colours) that walks, turns to its heading and holds its weapon along the real line of
 * fire in 3D, so the shot leaves exactly from the drawn muzzle.
 */
import { HERO_OUTFITS, HERO_WEAPONS, HeroOutfitType, HeroWeaponType } from '../types/game';
import { INK } from './hdAtlas';
import { TpsCam, tpsProject } from './thirdPerson';
import { P3, tpsSolids } from './tps3d';

export interface TpsHeroState {
  /** Feet on the ground (world x, y) and height off it. */
  x: number;
  y: number;
  z: number;
  /** Which way the body faces (ground metric, unit vector). */
  hx: number;
  hz: number;
  /** Line of fire (ground metric x, z and height; unit vector). */
  ax: number;
  az: number;
  ah: number;
  outfit: HeroOutfitType;
  weapon: HeroWeaponType;
  state: string;
  attackProgress: number;
  moving: boolean;
  animTime: number;
  time: number;
  flash: boolean;
}

/** Each gun: length, thickness and colours (barrel, stock), and how far it reaches back. */
const GUNS: Partial<Record<HeroWeaponType, { len: number; w: number; c: string; stock?: string; back: number }>> = {
  pistol: { len: 10, w: 3.0, c: '#27272a', back: 1 },
  dual_pistol: { len: 9, w: 2.6, c: '#27272a', back: 1 },
  uzi: { len: 12, w: 3.4, c: '#1f2937', back: 2 },
  m16: { len: 24, w: 3.3, c: '#1f2937', stock: '#111827', back: 7 },
  ak47: { len: 23, w: 3.4, c: '#3f3f46', stock: '#92400e', back: 7 },
  shotgun: { len: 22, w: 3.6, c: '#52525b', stock: '#78350f', back: 7 },
  sniper: { len: 32, w: 3.0, c: '#334155', stock: '#1e293b', back: 8 },
  minigun: { len: 20, w: 6.0, c: '#52525b', back: 6 },
  launcher: { len: 18, w: 5.4, c: '#3f6212', stock: '#1c1917', back: 5 },
  bazooka: { len: 26, w: 6.2, c: '#3f6212', back: 12 },
};

/**
 * Draws the hero. Returns the muzzle in the world (shots leave from it) and the screen point
 * over its head.
 */
export function drawTpsHero(ctx: CanvasRenderingContext2D, cam: TpsCam, depthW: number, st: TpsHeroState) {
  const look = (HERO_OUTFITS[st.outfit] ?? HERO_OUTFITS.commander).look;
  const bulky = st.outfit === 'heavy';
  const S = bulky ? 1.05 : 1; // overall size
  const wf = (bulky ? 1.5 : st.outfit === 'scout' || st.outfit === 'ninja' ? 1.2 : 1.3) / 1.3; // width
  const skin = '#e9b48a';
  const fx = st.hx;
  const fz = st.hz;
  const z0 = st.y * depthW;
  // local (u forward, v to the hero's right, h up) → world
  const P = (u: number, v: number, h: number): P3 => ({
    x: st.x + (u * fx - v * fz) * S,
    y: (z0 + (u * fz + v * fx) * S) / depthW,
    h: st.z + h * S,
  });
  const dx = cam.x - st.x;
  const dz = cam.z - z0;
  const camU = (dx * fx + dz * fz) / S;
  const camV = (-dx * fz + dz * fx) / S;
  const camH = (cam.h - st.z) / S;
  const { pr, dist, box, cyl, ball, rod, at } = tpsSolids(ctx, cam, P, camU, camV, camH, st.flash);

  // Line of fire in the local frame
  let au = st.ax * fx + st.az * fz;
  let av = -st.ax * fz + st.az * fx;
  let ah = st.ah;
  const cfg = HERO_WEAPONS[st.weapon];
  const category = cfg?.category ?? 'ranged';
  const attacking = st.state === 'attack';
  const p = st.attackProgress;
  const reloading = st.state === 'reload';
  if (reloading) {
    ah = -1.1; // gun lowered while reloading
  }
  {
    const l = Math.hypot(au, av, ah) || 1;
    au /= l;
    av /= l;
    ah /= l;
  }

  // Walk cycle
  const stride = st.moving ? Math.sin(st.animTime * 12) : 0;
  const bob = st.moving ? Math.abs(Math.cos(st.animTime * 12)) * 1.2 : Math.sin(st.time * 3.5) * 0.4;
  const hipH = 13;
  const shH = 25 + bob;
  const shV = 7 * wf;

  // Shadow on the ground
  {
    const pts: ({ sx: number; sy: number } | null)[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const q = P(Math.cos(a) * 9, Math.sin(a) * 7 * wf, 0);
      pts.push(tpsProject(cam, q.x, q.y, 0));
    }
    if (pts.every((q) => q)) {
      ctx.beginPath();
      pts.forEach((q, i) => (i ? ctx.lineTo(q!.sx, q!.sy) : ctx.moveTo(q!.sx, q!.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fill();
    }
  }

  const parts: { d: number; draw: () => void }[] = [];

  // Legs and boots
  for (const side of [-1, 1]) {
    const a = stride * 0.5 * side;
    const hv = side * 3 * wf;
    const fu = Math.sin(a) * hipH;
    const fh = Math.max(1.5, hipH - Math.cos(a) * (hipH - 1.5) - Math.max(0, -a) * 2);
    parts.push({
      d: dist(fu * 0.5, hv, hipH * 0.5),
      draw: () => {
        rod(at(0, hv, hipH + bob), at(fu, hv, fh), 4.6 * wf, look.pants);
        box(fu - 2.2, fu + 3.8, hv - 2 * wf, hv + 2 * wf, Math.max(0, fh - 1.6), fh + 1.4, look.boots);
      },
    });
  }

  // Body (with the outfit's chest detail on the side the camera sees)
  parts.push({
    d: dist(0, 0, 19),
    draw: () => {
      box(-3.2, 3.2, -6 * wf, 6 * wf, hipH - 0.5 + bob, shH + 1, look.jacket);
      if (camU > 3.2 && !st.flash) {
        if (st.outfit === 'tactical' || st.outfit === 'heavy') {
          box(3.2, 4.2, -4.6 * wf, 4.6 * wf, 16 + bob, 24 + bob, st.outfit === 'heavy' ? '#78716c' : '#1e293b');
        } else if (st.outfit === 'commander' || st.outfit === 'commando') {
          rod(at(3.4, -5 * wf, 24.5 + bob), at(3.4, 5 * wf, 14 + bob), 1.6, '#a16207');
          if (st.outfit === 'commando') rod(at(3.4, 5 * wf, 24.5 + bob), at(3.4, -5 * wf, 14 + bob), 1.6, '#a16207');
        } else if (st.outfit === 'scout') {
          rod(at(3.4, 5 * wf, 24.5 + bob), at(3.4, -5 * wf, 14 + bob), 1.4, '#78350f');
        } else if (st.outfit === 'hazmat') {
          ball(3.4, 0, 20 + bob, 2.6, '#18181b', '#3f3f46');
        }
      }
      if (st.outfit === 'heavy') {
        ball(0, -shV, shH + 0.5, 3.6, '#a8a29e', '#e7e5e4');
        ball(0, shV, shH + 0.5, 3.6, '#a8a29e', '#e7e5e4');
      }
    },
  });

  // Head and headgear
  const headH = shH + 6.8;
  parts.push({
    d: dist(0, 0, headH),
    draw: () => {
      const front = camU > 0;
      if (look.headgear === 'hood') {
        if (!front) ball(1.4, 0, headH - 0.4, 4.8, skin, '#fed7aa');
        ball(-0.6, 0, headH, 6.4, look.headColor, '#3f3f46');
        if (front) ball(1.6, 0, headH - 0.4, 4.6, skin, '#fed7aa');
      } else if (look.headgear === 'gasmask') {
        ball(0, 0, headH, 5.8, look.headColor, '#52525b');
      } else {
        ball(0, 0, headH, 5.6, skin, '#fed7aa');
      }
      // eyes on the face, when the camera is in front of it
      if (camU > 1.5 && !st.flash) {
        for (const ev of [-2.1, 2.1]) {
          const q = pr(5.1, ev, headH + 0.4);
          if (!q) continue;
          const r = Math.max(0.6, (look.headgear === 'gasmask' ? 1.6 : 0.9) * q.s);
          ctx.beginPath();
          ctx.arc(q.sx, q.sy, r, 0, Math.PI * 2);
          ctx.fillStyle = look.headgear === 'gasmask' ? look.accent : '#0f172a';
          ctx.fill();
          if (look.headgear === 'gasmask') {
            ctx.lineWidth = Math.max(0.5, 0.8 * q.s);
            ctx.strokeStyle = INK;
            ctx.stroke();
          }
        }
      }
      switch (look.headgear) {
        case 'bandana':
          cyl(0, 0, 5.8, headH + 1.4, headH + 3.8, look.headColor, look.headColor);
          rod(at(-5.4, 0, headH + 2.6), at(-9, -1.8, headH - 1.6), 1.6, look.headColor);
          rod(at(-5.4, 0, headH + 2.6), at(-8.6, 2, headH - 2.4), 1.6, look.headColor);
          break;
        case 'cap':
          cyl(0, 0, 5.8, headH + 1.6, headH + 5.2, look.headColor, look.headColor);
          box(3.5, 9.5, -3.8, 3.8, headH + 1.4, headH + 2.4, look.jacketDark);
          break;
        case 'helmet':
          cyl(0, 0, 6.4, headH + 1.2, headH + 6, look.headColor, look.headColor);
          break;
        case 'beret':
          cyl(-0.8, 0.8, 6.2, headH + 3.4, headH + 5.6, look.headColor, look.headColor);
          break;
        case 'gasmask':
          ball(5.4, 0, headH - 2.6, 2.4, '#a1a1aa', '#e4e4e7');
          break;
        default:
          break;
      }
    },
  });

  // Arms and weapon
  let muzzle: P3 | null = null;
  const handR = (u: number, v: number, h: number) => ball(u, v, h, 1.8, skin, '#fed7aa');
  if (category === 'ranged') {
    const g = GUNS[st.weapon];
    const recoil = attacking ? 2.4 * (1 - p) : 0;
    const big = st.weapon === 'bazooka';
    // grip: at the right side of the chest (clear of the body, so it shows from behind too), the
    // bazooka on the shoulder
    const gu = (big ? 0 : 3) - au * recoil;
    const gv = (big ? shV + 1 : shV + 1.2) - av * recoil;
    const gh = (big ? shH + 2.5 : shH - 1.5) - ah * recoil;
    if (st.weapon === 'bow') {
      // bow held out in the left hand, the arrow along the line of fire, drawn back to the right hand
      const bu = 3 + au * 12;
      const bv = -1 + av * 12;
      const bh = shH - 1 + ah * 12;
      const upL = 10;
      const top = at(bu, bv, bh + upL);
      const bot = at(bu, bv, bh - upL);
      const pull = attacking ? 1 - p : 0.35;
      const nock = at(bu - au * (6 + pull * 6), bv - av * (6 + pull * 6), bh - ah * (6 + pull * 6));
      parts.push({
        d: dist(bu, bv, bh),
        draw: () => {
          rod(at(0, -shV, shH), at(bu, bv, bh), 3.2, look.jacket);
          rod(top, at(bu + au * 3, bv + av * 3, bh), 1.8, '#92400e');
          rod(at(bu + au * 3, bv + av * 3, bh), bot, 1.8, '#92400e');
          rod(top, nock, 0.6, '#e5e7eb');
          rod(bot, nock, 0.6, '#e5e7eb');
          rod(nock, at(bu + au * 5, bv + av * 5, bh + ah * 5), 1.2, '#d6d3d1');
          rod(at(0, shV, shH), nock, 3.2, look.jacket);
          handR(bu, bv, bh);
          handR(nock.x, nock.y, nock.h);
        },
      });
      muzzle = P(bu + au * 5, bv + av * 5, bh + ah * 5);
    } else {
      const gn = g ?? { len: 14, w: 3, c: '#27272a', back: 2 };
      const tipU = gu + au * gn.len;
      const tipV = gv + av * gn.len;
      const tipH = gh + ah * gn.len;
      muzzle = P(tipU, tipV, tipH);
      const backPt = at(gu - au * gn.back, gv - av * gn.back, gh - ah * gn.back);
      const tip = at(tipU, tipV, tipH);
      const support = at(gu + au * gn.len * 0.45, gv + av * gn.len * 0.45, gh + ah * gn.len * 0.45);
      const twoPistols = st.weapon === 'dual_pistol';
      parts.push({
        d: dist(gu + au * gn.len * 0.5, gv, gh),
        draw: () => {
          const gunNear = dist(tipU, tipV, tipH) < dist(0, 0, shH);
          const drawGun = () => {
            if (gn.stock) rod(backPt, at(gu + au * 2, gv + av * 2, gh + ah * 2), gn.w + 0.6, gn.stock);
            rod(at(gu - au * (gn.stock ? 0 : gn.back), gv - av * (gn.stock ? 0 : gn.back), gh - ah * (gn.stock ? 0 : gn.back)), tip, gn.w, gn.c);
            if (st.weapon === 'sniper') {
              rod(at(gu + au * 4, gv + av * 4, gh + 2.6), at(gu + au * 13, gv + av * 13, gh + 2.6 + ah * 9), 2.2, '#0f172a');
            }
            if (st.weapon === 'm16' || st.weapon === 'ak47') {
              rod(at(gu + au * 8, gv + av * 8, gh + ah * 8), at(gu + au * 9.5, gv + av * 9.5, gh + ah * 9.5 - 5), 2.2, gn.stock ?? gn.c);
            }
            if (attacking && p < 0.4) ball(tipU + au * 2, tipV + av * 2, tipH + ah * 2, big ? 5 : 3.4, '#f97316', '#fef08a');
          };
          if (!gunNear) drawGun();
          // right arm to the grip, left arm to the support hand (pistols: both on the grip)
          rod(at(0, shV, shH), at(gu, gv, gh), 3.4 * wf, look.jacket);
          handR(gu, gv, gh);
          if (twoPistols) {
            const lv = -gv;
            rod(at(0, -shV, shH), at(gu, lv, gh), 3.4 * wf, look.jacket);
            rod(at(gu - au, lv - av, gh - ah), at(gu + au * gn.len, lv + av * gn.len, gh + ah * gn.len), gn.w, gn.c);
            handR(gu, lv, gh);
          } else {
            const s = gn.len >= 14 ? support : at(gu, gv, gh);
            rod(at(0, -shV, shH), s, 3.4 * wf, look.jacket);
            handR(s.x, s.y, s.h);
          }
          if (gunNear) drawGun();
        },
      });
    }
  } else if (category === 'melee') {
    // swing: raised behind the shoulder, then down across the front
    const th = attacking ? -1.1 + p * 2.9 : -0.35;
    const reach = attacking ? Math.sin(p * Math.PI) * 4 : 0;
    const hu = 4 + reach;
    const hv = 4.5;
    const hh = shH - 3 + Math.cos(th) * 2;
    const len = st.weapon === 'katana' ? 24 : st.weapon === 'chainsaw' ? 16 : 20;
    const du = Math.sin(th + 0.9);
    const dh = Math.cos(th + 0.9);
    const end = at(hu + du * len, hv - 1.5, hh + dh * len);
    parts.push({
      d: dist(hu + du * len * 0.5, hv, hh + dh * len * 0.5),
      draw: () => {
        rod(at(0, -shV, shH), at(2.5, -shV + 1, shH - 9), 3.4 * wf, look.jacket);
        handR(2.5, -shV + 1, shH - 9);
        rod(at(0, shV, shH), at(hu, hv, hh), 3.4 * wf, look.jacket);
        if (st.weapon === 'chainsaw') {
          rod(at(hu - du * 3, hv, hh - dh * 3), at(hu + du * 4, hv, hh + dh * 4), 6.5, '#f97316');
          rod(at(hu + du * 4, hv, hh + dh * 4), end, 4, '#9ca3af');
        } else {
          rod(at(hu - du * 3, hv, hh - dh * 3), at(hu + du * 1.5, hv, hh + dh * 1.5), 2.6, '#451a03');
          rod(at(hu + du * 1.5, hv - 0.4, hh + dh * 1.5), end, st.weapon === 'katana' ? 1.8 : 2.4, '#e2e8f0');
        }
        handR(hu, hv, hh);
        if (attacking && p > 0.25 && p < 0.8 && !st.flash) {
          // swoosh along the blade's path
          const pts: ({ sx: number; sy: number } | null)[] = [];
          for (let k = 0; k <= 6; k++) {
            const t2 = th + 0.9 - 1.2 + (k / 6) * 1.2;
            pts.push(pr(hu + Math.sin(t2) * len, hv - 1.5, hh + Math.cos(t2) * len));
          }
          if (pts.every((q) => q)) {
            ctx.beginPath();
            pts.forEach((q, i) => (i ? ctx.lineTo(q!.sx, q!.sy) : ctx.moveTo(q!.sx, q!.sy)));
            ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      },
    });
  } else {
    // thrown: the item held up in the right hand, swung forward when throwing
    const th = attacking ? -0.6 + p * 2.2 : -0.6;
    const hu = 1 + Math.sin(th) * 9;
    const hh = shH + Math.cos(th) * 9;
    const hv = shV + 1;
    parts.push({
      d: dist(hu, hv, hh),
      draw: () => {
        rod(at(0, -shV, shH), at(3, -shV, shH - 9), 3.4 * wf, look.jacket);
        handR(3, -shV, shH - 9);
        rod(at(0, shV, shH), at(hu, hv, hh), 3.4 * wf, look.jacket);
        if (!attacking || p < 0.5) {
          if (st.weapon === 'molotov') {
            rod(at(hu, hv, hh), at(hu, hv, hh + 6), 3.2, '#a16207');
            ball(hu, hv, hh + 7, 1.6, '#f97316', '#fef08a');
          } else if (st.weapon === 'dynamite') {
            rod(at(hu, hv, hh - 1), at(hu, hv, hh + 6), 2.6, '#dc2626');
          } else {
            ball(hu, hv, hh + 2, 2.8, '#3f6212', '#84cc16');
          }
        }
        handR(hu, hv, hh);
      },
    });
  }

  parts.sort((a, b) => b.d - a.d);
  ctx.save();
  ctx.lineJoin = 'round';
  for (const part of parts) part.draw();
  ctx.restore();
  return { muzzle, top: pr(0, 0, headH + 10) };
}
