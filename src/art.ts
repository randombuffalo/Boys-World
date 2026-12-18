// Procedural pixel art. Everything is drawn at "art pixel" resolution,
// auto-outlined, then scaled up by PX with nearest-neighbour.
import { PX, COLS, ROWS, TILE } from './consts';
import { Grid, K } from './grid';

export interface Sprite { img: HTMLCanvasElement; flash: HTMLCanvasElement; red?: HTMLCanvasElement; w: number; h: number; ax: number; ay: number }

export const C = {
  out: '#1d1620',
  g1: '#7cb342', g2: '#55892f', g3: '#a8d660', gEye: '#fff6d5', gPupil: '#d6372b', teeth: '#f3ecd2',
  skin: '#f0b98d', skinD: '#cc8a64', nose: '#e57c6c', paint: '#c0392b',
  metal: '#aab4bd', metalD: '#6b7680', metalL: '#e2e8ee', horn: '#efe3c2', hornD: '#c4b088',
  pants: '#6b4a2e', boot: '#3a2618', belt: '#4a3020', gold: '#ffd34a', goldD: '#d49a2a', goldL: '#fff3a8',
  wood: '#9a6a3c', woodD: '#6a4426', woodL: '#c08a52', rag: '#8a6a4a', ragD: '#6a4e34',
  rock: '#8b8f96', rockD: '#5d6168', rockL: '#b7bcc2', moss: '#5f8a3a',
  fire: '#ff9b30', fireY: '#ffe066', fireR: '#e2452b', iron: '#3a3a40', ironL: '#5a5a64',
  purple: '#8e5cc2', bone: '#ece4cf', boneD: '#bdb29a', fur: '#7a5236', furL: '#a7774f', red: '#b83a3a', redD: '#86282b',
  leather: '#8a5a32', cloth: '#d8cfb8',
  bark: '#8d8a84', barkD: '#64615c', barkL: '#b3afa7', glow: '#7fe7ff', glowL: '#e6fdff', hollow: '#18232c',
};
const TUNICS = ['#3d6fb6', '#b53a3a', '#3f8a5a', '#c28a2c'];
const BEARDS = ['#e8a33c', '#c2562a', '#8a5a2b', '#f3d27a'];

const colorCache = new Map<string, [number, number, number]>();
function rgb(c: string): [number, number, number] {
  let v = colorCache.get(c);
  if (!v) { v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; colorCache.set(c, v); }
  return v;
}
export function shade(c: string, f: number) {
  const [r, g, b] = rgb(c);
  const m = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
  return '#' + m(r) + m(g) + m(b);
}

export class Pix {
  d: (string | null)[];
  constructor(public w: number, public h: number) { this.d = new Array(w * h).fill(null); }
  px(x: number, y: number, c: string) {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }
  get(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : null; }
  rect(x: number, y: number, w: number, h: number, c: string) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); }
  disc(cx: number, cy: number, r: number, c: string) { this.ell(cx, cy, r, r, c); }
  ell(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1.0) this.px(x, y, c);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c);
  }
  tri(cx: number, top: number, h: number, half: number, c: string) {
    for (let i = 0; i < h; i++) { const hw = Math.round(half * (i + 1) / h); this.rect(cx - hw, top + i, hw * 2 + 1, 1, c); }
  }
  outline(c = C.out) {
    const src = this.d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src[y * this.w + x]) continue;
      const n = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && src[yy * this.w + xx];
      if (n(x + 1, y) || n(x - 1, y) || n(x, y + 1) || n(x, y - 1)) this.d[y * this.w + x] = c;
    }
  }
  canvas(scale = PX): HTMLCanvasElement {
    const small = document.createElement('canvas'); small.width = this.w; small.height = this.h;
    const sc = small.getContext('2d')!; const id = sc.createImageData(this.w, this.h);
    for (let i = 0; i < this.d.length; i++) {
      const c = this.d[i]; if (!c) continue;
      const [r, g, b] = rgb(c); id.data[i * 4] = r; id.data[i * 4 + 1] = g; id.data[i * 4 + 2] = b; id.data[i * 4 + 3] = 255;
    }
    sc.putImageData(id, 0, 0);
    if (scale === 1) return small;
    const big = document.createElement('canvas'); big.width = this.w * scale; big.height = this.h * scale;
    const bc = big.getContext('2d')!; bc.imageSmoothingEnabled = false; bc.drawImage(small, 0, 0, big.width, big.height);
    return big;
  }
}

function tintCanvas(src: HTMLCanvasElement, color: string, alpha = 1) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const x = c.getContext('2d')!; x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = alpha; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}

export function mk(w: number, h: number, ax: number, ay: number, draw: (p: Pix) => void, outline: string | null = C.out): Sprite {
  const p = new Pix(w, h); draw(p); if (outline) p.outline(outline);
  const img = p.canvas();
  return { img, flash: tintCanvas(img, '#ffffff'), w: w * PX, h: h * PX, ax: ax * PX, ay: ay * PX };
}
export function redOf(s: Sprite) { if (!s.red) s.red = tintCanvas(s.img, '#ff2a1a', 0.45); return s.red; }

export interface DrawOpts { flip?: boolean; rot?: number; sx?: number; sy?: number; alpha?: number; flash?: boolean; red?: boolean }
export function drawSpr(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, o: DrawOpts = {}) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (o.rot) ctx.rotate(o.rot);
  ctx.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1);
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  const img = o.flash ? s.flash : o.red ? redOf(s) : s.img;
  ctx.drawImage(img, -s.ax, -s.ay);
  ctx.restore();
}

// ---------------------------------------------------------------- vikings
interface VOpt { tunic: string; beard: string; helm: 'horn' | 'cap' | 'none'; body: 'tunic' | 'bare' | 'fat' | 'thin'; shield?: boolean; barrel?: boolean }
function viking(o: VOpt, frame: number): Sprite {
  return mk(20, 21, 10, 19, p => {
    const lu = frame === 1 ? -1 : 0, ru = frame === 2 ? -1 : 0;
    if (o.barrel) {
      p.rect(1, 7, 6, 9, C.wood); p.rect(1, 9, 6, 1, C.metalD); p.rect(1, 13, 6, 1, C.metalD); p.rect(2, 7, 1, 9, C.woodL);
      p.ell(4, 7, 3, 1, C.woodD);
    }
    // legs + boots
    p.rect(7, 15 + lu, 2, 3, C.pants); p.rect(11, 15 + ru, 2, 3, C.pants);
    p.rect(7, 18 + lu, 3, 1, C.boot); p.rect(11, 18 + ru, 3, 1, C.boot);
    // body
    if (o.body === 'fat') {
      p.ell(10, 12.5, 5, 3.8, o.tunic); p.ell(9, 12.5, 4, 3.4, shade(o.tunic, 1.12));
      p.rect(5, 15, 10, 1, C.belt); p.px(10, 15, C.gold);
    } else {
      const x0 = o.body === 'thin' ? 7 : 6, bw = o.body === 'thin' ? 6 : 8;
      const col = o.body === 'bare' ? C.skin : o.tunic;
      p.rect(x0, 10, bw, 6, col); p.rect(x0, 10, 1, 6, o.body === 'bare' ? C.skinD : shade(o.tunic, 0.75));
      p.rect(x0, 15, bw, 1, C.belt); p.px(10, 15, C.gold);
      if (o.body === 'bare') { p.line(8, 11, 9, 13, C.paint); p.line(12, 11, 11, 13, C.paint); }
    }
    // arms
    p.rect(4, 11, 2, 3, o.body === 'bare' ? C.skin : o.tunic); p.rect(4, 13, 2, 1, C.skin);
    p.rect(14, 11, 2, 3, o.body === 'bare' ? C.skin : o.tunic); p.rect(14, 13, 2, 1, C.skin);
    // head
    p.disc(10, 7, 3.4, C.skin);
    // beard
    if (o.body === 'thin') { p.rect(9, 9, 5, 1, o.beard); p.px(9, 10, o.beard); p.px(13, 10, o.beard); }
    else { p.ell(10.5, 10.5, 3.6, 2.6, o.beard); p.px(9, 13, shade(o.beard, 0.8)); p.px(12, 13, shade(o.beard, 0.8)); p.px(9, 14, o.beard); p.px(12, 14, o.beard); }
    // eyes, brows, big nose
    p.px(10, 7, C.out); p.px(12, 7, C.out);
    p.px(10, 6, shade(o.beard, 0.6)); p.px(12, 6, shade(o.beard, 0.6));
    p.rect(13, 8, 2, 2, C.nose);
    // helmet
    if (o.helm === 'horn') {
      p.rect(7, 3, 7, 3, C.metal); p.rect(8, 2, 5, 1, C.metal); p.rect(6, 5, 9, 1, C.metalD); p.px(9, 3, C.metalL); p.px(8, 4, C.metalL);
      p.px(5, 4, C.horn); p.px(4, 3, C.horn); p.px(4, 2, C.horn); p.px(3, 1, C.hornD);
      p.px(15, 4, C.horn); p.px(16, 3, C.horn); p.px(16, 2, C.horn); p.px(17, 1, C.hornD);
    } else if (o.helm === 'cap') {
      p.rect(7, 3, 7, 3, C.leather); p.rect(8, 2, 5, 1, C.leather); p.rect(6, 5, 9, 1, shade(C.leather, 0.7)); p.px(10, 1, C.leather);
    } else {
      // wild hair
      p.rect(7, 3, 7, 2, o.beard); p.px(6, 4, o.beard); p.px(7, 2, o.beard); p.px(9, 1, o.beard); p.px(11, 2, o.beard); p.px(13, 1, o.beard); p.px(14, 3, o.beard);
    }
    if (o.shield) {
      p.disc(14, 12, 4.3, C.wood); p.rect(13, 8, 2, 9, o.tunic); p.rect(10, 11, 9, 2, o.tunic);
      p.disc(14, 12, 1.2, C.metal); p.px(14, 11, C.metalL);
    }
  });
}

function jarlSprite(frame: number, sitting: boolean): Sprite {
  return mk(32, 32, 16, 30, p => {
    if (!sitting) {
      const lu = frame === 1 ? -1 : 0, ru = frame === 2 ? -1 : 0;
      p.rect(11, 24 + lu, 4, 4, C.pants); p.rect(18, 24 + ru, 4, 4, C.pants);
      p.rect(10, 28 + lu, 6, 2, C.boot); p.rect(18, 28 + ru, 6, 2, C.boot);
    } else {
      p.rect(9, 25, 6, 3, C.pants); p.rect(18, 25, 6, 3, C.pants); p.rect(7, 27, 4, 2, C.boot); p.rect(23, 27, 4, 2, C.boot);
    }
    // fur cape
    p.ell(15, 18, 11, 8, C.fur); for (let i = 0; i < 10; i++) p.px(6 + i * 2, 25, C.furL);
    // belly
    p.ell(17, 19, 8, 7, C.red); p.ell(18, 19, 6, 5.5, shade(C.red, 1.15)); p.rect(9, 22, 16, 2, C.belt); p.rect(16, 22, 3, 2, C.gold);
    // arms
    p.rect(5, 15, 3, 6, C.red); p.rect(5, 20, 3, 2, C.skin);
    p.rect(25, 14, 3, 5, C.red); p.rect(25, 12, 3, 2, C.skin);
    // mead mug
    p.rect(25, 8, 4, 5, C.wood); p.rect(25, 8, 4, 1, C.cloth); p.px(29, 10, C.woodD); p.px(29, 11, C.woodD);
    // head
    p.disc(16, 9, 5, C.skin);
    p.ell(17, 14, 6, 4.5, C.gold); p.ell(17, 15, 5, 3.5, C.goldD);
    for (const bx of [13, 17, 21]) { p.rect(bx, 18, 2, 3, C.gold); p.px(bx, 21, C.metal); }
    p.px(15, 9, C.out); p.px(19, 9, C.out); p.rect(14, 7, 3, 1, C.goldD); p.rect(18, 7, 3, 1, C.goldD);
    p.rect(20, 10, 3, 3, C.nose);
    // crown helmet with golden horns
    p.rect(11, 3, 11, 3, C.metal); p.rect(12, 2, 9, 1, C.metal); p.rect(10, 5, 13, 1, C.gold); p.px(14, 3, C.metalL);
    p.px(16, 4, C.red); p.px(13, 5, C.fireR); p.px(19, 5, C.fireR);
    p.px(9, 4, C.gold); p.px(8, 3, C.gold); p.px(7, 2, C.gold); p.px(7, 1, C.gold); p.px(6, 0, C.goldL);
    p.px(23, 4, C.gold); p.px(24, 3, C.gold); p.px(25, 2, C.gold); p.px(25, 1, C.gold); p.px(26, 0, C.goldL);
  });
}

// ---------------------------------------------------------------- goblins
interface GOpt { mask?: boolean; throwing?: boolean; frame?: number }
function goblin(o: GOpt): Sprite {
  return mk(18, 17, 9, 16, p => {
    const f = o.frame ?? 0;
    // feet
    p.rect(6, 15 - (f === 1 ? 1 : 0), 2, 1, C.g2); p.rect(10, 15 - (f === 2 ? 1 : 0), 2, 1, C.g2);
    // body (rag)
    p.rect(6, 11, 6, 4, C.rag); p.rect(6, 14, 6, 1, C.ragD); p.px(8, 12, C.ragD);
    // arms
    p.px(5, 12, C.g1); p.px(5, 13, C.g1);
    if (o.throwing) { p.px(12, 10, C.g1); p.px(13, 9, C.g1); p.px(13, 8, C.g1); }
    else { p.px(12, 12, C.g1); p.px(12, 13, C.g1); }
    // head
    p.ell(9, 7, 4.6, 3.9, C.g1);
    p.px(7, 4, C.g3); p.px(8, 4, C.g3); p.px(6, 5, C.g3);
    // ears
    p.px(4, 6, C.g1); p.px(3, 5, C.g1); p.px(2, 4, C.g1); p.px(1, 3, C.g2); p.px(3, 6, C.g2);
    p.px(14, 6, C.g1); p.px(15, 5, C.g1); p.px(16, 4, C.g1); p.px(17, 3, C.g2); p.px(15, 6, C.g2);
    // eyes
    p.rect(7, 6, 2, 2, C.gEye); p.rect(10, 6, 2, 2, C.gEye); p.px(8, 7, C.gPupil); p.px(11, 7, C.gPupil);
    // grin
    p.rect(7, 9, 5, 1, C.out); p.px(8, 9, C.teeth); p.px(11, 9, C.teeth); p.px(8, 10, C.g2); p.px(10, 10, C.g2);
    p.px(10, 8, C.g2);
    if (o.mask) {
      p.rect(6, 3, 7, 3, C.bone); p.px(8, 4, C.out); p.px(11, 4, C.out); p.px(9, 2, C.bone); p.px(9, 1, C.purple); p.px(10, 0, C.purple); p.px(10, 1, C.fireR);
    }
  });
}

function chief(frame: number): Sprite {
  return mk(24, 24, 12, 23, p => {
    const lu = frame === 1 ? -1 : 0, ru = frame === 2 ? -1 : 0;
    // cloak behind
    p.ell(11, 15, 7, 6, C.fur); for (let i = 0; i < 7; i++) p.px(5 + i * 2, 20, C.furL);
    // legs
    p.rect(8, 19 + lu, 3, 3, C.g2); p.rect(13, 19 + ru, 3, 3, C.g2);
    p.rect(8, 22 + lu, 3, 1, C.out); p.rect(13, 22 + ru, 3, 1, C.out);
    // body
    p.rect(8, 13, 8, 7, C.rag); p.rect(8, 17, 8, 1, C.belt); p.disc(12, 17, 1.3, C.gold); p.px(12, 16, C.goldL);
    p.rect(8, 13, 8, 2, C.fur);
    // arms
    p.rect(6, 14, 2, 4, C.g1); p.rect(16, 14, 2, 4, C.g1);
    // head
    p.ell(12, 9, 5.6, 4.6, C.g1); p.px(9, 6, C.g3); p.px(10, 5, C.g3); p.px(8, 7, C.g3);
    // big ears
    p.px(6, 9, C.g1); p.px(5, 8, C.g1); p.px(4, 7, C.g1); p.px(3, 6, C.g1); p.px(2, 5, C.g2); p.px(5, 9, C.g2);
    p.px(18, 9, C.g1); p.px(19, 8, C.g1); p.px(20, 7, C.g1); p.px(21, 6, C.g1); p.px(22, 5, C.g2); p.px(19, 9, C.g2);
    // eyes w/ war paint
    p.rect(9, 8, 2, 2, C.gEye); p.rect(13, 8, 2, 2, C.gEye); p.px(10, 9, C.gPupil); p.px(14, 9, C.gPupil);
    p.px(8, 10, C.paint); p.px(16, 10, C.paint); p.px(8, 11, C.paint); p.px(16, 11, C.paint);
    // grin with tusk
    p.rect(9, 12, 6, 1, C.out); p.px(10, 12, C.teeth); p.px(14, 12, C.teeth); p.px(14, 11, C.teeth);
    // bone crown (antlers)
    p.rect(8, 4, 8, 1, C.bone); p.px(8, 3, C.bone); p.px(7, 2, C.bone); p.px(7, 1, C.bone); p.px(6, 1, C.bone);
    p.px(16, 3, C.bone); p.px(17, 2, C.bone); p.px(17, 1, C.bone); p.px(18, 1, C.bone); p.px(12, 3, C.bone); p.px(12, 2, C.fireR);
  });
}

// ---------------------------------------------------------------- towers
function decorate(p: Pix, lvl: number, flagX: number, flagY: number, trophyX: number, trophyY: number) {
  if (lvl >= 1) {
    p.line(flagX, flagY, flagX, flagY + 9, C.woodD);
    p.rect(flagX + 1, flagY, 4, 3, C.red); p.px(flagX + 5, flagY + 1, C.red); p.px(flagX + 2, flagY + 1, C.bone);
  }
  if (lvl >= 2) {
    // captured viking helmet trophy
    p.rect(trophyX - 2, trophyY, 5, 2, C.metal); p.rect(trophyX - 1, trophyY - 1, 3, 1, C.metal); p.rect(trophyX - 3, trophyY + 2, 7, 1, C.metalD);
    p.px(trophyX - 4, trophyY + 1, C.horn); p.px(trophyX - 5, trophyY, C.horn); p.px(trophyX + 4, trophyY + 1, C.horn); p.px(trophyX + 5, trophyY, C.horn);
  }
}

function towerBase(kind: string, lvl: number): Sprite {
  return mk(20, 28, 10, 26, p => {
    switch (kind) {
      case 'wall': {
        if (lvl === 2) {
          // stone wall: stacked blocks with mossy top
          p.ell(10, 24, 9, 2.5, C.rockD);
          for (let row = 0; row < 4; row++) {
            const y0 = 21 - row * 4, off = row % 2 ? 2 : 0;
            for (let bx = 1 + off; bx < 19; bx += 5) {
              p.rect(bx, y0, 4, 3, row % 2 ? C.rock : C.rockL); p.px(bx, y0 + 2, C.rockD); p.px(bx + 3, y0 + 2, C.rockD);
            }
          }
          p.rect(2, 9, 16, 1, C.moss); p.px(4, 10, C.moss); p.px(13, 10, C.moss);
          for (let i = 0; i < 4; i++) { p.px(3 + i * 5, 8, C.metalL); p.px(3 + i * 5, 7, C.metal); }
          break;
        }
        p.ell(10, 24, 8, 2.5, C.woodD);
        const hs = [9, 11, 8, 10, 9];
        for (let i = 0; i < 5; i++) {
          const x = 3 + i * 3.2, h = hs[i];
          p.rect(x, 25 - h, 2, h, i % 2 ? C.wood : C.woodL); p.px(x, 24 - h, C.woodL); p.px(x + 1, 25 - h, C.wood);
          if (lvl === 1) { p.px(x, 23 - h, C.metalL); p.px(x, 22 - h, C.metal); }
        }
        p.rect(2, 19, 16, 1, C.cloth); p.px(5, 21, C.bone); p.rect(13, 21, 3, 3, C.wood); p.px(14, 22, C.metalD);
        if (lvl === 1) {
          // sideways spikes
          for (const sy of [17, 21]) { p.line(0, sy, 2, sy, C.metal); p.line(17, sy - 1, 19, sy - 1, C.metal); }
          p.rect(2, 15, 16, 1, C.metalD);
        }
        break;
      }
      case 'spear': {
        p.line(4, 13, 3, 25, C.woodD); p.line(15, 13, 16, 25, C.woodD);
        p.line(5, 13, 6, 25, C.wood); p.line(14, 13, 13, 25, C.wood);
        p.line(4, 16, 15, 22, C.woodD); p.line(15, 16, 4, 22, C.woodD);
        p.rect(2, 11, 16, 3, C.wood); for (let i = 0; i < 5; i++) p.px(3 + i * 3, 12, C.woodD); p.rect(2, 11, 16, 1, C.woodL);
        p.rect(1, 8, 1, 3, C.woodD); p.rect(18, 8, 1, 3, C.woodD);
        p.ell(10, 25, 8, 1.5, shade(C.woodD, 0.8));
        decorate(p, lvl, 17, 0, 2, 5);
        break;
      }
      case 'fire': {
        p.rect(2, 20, 16, 3, C.wood); p.rect(2, 20, 16, 1, C.woodL);
        p.disc(5, 23, 2.4, C.woodD); p.disc(15, 23, 2.4, C.woodD); p.px(5, 23, C.metal); p.px(15, 23, C.metal);
        p.line(6, 20, 10, 12, C.woodD); p.line(14, 20, 10, 12, C.woodD);
        p.ell(10, 13, 6, 4.5, C.iron); p.ell(9, 12, 4, 3, C.ironL); p.rect(4, 9, 12, 2, '#4a4a52');
        p.rect(5, 8, 10, 1, C.fire); p.px(7, 7, C.fireY); p.px(11, 7, C.fireY); p.px(9, 6, C.fire); p.px(13, 7, C.fireR);
        decorate(p, lvl, 17, 4, 4, 17);
        break;
      }
      case 'shaman': {
        p.ell(10, 25, 7, 2, '#3c5a2a');
        p.rect(7, 3, 6, 22, C.wood); p.rect(7, 3, 1, 22, C.woodL);
        // carved faces
        for (const fy of [5, 12, 19]) {
          p.px(8, fy, C.out); p.px(11, fy, C.out); p.rect(8, fy + 2, 4, 1, C.out); p.px(9, fy + 2, C.bone);
          p.rect(7, fy + 4, 6, 1, fy === 12 ? C.purple : C.g2);
        }
        p.rect(3, 8, 14, 2, C.woodL); p.px(3, 8, C.purple); p.px(16, 8, C.purple); p.px(2, 9, C.purple); p.px(17, 9, C.purple);
        p.disc(10, 2, 2, C.bone); p.px(9, 2, C.out); p.px(11, 2, C.out);
        decorate(p, lvl, 16, 12, 10, -1 + 1);
        break;
      }
      case 'den': {
        // old grey stump with a glowing hollow
        p.ell(10, 24, 9, 2.5, C.barkD);
        p.line(3, 22, 0, 25, C.barkD); p.line(17, 22, 19, 25, C.barkD); p.line(7, 23, 5, 26, C.barkD); p.line(13, 23, 15, 26, C.barkD);
        p.rect(3, 9, 14, 15, C.bark); p.rect(3, 9, 1, 15, C.barkL); p.rect(16, 9, 1, 15, C.barkD);
        for (const bx of [6, 9, 13]) for (let by = 10; by < 23; by += 3) { p.px(bx, by, C.barkD); p.px(bx, by + 1, C.barkD); }
        p.ell(10, 9, 7, 2, C.barkL); p.ell(10, 9, 4.5, 1.2, C.bark); p.ell(10, 9, 2, 0.6, C.barkL); p.px(10, 9, C.barkD);
        p.ell(10, 17, 3.5, 4.5, C.hollow); p.ell(10, 18, 2, 3, '#2f86a8'); p.ell(10, 18.5, 1, 1.8, C.glow); p.px(10, 18, C.glowL);
        p.rect(3, 10, 3, 2, C.moss); p.px(4, 12, C.moss); p.rect(14, 13, 3, 2, C.moss); p.px(15, 15, C.moss); p.rect(8, 8, 3, 1, C.moss);
        if (lvl >= 1) { // glowing mushrooms
          p.px(4, 22, C.glowL); p.rect(3, 21, 3, 1, C.glow); p.px(16, 20, C.glowL); p.rect(15, 19, 3, 1, C.glow);
        }
        if (lvl >= 2) { // a sapling sprouting from the top
          p.line(12, 8, 13, 2, C.woodD); p.rect(11, 0, 4, 2, C.g1); p.px(15, 1, C.g3); p.px(10, 1, C.g2); p.px(13, -1, C.g1);
          p.px(7, 6, C.g2); p.px(6, 5, C.g1);
        }
        decorate(p, lvl, 17, 0, 6, 5);
        break;
      }
      case 'rock': {
        p.ell(10, 21, 9, 5, C.rockD); p.ell(9, 20, 8, 4.5, C.rock);
        p.disc(5, 19, 3, C.rock); p.disc(14, 18, 3.5, C.rock); p.disc(10, 16, 3, C.rock);
        p.px(4, 17, C.rockL); p.px(13, 16, C.rockL); p.px(9, 14, C.rockL); p.px(14, 21, C.moss); p.px(6, 22, C.moss);
        decorate(p, lvl, 17, 4, 3, 13);
        break;
      }
    }
  });
}

/** Stumpling: little grey tree creature with glowing blue eyes. frame 0 idle, 1-2 walk, 3 attack. */
function stumpling(frame: number): Sprite {
  return mk(16, 17, 8, 16, p => {
    const lu = frame === 1 ? 1 : 0, ru = frame === 2 ? 1 : 0;
    // legs + root feet
    p.rect(5, 13 - lu, 2, 2, C.bark); p.rect(9, 13 - ru, 2, 2, C.bark);
    p.rect(4, 15 - lu, 3, 1, C.barkD); p.rect(9, 15 - ru, 3, 1, C.barkD);
    // stumpy body
    p.rect(4, 5, 8, 9, C.bark); p.rect(5, 4, 6, 1, C.bark); p.rect(4, 5, 1, 8, C.barkL); p.rect(11, 6, 1, 7, C.barkD);
    for (const [x, y] of [[6, 11], [6, 12], [10, 5], [10, 6], [9, 11], [9, 12]]) p.px(x, y, C.barkD);
    p.px(6, 4, C.barkL); p.px(9, 4, C.barkL);
    // glowing eyes (looking right) + knot mouth
    p.rect(6, 7, 2, 2, C.glow); p.rect(9, 7, 2, 2, C.glow); p.px(7, 7, C.glowL); p.px(10, 7, C.glowL);
    p.px(8, 10, C.barkD); p.px(9, 10, C.barkD);
    // twig arms
    if (frame === 3) { p.line(12, 7, 14, 3, C.barkD); p.px(15, 2, C.barkD); p.px(13, 2, C.barkD); p.line(3, 7, 1, 4, C.barkD); }
    else { p.line(3, 8, 1, 11, C.barkD); p.px(0, 12, C.barkD); p.line(12, 8, 14, 11, C.barkD); p.px(15, 12, C.barkD); }
    // leaf sprout
    p.px(8, 3, C.g2); p.px(8, 2, C.g2); p.px(7, 1, C.g1); p.px(6, 1, C.g1); p.px(9, 1, C.g3); p.px(10, 0, C.g1);
  });
}

// ---------------------------------------------------------------- misc sprites
function hut(): Sprite {
  return mk(30, 26, 15, 25, p => {
    p.tri(15, 3, 20, 13, C.leather);
    for (let y = 6; y < 23; y += 3) p.rect(15 - Math.round(13 * (y - 3) / 20), y, Math.round(26 * (y - 3) / 20) + 1, 1, shade(C.leather, 0.85));
    p.line(15, 3, 9, 0, C.woodD); p.line(15, 3, 21, 0, C.woodD); p.line(15, 3, 15, 0, C.woodD);
    p.tri(15, 13, 10, 4, C.out);
    p.rect(2, 22, 26, 1, shade(C.leather, 0.7));
    // viking helmet trophy over door
    p.rect(13, 9, 5, 2, C.metal); p.px(11, 9, C.horn); p.px(19, 9, C.horn); p.px(10, 8, C.horn); p.px(20, 8, C.horn);
  });
}
function pile(size: number): Sprite {
  return mk(34, 18, 17, 16, p => {
    if (size <= 0) { p.ell(17, 15, 5, 1.5, C.goldD); p.px(15, 14, C.gold); return; }
    const rx = 5 + size * 2.6, ry = 2 + size * 1.5;
    p.ell(17, 16 - ry * 0.5, rx, ry, C.goldD); p.ell(16.5, 15.5 - ry * 0.6, rx - 1.5, ry - 1, C.gold);
    const r = rnd(7 + size);
    for (let i = 0; i < 6 + size * 4; i++) {
      const a = r() * Math.PI, d = r();
      const x = 17 + Math.cos(a) * rx * d * 0.9, y = 16 - ry * 0.5 - Math.sin(a) * ry * d * 0.9;
      p.px(x, y, r() < 0.3 ? C.goldL : C.goldD);
    }
    if (size >= 2) { p.px(13, 16 - ry, '#4fb3ff'); p.px(20, 15 - ry * 0.6, '#e2452b'); }
    if (size >= 3) { p.rect(22, 15 - ry * 0.5, 3, 2, C.purple); p.px(10, 15 - ry * 0.4, '#4fd67a'); }
  });
}
function longboat(): Sprite {
  return mk(48, 30, 24, 26, p => {
    // mast + sail
    p.rect(23, 1, 1, 18, C.woodD);
    p.rect(15, 3, 17, 11, C.cloth); for (let i = 0; i < 4; i++) p.rect(15, 4 + i * 3, 17, 1, C.red);
    // hull
    p.ell(24, 21, 19, 5, C.woodD); p.rect(4, 16, 40, 5, C.wood); p.rect(4, 16, 40, 1, C.woodL);
    for (let i = 0; i < 6; i++) { p.disc(9 + i * 6, 18, 2, TUNICS[i % 4]); p.px(9 + i * 6, 18, C.metal); }
    for (let y = 22; y < 30; y++) for (let x = 0; x < 48; x++) p.d[y * 48 + x] = null;
    p.ell(24, 21, 19, 1, C.woodD);
    // prow (curly dragon-ish neck) & stern
    p.line(43, 17, 46, 11, C.wood); p.px(46, 10, C.wood); p.px(45, 9, C.wood); p.px(44, 10, C.gold);
    p.line(5, 17, 2, 12, C.wood); p.px(2, 11, C.wood); p.px(3, 10, C.wood);
  });
}
function axe(): Sprite {
  return mk(8, 12, 2, 10, p => {
    p.line(2, 11, 2, 1, C.woodD);
    p.rect(3, 1, 3, 4, C.metal); p.px(6, 2, C.metal); p.px(6, 3, C.metal); p.px(3, 1, C.metalL);
  });
}
function club(): Sprite {
  return mk(8, 16, 3, 14, p => {
    p.line(3, 15, 3, 7, C.woodD);
    p.ell(3.5, 4.5, 2.6, 4, C.wood); p.px(2, 3, C.woodL); p.px(0, 4, C.bone); p.px(6, 2, C.bone); p.px(6, 6, C.bone); p.px(3, 0, C.bone);
  });
}
function spearProj(): Sprite {
  return mk(16, 5, 8, 2, p => { p.line(1, 2, 11, 2, C.woodL); p.rect(12, 1, 2, 3, C.metal); p.px(14, 2, C.metal); p.px(1, 1, C.red); p.px(1, 3, C.red); });
}
function potProj(): Sprite {
  return mk(9, 9, 4, 4, p => { p.disc(4, 5, 3, C.iron); p.rect(2, 2, 5, 1, '#4a4a52'); p.px(4, 1, C.fire); p.px(3, 0, C.fireY); p.px(5, 1, C.fireR); });
}
function rockProj(): Sprite {
  return mk(8, 8, 4, 4, p => { p.disc(4, 4, 2.8, C.rock); p.px(3, 3, C.rockL); p.px(5, 5, C.rockD); });
}
function helmet(): Sprite {
  return mk(15, 7, 7, 4, p => {
    p.rect(4, 2, 7, 3, C.metal); p.rect(5, 1, 5, 1, C.metal); p.rect(3, 4, 9, 1, C.metalD); p.px(6, 2, C.metalL);
    p.px(2, 3, C.horn); p.px(1, 2, C.horn); p.px(1, 1, C.horn); p.px(12, 3, C.horn); p.px(13, 2, C.horn); p.px(13, 1, C.horn);
  });
}
function jarlShield(): Sprite {
  return mk(36, 10, 18, 5, p => {
    p.ell(18, 5, 16, 3.5, C.wood); p.ell(18, 4, 15, 2.5, C.woodL); p.rect(4, 4, 28, 1, C.red); p.rect(17, 2, 2, 5, C.red);
    p.ell(18, 4, 2, 1, C.metal);
  });
}
function campfire(): Sprite {
  return mk(18, 10, 9, 8, p => {
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; p.disc(9 + Math.cos(a) * 6, 6 + Math.sin(a) * 2.2, 1.3, i % 2 ? C.rock : C.rockD); }
    p.line(5, 6, 13, 5, C.woodD); p.line(5, 4, 13, 7, C.wood);
  });
}
function star(filled: boolean): Sprite {
  return mk(11, 11, 5, 5, p => {
    const c = filled ? C.gold : '#4a4040';
    p.rect(4, 1, 3, 9, c); p.rect(1, 4, 9, 3, c); p.rect(3, 3, 5, 5, c); p.px(5, 0, c); p.px(0, 5, c); p.px(10, 5, c);
    p.rect(2, 8, 2, 2, c); p.rect(7, 8, 2, 2, c);
    if (filled) { p.px(4, 3, C.goldL); p.px(4, 4, C.goldL); }
  });
}
function coin(): Sprite {
  return mk(8, 8, 4, 4, p => { p.disc(4, 4, 2.6, C.goldD); p.disc(3.6, 3.6, 2, C.gold); p.px(3, 3, C.goldL); });
}
function heart(): Sprite {
  // "shiny" gem icon
  return mk(10, 10, 5, 5, p => { p.tri(5, 1, 3, 3, '#6fd2ff'); p.tri(5, 4, 1, 4, '#2f8fd8'); for (let i = 0; i < 4; i++) p.rect(5 - (3 - i), 4 + i, (3 - i) * 2 + 1, 1, '#2f8fd8'); p.px(4, 2, '#e8fbff'); });
}

// ---------------------------------------------------------------- RNG
export function rnd(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- registry
export interface Art {
  raider: Sprite[][]; scout: Sprite[]; shield: Sprite[][]; berserker: Sprite[][]; mead: Sprite[];
  jarlWalk: Sprite[]; jarlSit: Sprite; jarlShield: Sprite;
  goblin: Sprite; goblinThrow: Sprite; goblinWalk: Sprite[]; shaman: Sprite; shamanCast: Sprite;
  chief: Sprite[]; club: Sprite; axe: Sprite; stumpling: Sprite[];
  towers: Record<string, Sprite[]>;
  hut: Sprite; piles: Sprite[]; longboat: Sprite; campfire: Sprite;
  spear: Sprite; pot: Sprite; rock: Sprite; helmet: Sprite; star: Sprite; starEmpty: Sprite; coin: Sprite; gem: Sprite;
}
export let ART: Art;

export function buildArt() {
  const frames = (o: VOpt) => [0, 1, 2].map(f => viking(o, f));
  ART = {
    raider: TUNICS.map((t, i) => frames({ tunic: t, beard: BEARDS[i], helm: 'horn', body: 'tunic' })),
    scout: frames({ tunic: '#5c7a3a', beard: '#c2562a', helm: 'cap', body: 'thin' }),
    shield: [0, 1].map(i => frames({ tunic: TUNICS[i * 2], beard: BEARDS[(i + 2) % 4], helm: 'horn', body: 'tunic', shield: true })),
    berserker: [0, 1].map(i => frames({ tunic: C.skin, beard: i ? '#c2562a' : '#e8a33c', helm: 'none', body: 'bare' })),
    mead: frames({ tunic: '#8a5ab0', beard: '#f3d27a', helm: 'horn', body: 'fat', barrel: true }),
    jarlWalk: [0, 1, 2].map(f => jarlSprite(f, false)), jarlSit: jarlSprite(0, true), jarlShield: jarlShield(),
    goblin: goblin({}), goblinThrow: goblin({ throwing: true }), goblinWalk: [goblin({ frame: 1 }), goblin({ frame: 2 })],
    shaman: goblin({ mask: true }), shamanCast: goblin({ mask: true, throwing: true }),
    chief: [0, 1, 2].map(chief), club: club(), axe: axe(), stumpling: [0, 1, 2, 3].map(stumpling),
    towers: Object.fromEntries(['wall', 'spear', 'fire', 'shaman', 'rock', 'den'].map(k => [k, [0, 1, 2].map(l => towerBase(k, l))])),
    hut: hut(), piles: [0, 1, 2, 3, 4].map(pile), longboat: longboat(), campfire: campfire(),
    spear: spearProj(), pot: potProj(), rock: rockProj(), helmet: helmet(), star: star(true), starEmpty: star(false), coin: coin(), gem: heart(),
  };
}

// ---------------------------------------------------------------- map background
const GRASS = ['#4f7a34', '#55833a', '#4a732f', '#5b8a3c'];
const GRASS_N = ['#2f4a3a', '#33503f', '#2b4535', '#36553f'];
export function renderMap(grid: Grid, night: boolean, seed: number): HTMLCanvasElement {
  const AW = COLS * 16, AH = ROWS * 16;
  const r = rnd(seed);
  const ground = new Pix(AW, AH);
  const gr = night ? GRASS_N : GRASS;
  const dirt = night ? ['#4f4035', '#57473a', '#4a3b30'] : ['#86643f', '#7a5a3a', '#91704a'];
  const water = night ? '#1d3550' : '#2d5c7a';
  const kindAt = (ax: number, ay: number) => grid.kind(Math.floor(ax / 16), Math.floor(ay / 16));
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    // jittered sampling gives organic tile edges
    const jx = x + Math.round((r() - 0.5) * 3), jy = y + Math.round((r() - 0.5) * 3);
    let k = kindAt(jx, jy);
    const real = kindAt(x, y);
    if (real === K.WATER || k === K.WATER) k = real; // keep water edges true
    let c: string;
    if (k === K.WATER) {
      const shore = [kindAt(x - 2, y), kindAt(x + 2, y), kindAt(x, y - 2), kindAt(x, y + 2)].some(v => v !== K.WATER && v !== K.BRIDGE);
      c = shore ? (night ? '#2c5070' : '#4a86a6') : water;
    } else if (k === K.DIRT || k === K.SPAWN || k === K.BOAT || k === K.GOAL || k === K.BRIDGE) c = dirt[(r() * dirt.length) | 0];
    else c = r() < 0.85 ? gr[0] : gr[(r() * gr.length) | 0];
    ground.d[y * AW + x] = c;
  }
  // grass decorations
  for (let i = 0; i < 900; i++) {
    const x = (r() * AW) | 0, y = (r() * AH) | 0; if (kindAt(x, y) !== K.GRASS) continue;
    const t = r();
    if (t < 0.6) { const c = night ? '#45694f' : '#7aa64a'; ground.px(x, y, c); ground.px(x, y - 1, c); ground.px(x + 2, y, c); }
    else if (t < 0.8) ground.px(x, y, night ? '#8090b0' : ['#f4e6a0', '#ffffff', '#c9a0e8'][(r() * 3) | 0]);
    else if (t < 0.86) { ground.px(x, y, '#d8cfb8'); ground.px(x, y - 1, '#c0392b'); ground.px(x + 1, y - 1, '#c0392b'); ground.px(x - 1, y - 1, '#e85a4a'); }
    else { ground.px(x, y, night ? '#2a3d33' : '#3f6a2a'); ground.px(x + 1, y, night ? '#2a3d33' : '#3f6a2a'); }
  }
  for (let i = 0; i < 160; i++) {
    const x = (r() * AW) | 0, y = (r() * AH) | 0; const k = kindAt(x, y);
    if (k === K.DIRT || k === K.SPAWN || k === K.GOAL) ground.px(x, y, night ? '#6a6058' : '#a89070');
  }
  const objs = new Pix(AW, AH);
  // bridges
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (grid.kind(tx, ty) !== K.BRIDGE) continue;
    const bx = tx * 16, by = ty * 16;
    const horiz = grid.kind(tx - 1, ty) !== K.WATER || grid.kind(tx + 1, ty) !== K.WATER;
    for (let i = 0; i < 16; i++) for (let j = 1; j < 15; j++) {
      const a = horiz ? i : j, b = horiz ? j : i;
      objs.px(bx + a, by + b, (horiz ? i : j) % 4 === 3 ? C.woodD : (b % 7 === 0 ? C.woodL : C.wood));
    }
    if (horiz) { objs.rect(bx, by + 1, 16, 1, C.woodD); objs.rect(bx, by + 14, 16, 1, C.woodD); }
    else { objs.rect(bx + 1, by, 1, 16, C.woodD); objs.rect(bx + 14, by, 1, 16, C.woodD); }
  }
  // rocks
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (grid.kind(tx, ty) !== K.ROCK) continue;
    const bx = tx * 16, by = ty * 16;
    const cx = bx + 8 + (r() - 0.5) * 2, cy = by + 9 + (r() - 0.5) * 2;
    objs.ell(cx, cy + 1, 7.5, 6.5, night ? '#40444c' : C.rockD); objs.ell(cx - 0.5, cy, 7, 6, night ? '#5a5e66' : C.rock);
    objs.ell(cx - 2, cy - 2.5, 3.5, 2.2, night ? '#6e737b' : C.rockL);
    if (r() < 0.7) { objs.px(cx + 3, cy - 4, C.moss); objs.px(cx + 4, cy - 4, C.moss); objs.px(cx + 2, cy - 5, C.moss); }
    objs.px(cx + 2, cy + 2, night ? '#40444c' : C.rockD); objs.px(cx + 3, cy + 1, night ? '#40444c' : C.rockD);
  }
  // trees (top to bottom so lower trees overlap)
  const tg = night ? ['#1d3a2c', '#25483a', '#2f5a48'] : ['#2f5d3a', '#3c7046', '#4f8a55'];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (grid.kind(tx, ty) !== K.TREE) continue;
    const cx = tx * 16 + 8 + Math.round((r() - 0.5) * 4), base = ty * 16 + 15;
    const hgt = 20 + ((r() * 6) | 0);
    objs.rect(cx - 1, base - 4, 3, 4, C.woodD);
    const tiers = 3; const top = base - hgt;
    for (let t = 0; t < tiers; t++) {
      const tTop = top + t * (hgt / 4), th = hgt / 2.2, half = 4 + t * 2.2;
      objs.tri(cx, Math.round(tTop), Math.round(th), half, tg[0]);
      objs.tri(cx + 1, Math.round(tTop) + 1, Math.round(th) - 2, half - 2, tg[1]);
      objs.px(cx + 1, Math.round(tTop) + 2, tg[2]); objs.px(cx + 2, Math.round(tTop + th) - 3, tg[2]);
    }
  }
  objs.outline(night ? '#0c0f14' : C.out);
  const can = ground.canvas();
  const ctx = can.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(objs.canvas(), 0, 0);
  // subtle vignette
  const vg = ctx.createRadialGradient(can.width / 2, can.height / 2, can.height * 0.4, can.width / 2, can.height / 2, can.width * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, can.width, can.height);
  return can;
}

export const TILE_PX = TILE;
