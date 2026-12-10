import { Howl, Howler } from 'howler';
import { settings } from './store.ts';

const base = import.meta.env.BASE_URL + 'audio/';

type Bus = 'sfx' | 'ui';
const SFX: Record<string, Bus> = {
  ui_tap: 'ui', ui_hover: 'ui', key: 'ui', swish: 'ui',
  submit: 'sfx', scan: 'sfx', pop: 'sfx',
  step0: 'sfx', step1: 'sfx', step2: 'sfx', step3: 'sfx', step4: 'sfx',
  stamp_herd: 'sfx', stamp_niche: 'sfx', stamp_rare: 'sfx', stamp_outlier: 'sfx', stamp_unicorn: 'sfx',
  invalid: 'sfx', tick: 'sfx', timeup: 'sfx', count: 'sfx', gauge: 'sfx', rank: 'sfx',
};
export type SfxName = keyof typeof SFX;

const howls = new Map<string, Howl>();
for (const name of Object.keys(SFX)) {
  howls.set(name, new Howl({ src: [base + name + '.wav'], preload: true, pool: 8 }));
}

const music = new Howl({ src: [base + 'music.wav'], loop: true, volume: 0, preload: true, html5: false });
let musicStarted = false;

export function play(name: SfxName, opts: { rate?: number; vol?: number } = {}) {
  const h = howls.get(name);
  if (!h) return;
  const bus = SFX[name] === 'ui' ? settings.ui : settings.sfx;
  if (bus <= 0) return;
  const id = h.play();
  h.volume(bus * (opts.vol ?? 1), id);
  if (opts.rate) h.rate(opts.rate, id);
}

/** Start the music loop on the first user gesture (browsers block audio before one). */
export function startMusic() {
  if (musicStarted) return;
  musicStarted = true;
  music.play();
  music.fade(0, settings.music, 1200);
}

export function applyVolumes() {
  if (musicStarted) music.volume(settings.music);
}

/** Duck the music under big moments (results, unicorns). */
export function duckMusic(ms = 1600, to = 0.35) {
  if (!musicStarted) return;
  const v = settings.music;
  music.fade(v, v * to, 120);
  setTimeout(() => music.fade(v * to, settings.music, 600), ms);
}

/** QA: what the audio engine is doing right now. */
export function audioStatus() {
  const loaded = [...howls.values()].filter((h) => h.state() === 'loaded').length;
  return {
    ctx: Howler.ctx?.state ?? 'none',
    sfxLoaded: `${loaded}/${howls.size}`,
    music: { state: music.state(), playing: music.playing(), volume: +music.volume().toFixed(2), seconds: +music.duration().toFixed(1) },
  };
}

export function unlockAudio() {
  // Howler auto-unlocks on the first touch / click; resume a suspended context too.
  const ctx = Howler.ctx;
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  startMusic();
}
