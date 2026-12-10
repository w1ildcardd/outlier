// Drifting specks behind everything. Light: one canvas, ~60 dots, paused when hidden.
import { settings } from '../core/store.ts';

const COLORS = ['#ffd84d', '#ff4fa3', '#8f7dff', '#35e8c6', '#ffffff'];

export function initBackground(root: HTMLElement) {
  const c = document.createElement('canvas');
  c.className = 'bg-canvas';
  root.prepend(c);
  const ctx = c.getContext('2d')!;
  let w = 0, h = 0, dpr = 1;
  const dots = Array.from({ length: 60 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.6 + Math.random() * 2.2,
    vx: (Math.random() - 0.5) * 0.004,
    vy: -0.002 - Math.random() * 0.006,
    tw: Math.random() * Math.PI * 2,
    c: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = c.width = innerWidth * dpr;
    h = c.height = innerHeight * dpr;
  };
  resize();
  addEventListener('resize', resize);
  let last = performance.now();
  const draw = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    const still = settings.reducedMotion;
    for (const d of dots) {
      if (!still) {
        d.x += d.vx * dt * 6;
        d.y += d.vy * dt * 6;
        d.tw += dt * 1.5;
        if (d.y < -0.02) (d.y = 1.02), (d.x = Math.random());
        if (d.x < -0.02) d.x = 1.02;
        if (d.x > 1.02) d.x = -0.02;
      }
      ctx.globalAlpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(d.tw));
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x * w, d.y * h, d.r * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
