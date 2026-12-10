import './styles.css';
import gsap from 'gsap';
import { initBackground } from './ui/bg.ts';
import { initFx } from './ui/fx.ts';
import { h, reduced } from './ui/dom.ts';
import { audioStatus, loadLibrary, setMusic, unlockAudio } from './core/audio.ts';
import { initParticles } from './ui/particles.ts';
import { learnedList, loadFame } from './core/learn.ts';
import { dailySet, dayNumber, localDateKey, practiceSet, SET_SIZE } from './core/daily.ts';
import { getDay, getProgress, saveDay, saveProgress } from './core/store.ts';
import { titleScreen } from './screens/title.ts';
import { playScreen, type Run } from './screens/play.ts';
import { resultsScreen } from './screens/results.ts';
import { closeDrawer } from './screens/drawer.ts';
import { multiMenu } from './screens/multi.ts';

export interface Screen {
  el: HTMLElement;
  focus?: HTMLElement;
  leave?: () => void;
}

const app = document.getElementById('app')!;
initBackground(app);
const stage = h('div.stage.shake-root');
app.append(stage);
initFx(app);
initParticles(app);
void loadLibrary();
await Promise.race([loadFame(), new Promise((r) => setTimeout(r, 10000))]); // topics must be in before a daily set is picked

// Browsers block sound until a gesture: the first touch anywhere starts audio + music.
const unlock = () => {
  unlockAudio();
  removeEventListener('pointerdown', unlock);
  removeEventListener('keydown', unlock);
};
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);
addEventListener('keydown', (e) => e.key === 'Escape' && closeDrawer());

let current: Screen | null = null;

/** Swap screens. The new screen arrives as one finished piece (no parts sliding in one by one). */
function show(next: Screen) {
  closeDrawer();
  const old = current;
  current = next;
  old?.leave?.();
  stage.append(next.el);
  if (old) {
    const o = old.el;
    o.style.pointerEvents = 'none';
    gsap.to(o, { opacity: 0, scale: 1.02, duration: reduced() ? 0.01 : 0.16, ease: 'power2.in', onComplete: () => o.remove() });
  }
  gsap.fromTo(next.el, { opacity: 0, scale: 0.985 }, { opacity: 1, scale: 1, duration: reduced() ? 0.01 : 0.26, ease: 'power2.out', delay: old ? 0.08 : 0 });
  setTimeout(() => next.focus?.focus({ preventScroll: true }), old ? 120 : 0);
}

function home() {
  setMusic('menu');
  show(titleScreen({ daily: startDaily, practice: startPractice, multi: startMulti, results: showTodayResults, refresh: home }));
}

function startMulti() {
  show(multiMenu({ home, show }));
}

function startDaily(): void {
  const date = localDateKey();
  if (getDay(date)) return showTodayResults();
  const run: Run = { mode: 'daily', date, day: dayNumber(), prompts: dailySet(), rounds: [...getProgress(date)] };
  playRound(run);
}

function startPractice() {
  playRound({ mode: 'practice', date: localDateKey(), day: 0, prompts: practiceSet(), rounds: [] });
}

function playRound(run: Run) {
  if (run.rounds.length >= SET_SIZE) return finish(run);
  show(playScreen(run, { done: () => playRound(run), quit: home }, stage));
}

function finish(run: Run) {
  const score = run.rounds.reduce((s, r) => s + r.points, 0);
  if (run.mode === 'daily') {
    saveDay({ date: run.date, day: run.day, score, rounds: run.rounds });
    saveProgress('', []);
  }
  setMusic('menu');
  show(resultsScreen({ day: run.mode === 'daily' ? run.day : null, score, rounds: run.rounds, replay: false }, { practice: startPractice, home }));
}

function showTodayResults(): void {
  const rec = getDay(localDateKey());
  if (!rec) return startDaily();
  show(resultsScreen({ day: rec.day, score: rec.score, rounds: rec.rounds, replay: true }, { practice: startPractice, home }));
}

home();

// QA hook: navigation + audio state (nothing secret). In dev, __qaClock() drives GSAP from a timer
// so animations still finish in a hidden QA tab (hidden tabs pause requestAnimationFrame).
if (import.meta.env.DEV) Object.assign(window, { __qaClock: () => setInterval(() => gsap.ticker.tick(), 16) });
Object.assign(window, { __outlier: { home, startDaily, startPractice, startMulti, audioStatus, learned: learnedList } });
