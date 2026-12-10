// THE DIVE: a cross-section of the earth. Your word plunges down through rock layers; the rarer
// the answer, the more layers it breaks. It pauses at every boundary (will it break through?),
// cracks through with debris and a shake, and the screen darkens the deeper it goes. The rarest
// answers reach MAGMA and the molten CORE.
import gsap from 'gsap';
import { TIERS, type Tier } from '../core/rarity.ts';
import { play } from '../core/audio.ts';
import { reduced, h } from './dom.ts';
import { fx, stream } from './particles.ts';
import { shake } from './fx.ts';

const DECOR: Record<string, string> = {
  surface: '<i class="grass"></i>',
  bedrock: '<i class="strata-lines"></i>',
  cavern: '<i class="cave c1"></i><i class="cave c2"></i><i class="cave c3"></i>',
  crystal: '<i class="xtal x1"></i><i class="xtal x2"></i><i class="xtal x3"></i><i class="xtal x4"></i><i class="xtal x5"></i>',
  magma: '<svg class="veins" viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M0 120 L60 100 L110 140 L170 90 L230 130 L300 80 L360 120 L400 100"/><path d="M20 180 L90 160 L150 185 L220 150 L290 175 L380 150"/><path d="M110 140 L120 190 M230 130 L250 60 M300 80 L320 20"/></svg>',
  core: '<i class="molten"></i><i class="molten m2"></i>',
};

// Painted backgrounds (ChatGPT, in the wizard's style): public/art/bg/<sky|tier id>.webp.
// The CSS-drawn world stays underneath until every picture has loaded, and if any fails.
const ART = ['sky', ...TIERS.map((t) => t.id)];
// Absolute: a url() inside a CSS variable resolves against the stylesheet that uses it
// (assets/ in the build), not the page, so a relative BASE_URL ('./') would 404 on Pages.
const artUrl = (id: string) => new URL(`${import.meta.env.BASE_URL}art/bg/${id}.webp`, document.baseURI).href;
const artReady = Promise.all(
  ART.map(
    (id) =>
      new Promise<boolean>((done) => {
        const i = new Image();
        i.onload = () => done(true);
        i.onerror = () => done(false);
        i.src = artUrl(id);
      }),
  ),
).then((ok) => ok.every(Boolean));

export class Shaft {
  el: HTMLElement;
  private world: HTMLElement;
  private layers: HTMLElement[] = [];
  private probe: HTMLElement;
  private probeText: HTMLElement;
  private veil: HTMLElement;
  private y = 0;
  private cam = 0;
  private stops: (() => void)[] = [];
  /** Screen overlay (question, answer box) that fades back while the word dives. */
  dim: HTMLElement | null = null;
  /** Where the camera keeps the word, as a fraction of the screen height. */
  focus = 0.46;

  constructor() {
    this.world = h('div.shaft-world');
    this.world.append(h('div.shaft-sky', { style: { '--art': `url("${artUrl('sky')}")` } }, h('div.shaft-sky-glow')));
    TIERS.forEach((t, i) => {
      const layer = h(
        'div.layer',
        { class: `layer l-${t.id}`, style: { '--c': t.color, '--d': t.deep, '--art': `url("${artUrl(t.id)}")` } },
        h('div.layer-decor', { html: DECOR[t.id] }),
        h('div.layer-label', {}, h('b', {}, t.name), h('span', {}, i === 5 ? 'almost nobody knows it' : i === 0 ? `${t.min}+ of 1,000` : `${t.min}–${t.max} of 1,000`)),
        h('div.layer-edge'),
      );
      this.layers.push(layer);
      this.world.append(layer);
    });
    this.probeText = h('span');
    this.probe = h('div.probe', {}, h('i.probe-trail'), this.probeText);
    this.world.append(this.probe);
    this.veil = h('div.shaft-veil');
    this.el = h('div.shaft', {}, this.world, this.veil);
    void artReady.then((ok) => ok && this.el.classList.add('art'));
    this.reset();
  }

  // geometry (px), read from the live size so it works at any screen size
  private get vh() { return this.el.clientHeight || 420; }
  /** How much of the screen is sky above the surface. */
  skyFrac = 0.42;
  private get sky() { return Math.round(this.vh * this.skyFrac); }
  private get lh() { return Math.round(this.vh * 0.6); }
  private top(i: number) { return this.sky + i * this.lh; }

  private layout() {
    this.world.style.setProperty('--sky', `${this.sky}px`);
    this.world.style.setProperty('--lh', `${this.lh}px`);
  }

  private follow = () => {
    const maxCam = this.top(TIERS.length) - this.vh;
    const target = Math.max(0, Math.min(maxCam, this.y - this.vh * this.focus));
    this.cam += (target - this.cam) * (reduced() ? 1 : 0.22);
    gsap.set(this.world, { y: -this.cam });
    gsap.set(this.probe, { y: this.y });
  };

  reset() {
    this.stops.forEach((s) => s());
    this.stops = [];
    gsap.ticker.remove(this.follow);
    this.layout();
    this.y = this.sky * 0.8;
    this.cam = 0;
    gsap.set(this.world, { y: 0 });
    gsap.set(this.probe, { y: this.y, opacity: 0 });
    this.probe.className = 'probe';
    this.layers.forEach((l) => l.classList.remove('passed', 'here'));
    gsap.set(this.veil, { opacity: 0 });
    if (this.dim) gsap.set(this.dim, { opacity: 1 });
    this.el.classList.remove('hot', 'molten', 'done');
  }

  private darken(level: number, d = 0.5) {
    const v = [0, 0.12, 0.26, 0.4, 0.52, 0.62][level] ?? 0.62;
    gsap.to(this.veil, { opacity: v * 1.3, duration: d });
    if (this.dim) gsap.to(this.dim, { opacity: 1 - v * 0.9, duration: d });
  }

  private probeRect() {
    return this.probe.getBoundingClientRect();
  }

  private async move(to: number, duration: number, ease: string) {
    await gsap.to(this, { y: to, duration: reduced() ? Math.min(duration, 0.12) : duration, ease });
  }

  /** Wobble at a boundary: the suspense beat. */
  private async hesitate(seconds: number) {
    if (reduced()) return;
    play('rumble', { vol: 0.5 + seconds });
    const r = this.probeRect();
    fx.dust(r.left + r.width / 2, r.bottom, '#d9cbb5', 8);
    await gsap.fromTo(this.probe, { x: -3 }, { x: 3, duration: 0.05, repeat: Math.round(seconds / 0.05), yoyo: true, ease: 'none', onComplete: () => { gsap.set(this.probe, { x: 0 }); } });
  }

  private crack(i: number) {
    const t = TIERS[i];
    const r = this.probeRect();
    const x = r.left + r.width / 2;
    const yb = r.bottom;
    this.layers[i - 1]?.classList.add('passed');
    this.layers[i].classList.add('here');
    play('crack', { rate: 1.1 - i * 0.05 });
    fx.debris(x, yb, [t.deep, t.color, '#1c1a17'], 18 + i * 6);
    if (i >= 3) fx.sparks(x, yb, [t.color, '#ffffff'], 16 + i * 4);
    const edge = this.layers[i].querySelector('.layer-edge') as HTMLElement;
    gsap.fromTo(edge, { opacity: 1, scaleX: 0.2 }, { opacity: 0, scaleX: 1.4, duration: 0.6, ease: 'expo.out' });
    shake(this.el, 2 + i, 0.25);
    this.darken(i, 0.35);
  }

  /** Run the dive for `word` to the tier at `level` (0..5). Resolves after the landing impact. */
  async dive(word: string, level: number, shakeRoot: HTMLElement): Promise<void> {
    this.reset();
    this.probeText.textContent = word;
    gsap.ticker.add(this.follow);
    const T = TIERS;
    // drop in
    gsap.fromTo(this.probe, { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2)' });
    await new Promise((r) => setTimeout(r, reduced() ? 50 : 380));
    play('dive_whoosh');
    this.probe.classList.add('falling');
    // hit the surface
    await this.move(this.top(0) + 6, 0.38, 'power2.in');
    this.layers[0].classList.add('here');
    let r = this.probeRect();
    fx.dust(r.left + r.width / 2, r.bottom, T[0].color, 22);
    play('impact_small', { vol: 0.7 });
    const pauses = [0, 0.2, 0.3, 0.42, 0.58, 0.85];
    for (let i = 1; i <= level; i++) {
      // fall through layer i-1 towards boundary i, faster each layer
      await this.move(this.top(i) - 18, Math.max(0.28, 0.6 - i * 0.05), 'power1.in');
      await this.hesitate(pauses[i]);
      this.crack(i);
    }
    // the fake-out: try the next boundary and fail (except at the core)
    if (level < T.length - 1) {
      await this.move(this.top(level + 1) - 22, 0.5, 'power2.out');
      await this.hesitate(0.25 + level * 0.05);
      this.probe.classList.remove('falling');
      r = this.probeRect();
      fx.dust(r.left + r.width / 2, r.bottom, T[level].color, 14);
      play('impact_small', { rate: 0.8 });
      await this.move(this.top(level + 1) - 30, 0.25, 'back.out(3)');
    } else {
      await this.move(this.top(level) + this.lh * 0.55, 0.7, 'power3.out');
      this.probe.classList.remove('falling');
    }
    this.probe.classList.add('landed', `t-${T[level].id}`);
    this.probe.style.setProperty('--c', T[level].color);
    await this.impact(level, shakeRoot);
  }

  private async impact(level: number, shakeRoot: HTMLElement) {
    const t: Tier = TIERS[level];
    const r = this.probeRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const shaftRect = () => this.el.getBoundingClientRect();
    gsap.fromTo(this.probe, { scale: 1.35 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1.2,0.4)' });
    switch (level) {
      case 0:
        fx.dust(x, r.bottom, t.color, 18);
        break;
      case 1:
        fx.dust(x, r.bottom, t.color, 30);
        fx.debris(x, r.bottom, [t.color, t.deep], 16);
        play('impact_small');
        shake(shakeRoot, 3, 0.3);
        break;
      case 2:
        fx.debris(x, r.bottom, [t.color, t.deep, '#ffffff'], 34);
        fx.sparks(x, y, [t.color, '#ffffff'], 24);
        play('impact_small');
        shake(shakeRoot, 4, 0.35);
        break;
      case 3:
        fx.shards(x, y, [t.color, '#ffffff', '#b8f1ff'], 60);
        fx.sparks(x, y, [t.color, '#ffffff'], 40);
        play('sparkle');
        play('impact_big', { vol: 0.6 });
        shake(shakeRoot, 5, 0.4);
        break;
      case 4:
        this.el.classList.add('hot');
        fx.lavaSplash(x, r.bottom, 80);
        play('lava');
        play('impact_big');
        shake(shakeRoot, 8, 0.55);
        this.stops.push(fx.embers(shaftRect, 26));
        break;
      case 5: {
        this.el.classList.add('hot', 'molten');
        this.stops.push(fx.embers(shaftRect, 50, ['#fff3b0', '#ffd24a', '#ff9a2e', '#ff5a1a']));
        fx.lavaSplash(x, y, 120);
        fx.sparks(x, y, ['#fff3b0', '#ffd24a'], 70);
        shake(shakeRoot, 11, 0.7);
        break;
      }
    }
  }

  /** Black out the world (CORE build-up); `undim` brings the overlay and world back. */
  blackout(opacity = 0.95, d = 0.25) {
    gsap.to(this.veil, { opacity, duration: d });
    if (this.dim) gsap.to(this.dim, { opacity: 0.1, duration: d });
  }
  undim(delay = 0.4) {
    gsap.to(this.veil, { opacity: 0.25, duration: 0.8, delay });
    if (this.dim) gsap.to(this.dim, { opacity: 1, duration: 0.5, delay });
  }

  /** Full-screen embers while the molten core erupts (stops itself). */
  eruptionEmbers(ms = 2200) {
    const stop = stream(140, () => ({
      x: Math.random() * innerWidth, y: innerHeight + 10, count: 1,
      colors: ['#fff3b0', '#ffd24a', '#ff9a2e', '#ff5a1a'], shape: 'ember', glow: true,
      speed: [260, 620], angle: [255, 285], size: [2, 5], life: [1, 2], gravity: 120, drag: 0.5,
    }));
    setTimeout(stop, reduced() ? 300 : ms);
  }

  destroy() {
    this.stops.forEach((s) => s());
    gsap.ticker.remove(this.follow);
    gsap.killTweensOf(this);
  }
}
