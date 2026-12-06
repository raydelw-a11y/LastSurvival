import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  getNextLockedUnit,
  getUnitUnlockedAtLevel,
  getXpForNextLevel,
  MASTERY_LEVEL,
  MAX_COMMANDER_LEVEL,
  MissionNode,
  PlayerProgress,
  SHORT_TACTICAL_NAMES,
  SHORT_UNIT_NAMES,
  BARRACKS,
  BARRACKS_UNITS,
  SURVIVOR_CONFIGS,
  SURVIVOR_ORDER,
  SurvivorType,
  sortUnitsByRoleAndDamage,
  TACTICAL_ITEM_CONFIGS,
  TacticalItemType,
  ZOMBIE_CONFIGS,
  ZOMBIE_XP_REWARD,
  ZombieType,
  ULTRA,
  FORTRESS,
  SIEGE,
  getFortressCoins,
  getFortressHordeSize,
  getFortressScale,
  getMissionEnemyCount,
  getMissionHordeCount,
  HERO_WEAPONS,
  HERO_WEAPON_ORDER,
  HeroWeaponCategory,
  HeroWeaponType,
  heroDamageMult,
  HERO_OUTFITS,
} from '../types/game';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  RenderCrow,
  RenderFireZone,
  RenderFloatingText,
  RenderLightningArc,
  RenderObstacle,
  RenderParticle,
  RenderPickup,
  RenderShell,
  RenderTracer,
  RenderUnit,
  renderArmoredBus,
  renderBarricade,
  renderBiomeBackground,
  renderCharacterPreview,
  renderCrow,
  renderDropPickup,
  renderDynamicLightmap,
  renderFireZone,
  renderForegroundLeftProps,
  renderLightningArcs,
  renderPlacementGhost,
  renderTacticalObstacle,
  renderTracersAndShells,
  renderUnitSprite,
  syncCanvasHiDPI,
  TESLA_TIP_Z,
  TOWER_PLATFORM_Z,
  BARRICADE_SEGMENT_OFFSETS,
  FLYER_HOVER_Z,
  RenderAcidPool,
  renderAcidPools,
  renderAcidBlobs,
  renderHeroShots,
  RenderHeroShot,
  BARRICADE_FLAT_SPACING,
} from '../engine/PixelArtRenderer';
import { FieldGeom, getBakedBiomeCanvas, NORMAL_FIELD, SIEGE_FIELD } from '../engine/hdEnvironment';
import { drawTpsBus, drawTpsBusBar, TPS_BUS, TpsBusState, tpsBillMuzzle } from '../engine/tpsBus';
import { drawTpsHero } from '../engine/tpsHero';
import {
  drawTpsSky,
  makeTpsCam,
  TPS,
  TpsCam,
  tpsDepth,
  tpsFogColor,
  TpsGround,
  tpsHorizon,
  tpsProject,
  tpsScreenToGround,
  tpsUnproject,
} from '../engine/thirdPerson';
import { MuteButton } from './MuteButton';
import { getHeroWeaponArt } from '../engine/hdAtlas';
import { soundFX } from '../engine/SoundFX';

interface BattleArenaProps {
  mission: MissionNode;
  /** ULTRA mode: much stronger enemies, bigger rewards. */
  ultra?: boolean;
  /** FORTRESS mode: endless, escalating hordes until the player leaves the mission. */
  fortress?: boolean;
  /** SIEGE layout: bus parked in the middle of a larger arena, infected from every side. */
  siege?: boolean;
  /** Third person: the 360° battle seen from just behind the hero (needs `siege`). */
  thirdPerson?: boolean;
  progress: PlayerProgress;
  isPortrait?: boolean;
  onVictory: (stars: number, coinsEarned: number, zombiesKilled: number) => void;
  onRetreat: () => void;
  /** FORTRESS run over (manual exit or bus destroyed): loot earned and hordes resisted. */
  onFortressEnd?: (coinsEarned: number, hordes: number) => void;
  onLevelUpCommander?: (newLevel: number, newXp: number) => void;
}

interface InternalUnit extends RenderUnit {
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  isRanged: boolean;
  pellets: number;
  ammo: number;
  maxAmmo: number;
  reloadTime: number;
  reloadTimer: number;
  knockback: number;
  bulletResist: number;
  meleeResist: number;
  armorPiercing: number;
  firstHitCritMult: number;
  isStationary: boolean;
  isFlying: boolean;
  isFlame: boolean;
  chainTargets: number;
  chainRange: number;
  chainFalloff: number;
  stunTime: number;
  /** Acid Spitter zombie: lobs acid instead of biting. */
  spitsAcid?: boolean;
  /** Watchtower: id of the shooter assigned to it (walking there or already inside). */
  occupantId?: string | null;
  /** Shooter: id of the watchtower it is standing in. */
  inTowerId?: string;
  /** Shooter: id of the watchtower it is walking to. */
  towerTargetId?: string;
  /** The zombie this survivor is going after, so its squad mates can pick a different one */
  preyId?: string;
  /** Shooter: attack range before the watchtower bonus. */
  baseAttackRange?: number;
  /** SIEGE: the spot around the bus this unit holds and walks back to after a fight. */
  guardX?: number;
  guardY?: number;
  /** SIEGE: the side of the bus (guard sector) this defender covers, and seconds until it may
   *  change it. On a zombie, `side` is the sector it is in this frame. */
  guardSec?: number;
  sideCd?: number;
  side?: number;
  /** SIEGE: a zombie's distance to the bus this frame (flattened ellipse, like `SIEGE_LEASH`). */
  busD?: number;
  /** SIEGE: the zombie near the bus this defender was called back for. */
  recallId?: string;
  /** Ranged zombie: it is standing still, firing at something in its range. */
  spitting?: boolean;
  /** Zombie Bomb: blows itself up on its first hit. */
  suicide?: boolean;
  /** Leaper: vaults over barrels and sandbag walls. */
  leapsWalls?: boolean;
  /** Screamer: the infected this close to her move and bite faster. */
  screamRadius?: number;
  /** Infested Bus: how it lets infected out, seconds until the next lot, and its door left open. */
  vehicle?: { spawnEvery: number; spawnCount: number };
  spawnTimer?: number;
  doorTimer?: number;
  /** Zombie: speed and bite cooldown before a Screamer's howl, and whether one is driving it now. */
  baseSpeed?: number;
  baseCooldown?: number;
  hasted?: boolean;
  /** Barracks: the troop it is training (BARRACKS_UNITS[0] by default). */
  produces?: SurvivorType;
  /** Barracks: switched on (training) or off by the player. */
  prodOn?: boolean;
  /** Barracks: seconds of training done on the current troop. */
  prodTimer?: number;
  /** Barracks troop: id of the Barracks that trained it (counts toward its cap). */
  homeId?: string;
  barricadeMultiplier: number;
  /** Dinosaurs: a melee hit also wounds whoever stands this close to the target. */
  cleaveRadius?: number;
  /** Heavy beasts: share of every knockback they shrug off (0..1). */
  kbResist?: number;
  infectedZombieType?: ZombieType;
  critChance: number;
  critMultiplier: number;
  explodesOnDeath?: boolean;
  rageReward?: number;
  courageDropChance?: number;
  deathProcessed?: boolean;
  markedForRemoval?: boolean;
}

const TACTICAL_ORDER: TacticalItemType[] = ['blue_barrel', 'red_barrel', 'medkit'];
/** With a keyboard (a mouse/trackpad, not a phone), each button shows the key that does the same. */
const SHOW_KEYS =
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
/** THIRD PERSON: the browser can hold the mouse (pointer lock), so the camera never runs out of screen. */
const TPS_CAN_LOCK =
  typeof document !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'requestPointerLock' in HTMLCanvasElement.prototype;
/** Small keycap tag in a corner of a button (the button must be positioned). */
const KeyCap: React.FC<{ k: string; className?: string }> = ({ k, className = '-top-1.5 -right-1.5' }) =>
  SHOW_KEYS ? (
    <span
      className={`pointer-events-none absolute z-30 min-w-[13px] h-[13px] px-[3px] rounded-[3px] bg-zinc-100 text-zinc-900 border border-zinc-900 shadow font-mono text-[8px] font-extrabold leading-[11px] text-center whitespace-nowrap ${className}`}
    >
      {k}
    </span>
  ) : null;
/** Key letter printed inside a card (deck / tactical items). */
const KEY_TAG = 'px-[2px] rounded-[2px] bg-zinc-200/90 text-zinc-900 font-mono text-[7px] font-extrabold leading-[9px]';

/** Extra length of the highway beyond one screen (it is 2x the viewport). */
const FIELD_EXTRA = NORMAL_FIELD.w - LOGICAL_WIDTH;
/** The opening guard waits this far east (kept a bit closer than the far end of the longer road). */
const GUARD_SHIFT = FIELD_EXTRA - 240;
/** Opening-guard lanes were authored for the old 98..278 road: spread them over the deeper one. */
const guardY = (y: number) =>
  NORMAL_FIELD.yMin + ((y - 98) / 180) * (NORMAL_FIELD.yMax - NORMAL_FIELD.yMin);
/** Ranged units back away from a zombie that gets closer than this share of their range. */
const KITE_RATIO = 0.55;
/** SIEGE: how far from the bus (flattened ellipse, px) its defenders may chase or fall back. */
const SIEGE_LEASH = 430;
/** SIEGE: defenders react to zombies within this distance of themselves. */
const SIEGE_AGGRO = 250;
/**
 * SIEGE: melee defenders leave their post (and the leash) to charge an enemy that attacks from
 * range, as soon as it is firing or it is this close to the leash...
 */
const SIEGE_CHARGE_MARGIN = 150;
/** SIEGE: ...unless another zombie is already this close to them (they fight that one first). */
const SIEGE_CHARGE_BUSY = 46;
/** CALL THE HORDE button: an extra pack of the mission's infected, on top of its enemy budget, for
 *  the player who wants more to kill. `size` grows by `perSector`; they come in bursts of `burst`
 *  every `every` seconds, and the button rests for `cooldown` seconds */
const CALL_HORDE = { size: 8, perSector: 2, burst: 3, every: 0.7, cooldown: 15 };
/** SIEGE: which way the next sandbag wall is laid ('auto' = by the side of the bus it is on). */
type WallTurn = 'auto' | 'flat' | 'deep';
const WALL_TURNS: WallTurn[] = ['auto', 'flat', 'deep'];
const WALL_TURN_LABEL: Record<WallTurn, string> = {
  auto: '🔄 Auto',
  flat: '↔ Horizontal',
  deep: '↕ Vertical',
};
/** Sandbag wall footprint: gap kept to the bus and half its length laid sideways / in depth. */
const WALL = {
  gap: 16,
  halfLong: 76,
  halfDeep: 62,
  /** How far off a standing wall's line a tap still counts as "in line" (and snaps onto it). */
  lineUp: 22,
  /** How far from a standing wall (centre to centre) the next one still carries on from it. */
  nextLong: 175,
  nextDeep: 150,
  /** Off a corner, this close to the diagonal the outline keeps the way it was showing. */
  keepTurn: 14,
};
/**
 * INFESTED BUS: its footprint around the middle of its wheels (half its length, how deep it
 * reaches up the road / down from its wheels — as big as the convoy bus), from which campaign
 * tier it turns up (once per mission) and which FORTRESS hordes bring one, and its blast.
 */
const INFESTED_BUS = { hw: 82, up: 78, down: 4, minTier: 5, fortressFrom: 3, fortressEvery: 3, blast: 120 };
/** THIRD PERSON: the screen point the camera looks at, where the crosshair sits (logical px). */
const TPS_CROSS = { x: 360, y: 168 };
/** THIRD PERSON: how far in front of the hero an armed structure stands (a wall a bit further). */
const TPS_PLACE = { ahead: 80, wall: 100 };
/** THIRD PERSON: haze over the ground from / to this depth. */
const TPS_FOG = { near: 1400, far: 3600 };
/**
 * THIRD PERSON: the hero only shoots as far as one can see — guns otherwise reach across the
 * whole map — and the automatic sight only picks infected that are on screen, this near.
 */
const TPS_VIEW = { range: 820, depth: 1700 };
/** THIRD PERSON: the hero's automatic sight prefers what is within this angle of the view. */
/** THIRD PERSON views by how far a unit is turned from walking straight away (degrees): back | 3/4 back | side | front. */
const TPS_VIEW_BANDS = [22.5, 67.5, 157.5];
/** THIRD PERSON: how close (ground units) the hero must be to a Barracks for F to open its panel. */
const TPS_BARRACKS_REACH = 110;
/** Drawn by their own rigs (not the human figure): turned toward the camera they are foreshortened instead. */
const TPS_NOT_HUMAN = new Set<string>([
  'hound',
  'drone',
  'zombie_dog',
  'flyer',
  'raptor',
  'zombie_raptor',
  'trike',
  'rex',
  'zombie_rex',
  'infested_bus',
]);
/** Structures that stand still and look the same from every side. */
const TPS_STILL = new Set<string>(['turret', 'tesla', 'watchtower', 'barracks', 'barricade']);
const TPS_AIM = { cone: 0.5, behind: 2.6, keepBonus: 0.8, ahead: 260 };
/** SCREAMER: what her howl does to the infected within earshot (speed and bite cooldown). */
const SCREAM = { speed: 1.4, bite: 0.75 };
/** FORTRESS: the elite infected that take the place of the rank and file as the hordes go by. */
const FORTRESS_ELITES: ZombieType[] = [
  'armored',
  'armored',
  'crit_zombie',
  'crit_zombie',
  'bloated',
  'leaper',
  'kamikaze',
  'brute',
];
/** Survivors spread out over the enemies instead of all mobbing the nearest one: every squad mate
 *  already on a zombie makes it look this much farther away (counting up to `max` of them). A zombie
 *  already in reach always beats one that is not */
const TARGET_SPREAD = { perAlly: 42, max: 3 };
/** SIEGE: melee defenders cover everything they are allowed to reach around the bus (`SIEGE_LEASH`),
 *  wherever they stand: nobody waits at a post while a squad mate is being eaten on the other side.
 *  They share the zombies out: one nobody is on always beats one that is taken (`taken` px farther
 *  per round of fighters already on it), and only the tough ones are worth several fighters per
 *  round — as many as it takes to kill it in `secondsToKill`, `maxOn` at most. `swing` is the time a
 *  blow takes on top of its cooldown. A defender never drops the zombie it is already hitting, and
 *  `keep` stops it from changing its mind on the way to one */
const SIEGE_INTERCEPT = {
  secondsToKill: 12,
  maxOn: 6,
  taken: 600,
  /** A tough zombie that still lacks fighters: behind any zombie nobody is on, ahead of a full one */
  underManned: 300,
  perAlly: 40,
  swing: 0.3,
  keep: 30,
};
/** SIEGE: the defenders share out the sides of the bus (the 8 guard sectors) in proportion to what
 *  is coming from each: an infected counts `far`, `near` (inside `nearDist`) or `biting` (on the
 *  bus), times its toughness. Each defender takes the side with most threat per defender already
 *  on it, staying on its own unless another is `stay` times better, and may change sides only
 *  every `rethink` seconds. `quiet` is what an empty side is still worth, so the squad never
 *  piles up on the only side under attack and leaves the rest of the bus open. It holds its post on that side, and a zombie on another side looks
 *  `perStep` px farther away per sector between them; melee defenders do not cross more than
 *  `reach` sectors to intercept. A zombie biting the bus is everybody's business until
 *  `onBiter` defenders are on it */
const SIEGE_SIDES = {
  far: 0.7,
  near: 1.6,
  biting: 3,
  nearDist: 520,
  quiet: 0.5,
  stay: 1.4,
  rethink: 1.5,
  perStep: 150,
  reach: 2,
  onBiter: 2,
};
/** SIEGE: with nothing to fight near the bus, its defenders go out to meet the infected that are
 *  still far away — on their own side or the next one (`sides`), up to `range` px from the bus —
 *  instead of waiting for them. A far zombie looks `farPen` px farther than one near the bus, so
 *  those always come first; shooters share the ones they walk to (`perAlly` px per squad mate on
 *  it). And the bus is never left alone: every zombie that gets inside the defended zone with
 *  nobody on it calls back the nearest defender that is idle or fighting far away, and that one
 *  drops everything for it */
const SIEGE_SORTIE = { range: 600, sides: 1, farPen: 350, perAlly: 110 };
/** Depth counts 1.5x in every "how far is it" test of the 2.5D ground. */
const DEPTH_W = 1.5;
/** Sell tag that floats above a tapped fixed structure (world px). */
const SELL_TAG = { w: 72, h: 16, hitW: 40, hitH: 14, seconds: 4.5 };
type SellRef = { kind: 'unit' | 'wall'; id: string; anchorId?: string };
/** Shooter in a watchtower gets this much extra range. */
const TOWER_RANGE_BONUS = 1.35;
/** Shotguns / flamethrower: how far up or down the road (px) their cone still hits. */
const CONE_HALF_DEPTH = 36;
/** The Watchtower card installs two towers side by side: each stands this far from the tapped spot. */
const TOWER_PAIR_OFFSET = 21;

/** SIEGE: a press on the joystick zone moves the hero once it slides `slop` px; lifted before that it is a tap shot, and held still for `holdMs` it is a held shot. */
const JOY_PENDING = { slop: 9, holdMs: 170 };
/** On-screen joystick radius (logical px) for moving the hero. */
const JOY_RADIUS = 34;
const HERO_WEAPON_KEY = 'ls_hero_weapon_v1';
const HERO_RESPAWN_SECONDS = 10;
/** Holding the right half longer than this keeps firing (a tap fires one shot). */
const HOLD_TO_FIRE_MS = 170;
/** Hero gun muzzle (world px from the hero's feet), matching the 1.45x hero rig. */
const HERO_MUZZLE_X = 36;
const HERO_MUZZLE_Z = 27;
/** spawnWeaponTracerAndShell adds 13px forward and aims 15px above targetY. */
const HERO_TRACER_X = HERO_MUZZLE_X - 13;
const HERO_LEVEL_AIM = HERO_MUZZLE_Z - 15;

interface HeroShot extends RenderHeroShot {
  vy: number;
  dmg: number;
  range: number;
  traveled: number;
  pierce: number;
  hitIds: string[];
  blast: number;
  /** Molotov: the blast leaves a burning zone. */
  fire?: boolean;
  // Grenade arc
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
}

function loadHeroWeapon(): HeroWeaponType {
  try {
    const w = localStorage.getItem(HERO_WEAPON_KEY) as HeroWeaponType | null;
    if (w && w in HERO_WEAPONS) return w;
  } catch {
    // Ignore
  }
  return 'pistol';
}

interface AcidBlob {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  dmg: number;
  hitsBus: boolean;
}

const INITIAL_UNIT_COOLDOWNS: Record<SurvivorType, number> = {
  redneck: 0,
  farmer: 0,
  gunslinger: 0,
  builder: 0,
  mechanic: 0,
  hound: 0,
  policeman: 0,
  sniper: 0,
  flamethrower: 0,
  turret: 0,
  drone: 0,
  juggernaut: 0,
  tesla: 0,
  barricade: 0,
  watchtower: 0,
  barracks: 0,
  soldier: 0,
  guard: 0,
  sapper: 0,
  gunner: 0,
  marksman: 0,
  raptor: 0,
  trike: 0,
  rex: 0,
  hero: 0,
};

/** Deck hotkeys go by card position, left to right along the keyboard's number row. */
const DECK_KEYS = ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'o', 'p', '[', ']', '\\'];

/** The squad cards in the order the HUD shows them: melee, ranged, structures. */
function deckInDisplayOrder(
  deck: SurvivorType[],
  unitLevels: Partial<Record<SurvivorType, number>>,
  commanderLevel: number
): SurvivorType[] {
  const active = deck.filter((t) => commanderLevel >= SURVIVOR_CONFIGS[t].unlockLevel);
  const sorted = sortUnitsByRoleAndDamage(active.length > 0 ? active : ['redneck'], unitLevels);
  const role = (t: SurvivorType) => (SURVIVOR_CONFIGS[t].isSupport ? 2 : SURVIVOR_CONFIGS[t].isRanged ? 1 : 0);
  return [0, 1, 2].flatMap((r) => sorted.filter((t) => role(t) === r));
}

export const BattleArena: React.FC<BattleArenaProps> = ({
  mission,
  ultra = false,
  fortress = false,
  siege = false,
  thirdPerson = false,
  progress,
  isPortrait = false,
  onVictory,
  onRetreat,
  onFortressEnd,
  onLevelUpCommander,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  /** Third person: the decals changed since they were last handed to the ground renderer. */
  const decalDirtyRef = useRef(true);
  /** Third person: WebGL renderer of the ground (created on the first frame). */
  const tpsGroundRef = useRef<TpsGround | null>(null);
  /** THIRD PERSON: which way each unit is turned (from how it walks), and the view it is drawn in. */
  const tpHeadRef = useRef(
    new Map<string, { px: number; py: number; hx: number; hz: number; band: number; f: 1 | -1 }>()
  );
  const bannerTimeoutRef = useRef<number | null>(null);

  // ---------------------------------------------------------------------------------
  // BATTLEFIELD GEOMETRY of this battle. With `siege` the bus is parked in the middle of a larger
  // map of open country that the camera shows from further away; otherwise it is the usual highway.
  // ---------------------------------------------------------------------------------
  const field: FieldGeom = siege ? SIEGE_FIELD : NORMAL_FIELD;
  const WORLD_WIDTH = field.w;
  const WORLD_HEIGHT = field.h;
  const ROAD_Y_MIN = field.yMin;
  const ROAD_Y_MAX = field.yMax;
  // FORTRESS is a long defence built all around: the camera pulls back further to watch it
  // (third person draws its own perspective view: no 2D zoom)
  const ZOOM = thirdPerson ? 1 : field.zoom * (fortress ? FORTRESS.zoomOut : 1);
  /** World px that fit on screen at this zoom. */
  const VIEW_W = LOGICAL_WIDTH / ZOOM;
  const VIEW_H = LOGICAL_HEIGHT / ZOOM;
  /** Touch tolerance grows as the camera zooms out, so taps stay as easy as on the highway. */
  const TAP = 1 / ZOOM;
  const clampCam = (x: number) => Math.max(0, Math.min(WORLD_WIDTH - VIEW_W, x));
  const clampCamY = (y: number) => Math.max(0, Math.min(WORLD_HEIGHT - VIEW_H, y));
  /** World offset from the top of the view where the camera keeps the hero. */
  const CAM_FOCUS_Y = 190 / ZOOM;
  /** Minimap (screen space, logical px): a thin strip of the highway, or the whole 2D arena. */
  const MINIMAP = siege ? { x: 206, y: 4, w: 84, h: 42 } : { x: 205, y: 6, w: 132, h: 12 };
  /** Decals (blood, craters, brass) are baked at this resolution. */
  const DECAL_SCALE = siege ? 1.25 : 2;
  /** Where the bus is parked: the left end of the highway, or the middle of the SIEGE arena. */
  const BUS_X = siege ? Math.round(WORLD_WIDTH / 2 - 78) : -2;
  const BUS_Y = siege ? Math.round((ROAD_Y_MIN + ROAD_Y_MAX) / 2 - 37) : 66;
  const BUS_CX = BUS_X + 78;
  const BUS_CY = BUS_Y + 37;
  /** SIEGE: ground footprint of the bus — nobody walks through it and zombies bite its edges. */
  const BUS_RECT = { x0: BUS_X - 6, x1: BUS_X + 160, y0: BUS_Y - 4, y1: BUS_Y + 78 };
  const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  /** Closest point of the bus footprint to (x, y) and how far it is. */
  const busGap = (x: number, y: number) => {
    const px = clampN(x, BUS_RECT.x0, BUS_RECT.x1);
    const py = clampN(y, BUS_RECT.y0, BUS_RECT.y1);
    return { px, py, d: Math.hypot(x - px, y - py) };
  };
  /**
   * Where a zombie is for whoever stands at (px, py): its nearest point. Everyone is a point,
   * except the Infested Bus, which is as big as a bus.
   */
  const bodyPt = (z: InternalUnit, px: number, py: number) =>
    z.vehicle
      ? {
          x: clampN(px, z.x - INFESTED_BUS.hw, z.x + INFESTED_BUS.hw),
          y: clampN(py, z.y - INFESTED_BUS.up, z.y + INFESTED_BUS.down),
        }
      : { x: z.x, y: z.y };
  /** How far a zombie is from the convoy bus (gap between their footprints for the Infested Bus). */
  const gapToBus = (z: InternalUnit) => {
    const p = bodyPt(z, BUS_CX, BUS_CY);
    return busGap(p.x, p.y).d;
  };
  /** THIRD PERSON: the camera of this frame (it orbits the point that follows the hero). */
  const tpsCam = (): TpsCam => {
    const sim = simRef.current;
    return makeTpsCam(sim.tpFocusX, sim.tpFocusY, sim.tpYaw, sim.tpElev, DEPTH_W, TPS_CROSS.x, TPS_CROSS.y);
  };
  /**
   * THIRD PERSON: where an armed structure stands — just in front of the hero, the way the camera
   * looks (it moves as the hero walks and the camera turns). Watchtowers come as a pair side by side.
   */
  const tpsPlaceSpots = (type: SurvivorType): { x: number; y: number }[] => {
    const sim = simRef.current;
    const hero = sim.units.find((h) => h.isHero && h.hp > 0);
    const ox = hero ? hero.x : sim.tpFocusX;
    const oy = hero ? hero.y : sim.tpFocusY;
    const fx = Math.cos(sim.tpYaw);
    const fz = Math.sin(sim.tpYaw);
    const ahead = SURVIVOR_CONFIGS[type].isBarrier ? TPS_PLACE.wall : TPS_PLACE.ahead;
    const cx = ox + fx * ahead;
    const cy = oy + (fz * ahead) / DEPTH_W;
    if (!SURVIVOR_CONFIGS[type].isTower) return [{ x: cx, y: cy }];
    return [-TOWER_PAIR_OFFSET, TOWER_PAIR_OFFSET].map((off) => ({
      x: cx - fz * off,
      y: cy + (fx * off) / DEPTH_W,
    }));
  };
  /** SIEGE: (x, y) moved to the nearest edge of the bus footprint if it is inside it. */
  const outOfBus = (x: number, y: number, margin = 0, marginY = margin) => {
    if (!siege) return { x, y };
    const x0 = BUS_RECT.x0 - margin;
    const x1 = BUS_RECT.x1 + margin;
    const y0 = BUS_RECT.y0 - marginY;
    const y1 = BUS_RECT.y1 + marginY;
    if (x <= x0 || x >= x1 || y <= y0 || y >= y1) return { x, y };
    const dl = x - x0;
    const dr = x1 - x;
    const du = y - y0;
    const dd = y1 - y;
    const m = Math.min(dl, dr, du, dd);
    if (m === dl) return { x: x0, y };
    if (m === dr) return { x: x1, y };
    if (m === du) return { x, y: y0 };
    return { x, y: y1 };
  };
  /** Does the straight walk from A to B cut through the bus? */
  const busBlocks = (ax: number, ay: number, bx: number, by: number) => {
    for (let k = 1; k < 16; k++) {
      const t = k / 16;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      if (px > BUS_RECT.x0 + 1 && px < BUS_RECT.x1 - 1 && py > BUS_RECT.y0 + 1 && py < BUS_RECT.y1 - 1) {
        return true;
      }
    }
    return false;
  };
  /**
   * SIEGE: next point to walk to in order to reach (tx, ty) without crossing the bus —
   * a corner of its footprint to go round, or null when the way is clear (always null on the highway).
   */
  const routeAroundBus = (x: number, y: number, tx: number, ty: number): { x: number; y: number } | null => {
    if (!siege || !busBlocks(x, y, tx, ty)) return null;
    const m = 10;
    const corners = [
      { x: BUS_RECT.x0 - m, y: BUS_RECT.y0 - m },
      { x: BUS_RECT.x1 + m, y: BUS_RECT.y0 - m },
      { x: BUS_RECT.x0 - m, y: BUS_RECT.y1 + m },
      { x: BUS_RECT.x1 + m, y: BUS_RECT.y1 + m },
    ];
    let best: { x: number; y: number } | null = null;
    let bestCost = Infinity;
    for (const c of corners) {
      if (busBlocks(x, y, c.x, c.y)) continue;
      const cost =
        Math.hypot(c.x - x, c.y - y) +
        Math.hypot(tx - c.x, ty - c.y) +
        (busBlocks(c.x, c.y, tx, ty) ? 1000 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
    }
    return best;
  };
  /** Which way is "away from the bus" for knockbacks: always east on the highway. */
  const awayFromBus = (x: number) => (!siege || x >= BUS_CX ? 1 : -1);
  /** Where the hero steps out of the bus. */
  const HERO_SPAWN = siege
    ? { x: BUS_RECT.x1 + 24, y: BUS_CY + 12 }
    : { x: BUS_X + 130, y: (ROAD_Y_MIN + ROAD_Y_MAX) / 2 };
  /** Where a placeable unit (turret, Tesla coil, wall, tower) may be installed. */
  const clampPlacement = (x: number, y: number) => {
    if (!siege) {
      return {
        x: clampN(x, BUS_X + 150, WORLD_WIDTH - 146),
        y: clampN(y, ROAD_Y_MIN + 10, ROAD_Y_MAX - 6),
      };
    }
    return outOfBus(clampN(x, 40, WORLD_WIDTH - 40), clampN(y, ROAD_Y_MIN + 14, ROAD_Y_MAX - 6), 16);
  };
  /** SIEGE: a sandbag wall centred on (x, y), moved clear of the bus along its whole length. */
  const wallSpot = (x: number, y: number, flat: boolean) =>
    flat ? outOfBus(x, y, WALL.halfLong, WALL.gap) : outOfBus(x, y, WALL.gap, WALL.halfDeep);
  /** Sandbag walls standing now: the middle of each and which way it was laid. */
  const standingWalls = () => {
    const groups = new Map<string, { sx: number; sy: number; n: number; y0: number; y1: number }>();
    for (const o of simRef.current.obstacles) {
      if (o.type !== 'sandbags' || o.hp <= 0) continue;
      const key = o.groupId ?? o.id;
      const g = groups.get(key) ?? { sx: 0, sy: 0, n: 0, y0: Infinity, y1: -Infinity };
      g.sx += o.x;
      g.sy += o.y;
      g.n += 1;
      g.y0 = Math.min(g.y0, o.y);
      g.y1 = Math.max(g.y1, o.y);
      groups.set(key, g);
    }
    return [...groups.values()].map((g) => ({ x: g.sx / g.n, y: g.sy / g.n, flat: g.y1 - g.y0 < 4 }));
  };
  /**
   * The standing wall that a wall put at (x, y) would carry on from: one laid sideways at about
   * the same height and beside it, or one laid in depth at about the same x and above or below it.
   */
  const wallToCarryOn = (x: number, y: number) => {
    let best: { x: number; y: number; flat: boolean } | null = null;
    let bestD = Infinity;
    for (const w of standingWalls()) {
      const d = w.flat
        ? Math.abs(w.y - y) <= WALL.lineUp && Math.abs(w.x - x) <= WALL.nextLong
          ? Math.abs(w.x - x)
          : Infinity
        : Math.abs(w.x - x) <= WALL.lineUp && Math.abs(w.y - y) <= WALL.nextDeep
          ? Math.abs(w.y - y)
          : Infinity;
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  };
  /**
   * SIEGE: where a sandbag wall goes for a tap at (x, y) and which way it is laid — sideways
   * (`flat`) to shield the bus from the north or the south, in depth to shield its ends. `turn`
   * is the player's choice; on 'auto':
   *  - next to a standing wall, in line with it → the same way, lined up with it, so a row of
   *    walls carries on round the corner of the bus instead of turning by itself;
   *  - otherwise by the side of the bus: above or below it → sideways, level with it → in depth,
   *    on the bus → like its nearest edge, off a corner → whichever way the tap is further out
   *    (with `prevFlat`, what the outline under the finger showed is kept near the diagonal, so
   *    it does not flicker while it is being placed).
   * The wall is then kept clear of the bus along its whole length, whatever its direction.
   */
  const placeWall = (x: number, y: number, turn: WallTurn, prevFlat?: boolean) => {
    if (!siege) return { ...clampPlacement(x, y), flat: false };
    let cx = clampN(x, 40, WORLD_WIDTH - 40);
    let cy = clampN(y, ROAD_Y_MIN + 14, ROAD_Y_MAX - 6);
    let flat: boolean;
    const line = turn === 'auto' ? wallToCarryOn(cx, cy) : null;
    if (turn !== 'auto') {
      flat = turn === 'flat';
    } else if (line) {
      flat = line.flat;
    } else if (thirdPerson) {
      // THIRD PERSON: laid across the way the camera looks (it shields what is in front)
      const yaw = simRef.current.tpYaw;
      flat = Math.abs(Math.sin(yaw)) >= Math.abs(Math.cos(yaw));
    } else {
      const ex = Math.abs(cx - BUS_CX) - (BUS_RECT.x1 - BUS_RECT.x0) / 2;
      const ey = Math.abs(cy - BUS_CY) - (BUS_RECT.y1 - BUS_RECT.y0) / 2;
      flat =
        ex > 0 && ey > 0 && prevFlat !== undefined && Math.abs(ey - ex) < WALL.keepTurn ? prevFlat : ey > ex;
    }
    // Lined up with the wall it carries on from (either way, when turned by hand too)
    const along = line ?? wallToCarryOn(cx, cy);
    if (along && along.flat === flat) {
      if (flat) cy = along.y;
      else cx = along.x;
    }
    return { ...wallSpot(cx, cy, flat), flat };
  };
  /** SIEGE: the defenders hold a ring around the bus, split in sectors. */
  const GUARD_SECTORS = 8;
  const guardSector = (x: number, y: number) => {
    const a = Math.atan2((y - BUS_CY) / 0.62, x - BUS_CX);
    return (
      ((Math.round((a / (Math.PI * 2)) * GUARD_SECTORS) % GUARD_SECTORS) + GUARD_SECTORS) % GUARD_SECTORS
    );
  };
  /** How many sectors apart two sides of the bus are (0..4). */
  const sideSteps = (a: number, b: number) => {
    const d = Math.abs(a - b) % GUARD_SECTORS;
    return Math.min(d, GUARD_SECTORS - d);
  };
  /** Does this survivor count as a defender of the side it holds? (walkers that fight) */
  const coversSide = (o: InternalUnit) =>
    o.team === 'survivor' &&
    o.guardSec !== undefined &&
    !o.isStationary &&
    !o.isPlayerControlled &&
    !o.inTowerId &&
    !o.towerTargetId &&
    !SURVIVOR_CONFIGS[o.subType as SurvivorType]?.isSupport;
  /**
   * SIEGE: what is coming from each side of the bus (on the ground / in the air) and how many
   * defenders already cover it. Also notes on every zombie the side it is on.
   */
  type SiegeSides = { ground: number[]; air: number[]; cover: number[] };
  const readSiegeSides = (): SiegeSides => {
    const sides: SiegeSides = {
      ground: new Array<number>(GUARD_SECTORS).fill(0),
      air: new Array<number>(GUARD_SECTORS).fill(0),
      cover: new Array<number>(GUARD_SECTORS).fill(0),
    };
    for (const o of simRef.current.units) {
      if (o.hp <= 0 || o.state === 'corpse' || o.state === 'dying') continue;
      if (o.team === 'zombie') {
        const s = guardSector(o.x, o.y);
        o.side = s;
        o.busD = Math.hypot(o.x - BUS_CX, (o.y - BUS_CY) * DEPTH_W);
        const w =
          gapToBus(o) <= 60
            ? SIEGE_SIDES.biting
            : Math.hypot(o.x - BUS_CX, (o.y - BUS_CY) / 0.62) < SIEGE_SIDES.nearDist
              ? SIEGE_SIDES.near
              : SIEGE_SIDES.far;
        const tough = Math.min(3, Math.max(1, Math.sqrt(o.maxHp / 60)));
        (o.isFlying ? sides.air : sides.ground)[s] += w * tough;
      } else if (coversSide(o)) {
        sides.cover[o.guardSec as number] += 1;
      }
    }
    return sides;
  };
  /**
   * SIEGE: the side a defender should cover — the one with most threat per defender already on
   * it (`sides.cover` must not count this defender). It keeps its own side (`own`) unless another
   * one is clearly worse off, and among those the nearer ones win.
   */
  const pickSide = (sides: SiegeSides, ranged: boolean, own?: number): number => {
    let best = own ?? 0;
    let bestV = -Infinity;
    for (let s = 0; s < GUARD_SECTORS; s++) {
      // Square root: a big pack gets more defenders, but never all of them while others come
      const threat = Math.sqrt(sides.ground[s] + (ranged ? sides.air[s] : 0)) + SIEGE_SIDES.quiet;
      let v = threat / (2 * sides.cover[s] + 1);
      if (own === undefined) v *= 1 + Math.random() * 0.1;
      else if (s === own) v *= SIEGE_SIDES.stay;
      else v *= 1 - 0.04 * sideSteps(s, own);
      if (v > bestV) {
        bestV = v;
        best = s;
      }
    }
    return best;
  };
  /** SIEGE: a post on the ring around the bus, on the given side of it. */
  const guardPostIn = (sector: number, ranged: boolean): { x: number; y: number } => {
    const ang = (sector / GUARD_SECTORS) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
    const r = ranged ? 150 + Math.random() * 40 : 205 + Math.random() * 40;
    return outOfBus(
      clampN(BUS_CX + Math.cos(ang) * r, 30, WORLD_WIDTH - 30),
      clampN(BUS_CY + Math.sin(ang) * r * 0.62, ROAD_Y_MIN + 10, ROAD_Y_MAX - 8),
      22
    );
  };
  /**
   * SIEGE: where the rim of the map is in a given direction from the bus (a random one by
   * default) — the infected can walk in from anywhere around it.
   */
  type EdgePoint = { side: number; x: number; y: number };
  const siegeEdgePoint = (ang = Math.random() * Math.PI * 2): EdgePoint => {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const tx =
      dx > 1e-6 ? (WORLD_WIDTH + 14 - BUS_CX) / dx : dx < -1e-6 ? (-14 - BUS_CX) / dx : Infinity;
    const ty =
      dy > 1e-6
        ? (ROAD_Y_MAX + 60 - BUS_CY) / dy
        : dy < -1e-6
        ? (ROAD_Y_MIN - 4 - BUS_CY) / dy
        : Infinity;
    const t = Math.min(tx, ty);
    // side: 0 left, 1 right, 2 top, 3 bottom
    return { side: tx <= ty ? (dx > 0 ? 1 : 0) : dy > 0 ? 3 : 2, x: BUS_CX + dx * t, y: BUS_CY + dy * t };
  };
  /** Another spawn point close to `o` on the same side (the rest of a pack). */
  const nearEdgePoint = (o: EdgePoint, k: number) => {
    const j = (Math.random() - 0.5) * 70 + (k % 2 === 0 ? 1 : -1) * k * 16;
    return o.side < 2
      ? {
          x: o.x + (o.side === 0 ? -1 : 1) * Math.random() * 20,
          y: clampN(o.y + j, ROAD_Y_MIN + 6, ROAD_Y_MAX - 6),
        }
      : {
          x: clampN(o.x + j * 1.4, 20, WORLD_WIDTH - 20),
          y: o.y + (o.side === 2 ? -1 : 1) * Math.random() * 10,
        };
  };

  // Live Bridge Ref: decouples 60 FPS simulation from React parent re-renders!
  const liveBridgeRef = useRef({
    progress,
    onVictory,
    onRetreat,
    onLevelUpCommander,
  });
  useEffect(() => {
    liveBridgeRef.current = {
      progress,
      onVictory,
      onRetreat,
      onLevelUpCommander,
    };
  }, [progress, onVictory, onRetreat, onLevelUpCommander]);

  // HUD Reactive State — Tactical Sweet Spot: 28 Courage (+2.20/s) & 8 Rage (+reactive comeback)
  const [courage, setCourage] = useState<number>(28);
  const [rage, setRage] = useState<number>(8);
  const [commanderLevel, setCommanderLevel] = useState<number>(progress.busLevel || 1);
  const [commanderXp, setCommanderXp] = useState<number>(progress.commanderXp || 0);
  const [levelUpBanner, setLevelUpBanner] = useState<{
    level: number;
    unitType?: SurvivorType;
    unitName?: string;
    roleTitle?: string;
  } | null>(null);
  const maxBusHp = Math.round((200 + progress.busHpBonus) * (siege ? SIEGE.busHpMultiplier : 1));
  const [busHp, setBusHp] = useState<number>(maxBusHp);
  // ULTRA mode reinforces the enemy barricade too
  const missionBarricadeHp = Math.round(mission.barricadeHp * (ultra ? ULTRA.barricadeHp : 1));
  const [barricadeHp, setBarricadeHp] = useState<number>(0);
  const [enemiesLeft, setEnemiesLeft] = useState<number>(
    getMissionEnemyCount(mission, ultra) + getMissionHordeCount(mission, ultra)
  );
  const [unitCooldowns, setUnitCooldowns] =
    useState<Record<SurvivorType, number>>(INITIAL_UNIT_COOLDOWNS);
  const [itemCooldowns, setItemCooldowns] = useState<Record<TacticalItemType, number>>({
    blue_barrel: 0,
    red_barrel: 0,
    medkit: 0,
  });
  const [furyBuffCount, setFuryBuffCount] = useState<number>(1);
  const [timeRemaining, setTimeRemaining] = useState<number>(
    fortress ? FORTRESS.firstHordeDelay : 150
  );
  // FORTRESS: horde on its way, hordes already resisted, kills, and the cash-out prompt
  const [fortressHud, setFortressHud] = useState<{ horde: number; resisted: number; kills: number }>({
    horde: 0,
    resisted: 0,
    kills: 0,
  });
  const [fortressExit, setFortressExit] = useState<boolean>(false);
  const [hordeTriggered, setHordeTriggered] = useState<boolean>(false);
  const [callHordeCd, setCallHordeCd] = useState<number>(0);
  const [rushWarningState, setRushWarningState] = useState<{
    active: boolean;
    yPct: number;
    /** SIEGE only: the pack can come from any side, so the warning also has a screen X. */
    xPct: number | null;
    side: number;
  }>({
    active: false,
    yPct: 65,
    xPct: null,
    side: 1,
  });
  const [paused, setPaused] = useState<boolean>(false);
  const pausedRef = useRef<boolean>(false);
  const [draggingItem, setDraggingItem] = useState<TacticalItemType | null>(null);
  // Turret / Tesla Coil chosen from the deck, waiting for the player to tap where to install it
  const [placingUnit, setPlacingUnit] = useState<SurvivorType | null>(null);
  const [wallTurn, setWallTurn] = useState<WallTurn>('auto');
  // HERO: weapon in hand, ammo HUD, respawn countdown, weapon menu & controls hint
  const [heroWeapon, setHeroWeaponState] = useState<HeroWeaponType>(loadHeroWeapon);
  const [heroAmmoHud, setHeroAmmoHud] = useState<{ ammo: number; mag: number; reloading: boolean }>({
    ammo: 0,
    mag: 0,
    reloading: false,
  });
  const [heroRespawnIn, setHeroRespawnIn] = useState<number>(0);
  const [weaponMenu, setWeaponMenu] = useState<HeroWeaponCategory | null>(null);
  // THIRD PERSON: the game holds the mouse (pointer lock) — it turns the camera and stays inside
  const [tpLocked, setTpLocked] = useState(false);
  // (the browser refused to hold it: the free mouse turns the camera as before)
  const tpLockFailedRef = useRef(false);
  const tpsUseLock = () => TPS_CAN_LOCK && !tpLockFailedRef.current;
  // BARRACKS panel: open on the Barracks the player tapped (what it trains, on / off)
  const [barracksMenu, setBarracksMenu] = useState<null | {
    id: string;
    produces: SurvivorType;
    on: boolean;
    level: number;
    /** Its troops alive right now, and what the Barracks is doing (shown in the panel). */
    squad: number;
    state: 'on' | 'off' | 'wait' | 'full';
  }>(null);
  const barracksMenuRef = useRef<string | null>(null);
  const [showControlsHint, setShowControlsHint] = useState<boolean>(true);
  const lastWeaponByCat = useRef<Record<HeroWeaponCategory, HeroWeaponType>>({
    melee: HERO_WEAPONS[loadHeroWeapon()].category === 'melee' ? loadHeroWeapon() : 'sword',
    ranged: HERO_WEAPONS[loadHeroWeapon()].category === 'ranged' ? loadHeroWeapon() : 'pistol',
    thrown: HERO_WEAPONS[loadHeroWeapon()].category === 'thrown' ? loadHeroWeapon() : 'grenade',
  });
  const [battleResult, setBattleResult] = useState<'none' | 'victory' | 'defeat'>('none');
  const [starsEarned, setStarsEarned] = useState<number>(3);
  const [zombiesKilledCount, setZombiesKilledCount] = useState<number>(0);
  const [showDpad, setShowDpad] = useState<boolean>(false);

  const campaignTier = mission.campaignTier || mission.id;
  const initialSector =
    campaignTier <= 3 ? 1 : campaignTier <= 6 ? 2 : campaignTier <= 9 ? 3 : 4;

  // Mutable Simulation Ref
  const simRef = useRef({
    time: 0,
    courage: 28,
    rage: 8,
    commanderLevel: progress.busLevel || 1,
    commanderXp: progress.commanderXp || 0,
    levelShockwaveTimer: 0,
    barricadeHalfXpAwarded: false,
    busHp: maxBusHp,
    maxBusHp,
    busDamagedEver: false,
    busX: BUS_X,
    busY: BUS_Y, // Highway: parked at the top of the road. SIEGE: in the middle of the arena
    doorOpenTimer: 0,
    // The enemy barricade is gone: barricadeX is just the invisible spawn line on the right
    barricadeHp: 0,
    maxBarricadeHp: 1,
    // Zombies this mission still has to send (victory = budget spent + every zombie dead)
    enemiesToSpawn: fortress ? Infinity : getMissionEnemyCount(mission, ultra),
    // FINAL HORDE: a huge last wave that closes every mission
    hordeToSpawn: fortress ? 0 : getMissionHordeCount(mission, ultra),
    // CALL THE HORDE: extra zombies the player asked for, still to walk in, and the button's rest
    calledToSpawn: 0,
    calledBurstTimer: 0,
    callHordeCd: 0,
    // FORTRESS: hordes launched so far, hordes resisted, and whether the last one is still being fought
    fortressHorde: 0,
    fortressResisted: 0,
    fortressHordePending: false,
    /** Campaign: the mission's Infested Bus has already been sent. */
    infestedBusSent: false,
    hordeBurstTimer: 0,
    barricadeX: WORLD_WIDTH - 106,
    barricadeShake: 0,
    barricadeThresholdIdx: 0,
    rushPackTimer: initialSector === 1 ? 36 : initialSector === 2 ? 32 : initialSector === 3 ? 28 : 24,
    rushWarningTimer: 0,
    rushWarningY: (ROAD_Y_MIN + ROAD_Y_MAX) / 2,
    // SIEGE: the rush pack can break in from any side
    rushWarningX: WORLD_WIDTH,
    rushSide: 1,
    waveCount: 0,
    emptyRoadTimer: 0,
    medkitTickTimer: 0,
    billShotTimer: 1.6,
    billFiringVisual: 0,
    /** THIRD PERSON: where Bill last fired (his rifle points there). */
    billAimAt: null as null | { x: number; y: number },
    billBarrageActiveTimer: 0,
    unitCooldowns: { ...INITIAL_UNIT_COOLDOWNS } as Record<SurvivorType, number>,
    itemCooldowns: {
      blue_barrel: 0,
      red_barrel: 0,
      medkit: 0,
    } as Record<TacticalItemType, number>,
    units: [] as InternalUnit[],
    obstacles: [] as RenderObstacle[],
    pickups: [] as RenderPickup[],
    crows: [
      { x: BUS_X + 312, y: BUS_Y + 146, z: 0, vx: 0, vy: 0, vz: 0, flying: false, animOffset: 0 },
      { x: BUS_X + 392, y: BUS_Y + 172, z: 0, vx: 0, vy: 0, vz: 0, flying: false, animOffset: 1.7 },
    ] as RenderCrow[],
    particles: [] as RenderParticle[],
    tracers: [] as RenderTracer[],
    shells: [] as RenderShell[],
    floatingTexts: [] as RenderFloatingText[],
    fireZones: [] as RenderFireZone[],
    keysPressed: new Set<string>(),
    selectedUnitId: null as string | null,
    // SELL (2 steps): the tapped fixed structure showing its sell tag, and the tap being tracked
    sellTarget: null as null | (SellRef & { timer: number }),
    structTap: null as null | (SellRef & { pointerId: number; at: number; sx: number; sy: number }),
    mouseLogical: { x: 360, y: 228, insideRoad: false },
    draggingItem: null as TacticalItemType | null,
    placingUnit: null as SurvivorType | null,
    /** SIEGE: which way the player wants the next sandbag wall ('auto' = by its side of the bus). */
    wallTurn: 'auto' as WallTurn,
    /** SIEGE: which way the outline of the wall being placed was last shown (it is built that way). */
    wallShownFlat: undefined as boolean | undefined,
    /** Pointer that is pressing the battlefield to choose where the armed structure goes. */
    placePointer: null as number | null,
    lightningArcs: [] as RenderLightningArc[],
    acidBlobs: [] as AcidBlob[],
    acidPools: [] as (RenderAcidPool & { dps: number })[],
    // Scrolling camera over the larger battlefield (horizontal + vertical)
    camX: siege ? clampCam(BUS_CX - VIEW_W / 2) : 0,
    camY: clampCamY((ROAD_Y_MIN + ROAD_Y_MAX) / 2 - CAM_FOCUS_Y),
    camManualTimer: 0,
    /** THIRD PERSON: camera heading (0 = east, −π/2 = north), orbit height, the point it follows
     *  (eases toward the hero), the zombie the hero's automatic sight is on, a finger turning the
     *  camera, and when the mouse was last let go (so that Esc does not also pause). */
    tpYaw: -Math.PI / 2,
    tpElev: TPS.elev as number,
    /** THIRD PERSON: where the hero's gun tip was drawn last (screen point and its camera depth). */
    tpMuzzle: null as null | { sx: number; sy: number; zc: number; t: number },
    tpFocusX: siege ? BUS_RECT.x1 + 24 : 0,
    tpFocusY: siege ? BUS_CY + 12 : 0,
    tpTargetId: null as string | null,
    tpDrag: null as null | {
      pointerId: number;
      lx: number;
      ly: number;
      moved: number;
      at: number;
      sx: number;
      sy: number;
      /** The finger rested still long enough: it is holding the trigger (and still turns the camera). */
      firing?: boolean;
    },
    tpUnlockedAt: 0,
    /** THIRD PERSON: last screen point of a free mouse / finger over the battlefield. */
    tpPointer: null as null | { sx: number; sy: number },
    minimapPointer: null as number | null,
    // HERO (fully manual): joystick, fire pointers, weapon state & projectiles
    heroJoy: { active: false, pointerId: -1, ox: 0, oy: 0, dx: 0, dy: 0 },
    // SIEGE: a press on the joystick zone that is not yet a drag (move) nor a tap / hold (shoot)
    heroJoyPending: null as null | { pointerId: number; at: number; sx: number; sy: number; x: number; y: number },
    // Right-half pointers → press start time (hold = fire, quick tap = reload)
    heroFirePointers: new Map<number, number>(),
    heroTapAttack: false,
    // After a reload starts, firing needs a fresh press (no auto-fire when it finishes)
    heroFireLock: false,
    heroReloadStage: 0,
    // Keeps the hero facing / aiming at the last target briefly after each shot
    heroAimTimer: 0,
    // Where the fire finger is touching (world x, screen y): the hero shoots toward it
    heroAimPoint: null as null | { x: number; y: number },
    heroDryFireCd: 0,
    heroWeapon: loadHeroWeapon() as HeroWeaponType,
    heroAmmo: Object.fromEntries(
      (Object.keys(HERO_WEAPONS) as HeroWeaponType[]).map((w) => [w, HERO_WEAPONS[w].magSize])
    ) as Record<HeroWeaponType, number>,
    heroReload: 0,
    heroCd: 0,
    heroMoving: false,
    heroRespawnTimer: 0,
    heroShots: [] as HeroShot[],
    waveTimer: initialSector === 1 ? 5.2 : initialSector === 2 ? 4.5 : 3.8,
    skeletonTimer: mission.skeletonAmbush ? 14.0 : 9999,
    timeRemaining: fortress ? FORTRESS.firstHordeDelay : 150,
    hordeTriggered: false,
    screenShake: 0,
    hitStopTimer: 0,
    phase: 'combat' as 'combat' | 'bus_ramming' | 'victory' | 'defeat',
    zombiesKilled: 0,
  });

  const pauseBattle = useCallback(() => {
    if (simRef.current.phase === 'victory' || simRef.current.phase === 'defeat') return;
    pausedRef.current = true;
    simRef.current.hitStopTimer = 0;
    simRef.current.keysPressed.clear();
    setPaused(true);
    soundFX.suspendForBackground();
  }, []);

  const resumeBattle = useCallback(() => {
    pausedRef.current = false;
    simRef.current.hitStopTimer = 0;
    setPaused(false);
    soundFX.resumeFromBackground();
    soundFX.unlockAudio();
  }, []);

  const syncFortressHud = () => {
    const sim = simRef.current;
    setFortressHud({ horde: sim.fortressHorde, resisted: sim.fortressResisted, kills: sim.zombiesKilled });
  };

  /** FORTRESS: leaving is the only way to end the run. Freeze the fight and offer to cash out. */
  const requestFortressExit = () => {
    if (simRef.current.phase !== 'combat') return;
    pauseBattle();
    syncFortressHud();
    setFortressExit(true);
  };

  // Resuming the fight (button or Esc) always closes the cash-out prompt
  useEffect(() => {
    if (!paused && fortressExit) setFortressExit(false);
  }, [paused, fortressExit]);

  // Automatically pause the battle & audio if the user leaves the app, switches tabs, or locks screen
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' || document.hidden) {
        pauseBattle();
      }
    };
    const handleWindowBlur = () => {
      pauseBattle();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('freeze', handleWindowBlur);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('pagehide', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('freeze', handleWindowBlur);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('pagehide', handleWindowBlur);
    };
  }, [pauseBattle]);

  useEffect(() => {
    if (isPortrait) {
      pauseBattle();
    }
  }, [isPortrait, pauseBattle]);

  useEffect(() => {
    return () => {
      if (bannerTimeoutRef.current !== null) {
        window.clearTimeout(bannerTimeoutRef.current);
      }
    };
  }, []);

  // Smooth HD organic blood & blast crater decal stamper (2x physical buffer)
  const stampBloodDecal = useCallback((x: number, y: number, radius = 8, color = '#991b1b') => {
    decalDirtyRef.current = true;
    const dctx = decalCanvasRef.current?.getContext('2d');
    if (!dctx) return;
    const ry = Math.max(ROAD_Y_MIN - 4, Math.min(ROAD_Y_MAX + 6, y));
    const isCrater = color === '#27272a';

    dctx.save();
    dctx.fillStyle = isCrater ? 'rgba(18, 16, 15, 0.72)' : 'rgba(127, 29, 29, 0.72)';
    dctx.beginPath();
    dctx.ellipse(x, ry, radius * 1.1, radius * 0.44, 0, 0, Math.PI * 2);
    dctx.fill();

    dctx.fillStyle = isCrater ? 'rgba(9, 9, 11, 0.85)' : color;
    dctx.beginPath();
    dctx.ellipse(x, ry, radius * 0.72, radius * 0.3, 0.15, 0, Math.PI * 2);
    dctx.fill();
    dctx.restore();
  }, []);

  const stampShellDecal = useCallback((x: number, y: number, color: string, w: number, h: number) => {
    decalDirtyRef.current = true;
    const dctx = decalCanvasRef.current?.getContext('2d');
    if (!dctx) return;
    const ry = Math.max(ROAD_Y_MIN - 2, Math.min(ROAD_Y_MAX + 4, y));
    dctx.fillStyle = 'rgba(15, 15, 18, 0.65)';
    dctx.fillRect(x - 0.5, ry + 0.5, w + 0.8, h + 0.4);
    dctx.fillStyle = color;
    dctx.fillRect(x, ry, w, h);
  }, []);

  const initDecalCanvas = useCallback(() => {
    if (!decalCanvasRef.current) {
      decalCanvasRef.current = document.createElement('canvas');
      decalCanvasRef.current.width = Math.round(WORLD_WIDTH * DECAL_SCALE);
      decalCanvasRef.current.height = Math.round(WORLD_HEIGHT * DECAL_SCALE);
    }
    const dctx = decalCanvasRef.current.getContext('2d');
    if (!dctx) return;
    dctx.setTransform(DECAL_SCALE, 0, 0, DECAL_SCALE, 0, 0);
    dctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }, []);

  const addFloatingText = useCallback(
    (
      text: string,
      x: number,
      y: number,
      z: number,
      color: string,
      isComic = false,
      subText?: string
    ) => {
      simRef.current.floatingTexts.push({
        id: `${Math.random()}`,
        text,
        subText,
        x,
        y,
        z,
        color,
        scale: isComic ? 1.35 : 1,
        life: isComic ? 0.9 : 0.7,
        maxLife: isComic ? 0.9 : 0.7,
        isComic,
      });
    },
    []
  );

  // Live Combat XP & Commander Level-Up Handler (100% non-destructive to existing units!)
  const awardCommanderXp = useCallback(
    (xpGain: number) => {
      const sim = simRef.current;
      if (sim.commanderLevel >= MAX_COMMANDER_LEVEL) {
        sim.commanderXp = getXpForNextLevel(MAX_COMMANDER_LEVEL);
        return;
      }

      sim.commanderXp += xpGain;
      let leveledUp = false;

      while (
        sim.commanderLevel < MAX_COMMANDER_LEVEL &&
        sim.commanderXp >= getXpForNextLevel(sim.commanderLevel)
      ) {
        sim.commanderXp -= getXpForNextLevel(sim.commanderLevel);
        sim.commanderLevel += 1;
        leveledUp = true;

        soundFX.playCouragePickup();
        sim.levelShockwaveTimer = 1.15;
        sim.screenShake = Math.max(sim.screenShake, 5);

        // Morale Boost: Heal ALL living allied survivors +15% HP & bestow golden aura!
        for (let idx = 0; idx < sim.units.length; idx++) {
          const ally = sim.units[idx];
          if (
            ally.team === 'survivor' &&
            ally.state !== 'corpse' &&
            ally.state !== 'dying' &&
            ally.hp > 0
          ) {
            if (sim.commanderLevel === MASTERY_LEVEL) {
              ally.maxHp = Math.round(ally.maxHp * 1.1);
              ally.damage = Math.round(ally.damage * 1.1);
            }
            const moraleHeal = Math.max(8, Math.round(ally.maxHp * 0.15));
            ally.hp = Math.min(ally.maxHp, ally.hp + moraleHeal);
            ally.ghostHp = Math.max(ally.ghostHp ?? ally.hp, ally.hp);
            ally.levelUpGlowTimer = 1.25;
            addFloatingText(`+${moraleHeal} MORAL`, ally.x, ally.y, 24, '#fde047');
          }
        }

        const unlockedCfg = getUnitUnlockedAtLevel(sim.commanderLevel);
        addFloatingText(
          unlockedCfg
            ? `¡NV.${sim.commanderLevel}: ${unlockedCfg.name.toUpperCase()}!`
            : `¡MAESTRÍA NV.${sim.commanderLevel} (+10% GLOBAL)!`,
          sim.camX + 360 * TAP,
          sim.camY + 164 * TAP,
          30,
          '#fde047',
          true
        );

        setLevelUpBanner({
          level: sim.commanderLevel,
          unitType: unlockedCfg?.id,
          unitName: unlockedCfg ? unlockedCfg.name : 'Maestría de Comandante',
          roleTitle: unlockedCfg
            ? `${unlockedCfg.roleTitle} desbloqueado`
            : '+10% Daño y Salud a todo el Escuadrón',
        });
        if (bannerTimeoutRef.current !== null) {
          window.clearTimeout(bannerTimeoutRef.current);
        }
        bannerTimeoutRef.current = window.setTimeout(() => {
          setLevelUpBanner(null);
        }, 2950);
      }

      if (leveledUp) {
        setCommanderLevel(sim.commanderLevel);
      }
      setCommanderXp(Math.floor(sim.commanderXp));
      liveBridgeRef.current.onLevelUpCommander?.(sim.commanderLevel, Math.floor(sim.commanderXp));
    },
    [addFloatingText]
  );

  const spawnWeaponTracerAndShell = useCallback(
    (
      shooterX: number,
      shooterY: number,
      muzzleZ: number,
      targetX: number,
      targetY: number,
      facing: 1 | -1,
      weaponKind: 'shotgun' | 'sniper' | 'rifle' | 'rapid'
    ) => {
      const sim = simRef.current;
      const mx = shooterX + facing * 13;
      const my = shooterY - muzzleZ;

      if (weaponKind === 'shotgun') {
        for (let p = -1; p <= 2; p++) {
          const spreadY = p * 5 + (Math.random() - 0.5) * 4;
          sim.tracers.push({
            x1: mx,
            y1: my,
            x2: targetX + (Math.random() - 0.5) * 14,
            y2: targetY - 14 + spreadY,
            color: 'rgba(251, 146, 60, 0.78)',
            coreColor: '#fef08a',
            width: 1.5,
            life: 0.085,
            maxLife: 0.085,
          });
        }
      } else if (weaponKind === 'sniper') {
        sim.tracers.push({
          x1: mx + facing * 5,
          y1: my,
          x2: Math.min(WORLD_WIDTH - 10, targetX + facing * 18),
          y2: targetY - 16,
          color: 'rgba(56, 189, 248, 0.85)',
          coreColor: '#ffffff',
          width: 2.2,
          life: 0.16,
          maxLife: 0.16,
          isSniper: true,
        });
      } else {
        sim.tracers.push({
          x1: mx,
          y1: my,
          x2: targetX,
          y2: targetY - 15 + (Math.random() - 0.5) * 4,
          color: weaponKind === 'rapid' ? 'rgba(245, 158, 11, 0.85)' : 'rgba(253, 224, 71, 0.85)',
          coreColor: '#ffffff',
          width: 1.6,
          life: 0.095,
          maxLife: 0.095,
        });
      }

      if (sim.shells.length < 38) {
        const isShotgun = weaponKind === 'shotgun';
        sim.shells.push({
          x: shooterX - facing * 2,
          y: shooterY,
          z: muzzleZ,
          vx: -facing * (22 + Math.random() * 24),
          vy: (Math.random() - 0.5) * 18,
          vz: 58 + Math.random() * 38,
          bounces: 0,
          color: isShotgun ? '#dc2626' : '#facc15',
          w: isShotgun ? 3 : 2,
          h: 1,
        });
      }
    },
    []
  );

  const spawnBloodParticles = useCallback(
    (x: number, y: number, z: number, count = 18, isGreen = false) => {
      const colors = isGreen
        ? ['#84cc16', '#4d7c0f', '#a3e635']
        : ['#dc2626', '#b91c1c', '#991b1b', '#ef4444'];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 75;
        simRef.current.particles.push({
          x,
          y,
          z: z + 8 + Math.random() * 14,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd * 0.35,
          vz: 40 + Math.random() * 95,
          color: colors[i % colors.length],
          size: 2 + Math.floor(Math.random() * 3),
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          LeavesDecal: true,
        });
      }
    },
    []
  );

  const scareCrows = useCallback(() => {
    simRef.current.crows.forEach((crow) => {
      if (!crow.flying) {
        crow.flying = true;
        crow.vx = 55 + Math.random() * 45;
        crow.vy = -25 - Math.random() * 20;
        crow.vz = 65 + Math.random() * 35;
      }
    });
  }, []);

  const spawnZombie = useCallback(
    (
      type: ZombieType,
      customX?: number,
      customY?: number,
      fromCorpse = false,
      hpScale = 1
    ) => {
      let cfg = ZOMBIE_CONFIGS[type];
      // Boss-class infected (zombie T-Rex): never more than its cap alive; the rest come as raptors
      if (cfg.maxAlive !== undefined) {
        let alive = 0;
        for (const z of simRef.current.units) {
          if (z.team === 'zombie' && z.subType === type && z.hp > 0) alive++;
        }
        if (alive >= cfg.maxAlive) {
          if (cfg.vehicle) return; // one Infested Bus at a time
          type = 'zombie_raptor';
          cfg = ZOMBIE_CONFIGS[type];
        }
      }
      // SIEGE: with no spot given, the infected walks in from a random side of the arena
      const edge = siege && customX === undefined ? siegeEdgePoint() : null;
      const spawnX = customX ?? (edge ? edge.x : simRef.current.barricadeX - 30 - Math.random() * 45);
      const spawnY =
        customY ??
        (edge ? edge.y : ROAD_Y_MIN + 8 + Math.random() * (ROAD_Y_MAX - ROAD_Y_MIN - 16));
      const isEmerging = (cfg.emergesFromGround && customX !== undefined) || fromCorpse;
      // A beast this big keeps to the middle lanes, clear of the HUD at the bottom of the road
      const laneY =
        type === 'zombie_rex' && !siege && customY === undefined
          ? clampN(spawnY, ROAD_Y_MIN + 44, ROAD_Y_MAX - 46)
          : spawnY;
      // Gentle campaign-tier scaling (+3.2% HP per tier past Tier 1) across all 50 missions
      const tier = (mission.campaignTier || mission.id) + (ultra ? ULTRA.tierBonus : 0);
      const missionScale = 1 + Math.max(0, tier - 1) * 0.032;
      // FORTRESS: every horde that has arrived makes the infected tougher, meaner and a bit faster
      const fort = getFortressScale(fortress ? simRef.current.fortressHorde : 0);
      const scaledMaxHp = Math.round(cfg.baseHp * missionScale * (ultra ? ULTRA.zombieHp : 1) * fort.hp);
      const zSpeed = cfg.speed * (0.93 + Math.random() * 0.14) * (ultra ? ULTRA.zombieSpeed : 1) * fort.speed;
      const initialHp = Math.max(12, Math.round(scaledMaxHp * hpScale));

      const zUnit: InternalUnit = {
        id: `z_${Date.now()}_${Math.random()}`,
        team: 'zombie',
        subType: type,
        level: Math.min(12, tier + 1),
        x: spawnX,
        y: laneY,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: initialHp,
        ghostHp: initialHp,
        maxHp: scaledMaxHp,
        damage: Math.round(cfg.baseDamage * (ultra ? ULTRA.zombieDamage : 1) * fort.damage),
        speed: zSpeed,
        baseSpeed: zSpeed,
        attackRange: cfg.attackRange,
        attackCooldown: cfg.attackCooldown,
        baseCooldown: cfg.attackCooldown,
        suicide: cfg.suicide,
        leapsWalls: cfg.leapsWalls,
        screamRadius: cfg.screamRadius,
        vehicle: cfg.vehicle,
        spawnTimer: cfg.vehicle ? 2.5 : undefined,
        attackTimer: 0,
        isRanged: false,
        pellets: 1,
        ammo: 1,
        maxAmmo: 1,
        reloadTime: 0,
        reloadTimer: 0,
        knockback: 12,
        bulletResist: cfg.bulletResist ?? 0,
        meleeResist: 0,
        armorPiercing: 0,
        firstHitCritMult: 1,
        cleaveRadius: cfg.cleaveRadius,
        kbResist: cfg.kbResist,
        isStationary: false,
        isFlying: !!cfg.isFlying,
        spitsAcid: !!cfg.spitsAcid,
        isFlame: false,
        chainTargets: 0,
        chainRange: 0,
        chainFalloff: 1,
        stunTime: 0,
        barricadeMultiplier: cfg.obstacleMultiplier ?? 1,
        critChance: cfg.critChance,
        critMultiplier: cfg.critMultiplier,
        explodesOnDeath: cfg.explodesOnDeath,
        rageReward: cfg.rageReward,
        // FORTRESS: the dead leave less courage behind as the hordes go by
        courageDropChance:
          cfg.courageDropChance *
          (fortress
            ? Math.max(
                FORTRESS.courageDropFloor,
                1 - simRef.current.fortressHorde * FORTRESS.courageDropPerHorde
              )
            : 1),
        state: isEmerging ? 'emerging' : 'march',
        animTime: Math.random() * 3,
        attackProgress: 0,
        reloadProgress: 0,
        whiteFlashTimer: 0,
        critTelegraphTimer: 0,
        isLucky: false,
        isPlayerControlled: false,
        facing: siege && spawnX < BUS_CX ? 1 : -1,
      };
      simRef.current.units.push(zUnit);
      if (cfg.isFlying || cfg.screamRadius) soundFX.playFlyerScreech();
      if (cfg.vehicle) {
        const sim = simRef.current;
        soundFX.playBusEngineRam();
        soundFX.playSiren();
        sim.screenShake = Math.max(sim.screenShake, 8);
        addFloatingText('🚌 ¡BUS INFESTADO! 🚌', sim.camX + 360 * TAP, sim.camY + 120 * TAP, 30, '#bef264', true);
      }
      if (type === 'zombie_rex') {
        // The ground shakes before anyone sees it
        const sim = simRef.current;
        soundFX.playDinoRoar(true);
        sim.screenShake = Math.max(sim.screenShake, 9);
        addFloatingText('🦖 ¡T-REX ZOMBI! 🦖', sim.camX + 360 * TAP, sim.camY + 120 * TAP, 30, '#a3e635', true);
      }
    },
    [mission.id]
  );

  const heroOutfitCfg = () =>
    HERO_OUTFITS[liveBridgeRef.current.progress.heroOutfit ?? 'commander'] ?? HERO_OUTFITS.commander;

  /** Spawns the player's manual hero next to the bus door (free, one at a time). */
  const spawnHero = useCallback(() => {
    const sim = simRef.current;
    if (sim.units.some((u) => u.isHero && u.hp > 0 && u.state !== 'dying')) return;
    const cfg = SURVIVOR_CONFIGS.hero;
    const outfit = heroOutfitCfg();
    const lvlMult = 1 + (Math.max(1, sim.commanderLevel) - 1) * 0.08;
    const hp = Math.round(
      cfg.baseHp * lvlMult * outfit.hpMult * (sim.commanderLevel >= MASTERY_LEVEL ? 1.1 : 1)
    );
    const hero: InternalUnit = {
      id: `hero_${Date.now()}`,
      team: 'survivor',
      subType: 'hero',
      level: sim.commanderLevel,
      x: HERO_SPAWN.x,
      y: HERO_SPAWN.y,
      z: 6,
      vx: 0,
      vy: 0,
      vz: 18,
      hp,
      ghostHp: hp,
      maxHp: hp,
      damage: 0,
      speed: cfg.speed * outfit.speedMult,
      attackRange: 0,
      attackCooldown: 1,
      attackTimer: 0,
      isRanged: false,
      pellets: 1,
      ammo: 1,
      maxAmmo: 1,
      reloadTime: 0,
      reloadTimer: 0,
      knockback: 0,
      bulletResist: cfg.bulletResist ?? 0,
      // Armor: damage taken from zombie hits scales with the outfit
      meleeResist: Math.min(0.9, 1 - (1 - (cfg.meleeResist ?? 0)) * outfit.damageTakenMult),
      armorPiercing: 0,
      firstHitCritMult: 1,
      isStationary: false,
      isFlying: false,
      isFlame: false,
      chainTargets: 0,
      chainRange: 0,
      chainFalloff: 1,
      stunTime: 0,
      barricadeMultiplier: 1,
      critChance: 0,
      critMultiplier: 1,
      state: 'march',
      animTime: 0,
      attackProgress: 0,
      reloadProgress: 0,
      whiteFlashTimer: 0,
      isLucky: false,
      isPlayerControlled: true,
      facing: 1,
      isHero: true,
      heroWeapon: sim.heroWeapon,
      heroOutfit: outfit.id,
      quoteText: cfg.quotes[Math.floor(Math.random() * cfg.quotes.length)],
      quoteTimer: 1.8,
    };
    sim.units.forEach((u) => (u.isPlayerControlled = false));
    sim.selectedUnitId = hero.id;
    sim.units.push(hero);
    sim.heroRespawnTimer = 0;
    setHeroRespawnIn(0);
  }, []);

  const selectHeroWeapon = useCallback((w: HeroWeaponType) => {
    const sim = simRef.current;
    if (sim.heroWeapon === w) return;
    sim.heroWeapon = w;
    sim.heroReload = 0;
    sim.heroReloadStage = 0;
    sim.heroTapAttack = false;
    sim.heroCd = Math.min(sim.heroCd, 0.15);
    lastWeaponByCat.current[HERO_WEAPONS[w].category] = w;
    setHeroWeaponState(w);
    try {
      localStorage.setItem(HERO_WEAPON_KEY, w);
    } catch {
      // Ignore
    }
    soundFX.playUnitSpawn();
  }, []);

  /** Manual reload (single tap on the right half, or R). Returns true if a reload started. */
  const requestHeroReload = useCallback(() => {
    const sim = simRef.current;
    const hw = HERO_WEAPONS[sim.heroWeapon];
    if (hw.magSize <= 0 || sim.heroReload > 0 || sim.heroAmmo[hw.id] >= hw.magSize) return false;
    sim.heroReload = hw.reloadTime * heroOutfitCfg().reloadMult;
    sim.heroTapAttack = false;
    sim.heroFireLock = true;
    sim.heroReloadStage = 0;
    return true;
  }, []);

  const deploySurvivor = useCallback(
    (
      type: SurvivorType,
      freeInitial = false,
      customX?: number,
      customY?: number,
      /** The Barracks that trained this troop: it walks out of its door, not out of the bus. */
      trainedBy?: InternalUnit
    ) => {
      const sim = simRef.current;
      if (sim.phase !== 'combat' || pausedRef.current) return;
      const cfg = SURVIVOR_CONFIGS[type];
      if (trainedBy) {
        if (sim.courage < cfg.cost) return;
        sim.courage -= cfg.cost;
        setCourage(Math.floor(sim.courage));
        soundFX.playUnitSpawn();
      } else if (cfg.barracksUnit && !freeInitial) {
        return; // troops only come out of a Barracks
      }
      if (!freeInitial && !trainedBy && sim.commanderLevel < cfg.unlockLevel) return;
      if (!freeInitial && !trainedBy && (sim.courage < cfg.cost || sim.unitCooldowns[type] > 0)) return;

      if (!freeInitial && !trainedBy) {
        sim.courage -= cfg.cost;
        sim.unitCooldowns[type] = cfg.prepTime;
        sim.doorOpenTimer = 0.45;
        setCourage(Math.floor(sim.courage));
        setUnitCooldowns({ ...sim.unitCooldowns });
        soundFX.playUnitSpawn();
        scareCrows();
      }

      const liveProgress = liveBridgeRef.current.progress;
      // A troop is as good as the Barracks that trained it
      const actualLevel = trainedBy ? trainedBy.level : liveProgress.unitLevels[type] || 1;
      const masteryMult = sim.commanderLevel >= MASTERY_LEVEL ? 1.1 : 1.0;
      const statMult = (1 + (actualLevel - 1) * 0.14) * masteryMult;
      const hp = Math.round(cfg.baseHp * statMult);
      const damage = Math.round(cfg.baseDamage * statMult);
      const isLucky = freeInitial || Math.random() * 100 < cfg.fortune;

      let spawnY =
        customY ?? ROAD_Y_MIN + 14 + Math.random() * (ROAD_Y_MAX - ROAD_Y_MIN - 28);
      const defaultSpawnX = cfg.isStationary
        ? sim.busX + 185 + Math.random() * 80
        : sim.busX + 106;
      let spawnX = customX ?? defaultSpawnX;
      // SIEGE: every walking defender gets a post on the ring around the bus and steps out of
      // the bus on that side
      let post: { x: number; y: number } | null = null;
      let postSec: number | undefined;
      if (siege && customX === undefined) {
        if (cfg.isStationary) {
          const a = Math.random() * Math.PI * 2;
          const spot = clampPlacement(BUS_CX + Math.cos(a) * 190, BUS_CY + Math.sin(a) * 120);
          spawnX = spot.x;
          spawnY = spot.y;
        } else {
          // ...on the side of the bus that most needs one more defender
          postSec = pickSide(readSiegeSides(), !!cfg.isRanged);
          post = guardPostIn(postSec, !!cfg.isRanged);
          const door = busGap(post.x, post.y);
          const out = Math.hypot(post.x - door.px, post.y - door.py) || 1;
          spawnX = door.px + ((post.x - door.px) / out) * 8;
          spawnY = door.py + ((post.y - door.py) / out) * 8;
        }
      }
      let wallFlat = false;
      if (cfg.placeable && customX !== undefined) {
        const spot = cfg.isBarrier
          ? placeWall(customX, spawnY, sim.wallTurn, sim.wallShownFlat)
          : { ...clampPlacement(customX, spawnY), flat: false };
        spawnX = spot.x;
        spawnY = spot.y;
        wallFlat = spot.flat;
      }

      if (cfg.isBarrier) {
        // Sandbag wall: four piles stacked in depth that ground zombies must break through
        const segHp = Math.max(30, Math.round(hp / BARRICADE_SEGMENT_OFFSETS.length));
        const groupId = `wall_${Date.now()}_${Math.random()}`;
        const flat = wallFlat;
        for (const off of BARRICADE_SEGMENT_OFFSETS) {
          sim.obstacles.push({
            id: `sand_${Date.now()}_${Math.random()}`,
            groupId,
            type: 'sandbags',
            x: flat ? clampN(spawnX + off * BARRICADE_FLAT_SPACING, 12, WORLD_WIDTH - 12) : spawnX,
            y: flat ? spawnY : Math.max(ROAD_Y_MIN + 6, Math.min(ROAD_Y_MAX - 4, spawnY + off)),
            z: 0,
            hp: segHp,
            maxHp: segHp,
            whiteFlashTimer: 0,
          });
        }
        soundFX.playBarricadeBash();
        sim.screenShake = Math.max(sim.screenShake, 3);
        addFloatingText('¡BARRICADA!', spawnX, spawnY - 30, 26, '#d6c49a', true);
        return;
      }

      if (cfg.repairsBusOnSpawn && !freeInitial) {
        const heal = cfg.repairsBusOnSpawn;
        sim.busHp = Math.min(sim.maxBusHp, sim.busHp + heal);
        setBusHp(Math.round(sim.busHp));
        addFloatingText(`+${heal} BUS`, sim.busX + 108, sim.busY + 12, 22, '#4ade80', true);
      }

      const quote =
        cfg.quotes.length > 0 && Math.random() < 0.45
          ? cfg.quotes[Math.floor(Math.random() * cfg.quotes.length)]
          : undefined;

      const newUnit: InternalUnit = {
        id: `s_${Date.now()}_${Math.random()}`,
        team: 'survivor',
        subType: type,
        level: actualLevel,
        x: spawnX,
        y: spawnY,
        z: freeInitial ? 0 : 6,
        vx: freeInitial || cfg.isStationary || siege ? 0 : 22,
        vy: 0,
        vz: freeInitial ? 0 : 18,
        guardX: post?.x,
        guardY: post?.y,
        guardSec: postSec,
        sideCd: postSec === undefined ? undefined : SIEGE_SIDES.rethink,
        homeId: trainedBy?.id,
        produces: cfg.isBarracks ? BARRACKS_UNITS[0] : undefined,
        prodOn: cfg.isBarracks ? true : undefined,
        // The first troop is half trained when the Barracks is installed
        prodTimer: cfg.isBarracks ? (SURVIVOR_CONFIGS[BARRACKS_UNITS[0]].trainTime ?? 6) * 0.5 : undefined,
        hp,
        ghostHp: hp,
        maxHp: hp,
        damage,
        speed: cfg.speed * (isLucky ? 1.15 : 1),
        attackRange: cfg.attackRange,
        attackCooldown: cfg.attackCooldown * (isLucky ? 0.82 : 1),
        attackTimer: 0,
        isRanged: cfg.isRanged,
        pellets: cfg.pellets ?? 1,
        ammo: cfg.magSize ?? 1,
        maxAmmo: cfg.magSize ?? 1,
        reloadTime: cfg.reloadTime ?? 0,
        reloadTimer: 0,
        knockback: cfg.knockback,
        bulletResist: cfg.bulletResist ?? 0,
        meleeResist: cfg.meleeResist ?? 0,
        armorPiercing: cfg.armorPiercing ?? 0,
        firstHitCritMult: cfg.firstHitCritMultiplier ?? 3.0,
        isStationary: !!cfg.isStationary,
        isFlying: !!cfg.isFlying,
        isFlame: !!cfg.isFlame,
        occupantId: cfg.isTower ? null : undefined,
        occupied: cfg.isTower ? false : undefined,
        chainTargets: cfg.chainTargets ?? 0,
        chainRange: cfg.chainRange ?? 0,
        chainFalloff: cfg.chainFalloff ?? 1,
        stunTime: cfg.stunTime ?? 0,
        barricadeMultiplier: cfg.barricadeMultiplier ?? 1,
        cleaveRadius: cfg.cleaveRadius,
        kbResist: cfg.kbResist,
        infectedZombieType: cfg.infectedZombieType,
        critChance: (cfg.fortune / 100) * (isLucky ? 1.55 : 1),
        critMultiplier: 1.8,
        state: 'march',
        animTime: 0,
        attackProgress: 0,
        reloadProgress: 0,
        whiteFlashTimer: 0,
        isLucky,
        isPlayerControlled: false,
        facing: trainedBy
          ? trainedBy.facing
          : cfg.isBarracks
            ? (awayFromBus(spawnX) as 1 | -1) // its door looks away from the bus
            : post && post.x < spawnX
              ? -1
              : 1,
        firstHitReady: !!cfg.firstHitCritMultiplier,
        quoteText: quote,
        quoteTimer: quote ? 2.1 : 0,
      };

      const hasAliveControlled = sim.units.some(
        (u) =>
          u.team === 'survivor' &&
          u.state !== 'corpse' &&
          u.state !== 'dying' &&
          u.id === sim.selectedUnitId
      );
      if (!hasAliveControlled && !cfg.isStationary && !trainedBy) {
        sim.units.forEach((u) => (u.isPlayerControlled = false));
        newUnit.isPlayerControlled = true;
        sim.selectedUnitId = newUnit.id;
      }

      sim.units.push(newUnit);

      if (cfg.roarRadius) {
        // T-REX: its arrival roar shoves the horde back and leaves it reeling for a moment
        soundFX.playDinoRoar(true);
        sim.screenShake = Math.max(sim.screenShake, 9);
        addFloatingText('¡¡RAAAWR!!', spawnX, spawnY, 52, '#fb923c', true);
        for (const z of sim.units) {
          if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying') continue;
          const rd = Math.hypot(z.x - spawnX, (z.y - spawnY) * DEPTH_W);
          if (rd > cfg.roarRadius) continue;
          z.vx += (z.x >= spawnX ? 1 : -1) * 120 * (1 - rd / (cfg.roarRadius * 1.6));
          z.attackTimer = Math.max(z.attackTimer, 1.1);
          z.whiteFlashTimer = 0.12;
        }
      } else if (type === 'raptor' || type === 'trike') {
        soundFX.playDinoRoar(false);
      }

      if (cfg.placeable && !freeInitial) {
        // Install effect: dust ring + sparks where the structure lands
        addFloatingText(
          cfg.isTower ? '¡TORRE LISTA!' : cfg.isBarracks ? '¡BARRACÓN LISTO!' : '¡INSTALADA!',
          spawnX,
          spawnY,
          26,
          type === 'tesla' ? '#67e8f9' : '#fde047',
          true
        );
        for (let i = 0; i < 14; i++) {
          const ang = Math.random() * Math.PI * 2;
          sim.particles.push({
            x: spawnX,
            y: spawnY,
            z: 2,
            vx: Math.cos(ang) * (30 + Math.random() * 40),
            vy: Math.sin(ang) * 12,
            vz: 20 + Math.random() * 40,
            color: i % 2 === 0 ? '#a8a29e' : type === 'tesla' ? '#67e8f9' : '#fde047',
            size: 2 + (i % 2),
            life: 0.35 + Math.random() * 0.25,
            maxLife: 0.6,
          });
        }
      }
    },
    [addFloatingText, scareCrows]
  );

  // Supports both player Red Barrel explosions and Bloated Zombie collateral explosions!
  const triggerExplosion = useCallback(
    (
      x: number,
      y: number,
      radius: number,
      survivorDamage: number,
      leavesFire: boolean,
      zombieDamage?: number,
      fireDps?: number
    ) => {
      const sim = simRef.current;
      const zDmg = zombieDamage ?? survivorDamage;
      soundFX.playExplosion();
      sim.screenShake = 8;
      sim.hitStopTimer = 0.05;
      stampBloodDecal(x, y, 15, '#27272a');
      addFloatingText('BOOM!', x, y, 26, '#f97316', true);

      for (let i = 0; i < 30; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 92;
        sim.particles.push({
          x,
          y,
          z: 6 + Math.random() * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.4,
          vz: 50 + Math.random() * 110,
          color: i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#f97316' : '#dc2626',
          size: 3 + (i % 3),
          life: 0.4 + Math.random() * 0.4,
          maxLife: 0.8,
        });
      }

      if (leavesFire) {
        sim.fireZones.push({
          x,
          y,
          radius: radius * 0.88,
          duration: 6.5,
          maxDuration: 6.5,
          dps: fireDps,
        });
      }

      sim.units.forEach((u) => {
        const bp = u.team === 'zombie' ? bodyPt(u, x, y) : u;
        const dx = bp.x - x;
        const dy = (bp.y - y) * 1.4;
        const dist = Math.hypot(dx, dy);
        if (dist <= radius) {
          if (u.state === 'corpse') {
            u.hp = -999;
            u.corpseTimer = -999;
            addFloatingText('CALCINADO', u.x, u.y, 15, '#f97316', true);
          } else {
            const appliedDmg =
              u.team === 'zombie'
                ? zDmg
                : u.isHero
                ? Math.round(survivorDamage * heroOutfitCfg().damageTakenMult)
                : survivorDamage;
            if (appliedDmg > 0) {
              u.hp -= appliedDmg;
              u.whiteFlashTimer = 0.12;
              u.vx += (dx >= 0 ? 1 : -1) * 68;
              addFloatingText(`${appliedDmg}`, u.x, u.y, 18, '#fde047', true, 'WACK!');
              if (u.team === 'survivor') {
                sim.rage = Math.min(100, sim.rage + appliedDmg * 0.18);
              }
              if (u.hp <= 0) {
                u.infectedZombieType = undefined;
              }
            }
          }
        }
      });
    },
    [addFloatingText, stampBloodDecal]
  );

  const deployTacticalItem = useCallback(
    (type: TacticalItemType, targetX: number, targetY: number) => {
      const sim = simRef.current;
      if (sim.phase !== 'combat' || pausedRef.current) return;
      const cfg = TACTICAL_ITEM_CONFIGS[type];
      if (sim.rage < cfg.rageCost || sim.itemCooldowns[type] > 0) return;

      const clampedX = siege
        ? clampN(targetX, 20, WORLD_WIDTH - 20)
        : Math.max(142, Math.min(sim.barricadeX - 22, targetX));
      const clampedY = Math.max(ROAD_Y_MIN + 4, Math.min(ROAD_Y_MAX - 4, targetY));

      sim.rage -= cfg.rageCost;
      sim.itemCooldowns[type] = cfg.prepTime;
      setRage(Math.floor(sim.rage));
      setItemCooldowns({ ...sim.itemCooldowns });
      setDraggingItem(null);
      sim.draggingItem = null;

      if (type === 'medkit') {
        soundFX.playCouragePickup();
        addFloatingText('+BOTIQUÍN', clampedX, clampedY, 22, '#4ade80', true);
        sim.obstacles.push({
          id: `med_${Date.now()}_${Math.random()}`,
          type: 'medkit',
          x: clampedX,
          y: clampedY,
          z: 0,
          hp: 1,
          maxHp: 1,
          whiteFlashTimer: 0,
          healDuration: cfg.duration ?? 7.0,
        });
        return;
      }

      soundFX.playBarricadeBash();
      sim.screenShake = 5;
      addFloatingText('WACK!', clampedX, clampedY, 22, '#ef4444', true);

      sim.units.forEach((u) => {
        const dx = u.x - clampedX;
        const dy = (u.y - clampedY) * 1.4;
        if (Math.hypot(dx, dy) <= cfg.radius) {
          if (u.state === 'corpse') {
            u.hp = -999;
            u.corpseTimer = -999;
            spawnBloodParticles(u.x, u.y, 4, 16);
            addFloatingText('APLASTADO', u.x, u.y, 15, '#38bdf8', true);
          } else if (u.team === 'zombie' && !u.isFlying) {
            u.hp -= cfg.impactDamage;
            u.whiteFlashTimer = 0.12;
            u.vx += 24 * awayFromBus(u.x);
            spawnBloodParticles(u.x, u.y, 8, 14);
            addFloatingText(`${cfg.impactDamage}`, u.x, u.y, 18, '#fde047', true, 'WACK!');
          }
        }
      });

      sim.obstacles.push({
        id: `bar_${Date.now()}_${Math.random()}`,
        type,
        x: clampedX,
        y: clampedY,
        z: 0,
        hp: cfg.obstacleHp,
        maxHp: cfg.obstacleHp,
        whiteFlashTimer: 0,
      });
    },
    [addFloatingText, spawnBloodParticles]
  );

  // Activate Top-Center Fury Bottle Buff (gives golden halo to all units + Bill Rifle Barrage)
  /** CALL THE HORDE: the player asks for an extra pack of infected (more kills, more loot) */
  const callHorde = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'combat' || sim.callHordeCd > 0) return;
    sim.calledToSpawn += CALL_HORDE.size + CALL_HORDE.perSector * (initialSector - 1);
    sim.calledBurstTimer = 0.6;
    sim.callHordeCd = CALL_HORDE.cooldown;
    setCallHordeCd(CALL_HORDE.cooldown);
    soundFX.playSiren();
    sim.screenShake = Math.max(sim.screenShake, 6);
    addFloatingText('📣 ¡HORDA LLAMADA!', sim.camX + 360 * TAP, sim.camY + 150 * TAP, 28, '#fb923c', true);
  }, [addFloatingText, initialSector]);

  const triggerFuryWhiskeyBuff = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'combat' || pausedRef.current) return;
    if (furyBuffCount <= 0 && sim.rage < 25) return;

    if (furyBuffCount > 0) {
      setFuryBuffCount((c) => Math.max(0, c - 1));
    } else {
      sim.rage -= 25;
      setRage(Math.floor(sim.rage));
    }
    sim.billBarrageActiveTimer = 3.6;
    sim.units.forEach((u) => {
      if (u.team === 'survivor' && u.state !== 'corpse') {
        u.isLucky = true;
      }
    });
    soundFX.playCouragePickup();
    addFloatingText('¡FURIA ACTIVADA!', sim.camX + 280 * TAP, sim.camY + 195 * TAP, 25, '#fde047', true);
  }, [addFloatingText, furyBuffCount]);

  const cycleSelectedSurvivor = useCallback(() => {
    const sim = simRef.current;
    const aliveSurvivors = sim.units.filter((u) => u.team === 'survivor' && u.state !== 'corpse');
    if (aliveSurvivors.length === 0) {
      sim.selectedUnitId = null;
      return;
    }
    const idx = aliveSurvivors.findIndex((u) => u.id === sim.selectedUnitId);
    const next = aliveSurvivors[(idx + 1) % aliveSurvivors.length];
    sim.units.forEach((u) => (u.isPlayerControlled = u.id === next.id));
    sim.selectedUnitId = next.id;
  }, []);

  const cancelPlacement = useCallback(() => {
    simRef.current.placingUnit = null;
    setPlacingUnit(null);
  }, []);

  /** THIRD PERSON: builds the armed structure where its outline stands, in front of the hero. */
  const tpsConfirmPlacement = useCallback(() => {
    const sim = simRef.current;
    const type = sim.placingUnit;
    if (!type || sim.phase !== 'combat' || pausedRef.current) return;
    const spots = tpsPlaceSpots(type);
    sim.placingUnit = null;
    setPlacingUnit(null);
    if (spots.length > 1) {
      // WATCHTOWER: one card, two towers side by side
      const built = sim.units.length;
      deploySurvivor(type, false, spots[0].x, spots[0].y);
      if (sim.units.length > built) {
        // The twin is part of the same card: hand back what the first one just charged
        sim.courage += SURVIVOR_CONFIGS[type].cost;
        sim.unitCooldowns[type] = 0;
        deploySurvivor(type, false, spots[1].x, spots[1].y);
      }
    } else {
      deploySurvivor(type, false, spots[0].x, spots[0].y);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deploySurvivor]);

  /** SIEGE: turns the sandbag wall being placed (auto → sideways → in depth → auto). */
  const turnWall = useCallback(() => {
    const sim = simRef.current;
    const next = WALL_TURNS[(WALL_TURNS.indexOf(sim.wallTurn) + 1) % WALL_TURNS.length];
    sim.wallTurn = next;
    setWallTurn(next);
  }, []);

  /** 1st tap on a Turret / Tesla card arms placement; the next tap on the road installs it. */
  const selectPlaceableUnit = useCallback(
    (type: SurvivorType) => {
      const sim = simRef.current;
      if (sim.phase !== 'combat' || pausedRef.current) return;
      if (sim.placingUnit === type) {
        // (THIRD PERSON: the card pressed again builds it where its outline stands)
        if (thirdPerson) tpsConfirmPlacement();
        else cancelPlacement();
        return;
      }
      const cfg = SURVIVOR_CONFIGS[type];
      if (sim.commanderLevel < cfg.unlockLevel) return;
      if (sim.courage < cfg.cost || sim.unitCooldowns[type] > 0) return;
      sim.draggingItem = null;
      setDraggingItem(null);
      if (!sim.mouseLogical.insideRoad) {
        sim.mouseLogical = { x: sim.camX + 330 * TAP, y: sim.camY + CAM_FOCUS_Y, insideRoad: true };
      }
      soundFX.playUnitSpawn();
      sim.placingUnit = type;
      sim.wallShownFlat = undefined;
      setPlacingUnit(type);
    },
    [cancelPlacement, tpsConfirmPlacement]
  );

  /** Deck card / hotkey action: placeable structures ask where to go, everyone else deploys at once. */
  const activateUnit = useCallback(
    (type: SurvivorType) => {
      if (SURVIVOR_CONFIGS[type].placeable) selectPlaceableUnit(type);
      else deploySurvivor(type);
    },
    [deploySurvivor, selectPlaceableUnit]
  );

  const selectTacticalItem = useCallback((itemType: TacticalItemType) => {
    const sim = simRef.current;
    if (sim.phase !== 'combat' || pausedRef.current) return;
    if (sim.placingUnit) {
      sim.placingUnit = null;
      setPlacingUnit(null);
    }
    if (sim.draggingItem === itemType) {
      setDraggingItem(null);
      sim.draggingItem = null;
      return;
    }
    const cfg = TACTICAL_ITEM_CONFIGS[itemType];
    if (sim.rage < cfg.rageCost || sim.itemCooldowns[itemType] > 0) return;

    if (!sim.mouseLogical.insideRoad) {
      sim.mouseLogical = { x: sim.camX + 350 * TAP, y: sim.camY + CAM_FOCUS_Y, insideRoad: true };
    }
    soundFX.playUnitSpawn();
    setDraggingItem(itemType);
    sim.draggingItem = itemType;
  }, []);

  // THIRD PERSON: menus and the end screen need the mouse back
  useEffect(() => {
    if (thirdPerson && (paused || battleResult !== 'none' || fortressExit)) {
      if (document.pointerLockElement === canvasRef.current) document.exitPointerLock();
    }
  }, [thirdPerson, paused, battleResult, fortressExit]);

  // THIRD PERSON: while the game holds the mouse, moving it turns and tilts the camera
  useEffect(() => {
    if (!thirdPerson) return;
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvasRef.current) return;
      const sim = simRef.current;
      sim.tpYaw += e.movementX * TPS.yawPerPx;
      sim.tpElev = clampN(sim.tpElev + e.movementY * TPS.elevPerPx, TPS.elevMin, TPS.elevMax);
    };
    const onLock = () => {
      const locked = document.pointerLockElement === canvasRef.current;
      if (!locked) simRef.current.tpUnlockedAt = performance.now();
      else simRef.current.tpPointer = null;
      setTpLocked(locked);
    };
    const onLockError = () => {
      tpLockFailedRef.current = true;
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('pointerlockchange', onLock);
    document.addEventListener('pointerlockerror', onLockError);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('pointerlockchange', onLock);
      document.removeEventListener('pointerlockerror', onLockError);
      if (document.pointerLockElement === canvasRef.current) document.exitPointerLock();
      tpsGroundRef.current?.dispose();
      tpsGroundRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      simRef.current.keysPressed.add(key);

      const liveProgress = liveBridgeRef.current.progress;
      const deckSlot = DECK_KEYS.indexOf(key);
      const hotkeyUnit =
        deckSlot >= 0
          ? deckInDisplayOrder(
              liveProgress.equippedDeck,
              liveProgress.unitLevels,
              simRef.current.commanderLevel
            )[deckSlot]
          : undefined;
      if (hotkeyUnit) {
        activateUnit(hotkeyUnit);
      } else if (thirdPerson && (key === 'f' || key === 'enter') && simRef.current.placingUnit) {
        tpsConfirmPlacement(); // F / Enter: build the structure in front of the hero
      } else if (thirdPerson && key === 'f') {
        // F next to a Barracks: its panel (which troop it trains), with the pointer free to pick
        if (barracksMenuRef.current) closeBarracksMenu();
        else {
          const b = tpsBarracksNear();
          if (b) {
            if (document.pointerLockElement) document.exitPointerLock();
            simRef.current.tpPointer = null; // (the camera stays still while choosing)
            openBarracksMenu(b.id);
          }
        }
      } else if (key === 'v' && siege && simRef.current.placingUnit === 'barricade') {
        turnWall(); // V: turn the sandbag wall being placed
      } else if (key === 'z' || key === 'c' || key === 'g') {
        // Z / C / G: melee / ranged / thrown — press again to cycle inside the category
        const cat: HeroWeaponCategory = key === 'z' ? 'melee' : key === 'c' ? 'ranged' : 'thrown';
        const list = HERO_WEAPON_ORDER[cat];
        const cur = simRef.current.heroWeapon;
        const idx = list.indexOf(cur);
        selectHeroWeapon(idx < 0 ? lastWeaponByCat.current[cat] : list[(idx + 1) % list.length]);
      } else if (key === 'q') {
        selectTacticalItem('blue_barrel');
      } else if (key === 'h') {
        callHorde();
      } else if (key === 'r') {
        requestHeroReload();
      } else if (key === 'x') {
        selectTacticalItem('red_barrel');
      } else if (key === 'e') {
        selectTacticalItem('medkit');
      } else if (key === 'tab') {
        e.preventDefault();
        cycleSelectedSurvivor();
      } else if (key === ' ') {
        e.preventDefault();
        triggerFuryWhiskeyBuff();
      } else if (key === 'escape') {
        // THIRD PERSON: Esc first lets go of the mouse (it does not pause as well)
        if (
          thirdPerson &&
          (document.pointerLockElement === canvasRef.current ||
            performance.now() - simRef.current.tpUnlockedAt < 300)
        ) {
          if (document.pointerLockElement) document.exitPointerLock();
          return;
        }
        if (simRef.current.placingUnit) {
          cancelPlacement();
        } else if (barracksMenuRef.current) {
          closeBarracksMenu();
        } else if (simRef.current.draggingItem) {
          setDraggingItem(null);
          simRef.current.draggingItem = null;
        } else if (pausedRef.current) {
          resumeBattle();
        } else {
          pauseBattle();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      simRef.current.keysPressed.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    activateUnit,
    callHorde,
    cancelPlacement,
    selectHeroWeapon,
    requestHeroReload,
    cycleSelectedSurvivor,
    pauseBattle,
    resumeBattle,
    selectTacticalItem,
    triggerFuryWhiskeyBuff,
    tpsConfirmPlacement,
  ]);

  const getLogicalCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 360, y: 228, insideRoad: false, sx: 360, sy: 228, scale: 1 };
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(rect.width / LOGICAL_WIDTH, rect.height / LOGICAL_HEIGHT);
    const renderedW = LOGICAL_WIDTH * scale;
    const renderedH = LOGICAL_HEIGHT * scale;
    const offsetX = (rect.width - renderedW) / 2;
    const offsetY = (rect.height - renderedH) / 2;

    let sx = (clientX - rect.left - offsetX) / scale;
    let sy = (clientY - rect.top - offsetY) / scale;
    if (thirdPerson) {
      // THIRD PERSON: the ground point under the pointer (under the crosshair while the mouse
      // steers the camera)
      if (document.pointerLockElement === canvas) {
        sx = TPS_CROSS.x;
        sy = TPS_CROSS.y;
      }
      const g = tpsScreenToGround(tpsCam(), sx, sy);
      return { x: g.x, y: g.y, insideRoad: true, sx, sy, scale };
    }
    // Screen → world: the camera scrolls across the larger battlefield (both axes) at its zoom
    const x = sx / ZOOM + simRef.current.camX;
    const y = sy / ZOOM + simRef.current.camY;
    const insideRoad =
      x >= (siege ? 0 : 120) &&
      x <= WORLD_WIDTH - (siege ? 0 : 100) &&
      y >= ROAD_Y_MIN - 15 &&
      y <= ROAD_Y_MAX + 15;
    return { x, y, insideRoad, sx, sy, scale };
  };

  const collectPickupIndex = (i: number) => {
    const sim = simRef.current;
    const p = sim.pickups[i];
    if (!p) return;
    soundFX.playCouragePickup();
    if (p.kind === 'courage') {
      sim.courage = Math.min(100, sim.courage + p.amount);
      setCourage(Math.floor(sim.courage));
      addFloatingText(`+${p.amount}`, p.x, p.y, 16, '#38bdf8', true);
    } else {
      sim.rage = Math.min(100, sim.rage + p.amount);
      setRage(Math.floor(sim.rage));
      addFloatingText(`+${p.amount} IRA`, p.x, p.y, 16, '#f87171', true);
    }
    sim.pickups.splice(i, 1);
  };

  // Hero bullets grab energy orbs they fly through (ground-lane segment test)
  const collectPickupsOnSegment = (x0: number, y0: number, x1: number, y1: number, radius = 22) => {
    const sim = simRef.current;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy || 1;
    for (let i = sim.pickups.length - 1; i >= 0; i--) {
      const p = sim.pickups[i];
      const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / len2));
      if (Math.hypot(p.x - (x0 + dx * t), p.y - (y0 + dy * t)) <= radius) collectPickupIndex(i);
    }
  };

  const tryCollectPickupsAt = (lx: number, ly: number) => {
    const sim = simRef.current;
    for (let i = sim.pickups.length - 1; i >= 0; i--) {
      const p = sim.pickups[i];
      if (Math.hypot(p.x - lx, p.y - ly) <= 30 * TAP) {
        soundFX.playCouragePickup();
        if (p.kind === 'courage') {
          sim.courage = Math.min(100, sim.courage + p.amount);
          setCourage(Math.floor(sim.courage));
          addFloatingText(`+${p.amount}`, p.x, p.y, 16, '#38bdf8', true);
        } else {
          sim.rage = Math.min(100, sim.rage + p.amount);
          setRage(Math.floor(sim.rage));
          addFloatingText(`+${p.amount} IRA`, p.x, p.y, 16, '#f87171', true);
        }
        sim.pickups.splice(i, 1);
      }
    }
  };

  const heroAlive = () =>
    simRef.current.units.some((u) => u.isHero && u.hp > 0 && u.state !== 'dying' && u.state !== 'corpse');

  // ---------------------------------------------------------------------------------
  // SELLING FIXED STRUCTURES (turret, Tesla coil, barricade, watchtower) for half their cost.
  // Tapping one never sells it: it only shows a sell tag above it, and tapping that tag sells.
  // ---------------------------------------------------------------------------------
  const wallIdOf = (o: RenderObstacle) => o.groupId ?? o.id;

  /** Fixed structure under a world point (null if there is none). */
  /** THIRD PERSON: is the screen point (sx, sy) on the world point (wx, wy) at height h? */
  const tpsNear = (cam: TpsCam, wx: number, wy: number, h: number, r: number, sx: number, sy: number) => {
    const p = tpsProject(cam, wx, wy, h);
    return !!p && Math.hypot(p.sx - sx, p.sy - sy) <= Math.max(14, r * p.s);
  };
  /** THIRD PERSON: the fixed structure drawn under the screen point (sx, sy), nearest first. */
  const findStructureAtScreen = (sx: number, sy: number): SellRef | null => {
    const sim = simRef.current;
    const cam = tpsCam();
    let best: SellRef | null = null;
    let bestZ = Infinity;
    for (const u of sim.units) {
      if (u.team !== 'survivor' || !u.isStationary || u.hp <= 0) continue;
      if (u.state === 'dying' || u.state === 'corpse') continue;
      const ucfg = SURVIVOR_CONFIGS[u.subType as SurvivorType];
      const tall = ucfg?.isTower ? 50 : ucfg?.isBarracks ? 38 : 32;
      const p = tpsProject(cam, u.x, u.y, 0);
      if (!p) continue;
      const hw = Math.max(10, (ucfg?.isBarracks ? 26 : 16) * p.s);
      if (Math.abs(sx - p.sx) > hw || sy < p.sy - tall * p.s || sy > p.sy + Math.max(8, 8 * p.s)) continue;
      if (p.z < bestZ) {
        bestZ = p.z;
        best = { kind: 'unit', id: u.id };
      }
    }
    for (const o of sim.obstacles) {
      if (o.type !== 'sandbags' || o.hp <= 0) continue;
      const p = tpsProject(cam, o.x, o.y, 0);
      if (!p) continue;
      if (Math.abs(sx - p.sx) > Math.max(10, 18 * p.s) || sy < p.sy - 20 * p.s || sy > p.sy + Math.max(7, 7 * p.s)) continue;
      if (p.z < bestZ) {
        bestZ = p.z;
        best = { kind: 'wall', id: wallIdOf(o), anchorId: o.id };
      }
    }
    return best;
  };
  /** THIRD PERSON: picks up the energy orbs drawn under the screen point; true if any. */
  const tpsCollectAt = (sx: number, sy: number) => {
    const sim = simRef.current;
    const cam = tpsCam();
    let got = false;
    for (let i = sim.pickups.length - 1; i >= 0; i--) {
      const p = sim.pickups[i];
      if (tpsNear(cam, p.x, p.y, p.z + 6, 24, sx, sy)) {
        collectPickupIndex(i);
        got = true;
      }
    }
    return got;
  };
  /** THIRD PERSON: where the sell tag of the selected structure is drawn on screen. */
  const tpsSellTagAt = () => {
    const tag = getSellTag();
    if (!tag) return null;
    const p = tpsProject(tpsCam(), tag.ax, tag.ay, Math.max(20, tag.ay - tag.y));
    return p ? { tag, sx: p.sx, sy: p.sy } : null;
  };
  /** THIRD PERSON: a tap that turned no camera — picks up, detonates, sells or selects there. */
  const tpsTapAt = (sx: number, sy: number) => {
    const sim = simRef.current;
    if (tpsCollectAt(sx, sy)) return;
    const cam = tpsCam();
    const rbIdx = sim.obstacles.findIndex((o) => o.type === 'red_barrel' && tpsNear(cam, o.x, o.y, 10, 20, sx, sy));
    if (rbIdx !== -1) {
      const rb = sim.obstacles[rbIdx];
      sim.obstacles.splice(rbIdx, 1);
      triggerExplosion(rb.x, rb.y, 54, 18, true, 78);
      return;
    }
    if (sim.sellTarget) {
      const at = tpsSellTagAt();
      if (at && Math.abs(sx - at.sx) <= SELL_TAG.hitW && Math.abs(sy - at.sy) <= SELL_TAG.hitH) {
        sellSelectedStructure();
        return;
      }
      sim.sellTarget = null;
    }
    closeBarracksMenu();
    const struct = sim.phase === 'combat' ? findStructureAtScreen(sx, sy) : null;
    if (struct) {
      sim.sellTarget = { kind: struct.kind, id: struct.id, anchorId: struct.anchorId, timer: SELL_TAG.seconds };
      if (struct.kind === 'unit') openBarracksMenu(struct.id);
      return;
    }
    // Anywhere else: one shot at what the sight is on
    if (heroAlive()) {
      heroFirePress(-77, sim.mouseLogical.x, sim.mouseLogical.y);
      sim.heroFirePointers.delete(-77);
    }
  };

  const findStructureAt = (wx: number, wy: number): SellRef | null => {
    const sim = simRef.current;
    let best: SellRef | null = null;
    let bestD = Infinity;
    for (const u of sim.units) {
      if (u.team !== 'survivor' || !u.isStationary || u.hp <= 0) continue;
      if (u.state === 'dying' || u.state === 'corpse') continue;
      const ucfg = SURVIVOR_CONFIGS[u.subType as SurvivorType];
      const tall = ucfg?.isTower ? 50 : ucfg?.isBarracks ? 38 : 32;
      if (Math.abs(wx - u.x) > (ucfg?.isBarracks ? 26 : 16) * TAP || wy < u.y - tall || wy > u.y + 8 * TAP) continue;
      const d = Math.hypot(wx - u.x, wy - (u.y - tall / 2));
      if (d < bestD) {
        bestD = d;
        best = { kind: 'unit', id: u.id };
      }
    }
    for (const o of sim.obstacles) {
      if (o.type !== 'sandbags' || o.hp <= 0) continue;
      if (Math.abs(wx - o.x) > 18 * TAP || wy < o.y - 20 || wy > o.y + 7 * TAP) continue;
      const d = Math.hypot(wx - o.x, wy - (o.y - 7));
      if (d < bestD) {
        bestD = d;
        best = { kind: 'wall', id: wallIdOf(o), anchorId: o.id };
      }
    }
    return best;
  };

  /** Where the sell tag of the selected structure floats, its refund and what to highlight. */
  const getSellTag = () => {
    const sim = simRef.current;
    const t = sim.sellTarget;
    if (!t) return null;
    // keep the tag below the top HUD (THIRD PERSON places it in perspective instead)
    const minY = thirdPerson ? -Infinity : sim.camY + 82 * TAP;
    if (t.kind === 'unit') {
      const u = sim.units.find((x) => x.id === t.id);
      if (!u || u.hp <= 0 || u.state === 'dying' || u.state === 'corpse') return null;
      const cfg = SURVIVOR_CONFIGS[u.subType as SurvivorType];
      if (!cfg) return null;
      const tall = cfg.isTower ? 50 : cfg.isBarracks ? 44 : 32;
      return {
        x: u.x,
        y: Math.max(minY, u.y - tall - 14 * TAP),
        refund: Math.round(cfg.cost / (cfg.isTower ? 4 : 2)), // a tower is half of its card
        ax: u.x,
        ay: u.y,
        box: null as null | { x: number; y: number; w: number; h: number },
      };
    }
    const segs = sim.obstacles.filter((o) => o.type === 'sandbags' && o.hp > 0 && wallIdOf(o) === t.id);
    if (segs.length === 0) return null;
    const anchor = segs.find((o) => o.id === t.anchorId) ?? segs[0];
    const top = Math.min(...segs.map((o) => o.y));
    const bottom = Math.max(...segs.map((o) => o.y));
    const left = Math.min(...segs.map((o) => o.x));
    const right = Math.max(...segs.map((o) => o.x));
    // A damaged wall refunds only the piles that are still standing
    const refund = Math.max(
      1,
      Math.round(((SURVIVOR_CONFIGS.barricade.cost / 2) * segs.length) / BARRICADE_SEGMENT_OFFSETS.length)
    );
    return {
      x: anchor.x,
      y: Math.max(minY, anchor.y - 16 - 14 * TAP),
      refund,
      ax: anchor.x,
      ay: anchor.y,
      box: { x: left - 20, y: top - 20, w: right - left + 40, h: bottom - top + 28 } as null | {
        x: number;
        y: number;
        w: number;
        h: number;
      },
    };
  };

  /** Sells the structure whose tag is showing: it is removed and half its courage comes back. */
  const sellSelectedStructure = () => {
    const sim = simRef.current;
    const t = sim.sellTarget;
    const tag = getSellTag();
    sim.sellTarget = null;
    if (!t || !tag || sim.phase !== 'combat' || pausedRef.current) return;

    if (t.kind === 'unit') {
      // A sold watchtower lets its shooter climb down and keep fighting on foot
      for (const o of sim.units) {
        if (o.inTowerId === t.id) {
          o.inTowerId = undefined;
          o.attackRange = o.baseAttackRange ?? o.attackRange;
          o.vz = 20;
        }
        if (o.towerTargetId === t.id) o.towerTargetId = undefined;
      }
      sim.units = sim.units.filter((u) => u.id !== t.id);
      if (sim.selectedUnitId === t.id) sim.selectedUnitId = null;
    } else {
      for (let i = sim.obstacles.length - 1; i >= 0; i--) {
        const o = sim.obstacles[i];
        if (o.type === 'sandbags' && wallIdOf(o) === t.id) sim.obstacles.splice(i, 1);
      }
    }

    sim.courage = Math.min(100, sim.courage + tag.refund);
    setCourage(Math.floor(sim.courage));
    soundFX.playCouragePickup();
    addFloatingText(`VENDIDA +${tag.refund}`, tag.ax, tag.ay, 26, '#38bdf8', true);
    for (let i = 0; i < 12; i++) {
      const ang = Math.random() * Math.PI * 2;
      sim.particles.push({
        x: tag.ax,
        y: tag.ay,
        z: 4,
        vx: Math.cos(ang) * (26 + Math.random() * 36),
        vy: Math.sin(ang) * 10,
        vz: 22 + Math.random() * 38,
        color: i % 2 === 0 ? '#a8a29e' : '#38bdf8',
        size: 2 + (i % 2),
        life: 0.4 + Math.random() * 0.25,
        maxLife: 0.65,
      });
    }
  };

  const jumpCameraToMinimap = (sx: number, sy: number) => {
    const sim = simRef.current;
    if (thirdPerson) {
      // THIRD PERSON: the camera turns to look at that point of the map
      const wx = ((sx - MINIMAP.x) / MINIMAP.w) * WORLD_WIDTH;
      const wy = clampN((sy - MINIMAP.y) / MINIMAP.h, 0, 1) * WORLD_HEIGHT;
      sim.tpYaw = Math.atan2((wy - sim.tpFocusY) * DEPTH_W, wx - sim.tpFocusX);
      return;
    }
    const frac = (sx - MINIMAP.x) / MINIMAP.w;
    const fracY = Math.max(0, Math.min(1, (sy - MINIMAP.y) / MINIMAP.h));
    sim.camX = clampCam(frac * WORLD_WIDTH - VIEW_W / 2);
    sim.camY = siege
      ? clampCamY(fracY * WORLD_HEIGHT - VIEW_H / 2)
      : clampCamY(ROAD_Y_MIN + fracY * (ROAD_Y_MAX - ROAD_Y_MIN) - CAM_FOCUS_Y);
    sim.camManualTimer = 4;
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    const coords = getLogicalCoords(e.clientX, e.clientY);
    if (sim.minimapPointer === e.pointerId) {
      jumpCameraToMinimap(coords.sx, coords.sy);
      return;
    }
    if (thirdPerson) {
      const d = sim.tpDrag;
      if (d && d.pointerId === e.pointerId) {
        // THIRD PERSON, touch: sliding a finger on the right turns / tilts the camera
        const dx = coords.sx - d.lx;
        const dy = coords.sy - d.ly;
        d.lx = coords.sx;
        d.ly = coords.sy;
        d.moved += Math.abs(dx) + Math.abs(dy);
        sim.tpYaw += dx * TPS.touchYawPerPx;
        sim.tpElev = clampN(sim.tpElev + dy * TPS.touchElevPerPx, TPS.elevMin, TPS.elevMax);
        return;
      }
      if (e.pointerType !== 'touch') {
        // THIRD PERSON, mouse: moving the pointer over the battlefield turns / tilts the camera
        // that way (not while it is choosing where an item drops)
        if (!tpsUseLock() && !sim.draggingItem && !barracksMenuRef.current && document.pointerLockElement !== canvasRef.current) {
          sim.tpYaw += e.movementX * TPS.mouseYawPerPx;
          sim.tpElev = clampN(sim.tpElev + e.movementY * TPS.mouseElevPerPx, TPS.elevMin, TPS.elevMax);
        }
        // (the pointer stays put while the camera moves: an outline follows the ground under it)
        sim.tpPointer = { sx: coords.sx, sy: coords.sy };
      }
    }
    if (sim.placePointer === e.pointerId) {
      // Sliding the finger moves the outline of the structure being placed
      sim.mouseLogical = { x: coords.x, y: coords.y, insideRoad: true };
      return;
    }
    const pend = sim.heroJoyPending;
    if (pend && pend.pointerId === e.pointerId) {
      // SIEGE: the finger slid, so this press is the joystick (anchored where it went down)
      if (Math.hypot(coords.sx - pend.sx, coords.sy - pend.sy) < JOY_PENDING.slop) return;
      sim.heroJoyPending = null;
      sim.heroJoy = { active: true, pointerId: e.pointerId, ox: pend.sx, oy: pend.sy, dx: 0, dy: 0 };
    }
    const joy = sim.heroJoy;
    if (joy.active && joy.pointerId === e.pointerId) {
      let dx = (coords.sx - joy.ox) / JOY_RADIUS;
      let dy = (coords.sy - joy.oy) / JOY_RADIUS;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      joy.dx = dx;
      joy.dy = dy;
      return;
    }
    if (sim.heroFirePointers.has(e.pointerId)) {
      // dragging the fire finger re-aims (THIRD PERSON: the sight aims by itself)
      if (!thirdPerson) sim.heroAimPoint = { x: coords.x, y: coords.y };
      return;
    }
    sim.mouseLogical = { x: coords.x, y: coords.y, insideRoad: coords.insideRoad };
    if (sim.heroFirePointers.size === 0) tryCollectPickupsAt(coords.x, coords.y);
  };

  /** THIRD PERSON: the mouse left the battlefield (over the HUD or off the window). */
  const handleCanvasPointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'touch') simRef.current.tpPointer = null;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (sim.minimapPointer === e.pointerId) sim.minimapPointer = null;
    if (sim.tpDrag && sim.tpDrag.pointerId === e.pointerId) {
      // THIRD PERSON, touch: a finger that barely moved was a tap on the battlefield; one that
      // was holding the trigger lets go of it
      const d = sim.tpDrag;
      sim.tpDrag = null;
      if (d.firing) sim.heroFirePointers.delete(d.pointerId);
      else if (e.type !== 'pointercancel' && d.moved < 10 && performance.now() - d.at < 350) tpsTapAt(d.sx, d.sy);
      return;
    }
    if (sim.placePointer === e.pointerId) {
      // The finger lifted: install the armed structure there (over the top HUD = not yet)
      sim.placePointer = null;
      const up = getLogicalCoords(e.clientX, e.clientY);
      const type = sim.placingUnit;
      if (type && e.type !== 'pointercancel' && up.sy >= 72) {
        sim.mouseLogical = { x: up.x, y: up.y, insideRoad: true };
        sim.placingUnit = null;
        setPlacingUnit(null);
        if (SURVIVOR_CONFIGS[type].isTower) {
          // WATCHTOWER: one card, two towers side by side around the chosen spot
          const built = sim.units.length;
          deploySurvivor(type, false, up.x - TOWER_PAIR_OFFSET, up.y);
          if (sim.units.length > built) {
            // The twin is part of the same card: hand back what the first one just charged
            sim.courage += SURVIVOR_CONFIGS[type].cost;
            sim.unitCooldowns[type] = 0;
            deploySurvivor(type, false, up.x + TOWER_PAIR_OFFSET, up.y);
          }
        } else {
          deploySurvivor(type, false, up.x, up.y);
        }
      }
      return;
    }
    if (sim.heroJoy.pointerId === e.pointerId) {
      sim.heroJoy = { active: false, pointerId: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
    }
    // A quick tap (not a hold / drag) on a fixed structure shows its sell tag
    const st = sim.structTap;
    if (st && st.pointerId === e.pointerId) {
      sim.structTap = null;
      const up = getLogicalCoords(e.clientX, e.clientY);
      if (
        e.type !== 'pointercancel' &&
        sim.phase === 'combat' &&
        performance.now() - st.at <= 400 &&
        Math.hypot(up.sx - st.sx, up.sy - st.sy) <= 12
      ) {
        sim.sellTarget = { kind: st.kind, id: st.id, anchorId: st.anchorId, timer: SELL_TAG.seconds };
        if (st.kind === 'unit') openBarracksMenu(st.id);
      }
    }
    const pend = sim.heroJoyPending;
    if (pend && pend.pointerId === e.pointerId) {
      // SIEGE: lifted without sliding = a tap on the joystick zone, which shoots there
      sim.heroJoyPending = null;
      if (e.type !== 'pointercancel' && heroAlive()) heroFirePress(e.pointerId, pend.x, pend.y);
    }
    const pressedAt = sim.heroFirePointers.get(e.pointerId);
    if (pressedAt !== undefined) {
      sim.heroFirePointers.delete(e.pointerId);
      // Keep the aim point until a pending tap-shot has been fired
      if (sim.heroFirePointers.size === 0 && !sim.heroTapAttack) sim.heroAimPoint = null;

    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (thirdPerson) {
      // THIRD PERSON: the wheel raises / lowers the camera
      sim.tpElev = clampN(sim.tpElev + e.deltaY * 0.0015, TPS.elevMin, TPS.elevMax);
      return;
    }
    if (siege) {
      // The arena scrolls both ways
      sim.camX = clampCam(sim.camX + e.deltaX * 0.6);
      sim.camY = clampCamY(sim.camY + e.deltaY * 0.6);
    } else {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      sim.camX = clampCam(sim.camX + delta * 0.6);
    }
    sim.camManualTimer = 3.5;
  };

  /** THIRD PERSON: the Barracks the hero stands next to (close enough for F), if any. */
  const tpsBarracksNear = () => {
    const sim = simRef.current;
    const h = sim.units.find((u) => u.isHero && u.hp > 0 && u.state !== 'dying');
    if (!h) return null;
    let best: InternalUnit | null = null;
    let bestD = TPS_BARRACKS_REACH;
    for (const b of sim.units) {
      if (b.subType !== 'barracks' || b.hp <= 0 || b.state === 'dying' || b.state === 'corpse') continue;
      const d = Math.hypot(b.x - h.x, (b.y - h.y) * DEPTH_W);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  };
  /** A living Barracks by id (null once it was sold or destroyed). */
  const findBarracks = (id: string | null) => {
    if (!id) return null;
    const b = simRef.current.units.find((u) => u.id === id);
    return b && b.subType === 'barracks' && b.hp > 0 && b.state !== 'dying' && b.state !== 'corpse' ? b : null;
  };
  const closeBarracksMenu = () => {
    if (!barracksMenuRef.current) return;
    barracksMenuRef.current = null;
    setBarracksMenu(null);
    tpsLockMouse(); // THIRD PERSON: the game takes the mouse back
  };
  /** THIRD PERSON: the game holds the mouse (only from a click or key press; never over a menu). */
  const tpsLockMouse = () => {
    const canvas = canvasRef.current;
    if (!thirdPerson || !tpsUseLock() || !canvas || document.pointerLockElement === canvas) return;
    if (barracksMenuRef.current) return;
    try {
      const r = canvas.requestPointerLock() as unknown;
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {});
    } catch {
      // (not from a click / key press: the next click takes the mouse)
    }
  };
  /** Shows the panel of the Barracks with that id (nothing happens for any other structure). */
  const openBarracksMenu = (id: string) => {
    const b = findBarracks(id);
    if (!b) return;
    barracksMenuRef.current = b.id;
    let squad = 0;
    for (const o of simRef.current.units) {
      if (o.homeId === b.id && o.team === 'survivor' && o.hp > 0 && o.state !== 'dying' && o.state !== 'corpse') squad++;
    }
    const next = {
      id: b.id,
      produces: b.produces ?? BARRACKS_UNITS[0],
      on: b.prodOn !== false,
      level: b.level,
      squad,
      state: b.prodOn === false ? ('off' as const) : b.prodState ?? ('on' as const),
    };
    // (called every few frames while the panel is open: only re-render when something changed)
    setBarracksMenu((prev) =>
      prev &&
      prev.id === next.id &&
      prev.produces === next.produces &&
      prev.on === next.on &&
      prev.level === next.level &&
      prev.squad === next.squad &&
      prev.state === next.state
        ? prev
        : next
    );
  };
  /** Panel: the open Barracks trains another troop from now on (training starts over). */
  const setBarracksTroop = (troop: SurvivorType) => {
    const b = findBarracks(barracksMenuRef.current);
    if (!b) return closeBarracksMenu();
    if (b.produces !== troop) {
      b.produces = troop;
      b.prodTimer = 0;
      soundFX.playUnitSpawn();
      addFloatingText(`▶ ${SHORT_UNIT_NAMES[troop].toUpperCase()}`, b.x, b.y, 44, '#bef264', true);
    }
    openBarracksMenu(b.id);
  };
  /** Panel: switches the open Barracks on / off (off = it trains nothing and spends nothing). */
  const toggleBarracksPower = () => {
    const b = findBarracks(barracksMenuRef.current);
    if (!b) return closeBarracksMenu();
    b.prodOn = b.prodOn === false;
    soundFX.playUnitSpawn();
    addFloatingText(b.prodOn ? 'ENCENDIDO' : 'APAGADO', b.x, b.y, 44, b.prodOn ? '#4ade80' : '#f87171', true);
    openBarracksMenu(b.id);
  };

  /** A finger went down to shoot at the world point (x, y): one shot per tap, holding keeps firing. */
  const heroFirePress = (pointerId: number, x: number, y: number) => {
    const sim = simRef.current;
    sim.heroFirePointers.set(pointerId, performance.now());
    sim.heroAimPoint = { x, y };
    const hw = HERO_WEAPONS[sim.heroWeapon];
    if (hw.magSize > 0 && sim.heroAmmo[hw.id] <= 0 && sim.heroReload <= 0) {
      requestHeroReload(); // empty magazine: the tap reloads
    } else if (sim.heroReload > 0 && !(hw.reloadPerShell && sim.heroAmmo[hw.id] > 0)) {
      // Reloading: ignore the tap (it must not fire by itself when the reload ends)
    } else {
      sim.heroFireLock = false; // a fresh press after reloading
      sim.heroTapAttack = true; // every tap fires one shot; holding keeps firing
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = getLogicalCoords(e.clientX, e.clientY);
    const sim = simRef.current;
    const capture = () => {
      try {
        (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    // Minimap tap / drag: jump the camera to that part of the battlefield
    if (
      coords.sx >= MINIMAP.x - 4 &&
      coords.sx <= MINIMAP.x + MINIMAP.w + 4 &&
      coords.sy >= MINIMAP.y - 6 &&
      coords.sy <= MINIMAP.y + MINIMAP.h + 6
    ) {
      jumpCameraToMinimap(coords.sx, coords.sy);
      sim.minimapPointer = e.pointerId;
      capture();
      return;
    }

    if (thirdPerson) {
      const canvas = canvasRef.current;
      const locked = !!canvas && document.pointerLockElement === canvas;
      if (e.pointerType === 'mouse' || e.pointerType === 'pen' || locked) {
        // THIRD PERSON, mouse: the first click makes the game hold the mouse (it then turns the
        // camera and never leaves the window); after that a click fires / taps at the crosshair
        setShowControlsHint(false);
        if (!locked && tpsUseLock() && e.pointerType === 'mouse' && !barracksMenuRef.current && !sim.draggingItem) {
          tpsLockMouse();
          return;
        }
      } else if (!sim.draggingItem && coords.sx >= LOGICAL_WIDTH * 0.4) {
        // THIRD PERSON, touch: a finger on the right turns the camera (a still tap taps there)
        sim.tpDrag = {
          pointerId: e.pointerId,
          lx: coords.sx,
          ly: coords.sy,
          moved: 0,
          at: performance.now(),
          sx: coords.sx,
          sy: coords.sy,
        };
        setShowControlsHint(false);
        capture();
        return;
      }
    }

    // Armed Turret / Tesla Coil / structure: the press shows its outline under the finger, which
    // can still be slid to the exact spot; it is installed where the finger lifts (a plain tap
    // or click installs it right there)
    if (sim.placingUnit && !thirdPerson) {
      if (coords.sy >= 72) {
        sim.mouseLogical = { x: coords.x, y: coords.y, insideRoad: true };
        sim.placePointer = e.pointerId;
        capture();
      }
      return;
    }

    // 2-Tap Tactical Item System: 2nd tap on battlefield drops selected item at tapped location!
    if (sim.draggingItem) {
      if (coords.sy >= 72) {
        sim.mouseLogical = { x: coords.x, y: coords.y, insideRoad: true };
        deployTacticalItem(sim.draggingItem, coords.x, coords.y);
      }
      return;
    }

    sim.mouseLogical = { x: coords.x, y: coords.y, insideRoad: coords.insideRoad };
    if (thirdPerson) tpsCollectAt(coords.sx, coords.sy);
    else tryCollectPickupsAt(coords.x, coords.y);

    // Tactical Counterplay: Tapping a deployed Red Barrel detonates it on command!
    const tapCam = thirdPerson ? tpsCam() : null;
    const clickedRedBarrelIdx = sim.obstacles.findIndex(
      (o) =>
        o.type === 'red_barrel' &&
        (tapCam
          ? tpsNear(tapCam, o.x, o.y, 10, 20, coords.sx, coords.sy)
          : Math.hypot(o.x - coords.x, o.y - 10 - coords.y) <= 22 * TAP)
    );
    if (clickedRedBarrelIdx !== -1) {
      const rb = sim.obstacles[clickedRedBarrelIdx];
      sim.obstacles.splice(clickedRedBarrelIdx, 1);
      triggerExplosion(rb.x, rb.y, 54, 18, true, 78);
      return;
    }

    // SELL, step 2: the sell tag above a selected structure was tapped → sell it
    if (sim.sellTarget) {
      const tag = getSellTag();
      const tpTag = thirdPerson ? tpsSellTagAt() : null;
      if (
        tpTag
          ? Math.abs(coords.sx - tpTag.sx) <= SELL_TAG.hitW && Math.abs(coords.sy - tpTag.sy) <= SELL_TAG.hitH
          : tag &&
            Math.abs(coords.x - tag.x) <= SELL_TAG.hitW * TAP &&
            Math.abs(coords.y - tag.y) <= SELL_TAG.hitH * TAP
      ) {
        sellSelectedStructure();
        return;
      }
      sim.sellTarget = null; // tapping anywhere else hides the tag
    }
    closeBarracksMenu(); // (a tap on the Barracks itself opens it again on release)
    // SELL, step 1: remember a tap that starts on a fixed structure (the tag shows on release)
    {
      const struct =
        sim.phase !== 'combat'
          ? null
          : thirdPerson
            ? findStructureAtScreen(coords.sx, coords.sy)
            : findStructureAt(coords.x, coords.y);
      sim.structTap = struct
        ? { ...struct, pointerId: e.pointerId, at: performance.now(), sx: coords.sx, sy: coords.sy }
        : null;
    }

    // HERO CONTROLS: hold the left half to move (virtual joystick), tap / hold the right half to attack
    if (heroAlive()) {
      setShowControlsHint(false);
      setWeaponMenu(null);
      // Joystick only on the far-left 40% and only if no finger is already moving the hero:
      // while retreating, a second touch anywhere (even behind / diagonal) always shoots
      if (
        !(thirdPerson && e.pointerType !== 'touch') &&
        !sim.heroJoy.active &&
        !sim.heroJoyPending &&
        coords.sx < LOGICAL_WIDTH * 0.4
      ) {
        if (siege && !thirdPerson) {
          // SIEGE: infected come from the left too, so this zone also shoots. Sliding the finger
          // moves the hero; a tap or a still hold shoots where it touched (decided on move / up / step)
          sim.heroJoyPending = {
            pointerId: e.pointerId,
            at: performance.now(),
            sx: coords.sx,
            sy: coords.sy,
            x: coords.x,
            y: coords.y,
          };
        } else {
          sim.heroJoy = { active: true, pointerId: e.pointerId, ox: coords.sx, oy: coords.sy, dx: 0, dy: 0 };
        }
      } else {
        heroFirePress(e.pointerId, coords.x, coords.y);
      }
      capture();
      return;
    }

    const clickedSurvivor = sim.units.find(
      (u) =>
        u.team === 'survivor' &&
        u.state !== 'corpse' &&
        Math.hypot(u.x - coords.x, u.y - 14 - coords.y) <= 24 * TAP
    );
    if (clickedSurvivor) {
      sim.units.forEach((u) => (u.isPlayerControlled = u.id === clickedSurvivor.id));
      sim.selectedUnitId = clickedSurvivor.id;
    }
  };

  // Main 60 FPS Simulation & Multi-Layer Render Loop
  useEffect(() => {
    initDecalCanvas();
    window.setTimeout(() => setShowControlsHint(false), 7000);

    // Fair Campaign-Tier Scaled Opening Guard across Main, North & South routes!
    const tier = (mission.campaignTier || mission.id) + (ultra ? ULTRA.tierBonus : 0);
    simRef.current.units = [];
    // Opening guard: on the highway it waits down the road; in SIEGE it surrounds the bus
    let guardN = 0;
    const guard = (type: ZombieType, x: number, y: number) => {
      if (!siege) {
        spawnZombie(type, x + GUARD_SHIFT, guardY(y));
        return;
      }
      // Far out to the east and west (the long way in), so the opening is as fair as on the highway
      const a =
        (guardN % 2 === 0 ? 0 : Math.PI) +
        ((((guardN * 37 + mission.id * 11) % 60) - 30) * Math.PI) / 165;
      const rim = siegeEdgePoint(a);
      const k = 0.72 + ((guardN * 5) % 4) * 0.035;
      guardN += 1;
      spawnZombie(
        type,
        clampN(BUS_CX + (rim.x - BUS_CX) * k, 20, WORLD_WIDTH - 20),
        clampN(BUS_CY + (rim.y - BUS_CY) * k, ROAD_Y_MIN + 8, ROAD_Y_MAX - 8)
      );
    };
    if (tier === 1) {
      // Staggered 105px apart so player's first Redneck fights 1v1 cleanly!
      guard('walker', 485, 212);
      guard('walker', 590, 248);
    } else if (tier === 2) {
      guard('walker', 490, 210);
      guard('walker', 555, 250);
      guard('runner', 595, 228);
    } else if (tier === 3) {
      guard('walker', 490, 208);
      guard('walker', 545, 250);
      guard('runner', 585, 224);
      guard(mission.skeletonAmbush ? 'skeleton' : 'walker', 520, 236);
    } else if (tier === 4) {
      guard('walker', 495, 212);
      guard('walker', 545, 252);
      guard('runner', 575, 222);
      guard(mission.zombiePool.includes('armored') ? 'armored' : 'runner', 598, 240);
    } else if (tier <= 6) {
      guard('walker', 495, 208);
      guard('runner', 540, 248);
      guard('crit_zombie', 575, 220);
      guard('armored', 598, 242);
    } else if (tier <= 9) {
      guard('walker', 490, 208);
      guard('runner', 532, 248);
      guard('crit_zombie', 562, 218);
      guard('armored', 585, 252);
      guard('bloated', 602, 232);
    } else {
      guard('runner', 495, 210);
      guard('runner', 532, 250);
      guard('crit_zombie', 564, 220);
      guard('armored', 586, 252);
      guard('bloated', 602, 232);
    }

    // The opening guard is part of the mission's enemy total
    simRef.current.enemiesToSpawn = Math.max(
      0,
      simRef.current.enemiesToSpawn - simRef.current.units.filter((zz) => zz.team === 'zombie').length
    );
    spawnHero();

    const sector = tier <= 3 ? 1 : tier <= 6 ? 2 : tier <= 9 ? 3 : 4;
    const maxActiveBase =
      (tier === 1 ? 7 : sector === 1 ? 8 : sector === 2 ? 10 : sector === 3 ? 12 : 15) +
      (ultra ? ULTRA.maxZombiesBonus : 0);
    // FORTRESS raises this cap a little with every horde
    let maxActiveZombies = maxActiveBase;

    /**
     * Campaign: the Infested Bus drives in once this much of the mission's enemy force is left
     * (counted after the opening guard, which already took its share: about mid-mission).
     */
    const infestedBusAt = Math.round(simRef.current.enemiesToSpawn * 0.4);
    /** Sends an INFESTED BUS in: from any side in SIEGE, from the far end of a lane on the highway. */
    const sendInfestedBus = () => {
      if (siege) spawnZombie('infested_bus');
      else {
        spawnZombie(
          'infested_bus',
          simRef.current.barricadeX - 10,
          ROAD_Y_MIN + 140 + Math.random() * (ROAD_Y_MAX - ROAD_Y_MIN - 150)
        );
      }
    };

    /** Enemy variety unlocked along the campaign, and by the hordes of FORTRESS (dogs → ... → screamers). */
    const unlockedExtras = (): ZombieType[] => {
      // ULTRA unleashes the classic extra types from the very first mission
      const vTier = tier + (fortress ? simRef.current.fortressHorde : 0);
      const out: ZombieType[] = [];
      if (ultra || vTier >= 3) out.push('zombie_dog');
      if (ultra || vTier >= 4) out.push('zombie_raptor');
      if (ultra || vTier >= 5) out.push('acid_spitter');
      if (vTier >= 5) out.push('kamikaze');
      if (vTier >= 6) out.push('leaper');
      if (ultra || vTier >= 7) out.push('flyer');
      if (vTier >= 8) out.push('brute');
      if (vTier >= 9) out.push('screamer');
      return out;
    };

    /** Director spawns draw from the mission's enemy budget; returns false once it is spent. */
    const spawnB = (type: ZombieType, x?: number, y?: number) => {
      const sim = simRef.current;
      if (sim.enemiesToSpawn <= 0) return false;
      sim.enemiesToSpawn -= 1;
      spawnZombie(type, x, y);
      return true;
    };

    // Damage the enemy barricade (shared by squad units and the hero): defenders, XP, final ram
    const damageEnemyBarricade = (dmg: number, y: number) => {
      const sim = simRef.current;
      if (sim.barricadeHp <= 0 || sim.phase !== 'combat') return;
      sim.barricadeHp = Math.max(0, sim.barricadeHp - dmg);
      sim.barricadeShake = 0.25;
      addFloatingText(`${dmg}`, sim.barricadeX - 18, y, 22, '#fde047', true, 'WACK!');

      // Sector-Scaled Barricade Breach Defenders (NO Armored wall in Sector 1!)
      const thresholds =
        mission.id === 1 ? [0.5] : sector === 1 || sector === 2 ? [0.65, 0.3] : [0.7, 0.45, 0.2];
      const nextThresh = thresholds[sim.barricadeThresholdIdx];
      if (
        nextThresh !== undefined &&
        sim.barricadeHp > 0 &&
        sim.barricadeHp / sim.maxBarricadeHp <= nextThresh
      ) {
        sim.barricadeThresholdIdx += 1;
        sim.screenShake = 6;
        addFloatingText('¡DEFENSORES!', sim.barricadeX - 48, 195, 24, '#ef4444', true);
        if (mission.id === 1) {
          spawnZombie('walker', sim.barricadeX - 16);
          spawnZombie('walker', sim.barricadeX - 32);
        } else if (sector === 1) {
          spawnZombie('walker', sim.barricadeX - 16);
          spawnZombie('runner', sim.barricadeX - 30);
        } else if (sector === 2) {
          spawnZombie('runner', sim.barricadeX - 16);
          spawnZombie(sim.barricadeThresholdIdx === 1 ? 'armored' : 'crit_zombie', sim.barricadeX - 30);
        } else {
          spawnZombie('runner', sim.barricadeX - 14);
          spawnZombie('crit_zombie', sim.barricadeX - 28);
          spawnZombie('armored', sim.barricadeX - 20);
        }
      }

      // Award +20 XP once when Barricade drops to <= 50% HP!
      if (!sim.barricadeHalfXpAwarded && sim.barricadeHp > 0 && sim.barricadeHp <= sim.maxBarricadeHp * 0.5) {
        sim.barricadeHalfXpAwarded = true;
        awardCommanderXp(20);
        addFloatingText('+20 XP BRECHA', sim.barricadeX - 36, 172, 22, '#38bdf8', true);
      }

      if (sim.barricadeHp <= 0 && sim.phase === 'combat') {
        sim.phase = 'bus_ramming';
        soundFX.playExplosion();
        soundFX.playBusEngineRam();
        sim.screenShake = 10;
        const integrityBonus =
          sim.busHp >= sim.maxBusHp * 0.85 ? 30 : sim.busHp >= sim.maxBusHp * 0.45 ? 20 : 10;
        awardCommanderXp(35 + integrityBonus);
      }
    };

    // HERO 360° AIM: the nearest zombie in range in ANY direction (up, down, ahead, behind).
    // With no enemy in range the hero always aims FORWARD (toward the enemy barricade) —
    // walking back to the bus never turns the gun around unless an enemy is on that side.
    /**
     * THIRD PERSON: the infected the hero's automatic sight picks — the nearest within reach,
     * favouring what is in view of the camera and the one it is already on.
     */
    const tpsAutoTarget = (u: InternalUnit, range: number, allowFlyers: boolean): InternalUnit | null => {
      const sim = simRef.current;
      const fx = Math.cos(sim.tpYaw);
      const fz = Math.sin(sim.tpYaw);
      const cam = tpsCam();
      range = Math.min(range, TPS_VIEW.range);
      let best: InternalUnit | null = null;
      let bestScore = Infinity;
      for (const z of sim.units) {
        if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying' || z.state === 'emerging') {
          continue;
        }
        if (!allowFlyers && z.isFlying) continue;
        const zp = bodyPt(z, u.x, u.y);
        const d = Math.hypot(zp.x - u.x, (zp.y - u.y) * 1.2);
        if (d > range) continue;
        // Only what can be seen: on screen and not lost in the haze
        const sp = tpsProject(cam, z.x, z.y, (z.isFlying ? FLYER_HOVER_Z : 0) + (z.vehicle ? 38 : 18));
        if (!sp || sp.z > TPS_VIEW.depth || sp.sx < -6 || sp.sx > LOGICAL_WIDTH + 6 || sp.sy < 8 || sp.sy > LOGICAL_HEIGHT) {
          continue;
        }
        const gx = zp.x - u.x;
        const gz = (zp.y - u.y) * DEPTH_W;
        const gl = Math.hypot(gx, gz);
        const inView = gl < 1 || (gx * fx + gz * fz) / gl >= TPS_AIM.cone;
        let score = d * (inView ? 1 : TPS_AIM.behind);
        if (z.id === sim.tpTargetId) score *= TPS_AIM.keepBonus;
        if (score < bestScore) {
          bestScore = score;
          best = z;
        }
      }
      return best;
    };

    const heroAim = (u: InternalUnit, range: number, allowFlyers: boolean) => {
      const sim = simRef.current;
      if (thirdPerson) range = Math.min(range, TPS_VIEW.range);
      const gunYManual = u.y - HERO_MUZZLE_Z;
      const ap = sim.heroAimPoint;
      if (ap) {
        // MANUAL AIM: shoot toward the touched point in any direction, enemies or not.
        // The first zombie lying along that line (within range) takes the hit.
        const adx = ap.x - u.x;
        const facing: 1 | -1 = adx >= 0 ? 1 : -1;
        const pitch = Math.max(-1.35, Math.min(1.35, Math.atan2(ap.y - gunYManual, Math.max(8, Math.abs(adx)))));
        const dirX = facing * Math.cos(pitch);
        const dirY = Math.sin(pitch);
        let hit: InternalUnit | null = null;
        let hitT = Infinity;
        let hitVisY = 0;
        for (const z of sim.units) {
          if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying') continue;
          if (!allowFlyers && z.isFlying) continue;
          // (the Infested Bus is hit anywhere along its hull, which stands ~40 px tall)
          const zx = z.vehicle ? clampN(u.x, z.x - INFESTED_BUS.hw, z.x + INFESTED_BUS.hw) : z.x;
          const zVisY = z.vehicle ? z.y - 38 : z.y - 15 - (z.isFlying ? FLYER_HOVER_Z * 0.7 : 0);
          const vx = zx - u.x;
          const vy = zVisY - gunYManual;
          const t = vx * dirX + vy * dirY; // distance along the shot
          const perp = Math.abs(vx * dirY - vy * dirX); // distance off the line
          if (t >= -4 && t <= range && perp <= (z.vehicle ? 44 : 16) && t < hitT) {
            hitT = t;
            hit = z;
            hitVisY = zVisY;
          }
        }
        return { target: hit, facing, pitch, tVisY: hitVisY };
      }
      let target: InternalUnit | null = null;
      let bestD = Infinity;
      for (const z of sim.units) {
        if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying') continue;
        if (!allowFlyers && z.isFlying) continue;
        const zp = bodyPt(z, u.x, u.y);
        const d = Math.hypot(zp.x - u.x, (zp.y - u.y) * 1.2);
        if (d <= range && d < bestD) {
          bestD = d;
          target = z;
        }
      }
      const gunY = u.y - HERO_MUZZLE_Z; // screen-space height of the gun
      if (target) {
        const tVisY = target.y - 15 - (target.isFlying ? FLYER_HOVER_Z * 0.7 : 0);
        const dx = target.x - u.x;
        const facing: 1 | -1 = dx >= 0 ? 1 : -1;
        const pitch = Math.max(-1.15, Math.min(1.15, Math.atan2(tVisY - gunY, Math.max(10, Math.abs(dx)))));
        return { target, facing, pitch, tVisY };
      }
      // No target: forward, tilted up/down by the joystick (or W/S) so you can sweep lanes
      const keys = sim.keysPressed;
      const vy = sim.heroJoy.active
        ? sim.heroJoy.dy
        : (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
      // (SIEGE has no "forward": the hero keeps looking where it was looking)
      return { target: null, facing: (siege ? u.facing : 1) as 1 | -1, pitch: vy * 0.55, tVisY: 0 };
    };

    const heroHit = (z: InternalUnit, dmg: number, knock: number, dir: number, sub = 'WACK!') => {
      z.hp -= dmg;
      z.whiteFlashTimer = 0.1;
      z.vx += dir * knock;
      spawnBloodParticles(z.x, z.y, 12, 10, z.subType === 'bloated');
      addFloatingText(`${dmg}?`, z.x, z.y, 22, '#fde047', true, sub);
    };

    const barricadeInReach = (u: InternalUnit, range: number) => {
      const sim = simRef.current;
      return u.facing === 1 && sim.barricadeHp > 0 && sim.barricadeX - u.x <= range + 10;
    };

    /**
     * THIRD PERSON attack: everything goes straight from the hero toward what its sight is on (or
     * ahead, the way the camera looks), measured on the ground in 3D — not along the side-view lines
     * of the road game. Bullets hit the first infected on that line, blasts and pellets push the
     * infected back along the shot.
     */
    const heroAttackTps = (u: InternalUnit, w: (typeof HERO_WEAPONS)[keyof typeof HERO_WEAPONS], base: number) => {
      const sim = simRef.current;
      const alive = (z: InternalUnit) =>
        z.team === 'zombie' && z.hp > 0 && z.state !== 'corpse' && z.state !== 'dying' && z.state !== 'emerging';
      const t = sim.tpTargetId ? sim.units.find((z) => z.id === sim.tpTargetId && alive(z)) ?? null : null;
      const bodyZ = (z: InternalUnit) => (z.isFlying ? FLYER_HOVER_Z * 0.7 : 0) + (z.vehicle ? 38 : 15);
      let gx = Math.cos(sim.tpYaw);
      let gz = Math.sin(sim.tpYaw);
      let tDist = 0;
      if (t) {
        const bp = bodyPt(t, u.x, u.y);
        gx = bp.x - u.x;
        gz = (bp.y - u.y) * DEPTH_W;
        tDist = Math.hypot(gx, gz);
      }
      const gl = Math.hypot(gx, gz) || 1;
      const dx = gx / gl;
      const dz = gz / gl;
      const side: 1 | -1 = dx >= 0 ? 1 : -1;
      u.facing = side;
      sim.heroAimTimer = 0.5;
      const range = Math.min(w.range, TPS_VIEW.range);
      /** A point `d` along the shot, on the ground (world coordinates). */
      const at = (d: number) => ({ x: u.x + dx * d, y: u.y + (dz * d) / DEPTH_W });
      // Shots leave from the tip of the gun as it is drawn (else a little ahead of the hero)
      const tm = sim.tpMuzzle && sim.time - sim.tpMuzzle.t < 0.3 ? sim.tpMuzzle : null;
      const tip = tm ? tpsUnproject(tpsCam(), tm.sx, tm.sy, tm.zc) : null;
      const muzzle = tip ? { x: tip.x, y: tip.y } : at(12);
      const muzzleZ = tip ? clampN(tip.h, 4, 90) : HERO_MUZZLE_Z;
      const hit = (z: InternalUnit, dmg: number, knock: number, sub?: string) => {
        heroHit(z, dmg, knock, dx, sub);
        z.vy += (dz * knock) / DEPTH_W;
      };
      /** Tracer (and spent shell) from the gun to a point in 3D. */
      const shoot = (ex: number, ey: number, ez: number, kind: 'shotgun' | 'sniper' | 'rifle' | 'rapid') => {
        const n0 = sim.tracers.length;
        spawnWeaponTracerAndShell(u.x, u.y, HERO_MUZZLE_Z, ex, ey, side, kind);
        for (let i = n0; i < sim.tracers.length; i++) {
          const spread = kind === 'shotgun';
          sim.tracers[i].tp = {
            x1: muzzle.x,
            y1: muzzle.y,
            z1: muzzleZ,
            x2: ex + (spread ? (Math.random() - 0.5) * 30 : 0),
            y2: ey + (spread ? (Math.random() - 0.5) * 20 : 0),
            z2: ez + (spread ? (Math.random() - 0.5) * 16 : 0),
            hero: true,
          };
        }
      };
      /** The first infected standing on the line of fire, up to `maxD`. */
      const firstOnLine = (maxD: number, halfW: number, flyers: boolean) => {
        let best: InternalUnit | null = null;
        let bestAlong = Infinity;
        for (const z of sim.units) {
          if (!alive(z) || (!flyers && z.isFlying)) continue;
          const bp = bodyPt(z, u.x, u.y);
          const vx = bp.x - u.x;
          const vz = (bp.y - u.y) * DEPTH_W;
          const along = vx * dx + vz * dz;
          const perp = Math.abs(vx * dz - vz * dx);
          if (along > -6 && along <= maxD && perp <= halfW && along < bestAlong) {
            best = z;
            bestAlong = along;
          }
        }
        return best;
      };

      if (w.category === 'melee') {
        // A swing in front of the hero, toward its sight
        let hits = 0;
        for (const z of sim.units) {
          if (!alive(z) || z.isFlying) continue;
          const bp = bodyPt(z, u.x, u.y);
          const vx = bp.x - u.x;
          const vz = (bp.y - u.y) * DEPTH_W;
          const along = vx * dx + vz * dz;
          if (along >= -6 && along <= w.range + 6 && Math.abs(vx * dz - vz * dx) <= 34) {
            hit(z, Math.round(base), w.knockback, w.id === 'chainsaw' ? 'RRRR!' : 'SLASH!');
            hits++;
          }
        }
        if (hits > 0 && w.id !== 'chainsaw') sim.hitStopTimer = 0.03;
        return;
      }

      if (w.projectile === 'arrow' || w.projectile === 'rocket') {
        const speed = w.projectileSpeed ?? 400;
        sim.heroShots.push({
          kind: w.projectile,
          x: muzzle.x,
          y: muzzle.y,
          z: muzzleZ,
          vx: dx * speed,
          vy: (dz * speed) / DEPTH_W,
          dmg: Math.round(base),
          range,
          traveled: 0,
          pierce: w.pierce ?? 1,
          hitIds: [],
          blast: w.blastRadius ?? 0,
          sx: 0,
          sy: 0,
          tx: 0,
          ty: 0,
          t: 0,
          dur: 0,
        });
        if (w.projectile === 'rocket') sim.screenShake = Math.max(sim.screenShake, 3);
        return;
      }

      if (w.projectile === 'grenade') {
        const land = t ? { x: t.x, y: t.y } : at(Math.min(range, 170));
        const tx = land.x;
        const ty = Math.max(ROAD_Y_MIN, Math.min(ROAD_Y_MAX, land.y));
        sim.heroShots.push({
          kind: 'grenade',
          skin: w.id === 'molotov' ? 'molotov' : w.id === 'dynamite' ? 'dynamite' : undefined,
          fire: w.leavesFire,
          x: u.x,
          y: u.y,
          z: HERO_MUZZLE_Z,
          vx: side,
          vy: 0,
          dmg: Math.round(base),
          range: w.range,
          traveled: 0,
          pierce: 0,
          hitIds: [],
          blast: w.blastRadius ?? 50,
          sx: u.x,
          sy: u.y,
          tx,
          ty,
          t: 0,
          dur: 0.45 + Math.min(0.4, Math.hypot(tx - u.x, (ty - u.y) * DEPTH_W) / 420),
        });
        return;
      }

      if (w.pellets && w.pellets > 1) {
        // Shotgun cone along the shot: closer = more pellets land
        const end = at(range * 0.7);
        shoot(end.x, end.y, HERO_MUZZLE_Z - 4, 'shotgun');
        collectPickupsOnSegment(u.x, u.y, end.x, end.y, 30);
        const cosCone = Math.cos(0.3);
        for (const z of sim.units) {
          if (!alive(z)) continue;
          const bp = bodyPt(z, u.x, u.y);
          const vx = bp.x - u.x;
          const vz = (bp.y - u.y) * DEPTH_W;
          const dist = Math.hypot(vx, vz);
          if (dist > range + 10) continue;
          if (dist < 22 || (vx * dx + vz * dz) / Math.max(1, dist) >= cosCone) {
            const landed = dist < range * 0.5 ? w.pellets : Math.ceil(w.pellets * 0.55);
            hit(z, Math.round(base * landed * (1 - z.bulletResist * 0.6)), w.knockback);
          }
        }
        sim.screenShake = Math.max(sim.screenShake, 2.4);
        return;
      }

      // Hitscan firearms (pistols, rifles, SMG): the first infected on the line takes it
      const kind = w.id === 'sniper' ? 'sniper' : w.id === 'pistol' || w.id === 'dual_pistol' ? 'rifle' : 'rapid';
      const victim = firstOnLine(t ? tDist + 6 : range, 13, true) ?? t;
      if (victim) {
        const bp = bodyPt(victim, u.x, u.y);
        shoot(bp.x, bp.y, bodyZ(victim) + (Math.random() - 0.5) * 3, kind);
        collectPickupsOnSegment(u.x, u.y, bp.x, bp.y);
        const dmg = Math.max(1, Math.round(base * (w.ignoresArmor ? 1 : 1 - victim.bulletResist * 0.7)));
        hit(victim, dmg, w.knockback, w.ignoresArmor ? 'HEADSHOT!' : undefined);
      } else {
        const end = at(range);
        shoot(end.x, end.y, HERO_MUZZLE_Z - 3, kind);
        collectPickupsOnSegment(u.x, u.y, end.x, end.y);
      }
      sim.screenShake = Math.max(sim.screenShake, w.id === 'sniper' ? 3 : w.id === 'ak47' ? 1.4 : 0.6);
    };

    /** One attack with the hero's current weapon (aimed in any direction). */
    const heroAttack = (u: InternalUnit) => {
      const sim = simRef.current;
      const w = HERO_WEAPONS[sim.heroWeapon];
      const outfit = heroOutfitCfg();
      const base =
        w.damage *
        heroDamageMult(sim.commanderLevel) *
        (w.category === 'melee' ? outfit.meleeDamageMult : outfit.rangedDamageMult);
      if (w.magSize > 0 && sim.heroAmmo[w.id] <= 0) {
        // Empty: dry-fire click, the player has to tap the right side to reload
        sim.heroCd = 0.3;
        soundFX.playHeroReload('dry');
        if (sim.heroDryFireCd <= 0) {
          sim.heroDryFireCd = 1.2;
          addFloatingText('¡SIN BALAS! TOCA PARA RECARGAR', u.x, u.y, 40, '#f87171', true);
        }
        return;
      }
      // THROWN weapons fired from the keyboard (J / K: no touched spot to throw at) pick their own
      // target, so with nothing in throwing range they are kept instead of wasted on empty ground
      if (w.projectile === 'grenade' && !sim.heroAimPoint) {
        const wallInReach = !siege && sim.barricadeHp > 0 && sim.barricadeX - u.x <= w.range + 10;
        if (!heroAim(u, w.range, true).target && !wallInReach) {
          sim.heroCd = 0.12;
          if (sim.heroDryFireCd <= 0) {
            sim.heroDryFireCd = 1.4;
            addFloatingText('SIN ENEMIGOS A TIRO', u.x, u.y, 40, '#fbbf24', true);
          }
          return;
        }
      }
      u.state = 'attack';
      u.attackProgress = 0;
      sim.heroCd = w.cooldown;
      soundFX.playHeroWeapon(w.id);
      scareCrows();

      if (w.magSize > 0) {
        sim.heroAmmo[w.id] = Math.max(0, sim.heroAmmo[w.id] - 1);
      }
      if (thirdPerson) {
        heroAttackTps(u, w, base);
        return;
      }

      if (w.category === 'melee') {
        // Turn toward the closest ground zombie within reach on either side, then cleave
        const near = heroAim(u, w.range + 30, false);
        if (near.target || sim.heroAimPoint) u.facing = near.facing;
        u.heroAim = 0;
        sim.heroAimTimer = 0.35;
        let hits = 0;
        for (const z of sim.units) {
          if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying' || z.isFlying) continue;
          const dx = (z.x - u.x) * u.facing;
          if (dx >= -6 && dx <= w.range && Math.abs(z.y - u.y) <= 28) {
            heroHit(z, Math.round(base), w.knockback, u.facing, w.id === 'chainsaw' ? 'RRRR!' : 'SLASH!');
            hits++;
          }
        }
        if (hits > 0) {
          if (w.id !== 'chainsaw') sim.hitStopTimer = 0.03;
        } else if (barricadeInReach(u, w.range)) damageEnemyBarricade(Math.round(base * 1.2), u.y);
        return;
      }

      // Aim: face the target (or forward) and rotate the gun arm to its pitch
      const aim = heroAim(u, w.projectile === 'grenade' ? w.range : w.range, true);
      u.facing = aim.facing;
      u.heroAim = aim.pitch;
      sim.heroAimTimer = 0.5;
      const cosP = Math.cos(aim.pitch);
      const sinP = Math.sin(aim.pitch);
      // Muzzle in world/screen space (the 1.45x hero's gun rotates with the pitch)
      const muzzleX = u.x + u.facing * HERO_MUZZLE_X * cosP;
      const muzzleScreenY = u.y - HERO_MUZZLE_Z + HERO_MUZZLE_X * sinP * 0.6;
      const muzzleZ = u.y - muzzleScreenY;
      const tracer = (endX: number, endScreenY: number, kind: 'shotgun' | 'sniper' | 'rifle' | 'rapid') =>
        spawnWeaponTracerAndShell(muzzleX - u.facing * 13, u.y, muzzleZ, endX, endScreenY + 15, u.facing, kind);

      if (w.projectile === 'arrow' || w.projectile === 'rocket') {
        const speed = w.projectileSpeed ?? 400;
        sim.heroShots.push({
          kind: w.projectile,
          x: muzzleX,
          // Ground lane of the projectile: its drawn height stays at muzzle level
          y: muzzleScreenY + HERO_MUZZLE_Z,
          z: HERO_MUZZLE_Z,
          vx: u.facing * speed * cosP,
          vy: speed * sinP,
          dmg: Math.round(base),
          range: w.range,
          traveled: 0,
          pierce: w.pierce ?? 1,
          hitIds: [],
          blast: w.blastRadius ?? 0,
          sx: 0,
          sy: 0,
          tx: 0,
          ty: 0,
          t: 0,
          dur: 0,
        });
        if (w.projectile === 'rocket') sim.screenShake = Math.max(sim.screenShake, 3);
        return;
      }

      if (w.projectile === 'grenade') {
        const ap = sim.heroAimPoint;
        let tx: number;
        let ty: number;
        if (ap) {
          // Thrown to the touched spot (capped to the throwing range)
          const ddx = ap.x - u.x;
          const ddy = ap.y - u.y;
          const dist = Math.hypot(ddx, ddy) || 1;
          const k = Math.min(1, w.range / dist);
          tx = u.x + ddx * k;
          ty = Math.max(ROAD_Y_MIN, Math.min(ROAD_Y_MAX, u.y + ddy * k));
        } else {
          tx = aim.target ? aim.target.x : u.x + u.facing * 170 * cosP;
          ty = aim.target ? aim.target.y : Math.max(ROAD_Y_MIN, Math.min(ROAD_Y_MAX, u.y + sinP * 150));
        }
        sim.heroShots.push({
          kind: 'grenade',
          skin: w.id === 'molotov' ? 'molotov' : w.id === 'dynamite' ? 'dynamite' : undefined,
          fire: w.leavesFire,
          x: u.x,
          y: u.y,
          z: HERO_MUZZLE_Z,
          vx: u.facing,
          vy: 0,
          dmg: Math.round(base),
          range: w.range,
          traveled: 0,
          pierce: 0,
          hitIds: [],
          blast: w.blastRadius ?? 50,
          sx: u.x + u.facing * 6,
          sy: u.y,
          tx,
          ty,
          t: 0,
          dur: 0.45 + Math.min(0.4, Math.hypot(tx - u.x, ty - u.y) / 420),
        });
        return;
      }

      if (w.pellets && w.pellets > 1) {
        // Shotgun cone along the aim direction: closer = more pellets land
        tracer(muzzleX + u.facing * w.range * 0.7 * cosP, muzzleScreenY + w.range * 0.7 * sinP, 'shotgun');
        collectPickupsOnSegment(muzzleX, u.y, muzzleX + u.facing * w.range * 0.7 * cosP, u.y + w.range * 0.7 * sinP, 30);
        const aimAng = Math.atan2(sinP, u.facing * cosP);
        let hits = 0;
        for (const z of sim.units) {
          if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying') continue;
          const zVisY = z.y - 15 - (z.isFlying ? FLYER_HOVER_Z * 0.7 : 0);
          const vx = z.x - muzzleX;
          const vy = zVisY - muzzleScreenY;
          const dist = Math.hypot(vx, vy);
          if (dist > w.range + 10) continue;
          let diff = Math.abs(Math.atan2(vy, vx) - aimAng);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff <= 0.4 || dist < 18) {
            const landed = dist < w.range * 0.5 ? w.pellets : Math.ceil(w.pellets * 0.55);
            const dmg = Math.round(base * landed * (1 - z.bulletResist * 0.6));
            heroHit(z, dmg, w.knockback, u.facing);
            hits++;
          }
        }
        sim.screenShake = Math.max(sim.screenShake, 2.4);
        if (hits === 0 && barricadeInReach(u, w.range)) damageEnemyBarricade(Math.round(base * w.pellets * 0.6), u.y);
        return;
      }

      // Hitscan firearms (pistols, rifles, SMG)
      const wobble = (Math.random() - 0.5) * (w.spread ?? 0) * 2;
      const kind = w.id === 'sniper' ? 'sniper' : w.id === 'pistol' || w.id === 'dual_pistol' ? 'rifle' : 'rapid';
      if (aim.target) {
        tracer(aim.target.x, aim.tVisY + wobble, kind);
        collectPickupsOnSegment(muzzleX, u.y, aim.target.x, aim.target.y);
        const dmg = Math.max(1, Math.round(base * (w.ignoresArmor ? 1 : 1 - aim.target.bulletResist * 0.7)));
        heroHit(aim.target, dmg, w.knockback, u.facing, w.ignoresArmor ? 'HEADSHOT!' : undefined);
      } else if (barricadeInReach(u, w.range) && Math.abs(aim.pitch) < 0.35) {
        tracer(sim.barricadeX - 8, muzzleScreenY + (sim.barricadeX - 8 - muzzleX) * Math.tan(aim.pitch) + wobble, kind);
        damageEnemyBarricade(Math.round(base * 0.8), u.y);
      } else {
        // No target: the bullet keeps flying until it leaves the field
        const dirX = u.facing * cosP;
        let len = w.range;
        if (dirX > 0.001) len = Math.min(len, (WORLD_WIDTH - muzzleX) / dirX);
        if (dirX < -0.001) len = Math.min(len, -muzzleX / dirX);
        if (sinP > 0.001) len = Math.min(len, (WORLD_HEIGHT - muzzleScreenY) / sinP);
        if (sinP < -0.001) len = Math.min(len, -muzzleScreenY / sinP);
        tracer(muzzleX + dirX * len, muzzleScreenY + sinP * len + wobble * 0.4, kind);
        collectPickupsOnSegment(muzzleX, u.y, muzzleX + dirX * len, u.y + sinP * len);
      }
      sim.screenShake = Math.max(sim.screenShake, w.id === 'sniper' ? 3 : w.id === 'ak47' ? 1.4 : 0.6);
    };

    let animationFrameId: number;
    /** THIRD PERSON: when the decals were last handed to the ground renderer (ms). */
    let tpsDecalAt = 0;
    /**
     * THIRD PERSON frame: sky, the battlefield as a ground plane in perspective (WebGL), and
     * every sprite standing on it as a billboard, far to near, seen from just behind the hero.
     */
    const drawTpsWorld = (ctx: CanvasRenderingContext2D) => {
      const sim = simRef.current;
      const W = LOGICAL_WIDTH;
      const H = LOGICAL_HEIGHT;
      const cam = tpsCam();
      const liveProgress = liveBridgeRef.current.progress;

      // The ground point the crosshair / a free pointer is over moves with the camera
      if (document.pointerLockElement === canvasRef.current) {
        const g = tpsScreenToGround(cam, TPS_CROSS.x, TPS_CROSS.y);
        sim.mouseLogical = { x: g.x, y: g.y, insideRoad: true };
      } else if (sim.tpPointer && sim.draggingItem) {
        const g = tpsScreenToGround(cam, sim.tpPointer.sx, sim.tpPointer.sy);
        sim.mouseLogical = { x: g.x, y: g.y, insideRoad: true };
      }
      // An armed structure stands in front of the hero
      if (sim.placingUnit) {
        const spot = tpsPlaceSpots(sim.placingUnit)[0];
        sim.mouseLogical = { x: spot.x, y: spot.y, insideRoad: true };
      }

      // SKY and the horizon
      drawTpsSky(ctx, cam, mission.biome, W, H);
      const hz = tpsHorizon(cam);

      // GROUND: the baked battlefield in perspective, hazed toward the horizon
      let ground = tpsGroundRef.current;
      if (!ground) {
        ground = new TpsGround();
        tpsGroundRef.current = ground;
      }
      const fog = tpsFogColor(mission.biome);
      let drewGround = false;
      if (ground.ok && canvasRef.current) {
        ground.setGround(getBakedBiomeCanvas(mission.biome, mission.id, field), WORLD_WIDTH, WORLD_HEIGHT * DEPTH_W);
        const nowMs = performance.now();
        if (decalDirtyRef.current && decalCanvasRef.current && nowMs - tpsDecalAt > 700) {
          ground.setDecals(decalCanvasRef.current);
          decalDirtyRef.current = false;
          tpsDecalAt = nowMs;
        }
        drewGround = ground.render(
          cam,
          canvasRef.current.width,
          canvasRef.current.height,
          W,
          H,
          fog,
          TPS_FOG.near,
          TPS_FOG.far
        );
        if (drewGround) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(-20, Math.max(-20, hz), W + 40, H + 40);
          ctx.clip();
          ctx.drawImage(ground.canvas, 0, 0, W, H);
          ctx.restore();
        }
      }
      if (!drewGround) {
        // (no WebGL: plain earth fading into the haze)
        const g = ctx.createLinearGradient(0, Math.max(0, hz), 0, H);
        g.addColorStop(0, `rgb(${fog[0]}, ${fog[1]}, ${fog[2]})`);
        g.addColorStop(1, '#3f3a2c');
        ctx.fillStyle = g;
        ctx.fillRect(0, Math.max(0, hz), W, H);
      }

      /** A sprite drawn by a world-space renderer around (x, y), stood up at that point. */
      const billboard = (x: number, y: number, draw: () => void, scaleX = 1) => {
        const p = tpsProject(cam, x, y, 0);
        if (!p || p.sx < -260 || p.sx > W + 260 || p.sy < -200) return;
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.scale(p.s * scaleX, p.s);
        ctx.translate(-x, -y);
        draw();
        ctx.restore();
      };
      /** A shape lying on the ground, given as world points (only the part in front is drawn). */
      const groundPath = (pts: { x: number; y: number }[]) => {
        ctx.beginPath();
        let n = 0;
        for (const q of pts) {
          const p = tpsProject(cam, q.x, q.y, 0);
          if (!p) continue;
          if (n === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
          n++;
        }
        ctx.closePath();
        return n >= 3;
      };
      /** Ellipse on the ground in world (x, y) radii. */
      const groundEllipse = (cx: number, cy: number, rx: number, ry: number) => {
        const pts: { x: number; y: number }[] = [];
        for (let k = 0; k < 32; k++) {
          const a = (k / 32) * Math.PI * 2;
          pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
        }
        return groundPath(pts);
      };
      // Units face left / right on screen depending on which way the camera looks
      const flip = -cam.fz >= 0 ? 1 : -1;

      // Golden level-up shockwave spreading over the ground around the bus
      if (sim.levelShockwaveTimer > 0) {
        const prog = 1 - sim.levelShockwaveTimer / 1.15;
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${Math.max(0, 1 - prog) * 0.85})`;
        ctx.lineWidth = 3;
        if (groundEllipse(BUS_CX, BUS_CY, 38 + prog * 460, (38 + prog * 460) / DEPTH_W)) ctx.stroke();
        ctx.restore();
      }
      // Burning ground and acid puddles
      for (const fz of sim.fireZones) billboard(fz.x, fz.y, () => renderFireZone(ctx, fz, sim.time));
      for (const ap of sim.acidPools) billboard(ap.x, ap.y, () => renderAcidPools(ctx, [ap], sim.time));
      // Where the armed tactical item will drop
      if (sim.draggingItem) {
        const cfg = TACTICAL_ITEM_CONFIGS[sim.draggingItem];
        const tx = clampN(sim.mouseLogical.x, 20, WORLD_WIDTH - 20);
        const ty = clampN(sim.mouseLogical.y, ROAD_Y_MIN + 4, ROAD_Y_MAX - 4);
        const col = sim.draggingItem === 'red_barrel' ? '239, 68, 68' : sim.draggingItem === 'medkit' ? '74, 222, 128' : '56, 189, 248';
        ctx.save();
        if (groundEllipse(tx, ty, cfg.radius, cfg.radius / DEPTH_W)) {
          ctx.fillStyle = `rgba(${col}, 0.25)`;
          ctx.fill();
          ctx.strokeStyle = `rgb(${col})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
        }
        ctx.restore();
      }
      // The stretch of the rim a rush pack will burst from
      if (sim.rushWarningTimer > 0) {
        const pulse = 0.35 + Math.abs(Math.sin(sim.time * 14)) * 0.45;
        const rr =
          sim.rushSide === 0
            ? { x: 0, y: sim.rushWarningY - 24, w: 180, h: 48 }
            : sim.rushSide === 1
            ? { x: WORLD_WIDTH - 180, y: sim.rushWarningY - 24, w: 180, h: 48 }
            : sim.rushSide === 2
            ? { x: sim.rushWarningX - 34, y: ROAD_Y_MIN - 6, w: 68, h: 140 }
            : { x: sim.rushWarningX - 34, y: ROAD_Y_MAX - 70, w: 68, h: 140 };
        ctx.save();
        const pts: { x: number; y: number }[] = [];
        for (let k = 0; k <= 6; k++) pts.push({ x: rr.x + (rr.w * k) / 6, y: rr.y });
        for (let k = 0; k <= 6; k++) pts.push({ x: rr.x + rr.w, y: rr.y + (rr.h * k) / 6 });
        for (let k = 0; k <= 6; k++) pts.push({ x: rr.x + rr.w - (rr.w * k) / 6, y: rr.y + rr.h });
        for (let k = 0; k <= 6; k++) pts.push({ x: rr.x, y: rr.y + rr.h - (rr.h * k) / 6 });
        if (groundPath(pts)) {
          ctx.fillStyle = `rgba(239, 68, 68, ${pulse * 0.38})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(254, 202, 202, ${pulse})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Outline of the structure being placed: its ground marks first, its see-through body sorted
      // in depth with everyone else (the hero, nearer the camera, stays in front of it)
      const ghosts: { x: number; y: number; draw: () => void }[] = [];
      if (sim.placingUnit) {
        const type = sim.placingUnit;
        // (drawn solid, as it will stand; the dashed marks on the ground say it is not built yet)
        const faded = (draw: () => void) => draw;
        if (type === 'barricade') {
          const spot = placeWall(sim.mouseLogical.x, sim.mouseLogical.y, sim.wallTurn, sim.wallShownFlat);
          sim.wallShownFlat = spot.flat;
          const hl = spot.flat ? 75 : 20;
          const hd = spot.flat ? 12 : 64;
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
          ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 4]);
          if (
            groundPath([
              { x: spot.x - hl, y: spot.y - hd },
              { x: spot.x + hl, y: spot.y - hd },
              { x: spot.x + hl, y: spot.y + hd },
              { x: spot.x - hl, y: spot.y + hd },
            ])
          ) {
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
          for (const off of BARRICADE_SEGMENT_OFFSETS) {
            const q = spot.flat ? { x: spot.x + off * BARRICADE_FLAT_SPACING, y: spot.y } : { x: spot.x, y: spot.y + off };
            const ghost: RenderObstacle = { id: 'ghost', type: 'sandbags', x: q.x, y: q.y, z: 0, hp: 1, maxHp: 1, whiteFlashTimer: 0 };
            ghosts.push({ x: q.x, y: q.y, draw: faded(() => billboard(q.x, q.y, () => renderTacticalObstacle(ctx, ghost, sim.time))) });
          }
        } else {
          const range = SURVIVOR_CONFIGS[type].attackRange;
          for (const at of tpsPlaceSpots(type)) {
            const spot = clampPlacement(at.x, at.y);
            ctx.save();
            const col = type === 'tesla' ? '56, 189, 248' : '250, 204, 21';
            if (range > 0 && groundEllipse(spot.x, spot.y, range, range / DEPTH_W)) {
              ctx.fillStyle = `rgba(${col}, 0.1)`;
              ctx.fill();
              ctx.strokeStyle = `rgba(${col}, 0.85)`;
              ctx.lineWidth = 1.4;
              ctx.setLineDash([6, 5]);
              ctx.stroke();
            }
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
            ctx.lineWidth = 1.6;
            if (groundEllipse(spot.x, spot.y, 22, 22 / DEPTH_W)) ctx.stroke();
            ctx.restore();
            ghosts.push({
              x: spot.x,
              y: spot.y,
              draw: faded(() =>
                billboard(spot.x, spot.y, () => renderPlacementGhost(ctx, type, spot.x, spot.y, 0, sim.time, false))
              ),
            });
          }
        }
      }

      // BILLBOARDS, far to near. Something as big as a bus standing between the camera and the
      // hero is drawn see-through, so it never hides the fight
      const heroU = sim.units.find((h) => h.isHero && h.hp > 0);
      const heroZ = heroU ? tpsDepth(cam, heroU.x, heroU.y) : Infinity;
      const seeThrough = (x: number, y: number, draw: () => void) => () => {
        if (tpsDepth(cam, x, y) >= heroZ - 12) {
          draw();
          return;
        }
        ctx.save();
        ctx.globalAlpha = 0.38;
        draw();
        ctx.restore();
      };
      const items: { z: number; draw: () => void }[] = [];
      const add = (x: number, y: number, draw: () => void) => {
        const z = tpsDepth(cam, x, y);
        if (z > TPS.near) items.push({ z, draw });
      };
      // BUSES as 3D models (sides, front, back, roof) with their shadow and health bar
      const busBars: { at: { sx: number; sy: number; s: number }; st: TpsBusState }[] = [];
      const drawBus = (st: TpsBusState) => {
        const hw = (TPS_BUS.nose - TPS_BUS.back) / 2 + 6;
        const mid = st.cx + (st.dir * (TPS_BUS.nose + TPS_BUS.back)) / 2;
        const hd = (TPS_BUS.width / 2 + 7) / DEPTH_W;
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        if (
          groundPath([
            { x: mid - hw, y: st.cy - hd },
            { x: mid + hw, y: st.cy - hd },
            { x: mid + hw, y: st.cy + hd },
            { x: mid - hw, y: st.cy + hd },
          ])
        ) {
          ctx.fill();
        }
        ctx.restore();
        const at = drawTpsBus(ctx, cam, DEPTH_W, st);
        if (at) busBars.push({ at, st });
      };
      const convoy: TpsBusState = {
        kind: 'convoy',
        cx: BUS_CX,
        cy: BUS_CY,
        dir: 1,
        hp: sim.busHp,
        maxHp: sim.maxBusHp,
        time: sim.time,
        flash: false,
        door: sim.doorOpenTimer,
        ramming: false,
        billFiring: sim.billFiringVisual,
        billAim: sim.billAimAt,
        spiked: !!liveProgress.spikedBumper,
        welded: !!liveProgress.weldedArmor,
      };
      add(BUS_CX, BUS_CY, seeThrough(BUS_CX, BUS_CY, () => drawBus(convoy)));
      // ANGLES: every unit turns the way it walks (the hero: toward its sight, or the way the camera
      // looks; a fighter: toward its prey) and is drawn from the side of it the camera sees — the
      // back, three-quarters from behind, the side, or the front. Creatures, machines and the
      // Infested Bus turned toward / away from the camera are drawn foreshortened.
      const heads = tpHeadRef.current;
      const sightOn = sim.tpTargetId ? sim.units.find((z) => z.id === sim.tpTargetId && z.hp > 0) ?? null : null;
      const unitView = (u: InternalUnit) => {
        let h = heads.get(u.id);
        if (!h) {
          h = { px: u.x, py: u.y, hx: u.facing, hz: 0, band: 2, f: u.facing };
          heads.set(u.id, h);
        }
        let wx = 0;
        let wz = 0;
        if (u.isHero) {
          if (sightOn) {
            const bp = bodyPt(sightOn, u.x, u.y);
            wx = bp.x - u.x;
            wz = (bp.y - u.y) * DEPTH_W;
          } else {
            wx = cam.fx;
            wz = cam.fz;
          }
        } else if ((u.state === 'attack' || u.state === 'windup' || u.spitting) && u.preyId) {
          const prey = sim.units.find((z) => z.id === u.preyId);
          if (prey) {
            wx = prey.x - u.x;
            wz = (prey.y - u.y) * DEPTH_W;
          }
        }
        if (wx || wz) {
          h.px = u.x;
          h.py = u.y;
        } else if (Math.hypot(u.vx, u.vy) > 25) {
          h.px = u.x; // pushed back by a blast: it is not walking that way
          h.py = u.y;
        } else {
          const mx = u.x - h.px;
          const mz = (u.y - h.py) * DEPTH_W;
          if (mx * mx + mz * mz > 9) {
            wx = mx;
            wz = mz;
            h.px = u.x;
            h.py = u.y;
          }
        }
        const wl = Math.hypot(wx, wz);
        if (wl > 0.001) {
          h.hx += (wx / wl - h.hx) * 0.3;
          h.hz += (wz / wl - h.hz) * 0.3;
          const hl = Math.hypot(h.hx, h.hz) || 1;
          h.hx /= hl;
          h.hz /= hl;
        }
        const along = h.hx * cam.fx + h.hz * cam.fz; // + = walking away from the camera
        const side = h.hx * -cam.fz + h.hz * cam.fx; // + = toward the right of the screen
        const deg = (Math.abs(Math.atan2(side, along)) * 180) / Math.PI;
        // (a little stickiness so a unit does not flicker between two views)
        const lo = h.band === 0 ? -1 : TPS_VIEW_BANDS[h.band - 1] - 6;
        const hi = h.band === 3 ? 999 : TPS_VIEW_BANDS[h.band] + 6;
        if (deg < lo || deg > hi) {
          h.band = deg < TPS_VIEW_BANDS[0] ? 0 : deg < TPS_VIEW_BANDS[1] ? 1 : deg < TPS_VIEW_BANDS[2] ? 2 : 3;
        }
        if (Math.abs(side) > 0.12) h.f = side > 0 ? 1 : -1;
        return { band: h.band, facing: h.f, squash: Math.max(0.42, Math.abs(side)) };
      };
      // The hero's gun tilts by the real angle to its target (its height against the gun's)
      const heroPitch = (h: InternalUnit) => {
        if (!sightOn) return 0;
        const tz = (sightOn.isFlying ? FLYER_HOVER_Z * 0.7 : 0) + (sightOn.vehicle ? 38 : 15);
        const dist = Math.hypot(sightOn.x - h.x, (sightOn.y - h.y) * DEPTH_W);
        return clampN(Math.atan2(HERO_MUZZLE_Z - tz, Math.max(20, dist)), -1.2, 1.2);
      };
      /** The hero's gun as the camera sees it aimed at its sight (angle in the sprite's frame, length shown). */
      const heroGunScreen = (h: InternalUnit) => {
        let ax = cam.fx;
        let az = cam.fz;
        let ah = 0;
        if (sightOn) {
          const bp = bodyPt(sightOn, h.x, h.y);
          ax = bp.x - h.x;
          az = (bp.y - h.y) * DEPTH_W;
          ah = (sightOn.isFlying ? FLYER_HOVER_Z * 0.7 : 0) + (sightOn.vehicle ? 38 : 15) - HERO_MUZZLE_Z;
        }
        const al = Math.hypot(ax, az, ah) || 1;
        const L = 30;
        const g = tpsProject(cam, h.x, h.y, 0);
        const p1 = tpsProject(cam, h.x, h.y, HERO_MUZZLE_Z);
        const p2 = tpsProject(cam, h.x + (ax / al) * L, h.y + ((az / al) * L) / DEPTH_W, HERO_MUZZLE_Z + (ah / al) * L);
        if (!g || !p1 || !p2) return undefined;
        const vx = ((p2.sx - p1.sx) / g.s) * h.facing;
        const vy = (p2.sy - p1.sy) / g.s;
        return { ang: Math.atan2(vy, vx), len: clampN(Math.hypot(vx, vy) / L, 0.34, 1) };
      };
      /** Line of fire of the hero (ground metric x, z and height; unit vector). */
      const heroAimVec = (h: InternalUnit) => {
        let ax = cam.fx;
        let az = cam.fz;
        let ah = 0;
        if (sightOn) {
          const bp = bodyPt(sightOn, h.x, h.y);
          ax = bp.x - h.x;
          az = (bp.y - h.y) * DEPTH_W;
          ah = (sightOn.isFlying ? FLYER_HOVER_Z * 0.7 : 0) + (sightOn.vehicle ? 38 : 15) - HERO_MUZZLE_Z;
        }
        const al = Math.hypot(ax, az, ah) || 1;
        return { x: ax / al, z: az / al, h: ah / al };
      };
      const heroMuzzle = { w: null as { x: number; y: number; h: number } | null };
      for (const u of sim.units) {
        const hero3d = u.isHero && u.state !== 'dying' && u.state !== 'corpse' && !u.isGhost;
        const drawU = hero3d
          ? () => {
              // THE HERO: a 3D figure holding its weapon along the real line of fire
              const v = unitView(u);
              const hd = heads.get(u.id);
              const aim = heroAimVec(u);
              const r = drawTpsHero(ctx, cam, DEPTH_W, {
                x: u.x,
                y: u.y,
                z: u.z,
                hx: hd ? hd.hx : cam.fx,
                hz: hd ? hd.hz : cam.fz,
                ax: aim.x,
                az: aim.z,
                ah: aim.h,
                outfit: u.heroOutfit ?? 'commander',
                weapon: sim.heroWeapon,
                state: u.state,
                attackProgress: u.attackProgress,
                moving: u.state === 'march' || !!u.moving,
                animTime: u.animTime,
                time: sim.time,
                flash: u.whiteFlashTimer > 0,
              });
              heroMuzzle.w = r.muzzle;
              // (its health bar, reload bar and quotes as usual)
              billboard(u.x, u.y, () => {
                const f0 = u.facing;
                u.facing = v.facing;
                u.bodyless = true;
                u.noMarker = true;
                renderUnitSprite(ctx, u, sim.time);
                u.bodyless = false;
                u.facing = f0;
              });
            }
          : () =>
          billboard(u.x, u.y, () => {
            const f0 = u.facing;
            const a0 = u.heroAim;
            if (TPS_STILL.has(u.subType)) {
              u.facing = (f0 * flip) as 1 | -1;
            } else {
              const v = unitView(u);
              u.facing = v.facing;
              if (TPS_NOT_HUMAN.has(u.subType)) u.viewSquash = v.squash;
              else u.view = v.band === 0 ? 'back' : v.band === 1 ? 'back34' : v.band === 3 ? 'front' : undefined;
            }
            if (u.isHero) {
              u.heroAim = heroPitch(u);
              u.noMarker = true;
              u.gunScreen = heroGunScreen(u);
            }
            renderUnitSprite(ctx, u, sim.time);
            u.gunScreen = undefined;
            u.facing = f0;
            u.heroAim = a0;
            u.view = undefined;
            u.viewSquash = undefined;
          });
        if (u.vehicle) {
          // The Infested Bus: a 3D model like the convoy's (its footprint reaches back from its wheels)
          if (u.state === 'dying') continue;
          const st: TpsBusState = {
            kind: 'infested',
            cx: u.x,
            cy: u.y - INFESTED_BUS.up / 2,
            dir: u.facing >= 0 ? 1 : -1,
            hp: u.hp,
            maxHp: u.maxHp,
            time: sim.time,
            flash: u.whiteFlashTimer > 0,
            door: u.doorTimer ?? 0,
            ramming: u.state === 'attack',
            billFiring: 0,
            spiked: true,
            welded: false,
          };
          add(st.cx, st.cy, seeThrough(st.cx, st.cy, () => drawBus(st)));
          continue;
        }
        add(u.x, u.y, drawU);
      }
      if (heads.size > sim.units.length + 60) {
        const live = new Set(sim.units.map((u) => u.id));
        heads.forEach((_, id) => {
          if (!live.has(id)) heads.delete(id);
        });
      }
      for (const o of sim.obstacles) add(o.x, o.y, () => billboard(o.x, o.y, () => renderTacticalObstacle(ctx, o, sim.time)));
      for (const pk of sim.pickups) add(pk.x, pk.y, () => billboard(pk.x, pk.y, () => renderDropPickup(ctx, pk, sim.time)));
      for (const c of sim.crows) add(c.x, c.y, () => billboard(c.x, c.y, () => renderCrow(ctx, c, sim.time)));
      for (const hs of sim.heroShots) {
        add(hs.x, hs.y, () =>
          billboard(hs.x, hs.y, () => {
            // (arrows and rockets point the way they fly on screen)
            const vx0 = hs.vx;
            const vy0 = hs.vy;
            if (hs.kind !== 'grenade') {
              const a = tpsProject(cam, hs.x, hs.y, hs.z);
              const b = tpsProject(cam, hs.x + hs.vx * 0.05, hs.y + hs.vy * 0.05, hs.z);
              if (a && b) {
                hs.vx = b.sx - a.sx || (vx0 >= 0 ? 0.01 : -0.01);
                hs.vy = b.sy - a.sy;
              }
            }
            renderHeroShots(ctx, [hs], sim.time);
            hs.vx = vx0;
            hs.vy = vy0;
          })
        );
      }
      for (const ab of sim.acidBlobs) add(ab.x, ab.y, () => billboard(ab.x, ab.y, () => renderAcidBlobs(ctx, [ab])));
      for (const sh of sim.shells) add(sh.x, sh.y, () => billboard(sh.x, sh.y, () => renderTracersAndShells(ctx, [], [sh])));
      for (const g of ghosts) add(g.x, g.y, g.draw);
      items.sort((a, b) => b.z - a.z);
      for (const it of items) it.draw();
      for (const bb of busBars) drawTpsBusBar(ctx, bb.at, bb.st);
      // The hero's gun tip on screen, turned back into a point in the world (shots leave from it)
      if (heroMuzzle.w) {
        const hp = tpsProject(cam, heroMuzzle.w.x, heroMuzzle.w.y, heroMuzzle.w.h);
        sim.tpMuzzle = hp ? { sx: hp.sx, sy: hp.sy, zc: hp.z, t: sim.time } : null;
      } else if (heroU && heroU.muzzleOut) {
        const m = ctx.getTransform().invertSelf().transformPoint(new DOMPoint(heroU.muzzleOut.x, heroU.muzzleOut.y));
        const hp = tpsProject(cam, heroU.x, heroU.y, HERO_MUZZLE_Z);
        sim.tpMuzzle = hp ? { sx: m.x, sy: m.y, zc: hp.z, t: sim.time } : null;
      } else {
        sim.tpMuzzle = null;
      }

      // Bullet tracers and Tesla arcs (from about chest height)
      const TH = 15;
      for (const t of sim.tracers) {
        // (the hero's shots stay joined to the tip of the gun as it is drawn this frame)
        const live = t.tp?.hero && sim.tpMuzzle && sim.tpMuzzle.t === sim.time ? sim.tpMuzzle : null;
        const a = live
          ? { sx: live.sx, sy: live.sy, s: tpsProject(cam, t.tp!.x1, t.tp!.y1, t.tp!.z1)?.s ?? 1 }
          : t.tp
          ? tpsProject(cam, t.tp.x1, t.tp.y1, t.tp.z1)
          : tpsProject(cam, t.x1, t.y1 + TH, TH);
        const b = t.tp ? tpsProject(cam, t.tp.x2, t.tp.y2, t.tp.z2) : tpsProject(cam, t.x2, t.y2 + TH, TH);
        if (!a || !b) continue;
        const w = Math.max(0.8, t.width * Math.min(2.2, (a.s + b.s) / 2));
        ctx.save();
        ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
        ctx.lineCap = 'round';
        ctx.strokeStyle = t.color;
        ctx.lineWidth = w + 1.8;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
        ctx.strokeStyle = t.coreColor;
        ctx.lineWidth = Math.max(1, w * 0.75);
        ctx.stroke();
        ctx.restore();
      }
      for (const arc of sim.lightningArcs) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        let n = 0;
        for (const q of arc.points) {
          const p = tpsProject(cam, q.x, q.y + 14, 14);
          if (!p) continue;
          if (n++ === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        }
        if (n > 1) ctx.stroke();
        ctx.restore();
      }
      // Blood and sparks
      for (const pt of sim.particles) {
        const p = tpsProject(cam, pt.x, pt.y, pt.z);
        if (!p) continue;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(0.7, pt.size * 0.62 * p.s), 0, Math.PI * 2);
        ctx.fill();
      }

      // The hero's automatic sight: brackets on the infected it is aiming at
      const tgt = sim.tpTargetId ? sim.units.find((z) => z.id === sim.tpTargetId && z.hp > 0) : null;
      if (tgt) {
        const p = tpsProject(cam, tgt.x, tgt.y, (tgt.isFlying ? FLYER_HOVER_Z : 0) + (tgt.vehicle ? 38 : 18));
        if (p) {
          const r = clampN((tgt.vehicle ? 70 : 16) * p.s, 9, 120);
          const k = r * 0.45;
          const pulse = 1 + Math.sin(sim.time * 10) * 0.06;
          ctx.save();
          ctx.translate(p.sx, p.sy);
          ctx.scale(pulse, pulse);
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (const [sxs, sys] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            ctx.moveTo(sxs * r, sys * r + -sys * k);
            ctx.lineTo(sxs * r, sys * r);
            ctx.lineTo(sxs * r + -sxs * k, sys * r);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // Comic popups ("17? / WACK!")
      for (const ft of sim.floatingTexts) {
        const p = tpsProject(cam, ft.x, ft.y, ft.z + 10);
        if (!p) continue;
        ctx.save();
        ctx.translate(p.sx, p.sy);
        const sc = clampN(p.s * 1.15, 0.8, 1.9);
        ctx.scale(sc, sc);
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        if (ft.subText) {
          ctx.font = '800 11.5px "Chakra Petch", sans-serif';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = '#121014';
          ctx.strokeText(ft.text, 0, -7);
          ctx.fillStyle = '#fde047';
          ctx.fillText(ft.text, 0, -7);
          ctx.font = '800 8px "Chakra Petch", sans-serif';
          ctx.lineWidth = 2.2;
          ctx.strokeText(ft.subText, 0, 2);
          ctx.fillStyle = ft.subText === 'CRIT!' || ft.subText === 'SMASH!' ? '#fb7185' : '#fb923c';
          ctx.fillText(ft.subText, 0, 2);
        } else {
          ctx.font = ft.isComic ? '800 10px "Chakra Petch", sans-serif' : '700 8.5px "Chakra Petch", sans-serif';
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = '#121014';
          ctx.strokeText(ft.text, 0, 0);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, 0, 0);
        }
        ctx.restore();
      }

      // SELL TAG over the selected structure
      const at = tpsSellTagAt();
      if (at) {
        const pulse = 1 + Math.sin(sim.time * 7) * 0.05;
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.lineDashOffset = -sim.time * 14;
        if (groundEllipse(at.tag.ax, at.tag.ay, 24, 24 / DEPTH_W)) ctx.stroke();
        ctx.setLineDash([]);
        ctx.translate(at.sx, at.sy);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-4.5, SELL_TAG.h / 2 - 0.5);
        ctx.lineTo(4.5, SELL_TAG.h / 2 - 0.5);
        ctx.lineTo(0, SELL_TAG.h / 2 + 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(24, 20, 12, 0.95)';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-SELL_TAG.w / 2, -SELL_TAG.h / 2, SELL_TAG.w, SELL_TAG.h, 5);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 8.5px "Chakra Petch", sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.fillText(`💰 VENDER +${at.tag.refund}`, 0, 0.5);
        ctx.restore();
      }

      // Next to a Barracks: how to open its panel
      if (!sim.placingUnit && !barracksMenuRef.current) {
        const nb = tpsBarracksNear();
        const at = nb ? tpsProject(cam, nb.x, nb.y, 66) : null;
        if (at) {
          const label = SHOW_KEYS ? '[F] Elegir tropa' : 'Toca: elegir tropa';
          ctx.save();
          ctx.font = '800 9px "Chakra Petch", sans-serif';
          const tw = ctx.measureText(label).width + 12;
          ctx.fillStyle = 'rgba(9, 9, 11, 0.85)';
          ctx.strokeStyle = '#a3e635';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(at.sx - tw / 2, at.sy - 18, tw, 15, 4);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#d9f99d';
          ctx.fillText(label, at.sx, at.sy - 10.2);
          ctx.restore();
        }
      }

      // Crosshair while the mouse steers the camera
      if (document.pointerLockElement === canvasRef.current) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(TPS_CROSS.x - 7, TPS_CROSS.y);
        ctx.lineTo(TPS_CROSS.x - 2.5, TPS_CROSS.y);
        ctx.moveTo(TPS_CROSS.x + 2.5, TPS_CROSS.y);
        ctx.lineTo(TPS_CROSS.x + 7, TPS_CROSS.y);
        ctx.moveTo(TPS_CROSS.x, TPS_CROSS.y - 7);
        ctx.lineTo(TPS_CROSS.x, TPS_CROSS.y - 2.5);
        ctx.moveTo(TPS_CROSS.x, TPS_CROSS.y + 2.5);
        ctx.lineTo(TPS_CROSS.x, TPS_CROSS.y + 7);
        ctx.stroke();
        ctx.restore();
      } else if (tpsUseLock() && SHOW_KEYS && !barracksMenuRef.current && !sim.draggingItem) {
        // The mouse is free (before the first click, or after Esc): a click gives it to the game
        ctx.save();
        ctx.font = '800 9px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const msg = 'Haz clic para mirar con el ratón (Esc lo suelta)';
        const w = ctx.measureText(msg).width + 14;
        const y = LOGICAL_HEIGHT * 0.2;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
        ctx.fillRect(W / 2 - w / 2, y - 7.5, w, 15);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(msg, W / 2, y);
        ctx.restore();
      }
    };

    let lastTime = performance.now();
    let uiSyncAccumulator = 0;

    const step = (now: number) => {
      // (never backwards: a frame stamped a hair before the previous one counts as no time)
      const rawDt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;
      const sim = simRef.current;

      if (!pausedRef.current && sim.phase !== 'victory' && sim.phase !== 'defeat') {
        let dt = rawDt;
        if (sim.hitStopTimer > 0) {
          sim.hitStopTimer -= rawDt;
          dt = rawDt * 0.15;
        }

        sim.time += dt;
        uiSyncAccumulator += dt;

        if (sim.screenShake > 0) sim.screenShake = Math.max(0, sim.screenShake - dt * 28);
        if (sim.doorOpenTimer > 0) sim.doorOpenTimer = Math.max(0, sim.doorOpenTimer - dt);
        if (sim.barricadeShake > 0) sim.barricadeShake = Math.max(0, sim.barricadeShake - dt * 5);
        if (sim.billFiringVisual > 0) sim.billFiringVisual = Math.max(0, sim.billFiringVisual - dt);
        if (sim.levelShockwaveTimer > 0) {
          sim.levelShockwaveTimer = Math.max(0, sim.levelShockwaveTimer - dt);
        }

        // The sell tag hides by itself after a few seconds
        if (barracksMenuRef.current) {
          const bm = findBarracks(barracksMenuRef.current);
          const heroAt = thirdPerson ? sim.units.find((h) => h.isHero && h.hp > 0) : null;
          if (
            sim.phase !== 'combat' ||
            !bm ||
            (heroAt && Math.hypot(bm.x - heroAt.x, (bm.y - heroAt.y) * DEPTH_W) > TPS_BARRACKS_REACH * 1.8)
          ) {
            closeBarracksMenu();
          }
          else openBarracksMenu(barracksMenuRef.current); // keeps its squad count / status live
        }
        if (sim.sellTarget) {
          sim.sellTarget.timer -= dt;
          if (sim.sellTarget.timer <= 0 || sim.phase !== 'combat') sim.sellTarget = null;
        }

        // CAMERA: never moves on its own — only the minimap, mouse wheel, or the player moving the hero
        if (sim.camManualTimer > 0) sim.camManualTimer = Math.max(0, sim.camManualTimer - dt);
        // The hero is always the center of focus (clamped at the battlefield edges)
        {
          const heroU = sim.units.find((h) => h.isHero && h.hp > 0 && h.state !== 'dying');
          if (heroU) {
            sim.camManualTimer = 0;
            const target = clampCam(heroU.x - VIEW_W / 2);
            sim.camX += (target - sim.camX) * Math.min(1, dt * 7);
            const targetY = clampCamY(heroU.y - CAM_FOCUS_Y);
            sim.camY += (targetY - sim.camY) * Math.min(1, dt * 6);
          }
          if (thirdPerson) {
            // THIRD PERSON: the arrow keys turn / tilt the camera, which follows the hero
            const k = sim.keysPressed;
            const turn = (k.has('arrowright') ? 1 : 0) - (k.has('arrowleft') ? 1 : 0);
            const tilt = (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0);
            sim.tpYaw += turn * TPS.keyYaw * rawDt;
            sim.tpElev = clampN(sim.tpElev - tilt * TPS.keyElev * rawDt, TPS.elevMin, TPS.elevMax);
            // The mouse resting near the left / right edge keeps the camera turning that way
            const mp = sim.tpPointer;
            if (!tpsUseLock() && mp && !sim.draggingItem && !barracksMenuRef.current) {
              const fx = mp.sx / LOGICAL_WIDTH;
              const edge =
                fx < TPS.edge ? -(1 - fx / TPS.edge) : fx > 1 - TPS.edge ? (fx - (1 - TPS.edge)) / TPS.edge : 0;
              sim.tpYaw += clampN(edge, -1, 1) * TPS.edgeYaw * rawDt;
            }
            if (heroU) {
              const a = Math.min(1, rawDt * TPS.follow);
              sim.tpFocusX += (heroU.x - sim.tpFocusX) * a;
              sim.tpFocusY += (heroU.y - sim.tpFocusY) * a;
            }
            // (announcements meant for the middle of the screen float up in front of the hero)
            sim.camX = sim.tpFocusX - 360;
            sim.camY = sim.tpFocusY - 190;
          }
        }

        if (sim.phase === 'bus_ramming') {
          sim.busX += 340 * dt;
          sim.screenShake = 4;
          sim.units.forEach((u) => {
            if (u.team === 'zombie' && u.x <= sim.busX + 145 && u.hp > 0) {
              u.hp = -999;
              spawnBloodParticles(u.x, u.y, 10, 20);
              stampBloodDecal(u.x, u.y, 12);
              addFloatingText('WACK!', u.x, u.y, 20, '#ef4444', true);
              soundFX.playMeleeHit(true);
            }
          });
          sim.units = sim.units.filter((u) => u.hp > 0 || u.team === 'survivor');

          if (sim.busX > WORLD_WIDTH + 40) {
            sim.phase = 'victory';
            // Rewarding 3-star threshold (>= 85% Bus HP — synergizes with Mechanic repairs!)
            const stars =
              sim.busHp >= sim.maxBusHp * 0.85
                ? 3
                : sim.busHp >= sim.maxBusHp * 0.45
                ? 2
                : 1;
            setStarsEarned(stars);
            setZombiesKilledCount(sim.zombiesKilled);
            setBattleResult('victory');
          }
        }

        if (sim.phase === 'combat') {
          // Consensus Economy: +2.20 Courage/s
          sim.courage = Math.min(100, sim.courage + dt * 2.2);

          SURVIVOR_ORDER.forEach((k) => {
            if (sim.unitCooldowns[k] > 0) {
              sim.unitCooldowns[k] = Math.max(0, sim.unitCooldowns[k] - dt);
            }
          });
          TACTICAL_ORDER.forEach((k) => {
            if (sim.itemCooldowns[k] > 0) {
              sim.itemCooldowns[k] = Math.max(0, sim.itemCooldowns[k] - dt);
            }
          });

          // Fallen hero comes back out of the bus after a short countdown
          if (sim.heroRespawnTimer > 0) {
            sim.heroRespawnTimer -= dt;
            if (sim.heroRespawnTimer <= 0) {
              spawnHero();
              addFloatingText('¡DE VUELTA!', HERO_SPAWN.x, HERO_SPAWN.y, 26, '#facc15', true);
            }
          }

          sim.timeRemaining = Math.max(0, sim.timeRemaining - dt);
          let aliveNow = 0;
          for (const zz of sim.units) if (zz.team === 'zombie' && zz.hp > 0) aliveNow++;
          if (fortress) {
            // FORTRESS: every countdown ends in another horde, bigger and tougher than the last
            if (sim.fortressHordePending && (aliveNow <= 2 || sim.timeRemaining <= 0)) {
              sim.fortressHordePending = false;
              sim.fortressResisted = sim.fortressHorde;
              awardCommanderXp(12);
              addFloatingText(
                `🏰 ¡HORDA ${sim.fortressHorde} RESISTIDA!`,
                sim.camX + 360 * TAP,
                sim.camY + 176 * TAP,
                30,
                '#7dd3fc',
                true
              );
            }
            if (!sim.hordeTriggered && sim.timeRemaining <= 0) {
              sim.fortressHorde += 1;
              sim.hordeToSpawn = getFortressHordeSize(mission, sim.fortressHorde);
              maxActiveZombies =
                maxActiveBase +
                Math.min(
                  FORTRESS.maxZombiesBonusCap,
                  Math.round(sim.fortressHorde * FORTRESS.maxZombiesPerHorde)
                );
              sim.hordeTriggered = true;
              setHordeTriggered(true);
              soundFX.playSiren();
              sim.screenShake = 10;
              sim.hordeBurstTimer = 1.6;
              // A boss leads every few hordes: a Colossus early on, a zombie T-Rex once they are
              // deep enough, with more Colossi at its side the further it goes
              const bossHorde = sim.fortressHorde % FORTRESS.bossEvery === 0;
              if (bossHorde) {
                const deep = tier + sim.fortressHorde >= 12;
                const escort = Math.min(4, Math.floor(sim.fortressHorde / 10)) + (deep ? 0 : 1);
                const lead: ZombieType[] = deep ? ['zombie_rex'] : [];
                for (let b = 0; b < escort; b++) lead.push('brute');
                lead.forEach((bt, b) => {
                  if (siege) spawnZombie(bt);
                  else spawnZombie(bt, sim.barricadeX - 46 - b * 22);
                });
              }
              // Every few hordes an Infested Bus drives in with it
              if (
                sim.fortressHorde >= INFESTED_BUS.fortressFrom &&
                sim.fortressHorde % INFESTED_BUS.fortressEvery === 0
              ) {
                sendInfestedBus();
              }
              addFloatingText(
                bossHorde ? `👹 ¡HORDA ${sim.fortressHorde}: JEFE! 👹` : `☠️ ¡HORDA ${sim.fortressHorde}! ☠️`,
                sim.camX + 360 * TAP,
                sim.camY + 160 * TAP,
                30,
                '#ef4444',
                true
              );
              addFloatingText(
                `Infectados ×${getFortressScale(sim.fortressHorde).hp.toFixed(1)} de vida`,
                sim.camX + 360 * TAP,
                sim.camY + 186 * TAP,
                20,
                '#fca5a5',
                true
              );
              syncFortressHud();
            } else if (sim.hordeTriggered && sim.hordeToSpawn <= 0) {
              // The whole horde is on the road: the countdown to the next one starts now
              sim.hordeTriggered = false;
              setHordeTriggered(false);
              sim.fortressHordePending = true;
              sim.timeRemaining = Math.max(
                FORTRESS.minHordeInterval,
                FORTRESS.hordeInterval - sim.fortressHorde * FORTRESS.hordeIntervalStep
              );
            }
          } else if (
            !sim.hordeTriggered &&
            (sim.timeRemaining <= 0 || (sim.enemiesToSpawn <= 0 && aliveNow <= 2))
          ) {
            sim.hordeTriggered = true;
            setHordeTriggered(true);
            soundFX.playSiren();
            sim.screenShake = 10;
            sim.hordeBurstTimer = 1.6;
            // From the mid campaign on (and always in ULTRA) a zombie T-Rex leads the final horde
            if (ultra || tier >= 6) {
              if (siege) spawnZombie('zombie_rex');
              else spawnZombie('zombie_rex', sim.barricadeX - 46);
            }
            addFloatingText(
              '☠️ ¡HORDA FINAL! ☠️',
              sim.camX + 360 * TAP,
              sim.camY + 160 * TAP,
              30,
              '#ef4444',
              true
            );
          }

          // Campaign (mid campaign on, always in ULTRA): an Infested Bus turns up once the mission's
          // enemy force is about half spent
          if (
            !fortress &&
            !sim.infestedBusSent &&
            (ultra || tier >= INFESTED_BUS.minTier) &&
            sim.enemiesToSpawn <= infestedBusAt
          ) {
            sim.infestedBusSent = true;
            sendInfestedBus();
          }

          // FINAL HORDE: bursts of zombies (from the right; from all around in SIEGE) until it is all out
          if (sim.hordeTriggered && sim.hordeToSpawn > 0) {
            sim.hordeBurstTimer -= dt;
            if (sim.hordeBurstTimer <= 0 && aliveNow < maxActiveZombies + 14) {
              sim.hordeBurstTimer = 0.9;
              // (FORTRESS unlocks the nastier infected as the hordes go by)
              const hordePool: ZombieType[] = [
                ...mission.zombiePool,
                'runner',
                'armored',
                'crit_zombie',
                ...unlockedExtras(),
              ];
              // FORTRESS: a growing share of every horde is elite instead of rank and file
              const eliteShare = fortress
                ? Math.min(FORTRESS.eliteCap, sim.fortressHorde * FORTRESS.elitePerHorde)
                : 0;
              const burst = Math.min(
                sim.hordeToSpawn,
                3 +
                  Math.floor(Math.random() * 2) +
                  (ultra ? 1 : 0) +
                  (fortress ? Math.min(3, Math.floor(sim.fortressHorde / 4)) : 0)
              );
              for (let i = 0; i < burst; i++) {
                sim.hordeToSpawn -= 1;
                const hType =
                  Math.random() < eliteShare
                    ? FORTRESS_ELITES[Math.floor(Math.random() * FORTRESS_ELITES.length)]
                    : hordePool[Math.floor(Math.random() * hordePool.length)];
                if (siege) spawnZombie(hType);
                else spawnZombie(hType, sim.barricadeX - 10 - i * 16 - Math.random() * 20);
              }
            }
          }

          // CALL THE HORDE: the pack the player asked for walks in (from all around in SIEGE)
          if (sim.callHordeCd > 0) sim.callHordeCd = Math.max(0, sim.callHordeCd - dt);
          if (sim.calledToSpawn > 0) {
            sim.calledBurstTimer -= dt;
            if (sim.calledBurstTimer <= 0 && aliveNow < maxActiveZombies + 14) {
              sim.calledBurstTimer = CALL_HORDE.every;
              const calledPool: ZombieType[] = [...mission.zombiePool, 'runner'];
              const burst = Math.min(sim.calledToSpawn, CALL_HORDE.burst);
              for (let i = 0; i < burst; i++) {
                sim.calledToSpawn -= 1;
                const cType = calledPool[Math.floor(Math.random() * calledPool.length)];
                if (siege) spawnZombie(cType);
                else spawnZombie(cType, sim.barricadeX - 10 - i * 16 - Math.random() * 20);
              }
            }
          }

          // Count alive zombies for Dynamic Pressure Cap & Anti-Dead-Air Pacing
          let aliveZombies = 0;
          for (let i = 0; i < sim.units.length; i++) {
            if (sim.units[i].team === 'zombie' && sim.units[i].hp > 0) {
              aliveZombies++;
            }
          }

          if (aliveZombies === 0) {
            sim.emptyRoadTimer += dt;
          } else {
            sim.emptyRoadTimer = 0;
          }

          // VICTORY: the mission's whole enemy force has been sent and eliminated
          if (
            !fortress &&
            sim.enemiesToSpawn <= 0 &&
            sim.hordeTriggered &&
            sim.hordeToSpawn <= 0 &&
            sim.calledToSpawn <= 0 &&
            aliveZombies === 0 &&
            sim.phase === 'combat'
          ) {
            sim.phase = 'victory';
            soundFX.playCouragePickup();
            const integrityBonus =
              sim.busHp >= sim.maxBusHp * 0.85 ? 30 : sim.busHp >= sim.maxBusHp * 0.45 ? 20 : 10;
            awardCommanderXp(35 + integrityBonus);
            const stars = sim.busHp >= sim.maxBusHp * 0.85 ? 3 : sim.busHp >= sim.maxBusHp * 0.45 ? 2 : 1;
            setStarsEarned(stars);
            setZombiesKilledCount(sim.zombiesKilled);
            setEnemiesLeft(0);
            setBattleResult('victory');
          }

          const waveDrainRate = sim.hordeTriggered
            ? 1.35
            : aliveZombies >= maxActiveZombies
            ? 0.25
            : sim.emptyRoadTimer > 1.8
            ? 1.65
            : 1.0;

          // Sinusoidal 4-Wave Threat Director (Normal -> Normal -> Climax -> Breather Valley)
          sim.waveTimer -= dt * waveDrainRate;
          if (sim.waveTimer <= 0) {
            const phaseIdx = sim.waveCount % 4;
            sim.waveCount += 1;

            const isBreather = phaseIdx === 3 && !sim.hordeTriggered;
            const isClimax = phaseIdx === 2 || sim.hordeTriggered;

            sim.waveTimer = sim.hordeTriggered
              ? 2.1
              : mission.waveInterval *
                  (ultra ? ULTRA.waveInterval : 1) *
                  (fortress ? Math.max(0.4, 1 - sim.fortressHorde * 0.05) : 1) *
                  (0.9 + Math.random() * 0.2) +
                (isBreather ? 2.2 : 0);

            const pool = mission.zombiePool;
            let packSize = sector <= 2 ? 2 : 2 + (Math.random() < 0.45 ? 1 : 0);
            if (isClimax) packSize += 1;
            if (isBreather) packSize = Math.max(1, packSize - 1);
            if (fortress) packSize += Math.min(6, Math.floor(sim.fortressHorde / 2));

            // FORTRESS never runs out of zombies, so its hordes must respect the road cap too
            const roomLeft = sim.hordeTriggered
              ? fortress
                ? Math.max(0, maxActiveZombies + 14 - aliveZombies)
                : 6
              : Math.max(1, maxActiveZombies + 2 - aliveZombies);
            const finalCount = Math.min(packSize, roomLeft);

            // New enemy variety unlocks along the campaign (dogs → spitters → flyers)
            const extraPool = unlockedExtras();
            const vTier = tier + (fortress ? sim.fortressHorde : 0);
            // Late campaign / deep Fortress: now and then a zombie T-Rex stomps in with the wave
            const rexRoams = vTier >= 12;
            // SIEGE: the wave splits in small groups, each walking in from its own direction
            let waveOrigin = siege ? siegeEdgePoint() : null;
            for (let p = 0; p < finalCount; p++) {
              if (siege && p > 0 && Math.random() < 0.55) waveOrigin = siegeEdgePoint();
              const useExtra =
                extraPool.length > 0 && Math.random() < (ultra ? ULTRA.extraEnemyChance : 0.3);
              const pick: ZombieType =
                rexRoams && !isBreather && Math.random() < 0.02
                  ? 'zombie_rex'
                  : useExtra
                  ? extraPool[Math.floor(Math.random() * extraPool.length)]
                  : pool[Math.floor(Math.random() * pool.length)];
              const px = sim.barricadeX - 20 - p * 20 - Math.random() * 18;
              const at = waveOrigin ? nearEdgePoint(waveOrigin, p) : null;
              spawnB(pick, at ? at.x : px, at ? at.y : undefined);
              const pack = ZOMBIE_CONFIGS[pick].packSize ?? 0;
              if (pack > 0 && aliveZombies + finalCount < maxActiveZombies + 4) {
                for (let k = 1; k <= pack; k++) {
                  const pat = waveOrigin ? nearEdgePoint(waveOrigin, p + k) : null;
                  spawnB(pick, pat ? pat.x : px - k * 14, pat ? pat.y : undefined);
                }
                if (pick === 'zombie_raptor') soundFX.playDinoRoar(false);
                else soundFX.playZombieDogPack();
              }
            }
          }

          // Telegraphed Fast Rush Pack (2.8s Lane Warning BEFORE Runners enter!)
          if (sim.rushWarningTimer > 0) {
            sim.rushWarningTimer -= dt;
            if (sim.rushWarningTimer <= 0) {
              // Highway: the pack bursts in at the far end of its lane. SIEGE: from the marked side
              const ro = siege ? { side: sim.rushSide, x: sim.rushWarningX, y: sim.rushWarningY } : null;
              const rp = (k: number, hx: number, hy: number) =>
                ro ? nearEdgePoint(ro, k) : { x: sim.barricadeX - hx, y: sim.rushWarningY + hy };
              addFloatingText(
                '¡CORREDORES!',
                ro ? clampN(ro.x, 70, WORLD_WIDTH - 70) : sim.barricadeX - 70,
                ro ? clampN(ro.y, ROAD_Y_MIN + 40, ROAD_Y_MAX) : sim.rushWarningY - 12,
                20,
                '#ef4444',
                true
              );
              const r0 = rp(0, 14, -6);
              spawnB('runner', r0.x, r0.y);
              if (sector === 1) {
                const r1 = rp(1, 34, 8);
                spawnB('runner', r1.x, r1.y);
              } else {
                const r1 = rp(1, 32, 8);
                spawnB('crit_zombie', r1.x, r1.y);
                if (sector >= 3 && aliveZombies < maxActiveZombies) {
                  const r2 = rp(2, 48, 0);
                  spawnB('runner', r2.x, r2.y);
                }
              }
            }
          } else {
            sim.rushPackTimer -= dt;
            if (sim.rushPackTimer <= 0 && aliveZombies < maxActiveZombies) {
              sim.rushPackTimer = (sector === 1 ? 30 : sector === 2 ? 26 : 23) + Math.random() * 5;
              if (siege) {
                const o = siegeEdgePoint();
                sim.rushSide = o.side;
                sim.rushWarningX = o.x;
                sim.rushWarningY = o.y;
              } else {
                sim.rushWarningY = ROAD_Y_MIN + 18 + Math.random() * (ROAD_Y_MAX - ROAD_Y_MIN - 36);
              }
              sim.rushWarningTimer = 2.8;
            }
          }

          // Underground Skeleton Ambush
          sim.skeletonTimer -= dt;
          if (sim.skeletonTimer <= 0 && aliveZombies < maxActiveZombies) {
            sim.skeletonTimer = 13 + Math.random() * 5;
            // SIEGE: they claw out of the ground anywhere around the bus
            const ambA = Math.random() * Math.PI * 2;
            const ambR = 230 + Math.random() * 250;
            const ambushX = siege
              ? clampN(BUS_CX + Math.cos(ambA) * ambR, 40, WORLD_WIDTH - 70)
              : 250 + Math.random() * (sim.barricadeX - 400);
            const ambushY = siege
              ? clampN(BUS_CY + Math.sin(ambA) * ambR * 0.62, ROAD_Y_MIN + 14, ROAD_Y_MAX - 14)
              : ROAD_Y_MIN + 14 + Math.random() * (ROAD_Y_MAX - ROAD_Y_MIN - 28);
            spawnB('skeleton', ambushX, ambushY);
            if (sector >= 3 && Math.random() < 0.5) {
              spawnB('skeleton', ambushX + 28, ambushY);
            }
          }

          // Sheriff Bill Roof Rifle Defense + Tracers & Roof Brass Ejection
          /** THIRD PERSON: Bill's rifle turns to his target and the shot leaves from its tip. */
          const billShotTps = (target: InternalUnit) => {
            sim.billAimAt = { x: target.x, y: target.y };
            if (!thirdPerson) return;
            const tr = sim.tracers[sim.tracers.length - 1];
            if (!tr) return;
            const m = tpsBillMuzzle(
              { kind: 'convoy', cx: BUS_CX, cy: BUS_CY, dir: 1, hp: 1, maxHp: 1, time: 0, flash: false, door: 0, ramming: false, billFiring: 0, billAim: sim.billAimAt, spiked: false, welded: false },
              DEPTH_W
            );
            const bp = bodyPt(target, m.x, m.y);
            tr.tp = { x1: m.x, y1: m.y, z1: m.h, x2: bp.x, y2: bp.y, z2: (target.isFlying ? FLYER_HOVER_Z * 0.7 : 0) + (target.vehicle ? 38 : 15) };
          };
          const liveBillBonus = liveBridgeRef.current.progress.billDamageBonus;
          const billMastery = sim.commanderLevel >= MASTERY_LEVEL ? 1.1 : 1.0;
          if (sim.billBarrageActiveTimer > 0) {
            sim.billBarrageActiveTimer -= dt;
            if (Math.random() < 0.32) {
              const targetZombies = sim.units.filter(
                (u) =>
                  u.team === 'zombie' &&
                  u.state !== 'corpse' &&
                  u.state !== 'dying' &&
                  u.hp > 0
              );
              if (targetZombies.length > 0) {
                const target = targetZombies[Math.floor(Math.random() * targetZombies.length)];
                const dmg = Math.round(
                  (17 + liveBillBonus) * billMastery * (1 - target.bulletResist * 0.7)
                );
                target.hp -= dmg;
                target.whiteFlashTimer = 0.09;
                target.vx += 15 * awayFromBus(target.x);
                sim.billFiringVisual = 0.1;
                soundFX.playRifle();
                spawnWeaponTracerAndShell(
                  sim.busX + 104,
                  sim.busY + 62,
                  76,
                  target.x,
                  target.y,
                  target.x >= sim.busX + 104 ? 1 : -1,
                  'rifle'
                );
                billShotTps(target);
                spawnBloodParticles(target.x, target.y, 12, 6);
                addFloatingText(`${dmg}`, target.x, target.y, 20, '#fde047', true, 'WACK!');
              }
            }
          } else {
            sim.billShotTimer -= dt;
            if (sim.billShotTimer <= 0) {
              // Highway: whoever is closest to the bus down the road. SIEGE: closest on any side
              const billReach = (zx: number, zy: number) =>
                siege ? Math.hypot(zx - BUS_CX, (zy - BUS_CY) * DEPTH_W) : zx;
              const closeZombie = sim.units
                .filter(
                  (u) =>
                    u.team === 'zombie' &&
                    u.state !== 'corpse' &&
                    u.state !== 'dying' &&
                    billReach(u.x, u.y) < (siege ? 300 : 265) &&
                    u.hp > 0
                )
                .sort((a, b) => billReach(a.x, a.y) - billReach(b.x, b.y))[0];
              if (closeZombie) {
                sim.billShotTimer = 2.4;
                sim.billFiringVisual = 0.14;
                soundFX.playRifle();
                scareCrows();
                const dmg = Math.round(
                  (19 + liveBillBonus) * billMastery * (1 - closeZombie.bulletResist * 0.7)
                );
                closeZombie.hp -= dmg;
                closeZombie.whiteFlashTimer = 0.1;
                closeZombie.vx += 16 * awayFromBus(closeZombie.x);
                spawnWeaponTracerAndShell(
                  sim.busX + 104,
                  sim.busY + 62,
                  76,
                  closeZombie.x,
                  closeZombie.y,
                  closeZombie.x >= sim.busX + 104 ? 1 : -1,
                  'rifle'
                );
                billShotTps(closeZombie);
                spawnBloodParticles(closeZombie.x, closeZombie.y, 12, 8);
                addFloatingText(`${dmg}`, closeZombie.x, closeZombie.y, 20, '#fde047');
              } else {
                sim.billShotTimer = 0.35;
              }
            }
          }

          // Active Fire Zones (Red Barrel Napalm — Burns Zombies & Cremates Corpses!)
          for (let i = sim.fireZones.length - 1; i >= 0; i--) {
            const fz = sim.fireZones[i];
            fz.duration -= dt;
            if (fz.duration <= 0) {
              sim.fireZones.splice(i, 1);
              continue;
            }
            for (let uIdx = 0; uIdx < sim.units.length; uIdx++) {
              const u = sim.units[uIdx];
              const dist = Math.hypot(u.x - fz.x, (u.y - fz.y) * 1.45);
              if (dist <= fz.radius) {
                if (u.state === 'corpse') {
                  u.hp = -999;
                  u.corpseTimer = -999;
                  addFloatingText('CALCINADO', u.x, u.y, 14, '#f97316', true);
                } else if (u.team === 'zombie' && u.hp > 0) {
                  u.hp -= (fz.dps ?? 15) * dt;
                  if (Math.random() < 0.08) {
                    u.whiteFlashTimer = 0.06;
                  }
                }
              }
            }
          }

          // Acid globs in flight → splash damage + corrosive puddle
          for (let i = sim.acidBlobs.length - 1; i >= 0; i--) {
            const b = sim.acidBlobs[i];
            b.t += dt;
            const k = Math.min(1, b.t / b.dur);
            b.x = b.sx + (b.tx - b.sx) * k;
            b.y = b.sy + (b.ty - b.sy) * k;
            b.z = 22 * (1 - k) + Math.sin(k * Math.PI) * 38;
            if (k < 1) continue;
            sim.acidBlobs.splice(i, 1);
            soundFX.playAcidSplash();
            for (let sp = 0; sp < 10; sp++) {
              const ang = Math.random() * Math.PI * 2;
              sim.particles.push({
                x: b.tx,
                y: b.ty,
                z: 2,
                vx: Math.cos(ang) * (25 + Math.random() * 35),
                vy: Math.sin(ang) * 10,
                vz: 25 + Math.random() * 45,
                color: sp % 2 === 0 ? '#84cc16' : '#d9f99d',
                size: 2,
                life: 0.35 + Math.random() * 0.2,
                maxLife: 0.55,
              });
            }
            if (b.hitsBus) {
              sim.busHp = Math.max(0, sim.busHp - b.dmg);
              sim.busDamagedEver = true;
              sim.rage = Math.min(100, sim.rage + b.dmg * 0.3);
              addFloatingText(`${b.dmg}`, b.tx, b.ty, 22, '#a3e635', true, 'ÁCIDO!');
              if (sim.busHp <= 0 && sim.phase === 'combat') {
                sim.phase = 'defeat';
                soundFX.playExplosion();
                setZombiesKilledCount(sim.zombiesKilled);
                if (fortress) syncFortressHud();
                setBattleResult('defeat');
              }
            } else {
              sim.units.forEach((t) => {
                if (
                  t.team === 'survivor' &&
                  !t.isFlying &&
                  !t.inTowerId &&
                  t.hp > 0 &&
                  t.state !== 'corpse' &&
                  t.state !== 'dying' &&
                  Math.hypot(t.x - b.tx, (t.y - b.ty) * 1.4) <= 20 &&
                  !(t.isHero && heroOutfitCfg().acidImmune)
                ) {
                  const acidDmg = t.isHero ? Math.round(b.dmg * heroOutfitCfg().damageTakenMult) : b.dmg;
                  t.hp -= acidDmg;
                  t.whiteFlashTimer = 0.12;
                  sim.rage = Math.min(100, sim.rage + b.dmg * 0.18);
                  addFloatingText(`${acidDmg}`, t.x, t.y, 22, '#a3e635', true, 'ÁCIDO!');
                }
              });
            }
            sim.acidPools.push({ x: b.tx, y: b.ty, radius: 22, duration: 4.2, maxDuration: 4.2, dps: 6 });
          }

          for (let i = sim.acidPools.length - 1; i >= 0; i--) {
            const ap = sim.acidPools[i];
            ap.duration -= dt;
            if (ap.duration <= 0) {
              sim.acidPools.splice(i, 1);
              continue;
            }
            sim.units.forEach((t) => {
              if (
                t.team === 'survivor' &&
                !t.isFlying &&
                !t.inTowerId &&
                t.hp > 0 &&
                t.state !== 'corpse' &&
                t.state !== 'dying' &&
                Math.hypot(t.x - ap.x, (t.y - ap.y) * 1.4) <= ap.radius &&
                !(t.isHero && heroOutfitCfg().acidImmune)
              ) {
                t.hp -= ap.dps * dt * (t.isHero ? heroOutfitCfg().damageTakenMult : 1);
                if (Math.random() < 0.05) t.whiteFlashTimer = 0.06;
              }
            });
          }

          // HERO projectiles: piercing arrows, bazooka rockets and thrown grenades
          for (let i = sim.heroShots.length - 1; i >= 0; i--) {
            const p = sim.heroShots[i];
            if (p.kind === 'grenade') {
              p.t += dt;
              const k = Math.min(1, p.t / p.dur);
              p.x = p.sx + (p.tx - p.sx) * k;
              p.y = p.sy + (p.ty - p.sy) * k;
              p.z = 20 * (1 - k) + Math.sin(k * Math.PI) * 46;
              if (k >= 1) {
                sim.heroShots.splice(i, 1);
                // Molotov: modest blast, but the road keeps burning (scaled with the hero's damage)
                triggerExplosion(p.x, p.y, p.blast, 0, !!p.fire, p.dmg, p.fire ? Math.round(p.dmg * 0.6) : undefined);
                if (p.skin === 'dynamite') sim.screenShake = 14;
                collectPickupsOnSegment(p.x, p.y, p.x, p.y, Math.max(30, p.blast));
                if (sim.barricadeHp > 0 && Math.abs(sim.barricadeX - p.x) <= p.blast) {
                  damageEnemyBarricade(Math.round(p.dmg * 0.6), p.y);
                }
              }
              continue;
            }
            const stepX = p.vx * dt;
            const stepY = p.vy * dt;
            p.x += stepX;
            p.y += stepY;
            if (thirdPerson) p.z += (18 - p.z) * Math.min(1, dt * 3);
            p.traveled += Math.hypot(stepX, stepY * (thirdPerson ? DEPTH_W : 1));
            collectPickupsOnSegment(p.x - stepX, p.y - stepY, p.x, p.y);
            // Flies until it hits a zombie or leaves the battlefield
            if (p.y < ROAD_Y_MIN - 30 || p.y > ROAD_Y_MAX + 30 || p.x < -20 || p.x > WORLD_WIDTH + 20) {
              p.traveled = p.range;
            }
            let done = false;
            // Rockets / arrows smash into the enemy barricade
            if (p.vx > 0 && sim.barricadeHp > 0 && p.x >= sim.barricadeX - 16) {
              if (p.kind === 'rocket') triggerExplosion(p.x, p.y, p.blast, 0, false, p.dmg);
              damageEnemyBarricade(Math.round(p.dmg * (p.kind === 'rocket' ? 0.7 : 0.5)), p.y);
              done = true;
            }
            if (!done) {
              for (const z of sim.units) {
                if (z.team !== 'zombie' || z.hp <= 0 || z.state === 'corpse' || z.state === 'dying') continue;
                if (p.hitIds.includes(z.id)) continue;
                const zp = bodyPt(z, p.x, p.y);
                const struck = thirdPerson
                  ? Math.hypot(zp.x - p.x, (zp.y - p.y) * DEPTH_W) <= 15
                  : Math.abs(zp.x - p.x) <= 10 && Math.abs(zp.y - p.y) <= 16;
                if (struck) {
                  if (p.kind === 'rocket') {
                    triggerExplosion(p.x, p.y, p.blast, 0, false, p.dmg);
                    done = true;
                    break;
                  }
                  const dmg = Math.max(1, Math.round(p.dmg * (1 - z.bulletResist * 0.5)));
                  heroHit(z, dmg, 10, p.vx >= 0 ? 1 : -1, 'THWACK!');
                  p.hitIds.push(z.id);
                  p.pierce -= 1;
                  if (p.pierce <= 0) {
                    done = true;
                    break;
                  }
                }
              }
            }
            if (!done && p.traveled >= p.range) {
              if (p.kind === 'rocket') triggerExplosion(p.x, p.y, p.blast, 0, false, p.dmg);
              done = true;
            }
            if (done) sim.heroShots.splice(i, 1);
          }

          // Obstacles & Medkit Healing Field Simulation
          sim.medkitTickTimer += dt;
          const emitHealPopup = sim.medkitTickTimer >= 1.0;
          if (emitHealPopup) sim.medkitTickTimer = 0;

          for (let i = sim.obstacles.length - 1; i >= 0; i--) {
            const obs = sim.obstacles[i];
            if (obs.whiteFlashTimer > 0) {
              obs.whiteFlashTimer = Math.max(0, obs.whiteFlashTimer - dt);
            }

            if (obs.type === 'medkit') {
              obs.healDuration = (obs.healDuration ?? 7.0) - dt;
              if (obs.healDuration <= 0) {
                sim.obstacles.splice(i, 1);
                continue;
              }
              const healRate = TACTICAL_ITEM_CONFIGS.medkit.healsPerSec ?? 12;
              const radius = TACTICAL_ITEM_CONFIGS.medkit.radius;
              sim.units.forEach((u) => {
                if (
                  u.team === 'survivor' &&
                  !u.isStationary &&
                  u.state !== 'corpse' &&
                  u.hp > 0 &&
                  u.hp < u.maxHp &&
                  Math.hypot(u.x - obs.x, (u.y - obs.y) * 1.35) <= radius
                ) {
                  u.hp = Math.min(u.maxHp, u.hp + healRate * dt);
                  if (emitHealPopup) {
                    addFloatingText(`+${healRate}`, u.x, u.y, 20, '#4ade80');
                  }
                }
              });
              continue;
            }

            if (obs.hp <= 0) {
              if (obs.type === 'red_barrel') {
                triggerExplosion(obs.x, obs.y, 54, 18, true, 75);
              } else {
                soundFX.playBarricadeBash();
              }
              sim.obstacles.splice(i, 1);
            }
          }

          // WASD Direct Movement + Combat AI
          const keys = sim.keysPressed;
          const wasdDx =
            (keys.has('d') || keys.has('arrowright') ? 1 : 0) -
            (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
          const wasdDy =
            (keys.has('s') || keys.has('arrowdown') ? 1 : 0) -
            (keys.has('w') || keys.has('arrowup') ? 1 : 0);
          const heroAliveNow = sim.units.some(
            (h) => h.isHero && h.hp > 0 && h.state !== 'dying' && h.state !== 'corpse'
          );
          const isUsingWasd = !heroAliveNow && (wasdDx !== 0 || wasdDy !== 0);

          if (
            !sim.units.some(
              (u) =>
                u.team === 'survivor' &&
                u.state !== 'corpse' &&
                u.state !== 'dying' &&
                u.id === sim.selectedUnitId
            )
          ) {
            const firstAlive = sim.units.find(
              (u) =>
                u.team === 'survivor' &&
                u.state !== 'corpse' &&
                u.state !== 'dying' &&
                u.hp > 0
            );
            if (firstAlive) {
              sim.selectedUnitId = firstAlive.id;
              firstAlive.isPlayerControlled = true;
            }
          }

          // WATCHTOWERS: an empty tower calls the nearest walking ranged unit to climb in
          const isAliveUnit = (x?: InternalUnit | null) =>
            !!x && x.hp > 0 && x.state !== 'corpse' && x.state !== 'dying';
          for (const tower of sim.units) {
            if (tower.team !== 'survivor' || tower.subType !== 'watchtower' || !isAliveUnit(tower)) continue;
            const occ = tower.occupantId ? sim.units.find((o) => o.id === tower.occupantId) : null;
            if (
              occ &&
              isAliveUnit(occ) &&
              (occ.inTowerId === tower.id || occ.towerTargetId === tower.id)
            ) {
              tower.occupied = occ.inTowerId === tower.id;
              continue;
            }
            tower.occupantId = null;
            tower.occupied = false;
            let best: InternalUnit | null = null;
            let bestD = Infinity;
            for (const c of sim.units) {
              if (
                c.team !== 'survivor' ||
                !c.isRanged ||
                c.isStationary ||
                c.isFlying ||
                c.inTowerId ||
                c.towerTargetId ||
                !isAliveUnit(c) ||
                (c.isPlayerControlled && isUsingWasd)
              ) {
                continue;
              }
              const d = Math.hypot(c.x - tower.x, c.y - tower.y);
              if (d < bestD) {
                bestD = d;
                best = c;
              }
            }
            if (best) {
              best.towerTargetId = tower.id;
              tower.occupantId = best.id;
              addFloatingText('¡A LA TORRE!', best.x, best.y, 24, '#fde047');
            }
          }

          // BARRACKS: each one trains the troop the player chose and sends it out for courage.
          // It waits (trained troop held at the door) while its squad is full or courage is short
          if (sim.phase === 'combat') {
            const count = sim.units.length; // troops pushed below are not barracks: skip them
            const relievedIds: string[] = [];
            for (let bi = 0; bi < count; bi++) {
              const b = sim.units[bi];
              if (b.subType !== 'barracks' || b.team !== 'survivor') continue;
              if (b.hp <= 0 || b.state === 'dying' || b.state === 'corpse') continue;
              const troop = b.produces ?? BARRACKS_UNITS[0];
              const tcfg = SURVIVOR_CONFIGS[troop];
              const trainTime = tcfg.trainTime ?? 6;
              if (b.prodOn === false) {
                b.prodState = 'off';
                b.prodTimer = 0;
                b.prodProgress = 0;
                continue;
              }
              b.prodTimer = Math.min(trainTime, (b.prodTimer ?? 0) + dt);
              b.prodProgress = b.prodTimer / trainTime;
              b.prodState = 'on';
              if (b.prodTimer < trainTime) continue;
              let squad = 0;
              // Oldest troop of another kind (on foot): the one relieved when the squad is full
              let relieved: InternalUnit | null = null;
              for (const o of sim.units) {
                if (o.homeId !== b.id || o.team !== 'survivor' || o.hp <= 0) continue;
                if (o.state === 'dying' || o.state === 'corpse' || relievedIds.includes(o.id)) continue;
                squad++;
                if (!relieved && o.subType !== troop && !o.inTowerId && !o.towerTargetId) relieved = o;
              }
              // Squad full of the chosen troop already: nothing to do until one falls
              if (squad >= BARRACKS.maxTroops && !relieved) {
                b.prodState = 'full';
                continue;
              }
              if (sim.courage < tcfg.cost) {
                b.prodState = 'wait';
                continue;
              }
              if (squad >= BARRACKS.maxTroops && relieved) {
                // The player changed the troop with a full squad: the new one takes over from an
                // old one, so the choice always shows on the field
                relievedIds.push(relieved.id);
                addFloatingText('RELEVO', relieved.x, relieved.y, 30, '#a8a29e');
                for (let k = 0; k < 6; k++) {
                  const ang = Math.random() * Math.PI * 2;
                  sim.particles.push({
                    x: relieved.x,
                    y: relieved.y,
                    z: 8,
                    vx: Math.cos(ang) * (14 + Math.random() * 18),
                    vy: Math.sin(ang) * 6,
                    vz: 16 + Math.random() * 22,
                    color: '#a8a29e',
                    size: 2,
                    life: 0.3 + Math.random() * 0.2,
                    maxLife: 0.5,
                  });
                }
              }
              b.prodTimer = 0;
              b.prodProgress = 0;
              deploySurvivor(
                troop,
                false,
                clampN(b.x + b.facing * 20, 14, WORLD_WIDTH - 14),
                clampN(b.y + 5, ROAD_Y_MIN + 2, ROAD_Y_MAX),
                b
              );
              addFloatingText(`-${tcfg.cost}`, b.x, b.y, 40, '#7dd3fc');
            }
            if (relievedIds.length > 0) {
              if (sim.selectedUnitId && relievedIds.includes(sim.selectedUnitId)) sim.selectedUnitId = null;
              sim.units = sim.units.filter((o) => !relievedIds.includes(o.id));
            }
          }

          // INFESTED BUSES on the field this frame (survivors are kept out of their footprint)
          const vehicles = sim.units.filter((o) => o.vehicle && o.hp > 0);
          // SCREAMERS: the infected within earshot of a live one run and bite faster
          {
            const howls: InternalUnit[] = [];
            for (const o of sim.units) {
              if (
                o.team === 'zombie' &&
                o.screamRadius &&
                o.hp > 0 &&
                o.state !== 'dying' &&
                o.state !== 'corpse' &&
                o.state !== 'emerging'
              ) {
                howls.push(o);
              }
            }
            for (const o of sim.units) {
              if (o.team !== 'zombie' || o.baseSpeed === undefined) continue;
              let hasted = false;
              if (!o.screamRadius) {
                for (const sc of howls) {
                  if (Math.hypot(o.x - sc.x, (o.y - sc.y) * DEPTH_W) <= (sc.screamRadius ?? 0)) {
                    hasted = true;
                    break;
                  }
                }
              }
              if (hasted !== !!o.hasted) {
                o.hasted = hasted;
                o.speed = o.baseSpeed * (hasted ? SCREAM.speed : 1);
                o.attackCooldown = (o.baseCooldown ?? o.attackCooldown) * (hasted ? SCREAM.bite : 1);
              }
            }
          }

          // How many survivors are already on each zombie (kept up to date as each one picks below)
          const preyCount = new Map<string, number>();
          for (const o of sim.units) {
            if (o.team !== 'survivor' || !o.preyId) continue;
            if (o.hp <= 0 || o.state === 'dying' || o.state === 'corpse') o.preyId = undefined;
            else preyCount.set(o.preyId, (preyCount.get(o.preyId) ?? 0) + 1);
          }
          // SIEGE: what comes from each side of the bus and who covers it (kept up to date below)
          const sides = siege ? readSiegeSides() : null;
          // SIEGE: nobody walks up to the bus unopposed while its defenders are out. Every zombie
          // inside the defended zone that no one is on calls back the nearest defender that is
          // idle or busy far away (those already fighting near the bus stay on theirs)
          if (sides) {
            const live = new Map<string, InternalUnit>();
            for (const o of sim.units) {
              if (o.team === 'zombie' && o.hp > 0 && o.state !== 'corpse' && o.state !== 'dying') {
                live.set(o.id, o);
              }
            }
            const free: InternalUnit[] = [];
            for (const o of sim.units) {
              if (o.team !== 'survivor') continue;
              const fights = o.hp > 0 && o.state !== 'dying' && o.state !== 'corpse' && coversSide(o);
              if (o.recallId) {
                const z = live.get(o.recallId);
                if (!fights || !z || (z.busD ?? 0) > SIEGE_LEASH + 40) o.recallId = undefined;
              }
              if (fights && !o.recallId) {
                const z = o.preyId ? live.get(o.preyId) : undefined;
                if (!z || (z.busD ?? 0) > SIEGE_LEASH) free.push(o);
              }
            }
            if (free.length > 0) {
              const urgent = [...live.values()]
                .filter((z) => (z.busD ?? Infinity) <= SIEGE_LEASH && (preyCount.get(z.id) ?? 0) <= 0)
                .sort((a, b) => (a.busD ?? 0) - (b.busD ?? 0));
              for (const z of urgent) {
                let pick = -1;
                let pickD = Infinity;
                for (let k = 0; k < free.length; k++) {
                  const r = free[k];
                  if (z.isFlying && !r.isRanged) continue;
                  const rd = Math.hypot(z.x - r.x, (z.y - r.y) * DEPTH_W);
                  if (rd < pickD) {
                    pickD = rd;
                    pick = k;
                  }
                }
                if (pick < 0) continue;
                free[pick].recallId = z.id;
                free.splice(pick, 1);
                if (free.length === 0) break;
              }
            }
          }

          for (let i = sim.units.length - 1; i >= 0; i--) {
            const u = sim.units[i];
            if (!Number.isFinite(u.x)) u.x = HERO_SPAWN.x;
            if (!Number.isFinite(u.y)) u.y = HERO_SPAWN.y;
            if (!Number.isFinite(u.z)) u.z = 0;
            if (!Number.isFinite(u.vx)) u.vx = 0;
            if (!Number.isFinite(u.vy)) u.vy = 0;
            if (!Number.isFinite(u.vz)) u.vz = 0;

            if (u.inTowerId) {
              const tower = sim.units.find((t) => t.id === u.inTowerId);
              if (!tower || tower.hp <= 0 || tower.state === 'dying' || tower.state === 'corpse') {
                // Tower destroyed: the shooter jumps down and keeps fighting on foot
                u.inTowerId = undefined;
                u.attackRange = u.baseAttackRange ?? u.attackRange;
                u.vz = 20;
                addFloatingText('¡TORRE CAÍDA!', u.x, u.y, 30, '#ef4444', true);
              } else {
                u.x = tower.x;
                u.y = tower.y + 0.5;
                u.z = TOWER_PLATFORM_Z;
                u.vx = 0;
                u.vy = 0;
                u.vz = 0;
              }
            }

            u.animTime += dt;
            if (u.whiteFlashTimer > 0) u.whiteFlashTimer = Math.max(0, u.whiteFlashTimer - dt);
            if ((u.critTelegraphTimer ?? 0) > 0) {
              u.critTelegraphTimer = Math.max(0, (u.critTelegraphTimer ?? 0) - dt);
            }
            if ((u.quoteTimer ?? 0) > 0) {
              u.quoteTimer = Math.max(0, (u.quoteTimer ?? 0) - dt);
            }
            if ((u.levelUpGlowTimer ?? 0) > 0) {
              u.levelUpGlowTimer = Math.max(0, (u.levelUpGlowTimer ?? 0) - dt);
            }

            // Smooth Ghost Health Bar trailing decay
            const targetGhost = Math.max(0, u.hp);
            if ((u.ghostHp ?? u.maxHp) > targetGhost) {
              u.ghostHp = Math.max(
                targetGhost,
                (u.ghostHp ?? u.maxHp) - dt * u.maxHp * 0.85
              );
            } else {
              u.ghostHp = targetGhost;
            }

            if (!u.inTowerId && (u.z > 0 || u.vz !== 0)) {
              u.z += u.vz * dt;
              u.vz -= 220 * dt;
              if (u.z <= 0) {
                u.z = 0;
                u.vz = 0;
              }
            }

            // Static structures (turret, Tesla, watchtower) are anchored: hits never push them
            if (u.team === 'survivor' && (u.isStationary || u.inTowerId)) {
              u.vx = 0;
              u.vy = 0;
            }
            if (Math.abs(u.vx) > 0.5 || Math.abs(u.vy) > 0.5) {
              // Heavy beasts (Triceratops, T-Rex) barely give ground when they are hit
              const give = 1 - (u.kbResist ?? 0);
              u.x += u.vx * give * dt;
              u.y += u.vy * give * dt;
              u.vx *= Math.pow(0.08, dt);
              u.vy *= Math.pow(0.08, dt);
            }

            if (siege) {
              // Arena bounds (the infected walk in from just outside it) and nobody crosses the bus
              const zb = u.team === 'zombie';
              u.x = clampN(u.x, zb ? -30 : 14, WORLD_WIDTH + (zb ? 30 : -14));
              u.y = clampN(u.y, ROAD_Y_MIN + (zb ? -10 : 2), ROAD_Y_MAX + (zb ? 70 : 0));
              if (!u.isFlying && !u.inTowerId && !u.isStationary) {
                const free = outOfBus(u.x, u.y);
                u.x = free.x;
                u.y = free.y;
              }
            } else {
              u.x = Math.max(sim.busX + 102, Math.min(sim.barricadeX - 10, u.x));
              u.y = Math.max(ROAD_Y_MIN, Math.min(ROAD_Y_MAX, u.y));
            }
            // Nobody walks through an Infested Bus: survivors are shoved to its nearest side
            if (u.team === 'survivor' && !u.isFlying && !u.inTowerId && !u.isStationary) {
              for (const v of vehicles) {
                const x0 = v.x - INFESTED_BUS.hw;
                const x1 = v.x + INFESTED_BUS.hw;
                const y0 = v.y - INFESTED_BUS.up;
                const y1 = v.y + INFESTED_BUS.down;
                if (u.x <= x0 || u.x >= x1 || u.y <= y0 || u.y >= y1) continue;
                const m = Math.min(u.x - x0, x1 - u.x, u.y - y0, y1 - u.y);
                if (m === u.x - x0) u.x = x0;
                else if (m === x1 - u.x) u.x = x1;
                else if (m === u.y - y0) u.y = y0;
                else u.y = y1;
              }
            }

            if (u.state === 'dying') {
              u.deathProgress = (u.deathProgress ?? 0) + dt / 0.4;
              if (u.deathProgress >= 1) {
                u.markedForRemoval = true;
              }
              continue;
            }

            if (u.state === 'corpse') {
              u.corpseTimer = (u.corpseTimer ?? 6.0) - dt;
              if (u.corpseTimer <= -900) {
                u.markedForRemoval = true;
                continue;
              }
              if (u.corpseTimer <= 0) {
                const rawType = u.infectedZombieType ?? 'walker';
                const zType = mission.id <= 2 && rawType === 'runner' ? 'walker' : rawType;
                soundFX.playZombieReanimate();
                spawnZombie(zType, u.x, u.y, true, 0.75);
                u.markedForRemoval = true;
              }
              continue;
            }

            if (u.hp <= 0 && !u.deathProcessed) {
              u.deathProcessed = true;
              u.isPlayerControlled = false;
              stampBloodDecal(u.x, u.y, 11);
              spawnBloodParticles(u.x, u.y, 8, 22, u.subType === 'bloated');

              if (u.team === 'zombie') {
                sim.zombiesKilled += 1;
                const rageGain = u.rageReward ?? 4;
                sim.rage = Math.min(100, sim.rage + rageGain);

                const xpGain = ZOMBIE_XP_REWARD[u.subType as ZombieType] ?? 10;
                awardCommanderXp(xpGain);

                if (u.vehicle) {
                  // INFESTED BUS: its fuel tank goes up and takes the infected around it along
                  triggerExplosion(u.x, u.y - 10, INFESTED_BUS.blast, 40, true, 160);
                  sim.screenShake = Math.max(sim.screenShake, 14);
                  addFloatingText('¡BUS DESTRUIDO!', u.x, u.y - 70, 30, '#bef264', true);
                  for (let k = 0; k < 3; k++) {
                    sim.pickups.push({
                      id: `pk_${Date.now()}_${Math.random()}`,
                      kind: 'courage',
                      amount: 25,
                      x: u.x + (k - 1) * 36,
                      y: u.y + 6,
                      z: 14,
                      life: 14.0,
                    });
                  }
                  u.markedForRemoval = true;
                } else if (u.explodesOnDeath) {
                  // (a Zombie Bomb's blast grows with it; the fat paramedic's is always the same)
                  triggerExplosion(u.x, u.y, 46, u.suicide ? u.damage : 30, false, 55);
                  u.markedForRemoval = true;
                } else {
                  u.state = 'dying';
                  u.deathProgress = 0;
                }

                if (Math.random() < (u.courageDropChance ?? 0.25)) {
                  sim.pickups.push({
                    id: `pk_${Date.now()}_${Math.random()}`,
                    kind: 'courage',
                    amount: 25,
                    x: u.x,
                    y: u.y,
                    z: 10,
                    life: 12.0,
                  });
                }
                continue;
              } else {
                if (u.isHero) {
                  sim.heroRespawnTimer = HERO_RESPAWN_SECONDS;
                  sim.heroJoy = { active: false, pointerId: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
                  sim.heroJoyPending = null;
                  addFloatingText('¡HÉROE CAÍDO!', u.x, u.y, 30, '#ef4444', true);
                }
                if (u.infectedZombieType) {
                  u.state = 'corpse';
                  u.corpseTimer = 6.0;
                  u.corpseMaxTimer = 6.0;
                } else {
                  u.state = 'dying';
                  u.deathProgress = 0;
                }
                continue;
              }
            }

            if (u.state === 'emerging') {
              if (u.animTime >= 1.1) {
                u.state = 'march';
                u.animTime = 0;
              }
              continue;
            }

            if (u.team === 'survivor' && SURVIVOR_CONFIGS[u.subType as SurvivorType]?.isSupport) {
              continue; // Watchtower: only holds a shooter (handled above)
            }

            // Legs keep walking while the arms shoot / reload (walking to a tower, backing away)
            u.moving = false;
            let walkingToTower = false;
            if (u.team === 'survivor' && u.towerTargetId && !u.inTowerId) {
              const tower = sim.units.find((t) => t.id === u.towerTargetId);
              if (!tower || tower.hp <= 0 || tower.state === 'dying' || (u.isPlayerControlled && isUsingWasd)) {
                if (tower && tower.occupantId === u.id) tower.occupantId = null;
                u.towerTargetId = undefined;
              } else {
                const dx = tower.x - u.x;
                const dy = tower.y - u.y;
                const dist = Math.hypot(dx, dy);
                if (dist <= 5) {
                  u.towerTargetId = undefined;
                  u.inTowerId = tower.id;
                  u.baseAttackRange = u.attackRange;
                  u.attackRange = Math.round(u.attackRange * TOWER_RANGE_BONUS);
                  tower.occupied = true;
                  if (u.state !== 'attack' && u.state !== 'reload') u.state = 'march';
                  addFloatingText('¡EN POSICIÓN!', tower.x, tower.y - 20, 30, '#4ade80', true);
                  continue;
                }
                // It keeps walking to the tower but is no longer defenseless on the way: it falls
                // through to the normal combat logic below and shoots (and reloads) on the move
                const way = routeAroundBus(u.x, u.y, tower.x, tower.y);
                const wdx = way ? way.x - u.x : dx;
                const wdy = way ? way.y - u.y : dy;
                const wdist = Math.hypot(wdx, wdy) || 1;
                const step = Math.min(wdist, u.speed * 1.3 * dt);
                u.x += (wdx / wdist) * step;
                u.y += (wdy / wdist) * step;
                walkingToTower = true;
                u.moving = true;
                if (u.state !== 'attack' && u.state !== 'reload') {
                  u.facing = wdx >= 0 ? 1 : -1;
                  u.state = 'march';
                }
              }
            }

            // RANGED UNITS KEEP THEIR FIRING DISTANCE: when a zombie gets too close they back away
            // from it (still shooting and reloading on the move) instead of waiting to be bitten
            let kiting = false;
            if (
              u.team === 'survivor' &&
              u.isRanged &&
              !u.isHero &&
              !u.isStationary &&
              !u.isFlying &&
              !u.inTowerId &&
              !walkingToTower &&
              !(u.isPlayerControlled && isUsingWasd)
            ) {
              let threat: InternalUnit | null = null;
              let threatD = Infinity;
              for (const z of sim.units) {
                if (z.team !== 'zombie' || z.hp <= 0 || z.isFlying) continue;
                if (z.state === 'corpse' || z.state === 'dying' || z.state === 'emerging') continue;
                const zd = Math.hypot(z.x - u.x, (z.y - u.y) * DEPTH_W);
                if (zd < threatD) {
                  threatD = zd;
                  threat = z;
                }
              }
              if (threat && threatD < u.attackRange * KITE_RATIO) {
                let nx: number;
                let ny: number;
                if (siege && (u.chainTargets > 0 || (u.pellets === 1 && !u.isFlame))) {
                  // SIEGE, guns that aim freely: straight away from it
                  let ax = u.x - threat.x;
                  let ay = u.y - threat.y;
                  if (Math.hypot(ax, ay) < 8) {
                    ax = BUS_CX - u.x; // right on top of it: fall back toward the bus
                    ay = BUS_CY - u.y;
                  }
                  const al = Math.hypot(ax, ay) || 1;
                  nx = u.x + (ax / al) * u.speed * dt;
                  ny = u.y + (ay / al) * u.speed * 0.75 * dt;
                } else {
                  // Lane weapons: back away along the lane while lining up with the zombie, so the
                  // retreat never costs them their line of fire
                  const ddx = u.x - threat.x;
                  const ddy = threat.y - u.y;
                  const sx = Math.abs(ddx) > 3 ? Math.sign(ddx) : Math.sign(BUS_CX - u.x) || -1;
                  nx = u.x + sx * u.speed * dt;
                  ny = Math.abs(ddy) > 6 ? u.y + Math.sign(ddy) * u.speed * 0.65 * dt : u.y;
                }
                if (siege) {
                  const free = outOfBus(
                    clampN(nx, 14, WORLD_WIDTH - 14),
                    clampN(ny, ROAD_Y_MIN + 2, ROAD_Y_MAX)
                  );
                  nx = free.x;
                  ny = free.y;
                } else {
                  nx = clampN(nx, sim.busX + 102, sim.barricadeX - 10);
                  ny = clampN(ny, ROAD_Y_MIN, ROAD_Y_MAX);
                }
                // SIEGE: never flee far from the bus it is defending
                const fromBus = (px: number, py: number) =>
                  Math.hypot(px - BUS_CX, (py - BUS_CY) * DEPTH_W);
                const leashOk =
                  !siege || fromBus(nx, ny) <= SIEGE_LEASH || fromBus(nx, ny) <= fromBus(u.x, u.y);
                // Cornered (end of the road, against the bus): it stands its ground and keeps firing
                if (leashOk && Math.hypot(nx - u.x, ny - u.y) > u.speed * dt * 0.3) {
                  u.x = nx;
                  u.y = ny;
                  kiting = true;
                  u.moving = true;
                  if (u.state !== 'attack' && u.state !== 'reload') {
                    u.facing = threat.x >= u.x ? 1 : -1; // walks backwards, facing the enemy
                    u.state = 'march';
                  }
                }
              }
            }

            if (u.team === 'survivor') {
              for (let pIdx = sim.pickups.length - 1; pIdx >= 0; pIdx--) {
                const pk = sim.pickups[pIdx];
                if (Math.hypot(u.x - pk.x, u.y - pk.y) <= 24) {
                  soundFX.playCouragePickup();
                  sim.courage = Math.min(100, sim.courage + pk.amount);
                  setCourage(Math.floor(sim.courage));
                  addFloatingText(`+${pk.amount}`, pk.x, pk.y, 16, '#38bdf8', true);
                  sim.pickups.splice(pIdx, 1);
                }
              }
            }

            // HERO: does nothing on its own — moved by the joystick / WASD, attacks only on command
            if (u.isHero) {
              // THIRD PERSON: a finger resting still on the right side holds the trigger
              const tdrag = sim.tpDrag;
              if (thirdPerson && tdrag && !tdrag.firing && tdrag.moved < 10 && performance.now() - tdrag.at >= 260) {
                tdrag.firing = true;
                heroFirePress(tdrag.pointerId, sim.mouseLogical.x, sim.mouseLogical.y);
              }
              // SIEGE: a finger resting still on the joystick zone becomes a held shot
              const pend = sim.heroJoyPending;
              if (pend && performance.now() - pend.at >= JOY_PENDING.holdMs) {
                sim.heroJoyPending = null;
                heroFirePress(pend.pointerId, pend.x, pend.y);
              }
              const joy = sim.heroJoy;
              let mx = joy.active ? joy.dx : 0;
              let my = joy.active ? joy.dy : 0;
              if (thirdPerson) {
                // THIRD PERSON: W/S walk along the camera, A/D sideways (the joystick likewise);
                // the arrow keys turn the camera instead
                let fwd = joy.active ? -joy.dy : (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0);
                let side = joy.active ? joy.dx : (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
                const len = Math.hypot(fwd, side);
                if (len > 1) {
                  fwd /= len;
                  side /= len;
                }
                const cfx = Math.cos(sim.tpYaw);
                const cfz = Math.sin(sim.tpYaw);
                mx = cfx * fwd - cfz * side;
                // (ground depth is weighted, so the same pace in every direction)
                my = (cfz * fwd + cfx * side) / (DEPTH_W * 0.8);
              } else if (!joy.active && (wasdDx !== 0 || wasdDy !== 0)) {
                const len = Math.hypot(wasdDx, wasdDy) || 1;
                mx = wasdDx / len;
                my = wasdDy / len;
              }
              const mag = Math.hypot(mx, my);
              if (mag > 0.12) {
                u.x += mx * u.speed * dt;
                u.y += my * u.speed * 0.8 * dt;
                // While shooting the hero keeps facing its aim (forward by default);
                // otherwise it turns toward where it walks
                if (Math.abs(mx) > 0.15 && sim.heroAimTimer <= 0) u.facing = mx > 0 ? 1 : -1;
                sim.heroMoving = true;
              } else {
                sim.heroMoving = false;
                if (u.state === 'march') u.animTime -= dt; // stand still
              }
              if (u.state === 'attack') {
                u.attackProgress += dt / 0.22;
                if (u.attackProgress >= 1) {
                  u.attackProgress = 0;
                  u.state = 'march';
                }
              }
              const hw = HERO_WEAPONS[sim.heroWeapon];
              const reloadDur = hw.reloadTime * heroOutfitCfg().reloadMult;
              if (sim.heroCd > 0) sim.heroCd -= dt;
              if (sim.heroDryFireCd > 0) sim.heroDryFireCd -= dt;
              if (sim.heroAimTimer > 0) sim.heroAimTimer -= dt;
              else u.heroAim = (u.heroAim ?? 0) * Math.pow(0.02, dt); // gun eases back to level
              // THIRD PERSON: the hero picks up what it walks over and its sight aims by itself at
              // the nearest infected on screen (it fires when the player says so); an empty weapon
              // reloads by itself
              if (thirdPerson) {
                for (let i = sim.pickups.length - 1; i >= 0; i--) {
                  const pk = sim.pickups[i];
                  if (Math.hypot(pk.x - u.x, (pk.y - u.y) * DEPTH_W) <= 30) collectPickupIndex(i);
                }
                // (the sight follows by itself; the player pulls the trigger)
                const tgt = tpsAutoTarget(u, hw.category === 'melee' ? hw.range + 8 : hw.range, hw.category !== 'melee');
                sim.tpTargetId = tgt ? tgt.id : null;
                if (tgt) {
                  const zx = tgt.vehicle ? clampN(u.x, tgt.x - INFESTED_BUS.hw, tgt.x + INFESTED_BUS.hw) : tgt.x;
                  const zy = tgt.vehicle ? tgt.y - 38 : tgt.y - 15 - (tgt.isFlying ? FLYER_HOVER_Z * 0.7 : 0);
                  sim.heroAimPoint = { x: zx, y: zy };
                } else {
                  // Nothing in sight: straight ahead, the way the camera looks
                  const ax = u.x + Math.cos(sim.tpYaw) * TPS_AIM.ahead;
                  const ay = u.y + (Math.sin(sim.tpYaw) * TPS_AIM.ahead) / DEPTH_W;
                  sim.heroAimPoint = { x: ax, y: ay - 15 };
                }
                if (hw.magSize > 0 && sim.heroAmmo[hw.id] <= 0 && sim.heroReload <= 0) requestHeroReload();
              }
              let heldFire = keys.has('j') || keys.has('k');
              sim.heroFirePointers.forEach((t0) => {
                if (now - t0 >= HOLD_TO_FIRE_MS) heldFire = true;
              });
              // A press held through a reload doesn't fire on its own afterwards
              if (sim.heroFireLock) {
                const pressing = sim.heroFirePointers.size > 0 || keys.has('j') || keys.has('k');
                if (!pressing) sim.heroFireLock = false; // released → next press can fire
                else if (!(hw.reloadPerShell && sim.heroReload > 0)) heldFire = false;
              }
              const wantsAttack = heldFire || sim.heroTapAttack;

              if (sim.heroReload > 0) {
                // Shotgun can interrupt its shell-by-shell reload to fire what it has
                if (hw.reloadPerShell && heldFire && sim.heroAmmo[hw.id] > 0) {
                  sim.heroReload = 0;
                  sim.heroReloadStage = 0;
                  u.reloadProgress = 0;
                  u.state = 'march';
                } else {
                  u.state = 'reload';
                  sim.heroReload -= dt;
                  const rp = Math.max(0, Math.min(1, 1 - sim.heroReload / Math.max(0.01, reloadDur)));
                  u.reloadProgress = rp;
                  // Staged reload foley + the empty magazine flying out onto the road
                  if (hw.reloadPerShell) {
                    if (sim.heroReloadStage === 0 && rp >= 0.75) {
                      sim.heroReloadStage = 1;
                      soundFX.playHeroReload('shell');
                    }
                  } else if (hw.id === 'bazooka') {
                    if (sim.heroReloadStage === 0 && rp >= 0.5) {
                      sim.heroReloadStage = 1;
                      soundFX.playHeroReload('rocket');
                    } else if (sim.heroReloadStage === 1 && rp >= 0.85) {
                      sim.heroReloadStage = 2;
                      soundFX.playHeroReload('rack');
                    }
                  } else {
                    if (sim.heroReloadStage === 0 && rp >= 0.08) {
                      sim.heroReloadStage = 1;
                      soundFX.playHeroReload('out');
                      const mags = hw.id === 'dual_pistol' ? 2 : 1;
                      for (let m = 0; m < mags && sim.shells.length < 40; m++) {
                        sim.shells.push({
                          x: u.x + u.facing * (4 + m * 4),
                          y: u.y + m * 2,
                          z: 18,
                          vx: -u.facing * (8 + Math.random() * 10),
                          vy: (Math.random() - 0.5) * 6,
                          vz: 30 + Math.random() * 15,
                          bounces: 0,
                          color: '#27272a',
                          w: 3,
                          h: 5,
                        });
                      }
                    } else if (sim.heroReloadStage === 1 && rp >= 0.62) {
                      sim.heroReloadStage = 2;
                      soundFX.playHeroReload('in');
                    } else if (sim.heroReloadStage === 2 && rp >= 0.78) {
                      sim.heroReloadStage = 3;
                      soundFX.playHeroReload('rack');
                    }
                  }
                  if (sim.heroReload <= 0) {
                    sim.heroReloadStage = 0;
                    if (hw.reloadPerShell) {
                      sim.heroAmmo[hw.id] = Math.min(hw.magSize, sim.heroAmmo[hw.id] + 1);
                      if (sim.heroAmmo[hw.id] < hw.magSize) {
                        sim.heroReload = reloadDur; // next shell
                      }
                    } else {
                      sim.heroAmmo[hw.id] = hw.magSize;
                    }
                    if (sim.heroReload <= 0) {
                      sim.heroReload = 0;
                      u.reloadProgress = 0;
                      u.state = 'march';
                      addFloatingText('¡LISTO!', u.x, u.y, 40, '#4ade80', true);
                    }
                  }
                }
              }

              if (wantsAttack && sim.heroCd <= 0 && sim.heroReload <= 0) {
                sim.heroTapAttack = false;
                heroAttack(u);
                if (sim.heroFirePointers.size === 0) sim.heroAimPoint = null;
              }
              u.heroWeapon = sim.heroWeapon;
              continue;
            }

            if (u.state === 'reload') {
              u.reloadTimer += dt;
              u.reloadProgress = Math.min(1, u.reloadTimer / u.reloadTime);
              if (u.reloadTimer >= u.reloadTime) {
                u.ammo = u.maxAmmo;
                u.state = 'march';
                u.reloadProgress = 0;
              }
              if (u.isPlayerControlled && isUsingWasd && !u.isStationary && !u.inTowerId) {
                const len = Math.hypot(wasdDx, wasdDy) || 1;
                u.x += (wasdDx / len) * u.speed * 0.9 * dt;
                u.y += (wasdDy / len) * u.speed * 0.75 * dt;
              }
              continue;
            }

            if (u.state === 'attack') {
              u.attackProgress += dt / 0.28;
              if (u.attackProgress >= 1) {
                u.attackProgress = 0;
                if (u.isRanged && u.ammo <= 0) {
                  u.state = 'reload';
                  u.reloadTimer = 0;
                } else {
                  u.state = 'march';
                }
              }
              continue;
            }

            if (u.attackTimer > 0) {
              u.attackTimer = Math.max(0, u.attackTimer - dt);
              // Pre-critical telegraph flash on Berserker Zombie right before swinging!
              if (u.team === 'zombie' && u.subType === 'crit_zombie' && u.attackTimer <= 0.22) {
                u.critTelegraphTimer = 0.22;
              }
            }

            if (
              u.team === 'survivor' &&
              u.isPlayerControlled &&
              isUsingWasd &&
              !u.isStationary &&
              !u.inTowerId
            ) {
              const len = Math.hypot(wasdDx, wasdDy) || 1;
              u.x += (wasdDx / len) * u.speed * 1.25 * dt;
              u.y += (wasdDy / len) * u.speed * 0.95 * dt;
              u.facing = wasdDx < 0 ? -1 : 1;
              u.state = 'march';
            }

            if (u.team === 'survivor') {
              let closestZ: InternalUnit | null = null;
              let bestDist = Infinity;
              // SIEGE: the nearest zombie that is already on the bus (worth crossing over for)
              let busBiter: InternalUnit | null = null;
              let biterDist = Infinity;
              // SIEGE: the nearest zombie that attacks from range. Melee defenders charge it, and so do
              // the shooters it out-ranges (Farmer, Policeman, Pyro, the short-range troops...)
              let shooter: InternalUnit | null = null;
              let shooterDist = Infinity;
              let bestScore = Infinity;
              let shooterScore = Infinity;
              // The squad spreads out: a zombie other survivors are already on counts as farther away
              const spreads = !u.isPlayerControlled && !u.isStationary;
              const myReach = u.isRanged ? u.attackRange : SIEGE_CHARGE_BUSY;
              const maxCrowd = TARGET_SPREAD.perAlly * TARGET_SPREAD.max;
              // SIEGE: it walks to its target wherever that is / even out of the defended zone /
              // because it was called back for it
              let bestInZone = false;
              let bestFar = false;
              let bestRecalled = false;
              const myDps = u.damage / (Math.max(0.2, u.attackCooldown) + SIEGE_INTERCEPT.swing);
              const hunts =
                siege &&
                !u.isStationary &&
                !u.inTowerId &&
                !u.towerTargetId &&
                !SURVIVOR_CONFIGS[u.subType as SurvivorType]?.isSupport;
              // SIEGE: which side of the bus this defender covers (it holds its post there)
              if (sides && !u.isStationary && !u.isPlayerControlled && !u.inTowerId && !u.towerTargetId) {
                u.sideCd = (u.sideCd ?? 0) - dt;
                if (u.guardSec === undefined || u.sideCd <= 0) {
                  if (coversSide(u)) sides.cover[u.guardSec as number] -= 1;
                  const sec = pickSide(sides, u.isRanged, u.guardSec);
                  if (sec !== u.guardSec) {
                    u.guardSec = sec;
                    const np = guardPostIn(sec, u.isRanged);
                    u.guardX = np.x;
                    u.guardY = np.y;
                    u.sideCd = SIEGE_SIDES.rethink;
                  } else {
                    u.sideCd = 0.25;
                  }
                  if (coversSide(u)) sides.cover[sec] += 1;
                }
              }
              const mySide = sides && spreads ? u.guardSec : undefined;
              for (const other of sim.units) {
                if (
                  other.team === 'zombie' &&
                  other.state !== 'corpse' &&
                  other.state !== 'dying' &&
                  other.hp > 0 &&
                  (u.isRanged || !other.isFlying) // Flyers: only ranged attacks can reach them
                ) {
                  // Sniper prioritizes high-HP / armored threats in range!
                  const priorityBias =
                    u.subType === 'sniper' &&
                    (other.subType === 'bloated' || other.subType === 'armored')
                      ? -85
                      : 0;
                  const op = bodyPt(other, u.x, u.y);
                  const raw = Math.hypot(op.x - u.x, (op.y - u.y) * DEPTH_W);
                  const d = raw + priorityBias;
                  const others = spreads
                    ? (preyCount.get(other.id) ?? 0) - (u.preyId === other.id ? 1 : 0)
                    : 0;
                  // SIEGE melee: how many fighters a round on this zombie is (several only for tough ones)
                  const intercepts = hunts && spreads && !u.isRanged;
                  const needs = intercepts
                    ? Math.min(
                        SIEGE_INTERCEPT.maxOn,
                        Math.max(1, Math.ceil(other.maxHp / (myDps || 1) / SIEGE_INTERCEPT.secondsToKill))
                      )
                    : Infinity;
                  // SIEGE: a walking defender that fights and picks its own targets
                  const guards = hunts && spreads;
                  // A zombie nobody is on comes first, then a tough one still short of fighters
                  const crowd = !intercepts
                    ? guards
                      ? Math.min(4, others) * SIEGE_SORTIE.perAlly
                      : Math.min(TARGET_SPREAD.max, others) * TARGET_SPREAD.perAlly
                    : others === 0
                      ? 0
                      : (others < needs
                          ? SIEGE_INTERCEPT.underManned
                          : Math.floor(others / needs) * SIEGE_INTERCEPT.taken) +
                        others * SIEGE_INTERCEPT.perAlly;
                  // SIEGE: every defender looks after its own side of the bus first
                  const steps =
                    mySide === undefined
                      ? 0
                      : sideSteps(other.side ?? guardSector(other.x, other.y), mySide);
                  const sidePen = steps * SIEGE_SIDES.perStep;
                  const zBusD = Math.hypot(other.x - BUS_CX, (other.y - BUS_CY) * DEPTH_W);
                  const nearBus = zBusD <= SIEGE_LEASH;
                  // Near the bus: it walks to the ones on its side (fighters reach a bit farther round)
                  const inZone =
                    guards &&
                    nearBus &&
                    steps <= (u.isRanged ? SIEGE_SORTIE.sides : SIEGE_SIDES.reach);
                  // Far from the bus: it goes out to meet the ones coming down its side
                  const sortie =
                    guards && !nearBus && steps <= SIEGE_SORTIE.sides && zBusD <= SIEGE_SORTIE.range;
                  // Called back for this one: it got near the bus with nobody on it
                  const recalled = guards && u.recallId === other.id;
                  // In reach: squeezed below `myReach`, so it never loses to a zombie it must walk to.
                  // Out of the zone it would walk into: no spreading, the nearest of those still wins
                  const engageable = siege
                    ? raw < SIEGE_AGGRO || inZone || sortie || recalled
                    : Math.abs(other.x - u.x) < 210;
                  // SIEGE: the zombie it is already on. A fighter keeps it until it falls
                  const mine = guards && u.preyId === other.id;
                  const score = recalled
                    ? -4000
                    : mine && !u.isRanged && raw <= myReach
                      ? -1
                      : raw <= myReach
                        ? (myReach * Math.max(0, d + Math.min(crowd, maxCrowd))) / (myReach + maxCrowd)
                        : engageable
                          ? d +
                            crowd +
                            sidePen +
                            (sortie && raw >= SIEGE_AGGRO ? SIEGE_SORTIE.farPen : 0) -
                            (mine ? SIEGE_INTERCEPT.keep : 0)
                          : d + 50000;
                  if (score < bestScore) {
                    bestScore = score;
                    bestDist = d;
                    closestZ = other;
                    bestInZone = inZone || sortie || recalled;
                    bestFar = sortie;
                    bestRecalled = recalled;
                  }
                  // On the bus: the defenders of that side go, and anybody else while it lacks them
                  if (
                    siege &&
                    (steps <= 1 || others < SIEGE_SIDES.onBiter) &&
                    gapToBus(other) <= 60
                  ) {
                    const biterScore = raw + sidePen + Math.min(3, others) * 120;
                    if (biterScore < biterDist) {
                      biterDist = biterScore;
                      busBiter = other;
                    }
                  }
                  if (
                    hunts &&
                    other.spitsAcid &&
                    (!u.isRanged || u.attackRange <= other.attackRange) &&
                    raw + crowd + sidePen < shooterScore &&
                    (other.spitting ||
                      Math.hypot(other.x - BUS_CX, (other.y - BUS_CY) * DEPTH_W) <=
                        SIEGE_LEASH + SIEGE_CHARGE_MARGIN)
                  ) {
                    shooterScore = raw + crowd + sidePen;
                    shooterDist = raw;
                    shooter = other;
                  }
                }
              }

              // SIEGE: these defenders do not wait for an enemy that shoots from afar. Unless they
              // already have a zombie on top of them (melee) or within their own range (shooters),
              // that shooter is their target, however far it stands
              const charge: boolean =
                !!shooter &&
                !bestRecalled &&
                (bestDist > (u.isRanged ? u.attackRange : SIEGE_CHARGE_BUSY) ||
                  !!(closestZ as InternalUnit | null)?.spitsAcid);
              if (charge) {
                closestZ = shooter;
                bestDist = shooterDist;
                bestInZone = false;
                bestFar = false;
              }

              // Tells the rest of the squad which zombie it took (only while it really is on it)
              const takes: string | undefined =
                closestZ &&
                (charge ||
                  bestInZone ||
                  bestDist <= myReach ||
                  (siege ? bestDist < SIEGE_AGGRO : Math.abs((closestZ as InternalUnit).x - u.x) < 210))
                  ? (closestZ as InternalUnit).id
                  : siege && spreads && busBiter && !u.inTowerId
                    ? (busBiter as InternalUnit).id // on its way to a zombie that is on the bus
                    : undefined;
              if (takes !== u.preyId) {
                if (u.preyId) preyCount.set(u.preyId, (preyCount.get(u.preyId) ?? 1) - 1);
                if (takes) preyCount.set(takes, (preyCount.get(takes) ?? 0) + 1);
                u.preyId = takes;
              }

              const distToBarricade = sim.barricadeX - u.x;
              // SIEGE: single-target guns (and the Tesla coil) aim freely in any direction;
              // melee and cone weapons still have to line up with their target
              const freeAim =
                siege && u.isRanged && (u.chainTargets > 0 || (u.pellets === 1 && !u.isFlame));
              const zp = closestZ ? bodyPt(closestZ, u.x, u.y) : null;
              const zInReach =
                !!zp &&
                (freeAim
                  ? Math.hypot(zp.x - u.x, (zp.y - u.y) * DEPTH_W) <= u.attackRange
                  : Math.abs(zp.x - u.x) <= u.attackRange &&
                    Math.abs(zp.y - u.y) <=
                      (u.isRanged
                        ? u.chainTargets > 0
                          ? 64
                          : u.inTowerId
                            ? 60
                            : u.pellets > 1 || u.isFlame
                              ? CONE_HALF_DEPTH - 6 // cone weapons step well inside their own cone first
                              : 38
                        : 18));

              if (closestZ && zInReach) {
                u.facing = closestZ.x >= u.x ? 1 : -1;
                if (u.attackTimer <= 0) {
                  u.state = 'attack';
                  u.attackProgress = 0;
                  u.attackTimer = u.attackCooldown;
                  scareCrows();

                  if (u.isRanged) {
                    u.ammo -= 1;
                    soundFX.playUnitWeapon(u.subType);
                    sim.screenShake = Math.max(
                      sim.screenShake,
                      u.subType === 'sniper'
                        ? 3.2
                        : u.subType === 'gunslinger'
                        ? 0.65
                        : u.subType === 'tesla'
                        ? 1.6
                        : 2.0
                    );

                    if (u.chainTargets > 0) {
                      // TESLA COIL: lightning hits the closest zombie, then jumps to the nearest
                      // un-shocked zombies; each jump loses damage but pierces armor and stuns.
                      const shocked: InternalUnit[] = [closestZ];
                      let cursor: InternalUnit = closestZ;
                      while (shocked.length < u.chainTargets) {
                        let next: InternalUnit | null = null;
                        let nextDist = Infinity;
                        for (const o of sim.units) {
                          if (
                            o.team !== 'zombie' ||
                            o.state === 'corpse' ||
                            o.state === 'dying' ||
                            o.hp <= 0 ||
                            shocked.includes(o)
                          ) {
                            continue;
                          }
                          const d = Math.hypot(o.x - cursor.x, (o.y - cursor.y) * 1.3);
                          if (d <= u.chainRange && d < nextDist) {
                            nextDist = d;
                            next = o;
                          }
                        }
                        if (!next) break;
                        shocked.push(next);
                        cursor = next;
                      }

                      const isCrit = Math.random() < u.critChance;
                      const arcPoints = [{ x: u.x, y: u.y - TESLA_TIP_Z }];
                      shocked.forEach((z, k) => {
                        const resist = z.bulletResist * (1 - u.armorPiercing);
                        const zapDmg = Math.max(
                          1,
                          Math.round(
                            u.damage *
                              Math.pow(u.chainFalloff, k) *
                              (isCrit ? u.critMultiplier : 1) *
                              (1 - resist)
                          )
                        );
                        z.hp -= zapDmg;
                        z.whiteFlashTimer = 0.16;
                        z.vx += (z.x >= u.x ? 1 : -1) * u.knockback;
                        z.attackTimer = Math.max(z.attackTimer, u.stunTime);
                        arcPoints.push({ x: z.x, y: z.y - 14 - (z.isFlying ? FLYER_HOVER_Z : 0) });
                        for (let sp = 0; sp < 5; sp++) {
                          const ang = Math.random() * Math.PI * 2;
                          sim.particles.push({
                            x: z.x,
                            y: z.y,
                            z: 14,
                            vx: Math.cos(ang) * (35 + Math.random() * 45),
                            vy: Math.sin(ang) * 14,
                            vz: 30 + Math.random() * 50,
                            color: sp % 2 === 0 ? '#a5f3fc' : '#ffffff',
                            size: 1 + (sp % 2),
                            life: 0.2 + Math.random() * 0.15,
                            maxLife: 0.35,
                          });
                        }
                        addFloatingText(
                          `${zapDmg}?`,
                          z.x,
                          z.y,
                          20,
                          '#67e8f9',
                          true,
                          k === 0 && isCrit ? 'CRIT!' : 'ZAP!'
                        );
                      });
                      sim.lightningArcs.push({ points: arcPoints, life: 0.22, maxLife: 0.22 });
                    } else if (u.pellets === 1 && !u.isFlame) {
                      const wKind = u.subType === 'sniper' ? 'sniper' : 'rapid';
                      const muzzleZ = u.isFlying
                        ? 32
                        : u.subType === 'gunslinger'
                        ? u.ammo % 2 === 0
                          ? 17.5
                          : 20.5
                        : 18;
                      spawnWeaponTracerAndShell(
                        u.x + (u.subType === 'gunslinger' && u.ammo % 2 !== 0 ? 3 : 0),
                        u.y,
                        muzzleZ + u.z,
                        closestZ.x,
                        closestZ.y - (closestZ.isFlying ? FLYER_HOVER_Z * 0.7 : 0),
                        u.facing,
                        wKind
                      );
                      const isCrit = Math.random() < u.critChance;
                      const effectiveResist = closestZ.bulletResist * (1 - u.armorPiercing);
                      const shotDmg = Math.round(
                        u.damage * (isCrit ? u.critMultiplier : 1) * (1 - effectiveResist)
                      );
                      closestZ.hp -= shotDmg;
                      closestZ.whiteFlashTimer = 0.1;
                      closestZ.vx += u.facing * u.knockback;
                      spawnBloodParticles(closestZ.x, closestZ.y, 12, 14);
                      addFloatingText(
                        `${shotDmg}?`,
                        closestZ.x,
                        closestZ.y,
                        22,
                        '#fde047',
                        true,
                        isCrit ? 'CRIT!' : 'WACK!'
                      );
                    } else {
                      if (!u.isFlame) {
                        spawnWeaponTracerAndShell(
                          u.x,
                          u.y,
                          18,
                          closestZ.x,
                          closestZ.y,
                          u.facing,
                          'shotgun'
                        );
                      }
                      // Cone AoE shot (Shotguns & Flamethrower)
                      sim.units.forEach((z) => {
                        const zc = bodyPt(z, u.x, u.y);
                        if (
                          (zc.x - u.x) * u.facing >= -6 &&
                          Math.abs(zc.x - u.x) <= u.attackRange + 15 &&
                          // (from a tower the cone reaches as deep as the tower lets it aim)
                          Math.abs(zc.y - u.y) <= (u.inTowerId ? 60 : CONE_HALF_DEPTH)
                        ) {
                          if (u.isFlame && z.state === 'corpse') {
                            z.hp = -999;
                            z.corpseTimer = -999;
                            addFloatingText('CALCINADO', z.x, z.y, 14, '#f97316', true);
                          } else if (z.team === 'zombie' && z.state !== 'corpse' && z.hp > 0) {
                            const isCrit = Math.random() < u.critChance;
                            const effectiveResist = u.isFlame
                              ? 0
                              : z.bulletResist * (1 - u.armorPiercing);
                            const totalPelletDmg = Math.round(
                              u.damage *
                                u.pellets *
                                (isCrit ? u.critMultiplier : 1) *
                                (1 - effectiveResist)
                            );
                            z.hp -= totalPelletDmg;
                            z.whiteFlashTimer = 0.1;
                            z.vx += u.facing * u.knockback;
                            if (u.isFlame) {
                              z.infectedZombieType = undefined;
                            }
                            spawnBloodParticles(z.x, z.y, 12, 10);
                            addFloatingText(
                              `${totalPelletDmg}?`,
                              z.x,
                              z.y,
                              20,
                              u.isFlame ? '#f97316' : '#fde047',
                              true,
                              u.isFlame ? 'BURN!' : 'WACK!'
                            );
                          }
                        }
                      });
                    }
                  } else {
                    const isFirstHitCrit = !!u.firstHitReady;
                    const isCrit = isFirstHitCrit || Math.random() < u.critChance;
                    u.firstHitReady = false;
                    const mult = isFirstHitCrit ? u.firstHitCritMult : isCrit ? u.critMultiplier : 1;
                    const dmg = Math.round(u.damage * mult);

                    soundFX.playUnitMelee(u.subType, isCrit);
                    if (isCrit) {
                      sim.hitStopTimer = 0.045;
                      sim.screenShake = Math.max(sim.screenShake, 4);
                    }

                    closestZ.hp -= dmg;
                    closestZ.whiteFlashTimer = 0.1;
                    closestZ.vx += u.facing * u.knockback * (isCrit ? 1.5 : 1);
                    if (u.cleaveRadius) {
                      // Dinosaurs: horns and jaws catch everything packed around the victim
                      const splash = Math.max(1, Math.round(dmg * 0.6));
                      for (const z of sim.units) {
                        if (z === closestZ || z.team !== 'zombie' || z.hp <= 0 || z.isFlying) continue;
                        if (z.state === 'corpse' || z.state === 'dying' || z.state === 'emerging') continue;
                        if (Math.hypot(z.x - closestZ.x, (z.y - closestZ.y) * DEPTH_W) > u.cleaveRadius) continue;
                        z.hp -= splash;
                        z.whiteFlashTimer = 0.1;
                        z.vx += u.facing * u.knockback * 0.7;
                        spawnBloodParticles(z.x, z.y, 12, 8);
                        addFloatingText(`${splash}`, z.x, z.y, 18, '#fdba74');
                      }
                      sim.screenShake = Math.max(sim.screenShake, u.subType === 'rex' ? 5 : 3);
                    }
                    spawnBloodParticles(closestZ.x, closestZ.y, 12, 18);
                    addFloatingText(
                      `${dmg}?`,
                      closestZ.x,
                      closestZ.y,
                      22,
                      '#fde047',
                      true,
                      isFirstHitCrit ? 'SMASH!' : 'WACK!'
                    );
                  }
                }
              } else if (
                sim.barricadeHp > 0 &&
                !u.isStationary &&
                !u.inTowerId &&
                distToBarricade <= (u.isRanged ? 92 : 28)
              ) {
                u.facing = 1;
                if (u.attackTimer <= 0) {
                  u.state = 'attack';
                  u.attackProgress = 0;
                  u.attackTimer = u.attackCooldown;
                  if (u.isRanged) {
                    u.ammo -= 1;
                    soundFX.playUnitWeapon(u.subType);
                    if (!u.isFlame) {
                      const muzzleZ = u.isFlying
                        ? 32
                        : u.subType === 'gunslinger'
                        ? u.ammo % 2 === 0
                          ? 17.5
                          : 20.5
                        : 18;
                      spawnWeaponTracerAndShell(
                        u.x + (u.subType === 'gunslinger' && u.ammo % 2 !== 0 ? 3 : 0),
                        u.y,
                        muzzleZ,
                        sim.barricadeX - 8,
                        u.y,
                        1,
                        u.subType === 'sniper' ? 'sniper' : u.pellets > 1 ? 'shotgun' : 'rapid'
                      );
                    }
                  } else {
                    soundFX.playBarricadeBash();
                  }
                  damageEnemyBarricade(Math.round(u.damage * u.barricadeMultiplier), u.y);
                }
              } else if (!(u.isPlayerControlled && isUsingWasd) && !u.isStationary && !u.inTowerId) {
                if (walkingToTower || kiting) {
                  // Its legs already moved this frame (to the tower / away from a zombie)
                } else if (siege) {
                  // SIEGE: fight what comes close (or what is on the bus), otherwise hold the post
                  u.state = 'march';
                  const prey: InternalUnit | null =
                    closestZ && (charge || bestInZone || bestDist < SIEGE_AGGRO) ? closestZ : busBiter;
                  const fromBus = (px: number, py: number) =>
                    Math.hypot(px - BUS_CX, (py - BUS_CY) * DEPTH_W);
                  let gx = 0;
                  let gy = 0;
                  let spdY = 0.65;
                  if (prey) {
                    const pp = bodyPt(prey, u.x, u.y);
                    const dx = pp.x - u.x;
                    const dy = pp.y - u.y;
                    u.facing = dx >= 0 ? 1 : -1;
                    const way = u.isFlying ? null : routeAroundBus(u.x, u.y, pp.x, pp.y);
                    if (way) {
                      const wl = Math.hypot(way.x - u.x, way.y - u.y) || 1;
                      gx = (way.x - u.x) / wl;
                      gy = (way.y - u.y) / wl;
                      spdY = 1;
                    } else if (freeAim) {
                      // Walk straight at it until it is comfortably in range
                      const dl = Math.hypot(dx, dy) || 1;
                      if (Math.hypot(dx, dy * DEPTH_W) > u.attackRange * 0.85) {
                        gx = dx / dl;
                        gy = dy / dl;
                        spdY = 0.8;
                      }
                    } else {
                      // Line up with it, standing on the side of the bus
                      const stopX = u.isRanged ? u.attackRange * 0.85 : u.attackRange * 0.7;
                      if (Math.abs(dx) > stopX) gx = Math.sign(dx);
                      else if (Math.abs(dx) < stopX * 0.4) {
                        gx = Math.abs(dx) > 3 ? -Math.sign(dx) : u.x >= BUS_CX ? -1 : 1;
                      }
                      if (Math.abs(dy) > 6) gy = Math.sign(dy);
                    }
                  } else {
                    // Nothing to fight: walk back to its post on its side of the ring around the bus
                    if (u.guardX === undefined || u.guardY === undefined) {
                      const np = guardPostIn(u.guardSec ?? guardSector(u.x, u.y), u.isRanged);
                      u.guardX = np.x;
                      u.guardY = np.y;
                    }
                    const way = u.isFlying ? null : routeAroundBus(u.x, u.y, u.guardX, u.guardY);
                    const tx = way ? way.x : u.guardX;
                    const ty = way ? way.y : u.guardY;
                    const tl = Math.hypot(tx - u.x, ty - u.y);
                    if (tl > 5) {
                      gx = (tx - u.x) / tl;
                      gy = (ty - u.y) / tl;
                      spdY = 1;
                      if (Math.abs(gx) > 0.2) u.facing = gx >= 0 ? 1 : -1;
                    }
                  }
                  if (gx !== 0 || gy !== 0) {
                    const nx = u.x + gx * u.speed * dt;
                    const ny = u.y + gy * u.speed * spdY * dt;
                    // Never chases far from the bus it is defending (except to reach a shooter, or
                    // out to an infected that is still on its way: that far and no farther)
                    const leash = prey && bestFar ? SIEGE_SORTIE.range + 30 : SIEGE_LEASH;
                    if (charge || fromBus(nx, ny) <= leash || fromBus(nx, ny) <= fromBus(u.x, u.y)) {
                      u.x = nx;
                      u.y = ny;
                    } else {
                      u.animTime -= dt;
                    }
                  } else {
                    // Holding the post: stands still looking out (or at whatever is coming)
                    u.animTime -= dt;
                    if (!prey) u.facing = u.x >= BUS_CX ? 1 : -1;
                  }
                } else {
                  u.state = 'march';
                  const cp = closestZ ? bodyPt(closestZ, u.x, u.y) : null;
                  if (cp && Math.abs(cp.x - u.x) < 210) {
                    const dx = cp.x - u.x;
                    const dy = cp.y - u.y;
                    u.facing = dx >= 0 ? 1 : -1;
                    const stopX = u.isRanged ? u.attackRange * 0.85 : u.attackRange * 0.7;
                    if (Math.abs(dx) > stopX) {
                      u.x += Math.sign(dx) * u.speed * dt;
                    }
                    if (Math.abs(dy) > 6) {
                      u.y += Math.sign(dy) * u.speed * 0.65 * dt;
                    }
                  } else {
                    u.facing = 1;
                    u.x += u.speed * dt;
                  }
                }
              }
            } else {
              // Zombie AI (highway: always heading left for the bus; SIEGE: from any side)
              if (!siege) u.facing = -1;
              if (u.vehicle) {
                // INFESTED BUS: lets out a few infected now and then, crushes the walls in its
                // way and rams the convoy bus once it gets there
                u.doorTimer = Math.max(0, (u.doorTimer ?? 0) - dt);
                u.spawnTimer = (u.spawnTimer ?? u.vehicle.spawnEvery) - dt;
                if (u.spawnTimer <= 0) {
                  u.spawnTimer = u.vehicle.spawnEvery * (0.85 + Math.random() * 0.3);
                  let alive = 0;
                  for (const o of sim.units) if (o.team === 'zombie' && o.hp > 0) alive++;
                  if (alive < maxActiveZombies + 12) {
                    u.doorTimer = 1.1;
                    const n =
                      u.vehicle.spawnCount + (fortress ? Math.min(3, Math.floor(sim.fortressHorde / 4)) : 0);
                    const pool: ZombieType[] = [...mission.zombiePool, 'runner'];
                    const doorX = u.x + u.facing * 26;
                    for (let k = 0; k < n; k++) {
                      const t = pool[Math.floor(Math.random() * pool.length)];
                      spawnZombie(t === 'skeleton' ? 'walker' : t, doorX + (Math.random() - 0.5) * 16, u.y + 10 + k * 6);
                    }
                    soundFX.playZombieReanimate();
                  }
                }
                // (it shudders for a moment on every blow and waits, engine running, in between)
                const ram = (hit: () => void) => {
                  if (u.attackTimer <= 0) {
                    u.state = 'attack';
                    u.attackProgress = 0;
                    u.attackTimer = u.attackCooldown;
                    hit();
                  }
                };
                const wall = sim.obstacles.find(
                  (o) =>
                    o.type !== 'medkit' &&
                    o.hp > 0 &&
                    Math.abs(o.x - u.x) <= INFESTED_BUS.hw + 10 &&
                    o.y >= u.y - INFESTED_BUS.up - 8 &&
                    o.y <= u.y + INFESTED_BUS.down + 12
                );
                let atBus: boolean;
                if (siege) {
                  const gx = Math.max(BUS_RECT.x0 - (u.x + INFESTED_BUS.hw), u.x - INFESTED_BUS.hw - BUS_RECT.x1, 0);
                  const gy = Math.max(BUS_RECT.y0 - (u.y + INFESTED_BUS.down), u.y - INFESTED_BUS.up - BUS_RECT.y1, 0);
                  atBus = Math.hypot(gx, gy) <= 6;
                } else {
                  atBus = u.x - INFESTED_BUS.hw <= sim.busX + 150;
                }
                if (wall) {
                  // Plows into the wall until it gives
                  ram(() => {
                    wall.hp -= u.damage * u.barricadeMultiplier;
                    wall.whiteFlashTimer = 0.1;
                    soundFX.playBarricadeBash();
                    sim.screenShake = Math.max(sim.screenShake, 5);
                  });
                } else if (atBus) {
                  // Rams the convoy bus
                  ram(() => {
                    soundFX.playBusEngineRam();
                    sim.busHp = Math.max(0, sim.busHp - u.damage);
                    sim.busDamagedEver = true;
                    sim.screenShake = Math.max(sim.screenShake, 8);
                    sim.rage = Math.min(100, sim.rage + u.damage * 0.3);
                    addFloatingText(`-${u.damage}`, BUS_CX, BUS_CY - 30, 26, '#ef4444', true, 'CRASH!');
                    if (sim.busHp <= 0) {
                      sim.phase = 'defeat';
                      soundFX.playExplosion();
                      setZombiesKilledCount(sim.zombiesKilled);
                      if (fortress) syncFortressHud();
                      setBattleResult('defeat');
                    }
                  });
                } else {
                  u.state = 'march';
                  if (siege) {
                    // Straight for the convoy bus, lining its wheels up with the bus's
                    const dx = BUS_CX - u.x;
                    const dy = BUS_RECT.y1 - INFESTED_BUS.down - u.y;
                    const dl = Math.hypot(dx, dy) || 1;
                    u.x += (dx / dl) * u.speed * dt;
                    u.y += (dy / dl) * u.speed * 0.8 * dt;
                    if (Math.abs(dx) > 4) u.facing = dx >= 0 ? 1 : -1;
                  } else {
                    u.facing = -1;
                    u.x -= u.speed * dt;
                  }
                }
                continue;
              }
              // Ground zombies must break barrels / sandbag walls; flyers soar over them
              let blockingBarrel = u.isFlying
                ? undefined
                : sim.obstacles.find(
                    (o) =>
                      o.type !== 'medkit' &&
                      Math.abs(o.x - u.x) <= (o.type === 'sandbags' ? 22 : 20) &&
                      Math.abs(o.y - u.y) <= (o.type === 'sandbags' ? 16 : 18)
                  );
              if (blockingBarrel && u.leapsWalls) {
                // LEAPER: vaults over it without breaking stride
                if (u.z <= 0) {
                  u.vz = 96;
                  u.z = 0.1;
                }
                blockingBarrel = undefined;
              }
              if (blockingBarrel) {
                if (u.suicide) {
                  // ZOMBIE BOMB: goes off against the wall
                  blockingBarrel.hp -= u.damage * 2;
                  blockingBarrel.whiteFlashTimer = 0.1;
                  u.hp = 0;
                  continue;
                }
                if (u.attackTimer <= 0) {
                  u.state = 'attack';
                  u.attackProgress = 0;
                  u.attackTimer = u.attackCooldown;
                  blockingBarrel.hp -= u.damage * u.barricadeMultiplier;
                  blockingBarrel.whiteFlashTimer = 0.1;
                  soundFX.playBarricadeBash();
                  if (u.barricadeMultiplier > 1) sim.screenShake = Math.max(sim.screenShake, 4);
                }
                continue;
              }

              let closestS: InternalUnit | null = null;
              let bestDist = Infinity;
              for (const other of sim.units) {
                if (
                  other.team === 'survivor' &&
                  (!other.isFlying || u.isFlying) && // only flyers can reach the drone
                  !other.inTowerId && // shooters in a watchtower are out of reach (hit the tower)
                  other.state !== 'corpse' &&
                  other.state !== 'dying' &&
                  other.hp > 0
                ) {
                  const d = Math.hypot(other.x - u.x, (other.y - u.y) * 1.5);
                  if (d < bestDist) {
                    bestDist = d;
                    closestS = other;
                  }
                }
              }

              // ACID SPITTER: stops at range and lobs acid at the nearest survivor (or the bus)
              if (u.spitsAcid) {
                const gap = siege ? busGap(u.x, u.y) : null;
                const targetInRange =
                  closestS &&
                  (gap
                    ? bestDist <= u.attackRange
                    : Math.abs(closestS.x - u.x) <= u.attackRange && Math.abs(closestS.y - u.y) <= 70);
                const busInRange = gap
                  ? gap.d <= u.attackRange * 0.8
                  : u.x <= sim.busX + 148 + u.attackRange * 0.8;
                u.spitting = !!(targetInRange || busInRange);
                if (u.spitting) {
                  u.facing = gap
                    ? (targetInRange && closestS ? closestS.x : gap.px) >= u.x
                      ? 1
                      : -1
                    : -1;
                  if (u.attackTimer <= 0) {
                    u.state = 'attack';
                    u.attackProgress = 0;
                    u.attackTimer = u.attackCooldown;
                    const tx =
                      targetInRange && closestS
                        ? closestS.x
                        : gap
                        ? gap.px + (Math.random() - 0.5) * 24
                        : sim.busX + 120 + Math.random() * 20;
                    const ty =
                      targetInRange && closestS
                        ? closestS.y
                        : gap
                        ? gap.py + (Math.random() - 0.5) * 16
                        : ROAD_Y_MIN + 20 + Math.random() * (ROAD_Y_MAX - ROAD_Y_MIN - 40);
                    sim.acidBlobs.push({
                      x: u.x + u.facing * 8,
                      y: u.y,
                      z: 22,
                      sx: u.x + u.facing * 8,
                      sy: u.y,
                      tx,
                      ty,
                      t: 0,
                      dur: 0.5 + Math.abs(tx - u.x) / 260,
                      dmg: u.damage,
                      hitsBus: !targetInRange,
                    });
                    soundFX.playAcidSpit();
                  }
                  continue;
                }
              }

              if (
                closestS &&
                !u.spitsAcid &&
                Math.abs(closestS.x - u.x) <= u.attackRange + 4 &&
                Math.abs(closestS.y - u.y) <= 18
              ) {
                u.facing = closestS.x <= u.x ? -1 : 1;
                if (u.suicide) {
                  // ZOMBIE BOMB: its blast does the damage (to everyone around)
                  u.hp = 0;
                  continue;
                }
                if (u.attackTimer <= 0) {
                  u.state = 'attack';
                  u.attackProgress = 0;
                  u.attackTimer = u.attackCooldown;
                  const isCrit = Math.random() < u.critChance;
                  // Uses explicit meleeResist (Policeman Diaz 50%, Juggernaut 45%, Builder 35%)!
                  const dmg = Math.max(
                    2,
                    Math.round(
                      u.damage * (isCrit ? u.critMultiplier : 1) * (1 - closestS.meleeResist)
                    )
                  );
                  if (u.subType === 'zombie_rex') soundFX.playUnitMelee('rex', isCrit);
                  else if (u.subType === 'zombie_raptor') soundFX.playUnitMelee('raptor', isCrit);
                  else soundFX.playMeleeHit(isCrit);
                  closestS.hp -= dmg;
                  closestS.whiteFlashTimer = 0.1;
                  if (u.cleaveRadius) {
                    // Giant jaws: everyone packed around the victim is bitten too
                    for (const s of sim.units) {
                      if (s === closestS || s.team !== 'survivor' || s.hp <= 0 || s.isFlying || s.inTowerId) continue;
                      if (s.state === 'corpse' || s.state === 'dying') continue;
                      if (Math.hypot(s.x - closestS.x, (s.y - closestS.y) * DEPTH_W) > u.cleaveRadius) continue;
                      const splash = Math.max(1, Math.round(u.damage * 0.6 * (1 - s.meleeResist)));
                      s.hp -= splash;
                      s.whiteFlashTimer = 0.1;
                      spawnBloodParticles(s.x, s.y, 12, 8);
                      addFloatingText(`${splash}`, s.x, s.y, 18, '#fca5a5');
                    }
                    sim.screenShake = Math.max(sim.screenShake, 5);
                  }
                  // Comeback Rage Mechanic: +0.18 Rage per HP lost on survivors!
                  sim.rage = Math.min(100, sim.rage + dmg * 0.18);
                  if (!closestS.isLucky && closestS.meleeResist < 0.4) {
                    closestS.vx += u.facing * 15;
                  }
                  spawnBloodParticles(closestS.x, closestS.y, 12, 16);
                  addFloatingText(
                    `${dmg}?`,
                    closestS.x,
                    closestS.y,
                    20,
                    '#fde047',
                    true,
                    isCrit ? 'CRIT!' : 'WACK!'
                  );
                }
              } else if (siege ? busGap(u.x, u.y).d <= 12 : u.x <= sim.busX + 148) {
                if (siege) u.facing = BUS_CX >= u.x ? 1 : -1;
                if (u.attackTimer <= 0) {
                  u.state = 'attack';
                  u.attackProgress = 0;
                  u.attackTimer = u.attackCooldown;
                  soundFX.playBarricadeBash();
                  sim.busHp = Math.max(0, sim.busHp - u.damage);
                  sim.busDamagedEver = true;
                  sim.screenShake = 4;
                  // Comeback Rage Mechanic: +0.30 Rage per HP lost on the Bus!
                  sim.rage = Math.min(100, sim.rage + u.damage * 0.3);

                  if (liveBridgeRef.current.progress.spikedBumper) {
                    u.hp -= 14;
                    u.whiteFlashTimer = 0.1;
                    spawnBloodParticles(u.x, u.y, 10, 8);
                  }
                  if (u.suicide) u.hp = 0; // ZOMBIE BOMB: one blast against the hull

                  if (sim.busHp <= 0) {
                    sim.phase = 'defeat';
                    soundFX.playExplosion();
                    setZombiesKilledCount(sim.zombiesKilled);
                    if (fortress) syncFortressHud();
                    setBattleResult('defeat');
                  }
                }
              } else {
                u.state = 'march';
                if (closestS && (siege ? bestDist < 150 : Math.abs(closestS.x - u.x) < 125)) {
                  const dx = closestS.x - u.x;
                  const dy = closestS.y - u.y;
                  u.facing = dx <= 0 ? -1 : 1;
                  if (!siege || Math.abs(dx) > 3) u.x += Math.sign(dx) * u.speed * dt;
                  if (Math.abs(dy) > 4) {
                    u.y += Math.sign(dy) * u.speed * 0.65 * dt;
                  }
                } else if (siege) {
                  // Marches on the bus from wherever it came in: straight to its nearest side
                  const g = busGap(u.x, u.y);
                  const mdx = g.px - u.x;
                  const mdy = g.py - u.y;
                  const ml = Math.hypot(mdx, mdy) || 1;
                  u.x += (mdx / ml) * u.speed * dt;
                  u.y += (mdy / ml) * u.speed * 0.8 * dt;
                  if (Math.abs(mdx) > 3) u.facing = mdx >= 0 ? 1 : -1;
                } else {
                  u.facing = -1;
                  u.x -= u.speed * dt;
                }
              }
            }
          }

          // Safe deferred cleanup pass (ZERO mid-iteration array splices!)
          if (sim.units.some((u) => u.markedForRemoval)) {
            sim.units = sim.units.filter((u) => !u.markedForRemoval);
          }

          for (let i = sim.pickups.length - 1; i >= 0; i--) {
            const pk = sim.pickups[i];
            pk.life -= dt;
            if (pk.z > 0) pk.z = Math.max(0, pk.z - 40 * dt);
            if (pk.life <= 0) sim.pickups.splice(i, 1);
          }

          sim.crows.forEach((crow) => {
            if (crow.flying) {
              crow.x += crow.vx * dt;
              crow.y += crow.vy * dt;
              crow.z += crow.vz * dt;
            }
          });

          // Ballistic Tracers lifetime
          for (let i = sim.tracers.length - 1; i >= 0; i--) {
            sim.tracers[i].life -= dt;
            if (sim.tracers[i].life <= 0) sim.tracers.splice(i, 1);
          }

          // Tesla chain-lightning bolts lifetime
          for (let i = sim.lightningArcs.length - 1; i >= 0; i--) {
            sim.lightningArcs[i].life -= dt;
            if (sim.lightningArcs[i].life <= 0) sim.lightningArcs.splice(i, 1);
          }

          // 2.5D Bouncing Brass & Shotgun Shells -> Bake onto decalCanvas when stopped!
          for (let i = sim.shells.length - 1; i >= 0; i--) {
            const s = sim.shells[i];
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.z += s.vz * dt;
            s.vz -= 290 * dt;
            if (s.z <= 0) {
              s.z = 0;
              s.bounces += 1;
              s.vx *= 0.52;
              s.vy *= 0.52;
              s.vz = Math.abs(s.vz) * 0.42;
              if (s.bounces >= 2 || s.vz < 12) {
                stampShellDecal(s.x, s.y, s.color, s.w, s.h);
                sim.shells.splice(i, 1);
              }
            }
          }

          for (let i = sim.particles.length - 1; i >= 0; i--) {
            const p = sim.particles[i];
            p.life -= dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            p.vz -= 260 * dt;
            if (p.z <= 0) {
              p.z = 0;
              if (p.LeavesDecal) {
                stampBloodDecal(p.x, p.y, p.size + 1, p.color);
                p.LeavesDecal = false;
              }
              p.vx *= 0.4;
              p.vy *= 0.4;
            }
            if (p.life <= 0) sim.particles.splice(i, 1);
          }

          for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
            const ft = sim.floatingTexts[i];
            ft.life -= dt;
            ft.z += 20 * dt;
            if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
          }

          if (uiSyncAccumulator >= 0.1) {
            uiSyncAccumulator = 0;
            setCourage(Math.floor(sim.courage));
            setRage(Math.floor(sim.rage));
            setCommanderLevel(sim.commanderLevel);
            setCommanderXp(Math.floor(sim.commanderXp));
            setBusHp(Math.max(0, Math.round(sim.busHp)));
            setBarricadeHp(Math.max(0, Math.round(sim.barricadeHp)));
            setUnitCooldowns({ ...sim.unitCooldowns });
            setItemCooldowns({ ...sim.itemCooldowns });
            setTimeRemaining(Math.ceil(sim.timeRemaining));
            setCallHordeCd(Math.ceil(sim.callHordeCd));
            {
              let alive = 0;
              for (const zz of sim.units) if (zz.team === 'zombie' && zz.hp > 0) alive++;
              if (fortress) syncFortressHud();
              else setEnemiesLeft(sim.enemiesToSpawn + sim.hordeToSpawn + sim.calledToSpawn + alive);
            }
            {
              const hw = HERO_WEAPONS[sim.heroWeapon];
              setHeroAmmoHud({ ammo: sim.heroAmmo[hw.id], mag: hw.magSize, reloading: sim.heroReload > 0 });
              setHeroRespawnIn(sim.heroRespawnTimer > 0 ? Math.ceil(sim.heroRespawnTimer) : 0);
            }
            if (thirdPerson) {
              // THIRD PERSON: the warning sits where the rush will come from on screen, or at the
              // edge on its side when that is out of view
              const cam = tpsCam();
              const rp = tpsProject(cam, sim.rushWarningX, sim.rushWarningY, 20);
              const lat = (sim.rushWarningY * DEPTH_W - cam.z) * cam.fx - (sim.rushWarningX - cam.x) * cam.fz;
              setRushWarningState({
                active: sim.rushWarningTimer > 0,
                yPct: rp ? Math.round((rp.sy / LOGICAL_HEIGHT) * 100) : 50,
                xPct: rp ? Math.round((rp.sx / LOGICAL_WIDTH) * 100) : lat >= 0 ? 90 : 10,
                side: sim.rushSide,
              });
            } else {
              setRushWarningState({
                active: sim.rushWarningTimer > 0,
                yPct: Math.round((((sim.rushWarningY - sim.camY) * ZOOM) / LOGICAL_HEIGHT) * 100),
                xPct: siege
                  ? Math.round((((sim.rushWarningX - sim.camX) * ZOOM) / LOGICAL_WIDTH) * 100)
                  : null,
                side: sim.rushSide,
              });
            }
          }
        }
      }

      // =======================================================
      // ILLUSTRATED 2D HD RETINA RENDER PIPELINE (HiDPI @ 60 FPS)
      // =======================================================
      const canvas = canvasRef.current;
      const ctx = canvas ? syncCanvasHiDPI(canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT) : null;
      if (ctx) {
        const liveProgress = liveBridgeRef.current.progress;
        ctx.save();
        if (sim.screenShake > 0) {
          const sx = (Math.random() - 0.5) * sim.screenShake;
          const sy = (Math.random() - 0.5) * sim.screenShake;
          ctx.translate(sx, sy);
        }
        if (thirdPerson) {
          // THIRD PERSON: the same battle seen from behind the hero, in perspective
          drawTpsWorld(ctx);
        } else {
          // Camera: everything below is drawn in world coordinates (SIEGE looks from further away)
          if (ZOOM !== 1) ctx.scale(ZOOM, ZOOM);
          ctx.translate(-Math.round(sim.camX * 2) / 2, -Math.round(sim.camY * 2) / 2);

          // LAYER 0: 2.5x HiDPI Cached Biome Background + Live Biome Details
          renderBiomeBackground(ctx, mission.biome, sim.time, mission.id, field);

          // LAYER 1: 2x HiDPI Persistent Decal Buffer (Blood puddles, blast craters & spent shells)
          if (decalCanvasRef.current) {
            ctx.drawImage(decalCanvasRef.current, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
          }

          // Golden Commander Level-Up Shockwave Ring expanding across the road!
          if (sim.levelShockwaveTimer > 0) {
            const prog = 1 - sim.levelShockwaveTimer / 1.15;
            const rx = 38 + prog * 460;
            const ry = 16 + prog * 135;
            ctx.save();
            ctx.strokeStyle = `rgba(253, 224, 71, ${Math.max(0, 1 - prog) * 0.85})`;
            ctx.lineWidth = 4.5 * (1 - prog * 0.6);
            ctx.beginPath();
            ctx.ellipse(
              siege ? BUS_CX : sim.busX + 115,
              siege ? BUS_CY : (ROAD_Y_MIN + ROAD_Y_MAX) / 2,
              rx,
              ry,
              0,
              0,
              Math.PI * 2
            );
            ctx.stroke();
            ctx.restore();
          }

          // LAYER 1.5: Active Ground Napalm Fire Zones
          for (let i = 0; i < sim.fireZones.length; i++) {
            renderFireZone(ctx, sim.fireZones[i], sim.time);
          }
          renderAcidPools(ctx, sim.acidPools, sim.time);

          // 2-Tap Tactical Target Zone on the Road (Color-coded Crosshair + Drop Guide!)
          if (sim.draggingItem) {
            const cfg = TACTICAL_ITEM_CONFIGS[sim.draggingItem];
            const tx = siege
              ? clampN(sim.mouseLogical.x, 20, WORLD_WIDTH - 20)
              : Math.max(142, Math.min(sim.barricadeX - 22, sim.mouseLogical.x));
            const ty = Math.max(ROAD_Y_MIN + 4, Math.min(ROAD_Y_MAX - 4, sim.mouseLogical.y));
            const pulse = 0.85 + Math.sin(sim.time * 9) * 0.15;
            const strokeCol =
              sim.draggingItem === 'red_barrel'
                ? '#ef4444'
                : sim.draggingItem === 'medkit'
                ? '#4ade80'
                : '#38bdf8';
            const fillCol =
              sim.draggingItem === 'red_barrel'
                ? 'rgba(239, 68, 68, 0.25)'
                : sim.draggingItem === 'medkit'
                ? 'rgba(74, 222, 128, 0.23)'
                : 'rgba(56, 189, 248, 0.23)';

            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.beginPath();
            ctx.ellipse(tx, ty, cfg.radius * pulse, cfg.radius * 0.45 * pulse, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.ellipse(tx, ty, cfg.radius * pulse, cfg.radius * 0.45 * pulse, 0, 0, Math.PI * 2);
            ctx.stroke();

            // Vertical drop trajectory line & center crosshair
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(tx, ty - 42);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.beginPath();
            ctx.moveTo(tx - 8, ty);
            ctx.lineTo(tx + 8, ty);
            ctx.moveTo(tx, ty - 5);
            ctx.lineTo(tx, ty + 5);
            ctx.stroke();
            ctx.restore();
          }

          // Telegraphed Rush Lane Indicator drawn directly on road right edge
          if (sim.rushWarningTimer > 0) {
            const pulse = 0.35 + Math.abs(Math.sin(sim.time * 14)) * 0.45;
            // Highway: the lane at the far end. SIEGE: the stretch of the rim they will burst from
            const rr = !siege
              ? { x: sim.barricadeX - 115, y: sim.rushWarningY - 12, w: 110, h: 24 }
              : sim.rushSide === 0
              ? { x: 0, y: sim.rushWarningY - 24, w: 180, h: 48 }
              : sim.rushSide === 1
              ? { x: WORLD_WIDTH - 180, y: sim.rushWarningY - 24, w: 180, h: 48 }
              : sim.rushSide === 2
              ? { x: sim.rushWarningX - 34, y: ROAD_Y_MIN - 6, w: 68, h: 140 }
              : { x: sim.rushWarningX - 34, y: ROAD_Y_MAX - 70, w: 68, h: 140 };
            ctx.fillStyle = `rgba(239, 68, 68, ${pulse * 0.38})`;
            ctx.fillRect(rr.x, rr.y, rr.w, rr.h);
            ctx.strokeStyle = `rgba(254, 202, 202, ${pulse})`;
            ctx.lineWidth = 1.5 * TAP;
            ctx.strokeRect(rr.x, rr.y, rr.w, rr.h);
          }

          // LAYER 2: Barricade & Y-Sorted 2.5D Entities
          if (sim.barricadeHp > 0) {
            renderBarricade(
              ctx,
              sim.barricadeX,
              sim.barricadeHp,
              sim.maxBarricadeHp,
              sim.barricadeShake,
              sim.time
            );
          }

          type DrawableItem =
            | { kind: 'unit'; y: number; data: InternalUnit }
            | { kind: 'obs'; y: number; data: RenderObstacle }
            | { kind: 'pickup'; y: number; data: RenderPickup }
            | { kind: 'bus'; y: number };

          const drawables: DrawableItem[] = [
            { kind: 'bus', y: sim.busY + 66 },
            ...sim.units.map((u) => ({ kind: 'unit' as const, y: u.y, data: u })),
            ...sim.obstacles.map((o) => ({ kind: 'obs' as const, y: o.y, data: o })),
            ...sim.pickups.map((p) => ({ kind: 'pickup' as const, y: p.y, data: p })),
          ];

          drawables.sort((a, b) => a.y - b.y);

          drawables.forEach((item) => {
            if (item.kind === 'bus') {
              renderArmoredBus(
                ctx,
                sim.busX,
                sim.busY,
                sim.busHp,
                sim.maxBusHp,
                sim.time,
                sim.billShotTimer,
                sim.billFiringVisual,
                liveProgress.spikedBumper,
                liveProgress.weldedArmor,
                sim.doorOpenTimer
              );
            } else if (item.kind === 'unit') {
              renderUnitSprite(ctx, item.data, sim.time);
            } else if (item.kind === 'obs') {
              renderTacticalObstacle(ctx, item.data, sim.time);
            } else if (item.kind === 'pickup') {
              renderDropPickup(ctx, item.data, sim.time);
            }
          });

          // Placement preview for an armed Turret / Tesla Coil (follows the pointer on the road)
          if (sim.placingUnit) {
            // (the Watchtower card shows both of its towers)
            const twins = SURVIVOR_CONFIGS[sim.placingUnit].isTower ? [-TOWER_PAIR_OFFSET, TOWER_PAIR_OFFSET] : [0];
            for (const off of twins) {
              const spot =
                sim.placingUnit === 'barricade'
                  ? placeWall(sim.mouseLogical.x, sim.mouseLogical.y, sim.wallTurn, sim.wallShownFlat)
                  : { ...clampPlacement(sim.mouseLogical.x + off, sim.mouseLogical.y), flat: false };
              if (sim.placingUnit === 'barricade') sim.wallShownFlat = spot.flat;
              renderPlacementGhost(
                ctx,
                sim.placingUnit,
                spot.x,
                spot.y,
                SURVIVOR_CONFIGS[sim.placingUnit].attackRange,
                sim.time,
                spot.flat
              );
            }
          }

          // LAYER 3: Supersonic Sniper Trails, Shotgun Pellets & Ejected Brass Shells
          renderTracersAndShells(ctx, sim.tracers, sim.shells);
          renderLightningArcs(ctx, sim.lightningArcs);
          renderAcidBlobs(ctx, sim.acidBlobs);
          renderHeroShots(ctx, sim.heroShots, sim.time);

          // LAYER 4: Foreground Left Military Truck & Oil Drums
          if (!siege) renderForegroundLeftProps(ctx);

          // LAYER 5: 1/4-Res Additive Dynamic Lightmap + Cinematic Top Vignette
          renderDynamicLightmap(
            ctx,
            mission.biome,
            sim.time,
            sim.busX,
            sim.busY,
            sim.units,
            sim.fireZones,
            sim.obstacles,
            sim.tracers,
            sim.lightningArcs,
            sim.acidPools,
            WORLD_WIDTH,
            WORLD_HEIGHT
          );

          // LAYER 6: Flying Crows, Blood Particles & Crisp Comic Popups ("17? / WACK!")
          sim.crows.forEach((c) => renderCrow(ctx, c, sim.time));

          sim.particles.forEach((p) => {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y - p.z, p.size * 0.62, 0, Math.PI * 2);
            ctx.fill();
          });

          sim.floatingTexts.forEach((ft) => {
            ctx.save();
            // Zoomed-out SIEGE view: popups are drawn bigger so they stay readable
            ctx.translate(ft.x, ft.y - ft.z);
            if (siege) ctx.scale(1.45, 1.45);
            const tx = 0;
            const ty = 0;
            ctx.textAlign = 'center';
            ctx.lineJoin = 'round';

            if (ft.subText) {
              ctx.font = '800 11.5px "Chakra Petch", sans-serif';
              ctx.lineWidth = 2.6;
              ctx.strokeStyle = '#121014';
              ctx.strokeText(ft.text, tx, ty - 7);
              ctx.fillStyle = '#fde047';
              ctx.fillText(ft.text, tx, ty - 7);

              ctx.font = '800 8px "Chakra Petch", sans-serif';
              ctx.lineWidth = 2.2;
              ctx.strokeText(ft.subText, tx, ty + 2);
              ctx.fillStyle = ft.subText === 'CRIT!' || ft.subText === 'SMASH!' ? '#fb7185' : '#fb923c';
              ctx.fillText(ft.subText, tx, ty + 2);
            } else {
              ctx.font = ft.isComic
                ? '800 10px "Chakra Petch", sans-serif'
                : '700 8.5px "Chakra Petch", sans-serif';
              ctx.lineWidth = 2.4;
              ctx.strokeStyle = '#121014';
              ctx.strokeText(ft.text, tx, ty);
              ctx.fillStyle = ft.color;
              ctx.fillText(ft.text, tx, ty);
            }
            ctx.restore();
          });

          // SELL TAG: floats above the fixed structure the player tapped (tap the tag to sell it)
          {
            const tag = getSellTag();
            if (tag) {
              const pulse = 1 + Math.sin(sim.time * 7) * 0.05;
              ctx.save();
              ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
              ctx.lineWidth = 1.4;
              ctx.setLineDash([4, 3]);
              ctx.lineDashOffset = -sim.time * 14;
              ctx.beginPath();
              if (tag.box) ctx.roundRect(tag.box.x, tag.box.y, tag.box.w, tag.box.h, 5);
              else ctx.ellipse(tag.ax, tag.ay + 1, 18, 7, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.translate(tag.x, tag.y);
              ctx.scale(pulse * TAP, pulse * TAP);
              ctx.fillStyle = '#facc15';
              ctx.beginPath();
              ctx.moveTo(-4.5, SELL_TAG.h / 2 - 0.5);
              ctx.lineTo(4.5, SELL_TAG.h / 2 - 0.5);
              ctx.lineTo(0, SELL_TAG.h / 2 + 5);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = 'rgba(24, 20, 12, 0.95)';
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.roundRect(-SELL_TAG.w / 2, -SELL_TAG.h / 2, SELL_TAG.w, SELL_TAG.h, 5);
              ctx.fill();
              ctx.stroke();
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.font = '800 8.5px "Chakra Petch", sans-serif';
              ctx.fillStyle = '#fde047';
              ctx.fillText(`💰 VENDER +${tag.refund}`, 0, 0.5);
              ctx.restore();
            }
          }
        }
        ctx.restore();

        // SCREEN-SPACE MINIMAP: the whole battlefield + the visible window (tap to jump)
        {
          const mm = MINIMAP;
          const toMm = (wx: number) => mm.x + (Math.max(0, Math.min(WORLD_WIDTH, wx)) / WORLD_WIDTH) * mm.w;
          // Highway: only the road band. SIEGE: the whole arena, top to bottom
          const roadT = (wy: number) =>
            siege
              ? mm.y + (clampN(wy, 0, WORLD_HEIGHT) / WORLD_HEIGHT) * mm.h
              : mm.y + ((wy - ROAD_Y_MIN) / (ROAD_Y_MAX - ROAD_Y_MIN)) * mm.h;
          ctx.save();
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = 'rgba(12, 12, 10, 0.78)';
          ctx.beginPath();
          ctx.roundRect(mm.x - 3, mm.y - 3, mm.w + 6, mm.h + 6, 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(71, 85, 105, 0.7)';
          ctx.fillRect(mm.x, mm.y, mm.w, mm.h);
          // Bus (left) and enemy barricade (right)
          ctx.fillStyle = '#facc15';
          if (siege) {
            ctx.fillRect(
              toMm(sim.busX),
              roadT(sim.busY + 20),
              Math.max(6, toMm(sim.busX + 160) - toMm(sim.busX)),
              Math.max(3, roadT(sim.busY + 78) - roadT(sim.busY + 20))
            );
          } else {
            ctx.fillRect(toMm(sim.busX + 40), mm.y + 1, 7, mm.h - 2);
          }
          if (sim.barricadeHp > 0) {
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(toMm(sim.barricadeX) - 1, mm.y - 1, 3, mm.h + 2);
          }
          for (const o of sim.obstacles) {
            if (o.type === 'sandbags') {
              ctx.fillStyle = '#d6c49a';
              ctx.fillRect(toMm(o.x) - 1, roadT(o.y) - 1, 2, 2);
            }
          }
          for (const mu of sim.units) {
            if (mu.hp <= 0 || mu.state === 'corpse' || mu.state === 'dying') continue;
            ctx.fillStyle =
              mu.team === 'zombie' ? (mu.isFlying ? '#f472b6' : '#f87171') : mu.isStationary ? '#e2e8f0' : '#38bdf8';
            ctx.fillRect(toMm(mu.x) - 1, Math.max(mm.y, Math.min(mm.y + mm.h - 2, roadT(mu.y) - 1)), 2, 2);
          }
          // The player's hero (bright yellow)
          const heroDot = sim.units.find((h) => h.isHero && h.hp > 0);
          if (heroDot) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(toMm(heroDot.x) - 1.5, Math.max(mm.y, Math.min(mm.y + mm.h - 3, roadT(heroDot.y) - 1.5)), 3, 3);
          }
          // Visible camera window (THIRD PERSON: the wedge the camera looks along)
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          if (thirdPerson) {
            const half = Math.atan(LOGICAL_WIDTH / 2 / TPS.focal);
            const L = 420;
            const ox = toMm(sim.tpFocusX);
            const oy = roadT(sim.tpFocusY);
            ctx.beginPath();
            for (const a of [sim.tpYaw - half, sim.tpYaw + half]) {
              ctx.moveTo(ox, oy);
              ctx.lineTo(
                toMm(sim.tpFocusX + Math.cos(a) * L),
                roadT(sim.tpFocusY + (Math.sin(a) * L) / DEPTH_W)
              );
            }
            ctx.stroke();
          } else {
            // Road band actually visible between the top HUD and the deck
            const viewTop = siege
              ? roadT(sim.camY) + 0.5
              : Math.max(mm.y - 1.5, roadT(sim.camY + 98 * TAP) - 1.5);
            const viewBot = siege
              ? roadT(sim.camY + VIEW_H) - 0.5
              : Math.min(mm.y + mm.h + 1.5, roadT(sim.camY + 278 * TAP) + 1.5);
            ctx.strokeRect(
              toMm(sim.camX) + 0.5,
              viewTop,
              (VIEW_W / WORLD_WIDTH) * mm.w - 1,
              Math.max(4, viewBot - viewTop)
            );
          }
          ctx.restore();
        }

        // Virtual joystick (left half) while the player holds it
        const joy = sim.heroJoy;
        if (joy.active) {
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(joy.ox, joy.oy, JOY_RADIUS, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.beginPath();
          ctx.arc(joy.ox + joy.dx * JOY_RADIUS, joy.oy + joy.dy * JOY_RADIUS, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      animationFrameId = requestAnimationFrame(step);
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
    // Simulation mounts ONCE per mission.id; live upgrades & callbacks flow via liveBridgeRef!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mission.id]);

  // Defending the bus from every side pays a bit more
  const siegeMult = siege ? SIEGE.coinsMultiplier : 1;
  const victoryCoins = Math.round(
    (mission.coinsReward + starsEarned * 15) * (ultra ? ULTRA.coinsMultiplier : 1) * siegeMult
  );
  // FORTRESS loot so far (half of it is lost if the bus is destroyed)
  const fortressCoins = fortress
    ? Math.round(
        getFortressCoins(mission, fortressHud.kills, fortressHud.resisted, battleResult === 'defeat') *
          siegeMult
      )
    : 0;
  const cashOutFortress = () => {
    soundFX.resumeFromBackground();
    if (onFortressEnd) onFortressEnd(fortressCoins, fortressHud.resisted);
    else onRetreat();
  };

  // Active Tactical Squad (any number of unlocked units) + 1 Next-Unlock Teaser Card!
  const activeSquadUnits = progress.equippedDeck.filter(
    (sType) => commanderLevel >= SURVIVOR_CONFIGS[sType].unlockLevel
  );
  // One full-width row: melee first, then ranged, each from highest to lowest damage
  const effectiveSquad: SurvivorType[] = sortUnitsByRoleAndDamage(
    activeSquadUnits.length > 0 ? activeSquadUnits : ['redneck'],
    progress.unitLevels
  );
  const meleeSquad = effectiveSquad.filter(
    (t) => !SURVIVOR_CONFIGS[t].isRanged && !SURVIVOR_CONFIGS[t].isSupport
  );
  const rangedSquad = effectiveSquad.filter(
    (t) => SURVIVOR_CONFIGS[t].isRanged && !SURVIVOR_CONFIGS[t].isSupport
  );
  const supportSquad = effectiveSquad.filter((t) => SURVIVOR_CONFIGS[t].isSupport);
  const deckOrder = deckInDisplayOrder(progress.equippedDeck, progress.unitLevels, commanderLevel);
  const nextLockedCfg = getNextLockedUnit(commanderLevel);
  const xpNeeded = getXpForNextLevel(commanderLevel);
  const xpPercent =
    commanderLevel >= MAX_COMMANDER_LEVEL
      ? 100
      : Math.min(100, Math.round((commanderXp / Math.max(1, xpNeeded)) * 100));

  return (
    <div className="relative w-full h-full bg-[#24221a] select-none overflow-hidden">
      {/* FULLSCREEN LANDSCAPE 2D HD CANVAS */}
      <canvas
        ref={canvasRef}
        width={LOGICAL_WIDTH}
        height={LOGICAL_HEIGHT}
        onPointerMove={handleCanvasPointerMove}
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerLeave}
        onWheel={handleCanvasWheel}
        style={{ touchAction: 'none' }}
        className={`absolute inset-0 w-full h-full object-cover hd-canvas ${
          thirdPerson
            ? tpLocked && !barracksMenu
              ? 'cursor-none'
              : 'cursor-default'
            : draggingItem || placingUnit
            ? 'cursor-crosshair'
            : 'cursor-pointer'
        }`}
      />

      {/* ===================================================================== */}
      {/* TOP-LEFT FLOATING HUD: Pause "||", Courage Flasks, Rage Drop & Level  */}
      {/* ===================================================================== */}
      <div className="absolute top-1.5 left-3 safe-l z-20 flex items-start gap-1.5">
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={() => {
              if (paused) resumeBattle();
              else pauseBattle();
            }}
            className="relative w-9 h-9 flex items-center justify-center rounded-md bg-black/70 hover:bg-zinc-800 active:scale-95 border-2 border-zinc-300/80 text-white hover:text-amber-300 font-pixel text-base leading-none shadow-lg cursor-pointer"
            title="Pausar / Reanudar Combate [Esc]"
          >
            {paused ? '▶' : '||'}
            <KeyCap k="Esc" className="-bottom-1.5 -right-2" />
          </button>

          <MuteButton variant="hud" />
        </div>

        <div className="flex flex-col gap-1.5">
          {/* Blue Courage Bar with live internal fill meter */}
          <div className="relative flex items-center">
            <div className="z-10 -mr-2 w-7 h-7 flex items-center justify-center drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)]">
              <div className="flex items-end gap-0.5">
                <div className="w-2 h-4 bg-gradient-to-b from-sky-200 to-sky-500 border border-slate-950 rounded-t-xs" />
                <div className="w-2.5 h-5 bg-gradient-to-b from-cyan-100 to-sky-400 border border-slate-950 rounded-t-xs" />
                <div className="w-2 h-4 bg-gradient-to-b from-sky-300 to-blue-600 border border-slate-950 rounded-t-xs" />
              </div>
            </div>
            <div className="relative overflow-hidden min-w-[88px] sm:min-w-[102px] h-6 bg-[#5f6647]/95 border-2 border-[#232619] rounded-xs flex items-center justify-start pl-3.5 pr-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_4px_rgba(0,0,0,0.6)]">
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500/45 to-cyan-300/35 transition-all duration-150 pointer-events-none"
                style={{ width: `${Math.min(100, courage)}%` }}
              />
              <span
                className="relative z-10 font-tactical font-extrabold text-sm sm:text-base text-white leading-none"
                style={{
                  textShadow:
                    '1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000',
                }}
              >
                {courage}
              </span>
            </div>
          </div>

          {/* Red Rage Bar with live internal fill meter */}
          <div className="relative flex items-center">
            <div className="z-10 -mr-2 w-7 h-7 flex items-center justify-center drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)]">
              <div className="w-4 h-5 bg-gradient-to-b from-rose-300 via-red-500 to-red-800 border border-slate-950 rounded-full rounded-t-xs rotate-12" />
            </div>
            <div className="relative overflow-hidden min-w-[88px] sm:min-w-[102px] h-6 bg-[#5f6647]/95 border-2 border-[#232619] rounded-xs flex items-center justify-start pl-3.5 pr-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_4px_rgba(0,0,0,0.6)]">
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-600/45 to-orange-500/35 transition-all duration-150 pointer-events-none"
                style={{ width: `${Math.min(100, rage)}%` }}
              />
              <span
                className="relative z-10 font-tactical font-extrabold text-sm sm:text-base text-[#ff6b6b] leading-none"
                style={{
                  textShadow:
                    '1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000',
                }}
              >
                {rage}
              </span>
            </div>
          </div>

          {/* Water Drop WASD Toggle + Compact Commander XP Badge */}
          <div className="flex items-center gap-1.5 mt-0.5">
            <button
              onClick={() => {
                setShowDpad((s) => !s);
                cycleSelectedSurvivor();
              }}
              className="relative flex flex-col items-center w-6 cursor-pointer group"
              title="Cambiar unidad controlada [TAB] / Mostrar D-Pad Táctil"
            >
              <KeyCap k="Tab" className="-top-1.5 -left-2" />
              <div className="w-4 h-4 rounded-full bg-slate-900 border border-sky-400 flex items-center justify-center text-[9px] shadow">
                💧
              </div>
              <div className="flex gap-0.5 mt-0.5">
                <span className="w-1.5 h-1 bg-emerald-400 border border-black" />
                <span className="w-1.5 h-1 bg-emerald-400 border border-black" />
                <span className="w-1.5 h-1 bg-zinc-700 border border-black" />
              </div>
            </button>

            <div className="flex flex-col bg-zinc-950/90 border border-[#8e8864] rounded px-2 py-0.5 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel text-[9px] text-amber-300">NV.{commanderLevel}</span>
                <span className="text-[8px] font-bold text-zinc-300">
                  {commanderLevel >= MAX_COMMANDER_LEVEL ? 'MAX' : `${commanderXp}/${xpNeeded} XP`}
                </span>
              </div>
              <div className="w-20 h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-0.5 border border-black">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 via-amber-300 to-yellow-400 transition-all duration-200"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TOP-CENTER FLOATING FURY BOTTLE (Glowing Red-Orange Aura)             */}
      {/* ===================================================================== */}
      <button
        onClick={triggerFuryWhiskeyBuff}
        className="absolute top-1.5 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center w-11 h-11 cursor-pointer group"
        title="Activar Botella de Furia / Ráfaga de Bill [Espacio]"
      >
        <div
          className={`absolute inset-0 rounded-full blur-md transition ${
            furyBuffCount > 0 || rage >= 25
              ? 'bg-red-500/55 animate-pulse'
              : 'bg-zinc-800/30 opacity-50'
          }`}
        />
        <div className="relative w-5 h-8 bg-gradient-to-b from-amber-300 via-orange-500 to-red-700 border-2 border-[#1c1917] rounded-xs flex flex-col items-center justify-center shadow-lg group-hover:scale-105 transition">
          <div className="w-2 h-2 bg-amber-200 border border-black -mt-3 mb-1" />
          <div className="w-3 h-3 bg-yellow-200/90 rounded-xs" />
        </div>
        <span className="absolute bottom-0 right-1 w-4 h-4 rounded-full bg-zinc-900 border border-zinc-400 text-[9px] font-bold text-white flex items-center justify-center">
          {furyBuffCount > 0 ? furyBuffCount : '25'}
        </span>
        <KeyCap k="Espacio" className="-bottom-2 left-1/2 -translate-x-1/2" />
      </button>

      {/* ===================================================================== */}
      {/* TOP-RIGHT FLOATING COINS BAR & CAMPAIGN MAP BUTTON                    */}
      {/* ===================================================================== */}
      <div className="absolute top-2 right-3 safe-r z-20 flex items-center gap-2">
        <button
          onClick={callHorde}
          disabled={callHordeCd > 0}
          className={`relative px-2 py-0.5 rounded-xs border text-[10px] font-extrabold shadow whitespace-nowrap ${
            callHordeCd > 0
              ? 'bg-zinc-800/80 border-zinc-600 text-zinc-400 cursor-default'
              : 'bg-red-900/90 hover:bg-red-800 border-red-400 text-amber-100 cursor-pointer'
          }`}
          title="Llamar horda: atrae un grupo extra de infectados [H]"
        >
          {callHordeCd > 0 ? `📣 ${callHordeCd}s` : '📣 Horda'}
          <KeyCap k="H" />
        </button>
        <button
          onClick={fortress ? requestFortressExit : onRetreat}
          className="px-2 py-0.5 rounded-xs bg-[#323626]/90 hover:bg-[#414732] border border-[#8e9472] text-[10px] font-extrabold text-amber-200 shadow cursor-pointer"
          title={fortress ? 'Salir de la fortaleza y cobrar el botín' : 'Volver al Mapa de Campaña'}
        >
          {fortress ? '💰 Salir' : '🗺️ Mapa'}
        </button>

        <div className="relative flex items-center">
          <div className="min-w-[84px] sm:min-w-[98px] h-6 bg-[#7a825c]/95 border-2 border-[#232619] rounded-xs flex items-center justify-end pr-4 pl-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_4px_rgba(0,0,0,0.6)]">
            <span
              className="font-tactical font-extrabold text-sm sm:text-base text-white leading-none"
              style={{
                textShadow: '1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000',
              }}
            >
              {progress.coins}
            </span>
          </div>
          <div className="z-10 -ml-2.5 w-7 h-7 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 border-2 border-[#1c1917] flex items-center justify-center shadow-md">
            <span className="text-xs leading-none">🪙</span>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* RIGHT-SIDE HORDE TIMER ("02:30") + TELEGRAPHED RUSH LANE BADGE        */}
      {/* ===================================================================== */}
      <div className="absolute top-[24%] right-3.5 safe-r z-20 flex flex-col items-center pointer-events-none">
        <span
          className="font-tactical font-bold text-xs text-white mb-0.5"
          style={{ textShadow: '1px 1px 0 #000, -1px -1px 0 #000' }}
        >
          {String(Math.floor(timeRemaining / 60)).padStart(2, '0')}:
          {String(timeRemaining % 60).padStart(2, '0')}
        </span>
        <div
          className={`w-10 h-10 rounded-full bg-gradient-to-b from-yellow-300 via-amber-500 to-orange-600 border-2 border-[#231f18] shadow-lg flex items-center justify-center ${
            hordeTriggered ? 'animate-bounce ring-4 ring-red-500' : ''
          }`}
        >
          <span className="text-lg leading-none drop-shadow">💀</span>
        </div>
      </div>

      {/* TELEGRAPHED RUSH WARNING AT EXACT Y LANE */}
      {rushWarningState.active && (
        <div
          className={`absolute z-30 flex items-center gap-1 px-2 py-0.5 rounded bg-red-700/95 border-2 border-yellow-300 shadow-lg animate-pulse pointer-events-none ${
            rushWarningState.xPct === null ? 'right-2 safe-r' : '-translate-x-1/2'
          }`}
          style={
            rushWarningState.xPct === null
              ? { top: `${Math.max(48, Math.min(82, rushWarningState.yPct))}%` }
              : {
                  // SIEGE: pinned to the side of the screen the pack is coming from
                  top: `${Math.max(26, Math.min(70, rushWarningState.yPct))}%`,
                  left: `${Math.max(14, Math.min(86, rushWarningState.xPct))}%`,
                }
          }
        >
          <span className="text-xs">⚠️</span>
          <span className="font-pixel text-[7px] text-yellow-200 tracking-tighter">
            ¡CORREDORES!
            {rushWarningState.xPct !== null && !thirdPerson && ` ${['⬅', '➡', '⬆', '⬇'][rushWarningState.side] ?? ''}`}
          </span>
        </div>
      )}

      {/* NON-BLOCKING GOLDEN COMMANDER LEVEL-UP BANNER */}
      {levelUpBanner && (
        <div className="animate-level-banner absolute top-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-950/95 via-zinc-950/95 to-amber-950/95 border-2 border-yellow-400 shadow-[0_0_24px_rgba(250,204,21,0.55)] pointer-events-none">
          {levelUpBanner.unitType ? (
            <div className="w-9 h-9 rounded bg-amber-500/20 border border-yellow-400/70 flex items-center justify-center shrink-0">
              <CanvasUnitPortrait type={levelUpBanner.unitType} active={true} />
            </div>
          ) : (
            <span className="text-lg">⭐</span>
          )}
          <div className="text-left leading-tight">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-yellow-300">
              ¡Ascenso a Nivel {levelUpBanner.level}! · Moral +15% HP
            </div>
            <div className="text-xs font-extrabold text-white">
              {levelUpBanner.unitName}{' '}
              <span className="text-[10px] font-semibold text-emerald-300">
                ({levelUpBanner.roleTitle})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE 2-TAP DEPLOYMENT HINT BANNER */}
      {draggingItem && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-md bg-zinc-950/95 border-2 border-yellow-400 text-[10px] font-bold text-amber-200 shadow-xl">
          <span>
            🎯 <strong>{TACTICAL_ITEM_CONFIGS[draggingItem].name}</strong> listo — Toca en la carretera dónde soltarlo
          </span>
          <button
            type="button"
            onClick={() => {
              setDraggingItem(null);
              simRef.current.draggingItem = null;
            }}
            className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-red-700 text-zinc-200 text-[9px] font-extrabold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ENEMIES REMAINING (victory when it reaches 0) */}
      {battleResult === 'none' && !fortress && (
        <div className="absolute top-[62px] right-2 safe-r z-20 px-2 py-0.5 rounded bg-black/80 border border-red-500/70 text-[10px] font-extrabold text-red-200 shadow pointer-events-none">
          🧟 Enemigos: <span className="text-white">{enemiesLeft}</span>
        </div>
      )}

      {/* FORTRESS: horde counter + kills (there is no enemy total: it never ends) */}
      {battleResult === 'none' && fortress && (
        <div className="absolute top-[60px] right-2 safe-r z-20 px-2 py-0.5 rounded bg-black/80 border border-sky-400/70 text-[10px] font-extrabold text-sky-200 shadow pointer-events-none text-right leading-tight">
          {hordeTriggered ? (
            <div className="text-red-300">
              ☠️ ¡Horda <span className="text-white">{fortressHud.horde}</span>!
            </div>
          ) : (
            <div>
              ⏳ Horda <span className="text-white">{fortressHud.horde + 1}</span> en{' '}
              <span className="text-white">
                {Math.floor(timeRemaining / 60)}:{String(timeRemaining % 60).padStart(2, '0')}
              </span>
            </div>
          )}
          <div>
            🏰 Resistidas: <span className="text-white">{fortressHud.resisted}</span> · 💀{' '}
            <span className="text-white">{fortressHud.kills}</span>
          </div>
          {fortressHud.horde > 0 && (
            <div className="text-red-300" title="Vida de los infectados respecto a la primera horda">
              ⚠️ Infectados ×
              <span className="text-white">{getFortressScale(fortressHud.horde).hp.toFixed(1)}</span>
            </div>
          )}
        </div>
      )}

      {/* FORTRESS MODE BADGE */}
      {fortress && (
        <div className="absolute top-1.5 left-1/2 ml-7 z-20 px-2 py-0.5 rounded bg-gradient-to-b from-sky-600 to-slate-900 border border-sky-300 text-[9px] font-extrabold text-white shadow-lg pointer-events-none">
          🏰 FORTRESS
        </div>
      )}

      {/* SIEGE LAYOUT BADGE (it combines with ULTRA / FORTRESS, so it sits under them) */}
      {siege && (
        <div
          className={`absolute left-1/2 ml-7 z-20 px-2 py-0.5 rounded bg-gradient-to-b from-amber-600 to-stone-900 border border-amber-300 text-[9px] font-extrabold text-white shadow-lg pointer-events-none ${
            ultra || fortress ? 'top-[26px]' : 'top-1.5'
          }`}
        >
          🧭 ASEDIO 360°
        </div>
      )}

      {/* BARRACKS PANEL: which troop it trains + on / off (opens by tapping the Barracks) */}
      {barracksMenu && battleResult === 'none' && !paused && (
        <div
          className="absolute top-[52px] left-1/2 -translate-x-1/2 z-30 p-1.5 rounded-lg bg-zinc-950/95 border border-lime-500/70 shadow-xl select-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-[9px] font-extrabold uppercase tracking-wide text-lime-300 whitespace-nowrap">
              🪖 Barracón Nv.{barracksMenu.level}
            </span>
            <button
              type="button"
              onClick={toggleBarracksPower}
              title={barracksMenu.on ? 'Apagar: deja de entrenar y de gastar coraje' : 'Encender: vuelve a entrenar tropas'}
              className={`ml-auto px-2 py-0.5 rounded border text-[8px] font-extrabold cursor-pointer whitespace-nowrap ${
                barracksMenu.on
                  ? 'bg-emerald-700 border-emerald-300 text-white'
                  : 'bg-red-900 border-red-400 text-red-100'
              }`}
            >
              {barracksMenu.on ? '⏻ ENCENDIDO' : '⏻ APAGADO'}
            </button>
            <button
              type="button"
              onClick={closeBarracksMenu}
              title="Cerrar"
              className="w-5 h-5 rounded border border-zinc-600 bg-zinc-800 text-[9px] font-bold text-zinc-200 cursor-pointer leading-none"
            >
              ✕
            </button>
          </div>
          <div className="flex gap-1">
            {BARRACKS_UNITS.map((t) => {
              const tcfg = SURVIVOR_CONFIGS[t];
              const picked = barracksMenu.produces === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBarracksTroop(t)}
                  title={`${tcfg.name}: ${tcfg.description}`}
                  className={`relative w-[50px] h-[58px] rounded border flex flex-col items-center justify-end cursor-pointer overflow-hidden ${
                    picked
                      ? 'bg-lime-950 border-lime-300 ring-2 ring-lime-400/60'
                      : 'bg-zinc-900 border-zinc-700 hover:border-lime-400'
                  } ${barracksMenu.on ? '' : 'opacity-60'}`}
                >
                  <div className="absolute inset-x-0 top-0 bottom-[18px] flex items-center justify-center pointer-events-none">
                    <CanvasUnitPortrait type={t} active={true} />
                  </div>
                  <span className="z-10 text-[6.5px] font-bold text-zinc-100 leading-none truncate max-w-[48px]">
                    {SHORT_UNIT_NAMES[t]}
                  </span>
                  <span className="z-10 text-[7px] font-extrabold text-sky-300 leading-tight">
                    💧{tcfg.cost} · {tcfg.trainTime}s
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[7px] font-bold leading-none">
            <span className="text-zinc-300 whitespace-nowrap">
              Tropas {barracksMenu.squad}/{BARRACKS.maxTroops}
            </span>
            <span
              className={`whitespace-nowrap ${
                barracksMenu.state === 'off'
                  ? 'text-red-300'
                  : barracksMenu.state === 'wait'
                  ? 'text-amber-300'
                  : barracksMenu.state === 'full'
                  ? 'text-sky-300'
                  : 'text-lime-300'
              }`}
            >
              {barracksMenu.state === 'off'
                ? 'Apagado: no entrena ni gasta'
                : barracksMenu.state === 'wait'
                ? 'Esperando coraje 💧'
                : barracksMenu.state === 'full'
                ? 'Escuadrón completo'
                : barracksMenu.squad >= BARRACKS.maxTroops
                ? 'Relevando por la tropa elegida'
                : 'Entrenando'}
            </span>
          </div>
        </div>
      )}

      {/* ULTRA MODE BADGE */}
      {ultra && (
        <div className="absolute top-1.5 left-1/2 ml-7 z-20 px-2 py-0.5 rounded bg-gradient-to-b from-fuchsia-600 to-purple-900 border border-fuchsia-300 text-[9px] font-extrabold text-white shadow-lg pointer-events-none">
          ☠️ ULTRA
        </div>
      )}

      {/* HERO WEAPON PANEL (left side): melee / ranged / thrown */}
      {battleResult === 'none' && (
        <div
          className="absolute left-1.5 safe-l top-[34%] z-20 flex flex-col gap-1 select-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(['melee', 'ranged', 'thrown'] as HeroWeaponCategory[]).map((cat) => {
            const isActiveCat = HERO_WEAPONS[heroWeapon].category === cat;
            const shown = isActiveCat ? heroWeapon : lastWeaponByCat.current[cat];
            const list = HERO_WEAPON_ORDER[cat];
            const catLabel = cat === 'melee' ? 'Melee' : cat === 'ranged' ? 'Distancia' : 'Lanzar';
            return (
              <div key={cat} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (!isActiveCat) {
                      selectHeroWeapon(shown);
                      setWeaponMenu(null);
                    } else if (list.length > 1) {
                      setWeaponMenu((m) => (m === cat ? null : cat));
                    }
                  }}
                  title={`${catLabel}: ${HERO_WEAPONS[shown].name} [${
                    cat === 'melee' ? 'Z' : cat === 'ranged' ? 'C' : 'G'
                  }]${isActiveCat && list.length > 1 ? ' — toca (o pulsa la tecla) de nuevo para cambiar de arma' : ''}`}
                  className={`relative w-[46px] h-[40px] rounded-md border-2 flex flex-col items-center justify-center gap-0.5 shadow-lg cursor-pointer transition ${
                    isActiveCat
                      ? 'bg-amber-950/95 border-yellow-300 ring-2 ring-yellow-400/50'
                      : 'bg-zinc-950/85 border-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  <HeroWeaponIcon weapon={shown} />
                  <span className={`text-[6.5px] font-extrabold uppercase leading-none ${isActiveCat ? 'text-yellow-200' : 'text-zinc-400'}`}>
                    {catLabel}
                    {list.length > 1 ? ' ▸' : ''}
                  </span>
                  <KeyCap k={cat === 'melee' ? 'Z' : cat === 'ranged' ? 'C' : 'G'} />
                </button>
                {weaponMenu === cat && (
                  <div className="absolute left-full top-0 ml-1 flex flex-wrap gap-1 p-1 w-max max-w-[298px] rounded-md bg-zinc-950/95 border border-yellow-500/70 shadow-xl">
                    {list.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => {
                          selectHeroWeapon(w);
                          setWeaponMenu(null);
                        }}
                        className={`w-[44px] h-[38px] rounded border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          w === heroWeapon
                            ? 'bg-amber-900/90 border-yellow-300'
                            : 'bg-zinc-900 border-zinc-700 hover:border-yellow-400'
                        }`}
                        title={HERO_WEAPONS[w].name}
                      >
                        <HeroWeaponIcon weapon={w} />
                        <span className="text-[6px] font-bold text-zinc-200 leading-none truncate max-w-[42px]">
                          {HERO_WEAPONS[w].name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Ammo / reload status of the weapon in hand */}
          <button
            type="button"
            onClick={() => requestHeroReload()}
            title="Toca para recargar [R]"
            className="relative w-[46px] rounded bg-black/80 border border-zinc-700 hover:border-sky-400 px-0.5 py-0.5 text-center leading-none cursor-pointer"
          >
            <div className="text-[6.5px] font-bold text-zinc-300 truncate">{HERO_WEAPONS[heroWeapon].name}</div>
            {heroAmmoHud.mag > 0 ? (
              heroAmmoHud.reloading ? (
                <div className="text-[7px] font-extrabold text-sky-300 animate-pulse mt-0.5">RECARGANDO…</div>
              ) : heroAmmoHud.ammo === 0 ? (
                <div className="text-[7px] font-extrabold text-red-400 animate-pulse mt-0.5">TOCA PARA RECARGAR</div>
              ) : (
                <div className="font-tactical text-[11px] font-extrabold text-white mt-0.5">
                  {heroAmmoHud.ammo}
                  <span className="text-[8px] text-zinc-400">/{heroAmmoHud.mag}</span>
                </div>
              )
            ) : (
              <div className="font-tactical text-[11px] font-extrabold text-white mt-0.5">∞</div>
            )}
            {heroAmmoHud.mag > 0 && <KeyCap k="R" />}
          </button>
        </div>
      )}

      {/* RELOAD BUTTON (right side, inset from the edge so the thumb reaches it past the notch) */}
      {battleResult === 'none' && heroAmmoHud.mag > 1 && (
        <button
          type="button"
          // Reload on touch-down, not on click: iOS never sends the click while another
          // finger is holding the joystick, so the hero could not reload on the move
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            requestHeroReload();
          }}
          onClick={() => requestHeroReload()}
          disabled={heroAmmoHud.reloading || heroAmmoHud.ammo >= heroAmmoHud.mag}
          title="Recargar ahora aunque queden balas [R]"
          className="absolute bottom-20 right-8 safe-r z-30 w-14 h-14 rounded-full bg-sky-700/90 hover:bg-sky-600 active:scale-95 disabled:bg-zinc-800/75 disabled:text-zinc-500 border-2 border-sky-300/80 disabled:border-zinc-600 shadow-lg flex flex-col items-center justify-center gap-0.5 text-white leading-none cursor-pointer disabled:cursor-default select-none touch-none"
        >
          <span className="text-lg font-extrabold leading-none">⟳</span>
          <span className="text-[7px] font-extrabold">
            {heroAmmoHud.reloading ? 'CARGANDO' : `${heroAmmoHud.ammo}/${heroAmmoHud.mag}`}
          </span>
          <KeyCap k="R" className="-top-1 -right-1" />
        </button>
      )}

      {/* HERO DOWN: respawn countdown */}
      {heroRespawnIn > 0 && battleResult === 'none' && (
        <div className="absolute top-[22%] left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-md bg-red-950/95 border-2 border-red-400 text-[11px] font-extrabold text-red-100 shadow-xl pointer-events-none">
          💀 Tu héroe cayó — reaparece en {heroRespawnIn}s
        </div>
      )}

      {/* FIRST-SECONDS CONTROLS HINT */}
      {thirdPerson && showControlsHint && battleResult === 'none' && !paused && (
        <div className="absolute top-[26%] inset-x-0 z-20 flex justify-center pointer-events-none">
          <div className="px-3 py-1.5 rounded-lg bg-black/75 border border-sky-400/70 text-[10px] font-bold text-sky-100 text-center leading-tight">
            🎥 <strong>Tercera persona</strong> · la mira sigue sola al enemigo más cercano a la vista
            <br />
            ⌨️ WASD moverse (W + A/D en diagonal) · 🖱️ haz clic y mueve el ratón para mirar (Esc lo suelta) · clic o J/K: disparar · F: colocar / elegir tropa del barracón
            <br />
            🧱 Estructuras: salen delante del héroe · F / Enter (o su carta otra vez) para colocarlas
            <br />
            📱 Izquierda: moverse · derecha: arrastra para mirar, toca para disparar (mantén quieto: ráfaga)
          </div>
        </div>
      )}
      {!thirdPerson && showControlsHint && battleResult === 'none' && !paused && (
        <div className="absolute top-[26%] inset-x-0 z-20 flex justify-between px-[16%] pointer-events-none">
          <div className="px-2.5 py-1.5 rounded-lg bg-black/70 border border-yellow-400/70 text-[10px] font-bold text-yellow-100 text-center leading-tight">
            🕹️ {siege ? 'Arrastra aquí para moverte' : 'Mantén aquí'}
            <br />
            {siege ? 'Toca o mantén quieto para disparar' : 'y arrastra para moverte'}
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-black/70 border border-yellow-400/70 text-[10px] font-bold text-yellow-100 text-center leading-tight">
            👉 Toca o mantén donde quieras disparar
            <br />
            Sin balas: toca para recargar
          </div>
        </div>
      )}

      {/* PLACEMENT MODE BANNER (Turret / Tesla Coil) */}
      {placingUnit && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-md bg-zinc-950/95 border-2 border-cyan-300 text-[10px] font-bold text-cyan-100 shadow-xl">
          {thirdPerson ? (
            <span>
              📍 Muévete y gira la cámara: la <strong>{SURVIVOR_CONFIGS[placingUnit].name}</strong> va delante del
              héroe
            </span>
          ) : (
            <span>
              📍 Toca (o mantén y arrastra) dónde instalar la{' '}
              <strong>{SURVIVOR_CONFIGS[placingUnit].name}</strong>
            </span>
          )}
          {thirdPerson && (
            <button
              type="button"
              onClick={tpsConfirmPlacement}
              className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
              title="Colocarla aquí [F] / [Enter] (o pulsa otra vez su carta)"
            >
              ✅ Colocar [F]
            </button>
          )}
          {siege && placingUnit === 'barricade' && (
            <button
              type="button"
              onClick={turnWall}
              className="px-2 py-0.5 rounded bg-cyan-800 hover:bg-cyan-600 text-white text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
              title="Girar la barricada: automática, horizontal o vertical [V]"
            >
              {WALL_TURN_LABEL[wallTurn]}
              {SHOW_KEYS ? ' [V]' : ''}
            </button>
          )}
          <button
            type="button"
            onClick={cancelPlacement}
            className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-red-700 text-zinc-200 text-[9px] font-extrabold cursor-pointer"
            title="Cancelar [Esc]"
          >
            ✕{SHOW_KEYS ? ' Esc' : ''}
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* OPTIONAL TOUCH WASD D-PAD (bottom-left)                               */}
      {/* ===================================================================== */}
      {showDpad && (
        <div className="absolute bottom-16 left-3 safe-l z-30 grid grid-cols-3 gap-1 w-24 h-24 opacity-85 select-none touch-none">
          <div />
          <button
            type="button"
            onPointerDown={() => simRef.current.keysPressed.add('w')}
            onPointerUp={() => simRef.current.keysPressed.delete('w')}
            onPointerLeave={() => simRef.current.keysPressed.delete('w')}
            className="bg-zinc-900/90 active:bg-emerald-600 border border-zinc-600 rounded flex items-center justify-center text-white font-bold text-xs"
          >
            ▲
          </button>
          <div />
          <button
            type="button"
            onPointerDown={() => simRef.current.keysPressed.add('a')}
            onPointerUp={() => simRef.current.keysPressed.delete('a')}
            onPointerLeave={() => simRef.current.keysPressed.delete('a')}
            className="bg-zinc-900/90 active:bg-emerald-600 border border-zinc-600 rounded flex items-center justify-center text-white font-bold text-xs"
          >
            ◀
          </button>
          <button
            type="button"
            onClick={cycleSelectedSurvivor}
            className="bg-emerald-950/90 border border-emerald-500 rounded flex items-center justify-center text-emerald-300 font-bold text-[8px]"
          >
            TAB
          </button>
          <button
            type="button"
            onPointerDown={() => simRef.current.keysPressed.add('d')}
            onPointerUp={() => simRef.current.keysPressed.delete('d')}
            onPointerLeave={() => simRef.current.keysPressed.delete('d')}
            className="bg-zinc-900/90 active:bg-emerald-600 border border-zinc-600 rounded flex items-center justify-center text-white font-bold text-xs"
          >
            ▶
          </button>
          <div />
          <button
            type="button"
            onPointerDown={() => simRef.current.keysPressed.add('s')}
            onPointerUp={() => simRef.current.keysPressed.delete('s')}
            onPointerLeave={() => simRef.current.keysPressed.delete('s')}
            className="bg-zinc-900/90 active:bg-emerald-600 border border-zinc-600 rounded flex items-center justify-center text-white font-bold text-xs"
          >
            ▼
          </button>
          <div />
        </div>
      )}

      {/* ===================================================================== */}
      {/* BOTTOM TACTICAL DECK: Compact Slots w/ Small Names + 2-Tap Items      */}
      {/* ===================================================================== */}
      <div className="absolute bottom-1 inset-x-1 safe-l safe-r z-20 overflow-x-auto overscroll-x-contain">
        <div className="flex items-end gap-[3px] w-max mx-auto px-1 py-0.5">
        {/* SURVIVOR SQUAD: one full-width row — melee group, then ranged group (by damage) */}
        <div className="flex items-end gap-[3px]">
          {[meleeSquad, rangedSquad, supportSquad].map((group, groupIdx) => (
            <React.Fragment key={['melee', 'ranged', 'support'][groupIdx]}>
              {groupIdx > 0 &&
                group.length > 0 &&
                [meleeSquad, rangedSquad].slice(0, groupIdx).some((g) => g.length > 0) && (
                <div
                  className="h-9 w-[1px] bg-[#6e7353]/45 self-center shrink-0"
                  title="Cuerpo a cuerpo | A distancia | Estructuras"
                />
              )}
              {group.map((sType) => {
            const cfg = SURVIVOR_CONFIGS[sType];
                const cd = unitCooldowns[sType];
                const canAfford = courage >= cfg.cost && cd <= 0;
                const lvl = progress.unitLevels[sType] || 1;
                const slotKey = (DECK_KEYS[deckOrder.indexOf(sType)] ?? '').toUpperCase();
                const isPlacing = placingUnit === sType;
                const shortName = SHORT_UNIT_NAMES[sType];

                return (
                  <button
                    key={sType}
                    type="button"
                    onClick={() => activateUnit(sType)}
                    disabled={!canAfford && !isPlacing}
                    className={`shrink-0 relative w-[40px] h-[56px] rounded transition select-none flex flex-col justify-between p-0.5 ${
                      isPlacing
                        ? 'bg-sky-950/95 border-2 border-cyan-300 ring-2 ring-cyan-400/60 -translate-y-1 shadow-xl cursor-pointer'
                        : canAfford
                        ? 'bg-[#3f4430]/95 border-2 border-[#c2c799] shadow-[0_3px_8px_rgba(0,0,0,0.8)] cursor-pointer hover:scale-105 active:scale-95'
                        : 'bg-[#26281d]/88 border border-[#4a4d38] cursor-not-allowed'
                    }`}
                    title={`${cfg.name} (${cfg.roleTitle}) — ${cfg.cost} Valor${slotKey ? ` [${slotKey}]` : ''}${
                      cfg.placeable ? ' — 1er toque: elegir, 2do toque en la carretera: instalar' : ''
                    }`}
                  >
                    {cd > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-black/68 pointer-events-none z-10 rounded-b"
                        style={{ height: `${Math.min(100, (cd / cfg.prepTime) * 100)}%` }}
                      />
                    )}

                    <div className="w-full flex justify-between items-center z-20 px-0.5">
                      <span className="text-[6.5px] font-bold text-zinc-400 leading-none">
                        {slotKey && <span className={KEY_TAG}>{slotKey}</span>}
                        {cfg.placeable && <span className={isPlacing ? 'animate-pulse' : ''}>📍</span>}
                      </span>
                      <span
                        className={`px-0.5 text-[7px] font-extrabold leading-tight rounded-xs ${
                          canAfford
                            ? 'bg-[#0284c7] text-white border border-black/70'
                            : 'text-[#8c8a6e]'
                        }`}
                      >
                        Nv.{lvl}
                      </span>
                    </div>

                    <div className="absolute inset-x-0 top-2.5 bottom-4 flex items-center justify-center pointer-events-none">
                      <CanvasUnitPortrait type={sType} active={canAfford} />
                    </div>

                    <div className="w-full flex flex-col items-center z-20 mt-auto">
                      <span
                        className={`w-full text-center text-[6.5px] sm:text-[7px] font-bold leading-none truncate px-0.5 mb-0.5 ${
                          canAfford ? 'text-amber-100 drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]' : 'text-zinc-500'
                        }`}
                      >
                        {isPlacing ? 'INSTALAR' : shortName}
                      </span>
                      <div className="w-full flex items-center justify-between px-0.5">
                        <span
                          className={`w-3 h-3 rounded-full flex items-center justify-center text-[6px] ${
                            canAfford
                              ? 'bg-slate-950 border border-sky-400 text-sky-300'
                              : 'bg-zinc-900/60 text-zinc-600'
                          }`}
                        >
                          💧
                        </span>
                        <span
                          className={`font-tactical font-extrabold text-[10px] sm:text-[11px] leading-none ${
                            canAfford ? 'text-white' : 'text-[#737058]'
                          }`}
                          style={
                            canAfford ? { textShadow: '1px 1px 0 #000, -1px -1px 0 #000' } : undefined
                          }
                        >
                          {cfg.cost}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </React.Fragment>
          ))}

          {/* Next-Unlock Teaser Slot (Compact with small name) */}
          {nextLockedCfg && (
            <button
              type="button"
              onClick={() =>
                addFloatingText(
                  `${nextLockedCfg.name.toUpperCase()} SE DESBLOQUEA EN NV.${nextLockedCfg.unlockLevel}`,
                  360,
                  208,
                  20,
                  '#fde047',
                  true
                )
              }
              className="shrink-0 relative w-[36px] h-[56px] rounded bg-zinc-950/82 border border-amber-700/65 flex flex-col justify-between p-0.5 opacity-85 hover:opacity-100 cursor-pointer transition"
              title={`🔒 Próximo desbloqueo en Nivel ${nextLockedCfg.unlockLevel}: ${nextLockedCfg.name} (${nextLockedCfg.roleTitle})`}
            >
              <div className="w-full flex justify-center z-20">
                <span className="px-0.5 text-[6.5px] font-extrabold bg-amber-950 text-amber-300 border border-amber-600/80 rounded-xs leading-tight">
                  🔒NV.{nextLockedCfg.unlockLevel}
                </span>
              </div>
              <div className="absolute inset-x-0 top-2.5 bottom-4 flex items-center justify-center pointer-events-none">
                <CanvasUnitPortrait type={nextLockedCfg.id} active={false} />
              </div>
              <div className="w-full z-20 mt-auto flex flex-col items-center">
                <span className="w-full text-center text-[6px] font-bold text-amber-200/75 leading-none truncate px-0.5 mb-0.5">
                  {SHORT_UNIT_NAMES[nextLockedCfg.id]}
                </span>
                <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden border border-black">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${xpPercent}%` }}
                  />
                </div>
              </div>
            </button>
          )}
        </div>

        {/* DIVIDER */}
        <div className="h-10 w-[1px] bg-[#6e7353]/55 self-center mx-0.5 shrink-0" />

        {/* RAGE TACTICAL DOCK (2-Tap Manual Throwables: 1st tap = Select, 2nd tap on road = Drop) */}
        <div className="flex items-end gap-[3px]">
          {TACTICAL_ORDER.map((itemType) => {
            const cfg = TACTICAL_ITEM_CONFIGS[itemType];
            const cd = itemCooldowns[itemType];
            const canAfford = rage >= cfg.rageCost && cd <= 0;
            const isSelected = draggingItem === itemType;
            const keyHint = itemType === 'blue_barrel' ? 'Q' : itemType === 'red_barrel' ? 'X' : 'E';

            return (
              <button
                key={itemType}
                type="button"
                onClick={() => selectTacticalItem(itemType)}
                disabled={!canAfford}
                className={`shrink-0 relative w-[38px] h-[54px] rounded transition select-none flex flex-col justify-between p-0.5 ${
                  isSelected
                    ? 'bg-amber-950/95 border-2 border-yellow-300 ring-2 ring-yellow-400/60 -translate-y-1 shadow-xl cursor-pointer'
                    : canAfford
                    ? 'bg-[#453830]/92 border-2 border-[#b88774] cursor-pointer hover:scale-105 active:scale-95 shadow-[0_2px_6px_rgba(0,0,0,0.75)]'
                    : 'bg-[#2a2520]/82 border border-[#453c34] cursor-not-allowed'
                }`}
                title={`${cfg.name} (${cfg.rageCost} Ira) [${keyHint}] — 1er toque: seleccionar, 2do toque en carretera: lanzar`}
              >
                {cd > 0 && (
                  <div
                    className="absolute bottom-0 left-0 right-0 bg-black/65 pointer-events-none z-10 rounded-b"
                    style={{ height: `${Math.min(100, (cd / cfg.prepTime) * 100)}%` }}
                  />
                )}

                <div className="w-full flex justify-between items-center z-20 px-0.5">
                  <span className={KEY_TAG}>{keyHint}</span>
                  <span
                    className={`text-[6.5px] font-extrabold leading-none ${
                      isSelected ? 'text-yellow-300 animate-pulse' : 'text-lime-300'
                    }`}
                  >
                    {isSelected ? '🎯' : '⤵'}
                  </span>
                </div>

                {/* Tactical Item Icon */}
                <div className="absolute inset-x-0 top-2.5 bottom-4 flex items-center justify-center pointer-events-none">
                  {itemType === 'blue_barrel' && (
                    <div
                      className={`w-4 h-6 rounded-xs border flex items-center justify-center ${
                        canAfford
                          ? 'bg-gradient-to-r from-[#3b5d7a] via-[#527da3] to-[#243b4f] border-black'
                          : 'bg-[#1f1e18] border-[#2e2c22] opacity-55'
                      }`}
                    >
                      <div className="w-full h-0.5 bg-black/70" />
                    </div>
                  )}
                  {itemType === 'red_barrel' && (
                    <div
                      className={`w-4 h-6 rounded-xs border flex items-center justify-center ${
                        canAfford
                          ? 'bg-gradient-to-r from-[#b91c1c] via-[#ef4444] to-[#7f1d1d] border-black'
                          : 'bg-[#241917] border-[#362522] opacity-55'
                      }`}
                    >
                      <span className="text-[7px] leading-none">{canAfford ? '💥' : ''}</span>
                    </div>
                  )}
                  {itemType === 'medkit' && (
                    <div
                      className={`w-5 h-4 rounded-xs border flex items-center justify-center ${
                        canAfford
                          ? 'bg-slate-100 border-black'
                          : 'bg-zinc-800 border-zinc-700 opacity-50'
                      }`}
                    >
                      <span
                        className={`font-extrabold text-[9px] leading-none ${
                          canAfford ? 'text-red-600' : 'text-zinc-600'
                        }`}
                      >
                        +
                      </span>
                    </div>
                  )}
                </div>

                <div className="w-full flex flex-col items-center z-20 mt-auto">
                  <span
                    className={`w-full text-center text-[6px] sm:text-[6.5px] font-bold leading-none truncate px-0.5 mb-0.5 ${
                      isSelected
                        ? 'text-yellow-300'
                        : canAfford
                        ? 'text-orange-100 drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]'
                        : 'text-zinc-500'
                    }`}
                  >
                    {isSelected ? 'SOLTAR' : SHORT_TACTICAL_NAMES[itemType]}
                  </span>
                  <div className="w-full flex items-center justify-between px-0.5">
                    <span
                      className={`w-2 h-1 rounded-full border border-black ${
                        itemType === 'medkit'
                          ? 'bg-emerald-400'
                          : itemType === 'red_barrel'
                          ? 'bg-orange-500'
                          : 'bg-lime-400'
                      }`}
                    />
                    <span
                      className={`font-tactical font-extrabold text-[10px] sm:text-[11px] leading-none ${
                        canAfford ? 'text-[#ff6b6b]' : 'text-[#633630]'
                      }`}
                      style={canAfford ? { textShadow: '1px 1px 0 #000' } : undefined}
                    >
                      {cfg.rageCost}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        </div>
      </div>

      {/* PAUSE MODAL OVERLAY */}
      {paused && battleResult === 'none' && !fortressExit && (
        <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-sm w-full max-h-full overflow-y-auto bg-[#1f2118] border-2 border-amber-500 rounded-lg p-4 text-center shadow-2xl">
            <div className="font-pixel text-sm sm:text-base text-amber-400 mb-1.5">
              ⏸ JUEGO EN PAUSA
            </div>
            <p className="text-[11px] text-zinc-300 mb-2 leading-relaxed">
              Combate y audio en espera segura. Tus unidades y el autobús están listos cuando vuelvas.
            </p>
            {/* Keyboard shortcuts */}
            <div className="mb-3 rounded border border-zinc-700 bg-black/40 px-2 py-1.5 text-left">
              <div className="text-[8px] font-extrabold uppercase tracking-wider text-amber-300 mb-1">⌨️ Teclas</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                {(
                  [
                    ['WASD / Flechas', 'Mover al héroe'],
                    ['J / K', 'Disparar / atacar'],
                    ['R', 'Recargar'],
                    ['Z', 'Arma melee (cambiar)'],
                    ['C', 'Arma a distancia (cambiar)'],
                    ['G', 'Arma de lanzar (cambiar)'],
                    [DECK_KEYS.slice(0, Math.max(1, deckOrder.length)).join(' ').toUpperCase(), 'Desplegar unidad (en el orden del mazo)'],
                    ['Tab', 'Cambiar de unidad'],
                    ['Q / X / E', 'Barriles / botiquín'],
                    ['Espacio', 'Whiskey de furia'],
                    ['Esc', 'Pausar / reanudar'],
                  ] as [string, string][]
                ).map(([k, label]) => (
                  <div key={label} className="flex items-center gap-1.5 min-w-0">
                    <kbd className="shrink-0 px-1 py-px rounded bg-zinc-800 border border-zinc-600 text-[8px] font-bold text-yellow-200 leading-tight">
                      {k}
                    </kbd>
                    <span className="text-[8.5px] text-zinc-300 leading-tight truncate">{label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={resumeBattle}
                className="w-full py-2.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-xs uppercase tracking-wider cursor-pointer shadow-lg"
              >
                ▶ Reanudar Combate
              </button>
              <button
                onClick={() => {
                  if (fortress) {
                    syncFortressHud();
                    setFortressExit(true);
                    return;
                  }
                  soundFX.resumeFromBackground();
                  onRetreat();
                }}
                className="w-full py-2 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 font-bold text-xs cursor-pointer"
              >
                {fortress ? '💰 Salir y cobrar el botín' : '🗺️ Salir al Mapa de Campaña'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FORTRESS CASH-OUT PROMPT (the fight stays frozen behind it) */}
      {fortress && fortressExit && battleResult === 'none' && (
        <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-xs w-full bg-[#1b2027] border-2 border-sky-400 rounded-lg p-5 text-center shadow-2xl">
            <div className="font-pixel text-sm sm:text-base text-sky-300 mb-1.5">🏰 ¿SALIR DE LA FORTALEZA?</div>
            <p className="text-[11px] text-zinc-300 mb-1 leading-relaxed">
              Hordas resistidas: <strong className="text-white">{fortressHud.resisted}</strong> · Infectados
              abatidos: <strong className="text-white">{fortressHud.kills}</strong>
            </p>
            <p className="text-xs text-zinc-200 mb-4">
              Botín acumulado: <strong className="text-yellow-400">+{fortressCoins} 🪙</strong>
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={resumeBattle}
                className="w-full py-2.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-xs uppercase tracking-wider cursor-pointer shadow-lg"
              >
                ▶ Seguir defendiendo
              </button>
              <button
                onClick={cashOutFortress}
                className="w-full py-2 rounded bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-extrabold text-xs uppercase tracking-wider cursor-pointer"
              >
                💰 Cobrar y salir al mapa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY OR DEFEAT MODAL OVERLAY */}
      {battleResult !== 'none' && (
        <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-[#1f2118] border-2 border-yellow-500 rounded-lg p-5 text-center shadow-2xl">
            {battleResult === 'victory' ? (
              <>
                <div className="font-pixel text-base text-yellow-400 mb-1.5">
                  ¡ZONA LIMPIA!
                </div>
                <div className="flex items-center justify-center gap-2 my-2">
                  {[1, 2, 3].map((s) => (
                    <span
                      key={s}
                      className={`text-3xl ${
                        s <= starsEarned
                          ? 'text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.65)]'
                          : 'text-zinc-700'
                      }`}
                    >
                      ★
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-zinc-400 mb-1">
                  Integridad del Autobús: <strong className="text-emerald-400">{Math.round((busHp / maxBusHp) * 100)}%</strong> (todos los infectados eliminados)
                </p>
                <p className="text-xs text-zinc-200 mb-4">
                  Botín: <strong className="text-yellow-400">+{victoryCoins} 🪙</strong>
                  {ultra && <strong className="text-fuchsia-300"> (ULTRA x{ULTRA.coinsMultiplier})</strong>}
                  {siege && <strong className="text-amber-300"> (ASEDIO x{SIEGE.coinsMultiplier})</strong>} ({zombiesKilledCount} infectados abatidos)
                </p>
                <button
                  onClick={() =>
                    onVictory(
                      starsEarned,
                      victoryCoins,
                      zombiesKilledCount
                    )
                  }
                  className="w-full py-2.5 rounded bg-yellow-500 hover:bg-yellow-400 text-zinc-950 font-extrabold text-xs uppercase tracking-wider cursor-pointer shadow-lg"
                >
                  Continuar al Mapa Mundial →
                </button>
              </>
            ) : fortress ? (
              <>
                <div className="font-pixel text-base text-red-500 mb-1.5">¡LA FORTALEZA CAYÓ!</div>
                <p className="text-[11px] text-zinc-300 mb-1 leading-relaxed">
                  Hordas resistidas: <strong className="text-white">{fortressHud.resisted}</strong> · Infectados
                  abatidos: <strong className="text-white">{fortressHud.kills}</strong>
                </p>
                <p className="text-xs text-zinc-200 mb-4">
                  Botín rescatado:{' '}
                  <strong className="text-yellow-400">+{fortressCoins} 🪙</strong>{' '}
                  <span className="text-zinc-400">(la mitad se perdió con el autobús)</span>
                </p>
                <button
                  onClick={cashOutFortress}
                  className="w-full py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-xs uppercase cursor-pointer"
                >
                  Cobrar y volver al Mapa →
                </button>
              </>
            ) : (
              <>
                <div className="font-pixel text-base text-red-500 mb-1.5">¡EL AUTOBÚS CAYÓ!</div>
                <p className="text-xs text-zinc-300 mb-4">
                  Consejo táctico: Usa el Barril Azul [Q] para frenar corredores, el Barril Rojo [X] para incinerar cadáveres y al Mechanic para reparar el bus.
                </p>
                <button
                  onClick={onRetreat}
                  className="w-full py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-xs uppercase cursor-pointer"
                >
                  Reagrupar en el Mapa →
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Crisp Canvas-Rendered Pixel Sprite Portrait (turns into authentic dark silhouette when on cooldown/low courage!)
/** Small canvas showing the actual hero weapon art. */
const HeroWeaponIcon: React.FC<{ weapon: HeroWeaponType }> = React.memo(({ weapon }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const ctx = syncCanvasHiDPI(ref.current, 34, 20, 3);
    if (!ctx) return;
    ctx.clearRect(0, 0, 34, 20);
    ctx.drawImage(getHeroWeaponArt(weapon).img, 0, 0, 34, 20);
  }, [weapon]);
  return <canvas ref={ref} width={34} height={20} className="w-[34px] h-[20px] hd-canvas pointer-events-none" />;
});

const CanvasUnitPortrait: React.FC<{ type: SurvivorType; active: boolean }> = React.memo(
  ({ type, active }) => {
    const ref = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      if (!ref.current) return;
      const ctx = syncCanvasHiDPI(ref.current, 34, 38, 3);
      if (!ctx) return;
      renderCharacterPreview(ctx, type, false, 34, 38);
    }, [type]);

    return (
      <canvas
        ref={ref}
        width={34}
        height={38}
        className={`w-7 h-8 sm:w-7.5 sm:h-8.5 hd-canvas transition ${
          active ? 'opacity-100' : 'brightness-0 opacity-45'
        }`}
      />
    );
  }
);
