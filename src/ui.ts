import { C } from './art';

export const FONT = '"Jersey 10", monospace';
/** Jersey 10 runs small for its pixel size; scale so call sites can keep their sizes. */
export const fs = (size: number) => Math.round(size * 1.38);

export function txt(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size = 16, color = '#fff6e0',
  align: CanvasTextAlign = 'left', outline: string | null = C.out, weight = 500) {
  void weight;
  ctx.font = `${fs(size)}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (outline) {
    ctx.fillStyle = outline;
    const o = size >= 24 ? 3 : 2;
    for (let dx = -o; dx <= o; dx += o) for (let dy = -o; dy <= o; dy += o) if (dx || dy) ctx.fillText(s, x + dx, y + dy);
  }
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}

export function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number) {
  ctx.font = `${fs(size)}px ${FONT}`;
  const words = s.split(' '); const lines: string[] = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

/** Chunky wooden panel with cut corners. */
export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = '#5a3c26', edge = '#2a1a10', hi = '#8a6040') {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = edge;
  ctx.fillRect(x + 2, y, w - 4, h); ctx.fillRect(x, y + 2, w, h - 4);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 4, y + 2, w - 8, h - 4); ctx.fillRect(x + 2, y + 4, w - 4, h - 8);
  ctx.fillStyle = hi; ctx.fillRect(x + 4, y + 2, w - 8, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 4, y + h - 4, w - 8, 2);
}

export interface Btn { x: number; y: number; w: number; h: number; cb: () => void }

export class UI {
  btns: Btn[] = [];
  hoverX = -1; hoverY = -1;
  begin() { this.btns = []; }
  over(x: number, y: number, w: number, h: number) { return this.hoverX >= x && this.hoverX < x + w && this.hoverY >= y && this.hoverY < y + h; }
  /** Register a clickable area (drawn by caller). */
  area(x: number, y: number, w: number, h: number, cb: () => void) { this.btns.push({ x, y, w, h, cb }); }
  button(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, cb: () => void,
    o: { enabled?: boolean; active?: boolean; size?: number; color?: string; sub?: string } = {}) {
    const en = o.enabled ?? true;
    const hov = en && this.over(x, y, w, h);
    const fill = !en ? '#3e342c' : o.active ? '#3f7a2a' : o.color ?? (hov ? '#75502f' : '#5e4028');
    panel(ctx, x, y, w, h, fill, '#21140c', !en ? '#4e443c' : o.active ? '#6fae3a' : '#916442');
    const sz = o.size ?? 16;
    const cy = y + h / 2 + (o.sub ? -7 : 0);
    txt(ctx, label, x + w / 2, cy, sz, en ? '#fff6e0' : '#8a8078', 'center');
    if (o.sub) txt(ctx, o.sub, x + w / 2, y + h / 2 + 10, 12, en ? C.gold : '#8a8078', 'center');
    if (en) this.btns.push({ x, y, w, h, cb });
  }
  hit(x: number, y: number) {
    for (let i = this.btns.length - 1; i >= 0; i--) {
      const b = this.btns[i];
      if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) { b.cb(); return true; }
    }
    return false;
  }
}
