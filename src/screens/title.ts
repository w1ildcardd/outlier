import gsap from 'gsap';
import { Settings as Gear, CircleHelp, Volume2, VolumeX, Flame, Trophy, Shuffle, ArrowRight, Users } from 'lucide';
import { Howler } from 'howler';
import { dayNumber, localDateKey, SET_SIZE } from '../core/daily.ts';
import { bestScore, getDay, getProgress, streak } from '../core/store.ts';
import { TIERS, pointsFor, UNICORN_POINTS } from '../core/rarity.ts';
import { button, h, icon, reduced } from '../ui/dom.ts';
import { Oddo } from '../ui/mascot.ts';
import { Shaft } from '../ui/shaft.ts';
import { openHowTo, openSettings } from './drawer.ts';
import type { Screen } from '../main.ts';

export function prevDateKey(k: string): string {
  const [y, m, d] = k.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d - 1));
}

let muted = false;

export function titleScreen(nav: { daily: () => void; practice: () => void; multi: () => void; results: () => void; refresh: () => void }): Screen {
  const today = localDateKey();
  const done = getDay(today);
  const partial = getProgress(today).length;
  const n = dayNumber();
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  const letters = 'OUTLIER'.split('').map((ch, i) => h(i === 4 ? 'span.odd' : 'span', {}, ch));
  const logo = h('div.logo', {}, h('h1', { 'aria-label': 'Outlier' }, ...letters), h('p', { html: 'Dig up the most <em>obscure</em> answer you can.' }));

  const oddo = new Oddo();
  oddo.glow('rgba(255,170,80,.45)');
  // a slice of the layers under Oddo's feet: the game in one picture
  const strata = h('div.hero-strata', {}, ...TIERS.map((t) => h('i', { style: { '--c': t.color, '--d': t.deep } })));
  const hero = h('div.hero', {}, strata, oddo.el);

  const mainLabel = done
    ? [h('span.stack', {}, `TODAY: ${done.score} PTS`, h('span.sub', {}, `#${n} · see your result`))]
    : partial
      ? [h('span.stack', {}, `CONTINUE TODAY'S ${SET_SIZE}`, h('span.sub', {}, `#${n} · ${partial} of ${SET_SIZE} done`))]
      : [h('span.stack', {}, `PLAY TODAY'S ${SET_SIZE}`, h('span.sub', {}, `#${n} · ${dateLabel}`))];
  const main = button([...mainLabel, h('span.chev', {}, icon(ArrowRight, 26))], 'primary big', () => (done ? nav.results() : nav.daily()));
  const practice = button([icon(Shuffle), 'Practice'], 'ghost', nav.practice);
  const friends = button([icon(Users), 'Play with friends'], 'ghost', nav.multi);
  const how = button(icon(CircleHelp), 'icon ghost', openHowTo, { 'aria-label': 'How to play' });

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
      h('div', { style: { '--c': t.color } }, h('b', {}, t.name), h('span', {}, t.id === 'core' ? `${UNICORN_POINTS} pts` : `~${pointsFor([200, 60, 20, 6, 2][i])} pts`)),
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

  // the same world as the game: sky, ridges and the rock layers, with Oddo on the grass
  const world = new Shaft();
  world.skyFrac = 0.6;
  const el = h(
    'div.screen.title',
    {},
    h('div.title-bg', {}, world.el),
    h('div.title-top', {}, h('span.pill', {}, `#${n}`), h('div.right', {}, how, soundBtn, gear)),
    h(
      'div.col',
      {},
      logo,
      hero,
      h('div.cta', {}, main, h('div.row', {}, practice, friends)),
      legend,
      foot,
    ),
  );

  // ambient life: letters breathe, the odd letter hops now and then, Oddo cheers along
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
      if (Math.random() < 0.5) oddo.react(1);
      timer = window.setTimeout(hop, 5200 + Math.random() * 3000);
    };
    timer = window.setTimeout(hop, 2200);
  }

  // wide screens: Oddo stands on the horizon at the left, outside the menu column
  if (innerWidth >= 1100) el.append(hero);
  requestAnimationFrame(() => world.reset());
  return {
    el,
    focus: main,
    leave: () => {
      world.destroy();
      window.clearTimeout(timer);
      anims.forEach((a) => a.kill());
      oddo.destroy();
    },
  };
}
