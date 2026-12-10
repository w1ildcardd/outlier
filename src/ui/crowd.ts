// THE PANEL: 100 grey blobs, each standing for 10 of the 1000 people asked.
import gsap from 'gsap';
import { play } from '../core/audio.ts';
import { reduced } from './dom.ts';

const N = 100;

export class Crowd {
  el: HTMLElement;
  grid: HTMLElement;
  blobs: HTMLElement[] = [];
  private sweep: HTMLElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'crowd';
    this.grid = document.createElement('div');
    this.grid.className = 'crowd-grid';
    for (let i = 0; i < N; i++) {
      const b = document.createElement('div');
      b.className = 'blob';
      b.style.setProperty('--d', `${(Math.random() * -2.4).toFixed(2)}s`);
      b.style.setProperty('--hue', `${Math.floor(Math.random() * 30) - 15}`);
      b.innerHTML = '<i></i><i></i>';
      this.grid.append(b);
      this.blobs.push(b);
    }
    this.sweep = document.createElement('div');
    this.sweep.className = 'crowd-sweep';
    this.el.append(this.grid, this.sweep);
  }

  /** [rows, cols] of the grid as laid out now (10x10 on phones, 5x20 wider). */
  private dims(): [number, number] {
    const cols = getComputedStyle(this.grid).gridTemplateColumns.split(' ').length || 10;
    return [Math.ceil(N / cols), cols];
  }

  /** All eyes look a direction: dx, dy in -1..1. */
  look(dx: number, dy: number) {
    this.el.style.setProperty('--lx', `${dx * 2.2}px`);
    this.el.style.setProperty('--ly', `${dy * 2}px`);
  }

  reset() {
    gsap.killTweensOf(this.blobs);
    for (const b of this.blobs) {
      b.classList.remove('lit', 'dim', 'gasp');
      b.style.removeProperty('--c');
      gsap.set(b, { clearProps: 'transform,opacity' });
    }
    this.look(0, -1);
  }

  /** A light sweeps across the panel while it "thinks". */
  async scan(duration = 1.1) {
    if (reduced()) {
      await wait(250);
      return;
    }
    gsap.fromTo(this.sweep, { xPercent: -120, opacity: 1 }, { xPercent: 820, duration, ease: 'power1.inOut' });
    let ticks = 0;
    gsap.to(this.blobs, {
      y: -5,
      duration: 0.12,
      yoyo: true,
      repeat: 1,
      ease: 'power1.out',
      stagger: {
        grid: this.dims(),
        axis: 'x',
        from: 'start',
        amount: duration * 0.85,
        onStart: () => {
          if (ticks++ % 10 === 0) play('scan', { rate: 0.9 + ticks / 60 });
        },
      },
    });
    await wait(duration * 1000);
  }

  /**
   * Light up `n` blobs in `color` (the people who gave your answer). Positions come from
   * `seed` so the same answer always lights the same blobs.
   */
  async light(n: number, color: string, seed: number) {
    const order = shuffled(N, seed);
    const pick = order.slice(0, n).map((i) => this.blobs[i]);
    const rest = order.slice(n).map((i) => this.blobs[i]);
    for (const b of rest) b.classList.add('dim');
    if (!n) return;
    const r = reduced();
    let pops = 0;
    for (const b of pick) b.style.setProperty('--c', color);
    if (r) {
      for (const b of pick) b.classList.add('lit');
      return;
    }
    const total = Math.min(1.2, 0.08 + n * 0.02);
    await new Promise<void>((done) => {
      gsap.fromTo(
        pick,
        { scale: 0.6 },
        {
          scale: 1,
          duration: 0.5,
          ease: 'elastic.out(1.3, 0.45)',
          stagger: {
            amount: total,
            onStart: function (this: gsap.core.Tween) {
              (this.targets()[0] as HTMLElement).classList.add('lit');
              if (pops++ < 14) play('pop', { rate: 0.85 + Math.random() * 0.5, vol: 0.7 });
            },
          },
          onComplete: () => done(),
        },
      );
    });
  }

  /** Nobody said it: the whole panel turns to stare at Oddo, gasps. */
  async gasp() {
    this.look(1, 0);
    for (const b of this.blobs) b.classList.add('gasp');
    if (reduced()) return;
    await new Promise<void>((done) =>
      gsap.fromTo(
        this.blobs,
        { y: 0 },
        { y: -8, duration: 0.16, yoyo: true, repeat: 1, ease: 'power2.out', stagger: { grid: this.dims(), from: 'end', amount: 0.4 }, onComplete: done },
      ),
    );
  }

  /** Lit blobs cheer. */
  cheer() {
    if (reduced()) return;
    const lit = this.blobs.filter((b) => b.classList.contains('lit'));
    gsap.to(lit, { y: -7, duration: 0.18, yoyo: true, repeat: 3, ease: 'sine.inOut', stagger: 0.02 });
  }
}

export function wait(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function shuffled(n: number, seed: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  let s = seed >>> 0 || 1;
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
