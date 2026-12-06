import { BiomeType, HERO_WEAPONS, HeroOutfitType, HeroWeaponType, SurvivorType, TacticalItemType, ZombieType } from '../types/game';
import {
  backHairColor,
  getBackParts,
  getHeroAtlas,
  getHeroWeaponArt,
  getUnitAtlas,
  INK,
  inkedCircle,
  inkedRoundRect,
  UnitPartAtlas,
} from './hdAtlas';
import {
  drawSoftShadow,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  renderArmoredBus,
  renderBarricade,
  renderBiomeBackground,
  renderForegroundLeftProps,
  renderInfestedBus,
  renderOilDrumHD,
  ROAD_Y_MAX,
  ROAD_Y_MIN,
  syncCanvasHiDPI,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './hdEnvironment';

export {
  LOGICAL_WIDTH,
  LOGICAL_HEIGHT,
  ROAD_Y_MIN,
  ROAD_Y_MAX,
  syncCanvasHiDPI,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  renderBiomeBackground,
  renderForegroundLeftProps,
  renderArmoredBus,
  renderBarricade,
};

export interface RenderUnit {
  /** Placement preview: draw the body only (no health bar, halos or quotes). */
  isGhost?: boolean;
  /** Watchtower: a shooter is inside (green lamp) or it is still empty (blinking red). */
  occupied?: boolean;
  /** Barracks: training progress of the current troop (0..1). */
  prodProgress?: number;
  /** Barracks: training, switched off, waiting for courage, or its squad is full. */
  prodState?: 'on' | 'off' | 'wait' | 'full';
  /** The player's manual hero (drawn with a "TÚ" marker). */
  isHero?: boolean;
  /** Hero: weapon currently held (art + pose are swapped live). */
  heroWeapon?: HeroWeaponType;
  /** Hero: armor / clothing set (look). */
  heroOutfit?: HeroOutfitType;
  /** Hero: gun pitch in radians (+ = down), for 360° aiming. */
  heroAim?: number;
  /**
   * THIRD PERSON: which way the unit is seen. Unset = the usual side / three-quarter view;
   * 'front' = walking at the camera, 'back' = walking away, 'back34' = away and to one side.
   */
  view?: 'front' | 'back' | 'back34';
  /** THIRD PERSON: horizontal squash of the creatures, machines and vehicles turned toward / away from the camera. */
  viewSquash?: number;
  /** Hide the "TÚ" marker (third person: the camera follows the hero anyway). */
  noMarker?: boolean;
  /** Hero: where the tip of its gun was drawn last (canvas pixels), so shots leave from it. */
  muzzleOut?: { x: number; y: number } | null;
  /**
   * THIRD PERSON hero: its gun as the camera sees it — the angle on screen in the sprite's own
   * frame (0 = straight ahead, negative = up) and how much of its length shows (1 = all of it).
   */
  gunScreen?: { ang: number; len: number };
  /** THIRD PERSON hero drawn as a 3D model: only its health bar, reload bar and quotes from here. */
  bodyless?: boolean;
  /** Infested Bus: seconds left with its door open (letting infected out). */
  doorTimer?: number;
  id: string;
  team: 'survivor' | 'zombie';
  subType: SurvivorType | ZombieType;
  level: number;
  x: number;
  y: number;
  z: number;
  hp: number;
  ghostHp?: number;
  maxHp: number;
  state:
    | 'spawning'
    | 'emerging'
    | 'march'
    | 'windup'
    | 'attack'
    | 'reload'
    | 'hurt'
    | 'dying'
    | 'corpse';
  animTime: number;
  attackProgress: number;
  reloadProgress: number;
  whiteFlashTimer: number;
  critTelegraphTimer?: number;
  deathProgress?: number;
  levelUpGlowTimer?: number;
  isLucky: boolean;
  isPlayerControlled: boolean;
  facing: 1 | -1;
  corpseTimer?: number;
  corpseMaxTimer?: number;
  quoteText?: string;
  quoteTimer?: number;
  firstHitReady?: boolean;
  /** Legs keep walking while the arms shoot / reload (walking to a tower, backing away). */
  moving?: boolean;
}

export interface RenderObstacle {
  id: string;
  type: TacticalItemType | 'sandbags';
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  whiteFlashTimer: number;
  healDuration?: number;
  /** Sandbag wall: every pile of the same barricade shares this id (they are sold together). */
  groupId?: string;
}

export interface RenderPickup {
  id: string;
  kind: 'courage' | 'rage';
  amount: number;
  x: number;
  y: number;
  z: number;
  life: number;
}

export interface RenderCrow {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  flying: boolean;
  animOffset: number;
}

export interface RenderParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  LeavesDecal?: boolean;
}

export interface RenderTracer {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  life: number;
  maxLife: number;
  isSniper?: boolean;
  /** THIRD PERSON: the tracer's ends in 3D (ground x, ground y, height), drawn instead of x1..y2. */
  tp?: { x1: number; y1: number; z1: number; x2: number; y2: number; z2: number; hero?: boolean };
}

export interface RenderShell {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  bounces: number;
  color: string;
  w: number;
  h: number;
}

export interface RenderFloatingText {
  id: string;
  text: string;
  subText?: string;
  x: number;
  y: number;
  z: number;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isComic?: boolean;
}

/** Acid ball lobbed by an Acid Spitter (flies in an arc, splashes on landing). */
export interface RenderAcidBlob {
  x: number;
  y: number;
  z: number;
}

/** Corrosive puddle left by an acid splash. */
export interface RenderAcidPool {
  x: number;
  y: number;
  radius: number;
  duration: number;
  maxDuration: number;
}

/** Tesla Coil chain lightning: polyline through the coil tip and every shocked zombie. */
export interface RenderLightningArc {
  points: { x: number; y: number }[];
  life: number;
  maxLife: number;
}

export interface RenderFireZone {
  x: number;
  y: number;
  radius: number;
  duration: number;
  maxDuration?: number;
  /** Burn damage per second to zombies (default 15). */
  dps?: number;
}

const RANGED_SURVIVORS = new Set<string>([
  'farmer',
  'gunslinger',
  'policeman',
  'sniper',
  'flamethrower',
  'turret',
  'drone',
  'tesla',
  'soldier',
  'sapper',
  'gunner',
  'marksman',
]);

/** Height of the Tesla Coil tip above the ground (arc origin), in unit-local pixels. */
export const TESLA_TIP_Z = 37;
/** Height of the Watchtower platform: the shooter inside stands at this z. */
export const TOWER_PLATFORM_Z = 27;
/** Depth offsets of the three sandbag piles that make up one barricade. */
export const BARRICADE_SEGMENT_OFFSETS = [-48, -16, 16, 48];
/** A barricade laid sideways spreads its piles this much wider (they are wider than deep). */
export const BARRICADE_FLAT_SPACING = 1.15;
/** Visual hover height of flying zombies above their ground shadow. */
export const FLYER_HOVER_Z = 30;

function drawSandbag(ctx: CanvasRenderingContext2D, x: number, y: number, flash: boolean, worn: number) {
  inkedRoundRect(
    ctx,
    x - 7,
    y - 4.5,
    14,
    9,
    4,
    flash ? '#ffffff' : worn > 1 ? '#8a7a57' : '#a8946b',
    flash ? '#ffffff' : '#d6c49a',
    '#6b5a3b',
    1.3
  );
  ctx.strokeStyle = 'rgba(60, 45, 25, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 3);
  ctx.lineTo(x - 4, y + 3);
  ctx.moveTo(x + 4, y - 3);
  ctx.lineTo(x + 4, y + 3);
  ctx.stroke();
  if (worn > 0) {
    ctx.fillStyle = 'rgba(30, 22, 12, 0.55)';
    ctx.fillRect(x - 1, y - 1, 3, 2);
  }
}

/** Pyramid of sandbags (one barricade segment) centered at (x, y). */
export function drawSandbagPile(ctx: CanvasRenderingContext2D, x: number, y: number, flash = false, worn = 0) {
  drawSoftShadow(ctx, x, y + 2, 17, 4, 0.36);
  drawSandbag(ctx, x - 7.5, y - 3, flash, worn);
  drawSandbag(ctx, x + 7.5, y - 3, flash, worn);
  if (worn < 2) drawSandbag(ctx, x, y - 10.5, flash, worn);
}

function renderZombieDogRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, flash: boolean) {
  const stride = unit.state === 'march' ? Math.sin(unit.animTime * 20) : 0;
  const lunge = unit.state === 'attack' ? Math.sin(unit.attackProgress * Math.PI) * 6 : 0;
  const fur = flash ? '#ffffff' : '#5f6f4a';
  const dark = flash ? '#f8fafc' : '#2c3522';
  ctx.save();
  ctx.translate(lunge, -Math.abs(stride) * 2);
  for (const [lx, phase] of [
    [-6, stride],
    [-3, -stride],
    [5, -stride],
    [8, stride],
  ]) {
    ctx.save();
    ctx.translate(lx, -7);
    ctx.rotate(phase * 0.6);
    inkedRoundRect(ctx, -1.5, 0, 3, 7.5, 1.1, dark, fur, undefined, 1.1);
    ctx.restore();
  }
  // Ragged tail
  ctx.save();
  ctx.translate(-9, -12);
  ctx.rotate(-0.9 + stride * 0.3);
  inkedRoundRect(ctx, -5, -1.2, 5.5, 2.4, 1, dark, undefined, undefined, 1);
  ctx.restore();
  // Rotting body with exposed ribs
  inkedRoundRect(ctx, -9.5, -14.5, 19, 8.5, 4, fur, '#7c8c62', dark, 1.5);
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-4, -13, 7, 4.5);
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 0.9;
  for (let rx = -3; rx <= 2; rx += 2) {
    ctx.beginPath();
    ctx.moveTo(rx, -12.8);
    ctx.lineTo(rx, -8.8);
    ctx.stroke();
  }
  // Head + torn ear + glowing eye + bloody fangs
  inkedRoundRect(ctx, 6.5, -19.5, 9.5, 8, 3.2, fur, '#7c8c62', dark, 1.4);
  ctx.beginPath();
  ctx.moveTo(8, -19);
  ctx.lineTo(9.2, -23);
  ctx.lineTo(11, -19);
  ctx.closePath();
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  inkedRoundRect(ctx, 13, -16.5, 6.4, 4.4, 1.6, dark);
  inkedCircle(ctx, 11.4, -16.8, 1.3, '#ef4444', '#fecaca', 0.6);
  ctx.fillStyle = '#fef2f2';
  ctx.fillRect(15, -12.6, 1.1, 1.8);
  ctx.fillRect(17.4, -12.6, 1.1, 1.8);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(16, -11.4, 1.2, 2.2);
  ctx.restore();
}

function renderFlyerRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const flap = Math.sin(time * 13 + unit.animTime * 3);
  const dive = unit.state === 'attack' ? Math.sin(unit.attackProgress * Math.PI) : 0;
  const skin = flash ? '#ffffff' : '#6f8b63';
  const wing = flash ? 'rgba(255,255,255,0.95)' : 'rgba(76, 29, 49, 0.92)';
  const bone = flash ? '#ffffff' : '#3b1d2a';
  ctx.save();
  ctx.translate(dive * 6, -FLYER_HOVER_Z + Math.sin(time * 4 + unit.x) * 2.5 + dive * 12);

  // Membranous bat wings (left & right), flapping
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 2, -12);
    ctx.scale(side, 1);
    ctx.rotate(-0.25 + flap * 0.55);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, -9);
    ctx.lineTo(20, -6);
    ctx.lineTo(16, 0);
    ctx.lineTo(19, 4);
    ctx.lineTo(11, 3);
    ctx.lineTo(8, 7);
    ctx.closePath();
    ctx.fillStyle = wing;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = bone;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20, -6);
    ctx.moveTo(9, -9);
    ctx.lineTo(11, 3);
    ctx.stroke();
    ctx.restore();
  }

  // Hunched torso, dangling clawed legs
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2.5, -3);
  ctx.lineTo(-4, 5 + flap);
  ctx.moveTo(2.5, -3);
  ctx.lineTo(3, 5 - flap);
  ctx.stroke();
  ctx.strokeStyle = skin;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  inkedRoundRect(ctx, -5.5, -15, 11, 13, 4, skin, '#93ad86', '#3f5239', 1.4);
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-3, -10, 5, 3);

  // Head with glowing eyes and fanged maw
  inkedRoundRect(ctx, -4.5, -24, 10, 9.5, 4, skin, '#93ad86', '#3f5239', 1.4);
  inkedCircle(ctx, 2, -20, 1.4, '#f43f5e', '#fecdd3', 0.6);
  inkedCircle(ctx, -1.6, -20, 1.2, '#f43f5e', undefined, 0.6);
  ctx.fillStyle = '#fef2f2';
  ctx.fillRect(1, -16.5, 1, 1.6);
  ctx.fillRect(3, -16.5, 1, 1.6);
  ctx.restore();
}

function renderWatchtowerRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const wood = flash ? '#ffffff' : '#8b5a2b';
  const woodHi = flash ? '#ffffff' : '#b07a43';
  const woodDk = '#4a2c12';
  const top = -TOWER_PLATFORM_Z;

  // Two stilts + cross braces
  for (const lx of [-11, 9]) {
    inkedRoundRect(ctx, lx, top, 3, TOWER_PLATFORM_Z + 1, 1, wood, woodHi, woodDk, 1.3);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-9, -2);
  ctx.lineTo(10, top + 4);
  ctx.moveTo(10, -2);
  ctx.lineTo(-9, top + 4);
  ctx.stroke();
  ctx.strokeStyle = wood;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Side ladder
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-13, top);
  ctx.moveTo(-19, 0);
  ctx.lineTo(-17, top);
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let ry = -3; ry > top; ry -= 4.5) {
    ctx.beginPath();
    ctx.moveTo(-18.6, ry);
    ctx.lineTo(-14.4, ry);
    ctx.stroke();
  }

  // Plank platform + low front railing
  inkedRoundRect(ctx, -15, top - 1.5, 30, 5, 1.5, wood, woodHi, woodDk, 1.4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, top - 1);
  ctx.lineTo(-14, top - 8);
  ctx.lineTo(14, top - 8);
  ctx.lineTo(14, top - 1);
  ctx.stroke();
  ctx.strokeStyle = woodHi;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Status lamp: blinking red while empty, steady green once a shooter climbed in
  const occupied = !!unit.occupied;
  const on = occupied || Math.sin(time * 7) > 0;
  inkedCircle(
    ctx,
    14,
    top - 10.5,
    2.1,
    on ? (occupied ? '#4ade80' : '#ef4444') : '#57534e',
    on ? '#ffffff' : undefined,
    1
  );
}

/**
 * Barracks: an olive-drab army hut with a canvas roof, a flag and a status lamp over the door
 * (green = training, amber = waiting for courage, blue = squad full, dark red = switched off).
 * The bar under the roof fills while the next troop is trained.
 */
function renderBarracksRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const wall = flash ? '#ffffff' : '#5b6b33';
  const wallHi = flash ? '#ffffff' : '#7f9248';
  const wallDk = '#2f3a18';
  const roof = flash ? '#ffffff' : '#3f4d22';
  const state = unit.prodState ?? 'on';
  const lit = state !== 'off';

  // Flag pole behind the hut + waving flag
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-19, -20);
  ctx.lineTo(-19, -47);
  ctx.stroke();
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 1;
  ctx.stroke();
  const wave = Math.sin(time * 5 + unit.x * 0.05) * 1.6;
  inkedShape(ctx, flash ? '#ffffff' : lit ? '#b91c1c' : '#57534e', 1.2, () => {
    ctx.moveTo(-19, -47);
    ctx.quadraticCurveTo(-13, -48.5 + wave, -8, -45.5 - wave * 0.5);
    ctx.lineTo(-8, -40.5 - wave * 0.5);
    ctx.quadraticCurveTo(-13, -43.5 + wave, -19, -41.5);
  });

  // Plank walls
  inkedRoundRect(ctx, -23, -21, 46, 22, 2.5, wall, wallHi, wallDk, 1.6);
  ctx.strokeStyle = 'rgba(18, 16, 20, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let px = -15; px <= 15; px += 7.5) {
    ctx.moveTo(px, -19);
    ctx.lineTo(px, -1);
  }
  ctx.stroke();

  // Arched canvas roof + camo patches
  inkedShape(ctx, roof, 1.6, () => {
    ctx.moveTo(-26, -19);
    ctx.quadraticCurveTo(0, -42, 26, -19);
    ctx.lineTo(26, -16.5);
    ctx.lineTo(-26, -16.5);
  });
  if (!flash) {
    ctx.fillStyle = '#566a2c';
    ctx.beginPath();
    ctx.ellipse(-9, -25, 6, 2.6, -0.35, 0, Math.PI * 2);
    ctx.ellipse(11, -24, 5, 2.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c3718';
    ctx.beginPath();
    ctx.ellipse(1, -29, 4.5, 2, 0.1, 0, Math.PI * 2);
    ctx.fill();
    // White army star
    ctx.fillStyle = '#f5f5f4';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 3.1 : 1.3;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(1 + Math.cos(a) * r, -22.5 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Window (lit while the Barracks is on) + door on the side the troops walk out of
  inkedRoundRect(ctx, -17, -14.5, 10, 7, 1.2, flash ? '#ffffff' : lit ? '#fde68a' : '#334155', lit ? '#fffbeb' : undefined, undefined, 1.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-12, -14.5);
  ctx.lineTo(-12, -7.5);
  ctx.stroke();
  inkedRoundRect(ctx, 7, -16, 11, 17, 1.4, flash ? '#ffffff' : '#1c1917', '#44403c', undefined, 1.4);
  inkedCircle(ctx, 9.6, -7.5, 0.9, '#fbbf24', undefined, 0.6);

  // Status lamp over the door
  const blink = Math.sin(time * 8) > 0;
  const lamp =
    state === 'off'
      ? '#7f1d1d'
      : state === 'wait'
      ? blink
        ? '#fbbf24'
        : '#57534e'
      : state === 'full'
      ? '#38bdf8'
      : '#4ade80';
  inkedCircle(ctx, 12.5, -19, 2, lamp, state === 'off' ? undefined : '#ffffff', 1);

  // Training bar under the roof edge (hidden on the placement preview)
  if (!unit.isGhost && state !== 'off') {
    const p = Math.max(0, Math.min(1, unit.prodProgress ?? 0));
    ctx.fillStyle = INK;
    ctx.fillRect(-18, -5.2, 22, 3.4);
    ctx.fillStyle = state === 'wait' ? '#fbbf24' : state === 'full' ? '#38bdf8' : '#a3e635';
    ctx.fillRect(-17.2, -4.4, 20.4 * p, 1.8);
  }
}

/** Jagged electric bolt between two points; regenerated every frame so it flickers. */
function strokeJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  jitter: number
) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(3, Math.round(dist / 9));
  const nx = -(y2 - y1) / (dist || 1);
  const ny = (x2 - x1) / (dist || 1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const off = (Math.random() - 0.5) * 2 * jitter * Math.sin(t * Math.PI);
    ctx.lineTo(x1 + (x2 - x1) * t + nx * off, y1 + (y2 - y1) * t + ny * off);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function renderTeslaRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const firing = unit.state === 'attack';
  const charging = unit.state === 'reload';
  const tipY = -TESLA_TIP_Z;

  // Electric glow around the toroid (pulses idle, flares when discharging)
  const glowA = firing ? 0.85 : charging ? 0.18 : 0.32 + Math.sin(time * 6) * 0.08;
  const glow = ctx.createRadialGradient(0, tipY + 2, 1, 0, tipY + 2, firing ? 24 : 15);
  glow.addColorStop(0, `rgba(165, 243, 252, ${glowA})`);
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, tipY + 2, firing ? 24 : 15, 0, Math.PI * 2);
  ctx.fill();

  // Concrete base slab + steel braces
  inkedRoundRect(ctx, -12, -5.5, 24, 6.5, 2, flash ? '#ffffff' : '#57534e', '#a8a29e', '#292524', 1.4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-9.5, -5);
  ctx.lineTo(-3.5, -17);
  ctx.moveTo(9.5, -5);
  ctx.lineTo(3.5, -17);
  ctx.stroke();
  ctx.strokeStyle = flash ? '#ffffff' : '#94a3b8';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Hazard stripe on the base
  ctx.fillStyle = '#facc15';
  for (let i = -9; i < 9; i += 6) {
    ctx.fillRect(i, -3.6, 3, 2);
  }

  // Insulated column wrapped in copper windings
  inkedRoundRect(ctx, -3.6, -31, 7.2, 27, 2, flash ? '#ffffff' : '#1e293b', '#475569', undefined, 1.3);
  ctx.lineWidth = 1.2;
  for (let wy = -29; wy <= -7; wy += 2.4) {
    ctx.strokeStyle = (Math.round(wy) & 1) === 0 ? '#f59e0b' : '#b45309';
    ctx.beginPath();
    ctx.moveTo(-3.2, wy);
    ctx.lineTo(3.2, wy + 0.6);
    ctx.stroke();
  }

  // Toroid ring + discharge sphere on top
  ctx.fillStyle = flash ? '#ffffff' : '#94a3b8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, tipY + 4, 9.5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(0, tipY + 3, 6.5, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  inkedCircle(ctx, 0, tipY, 3.2, firing ? '#ecfeff' : '#cbd5e1', '#ffffff', 1.3);

  // Idle crackle: little sparks dancing off the toroid
  if (!charging && (firing || Math.random() < 0.45)) {
    ctx.save();
    ctx.lineCap = 'round';
    const n = firing ? 4 : 1 + Math.floor(Math.random() * 2);
    for (let k = 0; k < n; k++) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const len = firing ? 9 + Math.random() * 8 : 5 + Math.random() * 5;
      const ex = Math.cos(ang) * len * 1.3;
      const ey = tipY + Math.sin(ang) * len;
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
      ctx.lineWidth = 1.6;
      strokeJaggedBolt(ctx, 0, tipY, ex, ey, 2.2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.7;
      strokeJaggedBolt(ctx, 0, tipY, ex, ey, 1.2);
    }
    ctx.restore();
  }
}

/** Chain-lightning bolts from the Tesla Coil through each shocked zombie. */
export function renderLightningArcs(ctx: CanvasRenderingContext2D, arcs: RenderLightningArc[]) {
  for (let i = 0; i < arcs.length; i++) {
    const arc = arcs[i];
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let p = 0; p < arc.points.length - 1; p++) {
      const a = arc.points[p];
      const b = arc.points[p + 1];
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 6;
      strokeJaggedBolt(ctx, a.x, a.y, b.x, b.y, 7);
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.95)';
      ctx.lineWidth = 2.4;
      strokeJaggedBolt(ctx, a.x, a.y, b.x, b.y, 6);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      strokeJaggedBolt(ctx, a.x, a.y, b.x, b.y, 3);
      // Impact flash on every shocked zombie
      const hit = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 11);
      hit.addColorStop(0, 'rgba(236, 254, 255, 0.95)');
      hit.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = hit;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Hero projectiles in flight: arrows, bazooka rockets and thrown grenades. */
export interface RenderHeroShot {
  kind: 'arrow' | 'rocket' | 'grenade';
  /** Thrown variants drawn with their own look. */
  skin?: 'molotov' | 'dynamite';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy?: number;
}

export function renderHeroShots(ctx: CanvasRenderingContext2D, shots: RenderHeroShot[], time: number) {
  for (let i = 0; i < shots.length; i++) {
    const p = shots[i];
    const sy = p.y - p.z;
    drawSoftShadow(ctx, p.x, p.y + 1, p.kind === 'rocket' ? 6 : 4, 1.4, 0.28);
    ctx.save();
    // Arrows and rockets point along their flight direction (any angle)
    const dir = p.vx >= 0 ? 1 : -1;
    if (p.kind !== 'grenade' && p.vy) {
      ctx.translate(p.x, sy);
      ctx.rotate(Math.atan2(p.vy, Math.abs(p.vx)) * dir);
      ctx.translate(-p.x, -sy);
    }
    if (p.kind === 'arrow') {
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x - dir * 12, sy);
      ctx.lineTo(p.x, sy);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(p.x, sy - 2);
      ctx.lineTo(p.x + dir * 4, sy);
      ctx.lineTo(p.x, sy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(p.x - dir * 13, sy - 1.6, dir * 3, 3.2);
    } else if (p.kind === 'rocket') {
      // Smoke trail + flame
      for (let k = 1; k <= 4; k++) {
        ctx.fillStyle = `rgba(120, 113, 108, ${0.4 - k * 0.08})`;
        ctx.beginPath();
        ctx.arc(p.x - dir * (8 + k * 6), sy + Math.sin(time * 20 + k) * 1.2, 2.5 + k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(p.x - dir * 8, sy, 4 + Math.random() * 2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      inkedRoundRect(ctx, p.x - (dir > 0 ? 7 : -1), sy - 2.2, 8, 4.4, 2, '#3f6212', '#84cc16', undefined, 1);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(p.x + dir * 1.5, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.skin === 'molotov') {
      // Spinning bottle with a burning rag
      ctx.translate(p.x, sy);
      ctx.rotate(time * 14);
      inkedRoundRect(ctx, -2.2, -3.6, 4.4, 7.2, 1.4, '#92400e', '#f59e0b', undefined, 1);
      inkedRoundRect(ctx, -1, -6, 2, 2.8, 0.6, '#e5e7eb');
      ctx.fillStyle = Math.sin(time * 40) > 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.arc(0, -7.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.skin === 'dynamite') {
      // Tumbling bundle of red sticks with a sparking fuse
      ctx.translate(p.x, sy);
      ctx.rotate(time * 10);
      inkedRoundRect(ctx, -5, -3.4, 10, 3.2, 1, '#b91c1c', '#f87171', undefined, 1);
      inkedRoundRect(ctx, -5, 0.2, 10, 3.2, 1, '#b91c1c', '#f87171', undefined, 1);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-1, -3.6, 2, 7.2);
      ctx.fillStyle = Math.sin(time * 40) > 0 ? '#fde047' : '#ffffff';
      ctx.beginPath();
      ctx.arc(6.5, -3.4, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      inkedCircle(ctx, p.x, sy, 3.4, '#3f6212', '#84cc16', 1.1);
      if (Math.sin(time * 30) > 0) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(p.x + 2.5, sy - 3, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/** Bubbling corrosive puddles left by acid splashes. */
export function renderAcidPools(ctx: CanvasRenderingContext2D, pools: RenderAcidPool[], time: number) {
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i];
    const fade = Math.min(1, p.duration / Math.max(0.01, p.maxDuration) + 0.25);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(101, 163, 13, 0.42)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius, p.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 242, 100, 0.5)';
    ctx.beginPath();
    ctx.ellipse(p.x - 3, p.y - 1, p.radius * 0.55, p.radius * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let b = 0; b < 3; b++) {
      const ph = (time * 1.8 + b * 0.37 + i * 0.13) % 1;
      const bx = p.x + Math.sin(b * 2.3 + i) * p.radius * 0.6;
      const by = p.y + Math.cos(b * 1.7 + i) * p.radius * 0.2 - ph * 4;
      ctx.strokeStyle = `rgba(217, 249, 157, ${1 - ph})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(bx, by, 1 + ph * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Acid balls in flight (glowing green glob with a dripping trail). */
export function renderAcidBlobs(ctx: CanvasRenderingContext2D, blobs: RenderAcidBlob[]) {
  for (let i = 0; i < blobs.length; i++) {
    const b = blobs[i];
    drawSoftShadow(ctx, b.x, b.y + 1, 4, 1.5, 0.3);
    ctx.fillStyle = 'rgba(163, 230, 53, 0.45)';
    ctx.beginPath();
    ctx.arc(b.x + 3, b.y - b.z + 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    inkedCircle(ctx, b.x, b.y - b.z, 3.6, '#84cc16', '#ecfccb', 1.1);
  }
}

/** Translucent preview of a placeable unit (Turret / Tesla) + its attack range, while choosing a spot. */
export function renderPlacementGhost(
  ctx: CanvasRenderingContext2D,
  subType: SurvivorType,
  x: number,
  y: number,
  range: number,
  time: number,
  /** Barricade laid sideways (a wall across a north–south approach) instead of in depth. */
  flatWall = false
) {
  const pulse = 0.94 + Math.sin(time * 7) * 0.06;
  const col = subType === 'tesla' ? '56, 189, 248' : '250, 204, 21';
  if (subType === 'barricade') {
    const o = BARRICADE_SEGMENT_OFFSETS;
    ctx.save();
    ctx.globalAlpha = 0.6;
    for (const off of o) {
      if (flatWall) drawSandbagPile(ctx, x + off * BARRICADE_FLAT_SPACING, y);
      else drawSandbagPile(ctx, x, y + off);
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.4;
    if (flatWall) {
      const half = o[o.length - 1] * BARRICADE_FLAT_SPACING + 20;
      ctx.strokeRect(x - half, y - 18, half * 2, 26);
    } else {
      ctx.strokeRect(x - 20, y + o[0] - 18, 40, o[o.length - 1] - o[0] + 26);
    }
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.fillStyle = `rgba(${col}, 0.12)`;
  ctx.strokeStyle = `rgba(${col}, 0.85)`;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 5]);
  if (range > 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, range * pulse, range * 0.36 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.62;
  renderUnitSprite(
    ctx,
    {
      id: 'ghost',
      team: 'survivor',
      subType,
      level: 1,
      x,
      y,
      z: 0,
      hp: 1,
      maxHp: 1,
      state: 'march',
      animTime: 0,
      attackProgress: 0,
      reloadProgress: 0,
      whiteFlashTimer: 0,
      isLucky: false,
      isPlayerControlled: false,
      facing: 1,
      isGhost: true,
    },
    time
  );
  ctx.restore();
}

function renderUnitGhostHealthBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  level: number,
  hp: number,
  ghostHp: number,
  maxHp: number,
  isSurvivor: boolean
) {
  const safeMax = Math.max(1, maxHp);
  const ratio = Math.max(0, Math.min(1, hp / safeMax));
  const ghostRatio = Math.max(ratio, Math.min(1, ghostHp / safeMax));

  const bx = x - 15;
  const by = topY;

  // Shield Level Badge
  const badgeCol = isSurvivor ? '#2563eb' : '#dc2626';
  const badgeHi = isSurvivor ? '#60a5fa' : '#f87171';
  inkedRoundRect(ctx, bx, by - 2.5, 9.5, 9.5, 2.5, badgeCol, badgeHi, undefined, 1.2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 6px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(level), bx + 4.75, by + 4.5);

  // Health Bar Container + Ghost Damage Trail + Main Fill
  const barW = 20;
  const barX = bx + 10.5;
  inkedRoundRect(ctx, barX, by - 0.5, barW, 5.2, 2.2, '#09090b', undefined, undefined, 1.2);

  if (ghostRatio > ratio + 0.01) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.roundRect(barX + 0.8, by + 0.3, Math.max(1, (barW - 1.6) * ghostRatio), 3.6, 1.4);
    ctx.fill();
  }

  if (ratio > 0) {
    const fillCol = isSurvivor ? '#22c55e' : '#ef4444';
    const hiCol = isSurvivor ? '#86efac' : '#fca5a5';
    const w = Math.max(1.8, (barW - 1.6) * ratio);
    ctx.fillStyle = fillCol;
    ctx.beginPath();
    ctx.roundRect(barX + 0.8, by + 0.3, w, 3.6, 1.4);
    ctx.fill();
    ctx.fillStyle = hiCol;
    ctx.fillRect(barX + 1.2, by + 0.5, Math.max(0.8, w - 0.8), 1.1);
  }
}

function renderHoundRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, flash: boolean) {
  const stride = unit.state === 'march' ? Math.sin(unit.animTime * 18) : 0;
  const lunge = unit.state === 'attack' ? Math.sin(unit.attackProgress * Math.PI) * 5 : 0;
  const bodyCol = flash ? '#ffffff' : '#92400e';
  const darkCol = flash ? '#f8fafc' : '#451a03';
  const vestCol = flash ? '#ffffff' : '#365314';

  ctx.save();
  ctx.translate(lunge, -Math.abs(stride) * 1.8);

  // 4 Galloping Legs
  for (const [lx, phase] of [
    [-6, stride],
    [-3, -stride],
    [5, -stride],
    [8, stride],
  ]) {
    ctx.save();
    ctx.translate(lx, -7);
    ctx.rotate(phase * 0.55);
    inkedRoundRect(ctx, -1.6, 0, 3.2, 7.5, 1.2, darkCol, bodyCol, undefined, 1.2);
    ctx.restore();
  }

  // Tail
  ctx.save();
  ctx.translate(-9, -11);
  ctx.rotate(-0.5 + stride * 0.25);
  inkedRoundRect(ctx, -6, -1.4, 6.5, 2.8, 1.2, darkCol, undefined, undefined, 1.1);
  ctx.restore();

  // Muscular K-9 Body + Tactical Kevlar Saddle
  inkedRoundRect(ctx, -9.5, -14.5, 19, 8.5, 4, bodyCol, '#d97706', darkCol, 1.5);
  inkedRoundRect(ctx, -5, -15, 9.5, 6.5, 2, vestCol, '#65a30d', undefined, 1.2);

  // Wolf/Shepherd Head + Pointed Ears + Snapping Jaw
  inkedRoundRect(ctx, 6.5, -19.5, 9.5, 8, 3.2, bodyCol, '#d97706', darkCol, 1.4);
  // Pointed ears
  ctx.beginPath();
  ctx.moveTo(7.5, -19);
  ctx.lineTo(9.5, -24);
  ctx.lineTo(11.8, -19);
  ctx.closePath();
  ctx.fillStyle = darkCol;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Snout + Fangs
  inkedRoundRect(ctx, 13, -16.5, 6.2, 4.2, 1.6, darkCol);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(12.2, -17.8, 1.8, 1.5);
  if (unit.state === 'attack') {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(19, -14, 7, -0.7, 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

function renderTurretRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const firing = unit.state === 'attack';
  const recoil = firing ? (Math.sin(time * 45) * 1.6 - 1.2) : 0;

  // Armored Steel Tripod Legs
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(0, -11);
  ctx.lineTo(10, 0);
  ctx.stroke();
  ctx.strokeStyle = flash ? '#ffffff' : '#64748b';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Ammo Box + Rotating Turret Receiver
  inkedRoundRect(
    ctx,
    -9.5 + recoil * 0.4,
    -21,
    15,
    10.5,
    2.5,
    flash ? '#ffffff' : '#365314',
    '#65a30d',
    '#1a2e05',
    1.5
  );
  inkedRoundRect(ctx, -6, -14, 8, 6.5, 1.5, '#eab308', '#fef08a');

  // Spinning Multi-Barrel Gatling Assembly
  const bx = 4 + recoil;
  inkedRoundRect(ctx, bx, -19.5, 15, 6.2, 1.8, flash ? '#ffffff' : '#334155', '#cbd5e1', '#0f172a', 1.4);
  const spinY = firing ? Math.sin(time * 50) * 1.4 : 0;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(bx + 2, -16.5 + spinY);
  ctx.lineTo(bx + 14, -16.5 + spinY);
  ctx.stroke();

  // Targeting Laser Sensor
  inkedCircle(ctx, 2, -22.5, 2.4, '#ef4444', '#fca5a5');

  if (firing) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(bx + 20, -16.4, 7.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(bx + 18.5, -16.4, 4.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderDroneRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const bob = Math.sin(time * 7 + unit.animTime) * 2.2;
  const firing = unit.state === 'attack';

  ctx.save();
  ctx.translate(0, bob);

  // Downward Volumetric Tactical Searchlight Cone
  const cone = ctx.createLinearGradient(4, -6, 18, 34);
  cone.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
  cone.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(1, -6);
  ctx.lineTo(24, 34);
  ctx.lineTo(-8, 34);
  ctx.closePath();
  ctx.fill();

  // Rotor Arms & High-Speed Blurred Rotor Discs
  inkedRoundRect(ctx, -14, -15, 28, 3.2, 1.5, flash ? '#ffffff' : '#475569', '#94a3b8');
  const rotorW = 9 + Math.sin(time * 60) * 2;
  for (const rx of [-11, 11]) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.68)';
    ctx.beginPath();
    ctx.ellipse(rx, -16.8, rotorW, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    inkedCircle(ctx, rx, -16, 1.8, '#1e293b');
  }

  // Central Armored Fuselage + Cyan Optical Gimbal + Underslung Autocannon
  inkedRoundRect(
    ctx,
    -8.5,
    -14.5,
    17,
    8.5,
    3.8,
    flash ? '#ffffff' : '#1e293b',
    '#64748b',
    '#09090b',
    1.5
  );
  inkedCircle(ctx, 5.2, -10.2, 2.6, '#38bdf8', '#e0f2fe');
  inkedRoundRect(ctx, 0, -6.5, 13, 3.2, 1, '#334155', '#94a3b8');

  // Strobe Nav Light
  if (Math.sin(time * 10) > 0) {
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(-6, -12, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (firing) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(16, -4.8, 6, 2.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// =============================================================================
// DINOSAURS — tamed squad beasts (Raptor, Triceratops, T-Rex) and their zombie kin
// Local space: feet on y = 0, facing +x. Drawn live so legs, tail and jaws animate.
// =============================================================================
interface DinoLook {
  skin: string;
  hi: string;
  dark: string;
  belly: string;
  stripe: string;
  eye: string;
  eyeHi: string;
  claw: string;
}

function dinoLook(base: DinoLook, flash: boolean): DinoLook {
  if (!flash) return base;
  return {
    skin: '#ffffff',
    hi: '#ffffff',
    dark: '#f8fafc',
    belly: '#ffffff',
    stripe: '#ffffff',
    eye: '#ffffff',
    eyeHi: '#ffffff',
    claw: '#ffffff',
  };
}

function inkedEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  fill: string,
  highlight?: string,
  shadow?: string,
  lineW = 1.5
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (highlight || shadow) {
    ctx.save();
    ctx.clip();
    if (shadow) {
      ctx.fillStyle = shadow;
      ctx.fillRect(-rx, ry * 0.3, rx * 2, ry);
    }
    if (highlight) {
      ctx.fillStyle = highlight;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 0.5);
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = lineW;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

/** Fills and inks a closed polygon / curve built by `build`. */
function inkedShape(ctx: CanvasRenderingContext2D, fill: string, lineW: number, build: () => void) {
  ctx.beginPath();
  build();
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineW;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** Bird-like hind leg: thigh forward, shin back, clawed foot flat on the ground. */
function drawDinoLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  swing: number,
  thigh: number,
  shin: number,
  w: number,
  foot: number,
  fill: string,
  shade: string,
  claw: string
) {
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(-0.5 - swing * 0.5);
  inkedRoundRect(ctx, -w * 0.5, -1.5, w, thigh + 1.5, w * 0.45, fill, undefined, shade, 1.2);
  ctx.translate(0, thigh - 0.5);
  ctx.rotate(1.0 + swing * 0.2);
  inkedRoundRect(ctx, -w * 0.33, -0.5, w * 0.66, shin + 0.5, w * 0.3, fill, undefined, undefined, 1.1);
  ctx.translate(0, shin - 0.4);
  ctx.rotate(-0.5 + swing * 0.3);
  inkedRoundRect(ctx, -w * 0.4, -1.4, foot, 2.8, 1.2, fill, undefined, undefined, 1.0);
  ctx.fillStyle = claw;
  ctx.beginPath();
  ctx.moveTo(foot - w * 0.4 - 0.6, -1.3);
  ctx.lineTo(foot - w * 0.4 + 2.4, 1.1);
  ctx.lineTo(foot - w * 0.4 - 0.6, 1.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Row of fangs hanging from y, between x0 and x1. */
function drawFangs(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, size: number, col: string) {
  ctx.fillStyle = col;
  const n = Math.max(2, Math.round((x1 - x0) / (size * 1.25)));
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const fx = x0 + i * step;
    ctx.beginPath();
    ctx.moveTo(fx, y);
    ctx.lineTo(fx + step * 0.5, y + size);
    ctx.lineTo(fx + step, y);
    ctx.closePath();
    ctx.fill();
  }
}

/** Zombie wound: torn flesh with the ribs showing through. */
function drawRibWound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.3);
  ctx.fill();
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = Math.max(0.8, h * 0.16);
  for (let rx = x + w * 0.18; rx < x + w - 0.5; rx += w * 0.24) {
    ctx.beginPath();
    ctx.moveTo(rx, y + 0.4);
    ctx.lineTo(rx, y + h - 0.4);
    ctx.stroke();
  }
}

const RAPTOR_LOOK: DinoLook = {
  skin: '#3d6ea8',
  hi: '#6b9fd8',
  dark: '#1f3d66',
  belly: '#d7e3f2',
  stripe: '#f59e0b',
  eye: '#facc15',
  eyeHi: '#fef9c3',
  claw: '#f5f5f4',
};
const ZOMBIE_RAPTOR_LOOK: DinoLook = {
  skin: '#63755a',
  hi: '#8a9c7c',
  dark: '#2c3626',
  belly: '#8b947a',
  stripe: '#3f4a36',
  eye: '#ef4444',
  eyeHi: '#fecaca',
  claw: '#d6d3d1',
};

function renderRaptorRig(
  ctx: CanvasRenderingContext2D,
  unit: RenderUnit,
  time: number,
  flash: boolean,
  zombie: boolean
) {
  const L = dinoLook(zombie ? ZOMBIE_RAPTOR_LOOK : RAPTOR_LOOK, flash);
  const moving = unit.state === 'march' || !!unit.moving;
  const stride = moving ? Math.sin(unit.animTime * 17) : 0;
  const lunge = unit.state === 'attack' ? Math.sin(unit.attackProgress * Math.PI) : 0;
  const breathe = moving ? 0 : Math.sin(time * 3 + unit.x) * 0.5;
  const jaw = 0.12 + lunge * 0.55 + (zombie ? 0.1 : 0);

  ctx.save();
  ctx.translate(lunge * 7, -Math.abs(stride) * 1.6 - lunge * 1.5 + breathe);

  // Stiff counterbalance tail
  const sway = stride * 2.2 - lunge * 3;
  inkedShape(ctx, L.skin, 1.3, () => {
    ctx.moveTo(-7, -22);
    ctx.quadraticCurveTo(-19, -23 + sway * 0.4, -31, -21 + sway);
    ctx.quadraticCurveTo(-19, -17 + sway * 0.4, -7, -15);
  });
  if (zombie) {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(-20, -21 + sway * 0.5, 4, 2);
  }

  // Far leg (darker), body, near leg
  drawDinoLeg(ctx, -3, -14, -stride, 8, 8, 4.6, 6, L.dark, L.dark, L.claw);
  inkedEllipse(ctx, 0, -18.5, 10.5, 5.8, -0.1, L.skin, L.hi, L.belly, 1.5);
  if (zombie) {
    drawRibWound(ctx, -4.5, -20.5, 8, 4.6);
  } else {
    // Tamed: orange war stripe along the flank
    ctx.fillStyle = L.stripe;
    ctx.beginPath();
    ctx.roundRect(-6.5, -21.4, 12, 1.7, 0.8);
    ctx.fill();
  }
  drawDinoLeg(ctx, 0.5, -14, stride, 8, 8, 5, 6.5, L.skin, L.dark, L.claw);

  // Grasping arm with claws
  ctx.save();
  ctx.translate(7.5, -17);
  ctx.rotate(-0.7 - lunge * 0.9 + stride * 0.15);
  inkedRoundRect(ctx, -1.1, 0, 2.2, 5.2, 1, L.skin, undefined, undefined, 1.0);
  ctx.fillStyle = L.claw;
  ctx.fillRect(-1.3, 4.8, 1, 2);
  ctx.fillRect(0.4, 4.8, 1, 2);
  ctx.restore();

  // S-curved neck
  inkedShape(ctx, L.skin, 1.3, () => {
    ctx.moveTo(5, -22.5);
    ctx.quadraticCurveTo(8, -29, 11.5, -33.5);
    ctx.lineTo(16.5, -30.5);
    ctx.quadraticCurveTo(13, -24, 10.5, -16.5);
  });

  // Head: skull, snout, snapping lower jaw
  ctx.save();
  ctx.translate(13, -32.5);
  ctx.rotate(0.12 + lunge * 0.25);
  if (jaw > 0.3) {
    // Open maw
    ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(1.5, 1.4);
    ctx.lineTo(13, 1.2);
    ctx.lineTo(1.5 + Math.cos(jaw) * 11, 1.6 + Math.sin(jaw) * 11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.translate(1, 1.6);
  ctx.rotate(jaw);
  inkedRoundRect(ctx, 0, 0, 11.5, 2.6, 1.2, L.skin, undefined, L.dark, 1.0);
  drawFangs(ctx, 6, 11, -0.9, -1.4, L.claw);
  ctx.restore();
  inkedRoundRect(ctx, -3, -4.4, 9.5, 7, 3, L.skin, L.hi, undefined, 1.3);
  inkedRoundRect(ctx, 4, -3.2, 10, 4.6, 1.9, L.skin, L.hi, undefined, 1.2);
  drawFangs(ctx, 6, 13.2, 1.3, 1.6, L.claw);
  inkedCircle(ctx, 2.4, -1.6, 1.35, L.eye, L.eyeHi, 0.7);
  ctx.fillStyle = INK;
  ctx.fillRect(2.1, -2.3, 0.7, 1.5);
  ctx.fillRect(12.2, -2.2, 0.8, 0.8);
  if (!zombie) {
    // Feathered crest
    ctx.fillStyle = L.stripe;
    ctx.beginPath();
    ctx.moveTo(-2.5, -4);
    ctx.lineTo(-6.5, -6.8);
    ctx.lineTo(-1.5, -5.6);
    ctx.lineTo(-4, -8.6);
    ctx.lineTo(1.2, -4.6);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(9.5, 3.6, 0.9, 2.6);
  }
  ctx.restore();

  if (unit.state === 'attack' && lunge > 0.3) {
    ctx.strokeStyle = zombie ? 'rgba(239, 68, 68, 0.85)' : 'rgba(253, 224, 71, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(22, -29, 8, -0.8, 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

const TRIKE_LOOK: DinoLook = {
  skin: '#7d8f4b',
  hi: '#a3b56a',
  dark: '#46532a',
  belly: '#c9c79a',
  stripe: '#ea580c',
  eye: '#facc15',
  eyeHi: '#fef9c3',
  claw: '#f1ead6',
};

function renderTrikeRig(ctx: CanvasRenderingContext2D, unit: RenderUnit, time: number, flash: boolean) {
  const L = dinoLook(TRIKE_LOOK, flash);
  const moving = unit.state === 'march' || !!unit.moving;
  const stride = moving ? Math.sin(unit.animTime * 9) : 0;
  const lunge = unit.state === 'attack' ? Math.sin(unit.attackProgress * Math.PI) : 0;
  const breathe = moving ? 0 : Math.sin(time * 2.4 + unit.x) * 0.5;
  const armor = flash ? '#ffffff' : '#3f5320';
  const armorHi = flash ? '#ffffff' : '#6b8e23';

  ctx.save();
  ctx.translate(lunge * 9, -Math.abs(stride) * 0.9 + breathe);

  // Short heavy tail
  inkedShape(ctx, L.skin, 1.4, () => {
    ctx.moveTo(-17, -24);
    ctx.quadraticCurveTo(-27, -21 + stride, -33, -11 + stride * 1.5);
    ctx.quadraticCurveTo(-24, -11, -16, -13);
  });

  // Far pair of pillar legs
  for (const [lx, ph] of [
    [-12, -stride],
    [8, stride],
  ]) {
    ctx.save();
    ctx.translate(lx, -11);
    ctx.rotate(ph * 0.3);
    inkedRoundRect(ctx, -2.8, 0, 5.6, 11, 2.2, L.dark, undefined, undefined, 1.2);
    ctx.restore();
  }

  // Barrel body + pale belly
  inkedEllipse(ctx, -3, -18.5, 17, 9.6, 0, L.skin, L.hi, L.belly, 1.6);

  // Squad saddle armour: the beast is ours
  inkedRoundRect(ctx, -12, -28.4, 15, 8, 2.6, armor, armorHi, undefined, 1.3);
  ctx.fillStyle = flash ? '#ffffff' : '#facc15';
  ctx.fillRect(-6.2, -26, 3.4, 3.4);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-9, -20.4);
  ctx.lineTo(-9.6, -10.5);
  ctx.moveTo(0.5, -20.4);
  ctx.lineTo(1, -10.5);
  ctx.stroke();

  // Near pair of pillar legs with toenails
  for (const [lx, ph] of [
    [-15.5, stride],
    [4.5, -stride],
  ]) {
    ctx.save();
    ctx.translate(lx, -11);
    ctx.rotate(ph * 0.3);
    inkedRoundRect(ctx, -3, 0, 6, 11, 2.3, L.skin, undefined, L.dark, 1.3);
    ctx.fillStyle = L.claw;
    ctx.fillRect(-2.2, 9.2, 1.4, 1.5);
    ctx.fillRect(-0.2, 9.2, 1.4, 1.5);
    ctx.fillRect(1.6, 9.2, 1.2, 1.5);
    ctx.restore();
  }

  // Head group: lowers to ram on the attack
  ctx.save();
  ctx.translate(12, -18);
  ctx.rotate(0.05 + lunge * 0.3 + stride * 0.03);
  // Bony frill (shield) behind the skull
  inkedEllipse(ctx, 1.5, -6.5, 8.2, 10.5, 0.28, L.stripe, flash ? '#ffffff' : '#fb923c', undefined, 1.5);
  inkedEllipse(ctx, 1.9, -6.2, 5, 7, 0.28, L.skin, undefined, undefined, 1.0);
  // Far brow horn
  inkedShape(ctx, flash ? '#ffffff' : '#d6ceb4', 1.1, () => {
    ctx.moveTo(6.5, -6);
    ctx.lineTo(18.5, -15.5);
    ctx.lineTo(9.5, -4.6);
  });
  // Skull + parrot beak
  inkedRoundRect(ctx, 1.5, -6.2, 13.5, 11.2, 4.4, L.skin, L.hi, L.dark, 1.5);
  inkedShape(ctx, flash ? '#ffffff' : '#c9b458', 1.2, () => {
    ctx.moveTo(13.5, -3.8);
    ctx.quadraticCurveTo(19.5, -2.2, 19.8, 3.4);
    ctx.lineTo(13.5, 4.4);
  });
  // Near brow horn + nose horn
  inkedShape(ctx, L.claw, 1.2, () => {
    ctx.moveTo(4.5, -5.4);
    ctx.lineTo(17, -17.5);
    ctx.lineTo(8.6, -3.6);
  });
  inkedShape(ctx, L.claw, 1.1, () => {
    ctx.moveTo(13, -4.6);
    ctx.lineTo(17.4, -9.6);
    ctx.lineTo(16, -3.4);
  });
  inkedCircle(ctx, 8.6, -0.6, 1.5, L.eye, L.eyeHi, 0.7);
  ctx.fillStyle = INK;
  ctx.fillRect(8.4, -1.3, 0.8, 1.5);
  ctx.restore();

  if (unit.state === 'attack' && lunge > 0.3) {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(31, -20, 10, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

const REX_LOOK: DinoLook = {
  skin: '#9a4a2c',
  hi: '#c8734a',
  dark: '#572412',
  belly: '#e3c59a',
  stripe: '#1f2937',
  eye: '#fde047',
  eyeHi: '#fef9c3',
  claw: '#f5f0e1',
};
const ZOMBIE_REX_LOOK: DinoLook = {
  skin: '#5e7350',
  hi: '#84996f',
  dark: '#273121',
  belly: '#7f8a6c',
  stripe: '#3a4630',
  eye: '#f43f5e',
  eyeHi: '#fecdd3',
  claw: '#d6d3d1',
};

function renderRexRig(
  ctx: CanvasRenderingContext2D,
  unit: RenderUnit,
  time: number,
  flash: boolean,
  zombie: boolean
) {
  const L = dinoLook(zombie ? ZOMBIE_REX_LOOK : REX_LOOK, flash);
  const moving = unit.state === 'march' || !!unit.moving;
  const stride = moving ? Math.sin(unit.animTime * (zombie ? 6.5 : 8)) : 0;
  const lunge = unit.state === 'attack' ? Math.sin(unit.attackProgress * Math.PI) : 0;
  const windup = unit.state === 'windup' ? 1 : 0;
  const breathe = moving ? 0 : Math.sin(time * 2 + unit.x) * 0.7;
  const jaw = 0.1 + lunge * 0.62 + windup * 0.45 + (zombie ? 0.12 : 0) + (moving ? 0 : Math.max(0, Math.sin(time * 1.3 + unit.x)) * 0.08);

  ctx.save();
  ctx.translate(lunge * 5, -Math.abs(stride) * 1.8 + breathe);

  // Massive tail
  const sway = stride * 2.5 - lunge * 4;
  inkedShape(ctx, L.skin, 1.6, () => {
    ctx.moveTo(-10, -39);
    ctx.quadraticCurveTo(-28, -38 + sway * 0.4, -44, -29 + sway);
    ctx.quadraticCurveTo(-27, -25 + sway * 0.4, -10, -22);
  });
  if (zombie) {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(-31, -33 + sway * 0.6, 6, 3);
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(-30, -32.2 + sway * 0.6, 4, 0.9);
  }

  // Far leg, torso, near leg
  drawDinoLeg(ctx, -6, -24, -stride * 0.8, 13.5, 13, 8, 10, L.dark, L.dark, L.claw);
  inkedEllipse(ctx, -1, -31, 15.5, 10.8, -0.2, L.skin, L.hi, L.belly, 1.7);
  if (zombie) {
    drawRibWound(ctx, -8, -34, 13, 8);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(4, -25, 5, 3);
  } else {
    // Tamed: harness strap + dark tiger stripes on the back
    ctx.fillStyle = L.stripe;
    for (const sx of [-10, -5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(sx, -40.5 + Math.abs(sx) * 0.12);
      ctx.lineTo(sx + 2.6, -40.2 + Math.abs(sx) * 0.12);
      ctx.lineTo(sx + 0.6, -34.5);
      ctx.closePath();
      ctx.fill();
    }
    inkedRoundRect(ctx, -3.5, -41, 4.6, 19.5, 1.6, flash ? '#ffffff' : '#365314', flash ? '#ffffff' : '#65a30d', undefined, 1.2);
    ctx.fillStyle = flash ? '#ffffff' : '#facc15';
    ctx.fillRect(-2.6, -33, 2.8, 2.8);
  }
  drawDinoLeg(ctx, -1, -24, stride * 0.8, 13.5, 13, 9, 11, L.skin, L.dark, L.claw);

  // Ridiculous little arm
  ctx.save();
  ctx.translate(10, -27);
  ctx.rotate(-0.5 - lunge * 0.6 + stride * 0.1);
  inkedRoundRect(ctx, -1.3, 0, 2.6, 5.6, 1.1, L.skin, undefined, undefined, 1.0);
  ctx.fillStyle = L.claw;
  ctx.fillRect(-1.3, 5.2, 1, 1.9);
  ctx.fillRect(0.5, 5.2, 1, 1.9);
  ctx.restore();

  // Head group: thick neck, boxy skull, bone-crushing jaws
  ctx.save();
  ctx.translate(9, -36);
  ctx.rotate(-0.1 + lunge * 0.42 - windup * 0.25);
  inkedShape(ctx, L.skin, 1.5, () => {
    ctx.moveTo(-5, -2);
    ctx.quadraticCurveTo(1, -10, 6, -13);
    ctx.lineTo(13, -3);
    ctx.quadraticCurveTo(7, 3, 1, 9);
  });
  // Lower jaw (hinged)
  if (jaw > 0.3) {
    // Open maw
    ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(7, -3);
    ctx.lineTo(26, -3.4);
    ctx.lineTo(6 + Math.cos(jaw) * 19, -1.5 + Math.sin(jaw) * 19);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.translate(6, -1.5);
  ctx.rotate(jaw);
  inkedRoundRect(ctx, 0, 0, 19.5, 5, 2.2, L.skin, undefined, L.dark, 1.3);
  drawFangs(ctx, 6, 18.6, -1.6, -2.4, L.claw);
  ctx.restore();
  // Skull + snout
  inkedRoundRect(ctx, 2.5, -15.5, 14.5, 12.5, 4.6, L.skin, L.hi, undefined, 1.6);
  inkedRoundRect(ctx, 12.5, -13, 14.5, 10, 3.2, L.skin, L.hi, undefined, 1.5);
  drawFangs(ctx, 13.5, 26.2, -3.2, 2.8, L.claw);
  // Brow ridge, eye, nostril
  ctx.fillStyle = L.dark;
  ctx.beginPath();
  ctx.roundRect(7, -14.6, 7.5, 2.4, 1.1);
  ctx.fill();
  inkedCircle(ctx, 10.6, -10.4, 1.9, L.eye, L.eyeHi, 0.8);
  ctx.fillStyle = INK;
  ctx.fillRect(10.2, -11.4, 0.9, 2);
  ctx.fillRect(24.6, -11.2, 1.1, 1.1);
  if (zombie) {
    // Rotten cheek showing the teeth, toxic drool
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(14, -6.4, 6, 2.6);
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(21, 0.5 + jaw * 6, 1.1, 4 + Math.sin(time * 5 + unit.x) * 1.2);
    ctx.fillRect(16.5, 0.5 + jaw * 4, 0.9, 2.6);
  }
  ctx.restore();

  if (unit.state === 'attack' && lunge > 0.3) {
    ctx.strokeStyle = zombie ? 'rgba(239, 68, 68, 0.88)' : 'rgba(253, 224, 71, 0.9)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(36, -36, 12, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

interface FacingRig {
  back: boolean;
  flash: boolean;
  time: number;
  isSurvivor: boolean;
  stride: number;
  bob: number;
  weaponImg: HTMLCanvasElement;
  isRanged: boolean;
}

/** Notes on the unit where (x, y) of the current drawing frame lands on the canvas (its gun tip). */
function markMuzzle(ctx: CanvasRenderingContext2D, unit: RenderUnit, x: number, y: number) {
  if (unit.bodyless) return;
  const p = ctx.getTransform().transformPoint(new DOMPoint(x, y));
  unit.muzzleOut = { x: p.x, y: p.y };
}

/** Muzzle flash: a burst at (x, y), bigger when it points at the camera. */
function drawMuzzleBurst(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * A humanoid seen straight from the FRONT (walking at the camera) or from the BACK (walking
 * away): legs side by side, both arms, the face or the back of the head, and the weapon
 * foreshortened toward / away from the camera.
 */
function renderFacingHumanoid(ctx: CanvasRenderingContext2D, unit: RenderUnit, atlas: UnitPartAtlas, a: FacingRig) {
  const { back, flash, time, isSurvivor, stride, bob } = a;
  const parts = back ? getBackParts(atlas, backHairColor(unit.subType, !isSurvivor, atlas.skinColor)) : null;
  const pant = flash ? '#ffffff' : atlas.pantColor;
  const boot = flash ? '#ffffff' : atlas.bootColor;
  const shirt = flash ? '#ffffff' : atlas.shirtColor;
  const skin = flash ? '#ffffff' : atlas.skinColor;
  const wf = atlas.widthFactor;
  const legW = 4.0 * wf;
  const hipX = 2.4 * wf;
  const shX = 5.4 * wf;
  const shY = -20.5 - bob;
  const torsoY = -15.5 - bob;
  const attacking = unit.state === 'attack';
  const p = unit.attackProgress;
  const reloading = unit.state === 'reload';
  const melee = isSurvivor && !a.isRanged;

  const arm = (x: number, y: number, rot: number, len: number, handR = 1.5) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    inkedRoundRect(ctx, -1.8, 0, 3.6, len, 1.5, shirt, undefined, undefined, 1.2);
    inkedCircle(ctx, 0, len, handR, skin, undefined, 0.9);
    ctx.restore();
  };
  /** The weapon from its grip, turned `rot` and foreshortened along its length by `sx`; returns the muzzle. */
  const weapon = (x: number, y: number, rot: number, sx: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sx, 0.92);
    ctx.drawImage(a.weaponImg, -6, -10, 34, 20);
    ctx.restore();
    return { x: x + Math.cos(rot) * 27 * sx, y: y + Math.sin(rot) * 27 * sx };
  };
  const flame = (x: number, y: number, toCamera: boolean) => {
    for (let f = 0; f < 5; f++) {
      const r = toCamera ? 2.5 + f * 1.8 : 3.8 - f * 0.6;
      const off = toCamera ? f * 2.2 : -f * 3.2;
      ctx.fillStyle = f < 2 ? '#fef08a' : f < 4 ? '#f97316' : 'rgba(220, 38, 38, 0.78)';
      ctx.beginPath();
      ctx.arc(x + Math.sin(time * 30 + f) * 1.2, y + off, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  const swing = attacking ? -2.3 + p * 3.0 : reloading ? 0.5 : -1.05;

  // Legs side by side; the stepping one lifts
  for (const sgn of [-1, 1]) {
    const lift = Math.max(0, sgn * stride) * 2.4;
    ctx.save();
    ctx.translate(sgn * hipX, -9 - lift * 0.4);
    inkedRoundRect(ctx, -legW / 2, 0, legW, 8.0 - lift * 0.25, 1.6, pant, undefined, '#09090b', 1.25);
    inkedRoundRect(ctx, -legW / 2 - 0.5, 6.0 - lift * 0.5, legW + 1, 3.0, 1.2, boot, '#52525b', undefined, 1.2);
    ctx.restore();
  }

  // BACK VIEW: what is held in front of the body is behind it from here
  if (back) {
    if (isSurvivor) {
      if (melee) {
        weapon(shX - 0.5, shY + 6, swing, 0.85);
      } else {
        // gun raised forward: seen from behind it points up past the right shoulder (the hero's:
        // the way the camera really sees it)
        const gs = unit.isHero && !reloading ? unit.gunScreen : undefined;
        const tip = gs
          ? weapon(shX - 0.8, shY + 3.5, gs.ang, gs.len)
          : weapon(shX - 0.8, shY + 1.5, reloading ? -0.7 : -1.32, 0.6);
        if (unit.isHero) markMuzzle(ctx, unit, tip.x, tip.y);
        if (attacking && p < 0.4) drawMuzzleBurst(ctx, tip.x, tip.y - 1, 2.6);
        if (unit.subType === 'flamethrower' && attacking) flame(tip.x, tip.y - 2, false);
      }
    } else {
      // infected arms reaching forward: the claws show above the shoulders
      const sway = Math.sin(time * 5 + unit.y) * 0.12;
      arm(shX, shY + 1, -2.55 + sway, attacking ? 8 : 6.5, 1.9);
      arm(-shX, shY + 1, 2.55 - sway, attacking ? 8 : 6.5, 1.9);
    }
  }

  // Torso + head
  ctx.save();
  ctx.translate(0, torsoY);
  ctx.drawImage(parts ? (flash ? parts.torsoFlash : parts.torso) : flash ? atlas.torsoFlash : atlas.torso, -12, -11, 24, 24);
  ctx.save();
  ctx.translate(0.5, -9.5);
  if (parts) ctx.drawImage(flash ? parts.headFlash : parts.head, -12, -13, 24, 24);
  else ctx.drawImage(flash ? atlas.headFlash : atlas.head, -13.2, -13, 24, 24); // (face centred)
  ctx.restore();
  if (unit.subType === 'crit_zombie' && (unit.critTelegraphTimer ?? 0) > 0) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -2, 13 + Math.sin(time * 24) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (unit.subType === 'screamer' && unit.hp > 0) {
    for (let k = 0; k < 2; k++) {
      const ph = (time * 1.4 + k * 0.5) % 1;
      ctx.strokeStyle = `rgba(232, 121, 249, ${(0.65 * (1 - ph)).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -10, Math.max(1, 5 + ph * 15), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  if (back) {
    // shoulders and upper arms at the sides of the back
    if (isSurvivor) {
      if (melee) {
        arm(shX, shY, -0.12 + (attacking ? -0.6 : 0), 6.5);
        arm(-shX, shY, 0.12 + stride * 0.3, 6.5);
      } else {
        arm(shX, shY, 2.75, 4.2, 0);
        arm(-shX, shY, -2.75, 4.2, 0);
      }
    }
    return;
  }

  // FRONT VIEW: arms and weapon in front of the body, toward the camera
  if (isSurvivor) {
    if (melee) {
      arm(-shX, shY, -0.12 - stride * 0.3, 6.5);
      const tipAt = weapon(shX + 0.3, shY + 7, swing, 0.85);
      arm(shX, shY, attacking ? -0.9 + p * 1.6 : 0.12, 6.5);
      if (attacking && p > 0.2 && p < 0.85 && unit.heroWeapon !== 'grenade') {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(shX, shY + 6, 14, -1.9, 0.6);
        ctx.stroke();
      }
      void tipAt;
    } else {
      // gun aimed at the camera: short, muzzle toward us, both hands on it
      const gs = unit.isHero && !reloading ? unit.gunScreen : undefined;
      const tip = gs ? weapon(1.2, shY + 6.5, gs.ang, gs.len) : weapon(1.2, shY + 6.5, reloading ? 1.35 : 1.05, 0.42);
      if (unit.isHero) markMuzzle(ctx, unit, tip.x, tip.y);
      arm(shX, shY, 0.62, 5.6);
      arm(-shX, shY, -0.75, 6.4);
      inkedCircle(ctx, tip.x, tip.y, 1.5, '#18181b', undefined, 0.8);
      if (attacking && p < 0.4) drawMuzzleBurst(ctx, tip.x, tip.y, 4.4);
      if (unit.subType === 'flamethrower' && attacking) flame(tip.x, tip.y, true);
    }
  } else {
    // infected claws reaching at the camera
    const sway = Math.sin(time * 5 + unit.y) * 0.1;
    const reach = attacking ? 3 : 0;
    arm(shX, shY, -0.38 + sway, 4.8 + reach, 2.1);
    arm(-shX, shY, 0.38 - sway, 4.8 + reach, 2.1);
    if (attacking && p > 0.25) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, shY + 8, 9, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
  }
}

export function renderUnitSprite(
  ctx: CanvasRenderingContext2D,
  unit: RenderUnit,
  time: number
) {
  const x = unit.x;
  const y = unit.y;
  const z = unit.z;
  const isSurvivor = unit.team === 'survivor';
  const flash = unit.whiteFlashTimer > 0;
  if (unit.subType === 'infested_bus') {
    // A whole vehicle: drawn by its own renderer (with its wide health bar)
    if (unit.state === 'dying') return;
    const sq = unit.viewSquash ?? 1;
    if (sq !== 1) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(sq, 1);
      ctx.translate(-x, 0);
    }
    renderInfestedBus(
      ctx,
      x,
      y,
      unit.facing,
      unit.hp,
      unit.maxHp,
      time,
      flash,
      unit.doorTimer ?? 0,
      unit.state === 'attack',
      !unit.isGhost
    );
    if (sq !== 1) ctx.restore();
    return;
  }
  const atlas = unit.isHero ? getHeroAtlas(unit.heroOutfit) : getUnitAtlas(unit.subType);
  if (unit.isHero) unit.muzzleOut = null;

  // Player Direct Control Ring
  if (unit.isPlayerControlled && unit.state !== 'corpse' && unit.state !== 'dying') {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(x, y, 11.5, 4.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ground Shadow
  const shadowScale = Math.max(0.45, 1 - z / 90) * atlas.widthFactor;
  if (!unit.bodyless) drawSoftShadow(ctx, x, y + 1, 9.5 * shadowScale, 3.4 * shadowScale, 0.38);

  // Live Commander Level-Up Golden Morale Glow!
  if ((unit.levelUpGlowTimer ?? 0) > 0 && unit.state !== 'corpse' && unit.state !== 'dying') {
    const gAlpha = Math.min(1, (unit.levelUpGlowTimer ?? 0) * 1.2) * 0.55;
    ctx.save();
    const grad = ctx.createRadialGradient(x, y - z - 14, 2, x, y - z - 14, 22);
    grad.addColorStop(0, `rgba(254, 240, 138, ${gAlpha})`);
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y - z - 14, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Fallen Infectable Corpse State
  if (unit.state === 'corpse') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(127, 29, 29, 0.62)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 13, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twisting warning when about to reanimate!
    const rem = unit.corpseTimer ?? 5;
    const twitch = rem < 1.8 ? Math.sin(time * 34) * 1.5 : 0;
    ctx.translate(twitch, -2);
    ctx.rotate(Math.PI * 0.48);
    ctx.scale(atlas.scale * 0.92, atlas.scale * 0.92);
    ctx.drawImage(flash ? atlas.torsoFlash : atlas.torso, -12, -12, 24, 24);
    ctx.drawImage(flash ? atlas.headFlash : atlas.head, -12, -21, 24, 24);
    ctx.restore();

    if (rem < 2.2) {
      for (let s = 0; s < 3; s++) {
        const sy = y - 4 - ((time * 16 + s * 6) % 14);
        const sx = x - 6 + s * 6 + Math.sin(time * 8 + s) * 2;
        inkedCircle(ctx, sx, sy, 2.0, '#84cc16', '#d9f99d', 0.8);
      }
    }
    return;
  }

  // Smooth Dying Collapse State (0.40s -> zero abrupt 0ms pop-out!)
  const isDying = unit.state === 'dying';
  const deathT = isDying ? Math.min(1, unit.deathProgress ?? 0) : 0;

  ctx.save();
  ctx.translate(x, y - z);
  if (unit.bodyless && !isDying) ctx.scale(0, 0); // (the body is drawn elsewhere, in 3D)
  if (isDying) {
    ctx.globalAlpha = Math.max(0.12, 1 - deathT * 0.88);
    const fallDir = -unit.facing;
    ctx.translate(fallDir * deathT * 8, -Math.sin(deathT * Math.PI) * 4);
    ctx.rotate(fallDir * deathT * 1.48); // Smooth 0deg -> 85deg fall
  }

  // Underground Skeleton Emergence Clipping
  if (unit.state === 'emerging') {
    ctx.beginPath();
    ctx.rect(-28, -48, 56, 49);
    ctx.clip();
    const rise = Math.max(0, 1 - unit.animTime * 1.5) * 22;
    ctx.translate(0, rise);
  }

  ctx.scale(unit.facing * atlas.scale * (unit.viewSquash ?? 1), atlas.scale);

  // Dedicated Non-Humanoid HD Rigs
  if (unit.subType === 'hound') {
    renderHoundRig(ctx, unit, flash);
  } else if (unit.subType === 'turret') {
    renderTurretRig(ctx, unit, time, flash);
  } else if (unit.subType === 'drone') {
    renderDroneRig(ctx, unit, time, flash);
  } else if (unit.subType === 'tesla') {
    renderTeslaRig(ctx, unit, time, flash);
  } else if (unit.subType === 'watchtower') {
    renderWatchtowerRig(ctx, unit, time, flash);
  } else if (unit.subType === 'barracks') {
    renderBarracksRig(ctx, unit, time, flash);
  } else if (unit.subType === 'zombie_dog') {
    renderZombieDogRig(ctx, unit, flash);
  } else if (unit.subType === 'flyer') {
    renderFlyerRig(ctx, unit, time, flash);
  } else if (unit.subType === 'raptor' || unit.subType === 'zombie_raptor') {
    renderRaptorRig(ctx, unit, time, flash, unit.subType === 'zombie_raptor');
  } else if (unit.subType === 'trike') {
    renderTrikeRig(ctx, unit, time, flash);
  } else if (unit.subType === 'rex' || unit.subType === 'zombie_rex') {
    renderRexRig(ctx, unit, time, flash, unit.subType === 'zombie_rex');
  } else {
    // ===============================================================
    // 7-NODE ARTICULATED HUMANOID / ZOMBIE RIG (4x Supersampled Parts)
    // ===============================================================
    const isMoving = unit.state === 'march' || unit.state === 'spawning' || !!unit.moving;
    const walkFreq =
      unit.subType === 'runner' || unit.subType === 'kamikaze' || unit.subType === 'leaper'
        ? 16
        : unit.subType === 'brute'
        ? 6
        : isSurvivor
        ? 12
        : 8.5;
    const stride = isMoving ? Math.sin(unit.animTime * walkFreq) : 0;
    const bob = isMoving ? Math.abs(Math.cos(unit.animTime * walkFreq)) * 1.6 : Math.sin(time * 3.5 + unit.x) * 0.5;
    const heroWeapon = unit.isHero ? unit.heroWeapon : undefined;
    const heroCfg = heroWeapon ? HERO_WEAPONS[heroWeapon] : undefined;
    const isRanged =
      isSurvivor && (heroCfg ? heroCfg.category === 'ranged' : RANGED_SURVIVORS.has(unit.subType));
    const heroArt = heroWeapon ? getHeroWeaponArt(heroWeapon) : null;
    const aimPitch = heroCfg && heroCfg.category === 'ranged' && unit.state !== 'reload' ? unit.heroAim ?? 0 : 0;
    const weaponImg = heroArt ? (flash ? heroArt.flash : heroArt.img) : flash ? atlas.weaponFlash : atlas.weapon;

    let torsoLean = isMoving ? (isSurvivor ? 0.06 : 0.16) : 0;
    let armAngle = 0;
    let recoilX = 0;

    if (unit.state === 'windup') {
      torsoLean = -0.14;
      armAngle = isRanged ? -0.08 : -1.15;
    } else if (unit.state === 'attack') {
      const p = unit.attackProgress;
      if (isRanged) {
        recoilX = unit.subType === 'flamethrower' ? -0.8 : -2.6 * (1 - p);
        armAngle = -0.12 * (1 - p);
      } else {
        torsoLean = 0.22 * Math.sin(p * Math.PI);
        armAngle = -1.1 + p * 2.05;
      }
    } else if (unit.state === 'reload') {
      armAngle = 0.45;
      if (heroCfg && heroCfg.magSize > 0) {
        // HERO manual reload choreography (driven by reloadProgress 0..1)
        const rp = unit.reloadProgress;
        if (heroCfg.reloadPerShell) {
          armAngle = 0.5 + Math.sin(rp * Math.PI) * 0.12; // shell-by-shell feeding
        } else if (heroWeapon === 'bazooka') {
          armAngle = 0.18; // shoulder-level, rocket loaded from the rear
        } else {
          armAngle = rp < 0.3 ? 0.6 * (rp / 0.3) : rp < 0.7 ? 0.6 : 0.6 * (1 - (rp - 0.7) / 0.3);
          if (rp >= 0.7 && rp < 0.9) recoilX = -2.6 * Math.sin(((rp - 0.7) / 0.2) * Math.PI); // charging handle / slide rack
        }
      }
    } else if (!isSurvivor) {
      // Zombie outstretched shambling arms
      armAngle = -0.45 + Math.sin(time * 5 + unit.y) * 0.12;
    }

    if (unit.view === 'front' || unit.view === 'back') {
      renderFacingHumanoid(ctx, unit, atlas, {
        back: unit.view === 'back',
        flash,
        time,
        isSurvivor,
        stride,
        bob,
        weaponImg,
        isRanged,
      });
    } else {
    const back34 = unit.view === 'back34';
    const backParts = back34 ? getBackParts(atlas, backHairColor(unit.subType, !isSurvivor, atlas.skinColor)) : null;
    // THIRD PERSON hero: the gun points on screen the way the camera sees it aimed (foreshortened)
    const gunScr = unit.isHero && isRanged && unit.state !== 'reload' ? unit.gunScreen : undefined;
    if (gunScr) armAngle = gunScr.ang - torsoLean + (unit.state === 'attack' ? -0.12 * (1 - unit.attackProgress) : 0);
    else armAngle += aimPitch; // hero aims up / down
    const legW = 4.2 * atlas.widthFactor;

    // 1. Back Leg & Boot
    ctx.save();
    ctx.translate(-1.8, -9);
    ctx.rotate(-stride * 0.52);
    inkedRoundRect(ctx, -legW * 0.5, 0, legW, 8.2, 1.6, flash ? '#ffffff' : atlas.pantColor, undefined, '#09090b', 1.25);
    inkedRoundRect(ctx, -legW * 0.5, 6.2, legW + 1.4, 3.0, 1.2, flash ? '#ffffff' : atlas.bootColor, '#52525b', undefined, 1.2);
    ctx.restore();

    // 2. Back Arm (Dual-Wield Off-Hand Pistol for Gunslinger!)
    const isGunslinger = unit.subType === 'gunslinger' || heroWeapon === 'dual_pistol';
    const akimboLeftActive = isGunslinger && Math.floor(unit.animTime * 9) % 2 === 1;
    const drawBackArm = () => {
      ctx.save();
      if (isGunslinger) {
        const offHandRecoil =
          unit.state === 'attack' && akimboLeftActive ? -2.4 * (1 - unit.attackProgress) : 0;
        const offHandAngle =
          unit.state === 'reload'
            ? 0.38
            : unit.state === 'attack' && akimboLeftActive
            ? -0.16 * (1 - unit.attackProgress)
            : -0.06 + stride * 0.08;
        ctx.translate(4.8 + offHandRecoil, -20.2 - bob);
        ctx.rotate(offHandAngle);
        ctx.drawImage(weaponImg, -5, -10, 32, 19);
        inkedRoundRect(
          ctx,
          -2.2,
          -1.8,
          5.0,
          3.9,
          1.4,
          flash ? '#ffffff' : atlas.shirtColor,
          undefined,
          undefined,
          1.2
        );
        if (unit.state === 'attack' && akimboLeftActive && unit.attackProgress < 0.45) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(17.5, -1.2, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.translate(-2.5, -18 + bob);
        ctx.rotate(isSurvivor ? stride * 0.35 : armAngle * 0.85);
        inkedRoundRect(
          ctx,
          -1.8,
          0,
          3.6,
          8.2,
          1.5,
          flash ? '#ffffff' : atlas.shirtColor,
          undefined,
          undefined,
          1.2
        );
      }
      ctx.restore();

    };
    const drawFrontArm = () => {
      // 5. Front Arm + Weapon + Combat FX
      ctx.save();
      ctx.translate(1.5 + recoilX, -3.5);
      ctx.rotate(armAngle);
      if (gunScr) ctx.scale(gunScr.len, 1);

      if (isSurvivor) {
        // Sniper Precision Laser Sight during Windup
        if (unit.subType === 'sniper' && unit.state === 'windup') {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(22, -1);
          ctx.lineTo(240, -1);
          ctx.stroke();
        }

        ctx.drawImage(weaponImg, -6, -10, 34, 20);

        // HERO reload props in the weapon's frame: falling mag, fresh mag, shells, rocket
        if (heroCfg && heroCfg.magSize > 0 && unit.state === 'reload') {
          const rp = unit.reloadProgress;
          if (heroCfg.reloadPerShell) {
            if (rp < 0.8) {
              const t = rp / 0.8;
              const sx = 3 + 11 * t;
              const sy = 12 - 9 * t;
              inkedRoundRect(ctx, sx, sy, 4.4, 2.3, 1, '#dc2626', '#fca5a5', undefined, 0.8);
              ctx.fillStyle = '#facc15';
              ctx.fillRect(sx, sy, 1.3, 2.3);
            }
          } else if (heroWeapon === 'bazooka') {
            if (rp > 0.15 && rp < 0.85) {
              const t = (rp - 0.15) / 0.7;
              const rx = -18 + 18 * t;
              inkedRoundRect(ctx, rx, -2.2, 12, 4.4, 2, '#3f6212', '#84cc16', undefined, 1);
              ctx.fillStyle = '#dc2626';
              ctx.beginPath();
              ctx.arc(rx + 12, 0, 2, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            // Magazine well position in this arm frame (atlas coords - (6, 10))
            const isPistol = heroWeapon === 'pistol' || heroWeapon === 'dual_pistol';
            const magX = isPistol ? 1.4 : heroWeapon === 'uzi' ? 4.4 : 8.2;
            const magY = isPistol ? 0 : 1.4;
            const drawMag = (mx: number, my: number, rot: number, alpha: number) => {
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.translate(mx + 1.7, my + 3.2);
              ctx.rotate(rot);
              inkedRoundRect(ctx, -1.7, -3.2, 3.4, isPistol ? 5.2 : 6.6, 1, '#27272a', '#52525b', undefined, 0.9);
              ctx.restore();
            };
            if (rp < 0.35) {
              const t = rp / 0.35;
              drawMag(magX - 1 * t, magY + 18 * t * t, t * 1.2, 1 - t * 0.6); // empty mag drops away
            } else if (rp < 0.7) {
              const t = (rp - 0.35) / 0.35;
              drawMag(magX - 9 * (1 - t), magY + 14 * (1 - t), -0.4 * (1 - t), 1); // fresh mag from the belt
            }
          }
        }

        if (heroCfg && heroCfg.category === 'ranged') {
          const big = heroWeapon === 'bazooka' || heroWeapon === 'shotgun' || heroWeapon === 'launcher' || heroWeapon === 'sniper';
          markMuzzle(ctx, unit, big ? 31 : 27.5, -0.5);
        }
        // Hero firearm muzzle flash (bow and dual pistols handle their own)
        if (
          heroCfg &&
          heroCfg.category === 'ranged' &&
          heroWeapon !== 'bow' &&
          heroWeapon !== 'dual_pistol' &&
          unit.state === 'attack' &&
          unit.attackProgress < 0.4
        ) {
          const big = heroWeapon === 'bazooka' || heroWeapon === 'shotgun' || heroWeapon === 'launcher' || heroWeapon === 'sniper';
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.ellipse(big ? 33 : 29, -0.5, big ? 6 : 4, big ? 3.6 : 2.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(big ? 31 : 27.5, -0.5, big ? 2.6 : 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        inkedRoundRect(ctx, -2, -2, 5.2, 4.2, 1.5, flash ? '#ffffff' : atlas.shirtColor, undefined, undefined, 1.2);

        // Dual-Pistol Main-Hand Muzzle Flash on alternating shots
        if (isGunslinger && unit.state === 'attack' && !akimboLeftActive && unit.attackProgress < 0.45) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(17.5, -1.2, 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Flamethrower Continuous Multi-Layer Jet!
        if (unit.subType === 'flamethrower' && unit.state === 'attack') {
          for (let f = 0; f < 6; f++) {
            const dist = 24 + f * 12 + ((time * 90 + f * 7) % 10);
            const spread = 3.2 + f * 2.1;
            const jitter = Math.sin(time * 28 + f * 1.7) * 2.5;
            ctx.fillStyle = f < 2 ? '#fef08a' : f < 4 ? '#f97316' : 'rgba(220, 38, 38, 0.78)';
            ctx.beginPath();
            ctx.arc(dist, jitter, spread, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (!isRanged && unit.state === 'attack' && unit.attackProgress > 0.2 && unit.attackProgress < 0.85) {
          // Crisp Illustrated Melee Slash Arc! (the hero's grenade throw has no slash)
          if (!heroCfg || heroCfg.category !== 'thrown') {
            ctx.strokeStyle = heroWeapon === 'katana' ? '#e0f2fe' : heroWeapon === 'chainsaw' ? '#fca5a5' : heroWeapon === 'sword' ? '#fde68a' : unit.subType === 'juggernaut' ? '#38bdf8' : '#fef08a';
            ctx.lineWidth = heroCfg?.category === 'melee' ? 3.4 : unit.subType === 'juggernaut' ? 3.2 : 2.2;
            ctx.beginPath();
            ctx.arc(14, 2, heroWeapon === 'katana' ? 25 : heroCfg?.category === 'melee' ? 21 : 15, -0.95, 0.85);
            ctx.stroke();
          }
        }
      } else {
        // Zombie Front Claw Arm + Slash Arc
        inkedRoundRect(ctx, -1.8, -1.8, 9.5, 3.8, 1.6, flash ? '#ffffff' : atlas.skinColor, undefined, undefined, 1.25);
        if (unit.state === 'attack' && unit.attackProgress > 0.25) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(8, 2, 11, -0.8, 0.8);
          ctx.stroke();
        }
      }
      ctx.restore(); // end Front Arm
    };

    drawBackArm();

    // 3. Articulated Torso (4x Atlas)
    ctx.save();
    ctx.translate(recoilX * 0.4, -15.5 - bob);
    ctx.rotate(torsoLean);
    // (seen three-quarters from behind, the arms and the weapon are behind the body)
    if (back34) drawFrontArm();
    ctx.drawImage(
      backParts ? (flash ? backParts.torsoFlash : backParts.torso) : flash ? atlas.torsoFlash : atlas.torso,
      -12,
      -11,
      24,
      24
    );

    // 4. Expressive Head (4x Atlas)
    ctx.save();
    ctx.translate(0.5, -9.5);
    ctx.rotate(torsoLean * 0.4);
    ctx.drawImage(backParts ? (flash ? backParts.headFlash : backParts.head) : flash ? atlas.headFlash : atlas.head, -12, -13, 24, 24);
    ctx.restore();

    // Berserker Critical Aura Ring
    if (unit.subType === 'crit_zombie' && (unit.critTelegraphTimer ?? 0) > 0) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -2, 13 + Math.sin(time * 24) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Screamer: the shock rings of her howl
    if (unit.subType === 'screamer' && unit.hp > 0) {
      for (let k = 0; k < 2; k++) {
        const ph = (time * 1.4 + k * 0.5) % 1;
        ctx.strokeStyle = `rgba(232, 121, 249, ${(0.65 * (1 - ph)).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(5, -10, Math.max(1, 5 + ph * 15), -0.95, 0.95);
        ctx.stroke();
      }
    }

    if (!back34) drawFrontArm();
    ctx.restore(); // end Torso

    // 6. Front Leg & Boot
    ctx.save();
    ctx.translate(1.8, -9);
    ctx.rotate(stride * 0.52);
    inkedRoundRect(ctx, -legW * 0.5, 0, legW, 8.4, 1.6, flash ? '#ffffff' : atlas.pantColor, undefined, '#09090b', 1.25);
    inkedRoundRect(ctx, -legW * 0.5, 6.4, legW + 1.5, 3.0, 1.2, flash ? '#ffffff' : atlas.bootColor, '#52525b', undefined, 1.2);
    ctx.restore();
    }
  }

  ctx.restore(); // End unit coordinate transform

  if (isDying || unit.isGhost) return;

  const topOffset =
    unit.subType === 'brute'
      ? 56
      : unit.subType === 'juggernaut' || unit.subType === 'bloated'
      ? 42
      : unit.subType === 'hound' || unit.subType === 'zombie_dog'
      ? 29
      : unit.subType === 'raptor' || unit.subType === 'zombie_raptor'
      ? 44
      : unit.subType === 'trike'
      ? 42
      : unit.subType === 'rex'
      ? 58
      : unit.subType === 'zombie_rex'
      ? 66
      : unit.subType === 'flyer'
      ? 62
      : unit.subType === 'watchtower'
      ? 44
      : unit.subType === 'barracks'
      ? 52
      : unit.subType === 'hero'
      ? 54
      : unit.subType === 'turret'
      ? 31
      : unit.subType === 'tesla'
      ? 46
      : 36;

  // Golden Inspiration Halo (Fortune Proc)
  if (unit.isLucky && isSurvivor) {
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.ellipse(x, y - z - topOffset + 4, 8, 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Reload Progress Indicator Bar
  if (unit.state === 'reload') {
    const rw = 18;
    inkedRoundRect(ctx, x - 9, y - z - topOffset - 5, rw, 3.2, 1.2, '#09090b', undefined, undefined, 1);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(x - 8, y - z - topOffset - 4, (rw - 2) * Math.min(1, unit.reloadProgress), 1.4);
  }

  // Ghost Health Bar (shown when damaged or player-controlled or special heavy unit)
  if (unit.hp < unit.maxHp || (unit.ghostHp ?? unit.hp) > unit.hp + 0.5 || unit.isPlayerControlled) {
    renderUnitGhostHealthBar(
      ctx,
      x,
      y - z - topOffset - 10,
      unit.level,
      unit.hp,
      unit.ghostHp ?? unit.hp,
      unit.maxHp,
      isSurvivor
    );
  }

  // "TÚ" marker over the player's hero (not in third person: it is the one the camera follows)
  if (unit.isHero && !unit.noMarker) {
    const my = y - z - topOffset - 20 + Math.sin(time * 5) * 1.5;
    ctx.save();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 5, my - 5);
    ctx.lineTo(x + 5, my - 5);
    ctx.lineTo(x, my + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 7px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.2;
    ctx.strokeText('TÚ', x, my - 7);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('TÚ', x, my - 7);
    ctx.restore();
  }

  // Tactical Speech Bubble
  if (unit.quoteText && (unit.quoteTimer ?? 0) > 0) {
    ctx.save();
    ctx.font = '700 6.5px "Chakra Petch", sans-serif';
    const tw = ctx.measureText(unit.quoteText).width + 8;
    const bx = x - tw * 0.5;
    const by = y - z - topOffset - 22;
    inkedRoundRect(ctx, bx, by, tw, 11, 3, '#f8fafc', '#ffffff', '#e2e8f0', 1.1);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText(unit.quoteText, x, by + 7.8);
    ctx.restore();
  }
}

export function renderFireZone(
  ctx: CanvasRenderingContext2D,
  fz: RenderFireZone,
  time: number
) {
  const alpha = Math.min(1, fz.duration / 1.2);
  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(20, 14, 12, 0.58)';
  ctx.beginPath();
  ctx.ellipse(fz.x, fz.y, fz.radius, fz.radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  const tongues = 10;
  for (let i = 0; i < tongues; i++) {
    const ang = (i / tongues) * Math.PI * 2 + time * 1.7;
    const dist = (i % 3) * 0.28 * fz.radius;
    const fx = fz.x + Math.cos(ang) * dist * 0.9;
    const fy = fz.y + Math.sin(ang) * dist * 0.38;
    const fh = 7 + Math.abs(Math.sin(time * 15 + i * 2.1)) * 9.5;

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.ellipse(fx, fy - fh * 0.45, 4.5, fh * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(fx, fy - fh * 0.35, 3.1, fh * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(fx, fy - fh * 0.22, 1.8, fh * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function renderTracersAndShells(
  ctx: CanvasRenderingContext2D,
  tracers: RenderTracer[],
  shells: RenderShell[]
) {
  for (let i = 0; i < shells.length; i++) {
    const s = shells[i];
    drawSoftShadow(ctx, s.x, s.y, s.w * 0.6, 0.9, 0.3);
    ctx.save();
    ctx.translate(s.x, s.y - s.z);
    ctx.rotate(s.vx * 0.03 + s.z * 0.15);
    ctx.fillStyle = s.color;
    ctx.fillRect(-s.w * 0.5, -s.h * 0.5, s.w, s.h);
    ctx.restore();
  }

  for (let i = 0; i < tracers.length; i++) {
    const t = tracers[i];
    const alpha = Math.max(0, t.life / t.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    ctx.strokeStyle = t.color;
    ctx.lineWidth = t.width + 1.8;
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();

    ctx.strokeStyle = t.coreColor;
    ctx.lineWidth = Math.max(1, t.width * 0.75);
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();

    if (t.isSniper) {
      const mx = (t.x1 + t.x2) * 0.5;
      const my = (t.y1 + t.y2) * 0.5;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(mx, my, 3.5, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

let lightmapCanvas: HTMLCanvasElement | null = null;

function drawLightHalo(
  lctx: CanvasRenderingContext2D,
  lx: number,
  ly: number,
  radius: number,
  innerCol: string
) {
  const grad = lctx.createRadialGradient(lx, ly, 0, lx, ly, radius);
  grad.addColorStop(0, innerCol);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = grad;
  lctx.beginPath();
  lctx.arc(lx, ly, radius, 0, Math.PI * 2);
  lctx.fill();
}

export function renderDynamicLightmap(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType,
  time: number,
  busX: number,
  busY: number,
  units: RenderUnit[],
  fireZones: RenderFireZone[],
  obstacles: RenderObstacle[],
  tracers: RenderTracer[],
  arcs: RenderLightningArc[] = [],
  acidPools: RenderAcidPool[] = [],
  /** Size of the battlefield being lit (the SIEGE arena is larger than the highway). */
  worldW: number = WORLD_WIDTH,
  worldH: number = WORLD_HEIGHT
) {
  const LM_W = Math.round(worldW / 2);
  const LM_H = Math.round(worldH / 2);
  if (!lightmapCanvas && typeof document !== 'undefined') {
    lightmapCanvas = document.createElement('canvas');
  }
  if (lightmapCanvas && (lightmapCanvas.width !== LM_W || lightmapCanvas.height !== LM_H)) {
    lightmapCanvas.width = LM_W;
    lightmapCanvas.height = LM_H;
  }
  const lctx = lightmapCanvas?.getContext('2d');
  if (!lctx || !lightmapCanvas) return;

  lctx.clearRect(0, 0, LM_W, LM_H);
  lctx.globalCompositeOperation = 'lighter';

  drawLightHalo(lctx, (busX + 188) * 0.5, (busY + 60) * 0.5, 44, 'rgba(254, 240, 138, 0.22)');

  if (biome === 'graveyard') {
    const flk = 0.22 + Math.sin(time * 9) * 0.04;
    drawLightHalo(lctx, 100, 35, 36, `rgba(254, 240, 138, ${flk})`);
    drawLightHalo(lctx, 222, 35, 36, `rgba(254, 240, 138, ${flk})`);
  } else if (biome === 'junkyard_city') {
    drawLightHalo(lctx, 151, 17, 28, 'rgba(249, 115, 22, 0.24)');
    drawLightHalo(lctx, 256, 17, 28, 'rgba(249, 115, 22, 0.24)');
  }

  for (let i = 0; i < fireZones.length; i++) {
    const fz = fireZones[i];
    const osc = 1 + Math.sin(time * 16 + i) * 0.1;
    drawLightHalo(lctx, fz.x * 0.5, fz.y * 0.5, fz.radius * 0.75 * osc, 'rgba(249, 115, 22, 0.34)');
  }

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (o.type === 'medkit') {
      drawLightHalo(lctx, o.x * 0.5, o.y * 0.5, 28, 'rgba(34, 197, 94, 0.26)');
    } else if (o.type === 'red_barrel' && o.hp < o.maxHp * 0.4) {
      drawLightHalo(lctx, o.x * 0.5, o.y * 0.5, 18, 'rgba(239, 68, 68, 0.28)');
    }
  }

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.state === 'corpse' && (u.corpseTimer ?? 6) <= 1.8) {
      drawLightHalo(lctx, u.x * 0.5, u.y * 0.5, 16, 'rgba(132, 204, 22, 0.30)');
    } else if (u.subType === 'flamethrower' && u.state === 'attack') {
      drawLightHalo(lctx, (u.x + u.facing * 28) * 0.5, (u.y - 16) * 0.5, 28, 'rgba(251, 146, 60, 0.42)');
    } else if (u.subType === 'tesla' && u.team === 'survivor' && u.state !== 'dying') {
      const a = u.state === 'attack' ? 0.5 : 0.18 + Math.sin(time * 6 + u.x) * 0.05;
      drawLightHalo(lctx, u.x * 0.5, (u.y - TESLA_TIP_Z) * 0.5, u.state === 'attack' ? 34 : 18, `rgba(56, 189, 248, ${a})`);
    } else if (u.subType === 'crit_zombie') {
      drawLightHalo(lctx, u.x * 0.5, (u.y - 16) * 0.5, 14, 'rgba(239, 68, 68, 0.20)');
    } else if (u.subType === 'kamikaze' && u.state !== 'dying') {
      // The detonator blinks faster and faster
      if (Math.sin(time * 14 + u.x) > 0) {
        drawLightHalo(lctx, u.x * 0.5, (u.y - 14) * 0.5, 10, 'rgba(249, 115, 22, 0.45)');
      }
    } else if (u.subType === 'screamer' && u.state !== 'dying') {
      drawLightHalo(lctx, u.x * 0.5, (u.y - 16) * 0.5, 16, 'rgba(232, 121, 249, 0.22)');
    }
  }

  for (let i = 0; i < tracers.length; i++) {
    const t = tracers[i];
    drawLightHalo(lctx, t.x1 * 0.5, t.y1 * 0.5, 14, 'rgba(254, 240, 138, 0.28)');
  }

  for (let i = 0; i < acidPools.length; i++) {
    const ap = acidPools[i];
    drawLightHalo(lctx, ap.x * 0.5, ap.y * 0.5, ap.radius * 0.8, 'rgba(132, 204, 22, 0.32)');
  }

  for (let i = 0; i < arcs.length; i++) {
    const arc = arcs[i];
    const a = 0.45 * Math.max(0, arc.life / arc.maxLife);
    for (let p = 0; p < arc.points.length; p++) {
      drawLightHalo(lctx, arc.points[p].x * 0.5, arc.points[p].y * 0.5, 22, `rgba(125, 211, 252, ${a})`);
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(lightmapCanvas, 0, 0, worldW, worldH);

  ctx.globalCompositeOperation = 'source-over';
  const vigTop = ctx.createLinearGradient(0, 0, 0, 26);
  vigTop.addColorStop(0, 'rgba(10, 10, 14, 0.25)');
  vigTop.addColorStop(1, 'rgba(10, 10, 14, 0)');
  ctx.fillStyle = vigTop;
  ctx.fillRect(0, 0, worldW, 26);
  ctx.restore();
}

export function renderTacticalObstacle(
  ctx: CanvasRenderingContext2D,
  obs: RenderObstacle,
  time: number
) {
  const x = obs.x;
  const y = obs.y;
  const z = obs.z;

  if (obs.type === 'medkit') {
    const pulse = Math.sin(time * 6) * 3;
    ctx.save();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y, 48 + pulse, 21 + pulse * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.88)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    for (let c = 0; c < 4; c++) {
      const ang = time * 1.8 + (c * Math.PI) / 2;
      const cx = x + Math.cos(ang) * 26;
      const cy = y + Math.sin(ang) * 10 - ((time * 16 + c * 4) % 12);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(cx - 1, cy - 3, 2, 6);
      ctx.fillRect(cx - 3, cy - 1, 6, 2);
    }

    drawSoftShadow(ctx, x, y + 1, 10, 3.2, 0.36);
    inkedRoundRect(ctx, x - 8.5, y - z - 12, 17, 12, 3, '#f8fafc', '#ffffff', '#cbd5e1', 1.4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - 1.8, y - z - 9.5, 3.6, 7);
    ctx.fillRect(x - 3.5, y - z - 7.8, 7, 3.6);
    ctx.restore();
    return;
  }

  if (obs.type === 'sandbags') {
    const ratio = obs.maxHp > 0 ? obs.hp / obs.maxHp : 1;
    const worn = ratio < 0.35 ? 2 : ratio < 0.7 ? 1 : 0;
    drawSandbagPile(ctx, x, y - z, obs.whiteFlashTimer > 0, worn);
    if (obs.hp < obs.maxHp) {
      inkedRoundRect(ctx, x - 10, y - z - 22, 20, 3.5, 1.5, '#09090b', undefined, undefined, 1);
      ctx.fillStyle = '#d6c49a';
      ctx.fillRect(x - 9, y - z - 21, Math.max(1, 18 * Math.max(0, ratio)), 1.6);
    }
    return;
  }

  const isRed = obs.type === 'red_barrel';
  const hpRatio = obs.maxHp > 0 ? obs.hp / obs.maxHp : 1;
  const dmgState: 0 | 1 | 2 = hpRatio < 0.35 ? 2 : hpRatio < 0.7 ? 1 : 0;

  renderOilDrumHD(
    ctx,
    x - 9,
    y - z - 21,
    obs.whiteFlashTimer > 0 ? '#ffffff' : isRed ? '#7f1d1d' : '#1e3a5f',
    obs.whiteFlashTimer > 0 ? '#ffffff' : isRed ? '#dc2626' : '#2563eb',
    obs.whiteFlashTimer > 0 ? '#ffffff' : isRed ? '#f87171' : '#60a5fa',
    dmgState,
    isRed
  );

  if (obs.hp < obs.maxHp) {
    inkedRoundRect(ctx, x - 9, y - z - 27, 18, 3.5, 1.5, '#09090b', undefined, undefined, 1);
    ctx.fillStyle = isRed ? '#f97316' : '#38bdf8';
    ctx.fillRect(x - 8, y - z - 26, Math.max(1, 16 * Math.max(0, hpRatio)), 1.6);
  }
}

export function renderDropPickup(
  ctx: CanvasRenderingContext2D,
  pickup: RenderPickup,
  time: number
) {
  const floatZ = pickup.z + Math.abs(Math.sin(time * 5)) * 3.2;
  drawSoftShadow(ctx, pickup.x, pickup.y, 7.5, 2.4, 0.34);

  const isCourage = pickup.kind === 'courage';
  const col = isCourage ? '#0284c7' : '#dc2626';
  const hi = isCourage ? '#7dd3fc' : '#fca5a5';

  inkedRoundRect(ctx, pickup.x - 5.5, pickup.y - floatZ - 12.5, 11, 11.5, 3, col, hi, undefined, 1.3);
  inkedRoundRect(ctx, pickup.x - 2.2, pickup.y - floatZ - 15.2, 4.4, 3, 1, '#e2e8f0');

  ctx.font = '800 6.5px "Chakra Petch", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`+${pickup.amount}`, pickup.x, pickup.y - floatZ - 17);
}

export function renderCrow(ctx: CanvasRenderingContext2D, crow: RenderCrow, time: number) {
  const x = crow.x;
  const y = crow.y - crow.z;
  ctx.save();
  if (!crow.flying) {
    const peck = Math.sin(time * 9 + crow.animOffset) > 0.5 ? 1.8 : 0;
    inkedRoundRect(ctx, x - 3.5, y - 5 + peck, 7, 4.5, 2, '#18181b', '#3f3f46', undefined, 1.1);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + 3, y - 4 + peck, 2.8, 1.8);
  } else {
    const flap = Math.sin(time * 24 + crow.animOffset) * 4.5;
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 3 + flap);
    ctx.quadraticCurveTo(x, y - 5, x + 6, y - 3 + flap);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderCharacterPreview(
  ctx: CanvasRenderingContext2D,
  subType: SurvivorType | ZombieType,
  isZombie: boolean,
  w: number,
  h: number
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const fitScale = Math.min(w / 38, h / 42);
  ctx.translate(w * 0.5 - (isZombie ? -2 : 2), h - 5);
  ctx.scale(fitScale, fitScale);

  if (subType === 'barricade') {
    drawSandbagPile(ctx, 2, -8);
    drawSandbagPile(ctx, 2, 0);
    ctx.restore();
    return;
  }
  if (subType === 'infested_bus') {
    // A whole bus in a small portrait
    ctx.scale(0.21, 0.21);
    renderInfestedBus(ctx, -4, 6, -1, 1, 1, 0, false, 0, false, false);
    ctx.restore();
    return;
  }
  if (subType === 'flyer') {
    // Hovering rig would be cut off at the top of a small portrait: bring it down
    ctx.translate(0, FLYER_HOVER_Z * 0.75);
  }
  // Dinosaurs are far longer than a person: shrink them to fit the portrait
  const dinoFit =
    subType === 'raptor' || subType === 'zombie_raptor'
      ? 0.7
      : subType === 'trike'
      ? 0.58
      : subType === 'rex'
      ? 0.48
      : subType === 'zombie_rex'
      ? 0.42
      : subType === 'barracks'
      ? 0.6
      : 1;
  if (dinoFit !== 1) {
    ctx.translate(isZombie ? -4 : 4, 0);
    ctx.scale(dinoFit, dinoFit);
  }

  const previewUnit: RenderUnit = {
    id: 'preview',
    team: isZombie ? 'zombie' : 'survivor',
    subType,
    level: 1,
    x: 0,
    y: 0,
    z: subType === 'drone' ? 8 : 0,
    hp: 100,
    maxHp: 100,
    state: 'march',
    animTime: 0.22,
    attackProgress: 0,
    reloadProgress: 0,
    whiteFlashTimer: 0,
    isLucky: false,
    isPlayerControlled: false,
    facing: isZombie ? -1 : 1,
  };
  renderUnitSprite(ctx, previewUnit, 0.5);
  ctx.restore();
}
