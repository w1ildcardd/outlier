import gsap from 'gsap';
import { House, ArrowRight, CornerDownLeft, CircleAlert, WandSparkles, LoaderCircle, BookCheck } from 'lucide';
import type { PromptDef } from '../data/types.ts';
import { iconFor } from '../data/icons.ts';
import { compile, examplesByTier, tierPointsText, judge, keyOf, keyVariants, PANEL, suggest, tierById, TIERS, verdictFor, type Entry, type Verdict } from '../core/rarity.ts';
import { checkUnknown } from '../core/learn.ts';
import { duckMusic, play, setMusic } from '../core/audio.ts';
import { saveProgress, settings, type RoundRecord } from '../core/store.ts';
import { SET_SIZE } from '../core/daily.ts';
import { button, fmt, h, icon, reduced } from '../ui/dom.ts';
import { Oddo } from '../ui/mascot.ts';
import { Shaft } from '../ui/shaft.ts';
import { countUp, flash, flyText, shake, shockwave } from '../ui/fx.ts';
import { clearParticles, fx } from '../ui/particles.ts';
import type { Screen } from '../main.ts';

export interface Run {
  mode: 'daily' | 'practice';
  date: string;
  day: number;
  prompts: PromptDef[];
  rounds: RoundRecord[];
}

type Valid = Extract<Verdict, { kind: 'valid' }>;
const runScore = (r: Run) => r.rounds.reduce((s, x) => s + x.points, 0);
const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function playScreen(run: Run, nav: { done: () => void; quit: () => void }, shakeRoot: HTMLElement): Screen {
  setMusic('game');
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
      p.style.setProperty('--c', tierById(r.tier)?.color ?? 'rgba(255,255,255,.18)');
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
    h('h2.prompt-text', {}, h('span.prompt-icon', {}, icon(iconFor(def.icon), 34)), h('span', {}, def.text)),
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
  const after = h('aside.after');

  // the earth cross-section is the whole background; everything else floats over it
  const shaft = new Shaft();
  if (innerWidth < 1100) shaft.focus = 0.3;
  const oddo = new Oddo('play-oddo');
  const stamp = h('div.stamp');
  const main = h('div.play-hud', {}, topbar, card, zone);
  shaft.dim = main;
  const flood = h('div.lava-flood', { html: '<svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path d="M0 60 Q150 0 300 50 T600 50 T900 40 T1200 55 V120 H0Z"/></svg>' });
  const el = h('div.screen.play', {}, h('div.play-bg', {}, shaft.el), main, h('div.play-hud', {}, after, oddo.el, stamp), flood);

  // ---------------------------------------------------------------- did you mean
  let pending: Entry | null = null;
  let typingTimer = 0;
  const showSuggestion = (e: Entry | null, fill: boolean) => {
    pending = e;
    if (!e) {
      gsap.to(hint, { opacity: 0, duration: 0.15 });
      return;
    }
    hint.className = 'hint suggest';
    hint.replaceChildren(
      icon(WandSparkles, 16),
      'Did you mean ',
      h('b', {}, title(e.display)),
      '?',
      h('kbd', {}, fill ? 'Enter to send' : 'Enter to use'),
    );
    gsap.fromTo(hint, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.2 });
    if (fill) {
      input.value = title(e.display);
      input.setSelectionRange(input.value.length, input.value.length);
      if (!reduced()) gsap.fromTo(input, { color: '#ffd24a' }, { color: '#f3efe7', duration: 0.8 });
      play('suggest');
      oddo.react(-1);
    }
  };

  input.addEventListener('input', () => {
    play('key', { rate: 0.85 + Math.random() * 0.35 });
    oddo.look(Math.min(1, input.value.length / 14) * 2 - 1);
    window.clearTimeout(typingTimer);
    showSuggestion(null, false);
    // live hint after a short pause, only for near-misses of whole words
    typingTimer = window.setTimeout(() => {
      const t = input.value.trim();
      if (t.length < 4 || judge(prompt, t).kind === 'valid') return;
      const s = suggest(prompt, t);
      if (s) showSuggestion(s, false);
    }, 380);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && pending) {
      e.preventDefault();
      showSuggestion(pending, true);
    }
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

  let checking = false;
  let timeUpWaiting = false;
  function timeUp() {
    if (finished || revealing) return;
    if (checking) return void (timeUpWaiting = true);
    // out of time: a near-miss still counts as what they meant
    const v = judge(prompt, input.value, { fuzzy: true });
    if (v.kind === 'valid') return void reveal(v);
    finished = true;
    input.disabled = true;
    play('timeup');
    oddo.react(-2);
    zone.replaceChildren(resultCard(null, input.value.trim() ? 'Not on our list' : "Time's up"));
    record(null, input.value.trim());
    showAfter(null);
    pulseNext();
  }

  // ---------------------------------------------------------------- submit
  function submit() {
    if (finished || revealing || checking) return;
    window.clearTimeout(typingTimer);
    const v = judge(prompt, input.value);
    if (v.kind === 'valid') return void reveal(v);
    if (v.kind === 'empty') {
      input.focus();
      if (!reduced()) gsap.fromTo(form, { x: -6 }, { x: 0, duration: 0.4, ease: 'elastic.out(1.2,0.3)' });
      return;
    }
    // first Enter on a near-miss: fill in what they probably meant; next Enter sends it
    const s = suggest(prompt, input.value);
    if (s) return showSuggestion(s, true);
    if (v.reason === 'Not on our list') return void lookItUp(input.value.trim());
    refuse(`${v.reason}. Try another!`);
  }

  function refuse(text: string) {
    play('invalid');
    oddo.react(-1);
    hint.className = 'hint bad';
    hint.replaceChildren(icon(CircleAlert, 16), text);
    gsap.fromTo(hint, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.2 });
    if (!reduced()) gsap.fromTo(form, { x: -12 }, { x: 0, duration: 0.55, ease: 'elastic.out(1.4,0.25)' });
    input.select();
  }

  /** Not on the list: check the encyclopedia. A real member of the category is learned. */
  async function lookItUp(typed: string) {
    checking = true;
    input.readOnly = true;
    hint.className = 'hint checking';
    hint.replaceChildren(icon(LoaderCircle, 16), 'Not on our list yet. Checking the archives…');
    gsap.fromTo(hint, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.2 });
    const res = await checkUnknown(prompt, typed).catch(() => ({ ok: false as const, why: 'offline' }));
    checking = false;
    input.readOnly = false;
    if (finished || revealing) return;
    if (res.ok) {
      play('suggest');
      return void reveal(verdictFor(prompt, res.entry, typed));
    }
    if (timeUpWaiting) return timeUp();
    refuse(res.why === 'offline' ? 'Not on our list (offline, can’t check). Try another!' : 'Not on our list. Try another!');
  }

  // ---------------------------------------------------------------- the dive
  async function reveal(v: Valid) {
    revealing = true;
    timerTween?.pause();
    input.disabled = true;
    const level = TIERS.indexOf(v.tier);
    const color = v.tier.color;
    play('submit');
    oddo.setPose('cheer', 1200);

    const chip = h('div.result-card.pending', {}, h('div', {}, h('div.ans', {}, title(v.entry.display)), h('div.said', {}, 'Diving…')), h('div.pts', {}, '?'));
    if (!reduced()) await gsap.to(form, { y: 10, scale: 0.96, opacity: 0, duration: 0.18, ease: 'power2.in' });
    zone.replaceChildren(chip);
    if (!reduced()) gsap.fromTo(chip, { y: -8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'back.out(2)' });

    await shaft.dive(title(v.entry.display), level, shakeRoot);

    if (level === 5) await eruption();
    else if (level >= 3) flash(color, 0.2 + level * 0.06);

    // stamp
    stamp.className = `stamp t-${v.tier.id}`;
    stamp.style.setProperty('--c', color);
    stamp.style.setProperty('--d', v.tier.deep);
    stamp.replaceChildren(h('span', {}, v.tier.name), h('small', {}, v.tier.blurb));
    play(level >= 4 ? 'fanfare' : level >= 1 ? 'reward' : 'impact_small', { vol: level >= 1 ? 1 : 0.6 });
    if (level >= 4) duckMusic(level === 5 ? 2600 : 1600);
    if (reduced()) gsap.set(stamp, { opacity: 1 });
    else
      gsap.fromTo(
        stamp,
        { opacity: 0, scale: 2.4, rotation: -10, filter: 'blur(10px)' },
        { opacity: 1, scale: 1, rotation: -3, filter: 'blur(0px)', duration: 0.3, ease: 'power4.in' },
      );
    await new Promise((r) => setTimeout(r, reduced() ? 50 : 280));
    oddo.react(level);
    if (level >= 1) shockwave(stamp, color, 3 + level * 1.4);
    if (level >= 2) {
      const r = stamp.getBoundingClientRect();
      fx.sparks(r.left + r.width / 2, r.top + r.height / 2, [color, '#ffffff'], 20 + level * 10);
    }
    shaft.undim(0.6);

    // numbers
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
    gsap.to(stamp, { opacity: 0, scale: reduced() ? 1 : 0.9, duration: 0.4, delay: 1.8, ease: 'power2.in' });
    showAfter(v);
    pulseNext();
  }

  /** CORE: the world goes dark, then molten lava floods the whole screen. */
  async function eruption() {
    duckMusic(3000, 0.15);
    shaft.blackout(0.95);
    await new Promise((r) => setTimeout(r, reduced() ? 60 : 420));
    play('impact_big');
    play('lava');
    flash('#fff3b0', 0.9);
    shake(shakeRoot, 12, 0.8);
    shaft.eruptionEmbers(2400);
    fx.lavaSplash(innerWidth / 2, innerHeight, 160);
    if (!reduced()) {
      await gsap.timeline()
        .set(flood, { display: 'block', yPercent: 100 })
        .to(flood, { yPercent: 8, duration: 0.45, ease: 'power3.out' })
        .to(flood.querySelector('path'), { attr: { d: 'M0 50 Q150 90 300 40 T600 60 T900 30 T1200 60 V120 H0Z' }, duration: 0.5, ease: 'sine.inOut', yoyo: true, repeat: 1 }, '<')
        .to(flood, { yPercent: 100, duration: 0.7, ease: 'power2.in', delay: 0.5 })
        .set(flood, { display: 'none' });
    }
  }

  function resultCard(v: Valid | null, missText: string | null, said?: HTMLElement, pts?: HTMLElement) {
    const last = idx === SET_SIZE - 1;
    const next = button([last ? 'See results' : 'Next', icon(ArrowRight)], 'primary', () => goNext());
    nextBtn = next;
    const c = v ? v.tier.color : 'rgba(255,255,255,.25)';
    const typedNote = v && !keyVariants(v.typed).includes(keyOf(v.entry.display)) ? ` · you typed “${v.typed}”` : '';
    // panel answers: "N of 1,000 said this"; unsaid answers: rated by how obscure they are
    const saidLine = !v
      ? []
      : !v.entry.tail
        ? [said ?? '', ` of ${fmt(PANEL)} said this`]
        : v.count === 0
          ? ['Almost nobody knows this one']
          : ['Not on the panel · obscurity rating ', said ?? '', ` in ${fmt(PANEL)}`];
    const badge = v?.entry.learned ? h('span.learned', {}, icon(BookCheck, 12), 'NEW') : null;
    const ansWrap = v
      ? h('div', {}, h('div.ans', {}, title(v.entry.display), badge), h('div.said', {}, ...saidLine, typedNote))
      : null;
    const main = v
      ? ansWrap!
      : h('div', {}, h('div.ans', {}, missText ?? ''), h('div.said', {}, input.value.trim() ? `“${input.value.trim()}” · 0 points` : 'No answer · 0 points'));
    const ptsEl = h('div.pts', {}, pts ?? '0', h('small', {}, 'POINTS'));
    return h('div', {}, h('div.result-card', { style: { '--c': c } }, main, ptsEl), h('div.result-actions', {}, next));
  }

  let nextBtn: HTMLElement | null = null;
  function pulseNext() {
    if (!nextBtn) return;
    nextBtn.focus({ preventScroll: true });
    if (!reduced()) gsap.fromTo(nextBtn, { scale: 0.9 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1.2,0.4)' });
  }

  function record(v: Valid | null, typed: string) {
    const rec: RoundRecord = {
      promptId: def.id, prompt: def.text, typed,
      answer: v ? v.entry.display : null, count: v ? v.count : null, tier: v ? v.tier.id : null, points: v ? v.points : 0,
    };
    run.rounds.push(rec);
    const pip = pips.children[idx] as HTMLElement;
    pip.classList.replace('now', 'done');
    pip.style.setProperty('--c', v ? v.tier.color : 'rgba(255,255,255,.18)');
    if (run.mode === 'daily') saveProgress(run.date, run.rounds);
  }

  /** After the reveal: what each depth was worth (with examples), then the panel's top answers. */
  function showAfter(v: Valid | null) {
    const worth = h('div.worth');
    for (const { tier, items } of examplesByTier(prompt, 3)) {
      const you = v?.tier === tier;
      const names = items.map((x) => x.display);
      if (you && v && !names.includes(v.entry.display)) names.unshift(v.entry.display), names.splice(3);
      worth.append(
        h('div.wrow', { class: 'wrow' + (you ? ' you' : ''), style: { '--c': tier.color } },
          h('b', {}, tier.name), h('span', {}, names.length ? names.join(', ') : '—'), h('em', {}, tierPointsText(tier))),
      );
    }
    const bars = h('div.bars');
    const top = prompt.top.slice(0, 5);
    const rows = [...top];
    if (v && !v.entry.tail && !top.includes(v.entry)) rows.push(v.entry);
    const max = top[0]?.count || 1;
    rows.forEach((e, i) => {
      const you = v?.entry === e;
      const n = verdictFor(prompt, e, e.display).count;
      const fill = h('i');
      bars.append(h('div.bar', { class: 'bar' + (you ? ' you' : ''), style: v ? { '--c': v.tier.color } : {} }, fill, h('span', {}, title(e.display)), h('b', {}, fmt(n))));
      gsap.fromTo(fill, { scaleX: 0 }, { scaleX: Math.max(0.02, e.count / max), duration: reduced() ? 0 : 0.7, delay: reduced() ? 0 : 0.5 + i * 0.06, ease: 'power3.out' });
    });
    shaft.el.classList.add('done'); // the layer names step aside for the panels
    after.replaceChildren(
      h('section.panel', {}, h('h3', {}, 'What was worth what'), worth),
      h('section.panel', {}, h('h3', {}, 'What the panel said most'), bars),
    );
    gsap.fromTo(after, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: reduced() ? 0 : 0.5, delay: reduced() ? 0 : 0.3, ease: 'power3.out' });
    if (!reduced()) gsap.from(worth.children, { opacity: 0, x: -10, stagger: 0.05, delay: 0.4, duration: 0.3 });
  }

  const goNext = () => nav.done();
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && finished && document.activeElement !== nextBtn) {
      e.preventDefault();
      goNext();
    }
  };
  addEventListener('keydown', onKey);
  requestAnimationFrame(() => shaft.reset());

  return {
    el,
    focus: input,
    leave: () => {
      timerTween?.kill();
      window.clearTimeout(typingTimer);
      removeEventListener('keydown', onKey);
      oddo.destroy();
      shaft.destroy();
      clearParticles();
    },
  };
}
