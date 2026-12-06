/**
 * THIRD PERSON solids: small shapes drawn in 3D in a local frame (u forward, v across, h up) —
 * boxes, upright cylinders, balls and rods — with the faces the camera sees, inked outlines and
 * light from above. Used for what rides on the buses' roofs and for the hero.
 */
import { INK } from './hdAtlas';
import { TpsCam, tpsProject } from './thirdPerson';

export interface P3 {
  x: number;
  y: number;
  h: number;
}
export interface Scr {
  sx: number;
  sy: number;
  s: number;
}
/** Local point (u, v, h) → world point. */
export type LocalPt = (u: number, v: number, h: number) => P3;

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${ch((n >> 16) & 255)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

/**
 * Drawing helpers in the local frame `P`, the camera at (camU, camV, camH) in it. With `flash`
 * every shape is drawn white (a hit).
 */
export function tpsSolids(
  ctx: CanvasRenderingContext2D,
  cam: TpsCam,
  P: LocalPt,
  camU: number,
  camV: number,
  camH: number,
  flash: boolean
) {
  const fl = flash;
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
  return { pr, dist, poly, box, cyl, ball, rod, at, col };
}
