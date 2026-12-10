// Side drawers (settings, how to play). They slide in from the right edge, out of the screen
// centre, and close only through their X (or Esc).
import gsap from 'gsap';
import { X } from 'lucide';
import { applyVolumes, play } from '../core/audio.ts';
import { resetProgress, saveSettings, settings, type Settings } from '../core/store.ts';
import { TIERS, pointsFor, UNICORN_POINTS } from '../core/rarity.ts';
import { button, h, icon, reduced } from '../ui/dom.ts';

let open: { close: () => void } | null = null;

export function closeDrawer() {
  open?.close();
}

function drawer(title: string, body: HTMLElement[], onClose?: () => void) {
  open?.close();
  const veil = h('div.drawer-veil');
  const panel = h('aside.drawer', { role: 'dialog', 'aria-label': title });
  const close = () => {
    if (open?.close !== close) return;
    open = null;
    play('swish', { rate: 1.15 });
    gsap.to(veil, { opacity: 0, duration: 0.2, onComplete: () => veil.remove() });
    gsap.to(panel, { xPercent: 105, duration: reduced() ? 0.01 : 0.28, ease: 'power3.in', onComplete: () => panel.remove() });
    onClose?.();
  };
  panel.append(
    h('header', {}, h('h2', {}, title), button(icon(X, 24), 'icon ghost xbtn', close, { 'aria-label': 'Close' })),
    ...body,
  );
  document.body.append(veil, panel);
  play('swish');
  gsap.to(veil, { opacity: 1, duration: 0.25 });
  gsap.fromTo(panel, { xPercent: 105 }, { xPercent: 0, duration: reduced() ? 0.01 : 0.42, ease: 'expo.out' });
  open = { close };
}

function slider(label: string, key: keyof Pick<Settings, 'music' | 'sfx' | 'ui'>, preview: () => void) {
  const val = h('span', {}, `${Math.round(settings[key] * 100)}%`);
  const input = h('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(settings[key] * 100), 'aria-label': label });
  const paint = () => input.style.setProperty('--p', `${input.value}%`);
  paint();
  let last = 0;
  input.addEventListener('input', () => {
    settings[key] = Number(input.value) / 100;
    val.textContent = `${input.value}%`;
    paint();
    applyVolumes();
    saveSettings();
    const now = performance.now();
    if (now - last > 120) (preview(), (last = now));
  });
  return h('div.field', {}, h('div.lbl', {}, h('b', {}, label), val), input);
}

export function openSettings(onChange?: () => void) {
  const timerSeg = h('div.seg');
  const timers: [Settings['timer'], string][] = [[20, '20 s'], [30, '30 s'], [0, 'Relaxed']];
  const paintSeg = () => [...timerSeg.children].forEach((b, i) => b.classList.toggle('on', settings.timer === timers[i][0]));
  for (const [v, label] of timers) {
    timerSeg.append(button(label, 'ghost', () => ((settings.timer = v), saveSettings(), paintSeg())));
  }
  paintSeg();

  const motion = h('button.toggle', { type: 'button', 'aria-label': 'Reduce motion', class: 'toggle' + (settings.reducedMotion ? ' on' : '') });
  motion.addEventListener('click', () => {
    settings.reducedMotion = !settings.reducedMotion;
    motion.classList.toggle('on', settings.reducedMotion);
    saveSettings();
    play('ui_tap');
  });

  let armed = 0;
  const reset = button('Reset progress', 'ghost', () => {
    if (Date.now() - armed < 3000) {
      resetProgress();
      reset.textContent = 'Progress erased';
      play('invalid');
      onChange?.();
      return;
    }
    armed = Date.now();
    reset.textContent = 'Tap again to erase everything';
    setTimeout(() => {
      if (reset.isConnected && Date.now() - armed >= 3000) reset.textContent = 'Reset progress';
    }, 3100);
  });

  drawer(
    'Settings',
    [
      slider('Music', 'music', () => {}),
      slider('Sound effects', 'sfx', () => play('pop')),
      slider('Menu sounds', 'ui', () => play('ui_tap')),
      h('div.field', {}, h('div.lbl', {}, h('b', {}, 'Answer timer')), timerSeg),
      h('div.field', {}, h('label', {}, h('b', {}, 'Reduce motion'), motion)),
      reset,
    ],
    onChange,
  );
}

export function openHowTo() {
  const examples = [150, 40, 12, 3, 0];
  drawer('How to play', [
    h(
      'div.howto',
      {},
      h(
        'ol',
        {},
        h('li', {}, h('b.n', {}, '1'), h('p', { html: '<strong>Five prompts a day.</strong> Same five for everyone, like "Name a fruit".' })),
        h('li', {}, h('b.n', {}, '2'), h('p', { html: '<strong>Type one answer.</strong> It has to be real. Not on our list? Try another before time runs out.' })),
        h('li', {}, h('b.n', {}, '3'), h('p', { html: "<strong>We asked 1,000 people first.</strong> The fewer who said what you said, the more you score. Nobody said it? That's a <strong>UNICORN</strong>." })),
      ),
    ),
    h(
      'div.tier-table',
      {},
      ...TIERS.map((t, i) =>
        h(
          'div',
          { style: { '--c': t.color } },
          h('b', {}, t.name),
          h('span', {}, i === 4 ? '0 of 1,000' : i === 0 ? '100+ of 1,000' : `${t.min}–${TIERS[i - 1].min - 1} of 1,000`),
          h('em', {}, i === 4 ? `${UNICORN_POINTS}` : `~${pointsFor(examples[i])}`),
        ),
      ),
    ),
  ]);
}
