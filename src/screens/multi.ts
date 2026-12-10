import gsap from 'gsap';
import { ArrowLeft, Users, Plus, LogIn, Copy, Crown, Heart, Check, Bomb, Trophy, Play, ArrowRight, Flame, Gem } from 'lucide';
import { compile, examplesByTier, tierPointsText, tierById, type Prompt } from '../core/rarity.ts';
import { play, duckMusic, setMusic } from '../core/audio.ts';
import { ALL_PROMPTS } from '../data/index.ts';
import { iconFor } from '../data/icons.ts';
import { GuestLink, HostLink, cleanCode, type Intent, type Mode, type RoomState } from '../net/room.ts';
import { HostGame } from '../net/game.ts';
import { answerBox } from '../ui/answer.ts';
import { button, h, icon, reduced } from '../ui/dom.ts';
import { flash, flyText, shake, shockwave } from '../ui/fx.ts';
import { fx } from '../ui/particles.ts';
import { Oddo } from '../ui/mascot.ts';
import type { Screen } from '../main.ts';

const NAME_KEY = 'outlier.name.v1';
const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
const savedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
};
const saveName = (n: string) => {
  try {
    localStorage.setItem(NAME_KEY, n);
  } catch {
    /* private mode */
  }
};

const MODES: Record<Mode, { name: string; line: string; icon: typeof Gem }> = {
  rarest: { name: 'Rarest Wins', line: 'Same prompt for everyone. The rarest answer scores most. Same answer as a friend? You clash and split the points.', icon: Gem },
  potato: { name: 'Hot Potato', line: 'Pass the fuse: name something nobody has said yet before it burns out. It gets shorter every pass. 3 lives.', icon: Bomb },
};

// ---------------------------------------------------------------- menu: create or join

export function multiMenu(nav: { home: () => void; show: (s: Screen) => void }): Screen {
  setMusic('menu');
  const name = h('input', { type: 'text', maxlength: 14, placeholder: 'Your name', value: savedName(), 'aria-label': 'Your name', autocomplete: 'off' });
  const code = h('input', { type: 'text', maxlength: 4, placeholder: 'CODE', 'aria-label': 'Room code', autocomplete: 'off', autocapitalize: 'characters', class: 'code-in' });
  code.addEventListener('input', () => (code.value = cleanCode(code.value)));
  const status = h('div.mp-status');
  let busy = false;

  const need = () => {
    const n = name.value.trim();
    if (!n) {
      say('Pick a name first.', true);
      name.focus();
      return null;
    }
    saveName(n);
    return n;
  };
  const say = (msg: string, bad = false) => {
    status.className = 'mp-status' + (bad ? ' bad' : '');
    status.textContent = msg;
    if (bad) play('invalid');
  };

  const create = button([icon(Plus), 'Create room'], 'primary big', async () => {
    const n = need();
    if (!n || busy) return;
    busy = true;
    say('Opening a room…');
    const link = new HostLink();
    try {
      const c = await link.open();
      const game = new HostGame(c, link.myId, n);
      const room = roomScreen({ me: link.myId, host: true, send: (i) => game.handle(link.myId, i), leave: () => (game.destroy(), link.close(), nav.home()) });
      // render a copy: the game mutates one state object, and the screen compares the new state
      // with the last one it drew (mode picked, player joined, fuse passed)
      game.onChange = (s) => {
        link.broadcast(s);
        room.render(structuredClone(s));
      };
      link.onIntent = (from, i) => game.handle(from, i);
      link.onLeave = (id) => game.leave(id);
      nav.show(room);
      room.render(structuredClone(game.state));
    } catch (e) {
      link.close();
      say((e as Error).message, true);
    }
    busy = false;
  });

  const join = button([icon(LogIn), 'Join'], 'pink', async () => {
    const n = need();
    if (!n || busy) return;
    const c = cleanCode(code.value);
    if (c.length !== 4) {
      say('Room codes are 4 letters.', true);
      return code.focus();
    }
    busy = true;
    say(`Joining ${c}…`);
    const link = new GuestLink();
    let room: ReturnType<typeof roomScreen> | null = null;
    let last: RoomState | null = null;
    link.onState = (s) => {
      last = s;
      room?.render(s);
    };
    link.onClosed = (reason) => {
      link.close();
      nav.home();
      toast(reason);
    };
    try {
      await link.join(c, n);
      room = roomScreen({ me: link.myId, host: false, send: (i) => link.send(i), leave: () => (link.close(), nav.home()) });
      nav.show(room);
      if (last) room.render(last);
    } catch (e) {
      link.close();
      say((e as Error).message, true);
    }
    busy = false;
  });
  code.addEventListener('keydown', (e) => e.key === 'Enter' && join.click());

  const back = button(icon(ArrowLeft), 'icon ghost', nav.home, { 'aria-label': 'Back' });
  const el = h(
    'div.screen.mp',
    {},
    h(
      'div.col',
      {},
      h('div.title-top', {}, back, h('span.pill', {}, icon(Users, 16), 'Play with friends'), h('span')),
      h('h2.mp-h', {}, 'Multiplayer'),
      h('label.field', {}, h('span.lbl', {}, 'Your name'), name),
      create,
      h('div.or', {}, h('span', {}, 'or join a friend')),
      h('div.join-row', {}, code, join),
      status,
      h('div.mp-modes', {}, ...(['rarest', 'potato'] as Mode[]).map((m) => h('div.mode-card', {}, icon(MODES[m].icon, 28), h('b', {}, MODES[m].name), h('p', {}, MODES[m].line)))),
      h('p.mp-note', {}, 'Works from anywhere: your friends open this page and type your 4-letter code.'),
    ),
  );
  return { el, focus: name.value ? create : name };
}

function toast(text: string) {
  const t = h('div.toast', {}, text);
  document.body.append(t);
  gsap.fromTo(t, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
  gsap.to(t, { y: 20, opacity: 0, delay: 2.4, duration: 0.3, onComplete: () => t.remove() });
}

// ---------------------------------------------------------------- the room

function roomScreen(o: { me: string; host: boolean; send: (i: Intent) => void; leave: () => void }): Screen & { render: (s: RoomState) => void } {
  let st: RoomState | null = null;
  let lastPhaseKey = '';
  let prompt: Prompt | null = null;
  let localEnd = 0;
  let raf = 0;
  const timers: number[] = [];
  const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));

  const codeEl = h('div.room-code');
  const modeChip = h('span.pill');
  const leaveBtn = button(icon(ArrowLeft), 'icon ghost', () => o.leave(), { 'aria-label': 'Leave room' });
  const head = h('header.room-head', {}, leaveBtn, h('div.room-id', {}, h('small', {}, 'ROOM CODE'), codeEl), modeChip);
  const roster = h('div.roster');
  const main = h('section.room-main');
  const oddo = new Oddo('room-oddo');
  const el = h('div.screen.room', {}, h('div.room-grid', {}, h('div.room-side', {}, head, roster, oddo.el), main));

  const box = answerBox(
    () => prompt,
    (entry, typed) => {
      if (!st) return;
      play('submit');
      o.send({ t: 'answer', display: entry.display, typed });
      if (st.mode === 'rarest') {
        box.enable(false);
        lockedNote.replaceChildren(icon(Check, 18), 'Locked in: ', h('b', {}, title(entry.display)));
        gsap.fromTo(lockedNote, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3 });
      } else box.clear();
    },
    (entry) => (st?.mode === 'potato' && st.potato?.used.some((u) => u.display === entry.display) ? 'Already said! Quick, another one!' : null),
  );
  const lockedNote = h('div.locked');

  const me = () => st?.players.find((p) => p.id === o.me);
  const nameOf = (id: string) => st?.players.find((p) => p.id === id)?.name ?? '?';
  const colorOf = (id: string) => st?.players.find((p) => p.id === id)?.color ?? '#fff';

  function renderRoster(s: RoomState) {
    const sorted = s.phase === 'lobby' ? s.players : [...s.players].sort((a, b) => (s.mode === 'potato' ? b.lives - a.lives || b.score - a.score : b.score - a.score));
    roster.replaceChildren(
      ...sorted.map((p, i) =>
        h(
          'div.pl',
          { class: `pl${p.id === o.me ? ' me' : ''}${s.mode === 'potato' && s.phase !== 'lobby' && p.lives <= 0 ? ' out' : ''}${s.potato?.holder === p.id && s.phase === 'potato' ? ' hot' : ''}`, style: { '--c': p.color }, 'data-id': p.id },
          h('i.dot', {}, p.name.slice(0, 1).toUpperCase()),
          h('span.nm', {}, p.name, i === 0 && s.phase === 'lobby' ? h('small', {}, ' host') : null),
          s.phase === 'question' ? h('span.ok', {}, p.answered ? icon(Check, 18) : '…') : null,
          s.mode === 'potato' && s.phase !== 'lobby' ? h('span.lives', {}, ...Array.from({ length: 3 }, (_, k) => h('i', { class: k < p.lives ? 'on' : '' }, icon(Heart, 14)))) : null,
          s.phase !== 'lobby' ? h('b.sc', {}, String(p.score)) : null,
        ),
      ),
    );
  }

  function promptCard(s: RoomState, extra?: Node) {
    const def = ALL_PROMPTS.find((p) => p.id === s.promptId)!;
    const fill = h('i');
    const card = h(
      'section.prompt-card',
      {},
      h('div.prompt-meta', {}, h('span', {}, def.cat), h('span', {}, s.mode === 'rarest' ? `Round ${s.round} / ${s.rounds}` : `Fuse ${s.round}`)),
      h('h2.prompt-text', {}, h('span.prompt-icon', {}, icon(iconFor(def.icon), 34)), h('span', {}, def.text)),
      h('div.timer', {}, fill),
      extra ?? null,
    );
    return { card, fill };
  }

  // a running countdown bar from the host's msLeft
  function runTimer(fill: HTMLElement, total: number, onTickSecond?: (s: number) => void) {
    cancelAnimationFrame(raf);
    let lastS = -1;
    const loop = () => {
      const left = Math.max(0, localEnd - performance.now());
      gsap.set(fill, { scaleX: left / total });
      const s = Math.ceil(left / 1000);
      if (s !== lastS) {
        lastS = s;
        onTickSecond?.(s);
      }
      if (left > 0) raf = requestAnimationFrame(loop);
    };
    loop();
  }

  // ------------------------------------------------------------ phases
  function lobby(s: RoomState) {
    const isHost = o.host;
    const cards = (['rarest', 'potato'] as Mode[]).map((m) =>
      button([icon(MODES[m].icon, 30), h('span.stack', {}, MODES[m].name, h('span.sub', {}, MODES[m].line))], 'mode-pick' + (s.mode === m ? ' on' : ''), () => isHost && o.send({ t: 'mode', mode: m }), isHost ? {} : { disabled: true }),
    );
    const enough = s.mode === 'rarest' ? s.players.length >= 1 : s.players.length >= 2;
    const start = isHost
      ? button([icon(Play), enough ? 'Start game' : 'Need 2 players'], 'primary big', () => o.send({ t: 'start' }), enough ? {} : { disabled: true })
      : h('div.waiting', {}, h('span.dots', {}, h('i'), h('i'), h('i')), 'Waiting for the host to start');
    const copy = button([icon(Copy, 18), 'Copy code'], 'ghost', async () => {
      try {
        await navigator.clipboard.writeText(s.code);
        toast('Code copied!');
      } catch {
        toast(`Code: ${s.code}`);
      }
    });
    main.replaceChildren(
      h('div.lobby', {}, h('h2.mp-h', {}, isHost ? 'Pick a mode' : 'Get ready'), h('div.mode-picks', {}, ...cards), start, h('div.lobby-foot', {}, h('span', {}, `Friends join with code `, h('b', {}, s.code)), copy)),
    );
  }

  function question(s: RoomState) {
    const { card, fill } = promptCard(s);
    localEnd = performance.now() + s.msLeft;
    box.clear();
    const mine = me();
    box.enable(!mine?.answered);
    lockedNote.replaceChildren();
    main.replaceChildren(h('div.phase', {}, card, box.el, lockedNote));
    runTimer(fill, 25000, (sec) => {
      if (sec <= 5 && sec > 0) {
        play('tick', { rate: 1 + (5 - sec) * 0.06 });
        card.querySelector('.timer')!.classList.add('hurry');
      }
    });
  }

  function reveal(s: RoomState) {
    const { card } = promptCard(s);
    card.querySelector('.timer')!.remove();
    const list = h('div.reveal-list');
    const nextBtn = o.host ? button(['Next round', icon(ArrowRight)], 'primary', () => o.send({ t: 'next' })) : h('div.waiting', {}, 'Next round soon…');
    // what each depth was worth on this prompt, with example answers
    const worth = h('div.worth');
    if (prompt)
      for (const { tier, items } of examplesByTier(prompt, 3))
        worth.append(
          h('div.wrow', { style: { '--c': tier.color } }, h('b', {}, tier.name), h('span', {}, items.map((x) => x.display).join(', ') || '—'),
            h('em', {}, tierPointsText(tier))),
        );
    main.replaceChildren(h('div.phase', {}, card, h('h3.rv-h', {}, 'What everyone said'), list, nextBtn, h('h3.rv-h', {}, 'What was worth what'), worth));
    const best = Math.max(0, ...s.reveal.map((r) => r.points));
    s.reveal.forEach((r, i) => {
      const t = tierById(r.tier);
      const row = h(
        'div.rv',
        { style: { '--c': t?.color ?? 'rgba(255,255,255,.3)', '--p': colorOf(r.id) } },
        h('i.dot', {}, nameOf(r.id).slice(0, 1).toUpperCase()),
        h('div', {}, h('div.who', {}, nameOf(r.id), r.clash ? h('span.clash', {}, 'CLASH') : null), h('div.ans', {}, r.display ? title(r.display) : r.typed ? `“${r.typed}”` : 'no answer')),
        h('div.tag', {}, h('b', {}, `+${r.points}`), t ? h('span', { class: 'chip ' + t.id }, t.name) : h('span.chip', { style: { '--c': 'rgba(255,255,255,.3)' } }, 'MISS')),
      );
      list.append(row);
      gsap.set(row, { opacity: 0, x: -30 });
      later((reduced() ? 0 : 450) + i * (reduced() ? 60 : 700), () => {
        const lvl = t ? ['surface', 'bedrock', 'cavern', 'crystal', 'magma', 'core'].indexOf(t.id) : -1;
        play(lvl >= 4 ? 'fanfare' : lvl >= 2 ? 'reward' : 'impact_small', { vol: 0.8 });
        gsap.to(row, { opacity: 1, x: 0, duration: 0.45, ease: 'back.out(2)' });
        const b = row.getBoundingClientRect();
        if (lvl >= 2) fx.sparks(b.right - 60, b.top + b.height / 2, [t!.color, '#fff'], 14 + lvl * 8);
        if (lvl >= 4) {
          fx.lavaSplash(b.left + b.width / 2, b.bottom, 70);
          shake(el, 6, 0.4);
          duckMusic(1400);
        }
        if (r.points === best && best > 0 && i === s.reveal.length - 1) {
          later(350, () => {
            row.classList.add('best');
            shockwave(row, t?.color ?? '#ffd24a', 4);
            oddo.react(Math.max(1, lvl));
          });
        }
        if (r.clash) later(200, () => play('crack'));
      });
    });
  }

  let potatoOrb: HTMLElement | null = null;
  function potato(s: RoomState, fresh: boolean) {
    const pt = s.potato!;
    const mine = pt.holder === o.me;
    if (fresh || !potatoOrb) {
      const { card } = promptCard(s);
      card.querySelector('.timer')!.remove();
      potatoOrb = h('div.orb', {}, h('div.orb-core'), h('div.orb-fuse', {}, h('i')), h('div.orb-who'));
      const used = h('div.used');
      main.replaceChildren(h('div.phase', {}, card, potatoOrb, box.el, used));
      box.clear();
    }
    const orb = potatoOrb!;
    const who = orb.querySelector('.orb-who')!;
    who.replaceChildren(mine ? h('b', {}, 'YOUR TURN!') : h('span', {}, h('b', { style: { color: colorOf(pt.holder) } }, nameOf(pt.holder)), ' has the fuse'));
    orb.style.setProperty('--c', colorOf(pt.holder));
    orb.classList.toggle('mine', mine);
    box.enable(mine);
    const used = main.querySelector('.used')!;
    used.replaceChildren(...pt.used.slice(-18).map((u) => h('span', { class: 'chip ' + u.tier, title: nameOf(u.by) }, title(u.display))));
    // the fuse
    localEnd = performance.now() + s.msLeft;
    const fill = orb.querySelector('.orb-fuse i') as HTMLElement;
    runTimer(fill, pt.fuseMs, (sec) => {
      if (sec <= 3 && sec > 0) play('potato_tick', { rate: 1 + (3 - sec) * 0.12 });
      orb.classList.toggle('critical', sec <= 3);
    });
    // a pass just happened: points fly from the answer, the orb jumps
    if (pt.last && !fresh) {
      const t = tierById(pt.last.tier)!;
      play('submit');
      if (!reduced()) gsap.fromTo(orb, { scale: 1.25 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1.2,0.4)' });
      const chip = roster.querySelector(`[data-id="${pt.last.by}"]`) as HTMLElement | null;
      if (chip) flyText(`+${pt.last.points}`, orb, chip, t.color);
      const b = orb.getBoundingClientRect();
      fx.sparks(b.left + b.width / 2, b.top + b.height / 2, [t.color, '#ffd24a', '#fff'], 30);
    }
  }

  function boom(s: RoomState) {
    const pt = s.potato!;
    cancelAnimationFrame(raf);
    box.enable(false);
    const b = (potatoOrb ?? main).getBoundingClientRect();
    play('potato_boom');
    flash('#ff7a2f', 0.7);
    shake(el, 12, 0.7);
    fx.lavaSplash(b.left + b.width / 2, b.top + b.height / 2, 120);
    fx.debris(b.left + b.width / 2, b.top + b.height / 2, ['#3a1a10', '#ff7a2f', '#1c1a17'], 40, false);
    oddo.react(-1);
    const p = s.players.find((x) => x.id === pt.boomBy);
    const out = p && p.lives <= 0;
    main.replaceChildren(
      h('div.phase.boom', {}, h('div.boom-word', {}, 'BOOM!'), h('p', {}, h('b', { style: { color: colorOf(pt.boomBy!) } }, nameOf(pt.boomBy!)), out ? ' is out of lives!' : ' got burned. -1 life')),
    );
    potatoOrb = null;
    const w = main.querySelector('.boom-word')!;
    if (!reduced()) gsap.fromTo(w, { scale: 2.6, opacity: 0, rotation: -8 }, { scale: 1, opacity: 1, rotation: -3, duration: 0.4, ease: 'back.out(2.4)' });
  }

  function end(s: RoomState) {
    cancelAnimationFrame(raf);
    box.enable(false);
    const order = [...s.players].sort((a, b) => (s.mode === 'potato' ? b.lives - a.lives || b.score - a.score : b.score - a.score));
    const win = order[0];
    const iWon = win?.id === o.me;
    play(iWon ? 'win' : 'reward');
    duckMusic(2200);
    oddo.react(iWon ? 5 : 1);
    const again = o.host ? button([icon(Play), 'Back to lobby'], 'primary big', () => o.send({ t: 'next' })) : h('div.waiting', {}, 'Waiting for the host…');
    main.replaceChildren(
      h(
        'div.phase.final',
        {},
        h('div.crown', {}, icon(Crown, 54)),
        h('h2.win-name', { style: { '--c': win?.color ?? '#ffd24a' } }, win ? win.name : 'Nobody'),
        h('p.win-line', {}, s.mode === 'potato' ? 'Last one standing' : `wins with ${win?.score ?? 0} points`),
        h('div.standings', {}, ...order.map((p, i) => h('div.st', { style: { '--c': p.color } }, h('b.pos', {}, String(i + 1)), h('i.dot', {}, p.name[0].toUpperCase()), h('span', {}, p.name), h('b', {}, s.mode === 'potato' ? `${p.score} pts` : `${p.score}`), s.mode === 'rarest' ? h('small', {}, icon(Trophy, 13), ` ${p.wins}`) : h('small', {}, icon(Flame, 13), ` ${p.lives}`)))),
        again,
      ),
    );
    if (!reduced()) {
      const n = main.querySelector('.win-name')!;
      gsap.fromTo(n, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'elastic.out(1.1,0.45)' });
    }
    fx.confetti(innerWidth / 2, innerHeight * 0.35, [win?.color ?? '#ffd24a', '#ffd24a', '#ffffff', '#ff7a2f'], 140);
  }

  function render(s: RoomState) {
    const prevSt = st;
    st = s;
    codeEl.textContent = s.code;
    modeChip.replaceChildren(icon(MODES[s.mode].icon, 16), MODES[s.mode].name);
    if (s.promptId && prompt?.def.id !== s.promptId) prompt = compile(ALL_PROMPTS.find((p) => p.id === s.promptId)!);
    if (s.phase !== 'lobby' && s.phase !== 'end') setMusic('game');
    else setMusic('menu');

    // join sound when someone new turns up
    if (prevSt && s.players.length > prevSt.players.length) play('mp_join');
    renderRoster(s);

    const key = `${s.phase}:${s.round}:${s.promptId}`;
    const fresh = key !== lastPhaseKey;
    const changed = !prevSt || prevSt.seq !== s.seq;
    lastPhaseKey = key;
    if (s.phase === 'lobby') return fresh || changed ? lobby(s) : undefined;
    if (s.phase === 'question') {
      if (fresh) question(s);
      else localEnd = performance.now() + s.msLeft;
      return;
    }
    if (s.phase === 'reveal') return fresh ? reveal(s) : undefined;
    if (s.phase === 'potato') {
      const passed = prevSt?.potato?.holder !== s.potato?.holder || prevSt?.potato?.used.length !== s.potato?.used.length;
      if (fresh || passed) potato(s, fresh);
      else localEnd = performance.now() + s.msLeft;
      return;
    }
    if (s.phase === 'boom') return fresh ? boom(s) : undefined;
    if (s.phase === 'end') return fresh ? end(s) : undefined;
  }

  return {
    el,
    render,
    leave: () => {
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
      oddo.destroy();
    },
  };
}
