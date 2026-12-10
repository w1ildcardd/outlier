// Multiplayer rooms over WebRTC (PeerJS). The host's browser is the server: it keeps the
// state, judges answers and sends the whole state to everyone after each change. Matchmaking
// uses PeerJS's free public signalling server (no account); after that, data flows
// browser-to-browser. A room code is the host's peer id.
import Peer, { type DataConnection } from 'peerjs';

export type Mode = 'rarest' | 'potato';

export interface Player {
  id: string;
  name: string;
  color: string;
  score: number;
  lives: number;
  answered: boolean;
  wins: number;
}

export interface RevealRow {
  id: string;
  typed: string;
  display: string | null;
  count: number | null;
  tier: string | null;
  points: number;
  clash: boolean;
}

export interface PotatoState {
  holder: string;
  fuseMs: number;
  msLeft: number;
  used: { display: string; tier: string; by: string }[];
  last: { by: string; display: string; tier: string; points: number } | null;
  boomBy: string | null;
}

export interface RoomState {
  code: string;
  mode: Mode;
  phase: 'lobby' | 'question' | 'reveal' | 'potato' | 'boom' | 'end';
  players: Player[];
  round: number;
  rounds: number;
  promptId: string | null;
  msLeft: number;
  reveal: RevealRow[];
  potato: PotatoState | null;
  /** Bumped on every change worth animating; clients compare it to their last one. */
  seq: number;
}

export type Intent =
  | { t: 'hello'; name: string }
  | { t: 'answer'; display: string; typed: string }
  | { t: 'mode'; mode: Mode }
  | { t: 'start' }
  | { t: 'next' }
  | { t: 'ping' };

type Msg = { t: 'state'; state: RoomState } | { t: 'kicked'; reason: string } | { t: 'ping' };

const PREFIX = 'outlier-room-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

function errText(e: unknown): string {
  const type = (e as { type?: string })?.type;
  if (type === 'peer-unavailable') return 'No room with that code.';
  if (type === 'unavailable-id') return 'That code is taken.';
  if (type === 'network' || type === 'server-error' || type === 'socket-error') return 'Could not reach the matchmaking server. Check your connection.';
  if (type === 'browser-incompatible') return 'This browser cannot do online play.';
  return 'Connection problem. Try again.';
}

/** Host side: owns the peer and every connection. */
export class HostLink {
  peer!: Peer;
  code = '';
  private conns = new Map<string, DataConnection>();
  private seen = new Map<string, number>();
  private watch = 0;
  onIntent: (from: string, i: Intent) => void = () => {};
  onLeave: (id: string) => void = () => {};

  async open(): Promise<string> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = newCode();
      try {
        await new Promise<void>((resolve, reject) => {
          const p = new Peer(PREFIX + code, { debug: 0 });
          p.once('open', () => {
            this.peer = p;
            resolve();
          });
          p.once('error', (e) => {
            p.destroy();
            reject(e);
          });
        });
        this.code = code;
        this.peer.on('connection', (c) => this.accept(c));
        // a closed tab can take WebRTC a long time to notice: drop anyone silent for 8 s
        this.watch = window.setInterval(() => {
          const now = performance.now();
          for (const [id, t] of this.seen) if (now - t > 8000) this.drop(id);
          for (const c of this.conns.values()) if (c.open) c.send({ t: 'ping' } satisfies Msg);
        }, 2000);
        addEventListener('pagehide', () => this.close(), { once: true });
        this.peer.on('error', () => {});
        return code;
      } catch (e) {
        if ((e as { type?: string }).type !== 'unavailable-id') throw new Error(errText(e));
      }
    }
    throw new Error('Could not make a room. Try again.');
  }

  private accept(c: DataConnection) {
    c.on('open', () => {
      if (this.conns.size >= 7) {
        c.send({ t: 'kicked', reason: 'Room is full (8 players).' } satisfies Msg);
        setTimeout(() => c.close(), 300);
        return;
      }
      this.conns.set(c.peer, c);
      this.seen.set(c.peer, performance.now());
    });
    c.on('data', (d) => {
      this.seen.set(c.peer, performance.now());
      if ((d as Intent).t !== 'ping') this.onIntent(c.peer, d as Intent);
    });
    const gone = () => this.drop(c.peer);
    c.on('close', gone);
    c.on('error', gone);
  }

  private drop(id: string) {
    this.seen.delete(id);
    const c = this.conns.get(id);
    if (!c) return;
    this.conns.delete(id);
    c.close();
    this.onLeave(id);
  }

  broadcast(state: RoomState) {
    const msg: Msg = { t: 'state', state };
    for (const c of this.conns.values()) if (c.open) c.send(msg);
  }

  get myId() {
    return this.peer?.id ?? 'host';
  }

  close() {
    window.clearInterval(this.watch);
    for (const c of this.conns.values()) c.close();
    this.peer?.destroy();
  }
}

/** Player side: one connection to the host. */
export class GuestLink {
  peer!: Peer;
  private conn!: DataConnection;
  onState: (s: RoomState) => void = () => {};
  onClosed: (reason: string) => void = () => {};
  private closing = false;
  private beat = 0;

  async join(code: string, name: string): Promise<void> {
    const p = new Peer({ debug: 0 });
    this.peer = p;
    await new Promise<void>((resolve, reject) => {
      const fail = (e: unknown) => reject(new Error(errText(e)));
      p.once('error', fail);
      p.once('open', () => {
        const c = p.connect(PREFIX + code, { reliable: true });
        this.conn = c;
        const timer = setTimeout(() => reject(new Error('No room with that code.')), 9000);
        c.once('open', () => {
          clearTimeout(timer);
          p.off('error', fail);
          p.on('error', () => {});
          this.send({ t: 'hello', name });
          this.beat = window.setInterval(() => this.send({ t: 'ping' }), 2000);
          addEventListener('pagehide', () => this.close(), { once: true });
          resolve();
        });
      });
    });
    let heard = performance.now();
    const watch = window.setInterval(() => {
      if (this.closing) return window.clearInterval(watch);
      if (performance.now() - heard > 10000) {
        window.clearInterval(watch);
        this.onClosed('Lost the connection to the host.');
      }
    }, 2000);
    this.conn.on('data', (d) => {
      heard = performance.now();
      const m = d as Msg;
      if (m.t === 'state') this.onState(m.state);
      else if (m.t === 'kicked') {
        this.closing = true;
        this.onClosed(m.reason);
      }
    });
    this.conn.on('close', () => !this.closing && this.onClosed('The host left the room.'));
  }

  get myId() {
    return this.peer?.id ?? '';
  }

  send(i: Intent) {
    if (this.conn?.open) this.conn.send(i);
  }

  close() {
    window.clearInterval(this.beat);
    this.closing = true;
    this.conn?.close();
    this.peer?.destroy();
  }
}
