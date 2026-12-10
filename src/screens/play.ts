import gsap from 'gsap';
import { House, ArrowRight, CornerDownLeft, CircleAlert } from 'lucide';
import type { PromptDef } from '../data/types.ts';
import { compile, judge, keyOf, keyVariants, PANEL, TIERS, type Verdict } from '../core/rarity.ts';
import { duckMusic, play } from '../core/audio.ts';
import { saveProgress, settings, type RoundRecord } from '../core/store.ts';
import { SET_SIZE } from '../core/daily.ts';
import { button, fmt, h, icon, reduced } from '../ui/dom.ts';
import { Crowd, wait } from '../ui/crowd.ts';
import { Oddo } from '../ui/mascot.ts';
import { burst, countUp, flash, flyText, shake, shockwave, unicornRain } from '../ui/fx.ts';
import type { Screen } from '../main.ts';

export interface Run {
  mode: 'daily' | 'practice';
  date: string;
  day: number;
  prompts: PromptDef[];
  rounds: RoundRecord[];
}

const runScore = (r: Run) => r.rounds.reduce((s, x) => s + x.points, 0);

function seedOf(s: string) {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761);
  return h >>> 0;
}

export function playScreen(run: Run, nav: { done: () => void; quit: () => void }, shakeRoot: HTMLElement): Screen {
  const idx = run.rounds.length;
  const def = run.prompts[idx];
  const prompt = compile(def);
  let finished = false;
  let revealing = false;

  // ---------------------------------------------------------------- layout
  const pips = h('div.pips');
  run.prompts.forEach((_, i) => {
    const p = h('div.pip');
    const r = run.rounds[i];
    if (r) {
      p.classList.add('done');
      p.style.setProperty('--c', r.tier ? TIERS.find((t) => t.id === r.tier)!.color : 'rgba(255,255,255,.18)');
    } else if (i === idx) p.classList.add('now');
    pips.append(p);
  });
  const scoreNum = h('b', {}, String(runScore(run)));
  const scorebox = h('div.scorebox', {}, h('small', {}, 'SCORE'), scoreNum);
  const home = button(icon(House), 'icon ghost', () => nav.quit(), { 'aria-label': 'Home' });
  const topbar = h('header.topbar', {}, home, pips, scorebox);

  const timerFill = h('i');
  const timerBar = h('div.timer', {}, timerFill);
  const card = h(
    'section.prompt-card',
    {},
    h('div.prompt-meta', {}, h('span', {}, def.cat), h('span', {}, `${idx + 1} / ${SET_SIZE}${run.mode === 'practice' ? ' · practice' : ''}`)),
    h('h2.prompt-text', {}, h('span.emo', {}, def.emoji), h('span', {}, def.text)),
    settings.timer ? timerBar : null,
  );

  const input = h('input', {
    type: 'text', placeholder: 'Type your answer…', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    maxlength: 48, enterkeyhint: 'go', 'aria-label': 'Your answer',
  });
  const submitBtn = button(icon(CornerDownLeft, 26), 'primary', () => submit(), { 'aria-label': 'Submit' });
  const form = h('form.answer-form', {}, input, submitBtn);
  form.addEventListener('submit', (e) => (e.preventDefault(), submit()));
  const hint = h('div.hint');
  const zone = h('section.answer-zone', {}, form, hint);

  const rungs = TIERS.map((t) => h('div.rung', { class: `rung ${t.id}`, style: { '--c': t.color } }, t.name));
  const ladder = h('section.ladder', {}, ...rungs);

  const crowd = new Crowd();
  crowd.look(0, -1);
  const oddo = new Oddo();
  const stamp = h('div.stamp');
  const panelHead = h('div.panel-head', {}, h('span', {}, 'The panel · 1,000 people'), h('span', {}, 'each blob = 10'));
  const panel = h('section.panel', {}, panelHead, crowd.el, oddo.el, stamp);

  const bars = h('section.bars');

  const col = h('div.col', {}, topbar, card, zone, ladder, panel, bars);
  const el = h('div.screen.play', {}, col);

  // ---------------------------------------------------------------- typing
  input.addEventListener('input', () => {
    play('key', { rate: 0.85 + Math.random() * 0.35 });
    oddo.look(Math.min(1, input.value.length / 14) * 2 - 1, -0.7);
    gsap.to(hint, { opacity: 0, duration: 0.2 });
  });

  // ---------------------------------------------------------------- timer
  let timerTween: gsap.core.Tween | null = null;
  let lastTick = -1;
  if (settings.timer) {
    const T = settings.timer;
    const o = { t: T };
    timerTween = gsap.to(o, {
      t: 0, duration: T, ease: 'none', delay: 0.35,
      onUpdate: () => {
        gsap.set(timerFill, { scaleX: o.t / T });
        const s = Math.ceil(o.t);
        if (s <= 5 && s !== lastTick && s > 0) {
          lastTick = s;
          timerBar.classList.add('hurry');
          play('tick', { rate: 1 + (5 - s) * 0.06 });
          if (!reduced()) gsap.fromTo(card, { scale: 1.012 }, { scale: 1, duration: 0.3, ease: 'power2.out' });
        }
      },
      onComplete: () => timeUp(),
    });
  }

  function timeUp() {
    if (finished || revealing) return;
    const v = judge(prompt, input.value);
    if (v.kind === 'valid') return void reveal(v);
    finished = true;
    input.disabled = true;
    play('timeup');
    oddo.react(-2);
    zone.replaceChildren(resultCard(null, input.value.trim() ? 'Not on our list' : "Time's up"));
    record(null, input.value.trim());
    showBars(null);
    pulseNext();
  }

  // ---------------------------------------------------------------- submit
  function submit() {
    if (finished || revealing) return;
    const v = judge(prompt, input.value);
    if (v.kind === 'empty') {
      input.focus();
      if (!reduced()) gsap.fromTo(form, { x: -6 }, { x: 0, duration: 0.4, ease: 'elastic.out(1.2,0.3)' });
      return;
    }
    if (v.kind === 'invalid') {
      play('invalid');
      oddo.react(-1);
      hint.replaceChildren(icon(CircleAlert, 16), `${v.reason}. Try another!`);
      gsap.fromTo(hint, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.2 });
      if (!reduced()) gsap.fromTo(form, { x: -12 }, { x: 0, duration: 0.55, ease: 'elastic.out(1.4,0.25)' });
      input.select();
      return;
    }
    void reveal(v);
  }

  // ---------------------------------------------------------------- the reveal show
  async function reveal(v: Extract<Verdict, { kind: 'valid' }>) {
    revealing = true;
    timerTween?.pause();
    input.disabled = true;
    const level = TIERS.indexOf(v.tier);
    const color = v.tier.color;
    play('submit');

    // 1. the answer lifts off the input
    const chip = h('div.result-card', { style: { '--c': 'rgba(255,255,255,.25)' } }, h('div', {}, h('div.ans', {}, v.typed), h('div.said', {}, 'Asking the panel…')), h('div.pts', {}, '?'));
    if (!reduced()) await gsap.to(form, { y: -8, scale: 0.96, opacity: 0, duration: 0.18, ease: 'power2.in' });
    zone.replaceChildren(chip);
    if (!reduced()) gsap.fromTo(chip, { y: 10, scale: 0.94, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
    oddo.look(-0.8, 0.6);
    crowd.look(0, 0);

    // 2. the panel thinks
    await crowd.scan(reduced() ? 0.2 : 1.0);

    // 3. the ladder climbs; every step it passes tells you it's good, before the stamp says so
    const gaps = [0, 300, 380, 520, 820];
    for (let i = 0; i <= level; i++) {
      if (i > 0) await wait(reduced() ? 60 : gaps[i]);
      if (i > 0) rungs[i - 1].classList.replace('on', 'passed');
      rungs[i].classList.add('on');
      play(`step${i}` as 'step0', { vol: 0.9 });
      if (!reduced()) gsap.fromTo(rungs[i], { scale: 1.35 }, { scale: 1, duration: 0.45, ease: 'elastic.out(1.2,0.4)' });
      if (i >= 3 && !reduced()) shake(shakeRoot, 2 + i, 0.25);
    }
    await wait(reduced() ? 80 : 260 + level * 60);

    // 4. the people who said it light up (or nobody does)
    const lit = v.count === 0 ? 0 : Math.max(1, Math.round(v.count / 10));
    if (lit) await crowd.light(lit, color, seedOf(def.id + v.entry.display));
    else await crowd.gasp();

    // 5. the stamp
    stamp.className = `stamp ${v.tier.id}`;
    stamp.style.setProperty('--c', color);
    stamp.replaceChildren(h('span', {}, v.tier.name), h('small', {}, v.tier.blurb));
    play(`stamp_${v.tier.id}` as 'stamp_herd');
    if (level >= 3) duckMusic(level === 4 ? 2600 : 1600);
    if (reduced()) gsap.set(stamp, { opacity: 1 });
    else
      gsap.fromTo(
        stamp,
        { opacity: 0, scale: 2.6, rotation: -10, filter: 'blur(8px)' },
        { opacity: 1, scale: 1, rotation: -4, filter: 'blur(0px)', duration: 0.32, ease: 'power4.in' },
      );
    await wait(reduced() ? 50 : 300);
    oddo.react(level);
    if (level >= 1) shockwave(stamp, color, 3 + level * 1.6);
    if (level >= 2) flash(color, 0.25 + level * 0.1);
    if (level >= 3) shake(shakeRoot, level === 4 ? 9 : 6, 0.5);
    if (level === 2) burst([color, '#ffffff'], 1, { x: 0.5, y: 0.6 });
    if (level === 3) burst([color, '#ffd84d', '#ffffff'], 2, { x: 0.5, y: 0.6 });
    if (level === 4) {
      oddo.el.classList.add('rainbow');
      unicornRain();
    }
    if (lit) crowd.cheer();

    // 6. numbers
    finished = true;
    const said = h('b', {}, '0');
    const pts = h('span', {}, '0');
    const card2 = resultCard(v, null, said, pts);
    zone.replaceChildren(card2);
    if (!reduced()) gsap.fromTo(card2, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1.1,0.45)' });
    countUp(said, 0, v.count, 0.6);
    await countUp(pts, 0, v.points, 0.7, () => play('count', { rate: 1 + Math.random() * 0.1 }));
    const before = runScore(run);
    record(v, v.typed);
    flyText(`+${v.points}`, pts, scorebox, color, () => {
      countUp(scoreNum, before, before + v.points, 0.5);
      if (!reduced()) gsap.fromTo(scorebox, { scale: 1.2 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1.2,0.4)' });
    });
    // the stamp clears so the lit blobs underneath can be read
    gsap.to(stamp, { opacity: 0, scale: reduced() ? 1 : 0.9, duration: reduced() ? 0.2 : 0.4, delay: 1.6, ease: 'power2.in' });
    showBars(v);
    pulseNext();
  }

  function resultCard(v: Extract<Verdict, { kind: 'valid' }> | null, missText: string | null, said?: HTMLElement, pts?: HTMLElement) {
    const last = idx === SET_SIZE - 1;
    const next = button([last ? 'See results' : 'Next', icon(ArrowRight)], 'primary', () => goNext());
    nextBtn = next;
    const c = v ? v.tier.color : 'rgba(255,255,255,.25)';
    const main = v
      ? h(
          'div',
          {},
          h('div.ans', {}, v.entry.display),
          h('div.said', {}, said ?? '', ` of ${fmt(PANEL)} said this`, !keyVariants(v.typed).includes(keyOf(v.entry.display)) ?` · you typed “${v.typed}”` : ''),
        )
      : h('div', {}, h('div.ans', {}, missText ?? ''), h('div.said', {}, input.value.trim() ? `“${input.value.trim()}” · 0 points` : 'No answer · 0 points'));
    const ptsEl = h('div.pts', {}, pts ?? '0', h('small', {}, 'POINTS'));
    return h(
      'div',
      {},
      h('div.result-card', { style: { '--c': c } }, main, ptsEl),
      h('div.result-actions', {}, next),
    );
  }

  let nextBtn: HTMLElement | null = null;
  function pulseNext() {
    if (!nextBtn) return;
    nextBtn.focus({ preventScroll: true });
    if (!reduced()) gsap.fromTo(nextBtn, { scale: 0.9 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1.2,0.4)' });
  }

  function record(v: Extract<Verdict, { kind: 'valid' }> | null, typed: string) {
    const rec: RoundRecord = {
      promptId: def.id,
      prompt: def.text,
      typed,
      answer: v ? v.entry.display : null,
      count: v ? v.count : null,
      tier: v ? v.tier.id : null,
      points: v ? v.points : 0,
    };
    run.rounds.push(rec);
    const pip = pips.children[idx] as HTMLElement;
    pip.classList.replace('now', 'done');
    pip.style.setProperty('--c', v ? v.tier.color : 'rgba(255,255,255,.18)');
    if (run.mode === 'daily') saveProgress(run.date, run.rounds);
  }

  function showBars(v: Extract<Verdict, { kind: 'valid' }> | null) {
    const top = prompt.top.slice(0, 5);
    const rows = [...top];
    if (v && !top.includes(v.entry)) rows.push(v.entry);
    const max = top[0]?.count || 1;
    bars.replaceChildren(h('h3', {}, 'What the panel said most'));
    rows.forEach((e, i) => {
      const you = v?.entry === e;
      const n = Math.round((e.count / prompt.total) * PANEL);
      const fill = h('i');
      const row = h('div.bar', { class: 'bar' + (you ? ' you' : ''), style: v ? { '--c': v.tier.color } : {} }, fill, h('span', {}, (you ? '★ ' : '') + e.display), h('b', {}, `${fmt(n)}`));
      bars.append(row);
      gsap.fromTo(fill, { scaleX: 0 }, { scaleX: Math.max(0.02, e.count / max), duration: reduced() ? 0 : 0.7, delay: reduced() ? 0 : 0.15 + i * 0.06, ease: 'power3.out' });
    });
  }

  // main decides: the next prompt, or the results after the last one
  const goNext = () => nav.done();

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && finished && document.activeElement !== nextBtn) {
      e.preventDefault();
      goNext();
    }
  };
  addEventListener('keydown', onKey);

  return {
    el,
    focus: input,
    leave: () => {
      timerTween?.kill();
      removeEventListener('keydown', onKey);
      oddo.destroy();
      gsap.killTweensOf(crowd.blobs);
    },
  };
}
