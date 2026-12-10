// ODDO: the game's mascot, a lemon-yellow one-eyed blob with a sprout. Every panel member is a
// grey two-eyed blob; Oddo is the odd one out.
import gsap from 'gsap';
import { reduced } from './dom.ts';

const SVG = `
<svg class="oddo-svg" viewBox="0 0 140 156" aria-hidden="true">
  <defs>
    <radialGradient id="oBody" cx="38%" cy="30%" r="75%">
      <stop offset="0" stop-color="#fff6b8"/>
      <stop offset=".45" stop-color="#ffd84d"/>
      <stop offset="1" stop-color="#f29a1d"/>
    </radialGradient>
    <radialGradient id="oEye" cx="45%" cy="35%" r="70%">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#e9e3ff"/>
    </radialGradient>
  </defs>
  <ellipse class="o-shadow" cx="70" cy="148" rx="36" ry="5.5" fill="rgba(14,6,40,.45)"/>
  <g class="o-all">
    <g class="o-feet" fill="#e08a12">
      <ellipse cx="54" cy="139" rx="11" ry="6"/>
      <ellipse cx="86" cy="139" rx="11" ry="6"/>
    </g>
    <g class="o-armL"><ellipse cx="20" cy="98" rx="9" ry="13" fill="#f7b52f" transform="rotate(-20 20 98)"/></g>
    <g class="o-armR"><ellipse cx="120" cy="98" rx="9" ry="13" fill="#f7b52f" transform="rotate(20 120 98)"/></g>
    <g class="o-sprout">
      <path d="M70 40 C70 30 72 22 77 14" stroke="#3fcf8e" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="86" cy="13" rx="11" ry="6" fill="#4be39c" transform="rotate(-25 86 13)"/>
      <ellipse cx="66" cy="20" rx="8" ry="4.5" fill="#3fcf8e" transform="rotate(30 66 20)"/>
    </g>
    <g class="o-body">
      <path d="M70 36 C104 36 122 60 122 94 C122 126 100 140 70 140 C40 140 18 126 18 94 C18 60 36 36 70 36 Z"
        fill="url(#oBody)" stroke="#e08a12" stroke-width="3"/>
      <ellipse cx="50" cy="58" rx="14" ry="8" fill="#fffbe0" opacity=".55" transform="rotate(-25 50 58)"/>
      <ellipse class="o-cheek" cx="42" cy="108" rx="9" ry="5.5" fill="#ff7fb6" opacity=".55"/>
      <ellipse class="o-cheek" cx="98" cy="108" rx="9" ry="5.5" fill="#ff7fb6" opacity=".55"/>
      <g class="o-eye">
        <ellipse cx="70" cy="82" rx="22" ry="24" fill="url(#oEye)" stroke="#e08a12" stroke-width="2.5"/>
        <g class="o-pupil">
          <circle cx="70" cy="84" r="11" fill="#2a1446"/>
          <circle cx="74.5" cy="79" r="3.6" fill="#fff"/>
          <circle cx="66" cy="88" r="1.6" fill="#fff" opacity=".8"/>
        </g>
      </g>
      <g class="o-mouths" stroke="#9a4a08" stroke-width="3.6" stroke-linecap="round" fill="none">
        <path class="m-smile" d="M60 114 Q70 122 80 114"/>
        <path class="m-sad" d="M61 119 Q70 111 79 119" opacity="0"/>
        <ellipse class="m-o" cx="70" cy="116" rx="5" ry="6" fill="#9a4a08" opacity="0" stroke="none"/>
        <path class="m-grin" d="M57 111 Q70 128 83 111 Z" fill="#9a4a08" opacity="0"/>
      </g>
    </g>
  </g>
</svg>`;

type Mouth = 'smile' | 'sad' | 'o' | 'grin';

export class Oddo {
  el: HTMLElement;
  private q = <T extends Element = SVGGElement>(s: string) => this.el.querySelector(s) as unknown as T;
  private idleTl?: gsap.core.Timeline;
  private blinkTimer = 0;

  constructor(cls = '') {
    this.el = document.createElement('div');
    this.el.className = 'oddo ' + cls;
    this.el.innerHTML = `<div class="oddo-glow"></div>${SVG}`;
    gsap.set(this.q('.o-all'), { svgOrigin: '70 145' });
    gsap.set(this.q('.o-sprout'), { svgOrigin: '70 40' });
    gsap.set(this.q('.o-eye'), { svgOrigin: '70 82' });
    gsap.set(this.q('.o-armL'), { svgOrigin: '26 92' });
    gsap.set(this.q('.o-armR'), { svgOrigin: '114 92' });
    this.idle();
  }

  idle() {
    this.idleTl?.kill();
    window.clearTimeout(this.blinkTimer);
    if (reduced()) return;
    const tl = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut', duration: 0.9 } });
    tl.to(this.q('.o-all'), { y: -4, scaleY: 1.03, scaleX: 0.985 }, 0)
      .to(this.q('.o-sprout'), { rotation: 7 }, 0)
      .to(this.q('.o-armL'), { rotation: -8 }, 0)
      .to(this.q('.o-armR'), { rotation: 8 }, 0);
    this.idleTl = tl;
    const blink = () => {
      gsap.to(this.q('.o-eye'), { scaleY: 0.08, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.in' });
      this.blinkTimer = window.setTimeout(blink, 1800 + Math.random() * 3200);
    };
    this.blinkTimer = window.setTimeout(blink, 1200);
  }

  mouth(m: Mouth) {
    for (const k of ['smile', 'sad', 'o', 'grin'] as Mouth[]) {
      gsap.to(this.q('.m-' + k), { opacity: k === m ? 1 : 0, duration: 0.12 });
    }
  }

  /** Point the pupil: dx, dy in -1..1. */
  look(dx: number, dy: number) {
    gsap.to(this.q('.o-pupil'), { x: dx * 7, y: dy * 6, duration: 0.35, ease: 'power3.out' });
  }

  glow(color: string | null) {
    this.el.style.setProperty('--glow', color ?? 'transparent');
    this.el.classList.toggle('glowing', !!color);
  }

  /** React to a reveal. level: 0 herd .. 4 unicorn, -1 invalid, -2 time up. */
  react(level: number) {
    const all = this.q('.o-all');
    const r = reduced();
    // the idle bob owns .o-all too: pause it while the reaction plays
    if (this.idleTl) {
      this.idleTl.pause();
      gsap.set(all, { y: 0, scaleX: 1, scaleY: 1 });
      gsap.delayedCall(2.2, () => this.idleTl?.restart());
    }
    if (level === -1) {
      this.mouth('o');
      if (!r) gsap.fromTo(all, { x: -6 }, { x: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.25)' });
      gsap.delayedCall(0.8, () => this.mouth('smile'));
      return;
    }
    if (level === -2 || level === 0) {
      this.mouth('sad');
      if (!r) {
        gsap.timeline()
          .to(all, { scaleY: 0.86, scaleX: 1.1, duration: 0.25, ease: 'power2.out' })
          .to(all, { scaleY: 1, scaleX: 1, duration: 0.8, ease: 'elastic.out(1, 0.4)' });
        gsap.to(this.q('.o-sprout'), { rotation: 28, duration: 0.4, ease: 'power2.out', yoyo: true, repeat: 1, repeatDelay: 0.8 });
      }
      this.look(0, 0.8);
      gsap.delayedCall(1.6, () => this.look(0, 0));
      return;
    }
    this.mouth(level >= 2 ? 'grin' : 'smile');
    this.look(0, -0.6);
    gsap.delayedCall(1.4, () => this.look(0, 0));
    if (r) return;
    const height = [0, 18, 30, 48, 64][level];
    const tl = gsap.timeline();
    tl.to(all, { scaleY: 0.8, scaleX: 1.16, duration: 0.12, ease: 'power2.in' })
      .to(all, { y: -height, scaleY: 1.12, scaleX: 0.92, duration: 0.28, ease: 'power3.out' })
      .to(all, { y: 0, scaleY: 1, scaleX: 1, duration: 0.3, ease: 'power2.in' })
      .to(all, { scaleY: 0.88, scaleX: 1.1, duration: 0.08 })
      .to(all, { scaleY: 1, scaleX: 1, duration: 0.6, ease: 'elastic.out(1.1, 0.35)' });
    if (level >= 4) tl.to(all, { rotation: 360, duration: 0.6, ease: 'back.inOut(1.6)' }, 0.14).set(all, { rotation: 0 });
    if (level >= 2) {
      gsap.to([this.q('.o-armL'), this.q('.o-armR')], {
        rotation: (i: number) => (i ? -50 : 50), duration: 0.18, yoyo: true, repeat: level >= 3 ? 5 : 3, ease: 'sine.inOut',
      });
    }
    gsap.to(this.q('.o-sprout'), { rotation: -30, duration: 0.15, yoyo: true, repeat: 3, ease: 'sine.inOut' });
  }

  destroy() {
    this.idleTl?.kill();
    window.clearTimeout(this.blinkTimer);
    gsap.killTweensOf(this.el.querySelectorAll('*'));
  }
}
