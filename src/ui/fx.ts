import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { reduced } from './dom.ts';

let fire: confetti.CreateTypes | null = null;
let layer: HTMLElement;

export function initFx(root: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  layer = document.createElement('div');
  layer.className = 'fx-layer';
  root.append(layer, canvas);
  fire = confetti.create(canvas, { resize: true, useWorker: true });
}

const RAINBOW = ['#ffd24a', '#ff6a5c', '#4f9dff', '#47c99c', '#8ce9ff', '#ffffff'];

export function burst(colors: string[], power: 1 | 2 | 3, origin = { x: 0.5, y: 0.45 }) {
  if (!fire) return;
  const n = reduced() ? 20 : [40, 90, 160][power - 1];
  void fire({
    particleCount: n,
    spread: 70 + power * 20,
    startVelocity: 28 + power * 9,
    gravity: 0.95,
    ticks: 220,
    scalar: 0.9 + power * 0.12,
    colors,
    origin,
    shapes: ['circle', 'square'],
    disableForReducedMotion: false,
  });
}

export function unicornRain() {
  if (!fire) return;
  const star = confetti.shapeFromText ? confetti.shapeFromText({ text: '✦', scalar: 2 }) : undefined;
  const shapes = star ? [star, 'circle' as const] : ['circle' as const];
  if (reduced()) {
    void fire({ particleCount: 40, spread: 100, colors: RAINBOW, origin: { y: 0.4 } });
    return;
  }
  const end = Date.now() + 1400;
  const frame = () => {
    void fire!({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: RAINBOW, shapes, scalar: 1.3, startVelocity: 55 });
    void fire!({ particleCount: 5, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: RAINBOW, shapes, scalar: 1.3, startVelocity: 55 });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
  void fire({ particleCount: 140, spread: 160, startVelocity: 45, origin: { y: 0.45 }, colors: RAINBOW, shapes, scalar: 1.2, ticks: 260 });
}

/** Full-screen soft radial flash in a pure colour. */
export function flash(color: string, strength = 0.55) {
  const d = document.createElement('div');
  d.className = 'flash';
  d.style.setProperty('--c', color);
  layer.append(d);
  gsap.fromTo(d, { opacity: reduced() ? strength * 0.4 : strength }, { opacity: 0, duration: 0.7, ease: 'power2.out', onComplete: () => d.remove() });
}

/** Expanding ring from the centre of an element. */
export function shockwave(target: HTMLElement, color: string, scale = 6) {
  if (reduced()) return;
  const r = target.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'shock';
  d.style.setProperty('--c', color);
  d.style.left = `${r.left + r.width / 2}px`;
  d.style.top = `${r.top + r.height / 2}px`;
  layer.append(d);
  gsap.fromTo(d, { scale: 0.2, opacity: 1 }, { scale, opacity: 0, duration: 0.8, ease: 'expo.out', onComplete: () => d.remove() });
}

/** Small decaying camera shake (kept gentle: big shakes read as broken). */
export function shake(el: HTMLElement, amount = 6, duration = 0.45) {
  if (reduced()) return;
  const o = { t: 1 };
  gsap.to(o, {
    t: 0,
    duration,
    ease: 'power2.out',
    onUpdate: () => {
      const a = amount * o.t;
      gsap.set(el, { x: (Math.random() * 2 - 1) * a, y: (Math.random() * 2 - 1) * a, rotation: (Math.random() * 2 - 1) * a * 0.08 });
    },
    onComplete: () => gsap.set(el, { x: 0, y: 0, rotation: 0 }),
  });
}

/** "+42" text that flies from one element to another. */
export function flyText(text: string, from: HTMLElement, to: HTMLElement, color: string, onArrive?: () => void) {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'fly';
  d.textContent = text;
  d.style.color = color;
  d.style.left = `${a.left + a.width / 2}px`;
  d.style.top = `${a.top + a.height / 2}px`;
  layer.append(d);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const tl = gsap.timeline({ onComplete: () => (d.remove(), onArrive?.()) });
  if (reduced()) {
    tl.to(d, { opacity: 0, duration: 0.2 });
    return;
  }
  tl.fromTo(d, { scale: 0.4, xPercent: -50, yPercent: -50 }, { scale: 1.3, duration: 0.25, ease: 'back.out(3)' })
    .to(d, { x: dx, y: dy, scale: 0.6, duration: 0.55, ease: 'power3.in' })
    .to(d, { opacity: 0, duration: 0.08 });
}

/** Tween a number in an element's text. */
export function countUp(el: HTMLElement, from: number, to: number, duration = 0.8, onTick?: () => void) {
  const o = { v: from };
  let last = from;
  let lastTick = 0; // the tick sound is capped to ~12 a second, or it buzzes like a loop
  if (reduced()) {
    el.textContent = String(to);
    return gsap.to({}, { duration: 0 });
  }
  return gsap.to(o, {
    v: to,
    duration,
    ease: 'power2.out',
    onUpdate: () => {
      const v = Math.round(o.v);
      if (v !== last) {
        last = v;
        el.textContent = String(v);
        const now = performance.now();
        if (now - lastTick > 85) {
          lastTick = now;
          onTick?.();
        }
      }
    },
  });
}
