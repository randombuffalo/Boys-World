import {
  W, H, COLS, ROWS, TILE, MAP_Y, BAR_Y, BAR_H, TOWERS, TOWER_ORDER, ENEMIES, HERO, START_SHINIES,
  CHOP_HP_PER_TILE, REPAIR_FRACTION, MAX_CHOPPERS, STUMPLING,
  type TowerKind, type EnemyKind, type EnemyDef,
} from './consts';
import { LEVELS, type LevelDef } from './levels';
import { Grid, K, type Pt } from './grid';
import { ART, C, drawSpr, renderMap, type Sprite } from './art';
import { sfx, vol } from './audio';
import { playMusic, duckMusic } from './music';
import { UI, txt, panel, wrap, FONT, fs } from './ui';

export interface AppApi {
  ui: UI;
  complete(level: number, stars: number): void;
  toLevels(): void;
  startLevel(i: number): void;
}

interface Enemy {
  kind: EnemyKind; def: EnemyDef; frames: Sprite[];
  x: number; y: number; hp: number; maxHp: number; armor: number;
  dir: number; walkT: number; flash: number; stun: number; slowF: number; slowBark: boolean;
  engaged: boolean; atkT: number; swing: number; lx: number; ly: number;
  kb: number; kbx: number; kby: number; prog: number; dead: boolean;
  carried: boolean; angry: boolean; entry: Pt; hop: number; horned: boolean; moving: boolean;
  chopping: Tower | null; wind: number;
  /** A Stumpling this viking has stopped to fight. */
  foe: Minion | null;
}
interface Tower { kind: TowerKind; lvl: number; tx: number; ty: number; x: number; y: number; cd: number; spent: number; anim: number; face: number; built: number; hp: number; maxHp: number; hurt: number; alerted: number; fixT: number }
interface Minion {
  den: Tower; x: number; y: number; hp: number; maxHp: number; dir: number; walkT: number; moving: boolean;
  flash: number; swing: number; atkT: number; hop: number; wait: number; wx: number; wy: number; target: Enemy | null; dead: boolean;
}
interface Proj { kind: 'spear' | 'pot' | 'rock'; x: number; y: number; sx: number; sy: number; ex: number; ey: number; t: number; dur: number; target: Enemy | null; dmg: number; splash: number; knock: number; arc: number; pierce: boolean; ang: number }
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; grav: number; kind?: 'coin' | 'ring' | 'smoke' }
interface FText { x: number; y: number; text: string; color: string; life: number; size: number }
interface Bubble { x: number; y: number; text: string; life: number; follow: { x: number; y: number } | null; oy: number; goblin: boolean }
interface Corpse { spr: Sprite; x: number; y: number; vx: number; vy: number; rot: number; vr: number; ground: number; life: number; flip: boolean; bounced: boolean; sound?: boolean }
interface Zap { pts: Pt[]; life: number }
interface Ring { x: number; y: number; r: number; max: number; life: number; color: string }
interface Boat { s: number; x: number; y: number; ty: number; state: 'in' | 'wait' | 'out'; idle: number }
interface QItem { t: number; e: EnemyKind; s: number }
interface Light { x: number; y: number; r: number; life: number }

const BARKS = {
  chop: ['CHOP CHOP!', 'Knock knock!', 'Kindling!', 'Timber!', 'Lumber time!'],
  wreck: ['Hah! Kindling!', 'Next!', 'Easy!', 'Built like a goblin!'],
  ouch: ['HEY! My tower!', 'Stop chopping!', 'Chief! Help!', 'Rude!'],
  spawn: ['SKÅL!', 'For Odin!', 'Plunder time!', 'Where\'s the loot?', 'I smell shinies!', 'RAAAH!', 'Onward, lads!', 'Who stole my mead?', 'Is this the way?'],
  fire: ['MY BEARD!', 'Hot hot hot!', 'Not the beard!', 'Ow! Spicy!'],
  slow: ['Ew, bog!', 'My boots!', 'Sticky!', 'Smells like goblin!'],
  hero: ['Tiny green man!', 'Come here, pickle!', 'Fight me, shrub!', 'Ha! A snack!'],
  steal: ['Mine now!', 'Shiny!', 'Ha ha ha!', 'Ooh, sparkly!'],
  die: ['Oof!', 'Ow.', 'Tell mum...', 'Valhalla, here I—', 'Not fair!', 'Ouchie.'],
  goblin: ['hehehe', 'heh heh!', 'hehe!', 'kekeke', 'hee hee!'],
  stump: ['Hrrrm!', 'Hrm hrm!', 'Get off our lawn!', 'Bonk!'],
  stumped: ['Ow! A stick!', 'Get it off me!', 'Is that a TREE?!', 'Shoo, shrub!', 'Angry firewood!'],
  chief: ['Me smash!', 'Bonk time!', 'Shinies is OURS!', 'Hehehe!', 'Go home, beardies!'],
  hey: ['HEY!', 'Our shinies!', 'Give it back!'],
};
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
/** Jarl slam timings (seconds). */
const JARL_WINDUP = 0.5, JARL_SLAM = 0.3;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const tileCx = (tx: number) => tx * TILE + TILE / 2;
const tileCy = (ty: number) => MAP_Y + ty * TILE + TILE / 2;

const CREW: Record<TowerKind, { x: number; y: number }> = {
  wall: { x: 0, y: 0 }, spear: { x: 0, y: -27 }, fire: { x: -12, y: -1 }, shaman: { x: 11, y: 0 }, rock: { x: 0, y: -18 }, den: { x: 0, y: -16 },
};

export class Game {
  def: LevelDef; grid: Grid; bg: HTMLCanvasElement;
  gold: number; shinies = START_SHINIES;
  wave = -1; cleared = -1; waveTime = 0; queue: QItem[] = []; spawnRot = 0;
  enemies: Enemy[] = []; towers: Tower[] = []; minions: Minion[] = []; projs: Proj[] = []; parts: Part[] = []; texts: FText[] = [];
  bubbles: Bubble[] = []; corpses: Corpse[] = []; zaps: Zap[] = []; rings: Ring[] = []; boats: Boat[] = []; lights: Light[] = [];
  hero = {
    x: 0, y: 0, hp: HERO.hp, maxHp: HERO.hp, lvl: 1, xp: 0, alive: true, respawn: 0, atkT: 0, swing: 0,
    rx: 0, ry: 0, route: [] as Pt[], routeKey: -1, routeT: 0, cmd: false, dir: 1, walkT: 0, flash: 0, stompCd: 0, lastHurt: 0, moving: false, target: null as Enemy | null,
  };
  camp = { x: 0, y: 0, shake: 0 };
  speed = 1; paused = false; intro = true; over: null | 'win' | 'lose' = null; overT = 0; stars = 0;
  build: TowerKind | null = null; sel: Tower | null = null;
  ghost: { tx: number; ty: number; ok: boolean; why: string } | null = null;
  hoverTile: Pt | null = null;
  shake = 0; time = 0; chuckleT = 5; barkCd = 0; banner: { text: string; sub: string; t: number } | null = null;
  toast: { text: string; t: number } | null = null;
  keys = new Set<string>();
  flowDirty = false; flowT = 0;
  /** Walk-only flow field (structures impassable), used by the Jarl. */
  pureDist: Float64Array | null = null;
  /** How many vikings are hacking at each structure (rebuilt every step). */
  chopCount = new Map<Tower, number>();
  flowVersion = 0;
  private overflow: { key: string; d: Float64Array; excl: Uint8Array } | null = null;
  slowmo = 0; killWindow: number[] = []; touchMode = false;
  dark: HTMLCanvasElement | null = null;

  constructor(public level: number, public app: AppApi) {
    this.def = LEVELS[level];
    this.grid = new Grid(this.def.map);
    this.bg = renderMap(this.grid, !!this.def.night, 1234 + level * 99);
    this.gold = this.def.gold;
    const gs = this.grid.goals;
    this.camp.x = gs.reduce((s, g) => s + tileCx(g.x), 0) / gs.length;
    this.camp.y = gs.reduce((s, g) => s + tileCy(g.y), 0) / gs.length;
    const h = this.hero;
    const sp = this.heroSpawnPoint(); h.x = h.rx = sp.x; h.y = h.ry = sp.y;
    if (this.def.night) { this.dark = document.createElement('canvas'); this.dark.width = W; this.dark.height = ROWS * TILE; }
  }

  heroSpawnPoint(): Pt {
    // stand guard on the vikings' route, a couple of tiles before the camp
    const g = this.grid;
    const land = g.spawns.find(s => !s.boat) ?? g.spawns[0];
    let t: Pt | null = land.tiles[0]; let guard: Pt | null = null; let n = 0;
    while (t && n++ < 300) {
      const d = g.dist[t.y * COLS + t.x];
      if (d <= 2.5 && g.kind(t.x, t.y) !== K.GOAL) { guard = t; break; }
      t = g.step(t.x, t.y);
    }
    if (guard) return { x: tileCx(guard.x), y: tileCy(guard.y) + 6 };
    let best: Pt = { x: this.camp.x, y: this.camp.y }, bd = Infinity;
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
      if (!g.walk(tx, ty) || g.kind(tx, ty) === K.GOAL) continue;
      const d = Math.hypot(tileCx(tx) - this.camp.x, tileCy(ty) - this.camp.y);
      if (d < bd) { bd = d; best = { x: tileCx(tx), y: tileCy(ty) + 6 }; }
    }
    return best;
  }

  // ================================================================ helpers
  tileOf(x: number, y: number): Pt { return { x: Math.floor(x / TILE), y: Math.floor((y - MAP_Y) / TILE) }; }
  levelStat(t: Tower) { return TOWERS[t.kind].levels[t.lvl]; }
  nearFire(x: number, y: number) { return this.grid.fires.some(f => Math.hypot(tileCx(f.x) - x, tileCy(f.y) - y) < 120); }
  rangeOf(kind: TowerKind, lvl: number, x: number, y: number) {
    const r = TOWERS[kind].levels[lvl].range * TILE;
    return this.def.night && !this.nearFire(x, y) ? r * 0.75 : r;
  }
  waveHp() { return this.def.hpMult * (1 + 0.085 * Math.max(0, this.wave)); }
  addText(x: number, y: number, text: string, color = '#fff6e0', size = 14) { this.texts.push({ x, y, text, color, life: 1, size }); }
  bubble(text: string, follow: { x: number; y: number } | null, x: number, y: number, oy: number, goblin = false, life = 1.8) {
    if (this.bubbles.length >= 4) this.bubbles.shift();
    this.bubbles.push({ text, follow, x, y, oy, life, goblin });
  }
  bark(e: Enemy, list: string[], chance = 1, force = false) {
    if (!force && (this.barkCd > 0 || Math.random() > chance)) return;
    this.barkCd = 2.2;
    this.bubble(pick(list), e, e.x, e.y, e.kind === 'jarl' ? -64 : -40);
    sfx.vikingShout();
  }
  burst(x: number, y: number, n: number, colors: string[], spd = 60, grav = 120, size = 3, life = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - spd * 0.4, life: life * (0.6 + Math.random() * 0.6), max: life, color: pick(colors), size, grav });
    }
  }

  // ================================================================ waves
  canGong() { return !this.over && this.wave < this.def.waves.length - 1 && this.queue.length === 0; }
  startWave() {
    if (!this.canGong()) return;
    if (this.wave >= 0 && this.enemies.length > 0) {
      const bonus = this.earlyBonus();
      this.gold += bonus; this.addText(W - 90, BAR_Y - 16, `+${bonus} brave bonus!`, C.gold, 16);
    }
    this.wave++; this.waveTime = 0;
    for (const g of this.def.waves[this.wave]) {
      for (let i = 0; i < g.n; i++) {
        let s = g.s;
        if (s < 0) { const land = this.grid.spawns.map((sp, j) => sp.boat ? -1 : j).filter(j => j >= 0); s = land[this.spawnRot++ % land.length]; }
        this.queue.push({ t: g.at + i * g.gap, e: g.e, s });
      }
    }
    this.banner = { text: `WAVE ${this.wave + 1}`, sub: this.wave === this.def.waves.length - 1 ? 'Final wave!' : this.waveHint(), t: 2.2 };
    sfx.gong();
  }
  /** Extra gold for calling the next wave while vikings are still on the field. */
  earlyBonus() { return 10 + this.wave * 3; }
  waitingForGong() { return this.canGong() && this.wave >= 0 && this.enemies.length === 0; }
  waveHint() {
    const kinds = new Set(this.def.waves[this.wave].map(g => g.e));
    if (kinds.has('jarl')) return 'The Jarl is coming!';
    if (kinds.has('mead')) return 'Mead Haulers heal their friends!';
    if (kinds.has('berserker')) return 'Berserkers get faster when hurt!';
    if (kinds.has('shield')) return 'Shields! Rocks & firepots ignore armor.';
    if (kinds.has('scout')) return 'Sprinters incoming!';
    return 'Here they come...';
  }

  spawnEnemy(kind: EnemyKind, s: number, at?: Pt) {
    const def = ENEMIES[kind];
    const grp = this.grid.spawns[s];
    const tile = grp.tiles[(Math.random() * grp.tiles.length) | 0];
    let x = tileCx(tile.x) + grp.dx * TILE * 0.9, y = tileCy(tile.y) + grp.dy * TILE * 0.9 + 6;
    if (at) { x = at.x; y = at.y; }
    let frames: Sprite[];
    switch (kind) {
      case 'raider': frames = pick(ART.raider); break;
      case 'scout': frames = ART.scout; break;
      case 'shield': frames = pick(ART.shield); break;
      case 'berserker': frames = pick(ART.berserker); break;
      case 'mead': frames = ART.mead; break;
      default: frames = ART.jarlWalk;
    }
    const hp = Math.round(def.hp * this.waveHp());
    const e: Enemy = {
      kind, def, frames, x, y, hp, maxHp: hp, armor: def.armor, dir: 1, walkT: Math.random() * 4, flash: 0, stun: 0, slowF: 1, slowBark: false,
      engaged: false, atkT: def.atkRate, swing: 0, lx: (Math.random() - 0.5) * 9, ly: (Math.random() - 0.5) * 7,
      kb: 0, kbx: 0, kby: 0, prog: 999, dead: false, carried: kind === 'jarl', angry: false, entry: tile, hop: at ? 0.45 : 0,
      horned: kind === 'raider' || kind === 'shield' || kind === 'mead', moving: true, chopping: null, wind: 0, foe: null,
    };
    this.enemies.push(e);
    if (kind === 'jarl') { this.bubble('WHERE ARE MY SHINIES?!', e, x, y, -64, false, 2.5); sfx.jarlRoar(); this.shake = 6; }
    else this.bark(e, BARKS.spawn, 0.25);
  }

  updateQueue(dt: number) {
    this.waveTime += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if (q.t > this.waveTime) continue;
      const grp = this.grid.spawns[q.s];
      if (grp.boat) {
        let b = this.boats.find(b => b.s === q.s && b.state !== 'out');
        if (!b) {
          const cx = grp.tiles.reduce((s, t) => s + tileCx(t.x), 0) / grp.tiles.length;
          const ty = MAP_Y + (grp.tiles[0].y + 1) * TILE + 22;
          b = { s: q.s, x: cx, y: H + 30, ty, state: 'in', idle: 0 }; this.boats.push(b);
          this.bubble('LONGBOAT!', null, cx, ty - 30, 0, true, 1.6); sfx.goblinHey();
          continue;
        }
        if (b.state !== 'wait') continue;
        b.idle = 0;
        this.spawnEnemy(q.e, q.s, { x: b.x + (Math.random() - 0.5) * 40, y: b.y - 10 });
      } else this.spawnEnemy(q.e, q.s);
      this.queue.splice(i, 1);
    }
    for (const b of this.boats) {
      if (b.state === 'in') { b.y -= 110 * dt; if (b.y <= b.ty) { b.y = b.ty; b.state = 'wait'; sfx.thunk(); this.burst(b.x, b.y, 12, ['#cfe8f5', '#8fc0dc'], 60, 100, 3); } }
      else if (b.state === 'wait') { b.idle += dt; if (b.idle > 3 && !this.queue.some(q => q.s === b.s && q.t < this.waveTime + 3)) b.state = 'out'; }
      else b.y += 90 * dt;
    }
    this.boats = this.boats.filter(b => b.y < H + 60);
  }

  // ================================================================ building
  checkBuild(tx: number, ty: number, kind: TowerKind): { ok: boolean; why: string } {
    const g = this.grid;
    if (!g.inb(tx, ty)) return { ok: false, why: '' };
    if (!g.buildable(tx, ty)) return { ok: false, why: g.occ[ty * COLS + tx] ? 'Something is already there' : "Can't build there" };
    const cost = TOWERS[kind].levels[0].cost;
    const rx = tx * TILE, ry = MAP_Y + ty * TILE;
    for (const e of this.enemies) if (e.x > rx - 6 && e.x < rx + TILE + 6 && e.y > ry - 4 && e.y < ry + TILE + 8) return { ok: false, why: 'A viking is in the way' };
    const h = this.hero;
    if (h.alive && h.x > rx - 4 && h.x < rx + TILE + 4 && h.y > ry && h.y < ry + TILE + 8) return { ok: false, why: 'The Chief is standing there' };
    const d = g.flow(ty * COLS + tx);
    if (!g.spawnsOk(d)) return { ok: false, why: 'That would block the path!' };
    for (const e of this.enemies) {
      const t = this.tileOf(e.x, e.y);
      if (g.inb(t.x, t.y) && g.baseWalk(t.x, t.y) && !isFinite(d[t.y * COLS + t.x])) return { ok: false, why: 'That would trap a viking!' };
    }
    if (this.gold < cost) return { ok: false, why: `Need ${cost - this.gold} more gold` };
    return { ok: true, why: '' };
  }
  place(tx: number, ty: number, kind: TowerKind) {
    const c = this.checkBuild(tx, ty, kind);
    if (!c.ok) { if (c.why) { this.flashToast(c.why); sfx.error(); } return false; }
    const cost = TOWERS[kind].levels[0].cost;
    this.gold -= cost;
    const hp = TOWERS[kind].levels[0].hp;
    const t: Tower = { kind, lvl: 0, tx, ty, x: tileCx(tx), y: MAP_Y + ty * TILE + TILE - 3, cd: 0.3, spent: cost, anim: 0, face: 1, built: 0.25, hp, maxHp: hp, hurt: 0, alerted: -99, fixT: 0 };
    this.towers.push(t);
    this.grid.occ[ty * COLS + tx] = 1;
    this.refreshFlow();
    this.burst(t.x, t.y - 4, 10, ['#a08060', '#c0a080', '#806040'], 50, 80, 3, 0.5);
    sfx.build();
    if (kind !== 'wall') { if (Math.random() < 0.5) { sfx.chuckle(); this.bubble(pick(BARKS.goblin), null, t.x, t.y - 40, 0, true, 1.2); } else sfx.goblinYip(); }
    return true;
  }
  upgrade(t: Tower) {
    const lv = TOWERS[t.kind].levels;
    if (t.lvl >= lv.length - 1) return;
    const cost = lv[t.lvl + 1].cost;
    if (this.gold < cost) { this.flashToast(`Need ${cost - this.gold} more gold to upgrade`); sfx.error(); return; }
    this.gold -= cost; t.spent += cost; t.lvl++; t.built = 0.25;
    const nm = lv[t.lvl].hp; t.hp += nm - t.maxHp; t.maxHp = nm; this.flowDirty = true;
    for (const m of this.minions) if (m.den === t) { m.maxHp = lv[t.lvl].minionHp ?? m.maxHp; m.hp = m.maxHp; }
    sfx.upgrade(); sfx.chuckle(1.1);
    this.burst(t.x, t.y - 20, 16, [C.gold, C.goldL, '#ffffff'], 70, 60, 3, 0.7);
    this.bubble(pick(['hehehe!', 'Ooh, fancy!', 'Pointy!', 'More bonk!']), null, t.x, t.y - 48, 0, true, 1.2);
  }
  sell(t: Tower) {
    for (const m of this.minions) if (m.den === t) { m.dead = true; this.burst(m.x, m.y - 6, 6, [C.bark, C.g1], 40, 60, 2, 0.4); }
    const refund = this.sellValue(t);
    this.gold += refund; this.addText(t.x, t.y - 20, `+${refund}`, C.gold);
    this.towers = this.towers.filter(o => o !== t);
    this.grid.occ[t.ty * COLS + t.tx] = 0;
    this.refreshFlow();
    this.burst(t.x, t.y - 6, 10, ['#a08060', '#c0a080'], 50, 80, 3, 0.5);
    sfx.sell();
    if (this.sel === t) this.sel = null;
  }
  flashToast(s: string) { this.toast = { text: s, t: 1.6 }; }

  // ================================================================ structures
  /** Recompute the vikings' flow field; damaged structures look cheaper to chop through. */
  refreshFlow() {
    const g = this.grid;
    g.chop.fill(0);
    for (const t of this.towers) g.chop[t.ty * COLS + t.tx] = 1 + t.hp / CHOP_HP_PER_TILE;
    g.dist = g.chopFlow();
    this.pureDist = g.chopFlow(g.occ);
    this.flowVersion++;
    this.flowDirty = false; this.flowT = 0.4;
  }
  /** Flow field that treats structures with a full chopping crew as solid, so extra vikings pick another target. */
  overflowField() {
    const full = this.towers.filter(t => (this.chopCount.get(t) ?? 0) >= MAX_CHOPPERS);
    const key = this.flowVersion + ':' + full.map(t => t.ty * COLS + t.tx).join(',');
    if (!this.overflow || this.overflow.key !== key) {
      const excl = new Uint8Array(COLS * ROWS);
      for (const t of full) excl[t.ty * COLS + t.tx] = 1;
      this.overflow = { key, excl, d: this.grid.chopFlow(excl) };
    }
    return this.overflow;
  }
  repairCost(t: Tower) {
    if (t.hp >= t.maxHp) return 0;
    return Math.max(1, Math.ceil((1 - t.hp / t.maxHp) * t.spent * REPAIR_FRACTION));
  }
  sellValue(t: Tower) { return Math.floor(t.spent * 0.7 * Math.max(0.2, t.hp / t.maxHp)); }
  repair(t: Tower, quiet = false) {
    const c = this.repairCost(t);
    if (!c) return false;
    if (this.gold < c) { if (!quiet) { this.flashToast(`Need ${c - this.gold} more gold to repair`); sfx.error(); } return false; }
    this.gold -= c; t.hp = t.maxHp; t.built = 0.2;
    this.burst(t.x, t.y - 12, 10, ['#ffffff', C.gold, C.woodL], 50, 60, 3, 0.5);
    this.addText(t.x, t.y - 34, `-${c}`, C.gold, 12);
    if (!quiet) sfx.build();
    this.flowDirty = true;
    return true;
  }
  damagedTowers() { return this.towers.filter(t => t.hp < t.maxHp); }
  repairAllCost() { return this.damagedTowers().reduce((a, t) => a + this.repairCost(t), 0); }
  repairAll() {
    const ts = this.damagedTowers().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    if (!ts.length) return;
    let n = 0; for (const t of ts) if (this.repair(t, true)) n++;
    if (n) { sfx.build(); sfx.chuckle(); this.addText(W / 2, BAR_Y - 40, `Repaired ${n} structure${n > 1 ? 's' : ''}`, '#c8ffb0', 16); }
    if (n < ts.length) { this.flashToast('Not enough gold to fix everything'); sfx.error(); }
  }
  damageTower(t: Tower, amt: number, e: Enemy) {
    t.hp -= amt; t.hurt = 0.12; this.flowDirty = true;
    this.burst(t.x + (e.x - t.x) * 0.4, t.y - 10, 4, t.kind === 'wall' && t.lvl === 2 ? [C.rock, C.rockL] : [C.wood, C.woodL, C.woodD], 60, 160, 3, 0.4);
    sfx.thunk();
    const th = TOWERS[t.kind].levels[t.lvl].thorns;
    if (th) { this.damage(e, th, true); if (Math.random() < 0.15) this.bubble('OW! Spiky!', e, e.x, e.y, -40, false, 1); }
    else if (Math.random() < 0.12) this.bark(e, BARKS.chop, 1);
    if (t.kind !== 'wall' && this.time - t.alerted > 8) {
      t.alerted = this.time;
      if (t.kind === 'den') { this.bubble('HRRRM!', null, t.x, t.y - 48, 0, true, 1.2); sfx.hrrm(); }
      else { this.bubble(pick(BARKS.ouch), null, t.x + CREW[t.kind].x, t.y + CREW[t.kind].y - 40, 0, true, 1.4); sfx.goblinHey(); }
    }
    if (t.hp <= 0) this.destroyTower(t);
  }
  destroyTower(t: Tower) {
    this.towers = this.towers.filter(o => o !== t);
    this.grid.occ[t.ty * COLS + t.tx] = 0;
    this.refreshFlow();
    this.shake = Math.max(this.shake, 6); sfx.boom();
    this.burst(t.x, t.y - 12, 26, t.kind === 'wall' && t.lvl === 2 ? [C.rock, C.rockL, C.rockD] : [C.wood, C.woodL, C.woodD, '#806040'], 110, 200, 4, 0.8);
    this.addText(t.x, t.y - 30, 'CRASH!', '#ffb0a0', 16);
    this.bubble(pick(BARKS.wreck), null, t.x, t.y - 44, 0, false, 1.4);
    for (const m of this.minions) if (m.den === t) this.killMinion(m);
    if (t.kind !== 'wall' && t.kind !== 'den') {
      this.corpses.push({ spr: t.kind === 'shaman' ? ART.shaman : ART.goblin, x: t.x, y: t.y - 20, vx: (Math.random() - 0.5) * 100, vy: -260, rot: 0, vr: 10, ground: t.y + 2, life: 1.6, flip: false, bounced: false });
      sfx.goblinOw();
    }
    if (this.sel === t) this.sel = null;
  }

  // ================================================================ hero
  heroDamage(n: number) {
    const h = this.hero; if (!h.alive) return;
    h.hp -= n; h.flash = 0.12; h.lastHurt = 0;
    if (h.hp <= 0) {
      h.alive = false; h.respawn = HERO.respawn; h.route = []; h.cmd = false;
      this.corpses.push({ spr: ART.chief[0], x: h.x, y: h.y, vx: (Math.random() - 0.5) * 120, vy: -260, rot: 0, vr: 9, ground: h.y + 4, life: 2.2, flip: h.dir < 0, bounced: false });
      sfx.goblinOw(); this.bubble('Ooowww!', null, h.x, h.y - 50, 0, true, 1.4);
      for (const e of this.enemies) e.engaged = false;
    }
  }
  heroMove(x: number, y: number) {
    const h = this.hero; if (!h.alive) return;
    const t = this.tileOf(x, y);
    if (!this.grid.walk(t.x, t.y)) return;
    h.rx = x; h.ry = Math.max(MAP_Y + 10, y); h.target = null; h.cmd = true; h.route = []; h.routeKey = -1;
    this.rings.push({ x, y, r: 2, max: 14, life: 0.4, color: '#ffe066' });
    if (Math.random() < 0.2) this.bubble(pick(BARKS.chief), h, h.x, h.y, -52, true, 1.2);
  }
  /** Can the Chief's feet stand at (x,y)? Checks a small box against blocked tiles. */
  heroFree(x: number, y: number) {
    if (x < 4 || x > W - 4 || y < MAP_Y + 8 || y > BAR_Y - 2) return false;
    for (const [ox, oy] of [[-5, -6], [5, -6], [-5, 0], [5, 0]]) {
      const t = this.tileOf(x + ox, y + oy);
      if (!this.grid.walk(t.x, t.y)) return false;
    }
    return true;
  }
  lineClear(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 5);
    for (let i = 1; i <= n; i++) if (!this.heroFree(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  nearestWalk(x: number, y: number): Pt | null {
    const t = this.tileOf(x, y);
    if (this.grid.walk(t.x, t.y)) return t;
    let best: Pt | null = null, bd = Infinity;
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
      if (!this.grid.walk(tx, ty)) continue;
      const d = Math.hypot(tileCx(tx) - x, tileCy(ty) - y);
      if (d < bd) { bd = d; best = { x: tx, y: ty }; }
    }
    return best;
  }
  /** Step with wall sliding. Returns true if moved at all. */
  heroStep(dx: number, dy: number) {
    const h = this.hero; let moved = false;
    if (dx && this.heroFree(h.x + dx, h.y)) { h.x += dx; moved = true; }
    if (dy && this.heroFree(h.x, h.y + dy)) { h.y += dy; moved = true; }
    if (Math.abs(dx) > 0.05) h.dir = dx > 0 ? 1 : -1;
    return moved;
  }
  /** Walk toward (tx,ty), pathfinding around obstacles. Returns true when within `stop`. */
  heroGoTo(tx: number, ty: number, stop: number, dt: number) {
    const h = this.hero;
    const d = Math.hypot(tx - h.x, ty - h.y);
    if (d <= stop) { h.route = []; return true; }
    let wx = tx, wy = ty;
    if (!this.lineClear(h.x, h.y, tx, ty)) {
      const goal = this.nearestWalk(tx, ty);
      const key = goal ? goal.y * COLS + goal.x : -1;
      h.routeT -= dt;
      if (goal && (key !== h.routeKey || h.routeT <= 0 || !h.route.length)) {
        const st = this.nearestWalk(h.x, h.y - 4);
        const p = st ? this.grid.path(st.x, st.y, goal.x, goal.y) : null;
        h.route = p ? p.map(q => ({ x: tileCx(q.x), y: tileCy(q.y) + 6 })) : [];
        if (st && !this.heroFree(h.x, h.y)) h.route.unshift({ x: tileCx(st.x), y: tileCy(st.y) + 6 });
        h.routeKey = key; h.routeT = 0.5;
      }
      // skip waypoints we can already see past
      while (h.route.length > 1 && this.lineClear(h.x, h.y, h.route[1].x, h.route[1].y)) h.route.shift();
      if (h.route.length) {
        wx = h.route[0].x; wy = h.route[0].y;
        if (Math.hypot(wx - h.x, wy - h.y) < 2) { h.route.shift(); if (h.route.length) { wx = h.route[0].x; wy = h.route[0].y; } }
      } else return true; // unreachable: give up
    } else h.route = [];
    const dx = wx - h.x, dy = wy - h.y, dd = Math.hypot(dx, dy) || 1;
    const s = Math.min(dd, HERO.speed * dt);
    if (!this.heroStep(dx / dd * s, dy / dd * s)) {
      // wedged against a corner: hop to the nearest open tile center
      const n = this.nearestWalk(h.x, h.y - 4);
      if (n) { const cx = tileCx(n.x), cy = tileCy(n.y) + 6; const k = Math.hypot(cx - h.x, cy - h.y) || 1; h.x += (cx - h.x) / k * s; h.y += (cy - h.y) / k * s; }
    }
    h.walkT += dt * 8; h.moving = true;
    return false;
  }
  /** Manual club swing (Space): hits everything in front of the Chief. */
  swing() {
    const h = this.hero;
    if (!h.alive || this.over || h.atkT > 0) return;
    h.atkT = HERO.rate; h.swing = 0.25;
    const dmg = HERO.dmg + (h.lvl - 1) * HERO.dmgLvl;
    let hit = 0;
    for (const e of this.enemies) {
      if (e.dead || e.hop > 0) continue;
      const dx = e.x - h.x, dy = e.y - h.y;
      if (Math.hypot(dx, dy) <= HERO.reach + 10 && dx * h.dir > -8) {
        this.damage(e, dmg, false, 'hero'); hit++;
        this.burst(e.x, e.y - 12, 4, ['#ffffff', C.fireY], 50, 60, 2, 0.3);
      }
    }
    if (hit) sfx.bonk(); else sfx.whoosh();
  }
  stomp() {
    const h = this.hero;
    if (!h.alive || h.stompCd > 0 || this.over) { if (h.alive && h.stompCd > 0) sfx.error(); return; }
    h.stompCd = HERO.stompCd;
    const dmg = HERO.stompDmg + (h.lvl - 1) * 8;
    this.rings.push({ x: h.x, y: h.y, r: 6, max: HERO.stompR, life: 0.45, color: '#f4e6a0' });
    this.burst(h.x, h.y, 26, ['#a08060', '#c0a080', '#d8c8a8'], 120, 160, 4, 0.7);
    this.shake = 8; sfx.stomp(); sfx.chiefGrunt();
    this.bubble('STOMP!', h, h.x, h.y, -52, true, 1);
    let hit = 0;
    for (const e of this.enemies) {
      const d = dist(e, h);
      if (d > HERO.stompR) continue;
      hit++;
      e.stun = Math.max(e.stun, e.kind === 'jarl' ? 0.6 : 1.7);
      const a = Math.atan2(e.y - h.y, e.x - h.x);
      this.knock(e, Math.cos(a), Math.sin(a), 14);
      this.damage(e, dmg, true, 'hero');
    }
    if (hit >= 3) setTimeout(() => sfx.chiefLaugh(), 350);
  }
  updateHero(dt: number) {
    const h = this.hero;
    h.flash -= dt; h.swing -= dt; h.atkT -= dt; h.stompCd = Math.max(0, h.stompCd - dt); h.lastHurt += dt;
    if (!h.alive) {
      h.respawn -= dt;
      if (h.respawn <= 0) {
        const sp = this.heroSpawnPoint();
        Object.assign(h, { alive: true, hp: h.maxHp, x: sp.x, y: sp.y, rx: sp.x, ry: sp.y, route: [], cmd: false });
        this.bubble("I'm back!", h, h.x, h.y, -52, true, 1.4); sfx.chiefLaugh();
        this.burst(h.x, h.y - 10, 14, [C.g1, C.g3, '#ffffff'], 60, 40, 3, 0.6);
      }
      return;
    }
    const engagedEnemies = this.enemies.filter(e => e.engaged);
    if (!engagedEnemies.length && h.lastHurt > 3) h.hp = Math.min(h.maxHp, h.hp + 12 * dt);
    h.moving = false;
    // keyboard control (WASD / arrows)
    const k = this.keys;
    const kx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const ky = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (kx || ky) {
      const n = Math.hypot(kx, ky), s = HERO.speed * dt;
      if (!this.heroStep(kx / n * s, ky / n * s)) {
        // nudge around corners so he doesn't snag on tile edges
        const t = this.tileOf(h.x, h.y - 3), cx = tileCx(t.x), cy = tileCy(t.y) + 6;
        if (kx) this.heroStep(0, Math.sign(cy - h.y) * Math.min(Math.abs(cy - h.y), s));
        if (ky) this.heroStep(Math.sign(cx - h.x) * Math.min(Math.abs(cx - h.x), s), 0);
      }
      h.moving = true; h.walkT += dt * 8;
      h.rx = h.x; h.ry = h.y; h.cmd = false; h.route = []; h.target = null;
      return;
    }
    if (h.cmd) { if (this.heroGoTo(h.rx, h.ry, 2, dt)) h.cmd = false; return; }
    // choose a target
    let tgt = h.target && !h.target.dead && dist(h.target, h) < 60 ? h.target : null;
    if (!tgt && engagedEnemies.length) tgt = engagedEnemies.reduce((a, b) => dist(a, h) < dist(b, h) ? a : b);
    if (!tgt) {
      let bd = Infinity;
      for (const e of this.enemies) {
        if (e.hop > 0) continue;
        const dr = Math.hypot(e.x - h.rx, e.y - h.ry);
        const dh = dist(e, h);
        if (dr < HERO.leash && dh < bd) { bd = dh; tgt = e; }
      }
    }
    h.target = tgt;
    if (tgt) {
      if (Math.hypot(tgt.x - h.rx, tgt.y - h.ry) > HERO.leash + 30 && !tgt.engaged) { h.target = null; return; }
      if (Math.abs(tgt.x - h.x) > 0.5) h.dir = tgt.x > h.x ? 1 : -1;
      if (dist(tgt, h) > HERO.reach) { this.heroGoTo(tgt.x, tgt.y, HERO.reach - 4, dt); if (Math.abs(tgt.x - h.x) > 0.5) h.dir = tgt.x > h.x ? 1 : -1; return; }
      if (h.atkT <= 0) {
        h.atkT = HERO.rate; h.swing = 0.25;
        this.damage(tgt, HERO.dmg + (h.lvl - 1) * HERO.dmgLvl, false, 'hero');
        sfx.bonk(); this.burst(tgt.x, tgt.y - 12, 4, ['#ffffff', C.fireY], 50, 60, 2, 0.3);
      }
    } else if (this.heroGoTo(h.rx, h.ry, 2, dt)) this.heroFix(dt);
  }
  /** Idle Chief patches up a damaged structure next to him, for free. */
  heroFix(dt: number) {
    const h = this.hero;
    if (this.enemies.some(e => dist(e, h) < 80)) return;
    let best: Tower | null = null, bd = 50;
    for (const t of this.towers) { if (t.hp >= t.maxHp) continue; const d = Math.hypot(t.x - h.x, t.y - 8 - h.y); if (d < bd) { bd = d; best = t; } }
    if (!best) return;
    const rate = 10 + (h.lvl - 1) * 4;
    best.hp = Math.min(best.maxHp, best.hp + rate * dt); this.flowDirty = true;
    h.dir = best.x >= h.x ? 1 : -1;
    best.fixT -= dt;
    if (best.fixT <= 0) {
      best.fixT = 0.5; h.swing = 0.2; sfx.clank();
      this.burst(best.x - h.dir * 6, best.y - 10, 3, ['#ffffff', C.fireY], 40, 80, 2, 0.3);
      if (Math.random() < 0.08) this.bubble(pick(['Fix fix fix!', 'Good as new!', 'Hammer time!']), h, h.x, h.y, -52, true, 1.1);
    }
  }
  heroXp(n: number) {
    const h = this.hero;
    if (h.lvl > HERO.xp.length) return;
    h.xp += n;
    while (h.lvl <= HERO.xp.length && h.xp >= HERO.xp[h.lvl - 1]) {
      h.lvl++; h.maxHp = HERO.hp + (h.lvl - 1) * HERO.hpLvl; h.hp = h.maxHp;
      this.addText(h.x, h.y - 50, `CHIEF LEVEL ${h.lvl}!`, C.gold, 18);
      sfx.levelUp(); sfx.chiefLaugh();
      this.burst(h.x, h.y - 20, 24, [C.gold, C.goldL, C.g3], 90, 40, 3, 0.9);
    }
  }

  // ================================================================ combat
  knock(e: Enemy, nx: number, ny: number, px: number) {
    if (e.kind === 'jarl') px *= 0.3;
    e.kb = 0.15; e.kbx = nx * px / 0.15; e.kby = ny * px / 0.15;
  }
  damage(e: Enemy, amt: number, pierce: boolean, src: 'tower' | 'hero' | 'fire' = 'tower') {
    if (e.dead) return;
    const d = pierce ? amt : Math.max(1, amt - e.armor);
    e.hp -= d; e.flash = 0.1;
    if (d >= 25) this.addText(e.x, e.y - 30, String(Math.round(d)), '#ffffff', 12);
    if (e.kind === 'jarl' && e.carried && e.hp <= e.maxHp * 0.5) this.dropJarl(e);
    if (e.hp <= 0) this.kill(e, src);
  }
  dropJarl(e: Enemy) {
    e.carried = false; e.angry = true; e.stun = 1.3; e.armor = 1;
    this.shake = 10; sfx.boom(); sfx.jarlRoar();
    this.bubble('WHO DROPPED ME?!', e, e.x, e.y, -64, false, 2.4);
    this.burst(e.x, e.y, 30, ['#a08060', '#c0a080', '#d8c8a8'], 120, 140, 4, 0.8);
    // carriers run away
    for (let i = 0; i < 4; i++) {
      const fr = pick(ART.raider)[0];
      this.corpses.push({ spr: fr, x: e.x + (i - 1.5) * 14, y: e.y, vx: -80 - Math.random() * 60, vy: -120 - Math.random() * 60, rot: 0, vr: (Math.random() - 0.5) * 8, ground: e.y + 4, life: 2, flip: true, bounced: false });
    }
    this.bubble('NOPE!', null, e.x - 30, e.y - 30, 0, false, 1.4);
  }
  kill(e: Enemy, src: string) {
    e.dead = true;
    this.gold += e.def.bounty;
    this.addText(e.x, e.y - 24, `+${e.def.bounty}`, C.gold, 13);
    for (let i = 0; i < Math.min(4, 1 + (e.def.bounty >> 2)); i++)
      this.parts.push({ x: e.x, y: e.y - 10, vx: (Math.random() - 0.5) * 80, vy: -90 - Math.random() * 60, life: 1.4, max: 1.4, color: C.gold, size: 4, grav: 260, kind: 'coin' });
    sfx.coin(); sfx.vikingOof();
    const spr = e.kind === 'jarl' ? ART.jarlWalk[0] : e.frames[0];
    this.corpses.push({ spr, x: e.x, y: e.y, vx: (Math.random() - 0.5) * 100 - e.dir * 30, vy: -180 - Math.random() * 120, rot: 0, vr: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6), ground: e.y + 2, life: 1.6, flip: e.dir < 0, bounced: false });
    if (e.horned && Math.random() < 0.6) this.corpses.push({ spr: ART.helmet, x: e.x, y: e.y - 26, vx: (Math.random() - 0.5) * 160, vy: -300, rot: 0, vr: 14, ground: e.y + 6, life: 1.6, flip: false, bounced: false, sound: true });
    if (Math.random() < 0.15) this.bubble(pick(BARKS.die), null, e.x, e.y - 36, 0, false, 1.1);
    if (src === 'hero' || dist(e, this.hero) < 90) this.heroXp(e.def.bounty * (src === 'hero' ? 2 : 1));
    this.killWindow.push(this.time);
    if (e.kind === 'jarl') {
      this.slowmo = 1.2; this.shake = 14; sfx.boom(); sfx.chiefLaugh();
      this.burst(e.x, e.y - 20, 50, [C.gold, C.goldL, '#ffffff', C.fireY], 160, 140, 4, 1.2);
      this.bubble('Tell my mum... I was... majestic...', null, e.x, e.y - 60, 0, false, 2.4);
    }
  }
  reachGoal(e: Enemy) {
    e.dead = true;
    const lost = Math.min(this.shinies, e.def.steal);
    this.shinies -= lost;
    this.camp.shake = 0.4; this.shake = 4;
    this.burst(this.camp.x - 6, this.camp.y + 6, 8 + lost * 2, [C.gold, C.goldL], 90, 200, 3, 0.8);
    this.bubble(pick(BARKS.steal), null, e.x - 10, e.y - 36, 0, false, 1.3);
    this.bubble(pick(BARKS.hey), null, this.camp.x - 30, this.camp.y - 50, 0, true, 1.3);
    sfx.vikingLaugh(); sfx.goblinHey();
    this.addText(this.camp.x - 20, this.camp.y - 20, `-${lost} shinies`, '#ff7060', 15);
    if (this.shinies <= 0 && !this.over) this.finish('lose');
  }
  finish(r: 'win' | 'lose') {
    this.over = r; this.overT = 0; this.build = null; this.sel = null;
    if (r === 'win') {
      this.stars = this.shinies >= 18 ? 3 : this.shinies >= 10 ? 2 : 1;
      this.app.complete(this.level, this.stars);
      sfx.win(); setTimeout(() => sfx.chuckle(), 700); setTimeout(() => sfx.chuckle(1.2), 1100); setTimeout(() => sfx.chiefLaugh(), 1500);
    } else { sfx.lose(); setTimeout(() => sfx.vikingLaugh(), 900); }
  }

  updateEnemy(e: Enemy, dt: number) {
    e.flash -= dt; e.swing -= dt;
    if (e.hop > 0) { // jumping off a longboat toward land
      e.hop -= dt;
      const tx = tileCx(e.entry.x), ty = tileCy(e.entry.y) + 4;
      e.x += (tx - e.x) * Math.min(1, dt * 4); e.y += (ty - e.y) * Math.min(1, dt * 4);
      return;
    }
    if (e.kb > 0) {
      e.kb -= dt;
      const nx = e.x + e.kbx * dt, ny = e.y + e.kby * dt; const t = this.tileOf(nx, ny - 4);
      if (this.grid.walk(t.x, t.y)) { e.x = nx; e.y = ny; }
    }
    const wasChopping = e.chopping; e.chopping = null;
    if (e.stun > 0) { e.stun -= dt; e.wind = 0; e.moving = false; return; }
    const h = this.hero;
    // fighting the chief
    if (e.engaged) {
      if (!h.alive || dist(e, h) > 40) e.engaged = false;
      else {
        e.moving = false;
        if (Math.abs(h.x - e.x) > 1) e.dir = h.x > e.x ? 1 : -1;
        if (e.kind === 'jarl') { this.jarlAttack(e, dt); return; }
        e.atkT -= dt;
        if (e.atkT <= 0) { e.atkT = e.def.atkRate; e.swing = 0.25; this.heroDamage(e.def.dmg); sfx.thunk(); }
        return;
      }
    } else if (e.wind > 0) {
      this.jarlAttack(e, dt); return; // finish a slam even if the Chief stepped away
    } else if (h.alive && dist(e, h) < 20 + e.def.radius) {
      const cnt = this.enemies.filter(o => o.engaged).length;
      if (cnt < 3 || e.kind === 'jarl') {
        e.engaged = true; e.atkT = 0.3;
        if (Math.random() < 0.35) this.bark(e, BARKS.hero, 1);
        return;
      }
    }
    // stopped by a Stumpling (the Jarl just shrugs them off)
    if (e.foe) {
      const m = e.foe;
      if (m.dead || dist(e, m) > 26 || e.kind === 'jarl') e.foe = null;
      else {
        e.moving = false;
        if (Math.abs(m.x - e.x) > 1) e.dir = m.x > e.x ? 1 : -1;
        e.atkT -= dt;
        if (e.atkT <= 0) { e.atkT = e.def.atkRate; e.swing = 0.25; this.hurtMinion(m, e.def.dmg); }
        return;
      }
    }
    // walk
    let sp = e.def.speed * e.slowF;
    if (e.kind === 'berserker') sp *= 1 + (1 - e.hp / e.maxHp) * 1.3;
    if (e.kind === 'jarl' && !e.carried) sp *= 2.2;
    const t = this.tileOf(e.x, e.y - 6);
    let gx: number, gy: number;
    const onGrid = this.grid.inb(t.x, t.y) && this.grid.baseWalk(t.x, t.y);
    if (!onGrid) { gx = tileCx(e.entry.x); gy = tileCy(e.entry.y) + 6; e.prog = 999; }
    else {
      const g = this.grid;
      const jarl = e.kind === 'jarl';
      // the Jarl walks the open path; everyone else may chop through
      const field = jarl ? this.pureDist ?? g.dist : g.dist;
      const di = field[t.y * COLS + t.x];
      e.prog = di;
      if (g.dist[t.y * COLS + t.x] === 0) { this.reachGoal(e); return; }
      let n = g.step(t.x, t.y, field, jarl ? g.occ : undefined);
      const towerAt = (p: Pt | null) => p && g.occ[p.y * COLS + p.x] ? this.towers.find(o => o.tx === p.x && o.ty === p.y) : undefined;
      let blocker = towerAt(n);
      if (blocker && blocker !== wasChopping && (this.chopCount.get(blocker) ?? 0) >= MAX_CHOPPERS) {
        // this structure already has a full crew: head for the next-best target instead
        const ov = this.overflowField();
        n = g.step(t.x, t.y, ov.d, ov.excl);
        blocker = towerAt(n);
      }
      if (!n) { gx = tileCx(t.x); gy = tileCy(t.y) + 6; }
      else if (blocker) {
        // walk up to the structure and hack at it
        gx = tileCx(t.x) + (n.x - t.x) * 10 + e.lx * 0.5; gy = tileCy(t.y) + 6 + (n.y - t.y) * 10 + e.ly * 0.4;
        if (Math.hypot(gx - e.x, gy - e.y) < 3) {
          if (blocker !== wasChopping) this.chopCount.set(blocker, (this.chopCount.get(blocker) ?? 0) + 1);
          e.chopping = blocker;
          e.moving = false;
          if (n.x !== t.x) e.dir = n.x > t.x ? 1 : -1;
          e.atkT -= dt;
          if (e.atkT <= 0) { e.atkT = e.def.atkRate; e.swing = 0.25; this.damageTower(blocker, e.def.dmg * e.def.chop, e); }
          return;
        }
      }
      else { gx = tileCx(n.x) + e.lx; gy = tileCy(n.y) + 6 + e.ly; }
    }
    const dx = gx - e.x, dy = gy - e.y, d = Math.hypot(dx, dy);
    if (d > 0.5) {
      const s = Math.min(d, sp * dt);
      e.x += dx / d * s; e.y += dy / d * s;
      if (Math.abs(dx) > 0.3) e.dir = dx > 0 ? 1 : -1;
      e.walkT += dt * sp / 14; e.moving = true;
    }
    if (e.kind === 'mead') {
      for (const o of this.enemies) if (o !== e && !o.dead && o.hp < o.maxHp && dist(o, e) < 56) {
        o.hp = Math.min(o.maxHp, o.hp + 7 * dt);
        if (Math.random() < dt * 3) this.parts.push({ x: o.x + (Math.random() - 0.5) * 10, y: o.y - 20, vx: 0, vy: -25, life: 0.7, max: 0.7, color: '#7cff7c', size: 3, grav: 0 });
      }
      if (Math.random() < dt * 0.15) this.bark(e, ['Mead for everyone!', 'Drink up, lads!', 'Hic!'], 1);
    }
  }

  // ================================================================ stumplings
  spawnMinion(t: Tower) {
    const L = this.levelStat(t);
    const m: Minion = {
      den: t, x: t.x + (Math.random() - 0.5) * 6, y: t.y + 2, hp: L.minionHp ?? 45, maxHp: L.minionHp ?? 45, dir: Math.random() < 0.5 ? -1 : 1,
      walkT: 0, moving: false, flash: 0, swing: 0, atkT: 0.5, hop: 0.4, wait: 0.3, wx: t.x, wy: t.y + 8, target: null, dead: false,
    };
    this.minions.push(m);
    sfx.sprout(); if (Math.random() < 0.3) sfx.hrrm();
    this.burst(m.x, m.y, 6, [C.bark, C.barkL, C.g1], 40, 80, 2, 0.4);
  }
  hurtMinion(m: Minion, n: number) {
    m.hp -= n; m.flash = 0.1; sfx.tok();
    if (m.hp <= 0) this.killMinion(m);
  }
  killMinion(m: Minion) {
    if (m.dead) return;
    m.dead = true; sfx.crunch();
    this.burst(m.x, m.y - 8, 12, [C.bark, C.barkD, C.barkL, C.g1, C.g3], 70, 160, 3, 0.6);
    this.parts.push({ x: m.x, y: m.y - 10, vx: 0, vy: -20, life: 0.5, max: 0.5, color: C.glow, size: 3, grav: 0 });
  }
  /** Stumplings wander around their den and swarm vikings that come close. */
  updateMinions(dt: number) {
    const groundOk = (x: number, y: number) => { const t = this.tileOf(x, y - 3); return this.grid.baseWalk(t.x, t.y) || !!this.grid.occ[t.y * COLS + t.x]; };
    const move = (m: Minion, tx: number, ty: number, stop: number) => {
      const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
      if (d <= stop) { m.moving = false; return true; }
      const s = Math.min(d - stop, STUMPLING.speed * dt);
      const nx = m.x + dx / d * s, ny = m.y + dy / d * s;
      if (groundOk(nx, m.y)) m.x = nx;
      if (groundOk(m.x, ny)) m.y = ny;
      if (Math.abs(dx) > 0.5) m.dir = dx > 0 ? 1 : -1;
      m.walkT += dt * 9; m.moving = true; return false;
    };
    const attackers = new Map<Enemy, number>();
    for (const m of this.minions) if (!m.dead && m.target) attackers.set(m.target, (attackers.get(m.target) ?? 0) + 1);
    for (const m of this.minions) {
      if (m.dead) continue;
      m.flash -= dt; m.swing -= dt; m.atkT -= dt;
      if (m.hop > 0) { m.hop -= dt; continue; }
      const den = m.den, L = this.levelStat(den);
      const R = L.range * TILE, dcx = den.x, dcy = den.y;
      const tg = m.target;
      if (tg && (tg.dead || tg.hop > 0 || Math.hypot(tg.x - dcx, tg.y - dcy) > R + 24)) { m.target = null; attackers.set(tg, Math.max(0, (attackers.get(tg) ?? 1) - 1)); }
      if (!m.target) {
        let best: Enemy | null = null, bd = Infinity;
        for (const e of this.enemies) {
          if (e.dead || e.hop > 0 || Math.hypot(e.x - dcx, e.y - dcy) > R) continue;
          const crowd = attackers.get(e) ?? 0;
          if (crowd >= STUMPLING.perViking) continue; // already has a full crew of Stumplings
          const d = dist(e, m) + crowd * 40 + (e.foe ? 30 : 0); // prefer vikings nobody is holding yet
          if (d < bd) { bd = d; best = e; }
        }
        if (best) { m.target = best; attackers.set(best, (attackers.get(best) ?? 0) + 1); if (Math.random() < 0.15) this.bubble(pick(BARKS.stump), m, m.x, m.y, -30, true, 0.9); }
      }
      if (m.target) {
        const e = m.target;
        if (!move(m, e.x - Math.sign(e.x - m.x || 1) * 8, e.y, STUMPLING.reach - 8)) continue;
        if (Math.abs(e.x - m.x) > 0.5) m.dir = e.x > m.x ? 1 : -1;
        // jump on it: the viking stops to deal with us (unless busy with the Chief, or it's the Jarl)
        if (!e.foe && !e.engaged && e.kind !== 'jarl') { e.foe = m; if (Math.random() < 0.3) this.bark(e, BARKS.stumped, 1); }
        if (m.atkT <= 0) {
          m.atkT = STUMPLING.atkRate; m.swing = 0.2;
          this.damage(e, L.dmg, true, 'tower'); sfx.tok(); // twig claws find the gaps in armor
          this.burst(e.x, e.y - 12, 3, [C.barkL, '#ffffff'], 40, 60, 2, 0.25);
        }
      } else {
        // patrol: wander between spots around the den
        if (m.wait > 0) { m.wait -= dt; m.moving = false; continue; }
        if (move(m, m.wx, m.wy, 2)) {
          m.wait = 0.4 + Math.random() * 1.4;
          for (let i = 0; i < 8; i++) {
            const a = Math.random() * Math.PI * 2, r = R * (0.3 + Math.random() * 0.45);
            const x = dcx + Math.cos(a) * r, y = dcy + 4 + Math.sin(a) * r * 0.8;
            if (groundOk(x, y)) { m.wx = x; m.wy = y; break; }
          }
        }
      }
    }
    this.minions = this.minions.filter(m => !m.dead);
  }
  /** The Jarl's telegraphed slam: raise the axe, then smash. Damage lands on the slam, so the Chief can dodge. */
  jarlAttack(e: Enemy, dt: number) {
    const h = this.hero;
    e.moving = false;
    if (h.alive && Math.abs(h.x - e.x) > 1 && e.wind > 0.2) e.dir = h.x > e.x ? 1 : -1;
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) {
        e.wind = 0; e.swing = JARL_SLAM;
        const ix = e.x + e.dir * 24, iy = e.y;
        this.shake = Math.max(this.shake, 7); sfx.stomp(); sfx.thunk();
        this.rings.push({ x: ix, y: iy, r: 4, max: 34, life: 0.35, color: '#f4e6a0' });
        this.burst(ix, iy, 16, ['#a08060', '#c0a080', '#d8c8a8'], 110, 160, 4, 0.6);
        if (h.alive && Math.hypot(h.x - ix, h.y - iy) < 34) {
          this.heroDamage(e.def.dmg);
          if (h.alive) { for (let i = 0; i < 6; i++) this.heroStep(e.dir * 3, 0); this.bubble(pick(['OOF!', 'Ow ow ow!', 'Big axe!']), h, h.x, h.y, -52, true, 0.9); }
        } else if (h.alive && Math.random() < 0.5) this.bubble(pick(['Missed me!', 'Too slow!', 'Hehehe!']), h, h.x, h.y, -52, true, 1);
      }
      return;
    }
    e.atkT -= dt;
    if (e.atkT <= 0 && h.alive) {
      e.atkT = e.def.atkRate; e.wind = JARL_WINDUP;
      if (Math.random() < 0.4) this.bubble(pick(['HRRRAAH!', 'SQUISH!', 'Hold still!']), e, e.x, e.y, -64, false, 0.8);
      sfx.vikingShout();
    }
  }
  updateTowers(dt: number) {
    for (const t of this.towers) {
      t.anim -= dt; t.built = Math.max(0, t.built - dt); t.hurt -= dt;
      if (t.hp < t.maxHp * 0.4 && Math.random() < dt * 3) this.parts.push({ x: t.x + (Math.random() - 0.5) * 14, y: t.y - 16, vx: 0, vy: -18, life: 0.9, max: 0.9, color: '#5a5450', size: 4, grav: 0 });
      if (t.kind === 'wall') continue;
      const L = this.levelStat(t);
      const cx = t.x, cy = t.y - 13;
      const range = this.rangeOf(t.kind, t.lvl, cx, cy);
      if (t.kind === 'den') {
        const alive = this.minions.filter(m => m.den === t && !m.dead).length;
        if (alive < (L.minions ?? 3)) {
          t.cd -= dt;
          if (t.cd <= 0) { t.cd = L.rate; this.spawnMinion(t); }
        } else t.cd = Math.max(t.cd, 0.6);
        continue;
      }
      if (t.kind === 'shaman') {
        for (const e of this.enemies) {
          if (e.hop > 0 || Math.hypot(e.x - cx, e.y - 6 - cy) > range) continue;
          e.slowF = Math.min(e.slowF, 1 - (L.slow ?? 0));
          if (!e.slowBark && Math.random() < 0.15) { e.slowBark = true; this.bark(e, BARKS.slow, 1); sfx.splat(); }
          e.slowBark = true;
          if (Math.random() < dt * 4) this.parts.push({ x: e.x + (Math.random() - 0.5) * 12, y: e.y - 2, vx: 0, vy: -8, life: 0.5, max: 0.5, color: '#6a8a3a', size: 3, grav: 0 });
        }
      }
      t.cd -= dt;
      if (t.cd > 0) continue;
      // targets in range, most advanced first
      const inR = this.enemies.filter(e => !e.dead && e.hop <= 0 && Math.hypot(e.x - cx, e.y - 8 - cy) <= range);
      if (!inR.length) continue;
      inR.sort((a, b) => a.prog - b.prog);
      const tgt = inR[0];
      t.cd = L.rate; t.anim = 0.22; t.face = tgt.x >= t.x ? 1 : -1;
      const crew = CREW[t.kind];
      const ox = t.x + crew.x * (t.kind === 'fire' ? 1 : 1), oy = t.y + crew.y - 18;
      if (t.kind === 'spear') {
        this.projs.push({ kind: 'spear', x: ox, y: oy, sx: ox, sy: oy, ex: tgt.x, ey: tgt.y - 12, t: 0, dur: 0, target: tgt, dmg: L.dmg, splash: 0, knock: 0, arc: 0, pierce: false, ang: 0 });
        sfx.whoosh();
      } else if (t.kind === 'fire') {
        const px = t.x + 1, py = t.y - 32;
        const ex = tgt.x + (tgt.moving ? tgt.dir * 10 : 0), ey = tgt.y - 4;
        const dur = 0.55 + Math.hypot(ex - px, ey - py) / 600;
        this.projs.push({ kind: 'pot', x: px, y: py, sx: px, sy: py, ex, ey, t: 0, dur, target: null, dmg: L.dmg, splash: L.splash ?? 40, knock: 0, arc: 46, pierce: true, ang: 0 });
        sfx.whoosh();
      } else if (t.kind === 'rock') {
        const dur = 0.3 + Math.hypot(tgt.x - ox, tgt.y - oy) / 700;
        this.projs.push({ kind: 'rock', x: ox, y: oy, sx: ox, sy: oy, ex: tgt.x, ey: tgt.y - 8, t: 0, dur, target: tgt, dmg: L.dmg, splash: 0, knock: L.knock ?? 10, arc: 22, pierce: true, ang: 0 });
      } else if (t.kind === 'shaman') {
        const targets = inR.slice(0, L.targets ?? 3);
        const sx = t.x - 1, sy = t.y - 44;
        for (const e of targets) {
          const pts: Pt[] = [{ x: sx, y: sy }];
          const ex = e.x, ey = e.y - 12;
          for (let i = 1; i < 6; i++) pts.push({ x: sx + (ex - sx) * i / 6 + (Math.random() - 0.5) * 10, y: sy + (ey - sy) * i / 6 + (Math.random() - 0.5) * 10 });
          pts.push({ x: ex, y: ey });
          this.zaps.push({ pts, life: 0.16 });
          this.damage(e, L.dmg, false);
        }
        sfx.zap();
      }
    }
  }

  updateProjs(dt: number) {
    for (const p of this.projs) {
      p.t += dt;
      if (p.kind === 'spear') {
        if (p.target && !p.target.dead) { p.ex = p.target.x; p.ey = p.target.y - 12; }
        const dx = p.ex - p.x, dy = p.ey - p.y, d = Math.hypot(dx, dy);
        p.ang = Math.atan2(dy, dx);
        const s = 380 * dt;
        if (d <= s + 2) {
          p.dur = -1;
          if (p.target && !p.target.dead) { this.damage(p.target, p.dmg, false); sfx.thunk(); this.burst(p.ex, p.ey, 3, ['#ffffff', '#d0c0a0'], 40, 60, 2, 0.25); }
        } else { p.x += dx / d * s; p.y += dy / d * s; }
      } else {
        if (p.kind === 'rock' && p.target && !p.target.dead) { p.ex = p.target.x; p.ey = p.target.y - 8; }
        const k = Math.min(1, p.t / p.dur);
        p.x = p.sx + (p.ex - p.sx) * k;
        p.y = p.sy + (p.ey - p.sy) * k - Math.sin(k * Math.PI) * p.arc;
        p.ang += dt * 12;
        if (k >= 1) {
          p.dur = -1;
          if (p.kind === 'pot') {
            this.shake = Math.max(this.shake, 3); sfx.boom();
            this.burst(p.ex, p.ey, 18, [C.fire, C.fireY, C.fireR, '#4a4a52'], 90, 120, 3, 0.6);
            this.rings.push({ x: p.ex, y: p.ey, r: 4, max: p.splash, life: 0.3, color: C.fire });
            this.lights.push({ x: p.ex, y: p.ey, r: 90, life: 0.4 });
            let hits = 0;
            for (const e of this.enemies) {
              if (e.dead || e.hop > 0) continue;
              const d = Math.hypot(e.x - p.ex, e.y - 6 - p.ey);
              if (d <= p.splash) { this.damage(e, p.dmg * (d < p.splash * 0.4 ? 1 : 0.6), true, 'fire'); hits++; if (!e.dead && Math.random() < 0.2) this.bark(e, BARKS.fire, 1); }
            }
            if (hits >= 3 && Math.random() < 0.6) { sfx.chuckle(); }
          } else {
            if (p.target && !p.target.dead) {
              const e = p.target;
              const a = Math.atan2(e.y - p.sy, e.x - p.sx);
              this.knock(e, Math.cos(a), Math.sin(a), p.knock);
              this.damage(e, p.dmg, true);
              sfx.bonk(); this.burst(p.ex, p.ey, 6, [C.rock, C.rockL], 60, 160, 3, 0.4);
              if (Math.random() < 0.12) this.addText(p.ex, p.ey - 14, 'BONK!', '#fff3a8', 14);
            }
          }
        }
      }
    }
    this.projs = this.projs.filter(p => p.dur !== -1);
  }

  updateFx(dt: number) {
    for (const p of this.parts) {
      p.life -= dt;
      if (p.kind === 'coin' && p.life < p.max - 0.45) {
        // fly to gold counter
        const tx = 478, ty = 14; const dx = tx - p.x, dy = ty - p.y; const d = Math.hypot(dx, dy);
        const s = 700 * dt; if (d < s + 4) { p.life = 0; continue; }
        p.x += dx / d * s; p.y += dy / d * s;
      } else { p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const t of this.texts) { t.life -= dt * 0.9; t.y -= 22 * dt; }
    this.texts = this.texts.filter(t => t.life > 0);
    for (const b of this.bubbles) { b.life -= dt; if (b.follow) { b.x = b.follow.x; b.y = b.follow.y; } }
    this.bubbles = this.bubbles.filter(b => b.life > 0 && !(b.follow && (b.follow as Enemy).dead));
    for (const c of this.corpses) {
      if (!c.bounced || c.vy !== 0) {
        c.vy += 700 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
        if (c.y >= c.ground && c.vy > 0) {
          if (!c.bounced) {
            c.bounced = true; c.vy = -c.vy * 0.3; c.vx *= 0.4; c.vr *= 0.3; c.y = c.ground;
            this.burst(c.x, c.y, 4, ['#a08060', '#c0a080'], 40, 80, 2, 0.4);
            if (c.sound) sfx.clank();
          } else { c.vy = 0; c.vx = 0; c.vr = 0; c.y = c.ground; }
        }
      }
      if (c.bounced && c.vy === 0) c.life -= dt;
    }
    this.corpses = this.corpses.filter(c => c.life > 0 && c.x > -60 && c.x < W + 60);
    for (const z of this.zaps) z.life -= dt;
    this.zaps = this.zaps.filter(z => z.life > 0);
    for (const r of this.rings) { r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 14); }
    this.rings = this.rings.filter(r => r.life > 0);
    for (const l of this.lights) l.life -= dt;
    this.lights = this.lights.filter(l => l.life > 0);
  }

  // ================================================================ main update
  /** Which music fits right now: sneaky while building, chiptune during waves, war drums for the Jarl, silence at the end. */
  musicNow() {
    if (this.over) return null;
    const boss = this.def.waves.findIndex(w => w.some(g => g.e === 'jarl'));
    if (boss >= 0 && this.wave >= boss) return 'boss' as const;
    // Sneaky Swamp while you build: before the first wave and between cleared waves
    if (this.wave < 0 || this.waitingForGong()) return 'build' as const;
    return 'level' as const;
  }
  update(dtReal: number) {
    playMusic(this.musicNow());
    duckMusic(this.paused ? 0.35 : 1);
    if (this.paused || this.intro) { this.time += dtReal * 0.2; return; }
    if (this.over) { this.overT += dtReal; this.updateFx(dtReal); return; }
    const steps = this.speed;
    for (let i = 0; i < steps; i++) {
      let dt = dtReal;
      if (this.slowmo > 0) { this.slowmo -= dt; dt *= 0.35; }
      this.step(dt);
      if (this.over) break;
    }
  }
  step(dt: number) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 30);
    this.camp.shake = Math.max(0, this.camp.shake - dt);
    this.barkCd -= dt;
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.toast) { this.toast.t -= dt; if (this.toast.t <= 0) this.toast = null; }
    this.updateQueue(dt);
    this.flowT -= dt;
    if (this.flowDirty && this.flowT <= 0) this.refreshFlow();
    for (const e of this.enemies) e.slowF = 1;
    this.chopCount.clear();
    for (const e of this.enemies) if (e.chopping && this.towers.includes(e.chopping)) this.chopCount.set(e.chopping, (this.chopCount.get(e.chopping) ?? 0) + 1);
    this.updateTowers(dt);
    for (const e of this.enemies) if (!e.dead) this.updateEnemy(e, dt);
    this.updateHero(dt);
    this.updateMinions(dt);
    this.updateProjs(dt);
    this.enemies = this.enemies.filter(e => !e.dead);
    this.updateFx(dt);
    // goblin chuckles
    this.killWindow = this.killWindow.filter(t => this.time - t < 1.2);
    if (this.killWindow.length >= 4) { this.killWindow = []; this.chuckleNow(true); }
    this.chuckleT -= dt;
    if (this.chuckleT <= 0) { this.chuckleT = 9 + Math.random() * 12; if (this.towers.some(t => t.kind !== 'wall')) this.chuckleNow(false); }
    // wave-clear bonus
    if (this.wave >= 0 && this.cleared < this.wave && this.queue.length === 0 && this.enemies.length === 0) {
      this.cleared = this.wave;
      if (this.wave < this.def.waves.length - 1) {
        const bonus = 15 + this.wave * 5;
        this.gold += bonus; this.addText(W / 2, 260, `Wave cleared! +${bonus} gold`, C.gold, 20);
        sfx.coin(); if (Math.random() < 0.6) this.chuckleNow(false);
      }
    }
    // win
    if (this.wave === this.def.waves.length - 1 && this.queue.length === 0 && this.enemies.length === 0 && !this.over) this.finish('win');
  }
  chuckleNow(big: boolean) {
    const ts = this.towers.filter(t => t.kind !== 'wall' && t.kind !== 'den');
    if (!ts.length) return;
    const t = pick(ts);
    this.bubble(big ? pick(['HEHEHEHE!', 'kekekeke!', 'hehe, bonk!']) : pick(BARKS.goblin), null, t.x + CREW[t.kind].x, t.y + CREW[t.kind].y - 40, 0, true, 1.3);
    t.anim = 0.3;
    sfx.chuckle(0.95 + Math.random() * 0.2);
  }

  // ================================================================ input
  hover(x: number, y: number) {
    if (this.touchMode) return;
    if (y < MAP_Y || y >= BAR_Y) { this.hoverTile = null; if (this.build) this.ghost = null; return; }
    const t = this.tileOf(x, y);
    this.hoverTile = t;
    if (this.build && (!this.ghost || this.ghost.tx !== t.x || this.ghost.ty !== t.y)) {
      const c = this.checkBuild(t.x, t.y, this.build);
      this.ghost = { tx: t.x, ty: t.y, ok: c.ok, why: c.why };
    }
  }
  tap(x: number, y: number, touch: boolean) {
    this.touchMode = touch;
    if (this.over || this.paused) return;
    if (this.intro) { this.intro = false; return; }
    if (y < MAP_Y || y >= BAR_Y) return;
    const t = this.tileOf(x, y);
    if (this.build) {
      const kind = this.build;
      const existing = this.towers.find(o => o.tx === t.x && o.ty === t.y);
      if (existing) { this.build = null; this.ghost = null; this.sel = existing; sfx.click(); return; }
      if (touch) {
        if (this.ghost && this.ghost.tx === t.x && this.ghost.ty === t.y && this.ghost.ok) {
          if (this.place(t.x, t.y, kind)) { this.ghost = null; if (this.gold < TOWERS[kind].levels[0].cost) this.build = null; }
        } else {
          const c = this.checkBuild(t.x, t.y, kind);
          this.ghost = { tx: t.x, ty: t.y, ok: c.ok, why: c.why };
          if (!c.ok && c.why) { this.flashToast(c.why); sfx.error(); }
        }
      } else {
        if (this.place(t.x, t.y, kind)) {
          this.ghost = null; this.hover(x, y);
          if (this.gold < TOWERS[kind].levels[0].cost) { this.build = null; this.ghost = null; }
        }
      }
      return;
    }
    const tw = this.towers.find(o => o.tx === t.x && o.ty === t.y);
    if (tw) { this.sel = this.sel === tw ? null : tw; sfx.click(); return; }
    if (this.sel) { this.sel = null; return; }
    if (this.grid.walk(t.x, t.y)) this.heroMove(x, y);
  }
  allowed(k: TowerKind) { return this.def.towers.includes(k); }
  unlockLevel(k: TowerKind) { return LEVELS.findIndex(L => L.towers.includes(k)) + 1; }
  selectBuild(k: TowerKind) {
    if (this.over) return;
    if (!this.allowed(k)) { this.flashToast(`${TOWERS[k].name} unlocks in level ${this.unlockLevel(k)}`); sfx.error(); return; }
    this.intro = false;
    this.sel = null;
    if (this.build === k) { this.build = null; this.ghost = null; return; }
    if (this.gold < TOWERS[k].levels[0].cost) { this.flashToast(`${TOWERS[k].name} costs ${TOWERS[k].levels[0].cost}. Need ${TOWERS[k].levels[0].cost - this.gold} more gold`); sfx.error(); return; }
    this.build = k; this.ghost = null;
    if (this.hoverTile && !this.touchMode) this.hover(this.hoverTile.x * TILE + 1, MAP_Y + this.hoverTile.y * TILE + 1);
  }
  cancel() {
    if (this.build || this.sel) { this.build = null; this.sel = null; this.ghost = null; return true; }
    return false;
  }
  key(k: string, repeat = false) {
    if (this.over) return;
    if (this.intro) { this.intro = false; return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); return; }
    if (repeat && k !== ' ') return;
    const i = '123456'.indexOf(k);
    if (i >= 0) { this.selectBuild(TOWER_ORDER[i]); return; }
    if (k === ' ') this.swing();
    else if (k === 'enter' || k === 'n') this.startWave();
    else if (k === 'q' || k === 'e') this.stomp();
    else if (k === 'f') this.speed = this.speed === 1 ? 2 : 1;
    else if (k === 'u' && this.sel) this.upgrade(this.sel);
    else if (k === 'x' && this.sel) this.sell(this.sel);
    else if (k === 'r') { if (this.sel) this.repair(this.sel); else this.repairAll(); }
    else if (k === 'escape') { if (!this.cancel()) this.paused = !this.paused; }
    else if (k === 'p') this.paused = !this.paused;
  }
  keyUp(k: string) { this.keys.delete(k); }

  // ================================================================ rendering
  render(ctx: CanvasRenderingContext2D) {
    const ui = this.app.ui;
    ctx.save();
    if (this.shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * this.shake), Math.round((Math.random() - 0.5) * this.shake));
    ctx.drawImage(this.bg, 0, MAP_Y);
    this.drawAnimatedTiles(ctx);
    if (this.build) this.drawGrid(ctx);
    // shaman bogs on ground
    for (const t of this.towers) if (t.kind === 'shaman') {
      const r = this.rangeOf('shaman', t.lvl, t.x, t.y - 13);
      ctx.fillStyle = 'rgba(60,90,30,0.18)'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 10, r, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = this.time * 0.6 + i * 1.05, rr = r * (0.35 + 0.5 * ((i * 37) % 10) / 10);
        ctx.fillStyle = 'rgba(110,150,50,0.35)'; ctx.fillRect(Math.round(t.x + Math.cos(a) * rr), Math.round(t.y - 10 + Math.sin(a) * rr * 0.9), 4, 2);
      }
    }
    // range circles
    if (this.sel && this.sel.kind !== 'wall') this.drawRange(ctx, this.sel.x, this.sel.y - 13, this.rangeOf(this.sel.kind, this.sel.lvl, this.sel.x, this.sel.y - 13), true);
    if (this.build && this.ghost) {
      const g = this.ghost; const gx = tileCx(g.tx), gy = MAP_Y + g.ty * TILE + TILE - 3;
      if (this.build !== 'wall') this.drawRange(ctx, gx, gy - 13, this.rangeOf(this.build, 0, gx, gy - 13), g.ok);
      ctx.fillStyle = g.ok ? 'rgba(120,255,120,0.25)' : 'rgba(255,80,60,0.3)';
      ctx.fillRect(g.tx * TILE, MAP_Y + g.ty * TILE, TILE, TILE);
      drawSpr(ctx, ART.towers[this.build][0], gx, gy, { alpha: 0.6 });
      if (this.touchMode && g.ok) txt(ctx, 'Tap again to build', gx, MAP_Y + g.ty * TILE - 22, 12, '#ffffff', 'center');
    }
    // hero rally flag
    const h = this.hero;
    if (h.alive && (Math.abs(h.rx - h.x) > 4 || Math.abs(h.ry - h.y) > 4)) {
      ctx.fillStyle = C.woodD; ctx.fillRect(Math.round(h.rx), Math.round(h.ry) - 16, 2, 16);
      ctx.fillStyle = C.red; ctx.fillRect(Math.round(h.rx) + 2, Math.round(h.ry) - 16, 8, 6);
    }
    // y-sorted entities
    type D = { y: number; f: () => void };
    const list: D[] = [];
    list.push({ y: this.camp.y + 10, f: () => this.drawCamp(ctx) });
    for (const t of this.towers) list.push({ y: t.y, f: () => this.drawTower(ctx, t) });
    for (const e of this.enemies) list.push({ y: e.y, f: () => this.drawEnemy(ctx, e) });
    for (const m of this.minions) list.push({ y: m.y, f: () => this.drawMinion(ctx, m) });
    if (h.alive) list.push({ y: h.y, f: () => this.drawHero(ctx) });
    for (const b of this.boats) list.push({ y: b.y - 40, f: () => drawSpr(ctx, ART.longboat, b.x, b.y + Math.sin(this.time * 3) * 1.5) });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.f();
    // projectiles
    for (const p of this.projs) {
      if (p.kind === 'spear') drawSpr(ctx, ART.spear, p.x, p.y, { rot: p.ang });
      else {
        const k = Math.min(1, p.t / p.dur);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(p.sx + (p.ex - p.sx) * k, p.sy + (p.ey - p.sy) * k + 10, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
        drawSpr(ctx, p.kind === 'pot' ? ART.pot : ART.rock, p.x, p.y, { rot: p.ang });
        if (p.kind === 'pot' && Math.random() < 0.5) this.parts.push({ x: p.x, y: p.y - 6, vx: 0, vy: -10, life: 0.3, max: 0.3, color: pick([C.fire, C.fireY]), size: 2, grav: 0 });
      }
    }
    // corpses
    for (const c of this.corpses) drawSpr(ctx, c.spr, c.x, c.y, { rot: c.rot, flip: c.flip, alpha: Math.min(1, c.life * 2) });
    // zaps
    for (const z of this.zaps) {
      ctx.strokeStyle = z.life > 0.08 ? '#d8ffb0' : '#8ee05a'; ctx.lineWidth = 2;
      ctx.beginPath(); z.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
      ctx.strokeStyle = 'rgba(160,90,220,0.5)'; ctx.lineWidth = 5; ctx.stroke();
    }
    for (const r of this.rings) {
      ctx.strokeStyle = r.color; ctx.globalAlpha = Math.min(1, r.life * 3); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.7, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life / p.max * 2);
      if (p.kind === 'coin') drawSpr(ctx, ART.coin, p.x, p.y);
      else { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size); }
    }
    ctx.globalAlpha = 1;
    if (this.def.night) this.drawNight(ctx);
    for (const t of this.texts) { ctx.globalAlpha = Math.min(1, t.life * 2); txt(ctx, t.text, t.x, t.y, t.size, t.color, 'center'); }
    ctx.globalAlpha = 1;
    for (const b of this.bubbles) this.drawBubble(ctx, b);
    ctx.restore();

    this.drawTopBar(ctx);
    this.drawBottomBar(ctx);
    // boss bar
    const jarl = this.enemies.find(e => e.kind === 'jarl');
    if (jarl) {
      const bw = 300, bx = W / 2 - bw / 2, by = MAP_Y + 8;
      panel(ctx, bx - 6, by - 4, bw + 12, 26, '#3a2218');
      ctx.fillStyle = '#1a0e0a'; ctx.fillRect(bx, by + 10, bw, 8);
      ctx.fillStyle = jarl.angry ? '#ff4a2a' : '#d83a3a'; ctx.fillRect(bx, by + 10, bw * Math.max(0, jarl.hp / jarl.maxHp), 8);
      ctx.fillStyle = '#ffffff55'; ctx.fillRect(bx + bw / 2, by + 9, 2, 10);
      txt(ctx, jarl.angry ? 'JARL BJORNBELLY (very grumpy)' : 'JARL BJORNBELLY', W / 2, by + 3, 12, '#fff3a8', 'center');
    }
    if (this.banner) {
      const a = Math.min(1, this.banner.t * 2, (2.2 - this.banner.t) * 4);
      ctx.globalAlpha = a;
      txt(ctx, this.banner.text, W / 2, 200, 48, '#fff3a8', 'center', C.out, 700);
      txt(ctx, this.banner.sub, W / 2, 240, 18, '#ffffff', 'center');
      ctx.globalAlpha = 1;
    }
    if (this.toast) {
      ctx.globalAlpha = Math.min(1, this.toast.t * 3);
      txt(ctx, this.toast.text, W / 2, BAR_Y - 20, 16, '#ffb0a0', 'center');
      ctx.globalAlpha = 1;
    }
    if (this.wave < 0 && !this.intro && !this.build && !this.sel && this.towers.length === 0) {
      const a = 0.6 + Math.sin(this.time * 20) * 0.4;
      ctx.globalAlpha = a; txt(ctx, 'Pick a tower below and build some defenses!', W / 2, BAR_Y - 20, 16, '#fff3a8', 'center'); ctx.globalAlpha = 1;
    } else if (this.wave < 0 && !this.intro && this.towers.length > 0 && !this.build && !this.sel) {
      const a = 0.6 + Math.sin(this.time * 20) * 0.4;
      ctx.globalAlpha = a; txt(ctx, 'Ready? Press START (or Enter) to begin the raid! →', W - 280, BAR_Y - 20, 16, '#fff3a8', 'center'); ctx.globalAlpha = 1;
    }
    if (this.waitingForGong() && !this.build && !this.sel && !this.toast) {
      const a = 0.6 + Math.sin(this.time * 6) * 0.4;
      ctx.globalAlpha = a; txt(ctx, 'Wave cleared! Build and upgrade, then press NEXT WAVE when ready →', W - 380, BAR_Y - 20, 15, '#fff3a8', 'center'); ctx.globalAlpha = 1;
    }
    if (this.intro) this.drawIntro(ctx, ui);
    else if (this.paused) this.drawPause(ctx, ui);
    else if (this.over && this.overT > 0.8) this.drawOver(ctx, ui);
  }

  drawRange(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ok: boolean) {
    ctx.fillStyle = ok ? 'rgba(255,255,220,0.10)' : 'rgba(255,80,60,0.10)';
    ctx.strokeStyle = ok ? 'rgba(255,255,220,0.55)' : 'rgba(255,100,80,0.6)';
    ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  }
  drawGrid(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
      if (!this.grid.buildable(tx, ty)) continue;
      const x = tx * TILE, y = MAP_Y + ty * TILE;
      ctx.fillRect(x + 1, y + 1, TILE - 2, 1); ctx.fillRect(x + 1, y + 1, 1, TILE - 2);
      ctx.fillRect(x + 1, y + TILE - 2, TILE - 2, 1); ctx.fillRect(x + TILE - 2, y + 1, 1, TILE - 2);
    }
  }
  drawAnimatedTiles(ctx: CanvasRenderingContext2D) {
    const g = this.grid;
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
      const k = g.kind(tx, ty);
      const x = tx * TILE, y = MAP_Y + ty * TILE;
      if (k === K.WATER) {
        const h = (tx * 7 + ty * 13) % 10;
        const o = Math.floor((this.time * 8 + h * 3) % 24);
        ctx.fillStyle = this.def.night ? 'rgba(140,170,220,0.25)' : 'rgba(200,235,255,0.35)';
        ctx.fillRect(x + o, y + 8 + (h % 3) * 6, 8, 2);
        ctx.fillRect(x + ((o + 13) % 24), y + 20 + (h % 2) * 4, 6, 2);
      } else if (k === K.FIRE) {
        drawSpr(ctx, ART.campfire, x + 16, y + 26);
        for (let i = 0; i < 5; i++) {
          const fx = x + 10 + ((i * 5 + Math.floor(this.time * 20 + i * 3)) % 12);
          const fh = 6 + ((Math.floor(this.time * 15) + i * 7) % 8);
          ctx.fillStyle = i % 2 ? C.fire : C.fireY; ctx.fillRect(fx, y + 22 - fh, 3, fh);
        }
        if (Math.random() < 0.08) this.parts.push({ x: x + 16, y: y + 10, vx: (Math.random() - 0.5) * 10, vy: -30, life: 0.8, max: 0.8, color: C.fireY, size: 2, grav: 0 });
      } else if (k === K.SPAWN) {
        const sp = g.spawns.find(s => s.tiles.some(t => t.x === tx && t.y === ty));
        if (sp) {
          const gr = ctx.createLinearGradient(x + (sp.dx < 0 ? 0 : sp.dx > 0 ? TILE : 0), y + (sp.dy < 0 ? 0 : sp.dy > 0 ? TILE : 0), x + (sp.dx < 0 ? TILE : 0), y + (sp.dy < 0 ? TILE : 0));
          gr.addColorStop(0, 'rgba(20,20,30,0.75)'); gr.addColorStop(1, 'rgba(20,20,30,0)');
          ctx.fillStyle = gr; ctx.fillRect(x, y, TILE, TILE);
        }
      }
    }
  }
  drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, rx * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  drawCamp(ctx: CanvasRenderingContext2D) {
    const cx = this.camp.x, cy = this.camp.y;
    const sh = this.camp.shake > 0 ? (Math.random() - 0.5) * 4 : 0;
    drawSpr(ctx, ART.hut, cx + 6, cy + 6);
    const frac = this.shinies / START_SHINIES;
    const size = this.shinies <= 0 ? 0 : Math.max(1, Math.ceil(frac * 4));
    drawSpr(ctx, ART.piles[size], cx - 8 + sh, cy + 22);
    if (Math.random() < 0.04 * size) this.parts.push({ x: cx - 8 + (Math.random() - 0.5) * size * 10, y: cy + 14 - Math.random() * size * 4, vx: 0, vy: 0, life: 0.3, max: 0.3, color: '#ffffff', size: 2, grav: 0 });
    // two little villagers dancing by the pile
    for (let i = 0; i < 2; i++) {
      const bob = Math.abs(Math.sin(this.time * 6 + i * 1.7)) * 3;
      const gx = cx - 34 + i * 50, gy = cy + 26;
      this.drawShadow(ctx, gx, gy, 6);
      drawSpr(ctx, ART.goblin, gx, gy - bob, { flip: i === 1, sx: 0.85, sy: 0.85 });
    }
  }
  drawTower(ctx: CanvasRenderingContext2D, t: Tower) {
    const pop = t.built > 0 ? 1 + t.built * 0.6 : 1;
    this.drawShadow(ctx, t.x, t.y, 13);
    const jx = t.hurt > 0 ? (Math.random() - 0.5) * 3 : 0;
    drawSpr(ctx, ART.towers[t.kind][t.lvl], t.x + jx, t.y, { sx: pop, sy: 2 - pop, flash: t.hurt > 0.06 });
    // level pips + health
    for (let i = 0; i <= t.lvl; i++) { ctx.fillStyle = C.out; ctx.fillRect(t.x - 9 + i * 7, t.y + 1, 6, 5); ctx.fillStyle = C.gold; ctx.fillRect(t.x - 8 + i * 7, t.y + 2, 4, 3); }
    if (t.hp < t.maxHp) {
      const f = Math.max(0, t.hp / t.maxHp), bw = 22, bx = Math.round(t.x - bw / 2), by = Math.round(t.y + 8);
      ctx.fillStyle = C.out; ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = f > 0.6 ? '#9be05a' : f > 0.3 ? '#f0c040' : '#ff5a3a'; ctx.fillRect(bx, by, Math.ceil(bw * f), 3);
    }
    if (this.sel === t) { ctx.strokeStyle = '#fff3a8'; ctx.lineWidth = 2; ctx.strokeRect(t.tx * TILE + 1, MAP_Y + t.ty * TILE + 1, TILE - 2, TILE - 2); }
    if (t.kind === 'wall') return;
    if (t.kind === 'den') {
      const gx = t.x, gy = t.y - 18;
      ctx.globalCompositeOperation = 'lighter';
      const a = 0.3 + 0.15 * Math.sin(this.time * 2.5 + t.tx);
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 18);
      g.addColorStop(0, `rgba(127,231,255,${a})`); g.addColorStop(1, 'rgba(127,231,255,0)');
      ctx.fillStyle = g; ctx.fillRect(gx - 18, gy - 18, 36, 36);
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    const c = CREW[t.kind];
    const throwing = t.anim > 0;
    const bob = throwing ? -2 : Math.round(Math.sin(this.time * 3 + t.tx) * 0.8);
    const spr = t.kind === 'shaman' ? (throwing ? ART.shamanCast : ART.shaman) : (throwing ? ART.goblinThrow : ART.goblin);
    drawSpr(ctx, spr, t.x + c.x, t.y + c.y + bob, { flip: t.face < 0 });
    if (t.kind === 'rock' && !throwing) drawSpr(ctx, ART.rock, t.x + c.x + t.face * 6, t.y + c.y - 18);
    if (t.kind === 'spear' && !throwing) drawSpr(ctx, ART.spear, t.x + c.x + t.face * 6, t.y + c.y - 14, { rot: -Math.PI / 2.4 * t.face, flip: t.face < 0 });
  }
  drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy) {
    const hopZ = e.hop > 0 ? Math.sin((0.45 - e.hop) / 0.45 * Math.PI) * 20 : 0;
    this.drawShadow(ctx, e.x, e.y, e.kind === 'jarl' ? 22 : 9);
    const flash = e.flash > 0;
    if (e.kind === 'jarl' && e.carried) { this.drawCarriedJarl(ctx, e, flash); return; }
    const frame = e.moving ? 1 + (Math.floor(e.walkT) % 2) : 0;
    const bob = e.moving ? -Math.abs(Math.sin(e.walkT * Math.PI)) * 1.5 : 0;
    const spr = e.frames[frame];
    const red = (e.kind === 'berserker' && e.hp < e.maxHp * 0.5) || e.angry;
    if (e.stun > 0) {
      drawSpr(ctx, spr, e.x, e.y - 4, { rot: -e.dir * Math.PI / 2 * 0.85, flip: e.dir < 0, flash, red });
      for (let i = 0; i < 3; i++) {
        const a = this.time * 6 + i * 2.1;
        ctx.fillStyle = C.fireY; ctx.fillRect(Math.round(e.x + Math.cos(a) * 9), Math.round(e.y - 22 + Math.sin(a) * 3), 3, 3);
      }
    } else {
      if (e.kind === 'jarl') {
        const a = this.jarlPose(e);
        drawSpr(ctx, spr, e.x + a.lunge, e.y + bob, { flip: e.dir < 0, flash, red, rot: a.lean });
        this.drawJarlAxe(ctx, e, e.x + a.lunge + e.dir * 20 + a.ox, e.y + bob - 24 + a.oy, a.axe);
      } else {
      const lean = e.swing > 0 ? e.dir * 0.2 : 0;
      drawSpr(ctx, spr, e.x, e.y + bob - hopZ, { flip: e.dir < 0, flash, red, rot: lean });
      }
      if (e.kind === 'raider' || e.kind === 'berserker') {
        const ax = e.x + e.dir * 10, ay = e.y + bob - hopZ - 10;
        const rot = e.swing > 0 ? e.dir * (1.6 - e.swing * 6) : e.dir * 0.3;
        drawSpr(ctx, ART.axe, ax, ay, { rot, flip: e.dir < 0 });
      }
    }
    if (e.slowF < 1) { ctx.fillStyle = 'rgba(90,130,40,0.8)'; ctx.fillRect(Math.round(e.x - 7), Math.round(e.y - 1), 14, 2); }
    if (e.hp < e.maxHp && e.kind !== 'jarl') {
      const bw = 18, bx = Math.round(e.x - bw / 2), by = Math.round(e.y - 46 - hopZ);
      ctx.fillStyle = C.out; ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = '#4a1a1a'; ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = e.armor > 1 ? '#c8d0d8' : '#e04a3a'; ctx.fillRect(bx, by, Math.ceil(bw * Math.max(0, e.hp / e.maxHp)), 3);
    }
  }
  drawCarriedJarl(ctx: CanvasRenderingContext2D, e: Enemy, flash: boolean) {
    const fr = ART.raider[0];
    const off = [[-16, -4], [16, -4], [-12, 3], [12, 3]];
    const step = Math.floor(e.walkT) % 2;
    const bobAll = e.moving ? Math.abs(Math.sin(e.walkT * Math.PI)) * 2 : 0;
    for (let i = 0; i < 2; i++) drawSpr(ctx, fr[e.moving ? 1 + ((step + i) % 2) : 0], e.x + off[i][0], e.y + off[i][1], { flip: e.dir < 0, flash });
    const a = this.jarlPose(e);
    drawSpr(ctx, ART.jarlShield, e.x, e.y - 34 + bobAll, { flash });
    drawSpr(ctx, ART.jarlSit, e.x + a.lunge * 0.5, e.y - 30 + bobAll, { flip: e.dir < 0, flash, rot: a.lean });
    this.drawJarlAxe(ctx, e, e.x + a.lunge * 0.5 - e.dir * 12 + a.ox * 0.6, e.y - 52 + bobAll + a.oy * 0.6, a.axe);
    for (let i = 2; i < 4; i++) drawSpr(ctx, fr[e.moving ? 1 + ((step + i) % 2) : 0], e.x + off[i][0], e.y + off[i][1], { flip: e.dir < 0, flash });
  }
  drawMinion(ctx: CanvasRenderingContext2D, m: Minion) {
    const pop = m.hop > 0 ? 1 - m.hop / 0.4 : 1;
    this.drawShadow(ctx, m.x, m.y, 7 * pop);
    const fr = m.swing > 0 ? 3 : m.moving ? 1 + (Math.floor(m.walkT) % 2) : 0;
    const bob = m.moving ? -Math.abs(Math.sin(m.walkT * Math.PI)) * 1.5 : 0;
    const lunge = m.swing > 0 ? m.dir * 4 : 0;
    drawSpr(ctx, ART.stumpling[fr], m.x + lunge, m.y + bob + (1 - pop) * 10, { flip: m.dir < 0, flash: m.flash > 0, sy: pop, sx: 0.8 + 0.2 * pop });
    // eye glow
    const gx = m.x + lunge + m.dir * 3, gy = m.y + bob - 17;
    ctx.globalCompositeOperation = 'lighter';
    const a = 0.25 + 0.12 * Math.sin(this.time * 4 + m.x);
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 9);
    g.addColorStop(0, `rgba(127,231,255,${a})`); g.addColorStop(1, 'rgba(127,231,255,0)');
    ctx.fillStyle = g; ctx.fillRect(gx - 9, gy - 9, 18, 18);
    ctx.globalCompositeOperation = 'source-over';
    if (m.hp < m.maxHp) {
      const bw = 12, bx = Math.round(m.x - bw / 2), by = Math.round(m.y - 36);
      ctx.fillStyle = C.out; ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      ctx.fillStyle = '#1a3040'; ctx.fillRect(bx, by, bw, 2);
      ctx.fillStyle = C.glow; ctx.fillRect(bx, by, Math.ceil(bw * Math.max(0, m.hp / m.maxHp)), 2);
    }
  }
  /** Jarl attack pose: axe angle, body lean and forward lunge for the wind-up and slam. */
  jarlPose(e: Enemy) {
    const d = e.dir;
    if (e.wind > 0) { // raising the axe overhead, leaning back
      const p = Math.min(1, (1 - e.wind / JARL_WINDUP) * 1.6);
      return { axe: -d * (0.2 + 1.5 * p), lean: -d * 0.14 * p, lunge: -d * 3 * p, slam: 0, ox: -d * 18 * p, oy: -12 * p };
    }
    if (e.swing > 0) { // fast slam down, then hold the follow-through
      const q = 1 - e.swing / JARL_SLAM, k = Math.min(1, q * 4);
      return { axe: d * (-1.7 + 3.6 * k), lean: d * 0.2 * (1 - q), lunge: d * 7 * (1 - q), slam: 1 - q, ox: d * 6 * k - d * 18 * (1 - k), oy: -12 * (1 - k) + 6 * k };
    }
    return { axe: d * 0.3, lean: 0, lunge: 0, slam: 0, ox: 0, oy: 0 };
  }
  drawJarlAxe(ctx: CanvasRenderingContext2D, e: Enemy, x: number, y: number, rot: number) {
    // motion trail on the slam
    if (e.swing > JARL_SLAM * 0.5) {
      ctx.strokeStyle = 'rgba(255,255,240,0.7)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 26, e.dir > 0 ? -Math.PI * 0.75 : -Math.PI * 0.25, e.dir > 0 ? Math.PI * 0.15 : Math.PI * 1.15, e.dir < 0); ctx.stroke();
    }
    drawSpr(ctx, ART.axe, x, y, { rot, flip: e.dir < 0, sx: 2, sy: 2 });
    if (e.wind > 0 && e.wind < 0.2) { // glint on the blade just before the slam
      const bx = x + Math.sin(rot) * 18 * (e.dir < 0 ? -1 : 1) * (e.dir < 0 ? -1 : 1), by = y - Math.cos(rot) * 18;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 4, 2, 8); ctx.fillRect(Math.round(bx) - 4, Math.round(by) - 1, 8, 2);
    }
  }
  drawHero(ctx: CanvasRenderingContext2D) {
    const h = this.hero;
    this.drawShadow(ctx, h.x, h.y, 11);
    const frame = h.moving ? 1 + (Math.floor(h.walkT) % 2) : 0;
    const bob = h.moving ? -Math.abs(Math.sin(h.walkT * Math.PI)) * 2 : Math.sin(this.time * 2) * 0.5;
    drawSpr(ctx, ART.chief[frame], h.x, h.y + bob, { flip: h.dir < 0, flash: h.flash > 0 });
    const rot = h.swing > 0 ? h.dir * (1.8 - h.swing * 8) : h.dir * 0.4;
    drawSpr(ctx, ART.club, h.x + h.dir * 12, h.y + bob - 10, { rot, flip: h.dir < 0 });
    // hp bar
    const bw = 24, bx = Math.round(h.x - bw / 2), by = Math.round(h.y - 54);
    ctx.fillStyle = C.out; ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
    ctx.fillStyle = '#1a3a1a'; ctx.fillRect(bx, by, bw, 3);
    ctx.fillStyle = '#7cff5a'; ctx.fillRect(bx, by, Math.ceil(bw * h.hp / h.maxHp), 3);
    txt(ctx, String(h.lvl), bx - 6, by + 1, 10, C.gold, 'center');
  }
  drawNight(ctx: CanvasRenderingContext2D) {
    const d = this.dark!; const x = d.getContext('2d')!;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, d.width, d.height);
    x.fillStyle = 'rgba(8,12,34,0.62)'; x.fillRect(0, 0, d.width, d.height);
    x.globalCompositeOperation = 'destination-out';
    const hole = (cx: number, cy: number, r: number, a = 1) => {
      const g = x.createRadialGradient(cx, cy - MAP_Y, 0, cx, cy - MAP_Y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy - MAP_Y, r, 0, Math.PI * 2); x.fill();
    };
    for (const f of this.grid.fires) hole(tileCx(f.x), tileCy(f.y), 120 + Math.sin(this.time * 9 + f.x) * 4);
    for (const t of this.towers) if (t.kind !== 'wall') hole(t.x, t.y - 14, 34, 0.7);
    if (this.hero.alive) hole(this.hero.x, this.hero.y - 10, 50, 0.8);
    hole(this.camp.x, this.camp.y, 90, 0.9);
    for (const l of this.lights) hole(l.x, l.y, l.r, Math.min(1, l.life * 3));
    for (const e of this.enemies) hole(e.x, e.y - 10, 16, 0.35);
    ctx.drawImage(d, 0, MAP_Y);
    // warm glow on fires
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.grid.fires) {
      const g = ctx.createRadialGradient(tileCx(f.x), tileCy(f.y), 0, tileCx(f.x), tileCy(f.y), 70);
      g.addColorStop(0, 'rgba(255,140,40,0.22)'); g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = g; ctx.fillRect(tileCx(f.x) - 70, tileCy(f.y) - 70, 140, 140);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  drawBubble(ctx: CanvasRenderingContext2D, b: Bubble) {
    ctx.font = `${fs(12)}px ${FONT}`;
    const w = Math.ceil(ctx.measureText(b.text).width) + 12, h = 18;
    let x = Math.round(b.x - w / 2), y = Math.round(b.y + b.oy - h);
    x = Math.max(4, Math.min(W - w - 4, x)); y = Math.max(MAP_Y + 2, y);
    const a = Math.min(1, b.life * 4);
    ctx.globalAlpha = a;
    const bgc = b.goblin ? '#e8ffd0' : '#fffaf0';
    ctx.fillStyle = C.out; ctx.fillRect(x - 2, y, w + 4, h); ctx.fillRect(x, y - 2, w, h + 4);
    ctx.fillStyle = bgc; ctx.fillRect(x, y, w, h);
    const tx = Math.max(x + 4, Math.min(x + w - 10, Math.round(b.x - 3)));
    ctx.fillStyle = C.out; ctx.fillRect(tx - 1, y + h, 8, 4); ctx.fillRect(tx, y + h + 3, 5, 3);
    ctx.fillStyle = bgc; ctx.fillRect(tx, y + h - 1, 6, 3); ctx.fillRect(tx + 1, y + h + 2, 3, 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = b.goblin ? '#2a5a1a' : '#3a1a10';
    ctx.fillText(b.text, x + w / 2, y + h / 2 + 1);
    ctx.globalAlpha = 1;
  }

  // ================================================================ HUD
  drawTopBar(ctx: CanvasRenderingContext2D) {
    const ui = this.app.ui;
    ctx.fillStyle = '#2a1c14'; ctx.fillRect(0, 0, W, MAP_Y);
    ctx.fillStyle = '#4a3222'; ctx.fillRect(0, MAP_Y - 3, W, 1);
    ctx.fillStyle = '#120a06'; ctx.fillRect(0, MAP_Y - 2, W, 2);
    txt(ctx, `${this.level + 1}. ${this.def.name}`, 10, 14, 16, '#e8d8b8');
    const wv = Math.max(0, this.wave + 1);
    txt(ctx, `Wave ${wv}/${this.def.waves.length}`, 330, 14, 16, '#fff6e0', 'center');
    drawSpr(ctx, ART.coin, 478, 14, { sx: 1.6, sy: 1.6 });
    txt(ctx, String(this.gold), 492, 14, 18, C.gold);
    drawSpr(ctx, ART.gem, 580, 14, { sx: 1.4, sy: 1.4 });
    txt(ctx, `${this.shinies}`, 594, 14, 18, this.shinies <= 5 ? '#ff7060' : '#9fe0ff');
    if (this.waitingForGong()) txt(ctx, 'Build up, then hit NEXT WAVE', 740, 14, 14, '#fff3a8', 'center');
    // mute + pause
    const mx = W - 70;
    panel(ctx, mx, 2, 30, 24, vol.musicOn() ? '#5e4028' : '#3e342c'); txt(ctx, '♪', mx + 15, 14, 16, vol.musicOn() ? '#fff6e0' : '#8a8078', 'center');
    if (!vol.musicOn()) { ctx.strokeStyle = '#ff7060'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mx + 6, 22); ctx.lineTo(mx + 24, 6); ctx.stroke(); }
    ui.area(mx, 0, 32, MAP_Y, () => vol.setMusicOn(!vol.musicOn()));
    panel(ctx, W - 36, 2, 30, 24, '#5e4028');
    ctx.fillStyle = '#fff6e0'; ctx.fillRect(W - 26, 8, 3, 12); ctx.fillRect(W - 19, 8, 3, 12);
    ui.area(W - 38, 0, 38, MAP_Y, () => { if (!this.over) { this.intro = false; this.paused = !this.paused; } });
  }
  drawBottomBar(ctx: CanvasRenderingContext2D) {
    const ui = this.app.ui;
    ctx.fillStyle = '#2a1c14'; ctx.fillRect(0, BAR_Y, W, BAR_H);
    ctx.fillStyle = '#120a06'; ctx.fillRect(0, BAR_Y, W, 2);
    ctx.fillStyle = '#4a3222'; ctx.fillRect(0, BAR_Y + 2, W, 1);
    const y = BAR_Y + 5, bh = BAR_H - 9;
    if (this.sel && !this.over) this.drawSelPanel(ctx, y, bh);
    else {
      TOWER_ORDER.forEach((k, i) => {
        const x = 6 + i * 63, w = 60;
        const def = TOWERS[k], cost = def.levels[0].cost;
        const afford = this.gold >= cost;
        const active = this.build === k;
        if (!this.allowed(k)) {
          panel(ctx, x, y, w, bh, '#2e241c', '#1a100a', '#3e342c');
          ctx.globalAlpha = 0.25; drawSpr(ctx, ART.towers[k][0], x + 22, y + bh - 2, { sx: 0.75, sy: 0.75 }); ctx.globalAlpha = 1;
          // padlock
          ctx.fillStyle = '#8a8078'; ctx.fillRect(x + 38, y + 14, 14, 11); ctx.fillStyle = '#2e241c'; ctx.fillRect(x + 44, y + 18, 2, 4);
          ctx.strokeStyle = '#8a8078'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 45, y + 14, 4, Math.PI, 0); ctx.stroke();
          txt(ctx, `Lvl ${this.unlockLevel(k)}`, x + w - 8, y + bh - 12, 12, '#8a8078', 'right');
          ui.area(x, y, w, bh, () => this.selectBuild(k));
          return;
        }
        panel(ctx, x, y, w, bh, active ? '#3f7a2a' : ui.over(x, y, w, bh) ? '#75502f' : '#5e4028', '#21140c', active ? '#6fae3a' : '#916442');
        ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, w - 6, bh - 6); ctx.clip();
        ctx.globalAlpha = afford ? 1 : 0.45;
        drawSpr(ctx, ART.towers[k][0], x + 22, y + bh - 2, { sx: 0.75, sy: 0.75 });
        if (k !== 'wall' && k !== 'den') drawSpr(ctx, k === 'shaman' ? ART.shaman : ART.goblin, x + 22 + CREW[k].x * 0.75, y + bh - 2 + CREW[k].y * 0.75, { sx: 0.75, sy: 0.75 });
        if (k === 'den') drawSpr(ctx, ART.stumpling[0], x + 40, y + bh - 4, { sx: 0.7, sy: 0.7 });
        ctx.restore(); ctx.globalAlpha = 1;
        txt(ctx, String(cost), x + w - 8, y + bh - 12, 15, afford ? C.gold : '#ff8a70', 'right');
        txt(ctx, String(i + 1), x + w - 9, y + 10, 10, '#c8b090', 'right');
        ui.area(x, y, w, bh, () => this.selectBuild(k));
      });
      // info text
      const k = this.build;
      const ix = 388;
      if (k) {
        const d = TOWERS[k], L = d.levels[0];
        txt(ctx, d.name, ix, y + 10, 15, '#fff3a8');
        const lines = wrap(ctx, d.blurb, 236, 12);
        lines.slice(0, 2).forEach((l, i) => txt(ctx, l, ix, y + 27 + i * 13, 12, '#e8d8b8', 'left', null));
        if (L.dmg && k !== 'den') txt(ctx, `DMG ${L.dmg}  RNG ${L.range}`, ix + 160, y + 10, 11, '#c8b090');
      } else {
        const dmg = this.damagedTowers().length;
        if (dmg) {
          const c = this.repairAllCost();
          ui.button(ctx, ix, y, 244, bh, `REPAIR ALL  ${c}`, () => this.repairAll(), { color: this.gold >= c ? '#2f6a8a' : '#4e443c', sub: `${dmg} damaged${this.touchMode ? '' : '  ·  R'}`, size: 15 });
        } else {
        txt(ctx, this.touchMode ? 'Tap the map to move the Chief.' : 'Move the Chief: click, or WASD.', ix, y + 14, 12, '#c8b090', 'left', null);
        txt(ctx, this.touchMode ? 'Tap a tower to upgrade or sell it.' : 'Space: swing club   Q: stomp', ix, y + 32, 12, '#c8b090', 'left', null);
        }
      }
    }
    // hero button
    const h = this.hero;
    const hx = 640, hw = 110;
    panel(ctx, hx, y, hw, bh, ui.over(hx, y, hw, bh) && h.alive && h.stompCd <= 0 ? '#75502f' : '#5e4028');
    ctx.save(); ctx.beginPath(); ctx.rect(hx + 3, y + 3, 40, bh - 6); ctx.clip();
    drawSpr(ctx, ART.chief[0], hx + 22, y + bh + 4, { sx: 1.1, sy: 1.1, alpha: h.alive ? 1 : 0.35 });
    ctx.restore();
    if (h.alive) {
      ctx.fillStyle = '#1a3a1a'; ctx.fillRect(hx + 46, y + 8, 36, 5);
      ctx.fillStyle = '#7cff5a'; ctx.fillRect(hx + 46, y + 8, 36 * h.hp / h.maxHp, 5);
      if (h.stompCd > 0) {
        txt(ctx, 'STOMP', hx + 74, y + 26, 13, '#8a8078', 'center');
        ctx.fillStyle = '#21140c'; ctx.fillRect(hx + 46, y + 38, 56, 4);
        ctx.fillStyle = C.gold; ctx.fillRect(hx + 46, y + 38, 56 * (1 - h.stompCd / HERO.stompCd), 4);
      } else {
        const a = 0.7 + Math.sin(this.time * 6) * 0.3;
        ctx.globalAlpha = a; txt(ctx, 'STOMP!', hx + 74, y + 28, 14, '#fff3a8', 'center'); ctx.globalAlpha = 1;
      }
      txt(ctx, `Lv${h.lvl}`, hx + 104, y + 10, 10, C.gold, 'right');
    } else {
      txt(ctx, 'Back in', hx + 74, y + 16, 12, '#c8b090', 'center');
      txt(ctx, `${Math.ceil(h.respawn)}s`, hx + 74, y + 33, 16, '#fff6e0', 'center');
    }
    ui.area(hx, y, hw, bh, () => this.stomp());
    // speed
    ui.button(ctx, 756, y, 56, bh, this.speed === 1 ? '▶' : '▶▶', () => { this.speed = this.speed === 1 ? 2 : 1; }, { size: 16, active: this.speed === 2, sub: this.speed === 1 ? '1x' : '2x' });
    // gong
    const can = this.canGong();
    let label = 'START', sub = 'the raid!';
    if (this.wave >= 0) { label = can ? 'NEXT WAVE' : 'RAIDING...'; sub = !can ? `${this.queue.length} coming` : this.enemies.length ? `early: +${this.earlyBonus()} gold` : `wave ${this.wave + 2} · Enter`; }
    if (this.wave === this.def.waves.length - 1) { label = 'FINAL WAVE'; sub = `${this.enemies.length + this.queue.length} left`; }
    const pulse = (can && this.wave < 0) || this.waitingForGong() ? Math.sin(this.time * 6) > 0 : false;
    ui.button(ctx, 818, y, 136, bh, label, () => { this.intro = false; this.startWave(); }, { enabled: can, sub, color: pulse ? '#8a5a2a' : undefined });
  }
  drawSelPanel(ctx: CanvasRenderingContext2D, y: number, bh: number) {
    const ui = this.app.ui; const t = this.sel!;
    const def = TOWERS[t.kind], L = def.levels[t.lvl];
    panel(ctx, 6, y, 620, bh, '#4a3222');
    ctx.save(); ctx.beginPath(); ctx.rect(9, y + 3, 50, bh - 6); ctx.clip();
    drawSpr(ctx, ART.towers[t.kind][t.lvl], 34, y + bh - 2, { sx: 0.8, sy: 0.8 });
    ctx.restore();
    txt(ctx, `${L.name}`, 66, y + 12, 16, '#fff3a8');
    txt(ctx, `Lv ${t.lvl + 1}/3`, 286, y + 12, 12, '#c8b090', 'right');
    // health bar
    const f = Math.max(0, t.hp / t.maxHp);
    ctx.fillStyle = '#21140c'; ctx.fillRect(66, y + 25, 130, 7);
    ctx.fillStyle = f > 0.6 ? '#9be05a' : f > 0.3 ? '#f0c040' : '#ff5a3a'; ctx.fillRect(66, y + 25, Math.ceil(130 * f), 7);
    txt(ctx, `${Math.ceil(t.hp)}/${t.maxHp}`, 202, y + 28, 11, '#e8d8b8');
    let stats = '';
    if (t.kind === 'wall') stats = L.thorns ? `Thorns: ${L.thorns} dmg per chop` : 'Upgrade for spikes!';
    else if (t.kind === 'den') stats = `${L.minions} Stumplings  HP ${L.minionHp}  DMG ${L.dmg}  regrow ${L.rate}s`;
    if (t.kind !== 'wall' && t.kind !== 'den') {
      stats = `DMG ${L.dmg}  RNG ${L.range}  ${(1 / L.rate).toFixed(1)}/s`;
      if (L.splash) stats += '  SPLASH';
      if (L.slow) stats += `  SLOW ${Math.round(L.slow * 100)}%`;
    }
    txt(ctx, stats, 66, y + 43, 11, '#c8b090', 'left', null);
    const next = def.levels[t.lvl + 1];
    if (next) {
      const ok = this.gold >= next.cost;
      ui.button(ctx, 296, y + 2, 128, bh - 4, `UPGRADE ${next.cost}`, () => this.upgrade(t), { color: ok ? '#3f7a2a' : '#4e443c', sub: ok ? next.name : `need ${next.cost - this.gold} more`, size: 15 });
    } else txt(ctx, 'MAX LEVEL', 360, y + bh / 2, 14, C.gold, 'center');
    const rc = this.repairCost(t);
    if (rc) ui.button(ctx, 428, y + 2, 96, bh - 4, `REPAIR ${rc}`, () => this.repair(t), { color: this.gold >= rc ? '#2f6a8a' : '#4e443c', sub: 'R', size: 14 });
    else txt(ctx, 'Healthy', 476, y + bh / 2, 13, '#9be05a', 'center');
    ui.button(ctx, 528, y + 2, 58, bh - 4, 'SELL', () => this.sell(t), { sub: `+${this.sellValue(t)}`, size: 14 });
    ui.button(ctx, 590, y + 2, 34, bh - 4, '×', () => { this.sel = null; }, { size: 20 });
  }

  // ================================================================ overlays
  dim(ctx: CanvasRenderingContext2D, a = 0.55) { ctx.fillStyle = `rgba(10,6,4,${a})`; ctx.fillRect(0, 0, W, H); }
  drawIntro(ctx: CanvasRenderingContext2D, ui: UI) {
    this.dim(ctx, 0.5);
    const nt = this.def.newTower;
    const w = 560, h = nt ? 320 : 250, x = W / 2 - w / 2, y = nt ? 120 : 150;
    panel(ctx, x, y, w, h, '#4a3222');
    txt(ctx, `Level ${this.level + 1}`, W / 2, y + 26, 16, '#c8b090', 'center');
    txt(ctx, this.def.name, W / 2, y + 56, 34, '#fff3a8', 'center', C.out, 700);
    wrap(ctx, this.def.tip, w - 70, 15).forEach((l, i) => txt(ctx, l, W / 2, y + 100 + i * 20, 15, '#fff6e0', 'center'));
    let yy = y + 170;
    if (nt) {
      panel(ctx, x + 70, yy - 18, w - 140, 62, '#3f6a2a', '#1a2a10', '#6fae3a');
      drawSpr(ctx, ART.towers[nt][0], x + 110, yy + 40, { sx: 0.9, sy: 0.9 });
      if (nt === 'den') drawSpr(ctx, ART.stumpling[0], x + 132, yy + 40, { sx: 0.9, sy: 0.9 });
      else if (nt !== 'wall') drawSpr(ctx, nt === 'shaman' ? ART.shaman : ART.goblin, x + 110 + CREW[nt].x * 0.9, yy + 40 + CREW[nt].y * 0.9, { sx: 0.9, sy: 0.9 });
      txt(ctx, `NEW TOWER: ${TOWERS[nt].name}!`, x + 150, yy - 2, 17, '#fff3a8');
      txt(ctx, TOWERS[nt].blurb, x + 150, yy + 20, 13, '#e8ffd0', 'left', null);
      yy += 70;
    }
    txt(ctx, `${this.def.waves.length} waves  ·  ${this.def.gold} gold to start  ·  protect your ${START_SHINIES} shinies`, W / 2, yy, 13, '#c8b090', 'center');
    const a = 0.6 + Math.sin(this.time * 25) * 0.4;
    ctx.globalAlpha = a; txt(ctx, this.touchMode ? 'Tap to begin' : 'Click to begin', W / 2, y + h - 36, 18, C.gold, 'center'); ctx.globalAlpha = 1;
    drawSpr(ctx, ART.chief[0], x + 40, y + h - 10, { sx: 1.5, sy: 1.5 });
    drawSpr(ctx, ART.raider[1][0], x + w - 40, y + h - 10, { sx: 1.5, sy: 1.5, flip: true });
    ui.area(0, 0, W, H, () => { this.intro = false; });
  }
  drawPause(ctx: CanvasRenderingContext2D, ui: UI) {
    this.dim(ctx);
    const w = 360, h = 340, x = W / 2 - w / 2, y = 120;
    ui.area(0, 0, W, H, () => { });
    panel(ctx, x, y, w, h, '#4a3222');
    txt(ctx, 'Paused', W / 2, y + 32, 30, '#fff3a8', 'center', C.out, 700);
    ui.button(ctx, x + 40, y + 62, w - 80, 40, 'Resume', () => { this.paused = false; });
    ui.button(ctx, x + 40, y + 108, w - 80, 40, 'Restart level', () => this.app.startLevel(this.level));
    ui.button(ctx, x + 40, y + 154, w - 80, 40, 'Level select', () => this.app.toLevels());
    this.volumeRow(ctx, ui, x + 24, y + 214, w - 48, 'Music', vol.musicOn() ? vol.music() : 0, v => vol.setMusic(v), () => vol.setMusicOn(!vol.musicOn()));
    this.volumeRow(ctx, ui, x + 24, y + 270, w - 48, 'Sound effects', vol.sfx(), v => { vol.setSfx(v); sfx.chuckle(); });
  }
  /** Label, then [-] [bar] [+]. Tapping the bar sets the level directly. */
  volumeRow(ctx: CanvasRenderingContext2D, ui: UI, x: number, y: number, w: number, label: string, v: number, set: (v: number) => void, toggle?: () => void) {
    txt(ctx, label, x, y, 14, '#e8d8b8');
    txt(ctx, v > 0 ? `${Math.round(v * 100)}%` : 'off', x + w, y, 14, v > 0 ? C.gold : '#8a8078', 'right');
    const by = y + 12, bh = 36, bx = x + 48, bw = w - 96;
    ui.button(ctx, x, by, 42, bh, '−', () => set(v - 0.1), { size: 20 });
    ui.button(ctx, x + w - 42, by, 42, bh, '+', () => set(v + 0.1), { size: 20 });
    ctx.fillStyle = '#21140c'; ctx.fillRect(bx, by + 12, bw, 12);
    ctx.fillStyle = C.gold; ctx.fillRect(bx, by + 12, Math.round(bw * v), 12);
    for (let i = 1; i < 10; i++) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(bx + Math.round(bw * i / 10), by + 12, 1, 12); }
    ui.area(bx, by, bw, bh, () => { const f = (ui.hoverX - bx) / bw; set(Math.round(Math.max(0, Math.min(1, f)) * 10) / 10); });
    if (toggle) ui.area(x, y - 10, 160, 20, toggle);
  }
  drawOver(ctx: CanvasRenderingContext2D, ui: UI) {
    this.dim(ctx, 0.6);
    const w = 460, h = 280, x = W / 2 - w / 2, y = 140;
    ui.area(0, 0, W, H, () => { });
    panel(ctx, x, y, w, h, '#4a3222');
    if (this.over === 'win') {
      txt(ctx, 'VICTORY!', W / 2, y + 40, 40, '#fff3a8', 'center', C.out, 700);
      txt(ctx, this.winLine(), W / 2, y + 80, 15, '#fff6e0', 'center');
      for (let i = 0; i < 3; i++) {
        const show = this.overT > 1.1 + i * 0.35;
        const s = i < this.stars && show ? ART.star : ART.starEmpty;
        const sc = i < this.stars && show ? 2.6 + Math.max(0, 1.4 - (this.overT - 1.1 - i * 0.35) * 5) : 2.6;
        drawSpr(ctx, s, W / 2 - 60 + i * 60, y + 130, { sx: sc, sy: sc });
      }
      txt(ctx, `${this.shinies}/${START_SHINIES} shinies kept`, W / 2, y + 172, 14, '#c8b090', 'center');
      const hasNext = this.level < LEVELS.length - 1;
      if (hasNext) ui.button(ctx, x + 30, y + 200, 190, 50, 'Next level', () => this.app.startLevel(this.level + 1), { active: true });
      else ui.button(ctx, x + 30, y + 200, 190, 50, 'All done!', () => this.app.toLevels(), { active: true });
      ui.button(ctx, x + 240, y + 200, 90, 50, 'Replay', () => this.app.startLevel(this.level));
      ui.button(ctx, x + 340, y + 200, 90, 50, 'Levels', () => this.app.toLevels());
    } else {
      txt(ctx, 'RAIDED!', W / 2, y + 44, 40, '#ff8060', 'center', C.out, 700);
      txt(ctx, 'The vikings took every last shiny.', W / 2, y + 92, 16, '#fff6e0', 'center');
      txt(ctx, 'The goblins are very sad. One is crying a little.', W / 2, y + 116, 14, '#c8b090', 'center');
      drawSpr(ctx, ART.goblin, W / 2, y + 170, { sx: 2, sy: 2 });
      ui.button(ctx, x + 60, y + 200, 200, 50, 'Try again', () => this.app.startLevel(this.level), { active: true });
      ui.button(ctx, x + 280, y + 200, 120, 50, 'Levels', () => this.app.toLevels());
    }
  }
  private _winLine = '';
  winLine() {
    if (!this._winLine) this._winLine = pick(['The vikings went home crying.', 'Shinies: safe. Vikings: bonked.', 'The Chief is doing a little dance.', 'Not a single beard left unsinged.']);
    return this._winLine;
  }
}
