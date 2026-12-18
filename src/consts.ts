// Screen layout (internal resolution; the canvas is scaled to fit the window)
export const W = 960;
export const H = 600;
export const COLS = 30;
export const ROWS = 16;
export const TILE = 32;
export const PX = 2; // one "art pixel" = 2x2 screen pixels
export const MAP_Y = 28; // top HUD height
export const BAR_Y = MAP_Y + ROWS * TILE; // 540
export const BAR_H = H - BAR_Y; // 60

export type TowerKind = 'wall' | 'spear' | 'fire' | 'shaman' | 'rock' | 'den';
export const TOWER_ORDER: TowerKind[] = ['wall', 'spear', 'fire', 'shaman', 'rock', 'den'];

export interface TowerLevel {
  name: string;
  cost: number;
  dmg: number;
  rate: number; // seconds between attacks
  range: number; // in tiles
  splash?: number; // px
  slow?: number; // 0..1 fraction removed from speed
  targets?: number;
  knock?: number; // px
  hp: number; // structure health; vikings chop through structures when the detour is long
  thorns?: number; // damage dealt back to each viking that chops it
  minions?: number; // Stumpling Den: how many Stumplings it keeps alive
  minionHp?: number; // Stumpling Den: each Stumpling's health (dmg = its hit, rate = regrow time, range = patrol radius)
}
export interface TowerDef {
  name: string;
  blurb: string;
  pierce: boolean; // ignores armor
  levels: TowerLevel[];
}

export const TOWERS: Record<TowerKind, TowerDef> = {
  wall: {
    name: 'Junk Wall',
    blurb: 'Blocks the way. Make the maze too long and vikings chop through!',
    pierce: false,
    levels: [
      { name: 'Junk Wall', cost: 5, dmg: 0, rate: 0, range: 0, hp: 60 },
      { name: 'Spiked Wall', cost: 15, dmg: 0, rate: 0, range: 0, hp: 130, thorns: 4 },
      { name: 'Stone Wall', cost: 30, dmg: 0, rate: 0, range: 0, hp: 280, thorns: 6 },
    ],
  },
  spear: {
    name: 'Spear Chucker',
    blurb: 'Throws pointy sticks. Fast!',
    pierce: false,
    levels: [
      { name: 'Spear Chucker', cost: 30, dmg: 8, rate: 0.7, range: 3, hp: 80 },
      { name: 'Pointier Sticks', cost: 40, dmg: 14, rate: 0.6, range: 3.3, hp: 110 },
      { name: 'Very Pointy Sticks', cost: 75, dmg: 24, rate: 0.5, range: 3.7, hp: 150 },
    ],
  },
  fire: {
    name: 'Firepot Lobber',
    blurb: 'Lobs pots of hot goo. Splash!',
    pierce: true,
    levels: [
      { name: 'Firepot Lobber', cost: 60, dmg: 16, rate: 1.9, range: 3.2, splash: 40, hp: 70 },
      { name: 'Spicier Pots', cost: 70, dmg: 26, rate: 1.7, range: 3.5, splash: 46, hp: 100 },
      { name: "Grandma's Recipe", cost: 120, dmg: 42, rate: 1.5, range: 3.9, splash: 54, hp: 140 },
    ],
  },
  shaman: {
    name: 'Bog Shaman',
    blurb: 'Curses the ground. Vikings slip and slow.',
    pierce: false,
    levels: [
      { name: 'Bog Shaman', cost: 50, dmg: 4, rate: 1.0, range: 2.2, slow: 0.4, targets: 3, hp: 80 },
      { name: 'Stinkier Bog', cost: 60, dmg: 7, rate: 0.9, range: 2.6, slow: 0.5, targets: 4, hp: 110 },
      { name: 'Swamp Lord', cost: 100, dmg: 12, rate: 0.8, range: 3.0, slow: 0.6, targets: 6, hp: 150 },
    ],
  },
  rock: {
    name: 'Rock Gang',
    blurb: 'Big rocks, short range. Bonk! Crushes armor.',
    pierce: true,
    levels: [
      { name: 'Rock Gang', cost: 45, dmg: 30, rate: 1.5, range: 1.8, knock: 10, hp: 140 },
      { name: 'Bigger Rocks', cost: 55, dmg: 50, rate: 1.4, range: 2.0, knock: 14, hp: 190 },
      { name: 'Boulder Bros', cost: 95, dmg: 85, rate: 1.3, range: 2.2, knock: 18, hp: 260 },
    ],
  },
  den: {
    name: 'Stumpling Den',
    blurb: 'Grows Stumplings that guard the den, hold vikings in place and claw through armor.',
    pierce: false,
    levels: [
      { name: 'Stumpling Den', cost: 70, dmg: 8, rate: 4, range: 2.2, minions: 3, minionHp: 60, hp: 160 },
      { name: 'Deep Roots', cost: 70, dmg: 11, rate: 3.5, range: 2.6, minions: 3, minionHp: 85, hp: 220 },
      { name: 'Elder Grove', cost: 110, dmg: 16, rate: 3, range: 3.0, minions: 4, minionHp: 115, hp: 300 },
    ],
  },
};

export type EnemyKind = 'raider' | 'scout' | 'shield' | 'berserker' | 'mead' | 'jarl';
export interface EnemyDef {
  name: string;
  hp: number;
  speed: number; // px/s
  armor: number;
  bounty: number;
  steal: number;
  dmg: number; // vs hero
  atkRate: number;
  radius: number;
  chop: number; // structure damage multiplier
}
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  raider: { name: 'Raider', hp: 40, speed: 34, armor: 0, bounty: 5, steal: 1, dmg: 6, atkRate: 1, radius: 7, chop: 1 },
  scout: { name: 'Sprinter', hp: 24, speed: 62, armor: 0, bounty: 4, steal: 1, dmg: 4, atkRate: 0.8, radius: 6, chop: 0.5 },
  shield: { name: 'Shieldbearer', hp: 95, speed: 24, armor: 4, bounty: 10, steal: 2, dmg: 5, atkRate: 1.2, radius: 8, chop: 0.7 },
  berserker: { name: 'Berserker', hp: 75, speed: 38, armor: 0, bounty: 11, steal: 2, dmg: 12, atkRate: 0.7, radius: 7, chop: 2 },
  mead: { name: 'Mead Hauler', hp: 65, speed: 28, armor: 1, bounty: 11, steal: 1, dmg: 3, atkRate: 1, radius: 8, chop: 0.6 },
  jarl: { name: 'Jarl Bjornbelly', hp: 1400, speed: 16, armor: 3, bounty: 150, steal: 10, dmg: 30, atkRate: 1.5, radius: 14, chop: 0 }, // the Jarl never chops: he walks around builds
};

export const HERO = {
  name: 'Chief Snagtooth',
  hp: 220,
  hpLvl: 45,
  dmg: 14,
  dmgLvl: 4,
  rate: 0.7,
  speed: 72,
  reach: 24,
  leash: 96,
  respawn: 12,
  stompCd: 18,
  stompR: 72,
  stompDmg: 24,
  xp: [40, 110, 220, 380], // xp needed for levels 2..5
};

export const START_SHINIES = 20;

/** Vikings treat a structure as this many extra tiles of walking: 1 + hp / HP_PER_TILE. */
export const CHOP_HP_PER_TILE = 8;
/** Gold repair costs this fraction of the gold spent on a structure, scaled by damage. */
export const REPAIR_FRACTION = 0.5;
/** At most this many vikings hack at one structure; the rest reroute. */
export const MAX_CHOPPERS = 2;
/** Stumplings: walking speed (px/s), reach, and time between swipes. */
export const STUMPLING = { speed: 46, reach: 14, atkRate: 0.8, perViking: 2 };
