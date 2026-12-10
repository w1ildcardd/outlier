// Saved settings and daily results. Every storage call is guarded: private windows and
// blocked storage must never break the game.
import type { TierId } from './rarity.ts';

export interface Settings {
  music: number; // 0..1
  sfx: number;
  ui: number;
  reducedMotion: boolean;
  timer: 20 | 30 | 0; // seconds per prompt, 0 = relaxed (no timer)
}

export interface RoundRecord {
  promptId: string;
  prompt: string;
  typed: string;
  answer: string | null; // canonical answer, null if none
  count: number | null;
  tier: TierId | null;
  points: number;
}

export interface DayRecord {
  date: string;
  day: number;
  score: number;
  rounds: RoundRecord[];
}

const KEY_SETTINGS = 'outlier.settings.v1';
const KEY_DAYS = 'outlier.days.v1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: play on without saving */
  }
}

// Full motion by default, even when the OS asks for reduced motion: the owner's PC reports
// "reduce" (Windows animation effects off) and the game is built around its animations.
// Players who want calm turn on "Reduce motion" in Settings.
export const settings: Settings = read<Settings>(KEY_SETTINGS, {
  music: 0.55,
  sfx: 0.8,
  ui: 0.6,
  reducedMotion: false,
  timer: 20,
});

export function saveSettings() {
  write(KEY_SETTINGS, settings);
}

let days: Record<string, DayRecord> = read<Record<string, DayRecord>>(KEY_DAYS, {});

export function getDay(date: string): DayRecord | undefined {
  return days[date];
}

export function saveDay(rec: DayRecord) {
  days[rec.date] = rec;
  write(KEY_DAYS, days);
}

/** Consecutive days played, counting back from today (or yesterday if today isn't played yet). */
export function streak(todayKey: string, prevKey: (k: string) => string): number {
  let k = days[todayKey] ? todayKey : prevKey(todayKey);
  let n = 0;
  while (days[k]) {
    n++;
    k = prevKey(k);
  }
  return n;
}

export function bestScore(): number {
  return Object.values(days).reduce((m, d) => Math.max(m, d.score), 0);
}

// Rounds of today's daily set finished so far, so leaving mid-set can't re-roll answers.
const KEY_PROGRESS = 'outlier.progress.v1';
let progress = read<{ date: string; rounds: RoundRecord[] }>(KEY_PROGRESS, { date: '', rounds: [] });

export function getProgress(date: string): RoundRecord[] {
  return progress.date === date ? progress.rounds : [];
}

export function saveProgress(date: string, rounds: RoundRecord[]) {
  progress = { date, rounds };
  write(KEY_PROGRESS, progress);
}

export function resetProgress() {
  days = {};
  progress = { date: '', rounds: [] };
  write(KEY_DAYS, days);
  write(KEY_PROGRESS, progress);
}
