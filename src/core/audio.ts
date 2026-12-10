// Sound: the owner's library picks (public/audio/lib/manifest.json) first, our synthesised
// sounds (public/audio/*.wav, tools/gen-audio.mjs) as the fallback for any missing cue.
// Three buses with their own sliders: music, effects, menu sounds.
import { Howl, Howler } from 'howler';
import { settings } from './store.ts';

const base = import.meta.env.BASE_URL + 'audio/';

const SYNTH = [
  'ui_tap', 'ui_hover', 'key', 'swish', 'submit', 'scan', 'pop', 'step0', 'step1', 'step2', 'step3', 'step4',
  'stamp_herd', 'stamp_niche', 'stamp_rare', 'stamp_outlier', 'stamp_unicorn', 'invalid', 'tick', 'timeup',
  'count', 'gauge', 'rank',
];
/** Library cue → synth stand-in when the library has no pick. */
const FALLBACK: Record<string, string> = {
  ui_open: 'swish', ui_back: 'ui_tap', suggest: 'step2', dive_whoosh: 'submit', rumble: 'scan',
  crack: 'stamp_herd', impact_small: 'stamp_herd', impact_big: 'stamp_outlier', lava: 'stamp_outlier',
  sparkle: 'stamp_rare', reward: 'stamp_niche', fanfare: 'stamp_unicorn', mp_join: 'step2',
  potato_tick: 'tick', potato_boom: 'stamp_outlier', win: 'rank',
};
const UI_CUES = new Set(['ui_tap', 'ui_hover', 'ui_open', 'ui_back', 'key', 'swish', 'suggest']);

interface Lib { file: string; gainDb?: number }
const sounds = new Map<string, { howl: Howl; gain: number }>();
let music: Record<'menu' | 'game', { howl: Howl; gain: number } | null> = { menu: null, game: null };
let current: 'menu' | 'game' | null = null;
let wanted: 'menu' | 'game' = 'menu';
let unlocked = false;

for (const name of SYNTH) sounds.set(name, { howl: new Howl({ src: [base + name + '.wav'], pool: 8 }), gain: 1 });

const dbToGain = (db = 0) => Math.pow(10, db / 20);

/** Load the library manifest; anything it names replaces the synth sound of that cue. */
export async function loadLibrary() {
  let lib: Record<string, Lib> = {};
  try {
    const res = await fetch(base + 'lib/manifest.json', { cache: 'no-cache' });
    if (res.ok) lib = await res.json();
  } catch {
    /* no library: synth only */
  }
  for (const [cue, entry] of Object.entries(lib)) {
    if (!entry?.file) continue;
    const howl = new Howl({ src: [base + entry.file], pool: 6, loop: cue.startsWith('music_'), preload: true });
    const gain = Math.min(2, dbToGain(entry.gainDb));
    if (cue === 'music_menu') music.menu = { howl, gain };
    else if (cue === 'music_game') music.game = { howl, gain };
    else sounds.set(cue, { howl, gain });
  }
  // no library music: the synth loop serves both
  if (!music.menu || !music.game) {
    const loop = { howl: new Howl({ src: [base + 'music.wav'], loop: true }), gain: 1 };
    music.menu ??= loop;
    music.game ??= loop;
  }
  if (unlocked) setMusic(wanted);
}

export function play(name: string, opts: { rate?: number; vol?: number } = {}) {
  const s = sounds.get(name) ?? sounds.get(FALLBACK[name] ?? '');
  if (!s) return;
  const bus = UI_CUES.has(name) ? settings.ui : settings.sfx;
  if (bus <= 0) return;
  const id = s.howl.play();
  s.howl.volume(Math.min(1, bus * s.gain * (opts.vol ?? 1)), id);
  if (opts.rate) s.howl.rate(opts.rate, id);
}

/** Switch music for the screen. Cuts instantly (owner taste), with a 15 ms click guard. */
export function setMusic(which: 'menu' | 'game') {
  wanted = which;
  if (!unlocked) return;
  const next = music[which];
  if (!next) return;
  if (current && music[current] !== next) {
    const old = music[current]!.howl;
    old.fade(old.volume(), 0, 15);
    setTimeout(() => old.stop(), 20);
  }
  if (!next.howl.playing()) next.howl.play();
  next.howl.volume(settings.music * next.gain);
  current = which;
}

export function applyVolumes() {
  if (current && music[current]) music[current]!.howl.volume(settings.music * music[current]!.gain);
}

/** Duck the music under big moments. */
export function duckMusic(ms = 1600, to = 0.3) {
  const m = current && music[current];
  if (!m) return;
  const v = settings.music * m.gain;
  m.howl.fade(v, v * to, 100);
  setTimeout(() => m.howl.fade(v * to, settings.music * m.gain, 700), ms);
}

/** QA: what the audio engine is doing right now. */
export function audioStatus() {
  const all = [...sounds.values()];
  const m = current && music[current];
  return {
    ctx: Howler.ctx?.state ?? 'none',
    sounds: `${all.filter((s) => s.howl.state() === 'loaded').length}/${all.length} loaded`,
    library: [...sounds.keys()].filter((k) => !SYNTH.includes(k)),
    music: m ? { which: current, playing: m.howl.playing(), volume: +m.howl.volume().toFixed(2), seconds: +m.howl.duration().toFixed(1) } : null,
  };
}

export function unlockAudio() {
  const ctx = Howler.ctx;
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  unlocked = true;
  setMusic(wanted);
}
