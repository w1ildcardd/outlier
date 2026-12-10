// Multiplayer rooms. The host's browser is the server: it keeps the state, judges answers and
// sends the whole state to everyone after each change; players send intents.
// Messages travel through free public MQTT brokers over secure WebSockets (no account). A
// direct browser-to-browser link (WebRTC) failed between friends on different home networks,
// because routers block it without a paid relay; a broker works from anywhere a web page does.
// Every side connects to every broker that answers, so a room survives one broker being down.
// Topics: <ROOT><CODE>/down (host → everyone) and <ROOT><CODE>/up (players → host).
import mqtt, { type MqttClient } from 'mqtt';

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
  | { t: 'ping' }
  | { t: 'bye' };

/** Host → players. `kicked` names the one player it is for. */
type Down = { t: 'state'; state: RoomState } | { t: 'kicked'; to: string; reason: string } | { t: 'ping' } | { t: 'closed' };
/** Player → host: who, a per-sender counter (drops the copy that came through a second broker), the intent. */
type Up = { from: string; n: number; i: Intent };

const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const ROOT = 'outlier-game/v1/';
const down = (code: string) => `${ROOT}${code}/down`;
const up = (code: string) => `${ROOT}${code}/up`;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const parse = <T>(buf: Uint8Array): T | null => {
  try {
    return JSON.parse(new TextDecoder().decode(buf)) as T;
  } catch {
    return null;
  }
};

const OFFLINE = 'Could not reach the online server. Check your connection and try again.';

function connectOne(url: string, id: string): Promise<MqttClient> {
  return new Promise((resolve, reject) => {
    const c = mqtt.connect(url, { clientId: `outlier-${id}-${Math.random().toString(36).slice(2, 6)}`, clean: true, keepalive: 20, connectTimeout: 7000, reconnectPeriod: 2000 });
    const timer = setTimeout(() => (c.end(true), reject(new Error('timeout'))), 8000);
    c.once('connect', () => (clearTimeout(timer), resolve(c)));
  });
}

/** Every broker that answers: waits for the first, then gives the others a moment more. */
async function connectSome(id: string, graceMs = 1500): Promise<MqttClient[]> {
  const got: MqttClient[] = [];
  let done = false;
  const tries = BROKERS.map((u) =>
    connectOne(u, id).then(
      (c) => (done ? c.end(true) : got.push(c)),
      () => {},
    ),
  );
  const firstThenGrace = (async () => {
    while (!got.length) await sleep(50);
    await sleep(graceMs);
  })();
  await Promise.race([Promise.all(tries), firstThenGrace]);
  done = true;
  if (!got.length) throw new Error(OFFLINE);
  return got;
}

/** Host side: owns the room code and hears every player. */
export class HostLink {
  code = '';
  readonly myId = 'h' + uid();
  private clients: MqttClient[] = [];
  private seen = new Map<string, number>();
  private lastN = new Map<string, number>();
  private watch = 0;
  private closed = false;
  onIntent: (from: string, i: Intent) => void = () => {};
  onLeave: (id: string) => void = () => {};

  async open(): Promise<string> {
    this.clients = await connectSome(this.myId);
    for (let attempt = 0; attempt < 5 && !this.code; attempt++) {
      const code = newCode();
      if (!(await this.taken(code))) this.code = code;
    }
    if (!this.code) throw new Error('Could not make a room. Try again.');
    for (const c of this.clients) {
      c.subscribe(up(this.code), { qos: 1 });
      c.on('message', (topic, buf) => topic === up(this.code) && this.receive(parse<Up>(buf)));
    }
    // players ping every 2 s; anyone silent for 8 s has gone (closed tab, lost signal)
    this.watch = window.setInterval(() => {
      const now = performance.now();
      for (const [id, t] of this.seen) if (now - t > 8000) this.drop(id);
      this.publish({ t: 'ping' });
    }, 2000);
    addEventListener('pagehide', () => this.close(), { once: true });
    return this.code;
  }

  /** A code is taken while another host is pinging on it (every 2 s). */
  private async taken(code: string): Promise<boolean> {
    let heard = false;
    const hear = (topic: string) => topic === down(code) && (heard = true);
    for (const c of this.clients) (c.on('message', hear), c.subscribe(down(code), { qos: 0 }));
    await sleep(2300);
    for (const c of this.clients) (c.off('message', hear), c.unsubscribe(down(code)));
    return heard;
  }

  private receive(m: Up | null) {
    if (!m || typeof m.from !== 'string' || !m.i || m.from === this.myId) return;
    if (m.n <= (this.lastN.get(m.from) ?? 0)) return; // same message via the other broker
    this.lastN.set(m.from, m.n);
    if (m.i.t === 'bye') return this.drop(m.from);
    if (!this.seen.has(m.from)) {
      if (m.i.t !== 'hello') return; // a player we dropped: they must rejoin
      if (this.seen.size >= 7) return this.publish({ t: 'kicked', to: m.from, reason: 'Room is full (8 players).' });
    }
    this.seen.set(m.from, performance.now());
    if (m.i.t !== 'ping') this.onIntent(m.from, m.i);
  }

  private drop(id: string) {
    if (!this.seen.delete(id)) return;
    this.onLeave(id);
  }

  private publish(m: Down) {
    if (!this.code) return;
    const s = JSON.stringify(m);
    const qos = m.t === 'ping' ? 0 : 1;
    for (const c of this.clients) if (c.connected) c.publish(down(this.code), s, { qos });
  }

  broadcast(state: RoomState) {
    this.publish({ t: 'state', state });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    window.clearInterval(this.watch);
    this.publish({ t: 'closed' });
    // let the goodbye leave before the sockets close
    const cs = this.clients;
    setTimeout(() => cs.forEach((c) => c.end(true)), 300);
  }
}

/** Player side: talks to the host through every broker it reached. */
export class GuestLink {
  readonly myId = 'g' + uid();
  private clients: MqttClient[] = [];
  private code = '';
  private n = 0;
  private closing = false;
  private beat = 0;
  private watch = 0;
  private lastSeq = -1;
  onState: (s: RoomState) => void = () => {};
  onClosed: (reason: string) => void = () => {};

  async join(code: string, name: string): Promise<void> {
    this.code = code;
    this.clients = await connectSome(this.myId);
    let heard = performance.now();
    await new Promise<void>((resolve, reject) => {
      let joined = false;
      const timer = setTimeout(() => reject(new Error('No room with that code. Check the letters with your friend.')), 8000);
      const onMsg = (topic: string, buf: Uint8Array) => {
        if (topic !== down(code) || this.closing) return;
        const m = parse<Down>(buf);
        if (!m) return;
        heard = performance.now();
        if (m.t === 'state') {
          if (!m.state.players.some((p) => p.id === this.myId)) return; // not let in yet
          if (!joined) (joined = true, clearTimeout(timer), resolve());
          if (m.state.seq === this.lastSeq) return; // the copy from the other broker
          this.lastSeq = m.state.seq;
          this.onState(m.state);
        } else if (m.t === 'kicked' && m.to === this.myId) {
          this.closing = true;
          if (!joined) (clearTimeout(timer), reject(new Error(m.reason)));
          else this.onClosed(m.reason);
        } else if (m.t === 'closed' && joined) {
          this.closing = true;
          this.onClosed('The host left the room.');
        }
      };
      for (const c of this.clients) (c.on('message', onMsg), c.subscribe(down(code), { qos: 1 }));
      // say hello until the host lets us in (the first one can beat our subscription)
      const hello = () => !joined && !this.closing && this.send({ t: 'hello', name });
      setTimeout(hello, 300);
      const again = window.setInterval(() => (joined || this.closing ? window.clearInterval(again) : hello()), 1500);
    });
    this.beat = window.setInterval(() => this.send({ t: 'ping' }), 2000);
    this.watch = window.setInterval(() => {
      if (this.closing) return window.clearInterval(this.watch);
      if (performance.now() - heard > 10000) {
        this.closing = true;
        this.onClosed('Lost the connection to the host.');
      }
    }, 2000);
    addEventListener('pagehide', () => this.close(), { once: true });
  }

  send(i: Intent) {
    if (!this.code) return;
    const s = JSON.stringify({ from: this.myId, n: ++this.n, i } satisfies Up);
    const qos = i.t === 'ping' ? 0 : 1;
    for (const c of this.clients) if (c.connected) c.publish(up(this.code), s, { qos });
  }

  close() {
    window.clearInterval(this.beat);
    window.clearInterval(this.watch);
    if (!this.closing) this.send({ t: 'bye' });
    this.closing = true;
    const cs = this.clients;
    setTimeout(() => cs.forEach((c) => c.end(true)), 300);
  }
}
