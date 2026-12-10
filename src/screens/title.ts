import gsap from 'gsap';
import { Settings as Gear, CircleHelp, Volume2, VolumeX, Flame, Trophy, Shuffle, ArrowRight } from 'lucide';
import { Howler } from 'howler';
import { dayNumber, localDateKey, SET_SIZE } from '../core/daily.ts';
import { bestScore, getDay, getProgress, streak } from '../core/store.ts';
import { TIERS, pointsFor, UNICORN_POINTS } from '../core/rarity.ts';
import { button, h, icon, reduced } from '../ui/dom.ts';
import { Oddo } from '../ui/mascot.ts';
import { openHowTo, openSettings } from './drawer.ts';
import type { Screen } from '../main.ts';

export function prevDateKey(k: string): string {
  const [y, m, d] = k.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d - 1));
}

let muted = false;

export function titleScreen(nav: { daily: () => void; practice: () => void; results: () => void; refresh: () => void }): Screen {
  const today = localDateKey();
  const done = getDay(today);
  const partial = getProgress(today).length;
  const n = dayNumber();
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  const letters = 'OUTLIER'.split('').map((ch, i) => h(i === 4 ? 'span.odd' : 'span', {}, ch));
  const logo = h('div.logo', {}, h('h1', { 'aria-label': 'Outlier' }, ...letters), h('p', { html: 'Say what <em>nobody</em> else would.' }));

  const herd = h('div.herd');
  for (let i = 0; i < 10; i++) {
    const b = h('div.blob');
    b.style.setProperty('--d', `${(-Math.random() * 2.4).toFixed(2)}s`);
    b.style.setProperty('--hue', `${Math.floor(Math.random() * 30) - 15}`);
    b.innerHTML = '<i></i><i></i>';
    herd.append(b);
  }
  const oddo = new Oddo();
  oddo.glow('rgba(255,216,77,.5)');
  const hero = h('div.hero', {}, herd, oddo.el);

  const mainLabel = done
    ? [h('span.stack', {}, `TODAY: ${done.score} PTS`, h('span.sub', {}, `#${n} · see your result`))]
    : partial
      ? [h('span.stack', {}, `CONTINUE TODAY'S ${SET_SIZE}`, h('span.sub', {}, `#${n} · ${partial} of ${SET_SIZE} done`))]
      : [h('span.stack', {}, `PLAY TODAY'S ${SET_SIZE}`, h('span.sub', {}, `#${n} · ${dateLabel}`))];
  const main = button([...mainLabel, h('span.chev', {}, icon(ArrowRight, 26))], 'primary big', () => (done ? nav.results() : nav.daily()));
  const practice = button([icon(Shuffle), 'Practice'], 'ghost', nav.practice);
  const how = button([icon(CircleHelp), 'How to play'], 'ghost', openHowTo);

  const soundBtn = button(icon(muted ? VolumeX : Volume2), 'icon ghost', () => {
    muted = !muted;
    Howler.mute(muted);
    soundBtn.replaceChildren(icon(muted ? VolumeX : Volume2));
  }, { 'aria-label': 'Mute' });
  const gear = button(icon(Gear), 'icon ghost', () => openSettings(nav.refresh), { 'aria-label': 'Settings' });

  const legend = h(
    'div.tier-legend',
    {},
    ...TIERS.map((t, i) =>
      h('div', { style: { '--c': t.color } }, h('b', {}, t.name), h('span', {}, i === 4 ? `${UNICORN_POINTS} pts` : `~${pointsFor([150, 40, 12, 3][i])} pts`)),
    ),
  );

  const st = streak(today, prevDateKey);
  const best = bestScore();
  const foot = h(
    'div.title-foot',
    {},
    h('span.pill', {}, icon(Flame, 16), 'Streak ', h('b', {}, String(st))),
    h('span.pill', {}, icon(Trophy, 16), 'Best ', h('b', {}, String(best))),
  );

  const el = h(
    'div.screen.title',
    {},
    h(
      'div.col',
      {},
      h('div.title-top', {}, h('span.pill', {}, `#${n}`), h('div.right', {}, soundBtn, gear)),
      logo,
      hero,
      h('div.cta', {}, main, h('div.row', {}, practice, how)),
      legend,
      foot,
    ),
  );

  // ambient life: letters breathe, the odd letter hops now and then, the herd glances at Oddo
  const anims: gsap.core.Animation[] = [];
  let timer = 0;
  if (!reduced()) {
    anims.push(gsap.to(letters, { y: -6, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: { each: 0.12, from: 'start' } }));
    const hop = () => {
      anims.push(
        gsap.timeline()
          .to(letters[4], { y: -26, rotation: -10, duration: 0.25, ease: 'power2.out' })
          .to(letters[4], { y: 0, rotation: 12, duration: 0.5, ease: 'bounce.out' }),
      );
      herd.style.setProperty('--lx', '2px');
      setTimeout(() => herd.style.setProperty('--lx', '0px'), 1300);
      oddo.react(1);
      timer = window.setTimeout(hop, 4200 + Math.random() * 2500);
    };
    timer = window.setTimeout(hop, 2200);
  }

  return {
    el,
    focus: main,
    leave: () => {
      window.clearTimeout(timer);
      anims.forEach((a) => a.kill());
      oddo.destroy();
    },
  };
}
