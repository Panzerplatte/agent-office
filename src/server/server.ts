import os from 'node:os';
import http from 'node:http';
import https from 'node:https';
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import type { Config } from './config.js';
import { Auth, type Session } from './auth.js';
import { Accounts } from './accounts.js';
import { childEnv, resolveCommand } from './workers.js';
import { agentProviders, configuredProvider, OPEN_CODE_MODEL_MAX } from './agents.js';
import { createOpenCodeModelCatalogue } from './models.js';
import { Team } from './team.js';
import { Upgrader } from './upgrade.js';
import { Services } from './services.js';
import { TvBrowsers } from './tvbrowser.js';
import { ImageProxy } from './decor.js';
import { Ledger } from './usage.js';
import { PlanLimitsReader } from './limits.js';
import { Webhook } from './webhook.js';
import { MAX_WORKER_LIMIT, Machine, cpuTimes, parseWorkerLimit } from './machine.js';
import { ProcWatch, type WorkerRoot } from './procs.js';
import { Building, type FloorDef } from './building.js';
import { Floor, type FloorContext } from './floor.js';
import { Sky } from './sky.js';
import { Themes } from './theme.js';
import { OfficePrompts } from './prompts.js';
import { LeaveOnMerge } from './leave-on-merge.js';
import { RELAY_LOGIN, relayRequest, relayUpgrade, signInPage, stoppedPage, tunneledPort } from './relay.js';
import { ChatLog } from './history.js';
import { Arcade, HighScores } from './cabinet.js';
import { GOOD_RUN, SnakeArcade, SnakeScores } from './snake.js';
import { JumpRun, JumpRunTimes } from './jumprun.js';
import type { ChatLine, ClientMsg, FloorInfo, FloorView, Me, MeetingRequest, PeerInfo, SearchResults, ServerMsg, ServicesState } from '../shared/protocol.js';
import { GH_COMMENT_MAX, GH_LABEL_MAX, isAgentEffort, isAgentProvider, isSmokable } from '../shared/protocol.js';
import { DESK_BY_ID, elevatorSpot, seatHere, streetBelow } from '../shared/layout.js';
import { JUKEBOX_DEFAULT } from '../shared/jukebox.js';
import { Jukebox } from './jukebox.js';
import { checkFrame, scoreText, type CabinetFrame, type CabinetState } from '../shared/cabinet.js';
import { checkFrame as checkSnakeFrame, checkResult as checkSnakeResult, cleanName as cleanSnakeName, type SnakeFrame, type SnakeState } from '../shared/snake.js';
import { emptyDarts } from '../shared/darts.js';
import { emptyPool, isSolo, type PoolPlayback } from '../shared/pool.js';
import { isBusy } from '../shared/status.js';
import { shopItem } from '../shared/shop.js';
import { Aquariums } from './aquarium.js';
import { Chips, activeMsg, basketOf, chipsId, shotAtHoop, type ChipsTopEntry } from './chips.js';
import { Poker } from './poker.js';
import { ACTIVE_FOR, GOLF_CLOSE, creditWork, workTime, type ChipsTopRow } from '../shared/chips.js';
import { SEARCH_MAX, SEARCH_MIN, searchKey } from '../shared/search.js';
import { WB_MAX_FILE_BYTES } from '../shared/whiteboard.js';
import { MAX_FLOORS } from '../shared/floors.js';
import { lookFromSeed, sanitizeLook } from '../shared/avatar.js';
import { EMOTE_EVERY, EmoteBucket, isEmote } from '../shared/emotes.js';
import { WHISTLE_SERVER_EVERY, WhistleGate, whistleHearers } from '../shared/whistle.js';
import { type Notice, asNotice, notice } from '../shared/notices.js';
import { isThemePick } from '../shared/theme.js';
import { isFloorStyle } from '../shared/floorstyle.js';
import { PROMPTS, PROMPT_MAX, isPromptId } from '../shared/prompts.js';
import { ROOF, drinkAt } from '../shared/rooftop.js';
import { CASINO, SECRET_HATCH, casinoSpotOf } from '../shared/casino.js';
import { BUNKER } from '../shared/bunker/index.js';
import { Bunker } from './bunker/index.js';
import { hasAshtray } from '../shared/smoking.js';
import { BlackjackTable } from './blackjack.js';
import { SLOT_MACHINES } from '../shared/casino.js';
import { Slots } from './slots.js';
import { OnlineBlackjack, atPc } from './onlineblackjack.js';
import { Roulette } from './roulette.js';
import { Crash } from './crash.js';
import { HouseBank } from './housebank.js';
import { Plinko } from './plinko.js';
import { Market, type Closed as MarketClosed } from './market.js';
import { TICK_MS as MARKET_TICK_MS } from '../shared/market.js';
import { SECRET_MOTION, SecretDoor } from '../shared/secretdoor.js';
import { CrashStats, type CrashBoardEntry } from './crashstats.js';
import type { CrashBoard, CrashBoardRow } from '../shared/crash.js';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

const CLEANUPS = new Set(['keep', 'worktree', 'all']);

type ToastLevel = Extract<ServerMsg, { t: 'toast' }>['level'];

interface Client {
  id: string;
  ws: WebSocket;
  peer: PeerInfo;
  /** Signed in with this account; none means the shared office password. */
  accountId?: string;
  /** Whether this person was last told they're an admin (see `me`). */
  admin: boolean;
  /** Signed out while connected; whatever it still sends is dropped until the socket closes. */
  out?: boolean;
  attached: Set<string>;
  /** Terminals whose output was skipped because this client fell behind; re-snapshotted later. */
  stale: Set<string>;
  lastMoveAt: number;
  lastActAt: number;
  lastGongAt: number;
  /** When they last hit a golf ball off the balcony. */
  lastGolfAt: number;
  /** Chips: who they are to the bank (see server/chips.ts), when they last did something, and when their last golf ball (not paid for yet) was hit. */
  chips: string;
  chipsActiveAt: number;
  golfShotAt: number;
  /** When they last blew the DJ's air horn on the roof. */
  lastHornAt: number;
  /** When they may blow the whistle again (see 'whistle'), and whether it's still trilling. */
  whistle: WhistleGate;
  whistling: boolean;
  emotes: EmoteBucket;
  /** An emote of theirs went out that they haven't stopped: the only time a stop is worth passing on. */
  emoting: boolean;
  /** Has the floor's whiteboard open. */
  whiteboard: boolean;
  lastWbPointerAt: number;
  /** Has the floor's lounge TV open full screen (frames come faster then, see tvbrowser.ts). */
  tvWatch: boolean;
  /** At the arcade cabinet on their floor, playing `game` (see Arcade); `frame` is it as it looks now. */
  playing: boolean;
  game?: string;
  frame?: CabinetFrame;
  lastFrameAt: number;
  /** At the Snake machine on their floor; `snakeGame` is the game they're on (see SnakeArcade), `snakeFrame` how it looks now. */
  snaking: boolean;
  snakeGame?: string;
  snakeFrame?: SnakeFrame;
  lastSnakeFrameAt: number;
  /** When this client last said it was typing, per terminal (see 'term.typing'). */
  typingAt: Map<string, number>;
  /** Cleared at each heartbeat ping and set again by the pong; still clear at the next one means gone. */
  isAlive: boolean;
}

const SLOW_CLIENT_BYTES = 8 * 1024 * 1024;
/** The least time between two 'term.typing' notes from one person in one terminal. */
const TYPING_GAP_MS = 500;

function findPublicDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [path.resolve(here, '../../public'), path.resolve(here, '../../dist/public')];
  for (const c of candidates) if (existsSync(path.join(c, 'index.html'))) return c;
  throw new Error(`Client bundle not found (looked in ${candidates.join(', ')}). Run \`npm run build\`.`);
}

function clientIp(req: http.IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const fwd = req.headers['x-forwarded-for'];
    // The rightmost hop is the one our proxy appended; anything left of it is client-controlled.
    if (typeof fwd === 'string' && fwd) return fwd.split(',').pop()!.trim();
  }
  return req.socket.remoteAddress ?? '?';
}

function isSecure(req: http.IncomingMessage, cfg: Config): boolean {
  if (cfg.tls) return true;
  return cfg.trustProxy && req.headers['x-forwarded-proto'] === 'https';
}

function readBody(req: http.IncomingMessage, limit = 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Whether the page asking is the office itself, so another site can't open a socket with a visitor's cookie. */
function sameOrigin(req: http.IncomingMessage, cfg: Config): boolean {
  const origin = req.headers.origin;
  const host = (cfg.trustProxy && (req.headers['x-forwarded-host'] as string)) || req.headers.host;
  try {
    return !!origin && new URL(origin).host === host;
  } catch {
    return false;
  }
}

function refuseUpgrade(socket: Duplex) {
  socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
  socket.destroy();
}

function send(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(json);
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** Where someone going to another floor says they arrive (see `floor.go`): on the grounds, or nowhere (the elevator). */
function arrivalSpot(at: unknown): { x: number; y: number; z: number; rotY: number } | undefined {
  if (!at || typeof at !== 'object') return undefined;
  const a = at as Record<string, unknown>;
  const clamp = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, num(v)));
  // Down on the street from a floor high up, the street is a long way down.
  return { x: clamp(a.x, -60, 60), y: clamp(a.y, streetBelow(MAX_FLOORS - 1), 10), z: clamp(a.z, -60, 60), rotY: num(a.rotY) };
}
const issueNumber = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : undefined);
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const TOO_MANY_ATTEMPTS = 'Too many attempts. Try again in a few minutes.';
/** WebSocket close code for a session that stopped counting: the account was revoked, or the shared password switched off. */
const SIGNED_OUT = 4001;
/** The most chat lines, and lines per worker's terminal, a search answers with. */
const SEARCH_CHAT_HITS = 50;
const SEARCH_TERMINAL_HITS = 25;

export async function startServer(cfg: Config) {
  const publicDir = findPublicDir();
  const accounts = new Accounts(cfg.dataDir);
  const auth = new Auth(cfg.verifier, cfg.salt, cfg.secret, accounts);
  const clients = new Map<string, Client>();
  // Kept on disk, so a restart doesn't wipe it.
  const chat = new ChatLog(cfg.dataDir);
  // The arcade's high scores: one table for the whole building, on every floor's cabinet. The office
  // follows every game and puts the scores up itself (see Arcade).
  const highScores = new HighScores(cfg.dataDir);
  // And the Snake machine's, the same: one table for the building, the office checking every result.
  const snakeScores = new SnakeScores(cfg.dataDir);
  const jumpRun = new JumpRun(new JumpRunTimes(cfg.dataDir));
  // Chips: everyone's balance, kept on disk. A change goes to every page of theirs.
  const chips = new Chips(cfg.dataDir, {
    onChange: (who, state, change, quiet) => {
      for (const c of clients.values()) if (c.chips === who) sendTo(c, { t: 'chips', chips: state, change, ...(quiet ? { quiet } : {}) });
    },
    // The leaderboard, for the casino's board: to everyone, each with their own row marked.
    onTop: (top) => {
      for (const c of clients.values()) sendTo(c, { t: 'chips.top', top: chipsTopFor(c, top) });
    },
    onCredit: (who) => {
      for (const c of clients.values()) if (c.chips === who) sendTo(c, { t: 'toast', ...notice('chips.creditPaid'), level: 'info' });
    },
    nameOf: (who) => (who.startsWith('account:') ? accounts.get(who.slice('account:'.length))?.name : undefined),
    online: (who) => [...clients.values()].some((c) => c.chips === who),
  });
  // The casino's house bank: every stake a player loses goes in (see shared/housebank.ts), and any
  // player may take chips out (the casino has no machine for it now, see #113). Everyone hears its total and the log, a moment after a
  // burst of bets.
  let houseBankSoon: ReturnType<typeof setTimeout> | null = null;
  const houseBank = new HouseBank(cfg.dataDir, chips, {
    onChange: () => {
      houseBankSoon ??= setTimeout(() => {
        houseBankSoon = null;
        houseBankChanged();
      }, 1000);
      houseBankSoon.unref?.();
    },
  });
  const houseBankChanged = () => {
    const bank = houseBank.state();
    for (const c of clients.values()) sendTo(c, { t: 'housebank', bank });
  };
  /** What `who` has on from the shop changed: their avatar on every page of theirs, for everyone, and the desks of the workers they hired. */
  const shopWorn = (who: string) => {
    const wear = chips.worn(who);
    for (const c of clients.values()) {
      if (c.chips !== who) continue;
      if (wear.length) c.peer.wear = wear;
      else delete c.peer.wear;
      broadcast({ t: 'peer.update', peer: c.peer });
    }
    broadcast({ t: 'shop.looks', looks: chips.looks() });
  };
  /** The leaderboard as `c` sees it: names and balances, their own row marked, nobody's id. */
  const chipsTopFor = (c: Client, top: ChipsTopEntry[]): ChipsTopRow[] => top.map(({ id, ...row }) => (id === c.chips ? { ...row, you: true } : row));
  // Blackjack: the casino's table, one for the whole building. Every stake and payout goes through the
  // chips bank (quietly: the table's panel shows them), by the chips id they sat down with.
  const blackjack = new BlackjackTable(
    {
      balance: (who) => chips.balance(who),
      take: (who, amount, why) => chips.bet(who, amount, why, { quiet: true }),
      give: (who, amount, why) => void chips.award(who, amount, why, { quiet: true }),
    },
    { changed: () => blackjackChanged(), house: houseBank },
  );
  /** Everyone in the casino hears how the blackjack table is now. */
  const blackjackChanged = () => {
    const json = JSON.stringify({ t: 'blackjack', blackjack: blackjack.state() } satisfies ServerMsg);
    for (const o of clients.values()) if (o.peer.floor === CASINO && o.ws.readyState === WebSocket.OPEN) o.ws.send(json);
  };
  /**
   * Whoever sits on one of the blackjack table's stools sits at the table, at that place (or back in
   * their own, kept while they were away); getting up, going upstairs or dropping out leaves them away.
   */
  const blackjackSeat = (c: Client) => {
    const at = c.peer.floor === CASINO ? casinoSpotOf(c.peer.seat) : undefined;
    const changed = at?.game === 'blackjack' ? blackjack.join(c.id, c.peer.name, c.chips, at.spot) : blackjack.away(c.id);
    if (changed) blackjackChanged();
  };
  // The casino's slot machines, one bank for the whole building: bets and payouts go through the chips,
  // and the jackpot they share is kept on disk. Everyone in the casino hears about every spin.
  const slots = new Slots(SLOT_MACHINES.length, chips, { dataDir: cfg.dataDir, onPaid: () => slotsChanged(), house: houseBank });
  const slotsChanged = () => {
    const json = JSON.stringify({ t: 'slots', slots: slots.state() } satisfies ServerMsg);
    for (const c of clients.values()) if (c.peer.floor === CASINO && c.ws.readyState === WebSocket.OPEN) c.ws.send(json);
  };
  // The casino's jukebox, one for everyone down there, kept in the office's own data dir (not a project's).
  const casinoJukebox = new Jukebox(cfg.dataDir, 'casino-jukebox.json');
  /** Everyone in the casino hears what its jukebox plays now, and who put it on. */
  const casinoJukeboxChanged = (toast: Notice) => {
    const msgs = [{ t: 'jukebox', state: casinoJukebox.state() }, { t: 'toast', ...toast, level: 'info' }] satisfies ServerMsg[];
    for (const c of clients.values()) if (c.peer.floor === CASINO) for (const m of msgs) sendTo(c, m);
  };
  // Online blackjack at the office PCs: tables for everyone sitting at a PC, on any floor, betting
  // through the same chips bank (quietly: the screen shows it). Every page hears it, for the monitors.
  const onlinebj = new OnlineBlackjack(
    {
      balance: (who) => chips.balance(who),
      take: (who, amount, why) => chips.bet(who, amount, why, { quiet: true }),
      give: (who, amount, why) => void chips.award(who, amount, why, { quiet: true }),
    },
    { changed: () => onlinebjChanged(), house: houseBank },
  );
  const onlinebjChanged = () => broadcast({ t: 'onlinebj', onlinebj: onlinebj.state() });
  /** Getting up from the PC (or leaving the floor) leaves the online table: away, the seat kept for a while. */
  const onlinebjSeat = (c: Client) => {
    if (!atPc(c.peer.seat) && onlinebj.away(c.id)) onlinebjChanged();
  };
  /** The casino's roulette table, one for the building: bets and payouts go through the chips bank (see roulette.ts). */
  const roulette = new Roulette(chips, { house: houseBank });
  /** The Crash screen on the casino's wall, one for the building: bets and cash-outs go through the chips bank (see crash.ts). */
  // Its scoreboard: who's bet the most and won the most on it, all-time, kept on disk. Any change goes
  // out to the casino once things have settled down for this tick (a round's crash settles everyone at once).
  let crashBoardSoon: ReturnType<typeof setTimeout> | null = null;
  const crashStats = new CrashStats(cfg.dataDir, {
    onChange: () => {
      crashBoardSoon ??= setTimeout(() => {
        crashBoardSoon = null;
        crashBoardChanged();
      }, 0);
    },
  });
  // What the casino won before the house bank existed goes in once (as far as the office still knows it).
  const backfilled = houseBank.backfill({ ledgers: chips.ledgers(), crashNets: crashStats.nets() });
  if (backfilled) {
    const counted = Object.entries(backfilled).map(([g, v]) => `${g} ${v}`);
    console.log(`  House bank: counted what the casino won before it existed: ${counted.length ? counted.join(', ') : 'nothing'} (chips)`);
  }
  const crash = new Crash(chips, {
    stats: crashStats,
    house: houseBank,
    // An auto-bet's news goes to its owner's pages in the casino.
    onAuto: (wallet, auto) => {
      for (const o of clients.values()) if (o.chips === wallet && o.peer.floor === CASINO) sendTo(o, { t: 'crash.auto', auto });
    },
  });
  /** `c` is leaving the casino (or the office): with no other page of theirs left down there, their Crash auto-bet stops. */
  const crashAutoLeft = (c: Client) => {
    if (c.peer.floor !== CASINO) return;
    if ([...clients.values()].some((o) => o !== c && o.chips === c.chips && o.peer.floor === CASINO)) return;
    if (crash.stopAuto(c.chips, 'left')) crashChanged();
  };
  /** The Plinko machine in the casino's main hall, one for the building: drops and payouts go through the chips bank (see plinko.ts). */
  const plinko = new Plinko(chips, { house: houseBank });
  // Its clock: one timer for the next ball to land (it's paid then), only while balls are falling.
  let plinkoClock: ReturnType<typeof setTimeout> | null = null;
  let plinkoClockAt = Infinity;
  const plinkoLoop = () => {
    plinkoClock = null;
    plinkoClockAt = Infinity;
    plinko.tick();
    plinkoWake();
  };
  const plinkoWake = () => {
    const at = plinko.nextAt();
    if (at >= plinkoClockAt) return;
    if (plinkoClock) clearTimeout(plinkoClock);
    plinkoClockAt = at;
    plinkoClock = setTimeout(plinkoLoop, Math.max(0, at - Date.now()));
  };
  // The trading desk on the casino's east wall, one for the building: the price runs nonstop, a tick a
  // second, and positions are kept on disk (see market.ts). Stakes and payouts go through the chips bank.
  const market = new Market(chips, {
    dataDir: cfg.dataDir,
    onFee: (_w, fee) => houseBank.lost('trading', fee),
    onLost: (_w, lost) => houseBank.lost('trading', lost),
  });
  /** To everyone in the casino: the desk as it is now (after a position opened or closed). */
  const marketChanged = () => {
    let json = '';
    for (const o of clients.values()) {
      if (o.peer.floor !== CASINO || o.ws.readyState !== WebSocket.OPEN) continue;
      json ||= JSON.stringify({ t: 'market', market: market.state() } satisfies ServerMsg);
      o.ws.send(json);
    }
  };
  /** To `wallet`'s pages in the casino: their positions now, and the one that just closed if one did. */
  const marketMine = (wallet: string, closed?: MarketClosed) => {
    for (const o of clients.values()) {
      if (o.chips === wallet && o.peer.floor === CASINO) sendTo(o, { t: 'market.mine', positions: market.positions(wallet), ...(closed ? { closed: { position: closed.position, close: closed.close } } : {}) });
    }
  };
  // Its clock: a tick a second, nonstop. Only put the news together when someone's in the casino.
  const marketClock = setInterval(() => {
    const closed = market.tick();
    let json = '';
    for (const o of clients.values()) {
      if (o.peer.floor !== CASINO || o.ws.readyState !== WebSocket.OPEN) continue;
      json ||= JSON.stringify({ t: 'market.tick', price: market.price, n: market.n } satisfies ServerMsg);
      o.ws.send(json);
    }
    for (const c of closed) marketMine(c.wallet, c);
    if (closed.length) marketChanged();
  }, MARKET_TICK_MS);
  // The casino's secret door: opened by whoever walks into it (see 'secretDoor.push'), shut again by the
  // office once nobody's in its way, going by where it last heard everyone is. Everyone down there sees it.
  const secretDoor = new SecretDoor();
  // The bunker under the casino, down the ladder in the secret room behind that door (see
  // shared/bunker/index.ts): everyone's own, played for the same chips.
  const bunker = new Bunker(cfg.dataDir, {
    chips,
    send: (who, msg) => {
      for (const c of clients.values()) if (c.chips === who) sendTo(c, msg);
    },
  });
  bunker.start();
  const secretDoorChanged = () => {
    const json = JSON.stringify({ t: 'secretDoor', door: secretDoor.state() } satisfies ServerMsg);
    for (const o of clients.values()) if (o.peer.floor === CASINO && o.ws.readyState === WebSocket.OPEN) o.ws.send(json);
  };
  const secretDoorClock = setInterval(() => {
    if (secretDoor.tick(Date.now(), [...clients.values()].map((c) => c.peer))) secretDoorChanged();
  }, SECRET_MOTION.tick);
  const arcade = new Arcade(highScores, (first) => {
    for (const f of floors.values()) cabinetChanged(f);
    if (first) toastFloor(floors.get(first.floor), notice('arcade.highScore', { name: first.score.name, score: scoreText(first.score.score) }));
  });
  const snakeArcade = new SnakeArcade(snakeScores);
  /** What the office is called where it has no project of its own to go by (webhooks, invites). */
  const officeName = cfg.project ? path.basename(cfg.project) : 'the office';
  const modelCommand = configuredProvider(cfg.agentCmd) === 'opencode' ? cfg.agentCmd : 'opencode';
  const openCodeModels = createOpenCodeModelCatalogue(
    modelCommand.includes('/') ? path.resolve(modelCommand) : modelCommand,
    cfg.dir,
  );

  const sendTo = (c: Client, msg: ServerMsg) => {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg));
  };
  const broadcast = (msg: ServerMsg, except?: string, droppable = false) => {
    const json = JSON.stringify(msg);
    for (const c of clients.values()) {
      if (c.id === except || c.ws.readyState !== WebSocket.OPEN) continue;
      if (droppable && c.ws.bufferedAmount > 4 * 1024 * 1024) continue;
      c.ws.send(json);
    }
  };
  const toastAll = (text: string | Notice, level: ToastLevel = 'info') => broadcast({ t: 'toast', ...asNotice(text), level });

  // --- The building: a floor per project, each with its own workers, boards and queue -----------
  const building = new Building(cfg.dataDir, cfg.projectsDir);
  if (cfg.projects) {
    const err = building.setProjectsDir(cfg.projects, 'the command line');
    if (err) console.error(`agent-office: --projects: ${err}`);
  }
  const floors = new Map<string, Floor>();
  /** Every floor's aquarium: when its fish were last fed (see aquarium.ts). */
  const aquariums = new Aquariums();
  const floorOf = (c: Client): Floor | undefined => (c.peer.floor ? floors.get(c.peer.floor) : undefined);
  /** The floor a worker sits on. Worker ids are unique across the building. */
  const workerFloor = (workerId: string): Floor | undefined => {
    for (const f of floors.values()) if (f.workers.get(workerId)) return f;
    return undefined;
  };
  /** To everyone on one floor. */
  const toFloor = (floor: Floor, msg: ServerMsg, droppable = false) => {
    const json = JSON.stringify(msg);
    for (const c of clients.values()) {
      if (c.peer.floor !== floor.id || c.ws.readyState !== WebSocket.OPEN) continue;
      if (droppable && c.ws.bufferedAmount > 4 * 1024 * 1024) continue;
      c.ws.send(json);
    }
  };
  const toastFloor = (floor: Floor | undefined, text: string | Notice, level: ToastLevel = 'info') => {
    if (floor) toFloor(floor, { t: 'toast', ...asNotice(text), level });
  };
  const floorInfos = (): FloorInfo[] => [
    ...[...floors.values()].map((f) => ({ ...f.info(), ...(building.isLocal(f.id) ? { local: true } : {}) })),
    ...building.pending().map((d) => ({ id: d.id, name: d.name, repo: d.repo, dir: d.dir, palette: d.palette, addedBy: d.addedBy, addedAt: d.addedAt, cloning: true, workers: 0, busy: 0, waiting: 0, people: 0 })),
  ];
  // The elevator's counts change with every worker update; tell everyone at most a few times a second.
  let floorsSent = '';
  let floorsTimer: NodeJS.Timeout | undefined;
  const floorsChanged = () => {
    floorsTimer ??= setTimeout(() => {
      floorsTimer = undefined;
      const list = floorInfos();
      const json = JSON.stringify(list);
      if (json === floorsSent) return;
      floorsSent = json;
      broadcast({ t: 'floors', floors: list });
    }, 250);
  };
  /** Tells just this person why their request didn't happen; nothing when there's no error. */
  const warn = (c: Client, error: string | Notice | undefined) => {
    if (error) sendTo(c, { t: 'toast', ...asNotice(error), level: 'warn' });
  };

  // --- Loopback-only endpoint for authenticated agent events -------------------------------
  let webhook!: Webhook;
  const hookServer = http.createServer(async (req, res) => {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      return send(res, 400, {});
    }
    if (url.pathname === '/office/queue') return officeQueue(req, res, url);
    if (req.method !== 'POST' || !['/hooks/claude', '/hooks/opencode', '/hooks/codex'].includes(url.pathname)) return send(res, 404, { ok: false });
    let payload: unknown = {};
    try {
      const body = await readBody(req);
      payload = body ? JSON.parse(body) : {};
    } catch {
      if (url.pathname !== '/hooks/claude') return send(res, 400, { ok: false });
      // permissive: a bad payload still counts as the event
    }
    const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    const workerId = url.searchParams.get('worker') ?? '';
    const workers = workerFloor(workerId)?.workers;
    if (!workers) return send(res, 401, {});
    const ok = url.pathname === '/hooks/opencode'
      ? workers.handleOpenCodeHook(workerId, token, payload)
      : url.pathname === '/hooks/codex'
        ? workers.handleCodexHook(workerId, token, url.searchParams.get('event') ?? '', payload)
        : workers.handleHook(workerId, token, url.searchParams.get('event') ?? '', payload);
    send(res, ok ? 200 : 401, {});
  });
  /**
   * The task queue, for the board agents (see stations.ts, which tells them how): GET lists it, POST
   * adds a task, DELETE with ?task= takes a waiting one off. The agent's own hook token says who's asking.
   */
  const officeQueue = async (req: http.IncomingMessage, res: http.ServerResponse, url: URL) => {
    const workerId = url.searchParams.get('worker') ?? '';
    const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    const floor = workerFloor(workerId);
    const agent = floor?.workers.authenticate(workerId, token);
    if (!floor || !agent) return send(res, 401, { error: 'Send your own AGENT_OFFICE_WORKER_ID as ?worker= and AGENT_OFFICE_HOOK_TOKEN as the bearer token' });
    if (!DESK_BY_ID.get(agent.deskId)?.station) return send(res, 403, { error: 'Only the agents standing by the boards can use the queue' });
    const view = () => {
      const q = floor.queue.state();
      return {
        maxWorkers: q.maxWorkers,
        tasks: q.tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, outcome: t.outcome, issue: t.issue, addedBy: t.addedBy, worker: t.workerName, branch: t.branch, pr: t.pr, error: t.error })),
      };
    };
    if (req.method === 'GET') return send(res, 200, view());
    if (req.method === 'DELETE') {
      const err = floor.queue.remove(url.searchParams.get('task') ?? '');
      return err ? send(res, 400, { error: err }) : send(res, 200, view());
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'GET, POST or DELETE' });
    let body: { prompt?: unknown; title?: unknown; issue?: unknown };
    try {
      body = JSON.parse(await readBody(req));
    } catch {
      return send(res, 400, { error: 'Send JSON: {"title": "…", "prompt": "…", "issue": 12}' });
    }
    const issue = Number.isInteger(body?.issue) && (body.issue as number) > 0 ? (body.issue as number) : undefined;
    const err = floor.queue.add(str(body?.prompt, 20000), agent.name, str(body?.title, 200) || undefined, issue);
    if (err) return send(res, 400, { error: err });
    const task = floor.queue.state().tasks.at(-1)!;
    toastFloor(floor, issue !== undefined ? notice('queue.agentQueuedIssue', { agent: agent.name, issue }) : notice('queue.agentQueuedTask', { agent: agent.name, title: task.title }));
    send(res, 200, { ok: true, task: { id: task.id, title: task.title, status: task.status } });
  };
  // Workers' terminals outlive a restart of the office (see ptys.ts) with this address in their
  // environment, so listen where the last office did when that port is free.
  const hookPortPath = path.join(cfg.dataDir, 'hook-port');
  const listenHooks = (port: number) =>
    new Promise<void>((resolve, reject) => {
      hookServer.once('error', reject);
      hookServer.listen(port, '127.0.0.1', () => {
        hookServer.off('error', reject);
        resolve();
      });
    });
  let lastHookPort = 0;
  try {
    lastHookPort = Number(readFileSync(hookPortPath, 'utf8')) || 0;
  } catch {
    // first start
  }
  await listenHooks(lastHookPort).catch(() => listenHooks(0));
  const hookPort = (hookServer.address() as { port: number }).port;
  writeFileSync(hookPortPath, String(hookPort), { mode: 0o600 });

  // Day, night and the weather outside the windows, the same for everyone.
  const sky = new Sky({ city: cfg.city, weather: cfg.weather }, (state) => broadcast({ t: 'sky', state }));
  sky.start();
  // Halloween or Christmas all over the building, the same for everyone (⚙️ Settings). On 'auto' it
  // goes by the calendar at the office, the sky's clock.
  const themes = new Themes(cfg.dataDir, () => sky.state.utcOffset, (state) => broadcast({ t: 'theme', state }));
  themes.start();
  // The prompts the office writes for workers by itself, and the worker everyone starts on (⚙️ Settings).
  const configured = configuredProvider(cfg.agentCmd);
  const prompts = new OfficePrompts(cfg.dataDir, { list: agentProviders(configured), configured }, (state) => broadcast({ t: 'prompts', state }));
  // Whether a worker whose pull request merged goes home by itself, on every floor (⚙️ Settings).
  const leaveOnMerge = new LeaveOnMerge(cfg.dataDir, (state) => broadcast({ t: 'leaveOnMerge', state }));

  // What the workers spend, all time and today, with the optional daily budget.
  const ledger = new Ledger(
    cfg.dataDir,
    { budget: cfg.budget, pauseHiring: cfg.budgetPause },
    (state) => broadcast({ t: 'usage', state }),
    toastAll,
  );

  // The Claude plan's 5-hour and weekly limits, for the meter under the workers: one account for
  // every floor.
  const limits = new PlanLimitsReader(
    configuredProvider(cfg.agentCmd) === 'claude' ? resolveCommand(cfg.agentCmd) : resolveCommand('claude'),
    childEnv(),
    () => clients.size > 0,
    (state) => broadcast({ t: 'limits', state }),
  );

  // Slack / Discord pings for workers that need input or finish (set from ⚙️ Settings or --webhook).
  webhook = new Webhook(cfg.dataDir, (workerId) => (workerId && workerFloor(workerId)?.def.name) || officeName, (state) => broadcast({ t: 'notify', state }));
  if (cfg.webhook !== undefined) {
    const err = webhook.set(cfg.webhook, 'the command line');
    if (err) console.error(`agent-office: --webhook: ${err}`);
  }

  // The machine's CPU and memory, for the monitor on the wall and a warning before hiring, and the
  // most workers the office runs at once, across every floor (--max-workers, or ⚙️ Settings).
  let memDropTold = false;
  const gb = (bytes: number) => `${(bytes / 2 ** 30).toFixed(1)} GB`;
  const machine = new Machine(
    cfg.dataDir,
    cfg.maxWorkers,
    () => {
      let n = 0;
      for (const f of floors.values()) n += f.workers.list().length;
      return n;
    },
    (state) => {
      // Once each time the total goes down a lot (a VM's host taking memory back), so people find out before everything gets slow.
      if (state.memDrop && !memDropTold) toastAll(notice('machine.memDropped', { from: gb(state.memDrop.from), now: gb(state.memTotal) }), 'warn');
      memDropTold = !!state.memDrop;
      broadcast({ t: 'machine', state });
    },
  );
  machine.start();
  // 🖥️ This machine, process by process: the table is only read while someone has it open.
  const procWatch = new ProcWatch({
    owners: () => {
      const workers: WorkerRoot[] = [];
      const hostPids: number[] = [];
      for (const f of floors.values()) {
        const host = f.workers.hostPid;
        if (host) hostPids.push(host);
        const pids = new Map(f.workers.owners().map((o) => [o.workerId, o.pid]));
        for (const w of f.workers.list()) {
          const issue = /\bissue #(\d+)/i.exec(w.prompt ?? '')?.[1];
          workers.push({ id: w.id, pid: pids.get(w.id), name: w.name, color: w.color, floor: f.def.name, status: w.status, task: w.task?.name, issue: issue ? Number(issue) : undefined, branch: w.worktree?.branch });
        }
      }
      return { workers, hostPids, serverPid: process.pid, uid: process.getuid?.() ?? -1 };
    },
    machine: () => {
      const m = machine.state();
      const strain = machine.strain(m.memTotal);
      return { cores: m.cores, memUsed: m.memUsed, memTotal: m.memTotal, balloon: m.balloon, memDrop: m.memDrop, pressure: m.pressure, strain: { mem: strain.mem !== undefined, cpu: strain.cpu !== undefined } };
    },
    cpuTimes,
    cores: () => os.cpus().length,
    send: (state, ids) => {
      for (const id of ids) {
        const c = clients.get(id);
        if (c) sendTo(c, { t: 'machine.procs', state });
      }
    },
  });
  /** Queues everywhere may be waiting for room under the worker limit: let them look again. */
  const pumpQueues = (except?: Floor) => {
    if (machine.limit === undefined) return;
    // Not right now: whoever freed the seat (a queue making room for its next task) takes it first.
    setImmediate(() => {
      for (const f of floors.values()) if (f !== except) f.queue.pump();
    });
  };

  // The lounge TVs' headless Chromium, shared by every floor and only running while one has a page on.
  const tvBrowsers = new TvBrowsers();
  const floorContext: FloorContext = {
    agentCmd: cfg.agentCmd,
    agentArgs: cfg.agentArgs,
    hook: { url: `http://127.0.0.1:${hookPort}`, token: '' },
    ledger,
    capacity: machine,
    prompts,
    emit: toFloor,
    toast: toastFloor,
    termData: (workerId, data, viewers) => {
      const json = JSON.stringify({ t: 'term.data', workerId, data } satisfies ServerMsg);
      for (const id of viewers) {
        const c = clients.get(id);
        if (!c || c.ws.readyState !== WebSocket.OPEN) continue;
        // A viewer on a slow link skips output and gets a fresh snapshot once it catches up,
        // instead of queueing unbounded data in server memory.
        if (c.stale.has(workerId) || c.ws.bufferedAmount > SLOW_CLIENT_BYTES) c.stale.add(workerId);
        else c.ws.send(json);
      }
    },
    changes: (state, ids) => {
      for (const id of ids) {
        const c = clients.get(id);
        if (c) sendTo(c, { t: 'changes', state });
      }
    },
    workerChanged: (floor, w) => {
      if (typeof w === 'string') {
        webhook.onWorkerGone(w);
        pumpQueues(floor);
      } else webhook.onWorker(w);
      machine.workersChanged();
      floorsChanged();
    },
    people: (floor) => {
      let n = 0;
      for (const c of clients.values()) if (c.peer.floor === floor.id) n++;
      return n;
    },
    peers: (floor) => [...clients.values()].filter((c) => c.peer.floor === floor.id).map((c) => c.peer),
    leaveOnMerge: () => leaveOnMerge.on,
    prMerged: (floor, n) => mergedChips(floor, n),
    tvBrowsers,
    service: (floor, port) => {
      const svc = services.lookup(port);
      return svc && svc !== 'gone' && floor.workers.get(svc.workerId) ? svc : undefined;
    },
    tvWatching: (floor) => [...clients.values()].some((c) => c.tvWatch && c.peer.floor === floor.id),
  };
  const openFloor = (def: FloorDef): Floor | undefined => {
    if (!existsSync(def.dir)) {
      console.error(`agent-office: the ${def.name} floor's checkout is gone (${def.dir}) — it stays closed until it's back`);
      return undefined;
    }
    try {
      const floor = new Floor(def, floorContext);
      floors.set(def.id, floor);
      return floor;
    } catch (err) {
      console.error(`agent-office: couldn't open the ${def.name} floor: ${(err as Error).message}`);
      return undefined;
    }
  };
  // Started in a project: it's a floor too (the one it has always been).
  if (cfg.project) building.ensureLocal(cfg.project, 'the office');
  for (const def of building.list()) openFloor(def);
  // Workers still running from the last office are back at their desks before anyone walks in.
  await Promise.all([...floors.values()].map((f) => f.ready));

  const team = new Team(cfg.publicHost, cfg.port);

  // Web servers the workers start, for the Services board and service tunnels (see relay.ts).
  // One scan covers every floor; each floor's board lists its own workers' servers.
  const servicesState = (floor: Floor | undefined, items = services.list()): ServicesState => ({
    items: floor ? items.filter((s) => floor.workers.get(s.workerId)) : [],
    port: cfg.port,
    ssh: team.ssh,
  });
  const services = new Services(
    () => [...floors.values()].flatMap((f) => f.workers.owners()),
    (items) => {
      for (const c of clients.values()) sendTo(c, { t: 'services', state: servicesState(floorOf(c), items) });
    },
  );

  /** Who has a floor's whiteboard open. */
  const drawing = (floor: Floor): string[] => [...clients.values()].filter((c) => c.whiteboard && c.peer.floor === floor.id).map((c) => c.id);
  const drawingChanged = (floor: Floor | undefined) => {
    if (floor) toFloor(floor, { t: 'wb.people', people: drawing(floor) });
  };

  /** Who's playing the arcade cabinet on a floor. */
  const cabinetPlayer = (floor: Floor): Client | undefined => [...clients.values()].find((c) => c.playing && c.peer.floor === floor.id);
  const cabinetState = (floor: Floor | undefined): CabinetState => {
    const p = floor && cabinetPlayer(floor);
    return { player: p ? { id: p.id, name: p.peer.name, game: p.game ?? '' } : null, scores: highScores.top() };
  };
  const cabinetChanged = (floor: Floor | undefined) => {
    if (floor) toFloor(floor, { t: 'cabinet', state: cabinetState(floor) });
  };
  /** `c` stepped away from the cabinet (or left the floor, or the office): their game waits, with its score so far on the table. */
  const stopPlaying = (c: Client, floor = floorOf(c)) => {
    if (!c.playing) return;
    if (floor) arcade.leave(c.game, floor.id);
    c.playing = false;
    c.game = undefined;
    c.frame = undefined;
    cabinetChanged(floor);
  };
  /** Who's at the Snake machine on a floor. */
  const snakePlayer = (floor: Floor): Client | undefined => [...clients.values()].find((c) => c.snaking && c.peer.floor === floor.id);
  const snakeState = (floor: Floor | undefined): SnakeState => {
    const p = floor && snakePlayer(floor);
    return { player: p ? { id: p.id, name: p.peer.name, game: p.snakeGame ?? '' } : null, scores: snakeScores.top() };
  };
  const snakeChanged = (floor: Floor | undefined) => {
    if (floor) toFloor(floor, { t: 'snake', state: snakeState(floor) });
  };
  /** `c` stepped away from the Snake machine (or left the floor, or the office): a game still on ends with no score. */
  const stopSnake = (c: Client, floor = floorOf(c)) => {
    if (!c.snaking) return;
    snakeArcade.leave(c.snakeGame);
    c.snaking = false;
    c.snakeGame = undefined;
    c.snakeFrame = undefined;
    snakeChanged(floor);
  };

  /** Everything on a floor, for whoever just arrived there. */
  const floorView = (floor: Floor | undefined): FloorView => ({
    floor: floor?.id ?? null,
    project: floor?.project ?? null,
    workers: floor?.workers.list() ?? [],
    issues: floor?.github.issues ?? { items: [], fetchedAt: 0, loading: false },
    pulls: floor?.github.pulls ?? { items: [], fetchedAt: 0, loading: false },
    queue: floor?.queue.state() ?? { tasks: [], maxWorkers: 0 },
    decor: floor?.decor.list() ?? [],
    services: servicesState(floor),
    tvBrowser: floor?.tv.state() ?? null,
    demoGallery: floor?.gallery.url ?? null,
    dog: floor?.dog.view() ?? null,
    cat: floor?.cat.view() ?? null,
    aquarium: floor ? aquariums.state(floor.id, floor.dir) : null,
    ball: floor?.court.state() ?? {},
    darts: floor?.darts.state() ?? emptyDarts(),
    pool: floor?.pool.state() ?? emptyPool(),
    jukebox: floor?.jukebox.state() ?? { on: false, track: JUKEBOX_DEFAULT, startedAt: Date.now(), elapsed: 0 },
    style: floor?.style.style ?? 'office',
    whiteboard: { elements: floor?.whiteboard.scene() ?? [], people: floor ? drawing(floor) : [] },
    meeting: floor?.meetings.state() ?? { current: null, past: [] },
    cabinet: { ...cabinetState(floor), frame: (floor && cabinetPlayer(floor)?.frame) ?? null },
    snake: { ...snakeState(floor), frame: (floor && snakePlayer(floor)?.snakeFrame) ?? null },
  });
  /** The rooftop bar: nobody works up there, so it has none of a floor's things. */
  const roofView = (): FloorView => ({ ...floorView(undefined), floor: ROOF });
  /** The casino in the basement: the same, one for the whole building (the games keep their own state). */
  /** The bunker under the casino: nothing of a floor's either (your own bunker comes on its own, see bunker.state). */
  const bunkerView = (): FloorView => ({ ...floorView(undefined), floor: BUNKER });
  const casinoView = (c: Client): FloorView => ({ ...floorView(undefined), floor: CASINO, blackjack: blackjack.state(), roulette: roulette.state(), crash: crash.state(), crashBoard: crashBoardFor(c), crashAuto: crash.autoState(c.chips), plinko: plinko.state(), market: market.state(), marketMine: market.positions(c.chips), secretDoor: secretDoor.state(), jukebox: casinoJukebox.state() });
  const screensOf = (c: Client, floor: Floor | undefined) => {
    for (const { workerId, frame } of floor?.workers.fullScreens() ?? []) sendTo(c, { t: 'screen', workerId, ...frame, full: true });
    // And what's on the lounge TV, which only sends a frame when the page changes.
    const tv = floor?.tv.frame();
    if (tv) sendTo(c, { t: 'tvbrowser.frame', ...tv });
  };
  /** Someone came onto a floor or left one: a floor's TV streams only while someone's there. */
  const tvPeopleChanged = () => {
    for (const f of floors.values()) f.tv.peopleChanged();
  };
  /** Where someone arriving goes: the floor they asked for, else the first one there is. */
  const arrivalFloor = (wanted: string | null): Floor | undefined => (wanted && floors.get(wanted)) || floors.values().next().value;

  const images = new ImageProxy();

  const upgrader = new Upgrader(
    (state) => broadcast({ t: 'upgrade', state }),
    () => {
      // cli.ts shuts down gracefully, leaving the workers running in their terminal host; systemd
      // (Restart=always) then starts the new version, which picks them back up.
      process.kill(process.pid, 'SIGTERM');
    },
  );

  // --- HTTP ------------------------------------------------------------------------------------
  const serveFile = (res: http.ServerResponse, file: string, cache: boolean) => {
    const ext = path.extname(file);
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': cache ? 'public, max-age=31536000, immutable' : 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
    });
    createReadStream(file).pipe(res);
  };

  /** A file of the client bundle, or undefined when it's missing, a folder, or outside the bundle. */
  const publicFile = (p: string): string | undefined => {
    const file = path.join(publicDir, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    return file.startsWith(publicDir + path.sep) && existsSync(file) && statSync(file).isFile() ? file : undefined;
  };

  /**
   * A password, claim-token or invite guess: counts it against the IP, then reads the small JSON
   * body. Undefined once it has already answered (rate limited, or a bad body).
   */
  const readGuess = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<{ ip: string; body: Record<string, unknown> } | undefined> => {
    const ip = clientIp(req, cfg.trustProxy);
    // Counted before the body is read, so parallel guesses can't all slip under the limit.
    if (!auth.allowAttempt(ip)) return void send(res, 429, { error: TOO_MANY_ATTEMPTS });
    try {
      const body = JSON.parse(await readBody(req, 4096));
      if (body && typeof body === 'object') return { ip, body };
    } catch {
      // answered below
    }
    send(res, 400, { error: 'Bad request' });
  };
  const signedIn = (req: http.IncomingMessage, accountId?: string) => ({ 'set-cookie': auth.cookie(req, auth.issue(accountId), isSecure(req, cfg)) });

  /** With a name, that person's own account; without one, the shared office password (while it's on). */
  const login = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const guess = await readGuess(req, res);
    if (!guess) return;
    const name = str(guess.body.name, 64).trim();
    const password = str(guess.body.password, 512);
    if (name) {
      const account = await accounts.check(name, password);
      if (!account) return send(res, 401, { error: 'Wrong name or password' });
      auth.recordSuccess(guess.ip);
      return send(res, 200, { ok: true }, signedIn(req, account.id));
    }
    if (!accounts.sharedPassword) return send(res, 401, { error: 'Sign in with your name and your own password' });
    if (!(await auth.checkPassword(password))) {
      return send(res, 401, { error: accounts.any ? 'Wrong password. With an account of your own, type your name too.' : 'Wrong password' });
    }
    auth.recordSuccess(guess.ip);
    return send(res, 200, { ok: true }, signedIn(req));
  };
  /** Which fields the sign-in forms ask for. */
  const loginOptions = () => ({ accounts: accounts.any, shared: accounts.sharedPassword });

  /**
   * An invite link: `peek` says who it's for; otherwise it makes the account and signs it in.
   * Counted like a password guess, since the token is one.
   */
  const join = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const guess = await readGuess(req, res);
    if (!guess) return;
    const token = str(guess.body.token, 128);
    const invite = accounts.findInvite(token);
    if (!invite) return send(res, 410, { error: 'This invite link has expired or was already used. Ask whoever sent it for a new one.' });
    auth.recordSuccess(guess.ip);
    if (guess.body.peek === true) return send(res, 200, { name: invite.name, role: invite.role, by: invite.createdBy, project: officeName });
    const r = await accounts.join(token, str(guess.body.name, 64), str(guess.body.password, 1024));
    if (typeof r === 'string') return send(res, 400, { error: r });
    console.log(`  ${r.name} joined the office with an invite from ${r.createdBy}`);
    accountsChanged();
    return send(res, 200, { ok: true, name: r.name }, signedIn(req, r.id));
  };

  /** The 🔎 search: chat lines, and lines of the terminals of every worker on that floor, with the words in them. */
  const search = (q: string, floor: Floor | undefined): SearchResults => {
    q = q.slice(0, SEARCH_MAX);
    const needle = searchKey(q);
    if (needle.length < SEARCH_MIN) return { q, chat: [], terminals: [], more: false };
    const said = chat.search(needle, SEARCH_CHAT_HITS);
    const shown = floor?.workers.search(needle, SEARCH_TERMINAL_HITS) ?? { hits: [], more: false };
    return { q, chat: said.hits, terminals: shown.hits, more: said.more || shown.more };
  };

  const handler = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    try {
      // A service tunnel (localhost:5173 -> the office): relay to that worker's server.
      const tunneled = tunneledPort(req, cfg.port);
      const svc = tunneled ? services.lookup(tunneled) : undefined;
      if (tunneled && svc) {
        if (req.method === 'POST' && req.url === RELAY_LOGIN) return await login(req, res);
        if (!auth.fromAnyCookie(req)) return signInPage(res, tunneled, loginOptions());
        if (svc === 'gone') return stoppedPage(res, tunneled);
        return relayRequest(req, res, svc);
      }
      let url: URL;
      let p: string;
      try {
        url = new URL(req.url ?? '/', 'http://x');
        p = decodeURIComponent(url.pathname);
      } catch {
        return send(res, 400, { error: 'Bad request' });
      }
      if (p === '/api/login' && req.method === 'POST') return await login(req, res);
      if (p === '/api/login' && req.method === 'GET') return send(res, 200, loginOptions());
      if (p === '/api/join' && req.method === 'POST') return await join(req, res);
      // One-time reveal of the generated password. After this the plaintext is gone for good.
      const claimable = !!cfg.claimToken && !cfg.claimed && !!cfg.password;
      if (p === '/api/claim' && req.method === 'GET') return send(res, 200, { claimable });
      if (p === '/api/claim' && req.method === 'POST') {
        const guess = await readGuess(req, res);
        if (!guess) return;
        if (!claimable) return send(res, 410, { error: 'This office has already been claimed. Sign in with the password you saved.' });
        if (!auth.checkToken(str(guess.body.token, 256), cfg.claimToken!)) return send(res, 403, { error: 'That claim link is not valid.' });
        const password = cfg.password!;
        cfg.markClaimed();
        auth.recordSuccess(guess.ip);
        console.log('  the office password was claimed — it will not be shown again');
        return send(res, 200, { password }, signedIn(req));
      }
      // A sign-in link the office printed in its terminal (/login#key=…), traded for a session once.
      if (p === '/api/link' && req.method === 'POST') {
        const guess = await readGuess(req, res);
        if (!guess) return;
        if (!accounts.sharedPassword || !auth.useLinkKey(str(guess.body.key, 128))) {
          return send(res, 410, { error: 'That sign-in link was already used. Sign in with the office password.' });
        }
        auth.recordSuccess(guess.ip);
        return send(res, 200, { ok: true }, signedIn(req));
      }
      if (p === '/api/logout' && req.method === 'POST') {
        return send(res, 200, { ok: true }, { 'set-cookie': auth.clearCookie(req) });
      }
      if (p === '/api/health') return send(res, 200, { ok: true });

      if (p.startsWith('/assets/')) {
        const file = publicFile(p);
        if (file) return serveFile(res, file, true);
        res.writeHead(404).end();
        return;
      }
      if (p === '/login' || p === '/login.html') return serveFile(res, path.join(publicDir, 'login.html'), false);
      if (p === '/claim' || p === '/claim.html') return serveFile(res, path.join(publicDir, 'claim.html'), false);
      if (p === '/join' || p === '/join.html') return serveFile(res, path.join(publicDir, 'join.html'), false);
      if (p === '/favicon.svg') return serveFile(res, path.join(publicDir, 'favicon.svg'), false);

      const session = auth.fromRequest(req);
      if (!session) {
        if (p.startsWith('/api/')) return send(res, 401, { error: 'Not logged in' });
        res.writeHead(302, { location: '/login' }).end();
        return;
      }
      if (p === '/api/whoami') return send(res, 200, { ok: true, me: meOf(session.account?.id) });
      if (p === '/api/agents/opencode/models' && req.method === 'GET') {
        try {
          return send(res, 200, { models: await openCodeModels.get() });
        } catch {
          return send(res, 502, { error: 'Could not load OpenCode models' });
        }
      }
      if (p === '/api/image' && req.method === 'GET') {
        // A picture on the wall, fetched by the office so the 3D view can draw it (see decor.ts).
        const r = await images.get(url.searchParams.get('url') ?? '');
        if ('error' in r) return send(res, r.status, { error: r.error });
        res.writeHead(200, {
          'content-type': r.type,
          'content-length': String(r.body.length),
          'cache-control': 'private, max-age=3600',
          'x-content-type-options': 'nosniff',
          // Opened on its own (an SVG, say), it still can't run anything on the office's origin.
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          'cross-origin-resource-policy': 'same-origin',
        });
        res.end(r.body);
        return;
      }
      // Which floor a request is about: its boards and its workers.
      const floor = floors.get(url.searchParams.get('floor') ?? '');
      if (p === '/api/whiteboard/file') {
        // Pictures on the whiteboard. Their ids are hashes of what's in them, so they never change.
        if (!floor) return send(res, 404, { error: 'No such floor' });
        if (req.method === 'GET') {
          const f = floor.whiteboard.file(url.searchParams.get('id') ?? '');
          if (!f) return send(res, 404, { error: 'No such picture' });
          return send(res, 200, f, { 'cache-control': 'private, max-age=31536000, immutable' });
        }
        if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
        if (!sameOrigin(req, cfg)) return send(res, 403, { error: 'Forbidden' });
        let body: unknown;
        try {
          body = JSON.parse(await readBody(req, WB_MAX_FILE_BYTES + 4096));
        } catch (err) {
          if ((err as Error).message === 'too large') return send(res, 413, { error: 'That picture is too big for the whiteboard' });
          return send(res, 400, { error: 'Bad request' });
        }
        const error = floor.whiteboard.addFile(body);
        return error ? send(res, 400, { error }) : send(res, 200, { ok: true });
      }
      if (p === '/api/changes/file') {
        // A changed picture in the Changes window at a desk: before (old) or after (new) the worker's edits.
        if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
        const workerId = str(url.searchParams.get('worker'), 32);
        const file = str(url.searchParams.get('path'), 4096);
        const side = url.searchParams.get('side');
        if (!workerId || !file || (side !== 'old' && side !== 'new')) return send(res, 400, { error: 'Bad request' });
        if (!floor) return send(res, 404, { error: 'No such floor' });
        if (!floor.workers.get(workerId)) return send(res, 404, { error: 'No such worker' });
        const r = await floor.changes.file(workerId, file, side);
        if ('error' in r) return send(res, r.status, { error: r.error });
        res.writeHead(200, {
          'content-type': r.type,
          'content-length': String(r.body.length),
          // The worker may change it again any moment.
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          'cross-origin-resource-policy': 'same-origin',
        });
        res.end(r.body);
        return;
      }
      if (p.startsWith('/api/docs') && req.method === 'GET') {
        // The bookshelf: the project's Markdown files, one to read, and the pictures in it (see docs.ts).
        if (!floor) return send(res, 404, { error: 'No such floor' });
        if (p === '/api/docs') return send(res, 200, await floor.docs.list());
        const file = str(url.searchParams.get('path'), 4096);
        if (!file) return send(res, 400, { error: 'Bad request' });
        if (p === '/api/docs/file') {
          const r = await floor.docs.read(file);
          return 'error' in r ? send(res, r.status, { error: r.error }) : send(res, 200, r);
        }
        if (p === '/api/docs/picture') {
          const r = await floor.docs.picture(file);
          if ('error' in r) return send(res, r.status, { error: r.error });
          res.writeHead(200, {
            'content-type': r.type,
            'content-length': String(r.body.length),
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            'cross-origin-resource-policy': 'same-origin',
          });
          res.end(r.body);
          return;
        }
        return send(res, 404, { error: 'Not found' });
      }
      if (p === '/api/search' && req.method === 'GET') return send(res, 200, search(url.searchParams.get('q') ?? '', floor));
      if (p.startsWith('/api/gh/') && req.method === 'GET') {
        // What the issue and PR windows show beyond the board cards (see github.ts).
        const n = Number(url.searchParams.get('number'));
        // The repo's labels (for the label picker) are the one thing not about a single issue or PR.
        if (p !== '/api/gh/labels' && (!Number.isSafeInteger(n) || n <= 0)) return send(res, 400, { error: 'Bad number' });
        if (!floor) return send(res, 404, { error: 'No such floor' });
        const github = floor.github;
        try {
          if (p === '/api/gh/pull') return send(res, 200, await github.pullDetail(n));
          if (p === '/api/gh/issue') return send(res, 200, await github.issueDetail(n));
          if (p === '/api/gh/labels') return send(res, 200, await github.repoLabels());
          if (p === '/api/gh/pull/diff') {
            const diff = await github.pullDiff(n);
            res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
            res.end(diff);
            return;
          }
        } catch (err) {
          return send(res, 502, { error: (err as Error).message });
        }
        return send(res, 404, { error: 'Not found' });
      }
      if (p === '/' || p === '/index.html') return serveFile(res, path.join(publicDir, 'index.html'), false);
      const file = publicFile(p);
      if (file) return serveFile(res, file, false);
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    } catch (err) {
      console.error(err);
      if (!res.headersSent) send(res, 500, { error: 'Internal error' });
    }
  };

  const server = cfg.tls ? https.createServer({ cert: cfg.tls.cert, key: cfg.tls.key }, handler) : http.createServer(handler);

  // --- WebSocket -------------------------------------------------------------------------------
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    const tunneled = tunneledPort(req, cfg.port);
    const svc = tunneled ? services.lookup(tunneled) : undefined;
    if (tunneled && svc) {
      if (svc !== 'gone' && auth.fromAnyCookie(req)) return relayUpgrade(req, socket, head, svc);
      return refuseUpgrade(socket);
    }
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://x');
    } catch {
      socket.destroy();
      return;
    }
    const session = url.pathname === '/ws' && sameOrigin(req, cfg) ? auth.fromRequest(req) : undefined;
    if (!session) return refuseUpgrade(socket);
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, url, session));
  });

  /** Who a connection is: its account's current name and role, or an admin guest on the shared password. */
  const meOf = (accountId: string | undefined): Me => {
    const a = accounts.get(accountId);
    return a ? { account: { name: a.name, role: a.role }, admin: a.role === 'admin' } : { admin: !accountId };
  };
  /** Still signed in: the account wasn't revoked, and the shared password wasn't switched off. */
  const stillIn = (c: Client) => (c.accountId ? !!accounts.get(c.accountId) : accounts.sharedPassword);
  const signOut = (c: Client) => {
    c.out = true;
    c.ws.close(SIGNED_OUT, 'Signed out');
  };
  const onlineAccounts = () => new Set([...clients.values()].map((c) => c.accountId).filter((id): id is string => !!id));
  /** Tells each admin what the accounts are now, and everyone whether they're (still) an admin. */
  const accountsChanged = () => {
    let state: ReturnType<Accounts['state']> | undefined;
    for (const c of clients.values()) {
      if (c.out) continue;
      if (!stillIn(c)) {
        signOut(c);
        continue;
      }
      const me = meOf(c.accountId);
      if (me.admin !== c.admin) {
        c.admin = me.admin;
        sendTo(c, { t: 'me', me });
      }
      if (me.admin) sendTo(c, { t: 'accounts', state: (state ??= accounts.state(onlineAccounts())) });
    }
  };

  const onConnection = (ws: WebSocket, url: URL, session: Session) => {
    const id = randomBytes(5).toString('hex');
    // Back where they were before a reload or a restart, else the first floor. Everyone arrives by elevator.
    const wanted = url.searchParams.get('floor');
    // Up on the roof, as long as there's a building under it.
    const onRoof = wanted === ROOF && floors.size > 0;
    // Or down in the casino, the same.
    const inCasino = wanted === CASINO && floors.size > 0;
    // Or down in the bunker under it (only ever back there after a reload: the way in is the ladder).
    const inBunker = wanted === BUNKER && floors.size > 0;
    const floor = onRoof || inCasino || inBunker ? undefined : arrivalFloor(wanted);
    const spot = elevatorSpot();
    const account = session.account;
    // An account's name is its own; on the shared password people pick one.
    const name = account?.name ?? (str(url.searchParams.get('name'), 24).trim() || `Guest ${id.slice(0, 3)}`);
    const colorParam = url.searchParams.get('color') ?? '';
    const intParam = (k: string) => (url.searchParams.get(k) ? Number(url.searchParams.get(k)) : undefined);
    const me = meOf(account?.id);
    const client: Client = {
      id,
      ws,
      accountId: account?.id,
      admin: me.admin,
      attached: new Set(),
      stale: new Set(),
      lastMoveAt: 0,
      lastActAt: 0,
      lastGongAt: 0,
      lastGolfAt: 0,
      chips: chipsId(account?.id, url.searchParams.get('chips'), id),
      chipsActiveAt: Date.now(),
      golfShotAt: 0,
      lastHornAt: 0,
      whistle: new WhistleGate(WHISTLE_SERVER_EVERY),
      whistling: false,
      // A little more lenient than the page's own, so emotes it let through aren't dropped for arriving bunched up.
      emotes: new EmoteBucket(EMOTE_EVERY * 0.8),
      emoting: false,
      whiteboard: false,
      lastWbPointerAt: 0,
      tvWatch: false,
      playing: false,
      lastFrameAt: 0,
      snaking: false,
      lastSnakeFrameAt: 0,
      typingAt: new Map(),
      isAlive: true,
      peer: {
        id,
        name,
        color: COLOR_RE.test(colorParam) ? colorParam : '#4f86f7',
        look: sanitizeLook({ skin: intParam('skin'), hair: intParam('hair'), style: intParam('style') }, lookFromSeed(id)),
        x: spot.x,
        y: 0,
        z: spot.z,
        // Facing out through the doors.
        rotY: 0,
        moving: false,
        voice: false,
        muted: true,
        sharing: false,
        ...(account ? { account: true } : {}),
        ...(onRoof ? { floor: ROOF } : inCasino ? { floor: CASINO } : inBunker ? { floor: BUNKER } : floor ? { floor: floor.id } : {}),
      },
    };
    clients.set(id, client);
    if (account) accounts.seen(account.id);
    chips.seen(client.chips, { name, color: client.peer.color });
    // What they have on from the shop, for everyone to see.
    const wear = chips.worn(client.chips);
    if (wear.length) client.peer.wear = wear;
    ws.on('pong', () => (client.isAlive = true));

    sendTo(client, {
      t: 'welcome',
      you: id,
      peers: [...clients.values()].map((c) => c.peer),
      floors: floorInfos(),
      projectsDir: building.projectsDirState(),
      ice: cfg.iceServers,
      chat: chat.recent(50),
      invites: team.available,
      version: upgrader.version,
      upgrade: upgrader.state,
      usage: ledger.state(),
      limits: limits.state,
      me,
      chips: chips.state(client.chips),
      chipsTop: chipsTopFor(client, chips.top()),
      houseBank: houseBank.state(),
      looks: chips.looks(),
      onlinebj: onlinebj.state(),
      notify: webhook.state(),
      machine: machine.state(),
      sky: sky.state,
      theme: themes.state(),
      prompts: prompts.state(),
      leaveOnMerge: leaveOnMerge.state(),
      ...(onRoof ? roofView() : inCasino ? casinoView(client) : inBunker ? bunkerView() : floorView(floor)),
    });
    if (inBunker) sendTo(client, { t: 'bunker.state', state: bunker.state(client.chips) });
    screensOf(client, floor);
    tvPeopleChanged();
    if (inCasino) pokerTo(client);
    broadcast({ t: 'peer.join', peer: client.peer }, id);
    if (account) accountsChanged(); // now online
    // Chips: the first visit of the day pays (once a day: see EARN).
    chips.earn(client.chips, 'daily');
    floorsChanged();
    if (floor) {
      floor.arrived();
      // Anyone whose process ended since (exited, or failed to resume) gets up as you walk in.
      floor.workers.wakeAll();
    }
    limits.refresh();

    ws.on('message', (raw) => {
      let msg: ClientMsg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || client.out) return;
      handleMessage(client, msg);
    });
    ws.on('close', () => {
      // Offline (this page, down in the casino): their Crash auto-bet stops, unless another page of theirs is still there.
      crashAutoLeft(client);
      clients.delete(id);
      procWatch.unwatch(id);
      chips.topCheck(); // offline now, on the leaderboard
      if (client.whiteboard) drawingChanged(floorOf(client));
      stopPlaying(client);
      stopSnake(client);
      jumpRun.quit(id);
      tvPeopleChanged();
      // At the blackjack table they're away: their seat (and their hands in a round) wait for them.
      if (blackjack.away(id)) blackjackChanged();
      // At an online table, likewise: their seat waits for them a while.
      if (onlinebj.away(id)) onlinebjChanged();
      // Gone from the office, their streak of baskets is over (unless a page of theirs is still about).
      if (![...clients.values()].some((o) => o.chips === client.chips)) chips.streakOver(client.chips);
      for (const f of floors.values()) {
        f.workers.detachAll(id);
        f.changes.unwatchAll(id);
        if (f.court.left(id)) ballChanged(f);
        if (f.darts.away(id)) dartsChanged(f);
        // Their seat in a pool game that's running is kept for them, away, until they're back.
        if (f.pool.away(id)) poolChanged(f);
      }
      if (poker.away(id)) pokerChanged();
      // Their slot machine is kept for them a while.
      if (slots.away(id)) slotsChanged();
      // At the roulette table their place, and their chips on the layout, wait for them.
      if (roulette.away(id)) rouletteChanged();
      broadcast({ t: 'peer.leave', id });
      if (account) accountsChanged();
      floorsChanged();
    });
    ws.on('error', () => ws.terminate());
  };

  const decorChanged = (floor: Floor) => toFloor(floor, { t: 'decor', items: floor.decor.list() });
  const ballChanged = (floor: Floor) => toFloor(floor, { t: 'ball', ball: floor.court.state() });
  const dartsChanged = (floor: Floor) => toFloor(floor, { t: 'darts', darts: floor.darts.state() });
  const poolChanged = (floor: Floor, shot?: PoolPlayback) => toFloor(floor, { t: 'pool', pool: floor.pool.state(), ...(shot && { shot }) });
  /** To everyone in the casino: the roulette table, as it is now. */
  const rouletteChanged = () => {
    const json = JSON.stringify({ t: 'roulette', roulette: roulette.state() } satisfies ServerMsg);
    for (const o of clients.values()) if (o.peer.floor === CASINO && o.ws.readyState === WebSocket.OPEN) o.ws.send(json);
  };
  /** To everyone in the casino: the Crash round, as it is now. */
  const crashChanged = () => {
    let json = '';
    for (const o of clients.values()) {
      if (o.peer.floor !== CASINO || o.ws.readyState !== WebSocket.OPEN) continue;
      // Only put together when someone's down there to see it.
      json ||= JSON.stringify({ t: 'crash', crash: crash.state() } satisfies ServerMsg);
      o.ws.send(json);
    }
  };
  /** The Crash scoreboard as `c` sees it: names and totals, their own rows marked, nobody's id. */
  const crashBoardFor = (c: Client): CrashBoard => {
    const mark = ({ id, ...row }: CrashBoardEntry): CrashBoardRow => (id === c.chips ? { ...row, you: true } : row);
    const b = crashStats.board();
    return { wagered: b.wagered.map(mark), won: b.won.map(mark) };
  };
  /** To everyone in the casino: the Crash scoreboard, each with their own rows marked. */
  const crashBoardChanged = () => {
    for (const o of clients.values()) if (o.peer.floor === CASINO) sendTo(o, { t: 'crash.board', board: crashBoardFor(o) });
  };
  // --- Poker: one table, down in the casino. Everyone down there sees it, each with only their own cards (see server/poker.ts).
  const poker = new Poker(chips);
  const pokerTo = (c: Client) => sendTo(c, { t: 'poker', poker: poker.state(c.id, c.chips) });
  const pokerChanged = () => {
    for (const c of clients.values()) if (c.peer.floor === CASINO) pokerTo(c);
  };
  // The table runs itself: turns that time out, Dealer-Bots' moves, the next hand.
  const pokerTick = setInterval(() => poker.tick() && pokerChanged(), 250);
  /** Who's at the pool table, whatever their connection: their account, or their browser's own key (or, without one, just this connection). */
  const poolKey = (c: Client, key: unknown) => (c.accountId ? `account:${c.accountId}` : typeof key === 'string' && key ? `browser:${key.slice(0, 64)}` : `conn:${c.id}`);
  // --- Chips for games round the office (amounts, cooldowns and caps: EARN in shared/chips.ts) ---
  /** `who`'s pages hear their streak of baskets in a row (0: it's over). */
  const streakTo = (who: string, n: number) => {
    for (const o of clients.values()) if (o.chips === who) sendTo(o, { t: 'ball.streak', n });
  };
  /** `c`'s streak of baskets is over (they left the floor). */
  const streakOver = (c: Client) => {
    if (chips.streakOver(c.chips)) streakTo(c.chips, 0);
  };
  /**
   * A throw of `c`'s that goes in pays once it does, as long as nobody caught it on the way: its chips
   * × their streak of baskets in a row. A shot at the hoop that misses ends the streak.
   */
  const basketChips = (c: Client, floor: Floor) => {
    const shot = floor.court.state().shot;
    const made = shot && basketOf(shot);
    if (!made) {
      if (shot && shotAtHoop(shot)) streakOver(c);
      return;
    }
    const who = c.chips;
    setTimeout(() => {
      const now = floor.court.state().shot;
      if (!now || now.by !== shot.by || now.x !== shot.x || now.vx !== shot.vx || now.vz !== shot.vz) return;
      const paid = chips.basket(who, made.kind);
      if (paid) streakTo(who, paid.streak);
    }, made.after).unref();
  };
  /** `c`'s dart just won the game: more for beating others than for finishing on your own. */
  const dartsChips = (c: Client, floor: Floor) => {
    const g = floor.darts.state().game;
    const winner = g?.over && g.players.find((p) => p.id === g.winner);
    if (winner && winner.peer === c.id) chips.earn(c.chips, g.players.length > 1 ? 'dartsWin' : 'dartsSolo');
  };
  /** A game of pool just ended: each winner still at the table is paid (on your own, for clearing the rack). */
  const poolChips = (floor: Floor) => {
    const g = floor.pool.state().game;
    if (!g?.over || g.winner === null) return;
    const winners = g.players.filter((p) => p.team === g.winner && !p.away).map((p) => clients.get(p.id)?.chips);
    for (const id of new Set(winners)) if (id) chips.earn(id, isSolo(g) ? 'poolSolo' : 'poolWin');
  };
  /** Pull request `n` merged on `floor`: it pays (once) whoever queued its task, or else hired its worker. */
  const mergedChips = (floor: Floor, n: number) => {
    if (!chips.once(`pr:${floor.id}:${n}`)) return;
    const by = floor.queue.state().tasks.find((t) => t.pr?.number === n)?.addedBy ?? floor.workers.list().find((w) => w.pr?.number === n)?.createdBy.replace(/ \(queue\)$/, '');
    if (!by) return;
    const owner = chipsOwners(by)[0];
    if (!owner) return;
    chips.earn(owner, 'merged');
    chips.merged(owner);
  };
  /** Who `by` (a task's addedBy, a worker's hirer) is to the bank: their account, else whoever's in under that name without one. */
  const chipsOwners = (by: string): string[] => {
    const account = accounts.byName(by);
    return account ? [`account:${account.id}`] : [...clients.values()].filter((c) => !c.accountId && c.peer.name === by).map((c) => c.chips);
  };
  /** Everyone (by chips id) with a task or worker of theirs running right now, on any floor: project work, which pays off chip credit at the bank. */
  const chipsWorking = (): Set<string> => {
    const names = new Set<string>();
    for (const f of floors.values()) {
      for (const t of f.queue.state().tasks) if (t.status === 'running' && t.addedBy) names.add(t.addedBy);
      for (const w of f.workers.list()) if (isBusy(w.status) && w.createdBy) names.add(w.createdBy.replace(/ \(queue\)$/, ''));
    }
    return new Set([...names].flatMap(chipsOwners));
  };
  const jukeboxChanged = (floor: Floor) => toFloor(floor, { t: 'jukebox', state: floor.jukebox.state() });
  /** The jukebox `c` hears: their floor's, or down in the casino the casino's (no floor); else a note that they have to be on a floor. */
  const jukeboxOf = (c: Client): { floor?: Floor; jukebox: Jukebox } | undefined => {
    if (c.peer.floor === CASINO) return { jukebox: casinoJukebox };
    const floor = floorOf(c);
    if (!floor) warn(c, notice('floor.pickOne'));
    return floor && { floor, jukebox: floor.jukebox };
  };
  /** Everyone who hears that jukebox: what's on now, and `toast`. */
  const jukeboxHeard = (floor: Floor | undefined, toast: Notice) => {
    if (!floor) return casinoJukeboxChanged(toast);
    jukeboxChanged(floor);
    toastFloor(floor, toast);
  };
  const teamChanged = async () => broadcast({ t: 'team', state: await team.state() });

  /** To everyone else on the same floor as `c`: nobody on another floor can see them. */
  const toNeighbors = (c: Client, msg: ServerMsg, droppable = false) => {
    if (!c.peer.floor) return;
    const json = JSON.stringify(msg);
    for (const o of clients.values()) {
      if (o.id === c.id || o.peer.floor !== c.peer.floor || o.ws.readyState !== WebSocket.OPEN) continue;
      if (droppable && o.ws.bufferedAmount > 4 * 1024 * 1024) continue;
      o.ws.send(json);
    }
  };

  /**
   * Takes `c` to another floor: everyone sees them leave and arrive, and they get the new floor's
   * everything. They arrive in the elevator, or `at` the spot they came by.
   */
  const goToFloor = (c: Client, floor: Floor, at?: { x: number; y: number; z: number; rotY: number }) => {
    if (c.peer.floor === floor.id) return;
    const left = leave(c, at);
    Object.assign(c.peer, { floor: floor.id });
    sendTo(c, { t: 'floor.enter', peers: [...clients.values()].map((o) => o.peer), ...floorView(floor) });
    screensOf(c, floor);
    arrived(c, left);
    floor.arrived();
    floor.workers.wakeAll();
    floorsChanged();
  };

  /** Up to the rooftop bar, by elevator. */
  const goToRoof = (c: Client) => {
    if (c.peer.floor === ROOF) return;
    const left = leave(c);
    c.peer.floor = ROOF;
    sendTo(c, { t: 'floor.enter', peers: [...clients.values()].map((o) => o.peer), ...roofView() });
    arrived(c, left);
    floorsChanged();
  };

  /** Down to the casino, by elevator. */
  const goToCasino = (c: Client) => {
    if (c.peer.floor === CASINO) return;
    const left = leave(c);
    c.peer.floor = CASINO;
    sendTo(c, { t: 'floor.enter', peers: [...clients.values()].map((o) => o.peer), ...casinoView(c) });
    arrived(c, left);
    floorsChanged();
  };

  /** Down the ladder in the casino's secret room to the bunker, or back there after a reload: your own bunker comes with it. */
  const goToBunker = (c: Client) => {
    if (c.peer.floor === BUNKER) return;
    const left = leave(c);
    c.peer.floor = BUNKER;
    sendTo(c, { t: 'floor.enter', peers: [...clients.values()].map((o) => o.peer), ...bunkerView() });
    sendTo(c, { t: 'bunker.state', state: bunker.state(c.chips) });
    arrived(c, left);
    floorsChanged();
  };

  /** Out to the lobby, where the elevator has nowhere to go: the building's last floor was taken off. */
  const toLobby = (c: Client) => {
    const left = leave(c);
    delete c.peer.floor;
    sendTo(c, { t: 'floor.enter', peers: [...clients.values()].map((o) => o.peer), ...floorView(undefined) });
    arrived(c, left);
  };

  /**
   * Takes `floor` off the building (already out of floors.json): everyone on it rides the elevator to
   * the next floor, or out to the lobby if it was the last (the roof and the casino go with it), and its workers stop.
   */
  const closeFloor = (floor: Floor, who: string) => {
    const name = floor.def.name;
    const next = [...floors.values()].find((f) => f !== floor);
    // The list without it first, so nobody arrives somewhere (the lobby's panel) that still shows it.
    const list = floorInfos().filter((f) => f.id !== floor.id);
    floorsSent = JSON.stringify(list);
    broadcast({ t: 'floors', floors: list });
    for (const c of clients.values()) {
      if (c.peer.floor === floor.id || (!next && (c.peer.floor === ROOF || c.peer.floor === CASINO || c.peer.floor === BUNKER))) {
        if (next) goToFloor(c, next);
        else toLobby(c);
        sendTo(c, { t: 'toast', ...(next ? notice('floor.removedRode', { who, name, next: next.def.name }) : notice('floor.removedLast', { who, name })), level: 'warn' });
      } else sendTo(c, { t: 'toast', ...notice('floor.removed', { who, name }), level: 'info' });
    }
    floors.delete(floor.id);
    floor.shutdown();
    floorsChanged();
    // Its workers made room under the worker limit.
    pumpQueues();
  };

  /** Off the floor (or the roof) `c` was on, to `at` on the next one, or into its elevator car. */
  const leave = (c: Client, at?: { x: number; y: number; z: number; rotY: number }) => {
    const was = floorOf(c);
    if (was) {
      was.workers.detachAll(c.id);
      was.changes.unwatchAll(c.id);
    }
    // The ball stays on its floor, back under the hoop. That floor hears so once they're off it (see
    // arrived), or their own page would put it down before it knew they'd gone.
    const ballLeft = !!was?.court.left(c.id);
    // Off the floor, their streak of baskets is over.
    if (was) streakOver(c);
    // They step away from the dartboard: a place in a running game is kept for them, away.
    const dartsLeft = !!was?.darts.away(c.id);
    // At the pool table, they're away: their seat in a game that's running waits for them.
    const poolLeft = !!was?.pool.away(c.id);
    // Out of the casino: their seat at the poker table is kept, and they sit out till they're back.
    const pokerLeft = c.peer.floor === CASINO && poker.away(c.id);
    // Up from the casino: away from the blackjack table, their seat kept.
    const blackjackLeft = blackjack.away(c.id);
    // Out of the casino, their slot machine is kept for them a while.
    if (slots.away(c.id)) slotsChanged();
    // Off the floor their PC is on: away from the online table, the seat kept for a while.
    const onlinebjLeft = onlinebj.away(c.id);
    // Out of the casino: their place at the roulette table (and their chips on it) waits for them.
    const rouletteLeft = roulette.away(c.id);
    // Out of the casino: their Crash auto-bet stops (unless another page of theirs is still down there).
    crashAutoLeft(c);
    c.attached.clear();
    c.typingAt.clear();
    c.stale.clear();
    // The whiteboard downstairs stays downstairs, and so does the arcade.
    const wasDrawing = c.whiteboard;
    c.whiteboard = false;
    stopPlaying(c, was);
    stopSnake(c, was);
    c.tvWatch = false;
    const spot = at ?? { ...elevatorSpot(), y: 0, rotY: 0 };
    Object.assign(c.peer, { x: spot.x, y: spot.y, z: spot.z, rotY: spot.rotY, moving: false });
    delete c.peer.seat;
    delete c.peer.golfing;
    // An issue card belongs to the board it came off, which is on the floor they left; a drink stays at the bar.
    delete c.peer.carrying;
    delete c.peer.drink;
    return { was, wasDrawing, ballLeft, dartsLeft, poolLeft, pokerLeft, blackjackLeft, onlinebjLeft, rouletteLeft };
  };

  const arrived = (c: Client, left: ReturnType<typeof leave>) => {
    broadcast({ t: 'peer.update', peer: c.peer }, c.id);
    tvPeopleChanged();
    if (left.wasDrawing) drawingChanged(left.was);
    if (left.ballLeft && left.was) ballChanged(left.was);
    if (left.dartsLeft && left.was) dartsChanged(left.was);
    if (left.poolLeft && left.was) poolChanged(left.was);
    if (left.pokerLeft) pokerChanged();
    else if (c.peer.floor === CASINO) pokerTo(c);
    if (left.blackjackLeft) blackjackChanged();
    if (left.onlinebjLeft) onlinebjChanged();
    if (left.rouletteLeft) rouletteChanged();
  };

  /**
   * A worker took on GitHub issue `n` (an issue card dropped on its desk): assign it on GitHub, which
   * moves it to In progress on the board, and take it off the queue so nobody else is seated for it.
   */
  const takeIssue = (c: Client, floor: Floor, n: number) => {
    floor.queue.dropIssue(n);
    void floor.github.claim(n).then((err) => warn(c, err && notice('issue.claimFailed', { issue: n, error: err })));
  };

  const handleMessage = (c: Client, msg: ClientMsg) => {
    const who = c.peer.name;
    // Chips: being about pays now and then (see the minute timer).
    if (activeMsg(msg)) c.chipsActiveAt = Date.now();
    /** The floor `c` is on, or a note to them that they have to be on one. */
    const here = (): Floor | undefined => {
      const f = floorOf(c);
      if (!f) warn(c, notice('floor.pickOne'));
      return f;
    };
    /** A worker by id, with the floor it sits on. */
    const worker = (id: unknown) => {
      const wid = str(id, 32);
      const floor = workerFloor(wid);
      return floor ? { wid, floor, info: floor.workers.get(wid)! } : undefined;
    };
    switch (msg.t) {
      case 'move': {
        const p = c.peer;
        p.x = num(msg.x);
        p.y = num(msg.y);
        p.z = num(msg.z);
        p.rotY = num(msg.rotY);
        p.moving = !!msg.moving;
        toNeighbors(c, { t: 'peer.move', id: c.id, x: p.x, y: p.y, z: p.z, rotY: p.rotY, moving: p.moving }, true);
        break;
      }
      case 'act': {
        if (msg.drink !== undefined) {
          // A drink from the rooftop bar or the casino's, which stays at the bar it came from.
          const drink = drinkAt(msg.drink, { roof: c.peer.floor === ROOF, casino: c.peer.floor === CASINO });
          if (drink === c.peer.drink) break;
          if (drink) c.peer.drink = drink;
          else delete c.peer.drink;
          broadcast({ t: 'peer.act', id: c.id, drink: drink ?? null }, c.id, true);
          break;
        }
        if (msg.smoke === false || isSmokable(msg.smoke)) {
          // Lit only where there's an ashtray: an office floor's balcony, or the casino's lounge.
          if (msg.smoke && !hasAshtray(c.peer.floor)) break;
          if (msg.smoke === (c.peer.smoking ?? false)) break;
          if (msg.smoke) c.peer.smoking = msg.smoke;
          else delete c.peer.smoking;
          broadcast({ t: 'peer.act', id: c.id, smoke: msg.smoke }, c.id, true);
          break;
        }
        if (typeof msg.golf === 'boolean') {
          // The tee's on an office floor's balcony; there's none up on the roof.
          const golf = msg.golf && c.peer.floor !== ROOF && c.peer.floor !== CASINO && c.peer.floor !== BUNKER;
          if (golf === !!c.peer.golfing) break;
          if (golf) c.peer.golfing = true;
          else delete c.peer.golfing;
          broadcast({ t: 'peer.act', id: c.id, golf }, c.id, true);
          break;
        }
        const now = Date.now();
        if (now - c.lastActAt < 100) break;
        c.lastActAt = now;
        toNeighbors(c, { t: 'peer.act', id: c.id }, true);
        break;
      }
      case 'golf': {
        const now = Date.now();
        const [yaw, loft, power] = [num(msg.yaw), num(msg.loft), num(msg.power)];
        // A putt on a bunker floor's mini golf hole: from where the ball lies, any way round.
        const from = Array.isArray(msg.from) && msg.from.length === 2 && msg.from.every((v) => typeof v === 'number' && Math.abs(v) < 100) ? ([msg.from[0], msg.from[1]] as [number, number]) : undefined;
        if (!c.peer.golfing || now - c.lastGolfAt < 800 || Math.abs(yaw) > (from ? Math.PI : 2) || loft < 0 || loft > 1.6 || power < 0 || power > 1) break;
        c.lastGolfAt = now;
        c.golfShotAt = now;
        toNeighbors(c, { t: 'golf', id: c.id, yaw, loft, power, ...(from && { from }) });
        break;
      }
      case 'golf.landed': {
        // Chips: the page says where its own last ball stopped; it's paid once per shot, soon after it.
        if (!c.golfShotAt || Date.now() - c.golfShotAt > 40_000) break;
        c.golfShotAt = 0;
        if (msg.holed === true) chips.earn(c.chips, 'golfHole');
        else if (typeof msg.fromPin === 'number' && msg.fromPin >= 0 && msg.fromPin < GOLF_CLOSE) chips.earn(c.chips, 'golfClose');
        break;
      }
      case 'emote':
        if (isEmote(msg.emote) && c.emotes.take(Date.now())) {
          c.emoting = true;
          toNeighbors(c, { t: 'peer.emote', id: c.id, emote: msg.emote }, true);
        }
        break;
      case 'emote.stop':
        if (!c.emoting) break;
        c.emoting = false;
        // Never dropped for a slow connection, or an endless dance would never end for them.
        toNeighbors(c, { t: 'peer.emote.stop', id: c.id });
        break;
      case 'sit': {
        // Everyone sees them sit down (or get up), and anyone who comes in later finds them sitting.
        // Only on a seat where they are: the roof's up on the roof, the casino's down in it, the office's on a floor.
        const key = str(msg.seat, 40);
        const seat = seatHere(key, c.peer.floor) ? key : undefined;
        if (seat === c.peer.seat) break;
        if (seat) c.peer.seat = seat;
        else delete c.peer.seat;
        broadcast({ t: 'peer.update', peer: c.peer }, c.id);
        blackjackSeat(c);
        onlinebjSeat(c);
        break;
      }
      case 'carry': {
        // Everyone on the floor sees the issue card in their hands, and whoever comes in later too.
        const issue = issueNumber(msg.issue);
        if (issue === c.peer.carrying?.issue) break;
        if (issue !== undefined) c.peer.carrying = { issue, title: str(msg.title, 200) };
        else delete c.peer.carrying;
        broadcast({ t: 'peer.update', peer: c.peer }, c.id);
        break;
      }
      case 'profile': {
        const name = str(msg.name, 24).trim();
        if (name && !c.accountId) c.peer.name = name;
        if (COLOR_RE.test(msg.color)) c.peer.color = msg.color;
        c.peer.look = sanitizeLook(msg.look, c.peer.look);
        chips.seen(c.chips, { name: c.peer.name, color: c.peer.color });
        broadcast({ t: 'peer.update', peer: c.peer });
        // A new name: the desks of the workers they hired go by it.
        if (c.peer.wear?.length) broadcast({ t: 'shop.looks', looks: chips.looks() });
        break;
      }
      case 'voice':
        c.peer.voice = !!msg.voice;
        c.peer.muted = !!msg.muted;
        c.peer.sharing = !!msg.sharing;
        broadcast({ t: 'peer.update', peer: c.peer });
        break;
      // The lounge TV: a worker's website from the services board, which anyone on the floor can put on and use.
      case 'tvbrowser.open': {
        const floor = floorOf(c);
        if (!floor) return warn(c, notice('floor.pickOne'));
        const err = floor.tv.open(num(msg.port), who);
        if (err) warn(c, err);
        break;
      }
      case 'tvbrowser.close':
        floorOf(c)?.tv.close();
        break;
      case 'tvbrowser.nav':
        if (msg.action === 'back' || msg.action === 'forward' || msg.action === 'reload') floorOf(c)?.tv.nav(msg.action);
        break;
      case 'tvbrowser.view':
        if (msg.mode === 'desktop' || msg.mode === 'mobile') floorOf(c)?.tv.setView(msg.mode);
        break;
      case 'tvbrowser.watch':
        c.tvWatch = !!msg.on;
        floorOf(c)?.tv.watchChanged();
        break;
      case 'tvbrowser.input':
        floorOf(c)?.tv.input(c.id, msg);
        break;
      // 🚀 Live gehen: the worker whose service it is publishes its website in the floor's Demo-Galerie.
      case 'service.golive': {
        const floor = floorOf(c);
        if (!floor) return warn(c, notice('floor.pickOne'));
        const r = floor.goLive.go(msg.port, who);
        if ('error' in r) return warn(c, r.error);
        toastFloor(floor, notice('golive.started', { name: r.worker.name, service: r.service }));
        break;
      }
      case 'demoGallery.set': {
        const floor = floorOf(c);
        if (!floor) return warn(c, notice('floor.pickOne'));
        const r = floor.gallery.set(msg.url, who);
        if ('error' in r) return warn(c, r.error);
        if (!r.changed) break;
        toFloor(floor, { t: 'demoGallery', floor: floor.id, url: r.url });
        toastFloor(floor, r.url ? notice('gallery.set', { who, url: r.url }) : notice('gallery.off', { who }));
        break;
      }
      case 'rtc': {
        const target = clients.get(str(msg.to, 32));
        if (target) sendTo(target, { t: 'rtc', from: c.id, data: msg.data });
        break;
      }
      case 'chat': {
        const text = str(msg.text, 500).trim();
        if (!text) break;
        const line: ChatLine = { from: c.id, name: who, color: c.peer.color, text, at: Date.now(), ...(c.accountId ? { account: true } : {}) };
        chat.add(line);
        broadcast({ t: 'chat', ...line });
        break;
      }
      case 'floor.go': {
        if (msg.floor === ROOF) {
          if (floors.size) goToRoof(c);
          else warn(c, notice('floor.noBuilding'));
          break;
        }
        if (msg.floor === BUNKER) {
          // Only down the ladder: from the casino, at the hatch in its secret room (where the office last heard they were, give or take).
          const p = c.peer;
          if (floors.size && p.floor === CASINO && !p.seat && Math.hypot(p.x - SECRET_HATCH.x, p.z - SECRET_HATCH.z) < SECRET_HATCH.reach + 1.5) goToBunker(c);
          break;
        }
        if (msg.floor === CASINO) {
          if (floors.size) goToCasino(c);
          else warn(c, notice('floor.noBasement'));
          break;
        }
        const floor = floors.get(str(msg.floor, 64));
        if (!floor) warn(c, notice(building.pending().some((d) => d.id === msg.floor) ? 'floor.cloning' : 'floor.noSuch'));
        else goToFloor(c, floor, arrivalSpot(msg.at));
        break;
      }
      case 'floor.repos':
        void building.repos(msg.refresh === true).then(
          (repos) => sendTo(c, { t: 'floor.repos', repos }),
          (err: Error) => sendTo(c, { t: 'floor.repos', repos: [], error: `Couldn't list your repositories with gh: ${err.message}` }),
        );
        break;
      case 'floor.add': {
        const repo = str(msg.repo, 200);
        void building
          .add(repo, who, (def) => {
            floorsChanged();
            toastAll(notice('floor.adding', { who, repo: def.repo ?? def.name }));
          })
          .then((r) => {
            floorsChanged();
            if (typeof r === 'string') return sendTo(c, { t: 'floor.added', repo, error: r });
            const floor = openFloor(r);
            if (!floor) return sendTo(c, { t: 'floor.added', repo, error: `Cloned ${r.repo}, but couldn't open its floor — see the office's log` });
            console.log(`  ${who} added a floor for ${r.repo} (${r.dir})`);
            toastAll(notice('floor.added', { who, name: r.name }));
            sendTo(c, { t: 'floor.added', repo, floor: floor.id });
          });
        break;
      }
      case 'floor.remove': {
        // Everyone's workers on it stop: admins do it.
        if (!meOf(c.accountId).admin) return warn(c, notice('admin.floors'));
        const id = str(msg.floor, 64);
        const r = building.remove(id, who);
        if (typeof r === 'string') return warn(c, r);
        console.log(`  ${who} took the ${r.name} floor off the building (${r.dir} stays where it is)`);
        const floor = floors.get(id);
        if (floor) closeFloor(floor, who);
        else floorsChanged();
        break;
      }
      case 'floor.projectsDir': {
        // It's a folder on the office's machine that `gh` writes into: admins pick it.
        const err = meOf(c.accountId).admin ? building.setProjectsDir(str(msg.dir, 1024), who) : notice('admin.workspace');
        warn(c, err);
        if (err) break;
        const state = building.projectsDirState();
        broadcast({ t: 'projectsDir', state });
        toastAll(notice(state.custom ? 'workspace.moved' : 'workspace.reset', { who, dir: state.dir }));
        break;
      }
      case 'ball.take':
      case 'ball.throw': {
        const floor = floorOf(c);
        if (!floor) break;
        const changed = msg.t === 'ball.take' ? floor.court.take(c.id) : floor.court.throw(c.id, { x: num(msg.x), y: num(msg.y), z: num(msg.z), vx: num(msg.vx), vy: num(msg.vy), vz: num(msg.vz) });
        // Whoever didn't get it (someone else caught it first) is told where it really is.
        if (changed) ballChanged(floor);
        else sendTo(c, { t: 'ball', ball: floor.court.state() });
        if (changed && msg.t === 'ball.throw') basketChips(c, floor);
        break;
      }
      case 'darts.join':
      case 'darts.away':
      case 'darts.leave':
      case 'darts.skip':
      case 'darts.options':
      case 'darts.start':
      case 'darts.throw':
      case 'darts.reset': {
        const floor = floorOf(c);
        if (!floor) break;
        const d = floor.darts;
        const changed =
          msg.t === 'darts.join' ? d.join(c.id, c.peer.name, c.accountId ? `account:${c.accountId}` : `browser:${str(msg.key, 64) || c.id}`)
          : msg.t === 'darts.away' ? d.away(c.id)
          : msg.t === 'darts.leave' ? d.left(c.id)
          : msg.t === 'darts.skip' ? d.skip(c.id)
          : msg.t === 'darts.options' ? d.setOptions(c.id, { mode: msg.mode, doubleOut: msg.doubleOut })
          : msg.t === 'darts.start' ? d.start(c.id)
          : msg.t === 'darts.throw' ? d.throw(c.id, { x: msg.x, y: msg.y })
          : d.reset(c.id);
        // Whoever it didn't work for (not their turn, the board was full) is told how it really is.
        if (changed) dartsChanged(floor);
        else sendTo(c, { t: 'darts', darts: d.state() });
        if (changed && msg.t === 'darts.throw') dartsChips(c, floor);
        break;
      }
      case 'pool.shoot': {
        const floor = floorOf(c);
        if (!floor) break;
        const shot = floor.pool.shoot(c.id, { angle: msg.angle, power: msg.power, top: msg.top, side: msg.side });
        if (shot) poolChanged(floor, shot);
        else sendTo(c, { t: 'pool', pool: floor.pool.state() });
        if (shot?.outcome === 'won' || shot?.outcome === 'lost') poolChips(floor);
        break;
      }
      case 'pool.join':
      case 'pool.leave':
      case 'pool.away':
      case 'pool.skip':
      case 'pool.team':
      case 'pool.start':
      case 'pool.place':
      case 'pool.reset': {
        const floor = floorOf(c);
        if (!floor) break;
        const p = floor.pool;
        const changed =
          msg.t === 'pool.join' ? p.join(c.id, c.peer.name, poolKey(c, msg.key))
          : msg.t === 'pool.leave' ? p.left(c.id)
          : msg.t === 'pool.away' ? p.away(c.id)
          : msg.t === 'pool.skip' ? p.skip(c.id)
          : msg.t === 'pool.team' ? p.setTeam(c.id, msg.team)
          : msg.t === 'pool.start' ? p.start(c.id)
          : msg.t === 'pool.place' ? p.place(c.id, { x: msg.x, y: msg.y })
          : p.reset(c.id);
        // Whoever it didn't work for (not their shot, the table was full) is told how it really is.
        if (changed) poolChanged(floor);
        else sendTo(c, { t: 'pool', pool: p.state() });
        break;
      }
      case 'poker.sit':
      case 'poker.away':
      case 'poker.leave':
      case 'poker.act':
      case 'poker.topup':
      case 'poker.bot': {
        // Only down in the casino, where the table is (leaving works from anywhere: it's your chips).
        if (c.peer.floor !== CASINO && msg.t !== 'poker.leave') break;
        const changed =
          msg.t === 'poker.sit' ? poker.sit(c.id, c.peer.name, c.chips, c.chips, msg.buyIn, msg.seat)
          : msg.t === 'poker.away' ? poker.away(c.id)
          : msg.t === 'poker.leave' ? poker.leave(c.id)
          : msg.t === 'poker.act' ? poker.act(c.id, { kind: msg.kind, to: msg.to })
          : msg.t === 'poker.topup' ? poker.topUp(c.id, msg.amount)
          : msg.add === true ? poker.addBot(c.id)
          : poker.removeBot(c.id, msg.seat);
        // Whoever it didn't work for (not their turn, the seat was taken) is told how it really is.
        if (changed) pokerChanged();
        else pokerTo(c);
        break;
      }
      case 'blackjack.bet':
      case 'blackjack.deal':
      case 'blackjack.act':
      case 'blackjack.insure':
      case 'blackjack.skip':
      case 'blackjack.leave': {
        if (c.peer.floor !== CASINO) break;
        const b = blackjack;
        const changed =
          msg.t === 'blackjack.bet' ? b.bet(c.id, msg.amount)
          : msg.t === 'blackjack.deal' ? b.deal(c.id)
          : msg.t === 'blackjack.act' ? b.act(c.id, msg.action)
          : msg.t === 'blackjack.insure' ? b.insure(c.id, msg.take)
          : msg.t === 'blackjack.skip' ? b.skip(c.id)
          : b.left(c.id);
        // Whoever it didn't work for (not their turn, not the chips for it) is told how it really is.
        if (changed) blackjackChanged();
        else sendTo(c, { t: 'blackjack', blackjack: b.state() });
        break;
      }
      case 'slots.look':
      case 'slots.join':
      case 'slots.away':
      case 'slots.leave':
      case 'slots.spin': {
        if (c.peer.floor !== CASINO) break;
        // Only from the stool at that machine, and only while they're still on it.
        const spot = casinoSpotOf(c.peer.seat);
        const at = spot?.game === 'slots' ? spot.spot : -1;
        const changed =
          msg.t === 'slots.join' ? at === msg.machine && slots.join(c.id, msg.machine, c.peer.name, c.chips)
          : msg.t === 'slots.away' ? slots.away(c.id)
          : msg.t === 'slots.leave' ? slots.left(c.id)
          : msg.t === 'slots.spin' ? at >= 0 && slots.machineOf(c.id) === at && slots.spin(c.id, msg.bet)
          : false;
        // Whoever it didn't work for (someone else's machine, a bet they haven't got) is told how it really is.
        if (changed) slotsChanged();
        else sendTo(c, { t: 'slots', slots: slots.state() });
        break;
      }
      case 'onlinebj.join':
      case 'onlinebj.away':
      case 'onlinebj.leave':
      case 'onlinebj.bet':
      case 'onlinebj.deal':
      case 'onlinebj.act':
      case 'onlinebj.insure':
      case 'onlinebj.skip': {
        // Only sitting at a PC (the boss's chair on their floor) to sit down at a table; anything else at the table they're at.
        if (msg.t === 'onlinebj.join' && (!atPc(c.peer.seat) || !c.peer.floor)) break;
        const o = onlinebj;
        const changed =
          msg.t === 'onlinebj.join' ? o.join(c.id, c.peer.name, c.chips, c.peer.floor!)
          : msg.t === 'onlinebj.away' ? o.away(c.id)
          : msg.t === 'onlinebj.leave' ? o.left(c.id)
          : msg.t === 'onlinebj.bet' ? o.bet(c.id, msg.amount)
          : msg.t === 'onlinebj.deal' ? o.deal(c.id)
          : msg.t === 'onlinebj.act' ? o.act(c.id, msg.action)
          : msg.t === 'onlinebj.insure' ? o.insure(c.id, msg.take)
          : o.skip(c.id);
        // Whoever it didn't work for (not their turn, not the chips for it) is told how it really is.
        if (changed) onlinebjChanged();
        else sendTo(c, { t: 'onlinebj', onlinebj: o.state() });
        break;
      }
      case 'onlinebj.emote': {
        const e = onlinebj.emote(c.id, msg.emote);
        if (e) broadcast({ t: 'onlinebj.emote', ...e });
        break;
      }
      case 'chips.credit': {
        if (c.peer.floor !== CASINO) {
          sendTo(c, { t: 'toast', ...notice('chips.creditCasino'), level: 'warn' });
          break;
        }
        const why = chips.credit(c.chips, msg.amount);
        if (why === 'owing') {
          const owed = chips.owed(c.chips);
          sendTo(c, { t: 'toast', ...notice('chips.creditOwed', { owed: owed.toLocaleString('en'), wait: workTime(creditWork(owed)) }), level: 'warn' });
        }
        else if (why) sendTo(c, { t: 'toast', ...notice('chips.creditAmount'), level: 'warn' });
        break;
      }
      case 'housebank.withdraw': {
        if (c.peer.floor !== CASINO) {
          sendTo(c, { t: 'toast', ...notice('housebank.casino'), level: 'warn' });
          break;
        }
        // Onto their own chips (their account's, or their browser's), checked and taken in one go.
        const r = houseBank.withdraw(c.chips, c.peer.name, msg.amount);
        if (r === 'amount') sendTo(c, { t: 'toast', ...notice('housebank.amount'), level: 'warn' });
        else if (r === 'balance') sendTo(c, { t: 'toast', ...notice('housebank.balance', { total: houseBank.chipsTotal.toLocaleString('en') }), level: 'warn' });
        else {
          console.log(`  ${c.peer.name} took ${r} chips out of the house bank`);
          if (houseBankSoon) clearTimeout(houseBankSoon);
          houseBankSoon = null;
          houseBankChanged();
        }
        break;
      }
      case 'shop.buy': {
        if (c.peer.floor !== CASINO) {
          sendTo(c, { t: 'toast', ...notice('shop.casino'), level: 'warn' });
          break;
        }
        const item = shopItem(msg.item);
        const why = chips.buy(c.chips, msg.item);
        if (why === 'chips' && item) sendTo(c, { t: 'toast', ...notice('shop.chips', { price: item.price.toLocaleString('en'), balance: chips.balance(c.chips).toLocaleString('en') }), level: 'warn' });
        else if (why === 'owned') sendTo(c, { t: 'toast', ...notice('shop.owned'), level: 'warn' });
        else if (why) sendTo(c, { t: 'toast', ...notice('shop.item'), level: 'warn' });
        else shopWorn(c.chips);
        break;
      }
      case 'shop.wear': {
        if (chips.wear(c.chips, msg.item, msg.on === true)) shopWorn(c.chips);
        break;
      }
      case 'roulette.join':
      case 'roulette.away':
      case 'roulette.leave':
      case 'roulette.bet':
      case 'roulette.unbet': {
        if (c.peer.floor !== CASINO) break;
        // You take your place by sitting on one of the table's stools.
        const seated = casinoSpotOf(c.peer.seat)?.game === 'roulette';
        const changed =
          msg.t === 'roulette.join' ? seated && roulette.join(c.id, c.peer.name, c.chips)
          : msg.t === 'roulette.away' ? roulette.away(c.id)
          : msg.t === 'roulette.leave' ? roulette.left(c.id)
          : msg.t === 'roulette.bet' ? roulette.bet(c.id, msg.spot, msg.amount)
          : roulette.unbet(c.id, msg.spot);
        // Whoever it didn't work for (bets closed, no chips, the table full) is told how it really is.
        if (changed) rouletteChanged();
        else sendTo(c, { t: 'roulette', roulette: roulette.state() });
        break;
      }
      case 'crash.autobet': {
        if (c.peer.floor !== CASINO) break;
        const changed = msg.auto ? crash.startAuto(c.id, c.chips, c.peer.name, msg.auto, c.peer.color) : crash.stopAuto(c.chips);
        // Settings that don't check out: their page hears how it really is.
        if (!changed) sendTo(c, { t: 'crash.auto', auto: crash.autoState(c.chips) });
        crashChanged();
        break;
      }
      case 'crash.bet':
      case 'crash.cancel':
      case 'crash.cashout':
      case 'crash.look': {
        if (c.peer.floor !== CASINO) break;
        const changed =
          msg.t === 'crash.bet' ? crash.bet(c.id, c.chips, c.peer.name, msg.amount, c.peer.color, msg.auto)
          : msg.t === 'crash.cancel' ? crash.cancel(c.chips)
          : msg.t === 'crash.cashout' ? crash.cashOut(c.chips, c.id) > 0
          : crash.look(c.id, c.chips);
        // Whoever it didn't work for (bets closed, no chips, too late: it crashed) is told how it really is.
        if (changed) crashChanged();
        else sendTo(c, { t: 'crash', crash: crash.state() });
        break;
      }
      case 'plinko.drop': {
        if (c.peer.floor !== CASINO) break;
        const ball = plinko.drop(c.id, c.chips, c.peer.name, msg, c.peer.color);
        if (!ball) break;
        plinkoWake();
        // Everyone in the casino sees it fall, on the machine's screen.
        const json = JSON.stringify({ t: 'plinko.ball', ball } satisfies ServerMsg);
        for (const o of clients.values()) if (o.peer.floor === CASINO && o.ws.readyState === WebSocket.OPEN) o.ws.send(json);
        break;
      }
      case 'bunker.act':
        if (c.peer.floor !== BUNKER) break;
        bunker.act(c.chips, msg);
        break;
      case 'secretDoor.push': {
        if (secretDoor.push(c.peer, Date.now())) secretDoorChanged();
        break;
      }
      case 'market.open': {
        if (c.peer.floor !== CASINO) break;
        if (!market.open(c.chips, c.peer.name, msg, c.peer.color)) break;
        marketMine(c.chips);
        marketChanged();
        break;
      }
      case 'market.close': {
        if (c.peer.floor !== CASINO) break;
        const closed = market.close(c.chips, msg.id);
        if (!closed) break;
        marketMine(c.chips, closed);
        marketChanged();
        break;
      }
      case 'dog.pet':
        floorOf(c)?.dog.pet(c.peer);
        break;
      case 'dog.name': {
        const floor = here();
        if (!floor) break;
        const name = floor.dog.rename(str(msg.name, 200));
        toastFloor(floor, notice('dog.named', { who, name }));
        break;
      }
      case 'cat.pet':
        floorOf(c)?.cat.pet(c.peer);
        break;
      case 'aquarium.feed': {
        const floor = here();
        if (!floor) break;
        const fed = aquariums.feed(floor.id, { id: c.chips, name: who, x: c.peer.x, y: c.peer.y, z: c.peer.z }, floor.dir);
        if (fed.ok) toFloor(floor, { t: 'aquarium', aquarium: fed.state, fed: true });
        else sendTo(c, { t: 'aquarium.wait', why: fed.why, ms: fed.wait });
        break;
      }
      case 'cat.name': {
        const floor = here();
        if (!floor) break;
        const name = floor.cat.rename(str(msg.name, 200));
        toastFloor(floor, notice('cat.named', { who, name }));
        break;
      }
      case 'worker.spawn': {
        const floor = here();
        if (!floor) break;
        const kind = msg.kind === 'shell' ? 'shell' : 'agent';
        if (kind === 'agent' && msg.provider !== undefined && (!isAgentProvider(msg.provider) || !floor.project.agentProviders.includes(msg.provider))) {
          warn(c, notice('agent.unknown'));
          break;
        }
        const model = msg.model === undefined ? undefined : str(msg.model, OPEN_CODE_MODEL_MAX + 1);
        const effort = isAgentEffort(msg.effort) ? msg.effort : undefined;
        const r = floor.workers.spawn(str(msg.deskId, 32), who, str(msg.prompt, 20000) || undefined, msg.worktree === true, kind, msg.provider, model, effort);
        const issue = kind === 'agent' ? issueNumber(msg.issue) : undefined;
        if (typeof r === 'string') warn(c, r);
        else toastFloor(floor, kind === 'shell' ? notice('worker.shell', { who }) : issue ? notice('worker.hiredIssue', { who, name: r.name, issue }) : notice(r.prompt ? 'worker.hiredTask' : 'worker.hired', { who, name: r.name }));
        if (typeof r !== 'string' && issue) takeIssue(c, floor, issue);
        break;
      }
      case 'worker.resume': {
        const w = worker(msg.workerId);
        warn(c, w ? w.floor.workers.resume(w.wid) : notice('worker.noSuch'));
        break;
      }
      case 'worker.kill': {
        const w = worker(msg.workerId);
        if (!w) break;
        const { floor, info } = w;
        // The worker leaves right away; its worktree is dealt with after that, and the outcome follows.
        const done = floor.workers.kill(info.id, CLEANUPS.has(String(msg.cleanup)) ? msg.cleanup : undefined);
        toastFloor(floor, notice('worker.sentHome', { who, name: info.name }));
        void done.then(({ note, error }) => {
          if (note) toastFloor(floor, note);
          if (error) toastFloor(floor, error, 'warn');
        });
        break;
      }
      case 'worker.worktree': {
        const w = worker(msg.workerId);
        if (!w) break;
        void w.floor.workers.inspectWorktree(w.wid).then((state) => {
          if (state) sendTo(c, { t: 'worker.worktree', workerId: w.wid, state });
        });
        break;
      }
      case 'worker.attach': {
        const w = worker(msg.workerId);
        const snap = w?.floor.workers.attach(w.wid, c.id, who);
        if (w && snap) {
          c.attached.add(w.wid);
          sendTo(c, { t: 'term.snapshot', workerId: w.wid, ...snap });
        }
        break;
      }
      case 'worker.detach': {
        const wid = str(msg.workerId, 32);
        c.attached.delete(wid);
        c.typingAt.delete(wid);
        workerFloor(wid)?.workers.detach(wid, c.id);
        break;
      }
      case 'worker.prompt': {
        const w = worker(msg.workerId);
        const err = w ? w.floor.workers.prompt(w.wid, str(msg.prompt, 20000), who) : 'No such worker';
        warn(c, err);
        const issue = w?.info.kind === 'agent' ? issueNumber(msg.issue) : undefined;
        if (w && !err && issue) {
          toastFloor(w.floor, notice('worker.handedIssue', { who, issue, name: w.info.name }));
          takeIssue(c, w.floor, issue);
        }
        break;
      }
      case 'station.prompt': {
        const floor = here();
        if (!floor) break;
        const r = floor.workers.station(str(msg.deskId, 32), who, str(msg.prompt, 20000));
        if (typeof r === 'string') warn(c, r);
        else if (r.hired) toastFloor(floor, notice('worker.asked', { who, name: r.info.name }));
        break;
      }
      case 'worker.pr': {
        const w = worker(msg.workerId);
        if (!w) break;
        const { floor, wid } = w;
        void floor.workers.openPr(wid, who).then((r) => {
          if (typeof r === 'string') return warn(c, r);
          const name = floor.workers.get(wid)?.name ?? 'the worker';
          toastFloor(floor, r.existed ? notice('pr.exists', { name, number: r.number }) : notice('pr.opened', { who, number: r.number, name }));
          if (r.dirty) warn(c, notice('pr.dirty', { name }));
          // Put it on the board now rather than at the next poll. A refresh already in flight
          // returns at once and can miss it, so look again shortly after.
          void floor.github.refresh().then(() => {
            if (!floor.github.pulls.items.some((p) => p.number === r.number)) setTimeout(() => void floor.github.refresh(), 3000);
          });
        });
        break;
      }
      case 'term.input':
        if (c.attached.has(msg.workerId)) workerFloor(msg.workerId)?.workers.write(msg.workerId, str(msg.data, 64 * 1024), who);
        break;
      case 'term.typing': {
        // Everyone else in that terminal sees who's typing. A typist says so about once a second.
        const w = worker(msg.workerId);
        const now = Date.now();
        if (!w || !c.attached.has(w.wid) || now - (c.typingAt.get(w.wid) ?? 0) < TYPING_GAP_MS) break;
        c.typingAt.set(w.wid, now);
        for (const id of w.info.viewerIds) {
          const o = clients.get(id);
          if (o && o.id !== c.id) sendTo(o, { t: 'term.typing', workerId: w.wid, id: c.id });
        }
        break;
      }
      case 'doing': {
        const what = str(msg.what, 60).trim() || undefined;
        const reading = msg.reading === true || undefined;
        if (what === c.peer.doing && reading === c.peer.reading) break;
        if (what) c.peer.doing = what;
        else delete c.peer.doing;
        if (reading) c.peer.reading = true;
        else delete c.peer.reading;
        broadcast({ t: 'peer.update', peer: c.peer });
        break;
      }
      case 'term.resize':
        if (c.attached.has(msg.workerId)) workerFloor(msg.workerId)?.workers.resize(msg.workerId, num(msg.cols), num(msg.rows));
        break;
      case 'gh.refresh':
        void floorOf(c)?.github.refresh();
        break;
      case 'gh.merge': {
        const floor = here();
        const n = num(msg.number);
        const method = (['squash', 'merge', 'rebase'] as const).find((m) => m === msg.method);
        if (!floor || !Number.isSafeInteger(n) || n <= 0 || !method) break;
        void floor.github.merge(n, method, msg.deleteBranch === true, msg.auto === true).then((error) => {
          sendTo(c, { t: 'gh.merged', number: n, error });
          if (error) return;
          toastFloor(floor, notice(msg.auto ? 'pr.autoMerge' : 'pr.merged', { who, number: n }));
          // An auto-merge rings once GitHub gets round to it and the boards see it merged.
          if (!msg.auto) floor.merged(n, who);
        });
        break;
      }
      case 'gh.comment': {
        const floor = here();
        const n = num(msg.number);
        const kind = msg.kind === 'pull' ? 'pull' : 'issue';
        if (!floor || !Number.isSafeInteger(n) || n <= 0) break;
        const body = typeof msg.body === 'string' ? msg.body : '';
        // Refused rather than cut short: a comment that silently lost its end would read as finished.
        const invalid = !body.trim() ? 'The comment is empty' : body.length > GH_COMMENT_MAX ? `GitHub takes comments of up to ${GH_COMMENT_MAX} characters` : '';
        if (invalid) {
          sendTo(c, { t: 'gh.commented', kind, number: n, error: invalid });
          break;
        }
        void floor.github.comment(kind, n, body).then((r) => {
          sendTo(c, { t: 'gh.commented', kind, number: n, ...r });
          if (r.comment) toastFloor(floor, notice(kind === 'pull' ? 'pr.commented' : 'issue.commented', { who, number: n }));
        });
        break;
      }
      case 'gong': {
        const floor = floorOf(c);
        const now = Date.now();
        if (!floor || now - c.lastGongAt < 500) break;
        c.lastGongAt = now;
        toFloor(floor, { t: 'gong', why: 'hit', by: who });
        break;
      }
      case 'horn': {
        const now = Date.now();
        if (c.peer.floor !== ROOF || now - c.lastHornAt < 1500) break;
        c.lastHornAt = now;
        for (const o of clients.values()) if (o.peer.floor === ROOF) sendTo(o, { t: 'horn', by: who });
        break;
      }
      case 'whistle': {
        if (!c.peer.floor || !c.whistle.take(Date.now())) break;
        c.whistling = true;
        for (const o of whistleHearers(clients.values(), c, (p) => p.peer.floor)) sendTo(o, { t: 'whistle', id: c.id, by: who });
        break;
      }
      case 'whistle.stop':
        if (!c.whistling) break;
        c.whistling = false;
        toNeighbors(c, { t: 'whistle.stop', id: c.id });
        break;
      case 'gh.close': {
        const floor = here();
        const n = num(msg.number);
        const kind = msg.kind === 'issue' || msg.kind === 'pull' ? msg.kind : undefined;
        if (!floor || !Number.isSafeInteger(n) || n <= 0 || !kind) break;
        const reason = msg.reason === 'not planned' ? 'not planned' : 'completed';
        void floor.github.close(kind, n, { comment: str(msg.comment, 20000).trim() || undefined, reason, deleteBranch: msg.deleteBranch === true }).then((error) => {
          sendTo(c, { t: 'gh.closed', kind, number: n, error });
          if (error) return;
          if (kind === 'pull') return toastFloor(floor, notice('pr.closed', { who, number: n }));
          // Nobody should be seated for an issue that's closed.
          const dropped = floor.queue.dropIssue(n);
          toastFloor(floor, notice('issue.closed', { who, number: n, notPlanned: reason === 'not planned' ? 1 : 0, dropped: dropped ? 1 : 0 }));
        });
        break;
      }
      case 'gh.labels': {
        const floor = here();
        const n = num(msg.number);
        const kind = msg.kind === 'issue' || msg.kind === 'pull' ? msg.kind : undefined;
        if (!floor || !Number.isSafeInteger(n) || n <= 0 || !kind) break;
        const names = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((l) => str(l, GH_LABEL_MAX + 1)).filter((l) => l && l.length <= GH_LABEL_MAX))].slice(0, 100);
        const add = names(msg.add);
        const remove = names(msg.remove).filter((l) => !add.includes(l));
        if (!add.length && !remove.length) {
          sendTo(c, { t: 'gh.labeled', kind, number: n, error: 'No labels to change' });
          break;
        }
        void floor.github.setLabels(kind, n, add, remove).then((r) => {
          sendTo(c, { t: 'gh.labeled', kind, number: n, ...r });
          if (r.labels) toastFloor(floor, notice(kind === 'pull' ? 'pr.labeled' : 'issue.labeled', { who, number: n, labels: [...add.map((l) => `+${l}`), ...remove.map((l) => `−${l}`)].join(' ') }));
        });
        break;
      }
      case 'queue.add': {
        const floor = here();
        if (!floor) break;
        if (msg.provider !== undefined && (!isAgentProvider(msg.provider) || !floor.project.agentProviders.includes(msg.provider))) {
          warn(c, notice('agent.unknown'));
          break;
        }
        const issue = Number.isInteger(msg.issue) && (msg.issue as number) > 0 ? (msg.issue as number) : undefined;
        const model = msg.model === undefined ? undefined : str(msg.model, OPEN_CODE_MODEL_MAX + 1);
        const effort = isAgentEffort(msg.effort) ? msg.effort : undefined;
        const err = floor.queue.add(str(msg.prompt, 20000), who, str(msg.title, 200), issue, msg.provider, model, effort);
        if (err) warn(c, err);
        else toastFloor(floor, issue !== undefined ? notice('queue.queuedIssue', { who, issue }) : notice('queue.queuedTask', { who }));
        break;
      }
      case 'queue.remove': {
        const floor = here();
        if (floor) warn(c, floor.queue.remove(str(msg.taskId, 32)));
        break;
      }
      case 'queue.move':
        floorOf(c)?.queue.move(str(msg.taskId, 32), num(msg.delta) < 0 ? -1 : 1);
        break;
      case 'queue.retry': {
        const floor = here();
        if (floor) warn(c, floor.queue.retry(str(msg.taskId, 32)));
        break;
      }
      case 'queue.clear':
        floorOf(c)?.queue.clear();
        break;
      case 'queue.limit':
        floorOf(c)?.queue.setLimit(num(msg.maxWorkers));
        break;
      case 'meeting.start': {
        const floor = here();
        if (!floor) break;
        if (msg.provider !== undefined && (!isAgentProvider(msg.provider) || !floor.project.agentProviders.includes(msg.provider))) {
          warn(c, notice('agent.unknown'));
          break;
        }
        const count = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : undefined);
        const request: MeetingRequest = {
          pattern: msg.pattern,
          prompt: str(msg.prompt, 20000),
          title: str(msg.title, 200) || undefined,
          output: str(msg.output, 300) || undefined,
          roles: Array.isArray(msg.roles) ? msg.roles.slice(0, 8).map((r) => str(r, 80)) : [],
          parts: Array.isArray(msg.parts) ? msg.parts.slice(0, 200).map((p) => str(p, 500)) : undefined,
          pr: count(msg.pr),
          issue: count(msg.issue),
          rounds: count(msg.rounds),
          budget: count(msg.budget),
          provider: msg.provider,
          model: msg.model === undefined ? undefined : str(msg.model, OPEN_CODE_MODEL_MAX + 1),
          effort: isAgentEffort(msg.effort) ? msg.effort : undefined,
        };
        warn(c, floor.meetings.start(request, who));
        break;
      }
      case 'meeting.stop': {
        const floor = here();
        if (floor) warn(c, floor.meetings.stop(who));
        break;
      }
      case 'meeting.clear': {
        const floor = here();
        if (floor) warn(c, floor.meetings.clear(who));
        break;
      }
      case 'notify.webhook': {
        const url = str(msg.url, 4096).trim();
        const err = webhook.set(url, who);
        warn(c, err);
        if (!err) toastAll(notice(url ? 'webhook.on' : 'webhook.off', { who }));
        break;
      }
      case 'notify.test':
        void webhook.test(who).then((err) => sendTo(c, { t: 'toast', ...asNotice(err ?? notice('webhook.tested')), level: err ? 'warn' : 'info' }));
        break;
      case 'theme.set': {
        if (!isThemePick(msg.pick)) return;
        if (msg.pick === themes.state().pick) break;
        themes.set(msg.pick, who);
        const now = themes.state().active;
        toastAll(
          notice(
            msg.pick === 'halloween'
              ? 'theme.halloween'
              : msg.pick === 'christmas'
                ? 'theme.christmas'
                : msg.pick === 'off'
                  ? 'theme.off'
                  : now === 'halloween'
                    ? 'theme.autoHalloween'
                    : now === 'christmas'
                      ? 'theme.autoChristmas'
                      : 'theme.auto',
            { who },
          ),
        );
        break;
      }
      case 'floorStyle.set': {
        if (!isFloorStyle(msg.style)) return;
        // Only on a floor: the roof and the casino keep their own look.
        const floor = floorOf(c);
        if (!floor) return warn(c, notice('floor.pickOne'));
        if (!floor.style.set(msg.style, who)) break;
        toFloor(floor, { t: 'floorStyle', floor: floor.id, style: msg.style });
        // The other floors see it from outside (world/tower.ts): no windows on a bunker floor.
        floorsChanged();
        toastFloor(floor, notice(msg.style === 'bunker' ? 'floorStyle.bunker' : 'floorStyle.office', { who }));
        break;
      }
      case 'prompts.set': {
        if (!meOf(c.accountId).admin) return warn(c, notice('admin.prompts'));
        if (!isPromptId(msg.id) || (msg.text !== null && typeof msg.text !== 'string')) return;
        const custom = !!prompts.state().custom[msg.id];
        const err = prompts.setPrompt(msg.id, msg.text === null ? null : str(msg.text, PROMPT_MAX + 1), who);
        if (err) return warn(c, err);
        const now = !!prompts.state().custom[msg.id];
        const { label } = PROMPTS[msg.id];
        if (now) toastAll(notice('prompt.rewrote', { who, label }));
        else if (custom) toastAll(notice('prompt.reset', { who, label }));
        break;
      }
      case 'prompts.agent': {
        if (!meOf(c.accountId).admin) return warn(c, notice('admin.defaultWorker'));
        const ch = msg.choice;
        if (ch !== null && (!ch || typeof ch !== 'object')) return;
        const choice = ch && {
          provider: ch.provider,
          model: ch.model === undefined || ch.model === '' ? undefined : str(ch.model, OPEN_CODE_MODEL_MAX + 1),
          effort: ch.effort === undefined ? undefined : ch.effort,
        };
        const err = prompts.setAgent(choice, who);
        if (err) return warn(c, err);
        toastAll(choice ? notice('defaultWorker.set', { who }) : notice('defaultWorker.reset', { who, cmd: path.basename(cfg.agentCmd) }));
        break;
      }
      case 'leaveOnMerge.set': {
        const on = msg.on === true;
        if (on === leaveOnMerge.on) break;
        leaveOnMerge.set(on, who);
        toastAll(notice(on ? 'leaveOnMerge.on' : 'leaveOnMerge.off', { who }));
        // The ones already merged go now.
        if (on) for (const f of floors.values()) f.sendLandedHome();
        break;
      }
      case 'machine.limit': {
        if (!meOf(c.accountId).admin) return warn(c, notice('admin.workerLimit'));
        const limit = msg.limit === null ? undefined : parseWorkerLimit(msg.limit);
        if (msg.limit !== null && limit === undefined) return warn(c, notice('workerLimit.range', { max: MAX_WORKER_LIMIT }));
        const err = machine.setLimit(limit, who);
        if (err) return warn(c, err);
        const now = machine.limit;
        toastAll(limit !== undefined ? notice('workerLimit.set', { who, limit }) : now === undefined ? notice('workerLimit.off', { who }) : notice('workerLimit.reset', { who, limit: now }));
        pumpQueues();
        break;
      }
      case 'machine.watch':
        procWatch.watch(c.id);
        break;
      case 'machine.unwatch':
        procWatch.unwatch(c.id);
        break;
      case 'changes.watch': {
        const w = worker(msg.workerId);
        if (w) w.floor.changes.watch(w.wid, c.id);
        break;
      }
      case 'changes.unwatch': {
        const wid = str(msg.workerId, 32);
        // Its worker may have gone home already; stop watching wherever it was.
        for (const f of floors.values()) f.changes.unwatch(wid, c.id);
        break;
      }
      case 'changes.diff': {
        const workerId = str(msg.workerId, 32);
        const file = str(msg.path, 4096);
        const floor = workerFloor(workerId);
        if (!floor) {
          sendTo(c, { t: 'changes.diff', workerId, path: file, diff: '', truncated: false, error: 'No such worker' });
          break;
        }
        void floor.changes.diff(workerId, file).then((r) => {
          if (typeof r === 'string') sendTo(c, { t: 'changes.diff', workerId, path: file, diff: '', truncated: false, error: r });
          else sendTo(c, { t: 'changes.diff', workerId, path: file, ...r });
        });
        break;
      }
      case 'changes.commit': {
        const w = worker(msg.workerId);
        if (w) void w.floor.changes.commit(w.wid, str(msg.message, 5000), who).then((err) => warn(c, err));
        break;
      }
      case 'changes.discard': {
        const w = worker(msg.workerId);
        if (w) void w.floor.changes.discard(w.wid, typeof msg.path === 'string' ? str(msg.path, 4096) : undefined, who).then((err) => warn(c, err));
        break;
      }
      case 'changes.pr': {
        const w = worker(msg.workerId);
        if (w) void w.floor.changes.pullRequest(w.wid, str(msg.title, 300), str(msg.body, 20000), who).then((err) => warn(c, err));
        break;
      }
      case 'upgrade.check':
        void upgrader.check();
        break;
      case 'upgrade.start':
        void upgrader.start(who).then((err) => {
          if (err) warn(c, err);
          else toastAll(notice('upgrade.started', { who }));
        });
        break;
      case 'limits.refresh':
        limits.refresh();
        break;
      case 'team.get':
        void team.state().then((state) => sendTo(c, { t: 'team', state }));
        break;
      case 'team.invite': {
        const user = str(msg.github, 64);
        void team.invite(user).then(async (r) => {
          sendTo(c, { t: 'team.invited', github: user, ...r });
          if ('error' in r) return;
          toastAll(notice('account.invited', { who, name: r.name }));
          await teamChanged();
        });
        break;
      }
      case 'team.remove': {
        const name = str(msg.name, 64);
        void team.remove(name).then(async (err) => {
          if (err) return warn(c, err);
          toastAll(notice('account.removed', { who, name }));
          await teamChanged();
        });
        break;
      }
      case 'accounts.get':
      case 'accounts.invite':
      case 'accounts.cancel':
      case 'accounts.revoke':
      case 'accounts.role':
      case 'accounts.shared':
        handleAccounts(c, msg);
        break;
      case 'decor.add': {
        const floor = here();
        if (!floor) break;
        const d = floor.decor.add(msg.decor, who);
        if (typeof d === 'string') return warn(c, d);
        decorChanged(floor);
        if (d.on === 'desk') toastFloor(floor, d.title ? notice('picture.stood', { who, title: d.title }) : notice('picture.stoodUntitled', { who }));
        else toastFloor(floor, d.title ? notice('picture.hung', { who, title: d.title }) : notice('picture.hungUntitled', { who }));
        break;
      }
      case 'decor.update': {
        const floor = here();
        if (!floor) break;
        const d = floor.decor.update(str(msg.id, 32), msg.decor);
        if (typeof d === 'string') return warn(c, d);
        decorChanged(floor);
        break;
      }
      case 'decor.remove': {
        const floor = here();
        if (!floor) break;
        const d = floor.decor.remove(str(msg.id, 32));
        if (!d) break;
        decorChanged(floor);
        toastFloor(floor, d.title ? notice('picture.down', { who, title: d.title }) : notice('picture.downUntitled', { who }));
        break;
      }
      case 'wb.open':
      case 'wb.close': {
        const floor = floorOf(c);
        const open = msg.t === 'wb.open' && !!floor;
        if (open === c.whiteboard) break;
        c.whiteboard = open;
        drawingChanged(floor);
        break;
      }
      case 'wb.update': {
        const floor = here();
        if (!floor) break;
        const { accepted, error } = floor.whiteboard.apply(msg.elements);
        if (accepted.length) toNeighbors(c, { t: 'wb.update', elements: accepted });
        warn(c, error);
        break;
      }
      case 'wb.pointer': {
        const now = Date.now();
        if (!c.whiteboard || now - c.lastWbPointerAt < 25) break;
        c.lastWbPointerAt = now;
        const selected = Array.isArray(msg.selected) ? msg.selected.filter((s): s is string => typeof s === 'string').slice(0, 200).map((s) => s.slice(0, 100)) : undefined;
        const pointer: ServerMsg = { t: 'wb.pointer', id: c.id, x: num(msg.x), y: num(msg.y), tool: msg.tool === 'laser' ? 'laser' : 'pointer', button: msg.button === 'down' ? 'down' : 'up', selected };
        const json = JSON.stringify(pointer);
        for (const o of clients.values()) {
          if (o.id === c.id || !o.whiteboard || o.peer.floor !== c.peer.floor || o.ws.readyState !== WebSocket.OPEN || o.ws.bufferedAmount > 1024 * 1024) continue;
          o.ws.send(json);
        }
        break;
      }
      case 'jukebox.play': {
        const at = jukeboxOf(c);
        if (!at) break;
        const r = at.jukebox.play({ track: msg.track, url: msg.url }, who);
        if ('error' in r) return warn(c, r.error);
        if (!r.changed) break;
        jukeboxHeard(at.floor, notice(at.jukebox.radio() ? 'jukebox.radio' : 'jukebox.playing', { who, title: at.jukebox.title() }));
        break;
      }
      case 'jukebox.skip': {
        const at = jukeboxOf(c);
        if (!at) break;
        at.jukebox.skip(who);
        jukeboxHeard(at.floor, notice('jukebox.skipped', { who, title: at.jukebox.title() }));
        break;
      }
      case 'cabinet.play': {
        const floor = here();
        if (!floor || (c.playing && msg.game === c.game)) break;
        const at = cabinetPlayer(floor);
        if (at && at !== c) {
          warn(c, notice('arcade.busy', { name: at.peer.name }));
          sendTo(c, { t: 'cabinet', state: cabinetState(floor) });
          break;
        }
        // Already at it: that game's over, and this is the next one.
        if (c.playing) arcade.leave(c.game, floor.id);
        c.game = arcade.start({ owner: c.accountId ? `account:${c.accountId}` : `name:${who}`, name: who, color: c.peer.color, connection: c.id }, msg.game);
        if (c.game !== msg.game && !arcade.counts(c.game)) warn(c, notice('arcade.tooMany'));
        c.playing = true;
        c.frame = undefined;
        cabinetChanged(floor);
        break;
      }
      case 'cabinet.leave':
        stopPlaying(c);
        break;
      case 'cabinet.frame': {
        const floor = floorOf(c);
        const frame = checkFrame(msg.frame);
        if (!c.playing || !floor || !frame) break;
        // Every frame counts towards the score, even one that comes too soon after the last to pass on.
        if (arcade.frame(c.game, frame, floor.id) === 'void') warn(c, notice('arcade.lost'));
        c.frame = frame;
        const now = Date.now();
        if (now - c.lastFrameAt < 40) break;
        c.lastFrameAt = now;
        toNeighbors(c, { t: 'cabinet.frame', frame }, true);
        break;
      }
      case 'snake.play': {
        const floor = here();
        if (!floor) break;
        const at = snakePlayer(floor);
        if (at && at !== c) {
          warn(c, notice('snake.busy', { name: at.peer.name }));
          sendTo(c, { t: 'snake', state: snakeState(floor) });
          break;
        }
        c.snakeGame = snakeArcade.start({ owner: c.accountId ? `account:${c.accountId}` : `name:${who}`, name: who, color: c.peer.color });
        c.snaking = true;
        c.snakeFrame = undefined;
        snakeChanged(floor);
        break;
      }
      case 'snake.leave':
        stopSnake(c);
        break;
      case 'snake.frame': {
        const floor = floorOf(c);
        const frame = checkSnakeFrame(msg.frame);
        if (!c.snaking || !floor || !frame) break;
        if (snakeArcade.frame(c.snakeGame, frame) === 'void') {
          c.snakeGame = undefined;
          warn(c, notice('snake.lost'));
        }
        c.snakeFrame = frame;
        const now = Date.now();
        if (now - c.lastSnakeFrameAt < 40) break;
        c.lastSnakeFrameAt = now;
        toNeighbors(c, { t: 'snake.frame', frame }, true);
        break;
      }
      case 'snake.over': {
        const floor = floorOf(c);
        const result = checkSnakeResult(msg.result);
        if (!c.snaking || !floor || msg.game !== c.snakeGame) break;
        c.snakeGame = undefined;
        const r = result ? snakeArcade.over(msg.game, result, cleanSnakeName(msg.name)) : (snakeArcade.leave(msg.game), { verdict: 'void' as const });
        if (r.verdict === 'void') warn(c, notice('snake.lost'));
        if (r.verdict !== 'ok' || !r.score) break;
        if (r.score.score >= GOOD_RUN) chips.earn(c.chips, 'snakeScore');
        if (r.changed) for (const f of floors.values()) snakeChanged(f);
        if (r.first) toastFloor(floor, notice('snake.highScore', { name: r.score.name, score: scoreText(r.score.score) }));
        break;
      }
      case 'jumprun.start':
      case 'jumprun.checkpoint':
      case 'jumprun.finish':
      case 'jumprun.quit':
      case 'jumprun.board':
        handleJumpRun(c, msg);
        break;
      case 'jukebox.stop': {
        const at = jukeboxOf(c);
        if (!at || !at.jukebox.stop(who)) break;
        jukeboxHeard(at.floor, notice('jukebox.off', { who }));
        break;
      }
      case 'ping':
        sendTo(c, { t: 'pong', at: num(msg.at), now: Date.now() });
        break;
    }
  };

  /** The jump & run down on the street (see JumpRun): only from an office floor, where the street is. */
  const handleJumpRun = (c: Client, msg: Extract<ClientMsg, { t: `jumprun.${string}` }>) => {
    const p = c.peer;
    if (msg.t === 'jumprun.board') return sendTo(c, { t: 'jumprun', board: jumpRun.times.top() });
    if (msg.t === 'jumprun.quit' || p.floor === ROOF || p.floor === CASINO || p.floor === BUNKER) return jumpRun.quit(c.id);
    const runner = { id: c.id, owner: c.accountId ? `account:${c.accountId}` : `chips:${c.chips}`, name: p.name, color: p.color, x: p.x, z: p.z };
    if (msg.t === 'jumprun.start') return jumpRun.start(c.id);
    if (msg.t === 'jumprun.checkpoint') return void jumpRun.checkpoint(runner, num(msg.n));
    const r = jumpRun.finish(runner);
    if (!r.ok) return sendTo(c, { t: 'jumprun.void' });
    sendTo(c, { t: 'jumprun.done', ms: r.ms, rank: r.rank, best: r.best });
    if (r.rank !== null && r.best) broadcast({ t: 'jumprun', board: jumpRun.times.top(), ...(r.first && { record: { name: p.name, ms: r.ms } }) });
  };

  /** Inviting, listing and revoking people. Admins only: an admin account, or the shared password. */
  const handleAccounts = (c: Client, msg: Extract<ClientMsg, { t: `accounts.${string}` }>) => {
    const who = c.peer.name;
    if (!meOf(c.accountId).admin) return warn(c, notice('admin.accounts'));
    switch (msg.t) {
      case 'accounts.get':
        sendTo(c, { t: 'accounts', state: accounts.state(onlineAccounts()) });
        break;
      case 'accounts.invite': {
        const r = accounts.invite(who, msg.role === 'admin' ? 'admin' : 'member', typeof msg.name === 'string' ? msg.name : undefined);
        if (typeof r === 'string') return sendTo(c, { t: 'accounts.invited', error: r });
        sendTo(c, { t: 'accounts.invited', invite: r });
        accountsChanged();
        break;
      }
      case 'accounts.cancel':
        if (accounts.cancel(str(msg.inviteId, 32))) accountsChanged();
        break;
      case 'accounts.revoke': {
        const id = str(msg.accountId, 32);
        if (id === c.accountId) return warn(c, notice('account.notSelfRevoke'));
        const a = accounts.revoke(id);
        if (!a) break;
        console.log(`  ${who} revoked ${a.name}'s account`);
        toastAll(notice('account.revoked', { who, name: a.name }));
        accountsChanged(); // signs them out everywhere
        break;
      }
      case 'accounts.role': {
        const id = str(msg.accountId, 32);
        if (id === c.accountId) return warn(c, notice('account.notSelfRole'));
        const a = accounts.setRole(id, msg.role === 'admin' ? 'admin' : 'member');
        if (!a) break;
        toastAll(notice(a.role === 'admin' ? 'account.madeAdmin' : 'account.noLongerAdmin', { who, name: a.name }));
        accountsChanged();
        break;
      }
      case 'accounts.shared': {
        if (msg.on === accounts.sharedPassword) break;
        // Only someone who can still get in without it may switch it off.
        if (!msg.on && !c.accountId) return warn(c, notice('password.needAccount'));
        accounts.setSharedPassword(!!msg.on);
        console.log(`  ${who} switched the shared office password ${msg.on ? 'on' : 'off'}`);
        toastAll(notice(msg.on ? 'password.on' : 'password.off', { who }));
        accountsChanged(); // signs out whoever came in with it
        break;
      }
    }
  };

  const resync = setInterval(() => {
    for (const c of clients.values()) {
      if (!c.stale.size || c.ws.bufferedAmount > SLOW_CLIENT_BYTES / 8) continue;
      for (const wid of c.stale) {
        const snap = c.attached.has(wid) ? workerFloor(wid)?.workers.attach(wid, c.id, c.peer.name) : undefined;
        if (snap) sendTo(c, { t: 'term.snapshot', workerId: wid, ...snap });
      }
      c.stale.clear();
    }
  }, 1000);

  // Drop dead connections so ghosts don't linger in the office.
  // Also signs out anyone `agent-office accounts` revoked, and passes on role changes made there.
  const heartbeat = setInterval(() => {
    let accountsMoved = false;
    for (const c of clients.values()) {
      if (!c.isAlive) {
        c.ws.terminate();
        continue;
      }
      if (!c.out && (!stillIn(c) || c.admin !== meOf(c.accountId).admin)) accountsMoved = true;
      c.isAlive = false;
      c.ws.ping();
    }
    if (accountsMoved) accountsChanged();
  }, 20_000);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(cfg.port, cfg.host, () => resolve());
  });
  services.start();

  /** With `keep` (a restart), workers' terminals keep running for the next office to pick up. */
  // Chips: every minute, everyone who's been doing something (once per person, however many pages) gets a minute towards `online`.
  const chipsMinute = setInterval(() => {
    const now = Date.now();
    const active = [...clients.values()].filter((c) => now - c.chipsActiveAt < ACTIVE_FOR).map((c) => c.chips);
    chips.minute(active);
    // Active with a task or worker of theirs running: a minute of project work, which pays off credit.
    const working = chipsWorking();
    chips.work(active.filter((id) => working.has(id)));
  }, 60_000);

  // The roulette table's clock: bets close, the wheel spins, the winners are paid, the layout's cleared.
  const rouletteClock = setInterval(() => {
    if (roulette.tick()) rouletteChanged();
  }, 200);

  // The Crash round's clock, nonstop: bets close, the multiplier climbs, it crashes, bets open again.
  // One timer, set for the next thing that happens (a few wake-ups a round), not a tick every frame.
  let crashClock: ReturnType<typeof setTimeout>;
  const crashLoop = () => {
    if (crash.tick()) crashChanged();
    crashClock = setTimeout(crashLoop, Math.max(0, crash.nextAt() - Date.now()));
  };
  crashLoop();

  const shutdown = (keep = false) => {
    // Bets on a Crash round that hasn't crashed (and weren't cashed out) go back before the bank's written.
    clearTimeout(crashClock);
    crash.close();
    if (crashBoardSoon) clearTimeout(crashBoardSoon);
    crashStats.flush();
    // Plinko balls still falling land now and are paid (their slots were picked on the drop), before the bank's written.
    if (plinkoClock) clearTimeout(plinkoClock);
    plinko.close();
    // The trading desk's price, chart and open positions are written down: they go on after the restart.
    clearInterval(marketClock);
    market.flush();
    clearInterval(secretDoorClock);
    bunker.stop();
    bunker.flush();
    // Chips still on the roulette layout go back to whoever put them there, before the bank's written.
    clearInterval(rouletteClock);
    roulette.close();
    clearInterval(heartbeat);
    clearInterval(chipsMinute);
    // Everyone at the poker table gets their chips back (a hand that's on is called off) before the bank's saved.
    clearInterval(pokerTick);
    poker.cashOutAll();
    // Spins still on their reels are paid before the chips are written down.
    slots.flush();
    chips.flush();
    if (houseBankSoon) clearTimeout(houseBankSoon);
    houseBank.flush();
    clearInterval(resync);
    clearTimeout(floorsTimer);
    arcade.flush();
    upgrader.stop();
    services.stop();
    tvBrowsers.shutdown();
    webhook.stop();
    machine.stop();
    procWatch.stop();
    sky.stop();
    themes.stop();
    for (const f of floors.values()) f.shutdown(keep);
    ledger.flush();
    limits.close();
    for (const c of clients.values()) c.ws.close();
    server.close();
    hookServer.close();
  };

  /** A link (path and fragment) that signs one browser in, once; see Auth.linkKey. */
  const signInLink = () => `/login#key=${auth.linkKey()}`;

  return { server, shutdown, accounts, publicDir, hookPort, signInLink, floors: () => [...floors.values()], projectsDir: () => building.projectsDir, resolvedAgent: resolveCommand(cfg.agentCmd) };
}
