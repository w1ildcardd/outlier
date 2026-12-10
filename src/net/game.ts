// The host's game rules for both multiplayer modes. Pure state + timers; the room link sends
// the state out. Every player (the host too) talks to it only through intents.
//
// RAREST WINS: everyone answers the same prompt in secret. The rarer your answer, the more
//   points; two players with the same answer CLASH and each get half. 5 rounds, most points wins.
// HOT POTATO: one player holds the fuse and must give an answer nobody in the room has said
//   yet for this prompt before it burns out. Rarer answers earn points; the fuse gets shorter
//   every pass. Let it burn out and you lose a life (3 each). Last one standing wins.
import { compile, judge, type Prompt } from '../core/rarity.ts';
import { checkUnknown } from '../core/learn.ts';
import { ALL_PROMPTS } from '../data/index.ts';
import type { Intent, Player, RevealRow, RoomState } from './room.ts';

export const COLORS = ['#ffd24a', '#47c99c', '#4f9dff', '#ff7a2f', '#8ce9ff', '#ff6a5c', '#a6f05a', '#ffffff'];
const ROUNDS = 5;
const ANSWER_MS = 25000;
const REVEAL_MS = 9000;
const FUSE_START = 12000;
const FUSE_MIN = 5000;
const FUSE_STEP = 600;
const BOOM_MS = 2600;
const LIVES = 3;

export class HostGame {
  state: RoomState;
  private answers = new Map<string, { display: string; typed: string }>();
  private prompt: Prompt | null = null;
  private usedPrompts = new Set<string>();
  private endsAt = 0;
  private timer = 0;
  onChange: (s: RoomState) => void = () => {};

  constructor(code: string, hostId: string, hostName: string) {
    this.state = {
      code, mode: 'rarest', phase: 'lobby', players: [], round: 0, rounds: ROUNDS,
      promptId: null, msLeft: 0, reveal: [], potato: null, seq: 0,
    };
    this.addPlayer(hostId, hostName);
    this.timer = window.setInterval(() => this.tick(), 100);
  }

  destroy() {
    window.clearInterval(this.timer);
  }

  private emit() {
    this.state.seq++;
    if (this.endsAt) this.state.msLeft = Math.max(0, this.endsAt - performance.now());
    this.onChange(this.state);
  }

  private addPlayer(id: string, name: string) {
    if (this.state.players.some((p) => p.id === id)) return;
    const used = new Set(this.state.players.map((p) => p.color));
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[this.state.players.length % COLORS.length];
    const clean = name.trim().slice(0, 14) || `Player ${this.state.players.length + 1}`;
    // late joiners in a running hot-potato game watch until the next game
    const lives = this.state.phase === 'lobby' || this.state.mode === 'rarest' ? LIVES : 0;
    this.state.players.push({ id, name: clean, color, score: 0, lives, answered: false, wins: 0 });
  }

  leave(id: string) {
    const s = this.state;
    const i = s.players.findIndex((p) => p.id === id);
    if (i < 0) return;
    s.players.splice(i, 1);
    this.answers.delete(id);
    if (s.potato?.holder === id && s.phase === 'potato') this.passTo(this.nextAlive(id, i - 1));
    if (s.phase === 'question' && this.everyoneAnswered()) this.toReveal();
    if (s.mode === 'potato' && (s.phase === 'potato' || s.phase === 'boom') && this.alive().length <= 1) this.toEnd();
    this.emit();
  }

  private pickPrompt() {
    const pool = ALL_PROMPTS.filter((p) => !this.usedPrompts.has(p.id));
    const def = (pool.length ? pool : ALL_PROMPTS)[Math.floor(Math.random() * (pool.length || ALL_PROMPTS.length))];
    this.usedPrompts.add(def.id);
    this.prompt = compile(def);
    this.state.promptId = def.id;
  }

  private alive() {
    return this.state.players.filter((p) => p.lives > 0);
  }

  private everyoneAnswered() {
    return this.state.players.length > 0 && this.state.players.every((p) => p.answered);
  }

  /** Next living player after `id` (wraps). */
  private nextAlive(id: string, fromIndex?: number): string {
    const ps = this.state.players;
    const start = fromIndex ?? ps.findIndex((p) => p.id === id);
    for (let k = 1; k <= ps.length; k++) {
      const p = ps[(start + k + ps.length) % ps.length];
      if (p && p.lives > 0) return p.id;
    }
    return ps[0]?.id ?? '';
  }

  handle(from: string, i: Intent) {
    const s = this.state;
    const me = s.players.find((p) => p.id === from);
    switch (i.t) {
      case 'hello':
        this.addPlayer(from, i.name);
        return this.emit();
      case 'mode':
        if (from !== s.players[0]?.id || s.phase !== 'lobby' && s.phase !== 'end') return;
        s.mode = i.mode;
        return this.emit();
      case 'start':
        if (from !== s.players[0]?.id) return;
        return this.start();
      case 'next':
        if (from !== s.players[0]?.id) return;
        if (s.phase === 'reveal') return this.nextRound();
        if (s.phase === 'end') return this.toLobby();
        return;
      case 'answer':
        if (!me) return;
        // not on the list: the host checks the encyclopedia, learns it, then handles it again
        if (this.prompt && judge(this.prompt, i.display).kind !== 'valid') {
          const P = this.prompt;
          void checkUnknown(P, i.display).then((r) => {
            if (r.ok && this.prompt === P) this.handle(from, i);
          });
          return;
        }
        if (s.mode === 'rarest' && s.phase === 'question' && !me.answered) {
          if (!this.prompt || judge(this.prompt, i.display).kind !== 'valid') return;
          this.answers.set(from, { display: i.display, typed: i.typed });
          me.answered = true;
          if (this.everyoneAnswered()) this.toReveal();
          return this.emit();
        }
        if (s.mode === 'potato' && s.phase === 'potato' && s.potato?.holder === from) return this.potatoAnswer(me, i.display);
    }
  }

  private start() {
    const s = this.state;
    if (s.mode === 'potato' && s.players.length < 2) return;
    this.usedPrompts.clear();
    for (const p of s.players) Object.assign(p, { score: 0, lives: LIVES, answered: false, wins: 0 });
    s.round = 0;
    if (s.mode === 'rarest') this.nextRound();
    else this.potatoStart(s.players[Math.floor(Math.random() * s.players.length)].id);
  }

  private toLobby() {
    this.endsAt = 0;
    Object.assign(this.state, { phase: 'lobby', round: 0, promptId: null, reveal: [], potato: null, msLeft: 0 });
    this.emit();
  }

  private toEnd() {
    this.endsAt = 0;
    this.state.phase = 'end';
    this.state.msLeft = 0;
  }

  // ------------------------------------------------------------ rarest wins
  private nextRound() {
    const s = this.state;
    if (s.round >= s.rounds) {
      this.toEnd();
      return this.emit();
    }
    s.round++;
    this.pickPrompt();
    this.answers.clear();
    for (const p of s.players) p.answered = false;
    s.reveal = [];
    s.phase = 'question';
    this.endsAt = performance.now() + ANSWER_MS;
    this.emit();
  }

  private toReveal() {
    const s = this.state;
    const P = this.prompt!;
    const rows: RevealRow[] = s.players.map((p) => {
      const a = this.answers.get(p.id);
      const v = a ? judge(P, a.display) : null;
      if (!a || !v || v.kind !== 'valid') return { id: p.id, typed: a?.typed ?? '', display: null, count: null, tier: null, points: 0, clash: false };
      return { id: p.id, typed: a.typed, display: v.entry.display, count: v.count, tier: v.tier.id, points: v.points, clash: false };
    });
    // same answer as someone else in the room: a clash, half points each
    for (const r of rows) {
      if (!r.display) continue;
      if (rows.filter((o) => o.display === r.display).length > 1) {
        r.clash = true;
        r.points = Math.round(r.points / 2);
      }
    }
    const best = Math.max(0, ...rows.map((r) => r.points));
    for (const r of rows) {
      const p = s.players.find((x) => x.id === r.id)!;
      p.score += r.points;
      if (best > 0 && r.points === best) p.wins++;
    }
    // common first, rarest last: the reveal builds up
    s.reveal = rows.sort((a, b) => a.points - b.points);
    s.phase = 'reveal';
    this.endsAt = performance.now() + REVEAL_MS;
  }

  // ------------------------------------------------------------ hot potato
  private potatoStart(holder: string) {
    const s = this.state;
    this.pickPrompt();
    s.phase = 'potato';
    s.round++;
    s.potato = { holder, fuseMs: FUSE_START, msLeft: FUSE_START, used: [], last: null, boomBy: null };
    this.endsAt = performance.now() + FUSE_START;
    this.emit();
  }

  private passTo(id: string) {
    const pt = this.state.potato!;
    pt.holder = id;
    pt.fuseMs = Math.max(FUSE_MIN, pt.fuseMs - FUSE_STEP);
    this.endsAt = performance.now() + pt.fuseMs;
  }

  private potatoAnswer(me: Player, display: string) {
    const pt = this.state.potato!;
    const v = judge(this.prompt!, display);
    if (v.kind !== 'valid') return;
    if (pt.used.some((u) => u.display === v.entry.display)) return; // the client shows "already said"
    pt.used.push({ display: v.entry.display, tier: v.tier.id, by: me.id });
    pt.last = { by: me.id, display: v.entry.display, tier: v.tier.id, points: v.points };
    me.score += v.points;
    this.passTo(this.nextAlive(me.id));
    this.emit();
  }

  private boom() {
    const s = this.state;
    const pt = s.potato!;
    const p = s.players.find((x) => x.id === pt.holder);
    if (p) p.lives--;
    pt.boomBy = pt.holder;
    pt.last = null;
    s.phase = 'boom';
    this.endsAt = performance.now() + BOOM_MS;
    this.emit();
  }

  // ------------------------------------------------------------ clock
  private tick() {
    const s = this.state;
    if (!this.endsAt) return;
    const left = this.endsAt - performance.now();
    if (left > 0) {
      // keep everyone's countdown honest a few times a second
      if (Math.floor(left / 1000) !== Math.floor(s.msLeft / 1000)) this.emit();
      return;
    }
    this.endsAt = 0;
    if (s.phase === 'question') {
      this.toReveal();
      this.emit();
    } else if (s.phase === 'reveal') this.nextRound();
    else if (s.phase === 'potato') this.boom();
    else if (s.phase === 'boom') {
      if (this.alive().length <= 1) {
        this.toEnd();
        this.emit();
      } else {
        const by = s.potato!.boomBy!;
        const still = s.players.find((p) => p.id === by && p.lives > 0);
        this.potatoStart(still ? by : this.nextAlive(by));
      }
    }
  }
}
