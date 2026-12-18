import { COLS, ROWS } from './consts';

export const K = {
  GRASS: 0, DIRT: 1, ROCK: 2, TREE: 3, WATER: 4, BRIDGE: 5, SPAWN: 6, BOAT: 7, GOAL: 8, FIRE: 9,
} as const;

const CHAR: Record<string, number> = {
  '.': K.GRASS, ',': K.DIRT, '#': K.ROCK, T: K.TREE, '~': K.WATER, '=': K.BRIDGE,
  S: K.SPAWN, B: K.BOAT, G: K.GOAL, F: K.FIRE,
};

export interface Pt { x: number; y: number }
export interface SpawnGroup { tiles: Pt[]; boat: boolean; dx: number; dy: number }

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const N = COLS * ROWS;

class Heap {
  i: number[] = []; d: number[] = [];
  push(i: number, d: number) {
    const a = this.i, b = this.d; let k = a.length; a.push(i); b.push(d);
    while (k > 0) { const p = (k - 1) >> 1; if (b[p] <= b[k]) break;[a[p], a[k]] = [a[k], a[p]];[b[p], b[k]] = [b[k], b[p]]; k = p; }
  }
  pop(): [number, number] {
    const a = this.i, b = this.d; const r: [number, number] = [a[0], b[0]];
    const li = a.pop()!, ld = b.pop()!;
    if (a.length) {
      a[0] = li; b[0] = ld; let k = 0;
      for (;;) {
        const l = 2 * k + 1, rr = l + 1; let m = k;
        if (l < a.length && b[l] < b[m]) m = l;
        if (rr < a.length && b[rr] < b[m]) m = rr;
        if (m === k) break;
        [a[m], a[k]] = [a[k], a[m]];[b[m], b[k]] = [b[k], b[m]]; k = m;
      }
    }
    return r;
  }
  get size() { return this.i.length; }
}

export class Grid {
  k = new Uint8Array(N);
  occ = new Uint8Array(N);
  /** Extra path cost (in tiles) for vikings to chop through the structure on a tile. */
  chop = new Float64Array(N);
  /** Viking flow field: distance to camp, where structures count as passable at their chop cost. */
  dist: Float64Array;
  spawns: SpawnGroup[] = [];
  goals: Pt[] = [];
  fires: Pt[] = [];

  constructor(rows: string[]) {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const c = rows[y][x];
      const v = CHAR[c];
      if (v === undefined) throw new Error(`bad map char ${c}`);
      this.k[y * COLS + x] = v;
      if (v === K.GOAL) this.goals.push({ x, y });
      if (v === K.FIRE) this.fires.push({ x, y });
    }
    // spawn groups: connected components of S or B tiles, in row-major order
    const seen = new Uint8Array(N);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x; const v = this.k[i];
      if ((v !== K.SPAWN && v !== K.BOAT) || seen[i]) continue;
      const tiles: Pt[] = []; const st = [i]; seen[i] = 1;
      while (st.length) {
        const j = st.pop()!; const jx = j % COLS, jy = (j / COLS) | 0; tiles.push({ x: jx, y: jy });
        for (const [dx, dy] of DIRS.slice(0, 4)) {
          const nx = jx + dx, ny = jy + dy; if (!this.inb(nx, ny)) continue;
          const n = ny * COLS + nx; if (!seen[n] && this.k[n] === v) { seen[n] = 1; st.push(n); }
        }
      }
      const boat = v === K.BOAT;
      let dx = 0, dy = 0;
      if (boat) dy = 1;
      else if (tiles.some(t => t.x === 0)) dx = -1;
      else if (tiles.some(t => t.x === COLS - 1)) dx = 1;
      else if (tiles.some(t => t.y === 0)) dy = -1;
      else dy = 1;
      this.spawns.push({ tiles, boat, dx, dy });
    }
    this.dist = this.chopFlow();
  }

  inb(x: number, y: number) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
  kind(x: number, y: number) { return this.inb(x, y) ? this.k[y * COLS + x] : K.TREE; }
  baseWalk(x: number, y: number) {
    if (!this.inb(x, y)) return false;
    const v = this.k[y * COLS + x];
    return v === K.GRASS || v === K.DIRT || v === K.BRIDGE || v === K.SPAWN || v === K.BOAT || v === K.GOAL;
  }
  walk(x: number, y: number, block = -1) {
    if (!this.baseWalk(x, y)) return false;
    const i = y * COLS + x;
    return !this.occ[i] && i !== block;
  }
  buildable(x: number, y: number) {
    return this.inb(x, y) && this.k[y * COLS + x] === K.GRASS && !this.occ[y * COLS + x];
  }

  flow(block = -1): Float64Array {
    const d = new Float64Array(N).fill(Infinity);
    const h = new Heap();
    for (const g of this.goals) { const i = g.y * COLS + g.x; d[i] = 0; h.push(i, 0); }
    while (h.size) {
      const [i, di] = h.pop();
      if (di > d[i]) continue;
      const x = i % COLS, y = (i / COLS) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!this.walk(nx, ny, block)) continue;
        const diag = dx !== 0 && dy !== 0;
        if (diag && (!this.walk(x + dx, y, block) || !this.walk(x, y + dy, block))) continue;
        const nd = di + (diag ? 1.414 : 1);
        const n = ny * COLS + nx;
        if (nd < d[n]) { d[n] = nd; h.push(n, nd); }
      }
    }
    return d;
  }

  /** Tile vikings can stand on or hack their way into. Structures may only be entered orthogonally. */
  private passable(x: number, y: number) { return this.baseWalk(x, y); }

  /** Flow field used by vikings: structures are passable at their chop cost.
   *  Tiles marked in `excl` can't be entered at all (e.g. structures that already have
   *  enough choppers, or every structure for the Jarl, who never chops). */
  chopFlow(excl?: Uint8Array): Float64Array {
    const d = new Float64Array(N).fill(Infinity);
    const h = new Heap();
    for (const g of this.goals) { const i = g.y * COLS + g.x; d[i] = 0; h.push(i, 0); }
    while (h.size) {
      const [i, di] = h.pop();
      if (di > d[i]) continue;
      const x = i % COLS, y = (i / COLS) | 0;
      const enter = this.occ[i] ? this.chop[i] : 0; // cost to move INTO tile i
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!this.passable(nx, ny)) continue;
        const n = ny * COLS + nx;
        if (excl && excl[n]) continue;
        const diag = dx !== 0 && dy !== 0;
        if (diag && (this.occ[i] || this.occ[n] || !this.walk(x + dx, y) || !this.walk(x, y + dy))) continue;
        const nd = di + (diag ? 1.414 : 1) + enter;
        if (nd < d[n]) { d[n] = nd; h.push(n, nd); }
      }
    }
    return d;
  }

  spawnsOk(d: Float64Array) {
    return this.spawns.every(s => s.tiles.some(t => isFinite(d[t.y * COLS + t.x])));
  }

  /** Best next tile from (x,y) toward the goal, or null if at goal / stuck. May be a structure to chop. */
  step(x: number, y: number, d = this.dist, excl?: Uint8Array): Pt | null {
    const here = d[y * COLS + x];
    if (here === 0) return null;
    const cur = y * COLS + x;
    let best: Pt | null = null, bv = Infinity;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!this.baseWalk(nx, ny)) continue;
      const n = ny * COLS + nx;
      if (excl && excl[n]) continue;
      const diag = dx !== 0 && dy !== 0;
      if (diag && (this.occ[n] || this.occ[cur] || !this.walk(x + dx, y) || !this.walk(x, y + dy))) continue;
      const v = d[n] + (diag ? 1.414 : 1) + (this.occ[n] ? this.chop[n] : 0);
      if (v < bv) { bv = v; best = { x: nx, y: ny }; }
    }
    return isFinite(bv) ? best : null;
  }

  /** BFS path for the hero (tile list, excluding start). */
  path(sx: number, sy: number, tx: number, ty: number): Pt[] | null {
    if (!this.walk(tx, ty)) return null;
    const prev = new Int32Array(N).fill(-2);
    const s = sy * COLS + sx, t = ty * COLS + tx;
    prev[s] = -1; const q = [s]; let qi = 0;
    while (qi < q.length) {
      const i = q[qi++]; if (i === t) break;
      const x = i % COLS, y = (i / COLS) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!this.walk(nx, ny)) continue;
        if (dx && dy && (!this.walk(x + dx, y) || !this.walk(x, y + dy))) continue;
        const n = ny * COLS + nx; if (prev[n] !== -2) continue;
        prev[n] = i; q.push(n);
      }
    }
    if (prev[t] === -2) return null;
    const out: Pt[] = []; let c = t;
    while (c !== s && c !== -1) { out.push({ x: c % COLS, y: (c / COLS) | 0 }); c = prev[c]; }
    return out.reverse();
  }
}
