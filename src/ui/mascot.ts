// ODDO: the game's mascot, a one-eyed lemon blob in a miner's hat (art made with ChatGPT,
// public/art/oddo/*.webp). Four poses swap in; GSAP gives him squash, hops and an idle bob.
import gsap from 'gsap';
import { reduced } from './dom.ts';

export type Pose = 'idle' | 'cheer' | 'shock' | 'sad';
const POSES: Pose[] = ['idle', 'cheer', 'shock', 'sad'];
const src = (p: Pose) => `${import.meta.env.BASE_URL}art/oddo/${p}.webp`;

// warm the cache so a pose swap never flashes empty
for (const p of POSES) {
  const i = new Image();
  i.src = src(p);
}

export class Oddo {
  el: HTMLElement;
  private body: HTMLElement;
  private imgs = new Map<Pose, HTMLImageElement>();
  private idleTl?: gsap.core.Tween;
  private pose: Pose = 'idle';
  private poseTimer = 0;

  constructor(cls = '') {
    this.el = document.createElement('div');
    this.el.className = 'oddo ' + cls;
    this.el.innerHTML = '<div class="oddo-glow"></div><div class="oddo-shadow"></div>';
    this.body = document.createElement('div');
    this.body.className = 'oddo-body';
    for (const p of POSES) {
      const img = document.createElement('img');
      img.src = src(p);
      img.alt = p === 'idle' ? 'Oddo' : '';
      img.draggable = false;
      img.className = 'oddo-pose' + (p === 'idle' ? ' on' : '');
      this.imgs.set(p, img);
      this.body.append(img);
    }
    this.el.append(this.body);
    gsap.set(this.body, { transformOrigin: '50% 100%' });
    this.idle();
  }

  setPose(p: Pose, holdMs = 0) {
    window.clearTimeout(this.poseTimer);
    if (p !== this.pose) {
      this.imgs.get(this.pose)!.classList.remove('on');
      this.imgs.get(p)!.classList.add('on');
      this.pose = p;
    }
    if (holdMs) this.poseTimer = window.setTimeout(() => this.setPose('idle'), holdMs);
  }

  idle() {
    this.idleTl?.kill();
    if (reduced()) return;
    this.idleTl = gsap.to(this.body, { y: -5, scaleY: 1.03, scaleX: 0.98, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

  /** Lean towards something: dx in -1..1. */
  look(dx: number, _dy = 0) {
    if (reduced()) return;
    gsap.to(this.el, { rotation: dx * 6, duration: 0.4, ease: 'power3.out' });
  }

  glow(color: string | null) {
    this.el.style.setProperty('--glow', color ?? 'transparent');
    this.el.classList.toggle('glowing', !!color);
  }

  /** React to a result. level: 0 surface .. 5 core, -1 invalid, -2 time up. */
  react(level: number) {
    const b = this.body;
    if (level === -1) {
      this.setPose('shock', 900);
      if (!reduced()) gsap.fromTo(b, { x: -8 }, { x: 0, duration: 0.6, ease: 'elastic.out(1.2, 0.25)' });
      return;
    }
    if (level === -2 || level === 0) {
      this.setPose('sad', 2600);
      if (!reduced())
        gsap.timeline()
          .to(b, { scaleY: 0.86, scaleX: 1.1, duration: 0.25, ease: 'power2.out' })
          .to(b, { scaleY: 1, scaleX: 1, duration: 0.9, ease: 'elastic.out(1, 0.4)' });
      return;
    }
    this.setPose(level >= 4 ? 'shock' : 'cheer', 2400);
    if (level >= 4) gsap.delayedCall(0.7, () => this.setPose('cheer', 2200));
    if (reduced()) return;
    this.idleTl?.pause();
    const height = [0, 16, 26, 38, 54, 72][level];
    const tl = gsap.timeline({ onComplete: () => this.idleTl?.restart() });
    tl.to(b, { scaleY: 0.78, scaleX: 1.18, duration: 0.12, ease: 'power2.in' })
      .to(b, { y: -height, scaleY: 1.12, scaleX: 0.92, duration: 0.3, ease: 'power3.out' })
      .to(b, { y: 0, scaleY: 1, scaleX: 1, duration: 0.3, ease: 'power2.in' })
      .to(b, { scaleY: 0.86, scaleX: 1.12, duration: 0.08 })
      .to(b, { scaleY: 1, scaleX: 1, duration: 0.6, ease: 'elastic.out(1.1, 0.35)' });
    if (level >= 5) tl.to(b, { rotation: 360, duration: 0.7, ease: 'back.inOut(1.6)' }, 0.14).set(b, { rotation: 0 });
  }

  /** Shared-screen hop used on the title. */
  hop() {
    this.react(1);
  }

  destroy() {
    this.idleTl?.kill();
    window.clearTimeout(this.poseTimer);
    gsap.killTweensOf([this.el, this.body]);
  }
}
