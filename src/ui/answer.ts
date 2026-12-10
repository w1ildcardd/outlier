// Answer box with "did you mean": the first Enter on a near-miss fills in the real answer,
// the second Enter sends it. Used by the multiplayer screens.
import gsap from 'gsap';
import { CornerDownLeft, CircleAlert, WandSparkles, LoaderCircle } from 'lucide';
import { judge, suggest, type Entry, type Prompt } from '../core/rarity.ts';
import { play } from '../core/audio.ts';
import { checkUnknown } from '../core/learn.ts';
import { button, h, icon, reduced } from './dom.ts';

const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export interface AnswerBox {
  el: HTMLElement;
  input: HTMLInputElement;
  enable(on: boolean): void;
  clear(): void;
  error(msg: string): void;
}

export function answerBox(
  prompt: () => Prompt | null,
  onValid: (entry: Entry, typed: string) => void,
  check: (entry: Entry) => string | null = () => null,
): AnswerBox {
  const input = h('input', {
    type: 'text', placeholder: 'Type your answer…', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    maxlength: 48, enterkeyhint: 'go', 'aria-label': 'Your answer',
  });
  const send = button(icon(CornerDownLeft, 26), 'primary', () => submit(), { 'aria-label': 'Submit' });
  const form = h('form.answer-form', {}, input, send);
  const hint = h('div.hint');
  const el = h('div.answer-zone', {}, form, hint);
  form.addEventListener('submit', (e) => (e.preventDefault(), submit()));
  input.addEventListener('input', () => {
    play('key', { rate: 0.85 + Math.random() * 0.35 });
    gsap.to(hint, { opacity: 0, duration: 0.15 });
  });

  const say = (cls: string, ...kids: (Node | string)[]) => {
    hint.className = 'hint ' + cls;
    hint.replaceChildren(...kids);
    gsap.fromTo(hint, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.2 });
  };
  const error = (msg: string) => {
    play('invalid');
    say('bad', icon(CircleAlert, 16), msg);
    if (!reduced()) gsap.fromTo(form, { x: -12 }, { x: 0, duration: 0.55, ease: 'elastic.out(1.4,0.25)' });
    input.select();
  };

  function submit() {
    const P = prompt();
    if (!P || input.disabled || input.readOnly) return;
    const v = judge(P, input.value);
    if (v.kind === 'empty') return input.focus();
    if (v.kind === 'valid') {
      const why = check(v.entry);
      if (why) return error(why);
      onValid(v.entry, v.typed);
      return;
    }
    const s = suggest(P, input.value);
    if (s) {
      input.value = title(s.display);
      play('suggest');
      say('suggest', icon(WandSparkles, 16), 'Did you mean ', h('b', {}, title(s.display)), '?', h('kbd', {}, 'Enter to send'));
      if (!reduced()) gsap.fromTo(input, { color: '#ffd24a' }, { color: '#f3efe7', duration: 0.8 });
      return;
    }
    if (v.reason !== 'Not on our list') return error(`${v.reason}. Try another!`);
    // not on the list: check the encyclopedia; a real member of the category is learned
    const typed = input.value.trim();
    input.readOnly = true;
    say('checking', icon(LoaderCircle, 16), 'Not on our list yet. Checking the archives…');
    void checkUnknown(P, typed)
      .catch(() => ({ ok: false as const, why: 'offline' }))
      .then((r) => {
        input.readOnly = false;
        if (input.disabled || prompt() !== P) return;
        if (!r.ok) return error('Not on our list. Try another!');
        const why = check(r.entry);
        if (why) return error(why);
        onValid(r.entry, typed);
      });
  }

  return {
    el,
    input,
    enable(on) {
      input.disabled = !on;
      send.toggleAttribute('disabled', !on);
      form.classList.toggle('off', !on);
      if (on) setTimeout(() => input.focus({ preventScroll: true }), 30);
    },
    clear() {
      input.value = '';
      gsap.set(hint, { opacity: 0 });
    },
    error,
  };
}
