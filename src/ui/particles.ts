// One full-screen canvas for every particle: dust, rock debris, sparks, embers, shards.
// Pure colour, additive glow for hot things. Pooled, capped, paused when idle.
import { settings } from '../core/store.ts';

type Shape = 'dot' | 'rock' | 'spark' | 'shard' | 'ember';

interface P {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; rot: number; vr: number;
  color: string; shape: Shape; g: number; drag: number; glow: boolean; fade: number;
}

export interface Burst {
  x: number; y: number; count: number; colors: string[];
  speed?: [number, number]; angle?: [number, number]; // degrees, 0 = right, -90 = up
  size?: [number, number]; life?: [number, number]; gravity?: number; drag?: number;
  shape?: Shape; glow?: boolean; spreadX?: number; spreadY?: number;
}

const MAX = 1400;
const pool: P[] = [];
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let dpr = 1;
let running = false;
let last = 0;
const emitters = new Set<{ tick: (dt: number) => void }>();

const r = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function initParticles(root: HTMLElement) {
  canvas = document.createElement('canvas');
  canvas.className = 'particle-canvas';
  root.append(canvas);
  ctx = canvas.getContext('2d')!;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
  };
  resize();
  addEventListener('resize', resize);
}

function wake() {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}

export function burst(b: Burst) {
  const n = settings.reducedMotion ? Math.ceil(b.count * 0.3) : b.count;
  const [s0, s1] = b.speed ?? [120, 420];
  const [a0, a1] = b.angle ?? [0, 360];
  const [z0, z1] = b.size ?? [2, 5];
  const [l0, l1] = b.life ?? [0.5, 1.2];
  for (let i = 0; i < n && pool.length < MAX; i++) {
    const a = (r(a0, a1) * Math.PI) / 180;
    const sp = r(s0, s1);
    const life = r(l0, l1);
    pool.push({
      x: b.x + r(-1, 1) * (b.spreadX ?? 0), y: b.y + r(-1, 1) * (b.spreadY ?? 0),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life, max: life, size: r(z0, z1), rot: r(0, 6.28), vr: r(-8, 8),
      color: pick(b.colors), shape: b.shape ?? 'dot', g: b.gravity ?? 600, drag: b.drag ?? 1.2,
      glow: b.glow ?? false, fade: 1,
    });
  }
  wake();
}

/** Continuous emitter (embers, falling dust). Returns a stop function. */
export function stream(rate: number, make: () => Burst): () => void {
  let acc = 0;
  const e = {
    tick: (dt: number) => {
      acc += dt * rate * (settings.reducedMotion ? 0.3 : 1);
      while (acc >= 1) {
        acc -= 1;
        burst({ ...make(), count: 1 });
      }
    },
  };
  emitters.add(e);
  wake();
  return () => emitters.delete(e);
}

export function clearParticles() {
  pool.length = 0;
  emitters.clear();
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const e of emitters) e.tick(dt);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = pool.length - 1; i >= 0; i--) {
    const p = pool[i];
    p.life -= dt;
    if (p.life <= 0 || p.y > innerHeight + 40) {
      pool[i] = pool[pool.length - 1];
      pool.pop();
      continue;
    }
    const k = Math.exp(-p.drag * dt);
    p.vx *= k;
    p.vy = p.vy * k + p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const t = p.life / p.max;
    ctx.globalAlpha = Math.min(1, t * 2.2);
    ctx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
    ctx.fillStyle = p.color;
    const s = p.size;
    switch (p.shape) {
      case 'spark': {
        const len = Math.min(26, Math.hypot(p.vx, p.vy) * 0.035 + 2);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillRect(-len, -s * 0.35, len, s * 0.7);
        ctx.restore();
        break;
      }
      case 'rock':
      case 'shard': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        if (p.shape === 'rock') {
          ctx.moveTo(-s, -s * 0.6); ctx.lineTo(s * 0.7, -s); ctx.lineTo(s, s * 0.5); ctx.lineTo(-s * 0.4, s);
        } else {
          ctx.moveTo(0, -s * 1.6); ctx.lineTo(s * 0.6, 0); ctx.lineTo(0, s * 1.6); ctx.lineTo(-s * 0.6, 0);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'ember': {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 3);
        g.addColorStop(0, p.color);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.fillRect(p.x - s * 3, p.y - s * 3, s * 6, s * 6);
        break;
      }
      default:
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * (0.4 + 0.6 * t), 0, 6.283);
        ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (pool.length || emitters.size) requestAnimationFrame(frame);
  else {
    running = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

// ---------------------------------------------------------------- presets

export const fx = {
  dust(x: number, y: number, color = '#c9c0e6', n = 26) {
    burst({ x, y, count: n, colors: [color, '#ffffff'], speed: [60, 260], angle: [180, 360], size: [2, 6], life: [0.5, 1.1], gravity: 220, drag: 3 });
  },
  debris(x: number, y: number, colors: string[], n = 30, up = true) {
    burst({ x, y, count: n, colors, shape: 'rock', speed: [180, 560], angle: up ? [200, 340] : [0, 360], size: [2.5, 7], life: [0.7, 1.4], gravity: 1300, drag: 0.6, spreadX: 30 });
  },
  sparks(x: number, y: number, colors: string[], n = 40) {
    burst({ x, y, count: n, colors, shape: 'spark', glow: true, speed: [300, 900], size: [1.5, 3], life: [0.3, 0.8], gravity: 900, drag: 2 });
  },
  shards(x: number, y: number, colors: string[], n = 34) {
    burst({ x, y, count: n, colors, shape: 'shard', glow: true, speed: [200, 700], size: [2.5, 6], life: [0.6, 1.3], gravity: 700, drag: 1.4 });
  },
  lavaSplash(x: number, y: number, n = 70) {
    burst({ x, y, count: n, colors: ['#ffd24a', '#ff9a2e', '#ff5a1a', '#ff2e12'], shape: 'dot', glow: true, speed: [250, 900], angle: [205, 335], size: [3, 8], life: [0.8, 1.6], gravity: 1400, drag: 0.5, spreadX: 40 });
    burst({ x, y, count: n / 2, colors: ['#fff3b0', '#ffb347'], shape: 'spark', glow: true, speed: [400, 1100], angle: [200, 340], size: [1.5, 3], life: [0.4, 0.9], gravity: 900 });
  },
  /** Rising embers across a rect, until stopped. */
  embers(rect: () => DOMRect, rate = 30, colors = ['#ffb347', '#ff7a2f', '#ffd24a']) {
    return stream(rate, () => {
      const b = rect();
      return { x: b.left + Math.random() * b.width, y: b.bottom - Math.random() * 20, count: 1, colors, shape: 'ember' as Shape, glow: true, speed: [40, 140], angle: [250, 290], size: [1.5, 3.5], life: [1.2, 2.6], gravity: -60, drag: 0.4 };
    });
  },
  confetti(x: number, y: number, colors: string[], n = 90) {
    burst({ x, y, count: n, colors, shape: 'shard', speed: [300, 950], angle: [200, 340], size: [3, 6], life: [1.2, 2.2], gravity: 900, drag: 1.1 });
  },
};
