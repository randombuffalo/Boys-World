import '@fontsource/jersey-10/latin-400.css';
import { W, H, MAP_Y } from './consts';
import { LEVELS } from './levels';
import { Grid } from './grid';
import { ART, C, buildArt, drawSpr, renderMap } from './art';
import { initAudio, sfx, vol } from './audio';
import { playMusic } from './music';
import { UI, txt, panel } from './ui';
import { Game, type AppApi } from './game';
import { CHANNEL, KEY } from './channel';

/** Gold for the staging boss test: roughly what a solid run has by the last wave. */
const BOSS_TEST_GOLD = 1500;

interface Save { unlocked: number; stars: number[] }
function loadSave(): Save {
  try { const s = JSON.parse(localStorage.getItem(KEY('gh.save')) || ''); if (s && typeof s.unlocked === 'number') return s; } catch { /* fresh */ }
  return { unlocked: 1, stars: [0, 0, 0, 0, 0] };
}

class App implements AppApi {
  ui = new UI();
  scene: 'title' | 'levels' | 'game' = 'title';
  game: Game | null = null;
  save = loadSave();
  t = 0;
  titleBg!: HTMLCanvasElement;
  marchers: { x: number; y: number; k: number; f: number }[] = [];
  touch = false;

  init() {
    this.titleBg = renderMap(new Grid(LEVELS[0].map), false, 77);
    for (let i = 0; i < 6; i++) this.marchers.push({ x: -40 - i * 46, y: 470 + (i % 2) * 8, k: i % 4, f: 0 });
  }

  complete(level: number, stars: number) {
    this.save.stars[level] = Math.max(this.save.stars[level] || 0, stars);
    this.save.unlocked = Math.max(this.save.unlocked, Math.min(LEVELS.length, level + 2));
    localStorage.setItem(KEY('gh.save'), JSON.stringify(this.save));
  }
  toLevels() { this.scene = 'levels'; this.game = null; }
  startLevel(i: number) { this.game = new Game(i, this); this.game.touchMode = this.touch; this.scene = 'game'; sfx.chuckle(); }
  /** Staging only: jump to the build phase right before the Jarl's wave, with gold to set up. */
  startBossTest() {
    const L = LEVELS.findIndex(l => l.waves.some(w => w.some(g => g.e === 'jarl')));
    if (L < 0) return;
    this.startLevel(L);
    const g = this.game!;
    const boss = g.def.waves.findIndex(w => w.some(x => x.e === 'jarl'));
    g.wave = boss - 1; g.cleared = boss - 1; g.gold = BOSS_TEST_GOLD; g.intro = false;
    g.toast = { text: `Staging: skipped to the Jarl with ${BOSS_TEST_GOLD} gold. Build, then press NEXT WAVE.`, t: 7 };
  }

  update(dt: number) {
    this.t += dt;
    if (this.scene === 'game' && this.game) this.game.update(dt);
    if (this.scene !== 'game') for (const m of this.marchers) { m.x += 30 * dt; m.f += dt * 4; if (m.x > W + 40) m.x -= W + 320; }
  }
  render(ctx: CanvasRenderingContext2D) {
    this.ui.begin();
    ctx.imageSmoothingEnabled = false;
    if (this.scene === 'game' && this.game) { this.game.render(ctx); return; }
    playMusic('menu');
    // shared backdrop
    ctx.fillStyle = '#14110f'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.titleBg, 0, MAP_Y + 20);
    ctx.fillStyle = 'rgba(10,8,6,0.45)'; ctx.fillRect(0, 0, W, H);
    for (const m of this.marchers) {
      const fr = ART.raider[m.k][1 + (Math.floor(m.f) % 2)];
      drawSpr(ctx, fr, m.x, m.y - Math.abs(Math.sin(m.f * Math.PI)) * 2, { sx: 1.4, sy: 1.4 });
    }
    if (this.scene === 'title') this.renderTitle(ctx); else this.renderLevels(ctx);
    this.ui.button(ctx, W - 150, 10, 140, 40, vol.musicOn() ? '♪ Music: on' : '♪ Music: off', () => vol.setMusicOn(!vol.musicOn()), { size: 14 });
    if (CHANNEL) {
      panel(ctx, 10, 10, 150, 34, '#c0602a', '#3a1a0a', '#ffa060');
      txt(ctx, CHANNEL.toUpperCase() + ' BUILD', 85, 27, 16, '#fff6e0', 'center');
    }
  }
  renderTitle(ctx: CanvasRenderingContext2D) {
    const bob = Math.sin(this.t * 2) * 4;
    txt(ctx, "BOY'S", W / 2, 120 + bob, 84, '#a8d660', 'center', C.out, 700);
    txt(ctx, 'WORLD', W / 2, 200 + bob, 84, C.gold, 'center', C.out, 700);
    txt(ctx, 'The vikings want your shinies. Bonk them.', W / 2, 250, 18, '#fff6e0', 'center');
    // chief + giggling goblins
    const hop = Math.abs(Math.sin(this.t * 5)) * 6;
    drawSpr(ctx, ART.chief[0], W / 2, 420 - hop * 0.5, { sx: 2.6, sy: 2.6 });
    drawSpr(ctx, ART.goblin, W / 2 - 120, 425 - hop, { sx: 2.4, sy: 2.4 });
    drawSpr(ctx, ART.shaman, W / 2 + 120, 425 - Math.abs(Math.sin(this.t * 5 + 1)) * 6, { sx: 2.4, sy: 2.4, flip: true });
    drawSpr(ctx, ART.piles[4], W / 2, 452, { sx: 2, sy: 2 });
    const a = 0.6 + Math.sin(this.t * 4) * 0.4;
    this.ui.button(ctx, W / 2 - 110, 486, 220, 56, 'PLAY', () => { this.scene = 'levels'; sfx.chuckle(); }, { size: 26, active: true });
    ctx.globalAlpha = a; txt(ctx, '(sound on for maximum hehehe)', W / 2, 578, 12, '#c8b090', 'center'); ctx.globalAlpha = 1;
    this.ui.area(0, 0, W, H, () => { this.scene = 'levels'; sfx.chuckle(); });
  }
  renderLevels(ctx: CanvasRenderingContext2D) {
    txt(ctx, 'Choose a Battle', W / 2, 60, 40, '#fff3a8', 'center', C.out, 700);
    const pos = [[150, 230], [320, 330], [480, 210], [640, 330], [810, 230]];
    // dotted trail
    ctx.fillStyle = '#e8d8b8';
    for (let i = 0; i < pos.length - 1; i++) {
      const [x0, y0] = pos[i], [x1, y1] = pos[i + 1];
      for (let k = 1; k < 10; k++) { const f = k / 10; ctx.fillRect(Math.round(x0 + (x1 - x0) * f) - 2, Math.round(y0 + (y1 - y0) * f) - 2, 4, 4); }
    }
    LEVELS.forEach((L, i) => {
      const [x, y] = pos[i];
      const unlocked = i < this.save.unlocked;
      const w = 150, h = 92;
      const hov = unlocked && this.ui.over(x - w / 2, y - h / 2, w, h);
      panel(ctx, x - w / 2, y - h / 2, w, h, !unlocked ? '#3e342c' : hov ? '#75502f' : '#5e4028');
      txt(ctx, String(i + 1), x, y - 26, 22, unlocked ? '#fff3a8' : '#8a8078', 'center', C.out, 700);
      txt(ctx, L.name, x, y + 2, 14, unlocked ? '#fff6e0' : '#8a8078', 'center');
      if (unlocked) {
        for (let s = 0; s < 3; s++) drawSpr(ctx, s < (this.save.stars[i] || 0) ? ART.star : ART.starEmpty, x - 22 + s * 22, y + 28, { sx: 1.3, sy: 1.3 });
        this.ui.area(x - w / 2, y - h / 2, w, h, () => this.startLevel(i));
      } else txt(ctx, 'locked', x, y + 28, 12, '#8a8078', 'center');
      if (i === 4) drawSpr(ctx, ART.jarlSit, x + 58, y - 34, { sx: 0.9, sy: 0.9 });
    });
    this.ui.button(ctx, 20, H - 70, 120, 48, '← Back', () => { this.scene = 'title'; });
    if (CHANNEL === 'staging')
      this.ui.button(ctx, W / 2 - 130, H - 70, 260, 48, 'Test the Jarl (staging)', () => this.startBossTest(), { size: 15, color: '#8a3a2a' });
    // playtest tools: staging site only
    if (CHANNEL === 'staging' && this.save.unlocked < LEVELS.length)
      this.ui.button(ctx, W - 230, H - 70, 210, 48, 'Unlock all (playtest)', () => { this.save.unlocked = LEVELS.length; localStorage.setItem(KEY('gh.save'), JSON.stringify(this.save)); }, { size: 13 });
  }

  tap(x: number, y: number, touch: boolean) {
    this.touch = touch;
    if (this.ui.hit(x, y)) { sfx.click(); return; }
    if (this.scene === 'game' && this.game) this.game.tap(x, y, touch);
  }
  hover(x: number, y: number) { this.ui.hoverX = x; this.ui.hoverY = y; if (this.game && this.scene === 'game') this.game.hover(x, y); }
  key(k: string, repeat = false) {
    if (this.scene === 'game' && this.game) this.game.key(k, repeat);
    else if (this.scene === 'title' && (k === ' ' || k === 'enter')) this.scene = 'levels';
  }
  keyUp(k: string) { this.game?.keyUp(k); }
  rightClick() { if (this.game && this.scene === 'game') this.game.cancel(); }
}

async function boot() {
  if (CHANNEL) document.title = `[${CHANNEL.toUpperCase()}] ${document.title}`;
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const fit = () => {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = `${Math.floor(W * s)}px`; canvas.style.height = `${Math.floor(H * s)}px`;
  };
  fit(); window.addEventListener('resize', fit);
  try { await Promise.race([document.fonts.load('22px "Jersey 10"'), new Promise(r => setTimeout(r, 1500))]); } catch { /* fallback font */ }
  buildArt();
  const app = new App(); app.init();
  (window as unknown as { app: App }).app = app;

  const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault(); initAudio();
    if (e.button === 2) { app.rightClick(); return; }
    const p = local(e); app.hover(p.x, p.y); app.tap(p.x, p.y, e.pointerType !== 'mouse');
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const p = local(e); app.hover(p.x, p.y); } });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    initAudio();
    const k = e.key.toLowerCase();
    if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
    app.key(k, e.repeat);
  });
  window.addEventListener('keyup', e => app.keyUp(e.key.toLowerCase()));
  window.addEventListener('blur', () => app.game?.keys.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.game && !app.game.over && !app.game.intro) app.game.paused = true; });

  let last = performance.now(), acc = 0;
  const STEP = 1 / 60;
  const frame = (now: number) => {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= STEP) { app.update(STEP); acc -= STEP; }
    app.render(ctx);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
boot();
