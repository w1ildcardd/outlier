import gsap from 'gsap';
import { Share2, Shuffle, House, Mountain, Shovel, Pickaxe, Gem, WandSparkles, Minus } from 'lucide';
import { MAX_POINTS, tierById } from '../core/rarity.ts';
import { SET_SIZE } from '../core/daily.ts';
import { duckMusic, play } from '../core/audio.ts';
import type { RoundRecord } from '../core/store.ts';
import { ALL_PROMPTS } from '../data/index.ts';
import { button, h, icon, reduced } from '../ui/dom.ts';
import { burst, countUp } from '../ui/fx.ts';
import { fx } from '../ui/particles.ts';
import { iconFor } from '../data/icons.ts';
import { Oddo } from '../ui/mascot.ts';
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
import type { Screen } from '../main.ts';

export const MAX_SCORE = MAX_POINTS * SET_SIZE;

export const RANKS = [
  { min: 0, name: 'SURFACE DWELLER', line: 'You think like everyone. Dig deeper!', color: '#aab3bd', icon: Mountain },
  { min: 150, name: 'DIGGER', line: 'Safe picks, solid day.', color: '#47c99c', icon: Shovel },
  { min: 300, name: 'SPELUNKER', line: 'You went your own way.', color: '#4f9dff', icon: Pickaxe },
  { min: 450, name: 'GEM HUNTER', line: 'Rare finds all over the place.', color: '#8ce9ff', icon: Gem },
  { min: 600, name: 'MAGMA MAGE', line: 'One of a kind. The panel is baffled.', color: '#ffb347', icon: WandSparkles },
];
export const rankFor = (score: number) => [...RANKS].reverse().find((r) => score >= r.min)!;

export function shareText(day: number | null, score: number, rounds: RoundRecord[]): string {
  const rank = rankFor(score);
  const row = rounds.map((r) => tierById(r.tier)?.square ?? '⬛').join('');
  return `OUTLIER ${day ? '#' + day : 'practice'} · ${score}/${MAX_SCORE}\n${row}\n${rank.name}`;
}

function gaugeSvg() {
  // semicircle, 5 rank segments, needle
  const cx = 150, cy = 150, r = 120;
  const pt = (f: number, rr = r) => {
    const a = Math.PI * (1 - f);
    return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)];
  };
  const segs = RANKS.map((rk, i) => {
    const f0 = rk.min / MAX_SCORE;
    const f1 = (RANKS[i + 1]?.min ?? MAX_SCORE) / MAX_SCORE;
    const [x0, y0] = pt(f0 + 0.006);
    const [x1, y1] = pt(f1 - 0.006);
    return `<path d="M${x0} ${y0} A${r} ${r} 0 0 1 ${x1} ${y1}" stroke="${rk.color}" stroke-width="22" fill="none" stroke-linecap="butt" opacity=".9"/>`;
  }).join('');
  const ticks = Array.from({ length: 16 }, (_, i) => {
    const [x0, y0] = pt(i / 15, r - 20);
    const [x1, y1] = pt(i / 15, r - 28);
    return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="rgba(255,255,255,.3)" stroke-width="2" stroke-linecap="round"/>`;
  }).join('');
  return `<svg class="gauge" viewBox="0 0 300 172">
    <path d="M30 150 A120 120 0 0 1 270 150" stroke="rgba(255,255,255,.08)" stroke-width="30" fill="none"/>
    ${segs}${ticks}
    <g class="needle"><path d="M146 150 L150 44 L154 150 Z" fill="#fff"/><circle cx="150" cy="150" r="12" fill="#fff"/><circle cx="150" cy="150" r="5" fill="#1c1a17"/></g>
    <text x="30" y="170" fill="rgba(255,255,255,.45)" font-size="11" font-weight="700" text-anchor="middle">0</text>
    <text x="270" y="170" fill="rgba(255,255,255,.45)" font-size="11" font-weight="700" text-anchor="middle">${MAX_SCORE}</text>
  </svg>`;
}

function toast(text: string) {
  const t = h('div.toast', {}, text);
  document.body.append(t);
  gsap.fromTo(t, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
  gsap.to(t, { y: 20, opacity: 0, delay: 1.8, duration: 0.3, onComplete: () => t.remove() });
}

export function resultsScreen(
  data: { day: number | null; score: number; rounds: RoundRecord[]; replay: boolean },
  nav: { practice: () => void; home: () => void },
): Screen {
  const rank = rankFor(data.score);
  const scoreEl = h('span', {}, data.replay ? String(data.score) : '0');
  const head = h(
    'div.res-head',
    {},
    h('div.kicker', {}, data.day ? `OUTLIER #${data.day}` : 'Practice round'),
    h('div.res-score', {}, scoreEl, h('small', {}, `/ ${MAX_SCORE}`)),
  );
  const gaugeWrap = h('div', { html: gaugeSvg() });
  const needle = gaugeWrap.querySelector('.needle') as SVGGElement;
  gsap.set(needle, { svgOrigin: '150 150', rotation: -90 });
  const rankEl = h('div.rank', { style: { '--c': rank.color } }, h('span.rank-name', {}, icon(rank.icon, 34), rank.name), h('small', {}, rank.line));

  const emo = (id: string) => icon(ALL_PROMPTS.find((p) => p.id === id) ? iconFor(ALL_PROMPTS.find((p) => p.id === id)!.icon) : Minus, 20);
  const rows = h(
    'div.rows',
    {},
    ...data.rounds.map((r) => {
      const t = tierById(r.tier);
      return h(
        'div.rrow',
        { style: { '--c': t?.color ?? 'rgba(255,255,255,.35)' } },
        h('span.emo', {}, emo(r.promptId)),
        h('div', {}, h('div.q', {}, r.prompt), h('div', { class: 'a' + (r.answer ? '' : ' none') }, r.answer ?? (r.typed ? `“${r.typed}” · not on list` : 'no answer'))),
        h('div.tag', {}, h('b', {}, String(r.points)), t ? h('span', { class: 'chip ' + t.id }, t.name) : h('span.chip', { style: { '--c': 'rgba(255,255,255,.3)' } }, 'MISS')),
      );
    }),
  );

  const share = button([icon(Share2), 'Share result'], 'primary', async () => {
    const text = shareText(data.day, data.score, data.rounds);
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied! Paste it anywhere.');
    } catch {
      toast(text.replace(/\n/g, '  '));
    }
  });
  const practice = button([icon(Shuffle), 'Practice'], 'ghost', nav.practice);
  const home = button([icon(House), 'Home'], 'ghost', nav.home);

  const oddo = new Oddo();
  oddo.el.style.width = '150px';
  oddo.el.style.margin = '0 auto -10px';

  const nextSet = h('div.next-set');
  let clock = 0;
  if (data.day) {
    const tick = () => {
      const now = new Date();
      const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const s = Math.max(0, Math.floor((mid.getTime() - now.getTime()) / 1000));
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      nextSet.replaceChildren('Next five in ', h('b', {}, `${hh}:${mm}:${ss}`));
    };
    tick();
    clock = window.setInterval(tick, 1000);
  }

  const el = h(
    'div.screen.results',
    {},
    h('div.col', {}, oddo.el, head, gaugeWrap, rankEl, rows, h('div.res-actions', {}, share, practice, home), nextSet),
  );

  // the show: score counts up, the needle swings, the rank lands
  const level = RANKS.indexOf(rank);
  const target = -90 + 180 * Math.min(1, data.score / MAX_SCORE);
  const show = async () => {
    if (data.replay || reduced()) {
      gsap.set(needle, { rotation: target });
      scoreEl.textContent = String(data.score);
      return;
    }
    gsap.set(rankEl, { opacity: 0 });
    await wait(350);
    play('gauge');
    countUp(scoreEl, 0, data.score, 1.3, () => play('count', { vol: 0.6 }));
    await gsap.to(needle, { rotation: target, duration: 1.4, ease: 'elastic.out(1, 0.5)' });
    play('rank');
    duckMusic(1800);
    gsap.fromTo(rankEl, { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2.2)' });
    oddo.react(level === 0 ? 0 : level + 1);
    if (level >= 4) {
      fx.lavaSplash(innerWidth / 2, innerHeight, 140);
      burst([rank.color, '#ffd24a', '#ff7a2f', '#ffffff'], 3, { x: 0.5, y: 0.35 });
    } else if (level >= 2) burst([rank.color, '#ffffff', '#ffd24a'], level >= 3 ? 3 : 2, { x: 0.5, y: 0.35 });
  };
  requestAnimationFrame(() => void show());

  return {
    el,
    focus: share,
    leave: () => {
      window.clearInterval(clock);
      oddo.destroy();
    },
  };
}
