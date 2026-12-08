import './style.css';
import './ui/bunker/bunker.css';
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { sameLook } from '../shared/avatar';
import { DESK_BY_ID, DESKS, ELEVATOR, ELEVATOR_CAR, FLOOR, GOLF_HOLE, LADDER, LOFT, POLE, POLES, SEATING_BY_ID, SLAB, STATIONS, STATION_AGENT, STOREY, STREET_Y, WALL_HEIGHT, beanbagsOut, deskSeat, inElevator, nextFreeSeat, roofDrop, seatAt, seatPlace, streetBelow, vacantSeats, type DeskDef, type SeatDef, type SeatPlace, type StationKind } from '../shared/layout';
import { floorPalette } from '../shared/floors';
import type { AgentEffort, AgentProvider, CarriedIssue, FloorInfo, GhIssue, GongWhy, PeerInfo, Smokable, WorkerInfo, WorkerTask } from '../shared/protocol';
import { MEETING_PATTERNS } from '../shared/meetings';
import { isAsleep, isBusy, workerPr } from '../shared/status';
import { Net } from './net';
import { store, loadProfile, loadSettings, saveSettings, workerForPull, type Profile, type Topic } from './state';
import { EYE_HEIGHT, PlayerController, groundAt, isTyping } from './player';
import { Climber, gripOf, type Arrival, type Grip, type Way } from './climb';
import { Caffeine } from './caffeine';
import { buildOffice, type DeskView, type InteractKind, type Interactable } from './world/office';
import { buildLobby } from './world/lobby';
import type { Elevator } from './world/elevator';
import { directory, inLobby, lobbyCarSpot, lobbyFloor, peopleInLobby } from '../shared/lobby';
import type { LobbyStop } from './ui/lobbystop';
import { createBunker } from './world/bunker';
import { setBunkerFloors } from './world/tower';
import { buildRooftop, type Rooftop } from './world/rooftop';
import { buildCasino, type Casino } from './world/casino';
import { addCasinoAshtray, type CasinoAshtray } from './world/casinoashtray';
import { DrunkVision } from './world/drunk';
import { Booze, type Stage as Feeling } from './booze';
import { djFrame, djTime } from './dnb';
import { openBar } from './ui/bar';
import { casinoBartender } from './world/casinobartender';
import { openAshtray, strainName } from './ui/ashtray';
import { DRINK_BY_ID, ROOF, type Drink, type DrinkId } from '../shared/rooftop';
import { CASINO, SECRET_HATCH, casinoSpotOf } from '../shared/casino';
import { BUNKER, BUNKER_LADDER, BUNKER_ROOM } from '../shared/bunker/index';
import { buildDrugBunker, type DrugBunker } from './world/drugbunker/index';
import { openStation, stationMark, stationTitle, type BunkerHooks } from './ui/bunker/index';
import { DoorPush } from '../shared/secretdoor';
import { canSmokeAt } from '../shared/smoking';
import { BlackjackPlayer } from './blackjack';
import { allowed } from '../shared/blackjack';
import { BACKSWING_TIME, IMPACT, Person, Worker, type Stage } from './world/character';
import { GolfBalls, PIN_DISTANCE, TEE_BALL, fly, lieText, pinText, roundText, type Flight, type Hit, type Shot } from './world/golf';
import { Golfer } from './golf';
import { Putter } from './minigolf';
import { CUP, PUTT_TEE, PuttBalls, putt, puttRoundText } from './world/minigolf';
import { Darter, dartsKey } from './darts';
import { BoardDarts } from './world/darts';
import { MAX_PLAYERS, type DartsState } from '../shared/darts';
import { Cueist } from './pool';
import { RoulettePlayer } from './roulette';
import { RouletteWheelView } from './world/roulette';
import { WheelWindow } from './wheelwindow';
import { PokerPlayer } from './poker';
import { PokerFelt } from './world/pokercards';
import { PoolBalls, seatColor } from './world/pool';
import { sideName } from './ui/pool';
import { MAX_PLAYERS as POOL_PLAYERS, isSolo, type PoolState } from '../shared/pool';
import { Slotter } from './slots';
import { SlotScreens } from './world/slots';
import type { SlotMachineView } from './world/casino';
import { SLOT_MACHINES as SLOT_BANK } from '../shared/casino';
import { emptySlots, type SlotsState } from '../shared/slots';
import { multText } from '../shared/crash';
import { locale as slotsLocale } from './i18n';
import { Hands } from './world/hands';
import { Basketball, IN_HANDS } from './world/hoop';
import { HOOP, SWEET, idealSpeed, lookAtRim, meter, shotSpeed, throwPitch, tossSpeed, underCeiling } from '../shared/hoop';
import { STREAK_PAUSE, creditWork, workTime } from '../shared/chips';
import { Smoke } from './world/smoke';
import { HAZE_MAX, Sky, describeSky } from './world/sky';
import { Laptop } from './world/laptop';
import { BoardTexture, QueueBoardTexture, ServicesBoardTexture } from './world/boards';
import { Gallery } from './world/gallery';
import { Cat } from './world/cat';
import { Dog } from './world/dog';
import { Holiday } from './world/holiday';
import { Arrivals, Departures } from './world/leaving';
import { Confetti, type Area } from './world/confetti';
import { Hanger } from './hanging';
import { Skydiver } from './skydive';
import { jumpSpotNear, type JumpSpot } from '../shared/skydive';
import { PeerChutes } from './world/skydive';
import { disposeSprite, textSprite } from './world/toon';
import { Voice } from './voice';
import { OfficeSound } from './sound';
import { DesktopNotifier, askNotifyPermission, notifyPermission, waitingOnSomeone } from './notify';
import { NextUp, waitingInOrder, waitingLabel } from './nextup';
import { $, h, clip, closeAllModals, doingNow, modalOpen, onDoingChange, onModalChange, openModal, readingNow, toast, STATUS_LABEL } from './ui/dom';
import { noticeText, t, type Key } from './i18n';
import { casinoName, deskLabel, deskLabelOf, drinkName, emoteLabel, patternLabel, roofName, seatLabel, seatNoun, stationAgentName } from './i18n/labels';
import { openTerminal, openTerminalFor, routeTerminalMessage, type TerminalFind } from './ui/terminal';
import { openSearch } from './ui/search';
import { openChanges, openChangesFor, routeChangesMessage } from './ui/changes';
import { openPrompt, confirmDialog, sendHomeDialog, routeWorktreeMessage, worktreePref } from './ui/prompt';
import { issuePrompt, openBoard } from './ui/boards';
import { openIssue, openPull, routePullMessage } from './ui/pull';
import { openAsk } from './ui/ask';
import { openTeam, routeTeamMessage } from './ui/team';
import { openAccounts, routeAccountsMessage } from './ui/accounts';
import { openServices } from './ui/services';
import { openQueue } from './ui/queue';
import { openUpgrade, restarting, showRestarting, showUpgraded } from './ui/upgrade';
import { localizeHud, openHelp, renderCaffeine, renderChat, renderPeople, renderWorkers, updateSpeaking } from './ui/hud';
import { Compass, type Bearing } from './ui/compass';
import { chips } from './chips';
import { chipsToast, mountChips } from './ui/chips';
import { openCredit } from './ui/credit';
import { openShop } from './ui/shop';
import { DeskTrinkets } from './world/shopitems';
import { openCharacter } from './ui/character';
import { openSettings } from './ui/settings';
import { hiringPaused, renderUsage, usageLabel, usageTitle } from './ui/usage';
import { elevatorPanelOpen, openElevator, routeElevatorMessage } from './ui/elevator';
import { toggleFloorMenu } from './ui/floormenu';
import { providerLabel, officeChoice, resolvedProvider, modelBadge } from './ui/provider';
import { mirrorWhiteboard, openWhiteboard, routeWhiteboardMessage } from './ui/whiteboard';
import { renderLimits } from './ui/limits';
import { MachineTexture, officeFull, pressureNote } from './world/machine';
import { machineOpen, openMachine } from './ui/machine';
import { mountHud } from './ui/menu';
import { openJukebox } from './ui/jukebox';
import { addCasinoJukebox, jukeboxAt } from './world/casinojukebox';
import { addCrashScreen, type CrashScreen } from './world/crashscreen';
import { CrashPanel, mine as myCrashBet } from './ui/crash';
import { PlinkoPanel } from './ui/plinko';
import { MarketPanel } from './ui/market';
import { drawScreen as drawMarketScreen } from './world/marketscreen';
import { priceText as marketPriceText } from '../shared/market';
import { LINGER_MS, drawScreen as drawPlinkoScreen, pegsHit } from './world/plinkoboard';
import { RECENT as PLINKO_RECENT, fallMs as plinkoFallMs, type PlinkoRisk } from '../shared/plinko';
import type { JukeboxView } from './world/jukebox';
import { openBookshelf } from './ui/bookshelf';
import { Arcade } from './ui/arcade';
import { TvBrowser } from './tvbrowser';
import { TvViewer } from './ui/tvbrowser';
import { OnlineBlackjack } from './ui/onlineblackjack';
import { Cabinet } from './ui/cabinet';
import { SnakeMachine } from './ui/snake';
import { trackTitle } from '../shared/jukebox';
import { GAME, scoreText } from '../shared/cabinet';
import { SNAKE_GAME } from '../shared/snake';
import { EMOTES, EMOTE_BY_ID, EMOTE_EASE_OUT, EmoteBucket, type EmoteId } from '../shared/emotes';
import { EmoteWheel } from './ui/emotes';
import { WHISTLE_MAX_SECS, WhistleGate } from '../shared/whistle';
import { whereabouts } from './ui/whereabouts';
import { wayTo } from './walkto';
import { MeetingBoardTexture, MeetingSignTexture, meetingStage } from './world/meeting';
import { issueMeeting, openMeeting, type MeetingPreset } from './ui/meeting';
import { JumpRunGame } from './jumprun';
import { Aquarium } from './aquarium';

// index.html's HUD is written in English: into your language before anything else draws on it.
localizeHud();
// Chips: your balance in the top bar (hidden until the office says what it is).
mountChips();

// ---- Renderer & scene ---------------------------------------------------------------------------
const canvas = $('scene') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const effect = new OutlineEffect(renderer, { defaultThickness: 0.0032, defaultColor: [0.17, 0.18, 0.26] });

const scene = new THREE.Scene();
// The sky's color and the fog change with the time of day and the weather (world/sky.ts).
scene.background = new THREE.Color('#bfe3ff');
scene.fog = new THREE.Fog('#bfe3ff', 40, 90);
/** How far the camera sees in the office: as far as the haze ever is, from the top floor. */
const FAR = HAZE_MAX + 20;
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, FAR);

const hemi = new THREE.HemisphereLight('#fff5e6', '#c9a27a', 1.5);
const ambient = new THREE.AmbientLight('#ffffff', 0.5);
scene.add(hemi, ambient);
// The sun by day and the moon by night; the sky moves it (world/sky.ts).
const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
sun.position.set(-8, 18, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
// Wide enough for the office, the garage under it and the balcony and lot out front, from wherever the sun is.
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 30, bottom: -30, near: 1, far: 100 });
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
scene.add(sun);

const office = buildOffice();
scene.add(office.group);
// The lobby at street level, under the bottom floor (see shared/lobby.ts): part of the street, so it goes down with it.
const lobby = buildLobby({ sign: t('lobby.sign'), directory: t('lobby.directory'), building: t('lobby.building') });
office.group.add(lobby.group);
office.colliders.push(...lobby.colliders);
const sky = new Sky(scene, { sun, hemi, ambient }, office.night);
store.on('sky', () => store.sky && sky.set(store.sky));
// Halloween or Christmas decorations, up while the building's dressed up for one (see dressUp).
const holiday = new Holiday(office);
scene.add(holiday.group);

const noOutline = (obj: THREE.Object3D) =>
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    const flat = geo instanceof THREE.PlaneGeometry || geo instanceof THREE.CircleGeometry;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) if (flat || mat instanceof THREE.MeshBasicMaterial) mat.userData.outlineParameters = { visible: false };
  });
noOutline(office.group);
noOutline(holiday.group);

// ---- Board agents -------------------------------------------------------------------------------
/** What each board agent is for: its board's icon, what it offers on the card over its head (and, shorter, in the hint bar), and an example ask. */
const STATION_INFO: Record<StationKind, { icon: string; offer: string; about: string; does: string; example: string }> = {
  issues: { icon: '📌', offer: t('main.issuesOffer'), about: t('main.issuesAbout'), does: t('main.issuesDoes'), example: t('main.issuesExample') },
  pulls: { icon: '🔀', offer: t('main.pullsOffer'), about: t('main.pullsAbout'), does: t('main.pullsDoes'), example: t('main.pullsExample') },
  queue: { icon: '📋', offer: t('main.queueOffer'), about: t('main.queueAbout'), does: t('main.queueDoes'), example: t('main.queueExample') },
};
/** The board agents waiting by their boards before anyone has asked them anything (see buildKiosk). */
const idleAgents = STATIONS.map((def) => {
  const kind = def.station!;
  const agent = STATION_AGENT[kind];
  const model = new Worker(stationAgentName(kind), agent.color);
  model.setStatus('idle', false);
  model.setTask({ name: STATION_INFO[kind].offer, summary: STATION_INFO[kind].does });
  const view = office.desks.get(def.id)!;
  view.vacancy.children[0].add(model.root);
  noOutline(model.root);
  return { model, view };
});

// Boards: each draws onto a canvas texture, redrawn whenever what it shows changes.
function mountBoard(mesh: THREE.Mesh, texture: THREE.Texture, render: () => void, topics: Topic[]) {
  const mat = mesh.material as THREE.MeshBasicMaterial;
  mat.map = texture;
  mat.needsUpdate = true;
  for (const topic of topics) store.on(topic, render);
  render();
}
/** The issue card in your hands, taken off this floor's issues board (see Carrying an issue card), or null. */
let carrying: CarriedIssue | null = null;
/** Issues whose cards someone on this floor is carrying around, so they're missing from the board. */
function offBoard(): Set<number> {
  const off = new Set<number>();
  if (carrying) off.add(carrying.issue);
  for (const p of store.peers.values()) if (p.carrying && p.id !== store.you && store.onMyFloor(p)) off.add(p.carrying.issue);
  return off;
}
const issuesTex = new BoardTexture('issues');
const renderIssuesBoard = () => {
  const off = offBoard();
  issuesTex.render(off.size ? { ...store.issues, items: store.issues.items.filter((i) => !off.has(i.number)) } : store.issues);
};
mountBoard(office.boardMeshes.issues, issuesTex.texture, renderIssuesBoard, ['issues']);
let carriedOff = '';
store.on('peers', () => {
  const k = [...offBoard()].join(',');
  if (k === carriedOff) return;
  carriedOff = k;
  renderIssuesBoard();
});
const pullsTex = new BoardTexture('pulls');
const renderPullsBoard = () => pullsTex.render(store.pulls, store.workers);
mountBoard(office.boardMeshes.pulls, pullsTex.texture, renderPullsBoard, ['pulls']);
// PR notes name the desk they came from. Redraw when that changes, not on every worker update.
let deskLinks = '';
store.on('workers', () => {
  const k = JSON.stringify([...store.workers.values()].filter((w) => w.worktree).map((w) => [w.worktree!.branch, w.pr?.number, w.name, w.color, w.deskId]));
  if (k === deskLinks) return;
  deskLinks = k;
  renderPullsBoard();
});
const servicesTex = new ServicesBoardTexture();
mountBoard(office.boardMeshes.services, servicesTex.texture, () => servicesTex.render(store.services.items, store.workers), ['services', 'workers']);
const queueTex = new QueueBoardTexture();
mountBoard(office.boardMeshes.queue, queueTex.texture, () => queueTex.render(store.queue, store.workers), ['queue', 'workers']);
// The machine monitor on the west wall.
const machineTex = new MachineTexture();
mountBoard(office.machineScreen, machineTex.texture, () => machineTex.render(store.machine), ['machine']);
// The meeting room: its output as it's written on the back wall, and how it's going on the door.
const meetingBoardTex = new MeetingBoardTexture();
mountBoard(office.meetingBoard, meetingBoardTex.texture, () => meetingBoardTex.render(store.meeting), ['meeting']);
const meetingSignTex = new MeetingSignTexture();
mountBoard(office.meetingSign, meetingSignTex.texture, () => meetingSignTex.render(store.meeting), ['meeting']);

// Pictures people hung on the walls
const gallery = new Gallery();
office.group.add(gallery.group);
store.on('decor', () => gallery.sync(store.decor));

// The whiteboard shows what everyone's drawn on it.
mirrorWhiteboard(office.whiteboard.show, office.whiteboard.fit.width, office.whiteboard.fit.height);

// Confetti for merges, landing on whatever it falls on
const confetti = new Confetti((x, z, y) => groundAt(office.colliders, x, z, y, false));
scene.add(confetti.mesh);

// TV
const tvVideo = document.createElement('video');
tvVideo.muted = true;
tvVideo.playsInline = true;
tvVideo.autoplay = true;
const tvTexture = new THREE.VideoTexture(tvVideo);
tvTexture.colorSpace = THREE.SRGBColorSpace;
const tvIdle = (() => {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 1280, 720);
  grad.addColorStop(0, '#3a0ca3');
  grad.addColorStop(1, '#4cc9f0');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = '900 88px Nunito, ui-rounded, system-ui, sans-serif';
  g.fillText(t('main.officeTv'), 640, 330);
  g.font = '700 44px Nunito, ui-rounded, system-ui, sans-serif';
  g.fillText(t('main.tvIdle'), 640, 420);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();
const tvMat = office.tvScreen.material as THREE.MeshBasicMaterial;
tvMat.color.set('#ffffff');
tvMat.map = tvIdle;
tvMat.toneMapped = false;
// A worker's site from the office's own browser, on the TV while no screen is shared (see tvbrowser.ts), and up close with E.
const tvBrowser = new TvBrowser();
const tvViewer = new TvViewer(office.tvScreen, tvBrowser, (msg) => net.send(msg));
// The boss's monitor upstairs: Minesweeper, from the boss's chair.
// Online blackjack on it too, at a table with everyone else at a PC on any floor (net and sound come up below).
const onlineBlackjack = new OnlineBlackjack(
  (msg) => net.send(msg),
  (kind) => sound.blackjack(kind),
);
const arcade = new Arcade(office.bossScreen, onlineBlackjack);

// ---- The rooftop bar ------------------------------------------------------------------------------
/** Up on the roof: built the first time anyone goes up there. */
let roof: Rooftop | null = null;
function theRoof(): Rooftop {
  if (!roof) {
    roof = buildRooftop(office.night, roofFloors());
    roof.group.visible = false;
    scene.add(roof.group);
    noOutline(roof.group);
  }
  return roof;
}
/** How many floors the roof stands on: every one that's built. */
function roofFloors(): number {
  return Math.max(1, builtFloors().length);
}
/** Floors come and go: the roof goes up or down with them, and the street's that much further down from it. */
function syncRoof() {
  if (!roof) return;
  const floors = roofFloors();
  roof.setFloors(floors);
  if (upTop) sky.setRoof(true, roofDrop(floors));
}
store.on('floors', syncRoof);
/** Where you are now: up on the roof (true), or on a floor of the office. */
let upTop = false;
/** How far into the DJ's set it is, on the office's clock, so everyone up there hears the same bar. */
const djAt = () => djTime(store.officeNow());
/** Drinks from the bar, and how they make the world look (see booze.ts, world/drunk.ts). */
const booze = new Booze();
const drunkVision = new DrunkVision(renderer);

// ---- The casino ------------------------------------------------------------------------------------
/** Down in the basement: built the first time anyone goes down there. The games find their tables here. */
let casino: Casino | null = null;
/** The ashtray in the casino's lounge, and the haze over it while people smoke down there. */
let casinoAshtray: CasinoAshtray | null = null;
function theCasino(): Casino {
  if (!casino) {
    casino = buildCasino();
    casinoAshtray = addCasinoAshtray(casino);
    // The board over the cashier's cage: the building's biggest balances, kept up to date.
    const board = casino.chipBoard;
    board.setRows(chips.top);
    chips.onTop((top) => board.setRows(top));
    // And the house bank's total under it, for everyone.
    board.setBank(chips.bank.total);
    chips.onBank((bank) => board.setBank(bank.total));
    casino.group.visible = false;
    scene.add(casino.group);
    casinoJukebox = addCasinoJukebox(casino);
    casinoJukebox.show(store.jukebox.on, trackTitle(store.jukebox));
    crashScreen = addCrashScreen(casino);
    // And the Crash scoreboard next to it: the most wagered and the most won, all-time.
    const crashBoard = casino.crashBoard;
    crashBoard.setBoard(store.crashBoard);
    store.on('crashBoard', () => crashBoard.setBoard(store.crashBoard));
    // A certain bit of the wall: as the office has it (straight there, for whoever's only just come down).
    const door = casino.secretDoor;
    door.set(store.secretDoor, true);
    store.on('secretDoor', () => door.set(store.secretDoor, performance.now() - doorSeenAt > 500));
    crashDrawnAt = -Infinity;
    plinkoDrawnAt = -Infinity;
    marketDirty = true;
    noOutline(casino.group);
  }
  return casino;
}
/** Where you are now: down in the casino (true). */
let downstairs = false;

// The casino's secret door (see shared/secretdoor.ts): nothing says it's there. Walk straight into it
// for a moment and the office opens it for everyone; it shuts itself.
const doorPush = new DoorPush();
let doorPushedAt = -Infinity;
/** When the door was last on screen (a frame in the casino): once it's been a while, it goes straight to how it is. */
let doorSeenAt = -Infinity;
/** Every frame in the casino: the door's motion, and whether you're pushing it. */
function updateSecretDoor(dt: number) {
  const door = casino!.secretDoor;
  doorSeenAt = performance.now();
  door.update(dt, player.seat ? undefined : player.pos);
  const pushing = player.seat ? 0 : doorPush.update(dt, { x: player.pos.x, z: player.pos.z, facing: player.facing, wishX: player.wish.x, wishZ: player.wish.y });
  if (pushing && !store.secretDoor.open && doorSeenAt - doorPushedAt > 1000) {
    doorPushedAt = doorSeenAt;
    net.send({ t: 'secretDoor.push' });
  }
}
/** The casino lights itself, low and warm, whatever the time of day up above (after the sky's had its say). */
function lightCasino() {
  hemi.intensity = 0.55;
  hemi.color.set('#ffd9a8');
  hemi.groundColor.set('#4a1a2c');
  ambient.intensity = 0.32;
  ambient.color.set('#ffe2c0');
  sun.intensity = 0;
  const fog = scene.fog as THREE.Fog;
  fog.near = 80;
  fog.far = 160;
}

// ---- The bunker -------------------------------------------------------------------------------------
// Under the casino, down the ladder in its secret room (see shared/bunker/index.ts). Not the floor
// look of the same name (world/bunker/): this one's world/drugbunker/.
/** Down in the bunker: built the first time anyone goes down there. */
let drugBunker: DrugBunker | null = null;
function theDrugBunker(): DrugBunker {
  if (!drugBunker) {
    drugBunker = buildDrugBunker(stationMark);
    drugBunker.group.visible = false;
    scene.add(drugBunker.group);
    noOutline(drugBunker.group);
  }
  return drugBunker;
}
/** Where you are now: down in the bunker (true). */
let deep = false;
/** What the bunker's panels ask of the office. */
const bunkerHooks: BunkerHooks = { act: (feature, action, args) => net.send({ t: 'bunker.act', feature, action, ...(args === undefined ? {} : { args }) }) };
/** Fluorescent tubes: cold and flat, whatever the time of day up above (after the sky's had its say). */
function lightBunker() {
  hemi.intensity = 0.7;
  hemi.color.set('#e4eef2');
  hemi.groundColor.set('#3a3d38');
  ambient.intensity = 0.42;
  ambient.color.set('#eef3f0');
  sun.intensity = 0;
  const fog = scene.fog as THREE.Fog;
  fog.near = 80;
  fog.far = 160;
}
/** E at the ladder: down through the hatch from the casino's secret room, or back up it from the bunker. */
function climbHatch() {
  if (trip || climber.active) return;
  const to = deep ? CASINO : downstairs ? BUNKER : null;
  if (!to) return;
  closeAllModals();
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (walkingTo) stopWalking();
  sound.rung(true);
  trip = { floor: to, how: 'hatch', timer: window.setTimeout(tripFailed, 10_000) };
  player.enabled = false;
  player.clearKeys();
  fade(true, true);
  setTimeout(() => net.send({ t: 'floor.go', floor: to }), 170);
}
/** At the foot of the ladder in the bunker, facing into the room (arriving down it, or back after a reload). */
function placeAtBunkerLadder() {
  const L = BUNKER_LADDER;
  player.pos.set(L.foot.x, 0, L.foot.z);
  player.vy = 0;
  player.facing = 0;
  player.camYaw = player.facing - Math.PI;
  player.lookPitch = -0.08;
}
/** Up out of the hatch in the casino's secret room, facing its door. */
function placeAtSecretHatch() {
  const K = SECRET_HATCH;
  player.pos.set(K.x + 0.35, 0, K.z - K.size / 2 - 0.55);
  player.vy = 0;
  player.facing = Math.PI;
  player.camYaw = player.facing - Math.PI;
  player.lookPitch = -0.08;
}

// ---- The lobby ----------------------------------------------------------------------------------
// At street level under the bottom floor (see shared/lobby.ts): its elevator rides up to every floor,
// and every elevator has it as a stop. It's the bottom floor's: walking in from another floor's
// street takes you over to that one, so everyone in the lobby is in the same one.
/** Where you'll be standing in the lobby when you get there: in its car, or where you walked in (`walked`). */
let lobbyAt: { x: number; y: number; z: number; rotY: number; walked?: boolean } | null = null;
/** Down in the lobby now. */
function inTheLobby(): boolean {
  return !upTop && !downstairs && !deep && !!store.floor && player.pos.y < -SLAB - 1 && inLobby(player.pos.x, player.pos.z);
}
/** The lobby as a stop on the elevator's panel, or none before there's a floor. */
function lobbyStop(): LobbyStop | null {
  const floor = lobbyFloor(store.floors);
  return floor ? { here: inTheLobby(), people: peopleInLobby(store.peers.values(), floor), go: rideToLobby } : null;
}
function placeInLobby() {
  if (player.seat) standUp();
  const at = lobbyAt ?? { ...lobbyCarSpot(), y: STREET_Y, rotY: 0 };
  player.pos.set(at.x, at.y, at.z);
  player.vy = 0;
  player.facing = at.rotY;
  player.camYaw = player.facing - Math.PI;
  player.lookPitch = -0.08;
}
/** Off whatever you were doing, for a ride. */
function leaveForTrip() {
  closeAllModals();
  if (hanger.active) hanger.cancel();
  if (climber.active) climber.abort();
  if (golf.active) golf.stop();
  if (darter.active) darter.stop();
  if (cueist.active) cueist.stop();
  if (walkingTo && !trip) stopWalking();
  player.enabled = false;
  player.clearKeys();
}
/** Between the lobby and the floor it's under, the same floor: the doors shut, the lights dip, and you step out of the other elevator. */
function hop(from: Elevator, to: Elevator, place: () => void) {
  const floor = store.floor;
  if (trip || !floor) return;
  leaveForTrip();
  const timer = window.setTimeout(tripFailed, 10_000);
  trip = { floor, how: 'lobby', timer };
  from.setOpen(false);
  setTimeout(() => {
    fade(true);
    setTimeout(() => {
      place();
      fade(false);
      setTimeout(() => {
        clearTimeout(timer);
        trip = null;
        to.setOpen(true);
        sound.ding('done');
        player.enabled = !modalOpen();
      }, 450);
    }, 320);
  }, 650);
}
/** The elevator down to the lobby, from wherever you are: the floor it's under, or another (the roof, the casino). */
function rideToLobby() {
  const floor = lobbyFloor(store.floors);
  if (!floor || trip || inTheLobby()) return;
  lobbyAt = { ...lobbyCarSpot(), y: STREET_Y, rotY: 0 };
  if (store.floor === floor && !upTop && !downstairs && !deep) return hop(office.elevator, lobby.elevator, placeInLobby);
  leaveForTrip();
  trip = { floor, how: 'lobby', timer: window.setTimeout(tripFailed, 10_000) };
  const at = lobbyAt;
  lift().setOpen(false);
  setTimeout(() => {
    fade(true);
    setTimeout(() => net.send({ t: 'floor.go', floor, at }), 320);
  }, 650);
}
/** Down on another floor's street, in through the lobby's door: over to the bottom floor's lobby, in the same spot. */
function walkIntoLobby() {
  const floor = lobbyFloor(store.floors);
  if (!floor || trip || store.floor === floor || upTop || downstairs || deep) return;
  lobbyAt = { x: player.pos.x, y: STREET_Y + (player.pos.y - player.street), z: player.pos.z, rotY: player.facing, walked: true };
  const at = lobbyAt;
  trip = { floor, how: 'lobby', timer: window.setTimeout(tripFailed, 10_000) };
  player.enabled = false;
  player.clearKeys();
  fade(true, true);
  setTimeout(() => net.send({ t: 'floor.go', floor, at }), 170);
}
/** There, after a ride down (the doors open) or walking in. */
function arriveInLobby() {
  const walked = !!lobbyAt?.walked;
  placeInLobby();
  lobbyAt = null;
  // Upstairs, the floor's own elevator stands open as it does after any ride.
  office.elevator.setOpen(true);
  if (walked) {
    player.enabled = !modalOpen();
    return;
  }
  setTimeout(() => {
    lobby.elevator.setOpen(true);
    sound.ding('done');
    player.enabled = !modalOpen();
  }, 450);
}
/** The directory on the lobby's wall lists the building as it is. */
const paintDirectory = () => lobby.setDirectory(directory(builtFloors(), { roof: roofName(), lobby: t('lobby.name'), casino: casinoName() }));

// ---- Networking & state -------------------------------------------------------------------------
const net = new Net(() => store.profile);
const voice = new Voice(net);

const me = new Person(store.profile.name, store.profile.color, store.profile.look);
me.showLabel(false);
scene.add(me.root);
noOutline(me.root);
const settings = loadSettings();
const player = new PlayerController(camera, canvas, office.colliders);
// Everyone arrives by elevator (the welcome says exactly where).
placeInCar();
player.view = settings.view;
const hands = new Hands(store.profile.color, me.skinColor);
const caffeine = new Caffeine();
/** No shaking the view for the coffee jitters when the system asks for less motion. */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
// Smoke from anyone on a smoke break: a joint's is thicker.
const smoke = new Smoke();
scene.add(smoke.group);
const puff = (kind: 'wisp' | 'exhale', at: THREE.Vector3, dir: THREE.Vector3, what: Smokable) =>
  kind === 'wisp' ? smoke.wisp(at, what === 'joint') : smoke.exhale(at, dir, what === 'joint');
const camLocal = new THREE.Vector3();
// In first person yours comes off the cigarette (or joint) in your hand and out in front of the camera.
me.onSmoke = (kind, at, dir, what) => {
  if (player.view !== 'first') return puff(kind, at, dir, what);
  if (kind === 'wisp') return smoke.wisp(camera.localToWorld(hands.cigTip(camLocal)), what === 'joint');
  smoke.exhale(camera.localToWorld(camLocal.set(0, -0.14, -0.3)), camera.getWorldDirection(camLocal).setY(0.1).normalize(), what === 'joint');
};
const sound = new OfficeSound();
sound.setVolume(settings.volume, settings.muted);
// The jump & run down on the street east of the building (#140).
const aquarium = new Aquarium({ net, sound, group: office.group, colliders: office.colliders });
const jumpRun = new JumpRunGame({ net, player, ground: office.look.ground, colliders: office.colliders, sound, me: () => store.profile.name });
// The floor's dog. It goes quiet once someone has the terminal of the worker it's barking at open.
const dog = new Dog(sound, (id) => (store.workers.get(id)?.viewers.length ?? 0) > 0);
scene.add(dog.root);
noOutline(dog.root);
store.on('dog', () => dog.sync(store.dog, store.dogStart));
// And the floor's cat.
const cat = new Cat(sound);
scene.add(cat.root);
noOutline(cat.root);
store.on('cat', () => cat.sync(store.cat, store.catStart));
// The floor's other look, the bunker (world/bunker): the same floor dressed up underground, for everyone on it.
const bunker = createBunker(office, { scene, camera, lights: { sun, hemi, ambient }, sky, sound });
noOutline(bunker.group);
store.on('style', () => {
  // Golf off the balcony and putting in the bunker are played at the same tee: put the club back first.
  if (golf.active && bunker.on !== (store.style === 'bunker')) golf.stop();
  bunker.set(store.style === 'bunker');
});
sound.setMusicVolume(settings.music, settings.musicMuted);
sound.onMusicError = (text) => toast(text, 'warn');
// The jukebox on your floor: everyone there hears it from the same bar, and its lights say what's on.
// Down in the casino it's the casino's own, by the lounge (built with the casino).
let casinoJukebox: JukeboxView | null = null;
store.on('jukebox', () => {
  const j = store.jukebox;
  sound.setJukeboxAt(jukeboxAt(store.floor === CASINO));
  sound.setJukebox(j.on ? { track: j.track, url: j.url, startedAt: j.startedAt, since: j.since } : null);
  office.jukebox.show(j.on, trackTitle(j));
  casinoJukebox?.show(j.on, trackTitle(j));
});
// The arcade cabinet next to it: BLOCKFALL up close, and on its screen for everyone else on the floor.
const cabinet = new Cabinet(office.cabinet.screen, net, { openTerminal: (id) => openWorkerTerminal(id), sound: (kind, lines) => sound.arcade(kind, lines) });
// The Snake machine between the TV and the jukebox: Snake up close, and on its screen for everyone else on the floor.
const snakeMachine = new SnakeMachine(office.snakeCabinet.screen, net, { sound: (kind) => sound.snake(kind) });
const notifier = new DesktopNotifier(() => settings.notify, (id) => openWorkerTerminal(id));

// ---- Golf off the balcony --------------------------------------------------------------------------
// Everyone's balls, in the air or lying where they stopped.
const balls = new GolfBalls();
scene.add(balls.group);
/** Your closest shot to the pin so far (meters) and how many you've holed in one, kept in this browser. */
const GOLF_KEY = 'agent-office.golf';
function golfRecord(): { best: number | null; holes: number } {
  try {
    const r = JSON.parse(localStorage.getItem(GOLF_KEY) ?? '{}') as { best?: unknown; holes?: unknown };
    return { best: typeof r.best === 'number' ? r.best : null, holes: typeof r.holes === 'number' ? r.holes : 0 };
  } catch {
    return { best: null, holes: 0 };
  }
}
function saveGolfRecord(r: { best: number | null; holes: number }) {
  try {
    localStorage.setItem(GOLF_KEY, JSON.stringify(r));
  } catch {
    // private window: it's only for this visit then
  }
}
/** Until when (performance.now()) the tee has no ball on it: someone just hit it, and is teeing up the next. */
let teeEmptyUntil = 0;
/** A shot off the tee on this floor, by you or someone else: where it goes is worked out the same way everywhere. */
function shotHere(shot: Shot): Flight {
  return fly(shot, player.street, office.stack.state.index);
}
const golf = new Golfer(player, me, camera, {
  holding: (on) => net.send({ t: 'act', golf: on }),
  hit: (shot) => {
    net.send({ t: 'golf', ...shot });
    balls.launch(shotHere(shot), store.profile.name, true);
    sound.golf('hit');
  },
  ball: () => balls.mine,
  street: () => player.street,
  done: () => {
    // Not '': that reads as "no hint shown", and the golf hint would stay up.
    hintKey = 'stale';
  },
  putter: () => (bunker.on ? putter : null),
});
balls.onHit = (hit: Hit, mine: boolean) => {
  // Your own ball's heard wherever it lands (the camera's following it); anyone else's from where it is.
  const at = mine ? undefined : hit.at;
  if (hit.kind === 'cup') sound.golf('cup', at);
  else if (hit.kind === 'bounce') sound.golf(hit.lie === 'sand' || hit.lie === 'rough' ? 'thud' : 'bounce', at, hit.speed);
  else sound.golf(hit.kind, at, hit.speed);
};
balls.onRest = (f: Flight, who: string, mine: boolean) => {
  if (f.holed) {
    confetti.burst(GOLF_HOLE.x, player.street + 1.2, GOLF_HOLE.z, 260, 1.4);
    sound.golf('cheer');
  }
  if (!mine) {
    if (f.holed) toast(t('notices.golfHoleInOneBy', { who }));
    return;
  }
  golf.landed(f);
  // Chips: a hole in one, or one close to the pin, pays (the office checks it was your shot).
  net.send({ t: 'golf.landed', holed: f.holed, fromPin: Number.isFinite(f.fromPin) ? f.fromPin : -1 });
  const rec = golfRecord();
  if (f.holed) {
    rec.holes++;
    toast(rec.holes === 1 ? t('notices.golfHoleInOne') : t('notices.golfHoleInOneAgain', { n: rec.holes }));
  } else if (Number.isFinite(f.fromPin) && (rec.best === null || f.fromPin < rec.best)) {
    if (rec.best !== null) toast(t('notices.golfBest', { distance: pinText(f.fromPin) }));
    rec.best = f.fromPin;
  } else return;
  saveGolfRecord(rec);
};

/** Who's at the tee on this floor already, if anyone. */
function teeTaken(): string | null {
  for (const p of store.peers.values()) if (p.id !== store.you && p.golfing && store.onMyFloor(p)) return p.name;
  return null;
}

/** E at the tee: take a club out and step up to the ball. */
function teeOff() {
  if (golf.active || trip || climber.active) return;
  const other = teeTaken();
  if (other) return toast(t('notices.golfTeeBusy', { name: other }), 'warn');
  if (carrying) return toast(t('notices.handsFullCard', { issue: carrying.issue }), 'warn');
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (walkingTo) stopWalking();
  if (smokeBreakUntil) setSmoking(false);
  golf.start();
}

/** Someone else on the floor hit one: their swing, then their ball, off the same tee (or their putt, in the bunker, from where their ball lies). */
function theirShot(id: string, shot: Shot, from?: [number, number]) {
  const p = store.peers.get(id);
  if (!p || !store.onMyFloor(p) || upTop) return;
  remotes.get(id)?.person.golfSwing(bunker.on ? shot.power * 0.35 : shot.power);
  const floor = store.floor;
  setTimeout(() => {
    if (store.floor !== floor || upTop) return;
    if (bunker.on) return putts.launch(putt({ yaw: shot.yaw, power: shot.power, from: from ? { x: from[0], z: from[1] } : PUTT_TEE }), p.name, false, id);
    balls.launch(shotHere(shot), p.name, false);
    teeEmptyUntil = performance.now() + 1800;
    sound.golf('hit', TEE_BALL);
  }, (BACKSWING_TIME + IMPACT) * 1000);
}
// ---- Mini golf in the bunker -----------------------------------------------------------------------
// On a bunker floor the balcony's a smokers' room (world/bunker/balcony.ts), and E at the tee putts on
// its mini golf hole instead (the Golfer hands over to the Putter, see minigolf.ts). Everyone's balls
// roll in the bunker's group, so they show only with it.
const putts = new PuttBalls();
bunker.group.add(putts.group);
const putter = new Putter(player, me, camera, {
  holding: (on) => net.send({ t: 'act', golf: on }),
  hit: (p) => {
    net.send({ t: 'golf', yaw: p.yaw, loft: 0, power: p.power, from: [p.from.x, p.from.z] });
    putts.launch(putt(p), store.profile.name, true);
    sound.golf('hit');
  },
  ball: () => putts.mine,
  done: () => {
    hintKey = 'stale';
  },
});
putts.onHit = (hit, mine) => sound.golf(hit.kind === 'cup' ? 'cup' : 'rail', mine ? undefined : hit.at, hit.speed);
putts.onRest = (roll, who, mine) => {
  // A hole in one: a putt from the tee that drops.
  const ace = roll.holed && Math.hypot(roll.putt.from.x - PUTT_TEE.x, roll.putt.from.z - PUTT_TEE.z) < 0.01;
  if (ace) {
    confetti.burst(CUP.x, 0.9, CUP.z, 140, 0.7);
    sound.golf('cheer');
  }
  if (!mine) {
    if (ace) toast(t('notices.golfHoleInOneBy', { who }));
    return;
  }
  putter.landed(roll);
  // Chips, as off the balcony: a hole in one pays golfHole, holing out in two golfClose.
  const strokes = putter.card.strokes;
  net.send({ t: 'golf.landed', holed: ace, fromPin: roll.holed && strokes === 2 ? 0 : -1 });
  if (ace) toast(t('notices.golfHoleInOne'));
};
// ---- Darts ------------------------------------------------------------------------------------------
// The darts in the board, as the office says they were thrown, for everyone on the floor.
const boardDarts = new BoardDarts(office.dartboard);
const darter = new Darter(player, me, camera, canvas, office.dartboard, boardDarts, () => pointer, () => reduceMotion.matches, {
  join: () => net.send({ t: 'darts.join', key: dartsKey() }),
  away: () => net.send({ t: 'darts.away' }),
  leave: () => net.send({ t: 'darts.leave' }),
  skip: () => net.send({ t: 'darts.skip' }),
  throw: (x, y) => net.send({ t: 'darts.throw', x, y }),
  options: (o) => net.send({ t: 'darts.options', ...o }),
  start: () => net.send({ t: 'darts.start' }),
  reset: () => net.send({ t: 'darts.reset' }),
  full: () => toast(t('notices.dartsFull'), 'warn'),
  done: () => {
    // Not '': that reads as "no hint shown", and the darts hint would stay up.
    hintKey = 'stale';
  },
});
/** The floor's darts as the office said last time, to see what changed; and whether the next is all new (you just arrived, or came back). */
let dartsBefore: DartsState | null = null;
let dartsFresh = true;
store.on('darts', () => {
  const news = boardDarts.follow(dartsBefore, store.darts, dartsFresh);
  dartsBefore = store.darts;
  dartsFresh = false;
  // Their arm goes as their dart does.
  for (const { by } of news.thrown) if (by.peer) remotes.get(by.peer)?.person.reach();
  darter.sync(store.darts);
  office.dartboard.chalk(store.darts, darter.shownTurn());
});
// A dart landed or they came out: the panel and the chalkboards show what's in the board.
boardDarts.onChange = () => {
  darter.sync(store.darts);
  office.dartboard.chalk(store.darts, darter.shownTurn());
};
boardDarts.onLand = (dart, by, at, end) => {
  sound.darts(dart.label === 'MISS' ? 'wall' : 'thunk', at);
  if (end?.bust) sound.darts('bust', at);
  if (!end?.won) return;
  const front = office.dartboard.toWorld(0, 0, 0.5);
  confetti.burst(front.x, front.y, front.z, 220, 0.9);
  sound.darts('cheer', at);
  toast(by.peer === store.you ? t('notices.dartsYouWon') : t('notices.dartsWon', { name: by.name }));
};

/** E at the oche: step up to the dartboard, if there's room (or a place kept for you, while you were away). */
function stepUpToDarts() {
  if (darter.active || golf.active || trip || climber.active) return;
  const d = store.darts;
  if (d.lobby.length >= MAX_PLAYERS && d.lobby.every((s) => s.peer && s.peer !== store.you)) return toast(t('notices.dartsFull'), 'warn');
  if (carrying) return toast(t('notices.handsFullCard', { issue: carrying.issue }), 'warn');
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (walkingTo) stopWalking();
  if (smokeBreakUntil) setSmoking(false);
  darter.start(store.darts, store.you);
}

// ---- Poker ------------------------------------------------------------------------------------------
// The casino's poker table: the panel while you sit at it (see poker.ts), and the cards and chips on
// its felt for everyone down there (see world/pokercards.ts).
let pokerFelt: PokerFelt | null = null;
const pokerer = new PokerPlayer(
  player,
  {
    sit: (seat, buyIn) => net.send({ t: 'poker.sit', seat, ...(buyIn ? { buyIn } : {}) }),
    away: () => net.send({ t: 'poker.away' }),
    leave: () => net.send({ t: 'poker.leave' }),
    act: (a) => net.send({ t: 'poker.act', ...a }),
    topUp: (amount) => net.send({ t: 'poker.topup', amount }),
    bot: (add) => net.send({ t: 'poker.bot', add }),
    sitIn: (seat) => {
      const chair = SEATING_BY_ID.get(`poker-${seat + 1}`);
      const place = chair && seatPlace(chair, 0);
      if (!place || [...store.peers.values()].some((p) => p.id !== store.you && p.seat === place.key && store.onMyFloor(p))) return;
      player.sit(place);
      me.sit(place.hips);
      net.send({ t: 'sit', seat: place.key });
    },
    standUp: () => player.seat && standUp(),
  },
  () => chips.balance,
);
store.on('poker', () => {
  pokerer.sync(store.poker);
  pokerFelt?.render(store.poker);
});
chips.onChange(() => pokerer.sync(store.poker));
/** The poker table's chair you're sitting in (its seat at the table), or -1. */
function pokerChair(): number {
  const at = downstairs ? casinoSpotOf(player.seat?.key) : undefined;
  return at?.game === 'poker' ? at.spot : -1;
}

// ---- Pool -------------------------------------------------------------------------------------------
// The balls on the table, as the office says they rolled, for everyone on the floor.
const poolBalls = new PoolBalls(office.poolTable);
scene.add(poolBalls.group);
const cueist = new Cueist(player, camera, canvas, office.poolTable, poolBalls, () => pointer, () => reduceMotion.matches, {
  join: (key) => net.send({ t: 'pool.join', key }),
  leave: () => net.send({ t: 'pool.leave' }),
  away: () => net.send({ t: 'pool.away' }),
  skip: () => net.send({ t: 'pool.skip' }),
  shoot: (s) => net.send({ t: 'pool.shoot', angle: s.angle, power: s.power, top: s.top, side: s.side }),
  place: (x, y) => net.send({ t: 'pool.place', x, y }),
  team: (team) => net.send({ t: 'pool.team', team }),
  start: () => net.send({ t: 'pool.start' }),
  reset: () => net.send({ t: 'pool.reset' }),
  full: () => toast(t('notices.poolFull'), 'warn'),
  done: () => {
    hintKey = 'stale';
  },
});
/** Whether the table's next news is all new (you just arrived, or came back): nothing to roll out. */
let poolFresh = true;
store.on('pool', () => {
  const shot = store.poolShot;
  const g = shot && (poolBalls.shown.game ?? store.pool.game);
  poolBalls.follow(store.pool, shot, poolFresh, g ? seatColor(g.players, shot.player) : undefined);
  poolFresh = false;
  cueist.sync(store.pool, shot);
  cueist.render();
});
poolBalls.onStrike = (pb, at) => {
  sound.pool('cue', at, pb.shot.power);
  remotes.get(pb.player)?.person.reach();
};
poolBalls.onEvent = (e, at) => sound.pool(e.type === 'hit' ? 'click' : e.type, at, e.v);
// A shot's stopped rolling: now the scoreboard says what it did, and a win is cheered.
poolBalls.onSettle = () => {
  cueist.render();
  poolWon(poolBalls.shown);
};
/** The game's just been won: confetti over the table, a fanfare, and a toast for the floor. */
function poolWon(after: PoolState) {
  const g = after.game;
  if (!g || !g.over || g.winner === null) return;
  const mid = office.poolTable.toWorld(0, 0, 1.2);
  confetti.burst(mid.x, mid.y, mid.z, 220, 0.9);
  sound.pool('cheer', mid);
  const mine = g.players.some((p) => p.id === store.you && p.team === g.winner);
  toast(mine ? t('notices.poolYouWon') : t('notices.poolWon', { name: sideName(g.players, g.winner) }));
}

/**
 * Someone else's shot: the cue in their colour at the cue ball, pointing from where they stand (they
 * walk round behind it as they aim). Your own is drawn as you aim (see Cueist).
 */
function showTheirCue() {
  if (poolBalls.busy) return;
  const g = poolBalls.shown.game;
  const up = g && !g.over ? g.players[g.up] : undefined;
  if (!g || !up || up.id === store.you) return;
  const them = remotes.get(up.id)?.person.root.position;
  const cue = poolBalls.positions.find((b) => b.n === 0);
  const at = them && office.poolTable.toTable(them);
  if (!cue || !at || Math.hypot(at.x, at.y) > 2.6) return poolBalls.hideCue();
  poolBalls.aimCue(cue, Math.atan2(cue.y - at.y, cue.x - at.x), 0.06, seatColor(g.players, up.id));
}

/** E at the pool table: step up to it, if there's room (or a seat that's away might be yours: the office knows). */
function stepUpToPool() {
  if (cueist.active || darter.active || golf.active || trip || climber.active) return;
  const d = store.pool;
  if (d.lobby.length >= POOL_PLAYERS && !d.lobby.some((s) => s.id === store.you || s.away)) return toast(t('notices.poolFull'), 'warn');
  if (carrying) return toast(t('notices.handsFullCard', { issue: carrying.issue }), 'warn');
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (walkingTo) stopWalking();
  if (smokeBreakUntil) setSmoking(false);
  cueist.start(store.pool, store.you);
}

// ---- Blackjack --------------------------------------------------------------------------------------
// The casino's table: sit on one of its stools and you're at it (see blackjack.ts). The cards and the
// stakes on the felt are for everyone down there.
const blackjack = new BlackjackPlayer(player, camera, canvas, {
  bet: (amount) => net.send({ t: 'blackjack.bet', amount }),
  deal: () => net.send({ t: 'blackjack.deal' }),
  act: (action) => net.send({ t: 'blackjack.act', action }),
  insure: (take) => net.send({ t: 'blackjack.insure', take }),
  skip: () => net.send({ t: 'blackjack.skip' }),
  leave: () => net.send({ t: 'blackjack.leave' }),
  getUp: () => player.seat && standUp(),
});
blackjack.onCard = (at, flip) => sound.blackjack(flip ? 'flip' : 'card', at);
/** Whether the next news of the table is all new (you just came down): what's on the felt is just there, not dealt. */
let blackjackFresh = true;
store.on('blackjack', () => {
  const before = store.blackjack.round;
  blackjack.sync(store.blackjack, store.you, chips.balance, blackjackFresh);
  blackjackFresh = false;
  const mine = before?.phase === 'done' ? before.players.find((p) => store.blackjack.seats.some((s) => s.id === p.id && s.peer === store.you)) : undefined;
  if (mine && mine !== blackjackWon && (mine.paid ?? 0) > mine.hands.reduce((a, h) => a + h.bet, 0) + (mine.insurance ?? 0)) sound.blackjack('win');
  blackjackWon = mine;
});
let blackjackWon: unknown;
chips.onChange(() => blackjack.setBalance(chips.balance));
/** Every frame: at the blackjack table while you sit on one of its stools down in the casino, and not otherwise. */
function blackjackSeat() {
  if (casino) blackjack.attach(casino.blackjack);
  const at = downstairs ? casinoSpotOf(player.seat?.key) : undefined;
  if (at?.game === 'blackjack') blackjack.sit(at.spot);
  else if (blackjack.active) blackjack.stop();
}
// ---- Roulette ---------------------------------------------------------------------------------------
// The casino's roulette table, for everyone down there: the wheel, the ball the office sends round it,
// everyone's chips on the felt. Sitting on one of its stools puts you at the table (see roulette.ts).
let rouletteWheel: RouletteWheelView | null = null;
/** The table brought to life, once the casino's been built. */
function theRouletteWheel(): RouletteWheelView | null {
  if (!casino) return null;
  if (!rouletteWheel) {
    const w = (rouletteWheel = new RouletteWheelView(casino.roulette));
    w.onSpin = (seconds) => sound.roulette('spin', w.where, seconds);
    w.onDrop = () => {
      sound.roulette('drop', w.where);
      // Your win, as the ball drops: a fanfare and a little confetti over the table.
      const me = store.roulette.seats.find((x) => x.peer === store.you);
      if (me && store.roulette.wins.some((x) => x.seat === me.id && x.paid > 0)) {
        sound.roulette('win', w.where);
        confetti.burst(w.where.x + 1, w.where.y + 0.8, w.where.z, 90, 0.6);
      }
      roulettePlayer.sync(store.roulette, store.rouletteAt);
    };
    w.follow(store.roulette, store.rouletteAt);
  }
  return rouletteWheel;
}
const roulettePlayer = new RoulettePlayer(player, camera, () => casino?.roulette ?? null, theRouletteWheel, () => reduceMotion.matches, {
  join: () => net.send({ t: 'roulette.join' }),
  away: () => net.send({ t: 'roulette.away' }),
  leave: () => net.send({ t: 'roulette.leave' }),
  bet: (spot, amount) => net.send({ t: 'roulette.bet', spot, amount }),
  unbet: (spot) => net.send({ t: 'roulette.unbet', ...(spot ? { spot } : {}) }),
  full: () => toast(t('notices.rouletteFull'), 'warn'),
  balance: () => chips.balance,
  done: () => {
    // Leave (or no room at the table) gets you up off the stool too.
    if (atRoulette() !== null) standUp();
    hintKey = 'stale';
  },
});
/** The window looking down into the wheel while the ball goes round, for anyone at the table or by it. */
const wheelWindow = new WheelWindow(renderer, scene, camera, theRouletteWheel, () => casino?.roulette ?? null, () => reduceMotion.matches);
/** Standing by the roulette table (not at it), close enough to watch the wheel. */
function byRoulette(): boolean {
  if (!downstairs || !casino || player.seat) return false;
  const { toTable, table } = casino.roulette;
  const at = toTable(player.pos);
  return Math.abs(at.x) < table.size.length / 2 + 1.2 && Math.abs(at.y) < table.size.width / 2 + 1.2;
}
/** Which of the roulette table's stools you're sitting on (0-based), or null. */
function atRoulette(): number | null {
  const seat = player.seat && SEATING_BY_ID.get(player.seat.seatId);
  return downstairs && seat?.play === 'roulette' ? (seat.spot ?? 0) : null;
}
/** Sitting at the roulette table (or E while you are): your place at it. E again does nothing more. */
function playRoulette() {
  const stool = atRoulette();
  if (stool === null || roulettePlayer.active) return;
  roulettePlayer.start(store.roulette, store.rouletteAt, store.you, stool);
}
/** How many chips were on the layout, to hear them go down. */
let rouletteBets = 0;
store.on('roulette', () => {
  const r = store.roulette;
  theRouletteWheel()?.follow(r, store.rouletteAt);
  roulettePlayer.sync(r, store.rouletteAt);
  const down = r.bets.reduce((n, b) => n + b.amount, 0);
  if (down > rouletteBets && rouletteWheel && downstairs) sound.roulette('chip', rouletteWheel.where);
  rouletteBets = down;
});

// ---- Crash ------------------------------------------------------------------------------------------
// The big screen on the casino's west wall, for everyone down there: the round's countdown, the curve
// climbing, who cashed out where, and the crash (see world/crashscreen.ts). E at it opens the panel to
// bet and cash out (see ui/crash.ts). The office runs the rounds and pays; this follows what it says.
let crashScreen: CrashScreen | null = null;
/** When the screen was last drawn (performance.now()), to draw it only as often as it changes. */
let crashDrawnAt = -Infinity;
const crashPanel = new CrashPanel({
  bet: (amount, auto) => net.send({ t: 'crash.bet', amount, ...(auto ? { auto } : {}) }),
  autoBet: (auto) => net.send({ t: 'crash.autobet', auto }),
  auto: () => store.crashAuto,
  cancel: () => net.send({ t: 'crash.cancel' }),
  cashOut: () => net.send({ t: 'crash.cashout' }),
  opened: () => net.send({ t: 'crash.look' }),
  closed: () => (hintKey = 'stale'),
  balance: () => chips.balance,
  state: () => ({ s: store.crash, since: performance.now() - store.crashAt, you: store.you }),
});
/** The round as last heard, to hear it take off, crash, and your cash-out. */
let crashWas = { round: -1, phase: '', players: 0, out: false };
store.on('crash', () => {
  const c = store.crash;
  const me = myCrashBet(c, store.you);
  const at = crashScreen?.where;
  if (downstairs && at && crashWas.round >= 0) {
    if (c.round === crashWas.round && c.players.length > crashWas.players && c.phase !== 'crashed') sound.crash('bet', at);
    if (c.phase !== crashWas.phase && c.phase === 'running') sound.crash('start', at);
    if (c.phase !== crashWas.phase && c.phase === 'crashed') sound.crash('crash', at);
    if (me?.out !== undefined && !crashWas.out) sound.crash('cashout');
  }
  crashWas = { round: c.round, phase: c.phase, players: c.players.length, out: me?.out !== undefined };
  crashDrawnAt = -Infinity;
});
const crashView = new THREE.Frustum();
const crashViewMatrix = new THREE.Matrix4();
/**
 * Keeps the wall screen (and the panel, while it's open) up to date: every frame while the curve
 * climbs, a few times a second otherwise, and not at all while it's out of view (the game runs
 * nonstop, so that's most of the time: it's drawn again the moment it comes into view).
 */
function updateCrash(now: number) {
  if (!downstairs) {
    if (crashPanel.open) crashPanel.close();
    return;
  }
  const c = store.crash;
  const every = c.phase === 'running' ? 0 : c.phase === 'betting' ? 100 : 1000;
  if (crashScreen && now - crashDrawnAt >= every) {
    crashView.setFromProjectionMatrix(crashViewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!crashView.intersectsObject(crashScreen.mesh)) {
      crashPanel.update();
      return;
    }
    crashDrawnAt = now;
    crashScreen.draw(c, now - store.crashAt, store.you);
  }
  crashPanel.update();
}

// ---- Plinko -----------------------------------------------------------------------------------------
// The machine in the middle of the casino's hall, for everyone down there: its big screen shows the
// board and every ball falling through it (see world/plinkoboard.ts). E at it opens the panel to drop
// your own (see ui/plinko.ts). The office picks each ball's path and pays when it lands; this only
// animates the path it sent, from when it was dropped, so everyone sees the same ball in the same place.
const plinkoPanel = new PlinkoPanel({
  drop: (d) => net.send({ t: 'plinko.drop', bet: d.bet, rows: d.rows, risk: d.risk }),
  closed: () => (hintKey = 'stale'),
  balance: () => chips.balance,
  you: () => store.you,
  balls: () => store.plinkoBalls,
});
/** How many pegs each ball's been heard hitting (rows + 1 once it's landed), by its id. */
const plinkoHeard = new Map<number, number>();
/** When the last peg tick was played, to keep a shower of balls from turning into noise. */
let plinkoTickAt = 0;
/** When the machine's screen was last drawn (performance.now()); -Infinity: draw it again. */
let plinkoDrawnAt = -Infinity;
store.on('plinko', () => {
  const b = store.plinkoBalls[store.plinkoBalls.length - 1];
  if (downstairs && casino && b && b.ball.age === 0) sound.plinko('drop', b.ball.peer === store.you ? {} : { at: casino.plinko.where });
  plinkoDrawnAt = -Infinity;
});
const plinkoView = new THREE.Frustum();
const plinkoViewMatrix = new THREE.Matrix4();
/** The board the machine shows: the one the newest ball's on, else the last that landed, else 16 rows at medium risk. */
function plinkoShown(): { rows: number; risk: PlinkoRisk } {
  const b = store.plinkoBalls[store.plinkoBalls.length - 1]?.ball ?? store.plinkoRecent[0];
  return b ? { rows: b.rows, risk: b.risk } : { rows: 16, risk: 'medium' };
}
/**
 * Every frame in the casino: hears the balls hit their pegs and land (yours right by you, everyone
 * else's from the machine), puts landed ones in the strip and clears them away, and draws the
 * machine's screen (every frame while balls fall and it's in view) and the panel.
 */
function updatePlinko(now: number) {
  if (!downstairs || !casino) {
    if (plinkoPanel.open) plinkoPanel.close();
    return;
  }
  const where = casino.plinko.where;
  const balls = store.plinkoBalls;
  for (const { ball, start } of balls) {
    const ms = now - start;
    const landed = ms >= plinkoFallMs(ball.rows);
    const hits = landed ? ball.rows + 1 : pegsHit(ball.rows, ms);
    const heard = plinkoHeard.get(ball.id);
    plinkoHeard.set(ball.id, hits);
    // One that was already falling when you came down is only heard from where it is now.
    if (heard === undefined || hits <= heard) continue;
    const yours = ball.peer === store.you;
    if (landed) {
      store.plinkoRecent = [{ name: ball.name, color: ball.color, bet: ball.bet, rows: ball.rows, risk: ball.risk, m: ball.m, won: ball.won }, ...store.plinkoRecent].slice(0, PLINKO_RECENT);
      if (yours) plinkoPanel.landed(ball);
      sound.plinko('land', { m: ball.m, ...(yours ? {} : { at: where }) });
      plinkoDrawnAt = -Infinity;
    } else if (now - plinkoTickAt > 40 && (yours || balls.length < 8)) {
      plinkoTickAt = now;
      sound.plinko('peg', { depth: hits / ball.rows, ...(yours ? {} : { at: where }) });
    }
  }
  // Gone once they've sat in their slot a moment.
  const gone = balls.filter((b) => now - b.start > plinkoFallMs(b.ball.rows) + LINGER_MS);
  if (gone.length) {
    store.plinkoBalls = balls.filter((b) => !gone.includes(b));
    for (const b of gone) plinkoHeard.delete(b.ball.id);
    plinkoDrawnAt = -Infinity;
  }
  const busy = store.plinkoBalls.length > 0;
  if (now - plinkoDrawnAt >= (busy ? 0 : 1e9)) {
    plinkoView.setFromProjectionMatrix(plinkoViewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (plinkoView.intersectsObject(casino.plinko.screen)) {
      plinkoDrawnAt = now;
      const shown = plinkoShown();
      drawPlinkoScreen(casino.plinko.canvas, {
        ...shown,
        balls: store.plinkoBalls.filter((b) => b.ball.rows === shown.rows && b.ball.risk === shown.risk),
        now,
        you: store.you,
        recent: store.plinkoRecent,
      });
      casino.plinko.texture.needsUpdate = true;
    }
  }
  plinkoPanel.update(now);
}

// ---- The trading desk ---------------------------------------------------------------------------------
// The desk by the casino's east wall, for everyone down there: its big screen shows the stock's chart,
// the price, who's long and short and the latest closes (see world/marketscreen.ts). E at it opens
// the panel to trade (see ui/market.ts). The office moves the price and settles every position; this
// only shows what it says.
const marketPanel = new MarketPanel({
  open: (o) => net.send({ t: 'market.open', ...o }),
  close: (id) => net.send({ t: 'market.close', id }),
  closed: () => (hintKey = 'stale'),
  balance: () => chips.balance,
  market: () => store.market,
  mine: () => store.marketMine,
  lastClosed: () => store.marketClosed,
});
/** Whether the wall screen needs drawing again (a tick, a trade): it's drawn at most once a tick, and only while in view. */
let marketDirty = true;
store.on('market', () => {
  marketDirty = true;
  marketPanel.update();
});
store.on('marketMine', () => {
  marketPanel.update();
  // Liquidated while you were looking elsewhere: say so (a take-profit or stop-loss pays, and the chips toast says it).
  const c = store.marketClosed;
  if (c && c.close.why === 'liquidated' && store.marketClosedSeen !== c.position.id) {
    store.marketClosedSeen = c.position.id;
    toast(t('main.marketLiquidated', { side: c.position.side === 'long' ? 'Long' : 'Short', lev: c.position.lev, price: marketPriceText(c.close.price), n: c.position.stake.toLocaleString() }), 'warn');
  }
});
chips.onChange(() => marketPanel.update());
const marketView = new THREE.Frustum();
const marketViewMatrix = new THREE.Matrix4();
function updateMarket() {
  if (!downstairs || !casino) {
    if (marketPanel.open) marketPanel.close();
    return;
  }
  if (!marketDirty) return;
  marketView.setFromProjectionMatrix(marketViewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (!marketView.intersectsObject(casino.market.screen)) return;
  marketDirty = false;
  drawMarketScreen(casino.market.canvas, store.market);
  casino.market.texture.needsUpdate = true;
}

// ---- Slot machines ----------------------------------------------------------------------------------
// The casino's slot machines: the reels on every machine's screen, for everyone down there, and you at
// one of them (see slots.ts). The office spins and pays; this follows what it says.
let slotScreens: SlotScreens | null = null;
/** The machines' screens, once the casino's been built. */
function theSlots(): { views: SlotMachineView[]; screens: SlotScreens } | null {
  if (!casino) return null;
  slotScreens ??= wireSlotScreens(new SlotScreens(casino.slots));
  return { views: casino.slots, screens: slotScreens };
}
/** The machines as the office said last; and whether its next news is all new (you just came down): nothing to spin. */
let slotsState: SlotsState = emptySlots(SLOT_BANK.length);
let slotsFresh = true;
const slotter = new Slotter(player, me, camera, theSlots, () => chips.balance, () => reduceMotion.matches, {
  join: (machine) => net.send({ t: 'slots.join', machine }),
  away: () => net.send({ t: 'slots.away' }),
  leave: () => net.send({ t: 'slots.leave' }),
  spin: (bet) => net.send({ t: 'slots.spin', bet }),
  taken: (name) => toast(name ? t('notices.slotsKept', { name }) : t('notices.slotsTaken'), 'warn'),
  done: (stand) => {
    if (stand && player.seat) standUp();
    hintKey = 'stale';
  },
});
net.onMessage((msg) => {
  // Down in the casino (or back after a reconnect): how the machines are, all at once.
  if ((msg.t === 'welcome' || msg.t === 'floor.enter') && msg.floor === CASINO) {
    slotsFresh = true;
    net.send({ t: 'slots.look' });
  }
  // Back after a reconnect: ask for your machine again, once the page has told the office you're on its stool (see the welcome below).
  if (msg.t === 'welcome' && slotter.active) setTimeout(() => slotter.rejoin(msg.you));
  if (msg.t !== 'slots') return;
  slotsState = msg.slots;
  theSlots()?.screens.follow(slotsState, slotsFresh);
  slotsFresh = false;
  slotter.sync(slotsState);
});
function wireSlotScreens(screens: SlotScreens): SlotScreens {
  const at = (i: number) => screens.at(i);
  screens.onPull = (i) => {
    sound.slots('pull', at(i));
    const by = slotsState.machines[i]?.seat?.peer;
    if (by && by !== store.you) remotes.get(by)?.person.reach();
  };
  screens.onStop = (i) => sound.slots('stop', at(i));
  screens.onResult = (i, spin) => {
    slotter.stopped(i, spin);
    if (!spin.win) return;
    if (!spin.jackpot) return sound.slots('win', at(i));
    // The jackpot: bells, confetti over the machine, and the whole casino hears who won it.
    sound.slots('jackpot', at(i));
    const p = at(i);
    confetti.burst(p.x, p.y + 2.2, p.z, 320, 1.2);
    const mine = slotter.at === i;
    toast(mine ? t('notices.slotsYouJackpot', { n: spin.jackpot.toLocaleString(slotsLocale()) }) : t('notices.slotsJackpot', { name: spin.name, n: spin.jackpot.toLocaleString(slotsLocale()) }));
  };
  return screens;
}
/** Sitting on the stool at slot machine `machine` (by E, or sitting down there): play it. */
function playSlots(machine: number) {
  if (slotter.active || !player.seat || !downstairs) return;
  if (walkingTo) stopWalking();
  slotter.start(machine, player.seat, slotsState, store.you);
}

sky.onThunder = (delay, loud) => sound.thunder(delay, loud);
const hanger = new Hanger(net, camera, canvas, player, office, gallery);
scene.add(hanger.ghost.group);
hanger.onChange = () => {
  hud.refresh();
  // Not '': that reads as "no hint shown", and the hanging hint would stay up.
  hintKey = 'stale';
};

// ---- The ladder and the fire poles ----------------------------------------------------------------
/** The floors of the building from the bottom up (not the ones still being cloned: nobody can go there yet). */
function builtFloors(): FloorInfo[] {
  return store.floors.filter((f) => !f.cloning);
}
/** The floor above yours (1) or below it (-1), if there is one. */
function floorThere(way: Way): FloorInfo | undefined {
  const floors = builtFloors();
  const i = floors.findIndex((f) => f.id === store.floor);
  return i < 0 ? undefined : floors[i + way];
}
// Out of a window or over the balcony railing, by parachute down to the street (see skydive.ts).
const skydiver = new Skydiver(player, {
  ground: (x, z, y) => Math.max(groundAt(player.colliders, x, z, y), player.street),
  street: () => player.street,
  color: () => store.profile.color,
  scene,
  wind: (level) => sound.skydive(level),
  pop: () => sound.chute(),
  land: () => sound.step('land'),
});
const peerChutes = new PeerChutes();
/** The window or the railing you could jump from right now (E), if nothing else is in reach. */
let jumpSpot: JumpSpot | null = null;
const climber = new Climber(player, {
  floorThere: (way) => floorThere(way)?.name,
  travel: (way, how, at) => {
    const f = floorThere(way);
    if (f) travel(f.id, how, at);
    else climber.abort();
  },
  sound: (kind, speed = 0) => {
    if (kind === 'grab') sound.rung(true);
    else if (kind === 'rung') sound.rung();
    else if (kind === 'slide') sound.slide();
    else if (kind === 'twirl') sound.twirl();
    else if (kind === 'bonk') {
      sound.bonk();
      toast(store.currentFloor() ? t('notices.topFloor', { floor: store.currentFloor()!.name }) : t('notices.topFloorHere'));
    } else if (kind === 'land') {
      sound.poleLanding(speed);
      landed(speed);
    }
  },
  done: () => {
    // Not '': that reads as "no hint shown", and the climbing hint would stay up.
    hintKey = 'stale';
  },
});
/** How hard the view shakes from landing off a pole, easing off to 0. */
let thud = 0;
/** Down the pole onto the mat: the view shakes, dust flies, and there's the floor you're on now. */
function landed(speed: number) {
  if (!reduceMotion.matches) thud = Math.min(1, speed / 7);
  const at = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    at.set(player.pos.x + Math.sin(a) * 0.3, player.pos.y + 0.08, player.pos.z + Math.cos(a) * 0.3);
    smoke.exhale(at, dir.set(Math.sin(a), 0.15, Math.cos(a)).normalize());
  }
  const f = store.currentFloor();
  toast(f ? t('notices.poleDown', { floor: f.name }) : t('notices.poleDownBelow'));
}
office.stack.onHatch = (where, open) => sound.hatch({ x: LADDER.x + 0.3, y: where === 'floor' ? 0 : WALL_HEIGHT, z: LADDER.z }, open);
// Speed lines round the edge of the screen, sliding down a pole.
const whoosh = h('div', { id: 'whoosh' });
$('app').append(whoosh);

/** E at the ladder: onto it, facing the wall. */
function grabLadder() {
  if (trip || climber.active) return;
  if (!floorThere(1) && !floorThere(-1)) return toast(t('notices.noOtherFloors'), 'warn');
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (walkingTo) stopWalking();
  climber.grabLadder();
}

/** E at a fire pole: down it, if there's a floor below; else (on the bottom floor) a spin round it. */
function usePole(i: number) {
  const spot = POLES[i];
  if (trip || climber.active || !spot) return;
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (walkingTo) stopWalking();
  if (office.stack.polesGoDown()) climber.slide(spot);
  else climber.twirl(spot);
}

/**
 * The ladder and the poles go where there are floors to go to from this one, and the building is as
 * tall as there are floors, with the street as far down as this one is up.
 */
function syncStack() {
  const floors = builtFloors();
  const index = floors.findIndex((f) => f.id === store.floor);
  // Up on the roof (or down in the casino) there's no ladder or pole to take: nothing above, nothing below.
  const up = store.floor === ROOF || store.floor === CASINO ? undefined : floors[index + 1]?.name;
  const down = index > 0 ? floors[index - 1]?.name : undefined;
  const count = index < 0 ? 1 : floors.length;
  const s = office.stack.state;
  if (s.index === Math.max(0, index) && s.count === count && s.up === up && s.down === down) return;
  office.stack.set({ index: Math.max(0, index), count, up, down });
  office.setLevel(Math.max(0, index), count);
  lobby.setLevel(Math.max(0, index));
  player.street = streetBelow(index);
}
store.on('floors', syncStack);
store.on('floors', () => paintDirectory());
// The floors in the bunker look have no windows from outside, wherever the building is drawn (world/tower.ts).
store.on('floors', () => setBunkerFloors(builtFloors().map((f) => f.style === 'bunker')));

function showMyProfile(p: Profile) {
  me.setColor(p.color);
  me.setLook(p.look);
  hands.setColor(p.color);
  hands.setSkin(me.skinColor);
}

interface RemotePeer {
  person: Person;
  target: THREE.Vector3;
  rotY: number;
  moving: boolean;
  label: string;
  look: PeerInfo['look'];
  bubble?: { sprite: THREE.Sprite; until: number };
  /** Seconds walked since their last footstep. */
  stepT: number;
  /** On the ladder or a pole, going by where they are. */
  grip: Grip | null;
}
const remotes = new Map<string, RemotePeer>();

interface WorkerView {
  model: Worker;
  laptop: Laptop;
  deskId: string;
  status: string;
  acked: boolean;
}
const workerViews = new Map<string, WorkerView>();
/** Workers a `worker.remove` is taking out of the store right now. They walk out of the building; a worker that's gone because you changed floors just vanishes. */
const sentHome = new Set<string>();
// Workers sent home, packing up and walking out with a box of their things.
const departures = new Departures(
  scene,
  (x, z, y) => groundAt(office.colliders, x, z, y),
  (x, y, z) => sound.stepAt(x, z, y),
  () => arrangeSeats(),
  () => office.stack.state.index > 0,
);
// Workers called to a meeting, walking in from the elevator to the meeting table.
const arrivals = new Arrivals(
  scene,
  (x, z, y) => groundAt(office.colliders, x, z, y),
  (x, y, z) => sound.stepAt(x, z, y),
);
/** Set while a floor's workers arrive with it (a welcome, an elevator ride): they're in their seats already. */
let seatedAlready = false;
let firstWelcome = true;
/** The server version this page was loaded with. */
let bootVersion = '';
let upgradePhase = '';

net.onStatus((up) => $('conn').classList.toggle('hidden', up));
net.onMessage((msg) => {
  if (msg.t === 'welcome') voice.reset();
  if (msg.t === 'welcome' || msg.t === 'floor.enter') {
    departures.clear();
    arrivals.clear();
    seatedAlready = true;
    // Whatever's in the dartboard there is just there: nobody threw it as you walked in.
    dartsFresh = true;
    poolFresh = true;
    blackjackFresh = true;
  }
  // Back after a reconnect, which let go of your place at the dartboard: ask for it again (before the board's news says you're not at it).
  if (msg.t === 'welcome' && darter.active) darter.rejoin(msg.you);
  // And of your seat at the poker table (the office sends the table as it is now, kept seat and all).
  if (msg.t === 'welcome' && pokerer.active) pokerer.rejoin();
  if (msg.t === 'welcome' && cueist.active) cueist.rejoin(msg.you);
  // At the roulette table: once your stool's yours again (the welcome sends it), ask for your place back.
  if (msg.t === 'welcome' && roulettePlayer.active) queueMicrotask(() => roulettePlayer.rejoin(msg.you));
  if (msg.t === 'worker.remove') sentHome.add(msg.workerId);
  store.apply(msg);
  seatedAlready = false;
  sentHome.clear();
  routeTerminalMessage(msg);
  routeChangesMessage(msg);
  routeTeamMessage(msg);
  routeAccountsMessage(msg);
  routePullMessage(msg);
  routeElevatorMessage(msg);
  routeWhiteboardMessage(msg, net);
  switch (msg.t) {
    case 'welcome': {
      chips.set(msg.chips);
      chips.setTop(msg.chipsTop ?? []);
      if (msg.houseBank) chips.setBank(msg.houseBank);
      // A few pings, to line this page's clock up with the office's for the jukebox.
      for (let i = 0; i < 5; i++) setTimeout(() => net.send({ t: 'ping', at: performance.now() }), 200 + i * 500);
      const mine = store.peers.get(store.you);
      if (firstWelcome && mine) {
        placeInCar(mine);
        firstWelcome = false;
        arrive();
      } else if (!store.floor) arrive();
      if (voice.inVoice || voice.sharing) net.send({ t: 'voice', voice: voice.inVoice, muted: voice.muted, sharing: voice.sharing });
      if (player.seat) net.send({ t: 'sit', seat: player.seat.key });
      if (carrying) net.send({ t: 'carry', issue: carrying.issue, title: carrying.title });
      if (shownDrink) net.send({ t: 'act', drink: shownDrink });
      if (golf.active) net.send({ t: 'act', golf: true });
      // The office let go of the ball for you while you were away.
      ballNews(false);
      // After a reconnect the server has forgotten which terminal we had open, and what we're doing.
      sendDoing(true);
      const openId = openTerminalFor();
      if (openId && store.workers.has(openId)) net.send({ t: 'worker.attach', workerId: openId });
      const watching = openChangesFor();
      if (watching && store.workers.has(watching)) net.send({ t: 'changes.watch', workerId: watching });
      if (machineOpen()) net.send({ t: 'machine.watch' });
      renderProject();
      hud.refresh();
      // Back from a restart on another version: this page's code is stale, so load the new one.
      if (!bootVersion) bootVersion = msg.version;
      else if (msg.version !== bootVersion || restarting()) showUpgraded(msg.upgrade);
      upgradePhase = msg.upgrade.phase;
      voice.syncPeers();
      break;
    }
    case 'floor.enter':
      // Not a trip of yours: the floor you were on was taken off the building, and the elevator took you away.
      if (!trip) {
        closeAllModals();
        if (hanger.active) hanger.cancel();
        if (climber.active) climber.abort();
        if (walkingTo) stopWalking();
        placeInCar();
      }
      // The card belongs to the board downstairs (or up): the office already put it back there.
      if (carrying) {
        toast(t('notices.cardLeftBehind', { issue: carrying.issue }));
        setCarrying(null);
      }
      // So does the ball: it's back under that floor's hoop.
      if (holdingBall()) toast(t('notices.ballLeftBehind'));
      ballNews(false);
      arrive();
      break;
    case 'bunker.event':
      // Something about your bunker, by a key of its texts (the feature's own: see i18n/bunker/).
      toast(t(`bunker.${msg.event.key}` as Key, msg.event.params), msg.event.level ?? 'info');
      break;
    case 'ball':
      ballNews(true);
      break;
    case 'ball.streak':
      streakNews(msg.n);
      break;
    case 'floors':
      noticeWaiting();
      break;
    case 'peer.join':
    case 'peer.leave':
      voice.syncPeers();
      break;
    case 'rtc':
      void voice.handleSignal(msg.from, msg.data as never);
      break;
    case 'worker.worktree':
      routeWorktreeMessage(msg);
      break;
    case 'toast':
      toast(noticeText(msg), msg.level);
      break;
    case 'upgrade':
      if (msg.state.phase === 'restarting') showRestarting(msg.state, net);
      if (msg.state.phase === 'failed' && upgradePhase === 'building') toast(msg.state.current ? t('notices.upgradeFailed', { version: msg.state.current.sha }) : t('notices.upgradeFailedHere'), 'error');
      upgradePhase = msg.state.phase;
      break;
    case 'chat':
      sayBubble(msg.from, msg.text);
      break;
    case 'peer.act': {
      const r = remotes.get(msg.id);
      if (msg.drink !== undefined) {
        // A drink from the rooftop bar (or the casino's) in their hand, or put down.
        const p = store.peers.get(msg.id);
        if (p) {
          if (msg.drink) p.drink = msg.drink;
          else delete p.drink;
        }
        if (msg.drink) r?.person.reach();
        r?.person.holdDrink(msg.drink ? (DRINK_BY_ID.get(msg.drink) ?? null) : null);
        break;
      }
      if (msg.golf !== undefined) {
        // A club out at the tee, or back in the bag.
        const p = store.peers.get(msg.id);
        if (p) {
          if (msg.golf) p.golfing = true;
          else delete p.golfing;
        }
        // Off the tee: their ball doesn't stay lying on the carpet.
        if (!msg.golf) putts.forget(msg.id);
        r?.person.setGolf(msg.golf);
        break;
      }
      if (msg.smoke === undefined) {
        r?.person.reach();
        break;
      }
      const p = store.peers.get(msg.id);
      if (p && msg.smoke) p.smoking = msg.smoke;
      else if (p) delete p.smoking;
      r?.person.setSmoking(msg.smoke);
      break;
    }
    case 'peer.emote':
      remotes.get(msg.id)?.person.emote(msg.emote);
      break;
    case 'peer.emote.stop':
      remotes.get(msg.id)?.person.stopEmote();
      break;
    case 'golf':
      theirShot(msg.id, { yaw: msg.yaw, loft: msg.loft, power: msg.power }, msg.from);
      break;
    case 'chips':
      chips.set(msg.chips, msg.change);
      if (!msg.quiet && msg.change) chipsToast(msg.change);
      break;
    case 'chips.top':
      chips.setTop(msg.top);
      break;
    case 'housebank':
      chips.setBank(msg.bank);
      break;
    case 'gong':
      gongRang(msg.why, msg.pr);
      break;
    case 'horn':
      if (!upTop) break;
      sound.horn();
      if (msg.by !== store.profile.name) toast(t('notices.airHorn', { name: msg.by }));
      break;
    case 'whistle': {
      // From their mouth, where they stand.
      whistles.get(msg.id)?.();
      const at = remotes.get(msg.id)?.person.root.position ?? store.peers.get(msg.id);
      whistles.set(msg.id, sound.whistle(at && { x: at.x, y: at.y + 1.5, z: at.z }, WHISTLE_MAX_SECS));
      toast(t('notices.whistle', { name: msg.by }));
      break;
    }
    case 'whistle.stop':
      whistles.get(msg.id)?.();
      whistles.delete(msg.id);
      break;
  }
});

function renderUpgrade() {
  const u = store.upgrade;
  const banner = $('upgrade-banner');
  banner.classList.toggle('hidden', u.phase !== 'building');
  banner.textContent = u.by ? t('notices.upgradeBanner', { who: u.by }) : t('notices.upgradeBannerSomeone');
}
store.on('upgrade', renderUpgrade);

function renderProject() {
  const p = store.project;
  renderTitle();
  if (store.floor === ROOF) {
    const n = builtFloors().length;
    $('project-meta').classList.remove('lobby');
    $('project-name').textContent = `🍸 ${t('menus.roofName')}`;
    $('project-meta').textContent = t('menus.roofMeta', { n });
    return;
  }
  if (store.floor === CASINO) {
    $('project-meta').classList.remove('lobby');
    $('project-name').textContent = `🎰 ${t('menus.casinoName')}`;
    $('project-meta').textContent = t('menus.casinoMeta');
    return;
  }
  if (store.floor === BUNKER) {
    $('project-meta').classList.remove('lobby');
    $('project-name').textContent = `🕳️ ${t('bunker.common.name')}`;
    $('project-meta').textContent = t('bunker.common.meta');
    return;
  }
  if (!p) {
    $('project-name').textContent = '🏢 Agent Office';
    $('project-meta').textContent = t(store.floors.length ? 'menus.lobbyPick' : 'menus.lobbyEmpty');
    // Where to go next, so it shows even with the floor details turned off.
    $('project-meta').classList.add('lobby');
    office.setProjectName(t(store.floors.length ? 'menus.signPick' : 'menus.signLobby'));
    return;
  }
  const n = store.floors.findIndex((f) => f.id === store.floor);
  $('project-meta').classList.remove('lobby');
  $('project-name').textContent = `🏢 ${p.name}`;
  $('project-meta').textContent = [n >= 0 && t('menus.floorOf', { n: n + 1, of: store.floors.length }), p.branch && `⎇ ${p.branch}`, p.dir, t('menus.defaultAgent', { agent: providerLabel(p.defaultProvider, p) })].filter(Boolean).join(' · ');
  office.setProjectName(p.name);
}
store.on('floors', renderProject);
store.on('project', renderProject);

/** The tab title counts the workers waiting on someone, on every floor, so you can see them from another tab. */
function renderTitle() {
  const name = store.project?.name;
  const elsewhere = store.floors.reduce((n, f) => n + (f.id === store.floor ? 0 : f.waiting), 0);
  const waiting = [...store.workers.values()].filter(waitingOnSomeone).length + elsewhere;
  document.title = `${waiting ? `(${waiting}) ` : ''}${name ? `${name} · ` : ''}Agent Office`;
}

// ---- Floors & the elevator ----------------------------------------------------------------------
/** In the car, facing out through the doors: where you are when you arrive on a floor. */
function placeInCar(at?: { x: number; z: number }) {
  // You arrive on your feet.
  if (player.seat) standUp();
  // There's no elevator down in the bunker: you're at the foot of its ladder.
  if (store.floor === BUNKER) return placeAtBunkerLadder();
  const spot = at && inElevator(at.x, at.z) ? at : { x: ELEVATOR.x, z: (ELEVATOR_CAR.minZ + ELEVATOR_CAR.maxZ) / 2 };
  player.pos.set(spot.x, 0, spot.z);
  player.vy = 0;
  player.facing = 0;
  player.camYaw = player.facing - Math.PI;
  player.lookPitch = -0.08;
}

function fade(on: boolean, quick = false) {
  $('fade').classList.toggle('quick', quick);
  $('fade').classList.toggle('on', on);
}

/** How you're going to another floor: by elevator, straight there from the floor list, or by the ladder or a pole. */
type TripKind = 'elevator' | 'switch' | 'hatch' | 'lobby' | Grip;
/** A trip under way: the lights are down (and by elevator the doors are shut) until the next floor arrives. */
let trip: { floor: string; how: TripKind; timer: number } | null = null;

function showElevator() {
  // In the lobby, the floor over it is where the elevator goes up to, not where you are.
  openElevator({ net, ride: (id) => (inTheLobby() && id === store.floor ? hop(lobby.elevator, office.elevator, () => placeInCar()) : ride(id)), lobby: lobbyStop });
}

/** The elevator where you are: the office's, or the one up on the roof. */
function lift() {
  return downstairs && casino ? casino.elevator : upTop && roof ? roof.elevator : inTheLobby() ? lobby.elevator : office.elevator;
}

/** Rides the elevator to another floor (or up to the roof). From outside the car, you step in while the lights are down. */
function ride(floorId: string) {
  // The elevator doesn't go down to the bunker: as near as it gets is the casino.
  if (floorId === BUNKER) floorId = CASINO;
  if (trip || floorId === store.floor) return;
  closeAllModals();
  if (hanger.active) hanger.cancel();
  if (climber.active) climber.abort();
  if (golf.active) golf.stop();
  if (darter.active) darter.stop();
  if (cueist.active) cueist.stop();
  const inside = inElevator(player.pos.x, player.pos.z);
  trip = { floor: floorId, how: 'elevator', timer: window.setTimeout(tripFailed, 10_000) };
  player.enabled = false;
  player.clearKeys();
  lift().setOpen(false);
  // Wait for the doors to shut on you, then dim the lights and go.
  setTimeout(
    () => {
      fade(true);
      setTimeout(() => {
        placeInCar(inside ? player.pos : undefined);
        net.send({ t: 'floor.go', floor: floorId });
      }, 320);
    },
    inside ? 650 : 0,
  );
}

/** Where you are, to arrive at the same spot on floor `to`. Down on the street (or the steps to it), that's the street there too. */
function standingAt(to: string): Arrival {
  const floors = builtFloors();
  const from = floors.findIndex((f) => f.id === store.floor);
  const there = floors.findIndex((f) => f.id === to);
  const below = player.pos.y < -SLAB - 0.05 && from >= 0 && there >= 0;
  return { x: player.pos.x, y: below ? player.pos.y + (from - there) * STOREY : player.pos.y, z: player.pos.z, rotY: player.facing };
}

/** Straight to another floor from the floor list: a blink, and you're standing in the same spot there. */
function switchFloor(floorId: string) {
  // The roof and the casino aren't laid out like a floor: to and from them, it's the elevator.
  if (upTop || downstairs || deep || inTheLobby() || floorId === ROOF || floorId === CASINO || floorId === BUNKER) return ride(floorId);
  if (trip || floorId === store.floor) return;
  closeAllModals();
  if (hanger.active) hanger.cancel();
  if (climber.active) climber.abort();
  if (golf.active) golf.stop();
  if (darter.active) darter.stop();
  if (cueist.active) cueist.stop();
  if (player.seat) standUp();
  // The floor list isn't a window, so nothing else stops a walk over to someone on this floor.
  if (walkingTo) stopWalking();
  trip = { floor: floorId, how: 'switch', timer: window.setTimeout(tripFailed, 10_000) };
  player.enabled = false;
  player.clearKeys();
  fade(true, true);
  setTimeout(() => net.send({ t: 'floor.go', floor: floorId, at: standingAt(floorId) }), 170);
}

/** Through the ceiling up the ladder, or through the floor down one: the lights dip as you pass. */
function travel(floorId: string, how: Grip, at: Arrival) {
  if (trip) return;
  trip = { floor: floorId, how, timer: window.setTimeout(tripFailed, 10_000) };
  fade(true, true);
  setTimeout(() => net.send({ t: 'floor.go', floor: floorId, at }), 170);
}

/** The floor never came (it's gone, or the office is unreachable): back where you were. */
function tripFailed() {
  const t = trip;
  if (!t) return;
  trip = null;
  fade(false);
  if ((t.how === 'elevator' || t.how === 'lobby') && !deep) lift().setOpen(!!store.floor);
  if (t.how === 'ladder' || t.how === 'pole') climber.abort();
  player.enabled = !modalOpen();
}

/** Arrived in a spot that's a pole's hole on this floor: step out of it, the way in. */
function unstick() {
  if (!office.stack.polesGoDown()) return;
  const p = player.pos;
  const spot = office.stack.poles().find((s) => Math.max(Math.abs(p.x - s.x), Math.abs(p.z - s.z)) <= POLE.rail + 0.35);
  if (!spot) return;
  const out = POLE.rail + 0.7;
  p.set(spot.x + Math.sin(spot.open) * out, Math.max(0, p.y), spot.z + Math.cos(spot.open) * out);
}

/** Which of the floor palettes the walls are painted in now. */
let painted = -1;
function paintFloor() {
  const p = store.currentFloor()?.palette ?? 0;
  if (p === painted) return;
  painted = p;
  bunker.repaint(() => office.setLook(floorPalette(p)));
}
// A brand-new floor can arrive before the elevator's list says what color it is.
store.on('floors', paintFloor);

/**
 * Up on the roof, or back down in the office: shows the one you're in, and walks, sounds, lights and
 * looks as it does there.
 */
function setPlace() {
  const up = store.floor === ROOF;
  const down = store.floor === CASINO;
  const under = store.floor === BUNKER;
  if (up === upTop && down === downstairs && under === deep) return;
  upTop = up;
  downstairs = down;
  deep = under;
  const r = up ? theRoof() : roof;
  const c = down ? theCasino() : casino;
  const b = under ? theDrugBunker() : drugBunker;
  const onFloor = !up && !down && !under;
  office.group.visible = onFloor;
  // The holiday decorations are dressed round the office and the street below it, not up here (or down there).
  holiday.group.visible = onFloor;
  // The pool balls (and cue) and the golf balls are the office floor's too, though not in its group (they're not for clicking).
  poolBalls.group.visible = onFloor;
  balls.group.visible = onFloor;
  if (r) r.group.visible = up;
  if (c) c.group.visible = down;
  if (b) b.group.visible = under;
  player.colliders = up ? r!.colliders : down ? c!.colliders : under ? b!.colliders : office.colliders;
  sky.setRoof(up, roofDrop(roofFloors()));
  sky.setUnderground(down || under);
  sound.setOutdoors(up);
  sound.setDj(up ? djAt : null);
  // You can see the whole city from up there (and its clouds); from the top floors, as far as the haze.
  camera.far = up ? 700 : FAR;
  camera.updateProjectionMatrix();
  // Drinks stay at the bar they came from (what you've had comes with you).
  booze.putDown();
  if (hanger.active) hanger.cancel();
  hintKey = 'stale';
}

/** What you can use where you are, and what's in the way of looking at it. */
function usable(): Interactable[][] {
  if (downstairs && casino) return [casino.interactables];
  if (deep && drugBunker) return [drugBunker.interactables];
  return upTop && roof ? [roof.interactables] : [office.interactables, gallery.interactables, dog.interactables, cat.interactables, ball.interactables, lobby.interactables];
}

/** You're on a floor (or in the building without one): paint it, and open the doors (or carry on down the pole…). */
function arrive() {
  // The balls lying about were this floor's.
  balls.clear();
  putts.clear();
  setPlace();
  paintFloor();
  renderProject();
  noticeWaiting();
  syncStack();
  const how = trip?.how ?? 'elevator';
  if (trip) {
    clearTimeout(trip.timer);
    trip = null;
  }
  if (!store.floor) {
    // Nowhere to go yet: the doors stay shut until there's a floor, and the panel says how to add one.
    office.elevator.setOpen(false);
    fade(false);
    player.enabled = !modalOpen();
    showElevator();
    return;
  }
  fade(false);
  // Down or up the ladder between the casino's secret room and the bunker: at its other end.
  if (how === 'hatch' || deep) {
    if (how === 'hatch') {
      if (deep) placeAtBunkerLadder();
      else if (downstairs) placeAtSecretHatch();
    }
    player.enabled = !modalOpen();
    return;
  }
  if (how === 'lobby') return arriveInLobby();
  if (how !== 'elevator') {
    player.enabled = !modalOpen();
    if (how === 'switch') unstick();
    else climber.arrived();
    return;
  }
  setTimeout(() => {
    lift().setOpen(true);
    sound.ding('done');
    player.enabled = !modalOpen();
  }, 450);
}

/** Workers waiting on someone, per floor, the last time the elevator said so. */
const waitingOn = new Map<string, number>();
/** Someone's waiting on another floor: say so, since you can't see or hear it from here. */
function noticeWaiting() {
  let elsewhere = 0;
  for (const f of store.floors) {
    const before = waitingOn.get(f.id);
    waitingOn.set(f.id, f.waiting);
    if (f.id === store.floor) continue;
    elsewhere += f.waiting;
    if (before !== undefined && f.waiting > before) {
      toast(t('notices.waitingUpstairs', { floor: f.name }), 'warn');
      sound.ding('needs_input');
    }
  }
  const badge = $('floors-waiting');
  badge.textContent = elsewhere ? String(elsewhere) : '';
  badge.classList.toggle('hidden', !elsewhere);
  $('project').title = elsewhere ? t('menus.floorsWaitingTitle', { n: elsewhere }) : t('menus.floorsTitle');
}

// ---- Peers --------------------------------------------------------------------------------------
function syncPeers() {
  // Your own hat from the shop, for when you see yourself (third person, and the mirror of others' pages).
  me.setWear(store.peers.get(store.you)?.wear);
  for (const [id, peer] of store.peers) {
    // Only who's on your floor is in the room with you.
    if (id === store.you || !store.onMyFloor(peer)) continue;
    let r = remotes.get(id);
    if (!r) {
      const person = new Person(peer.name, peer.color, peer.look);
      person.setCostume(store.theme.active);
      person.onSmoke = puff;
      person.root.position.set(peer.x, peer.y, peer.z);
      scene.add(person.root);
      noOutline(person.root);
      r = { person, target: new THREE.Vector3(peer.x, peer.y, peer.z), rotY: peer.rotY, moving: false, label: '', look: { ...peer.look }, stepT: 0, grip: null };
      remotes.set(id, r);
    }
    const label = `${peer.name}|${peer.voice ? (peer.muted ? 'm' : 'v') : '-'}|${peer.color}`;
    if (label !== r.label) {
      r.label = label;
      r.person.setLabel(peer.name, peer.voice ? peer.muted : null);
      r.person.setColor(peer.color);
      noOutline(r.person.root);
    }
    if (!sameLook(peer.look, r.look)) {
      r.look = { ...peer.look };
      r.person.setLook(peer.look);
      noOutline(r.person.root);
    }
    r.person.setWear(peer.wear);
    r.person.setSmoking(peer.smoking ?? false);
    r.person.setGolf(!!peer.golfing);
    r.person.holdDrink(peer.drink ? (DRINK_BY_ID.get(peer.drink) ?? null) : null);
    r.person.carry(peer.carrying);
    r.person.read(!!peer.reading);
    r.person.sit(peer.seat ? (seatAt(peer.seat)?.hips ?? null) : null);
    r.person.setDoing(whereabouts(peer));
  }
  for (const [id, r] of remotes) {
    const peer = store.peers.get(id);
    if (!peer || !store.onMyFloor(peer)) {
      putts.forget(id);
      scene.remove(r.person.root);
      remotes.delete(id);
    }
  }
  renderPeople(voice, editProfile, walkTo);
  refreshShares();
}
store.on('peers', syncPeers);

function sayBubble(from: string, text: string) {
  if (from === store.you) return;
  const r = remotes.get(from);
  if (!r) return;
  if (r.bubble) {
    r.person.root.remove(r.bubble.sprite);
    disposeSprite(r.bubble.sprite);
  }
  const sprite = textSprite(`💬 ${clip(text, 60)}`, { bg: '#ffffff', size: 34 });
  sprite.position.y = r.person.bubbleY;
  r.person.root.add(sprite);
  r.bubble = { sprite, until: performance.now() + 6000 };
}

// ---- Walking over to someone --------------------------------------------------------------------
/** Near enough to talk: where a walk over to someone ends. */
const NEAR_ENOUGH = 1.6;
/** Who you're on your way to (clicked in the sidebar), and when to look again at where they've got to. */
let walkingTo: { id: string; replanAt: number } | null = null;

/** Walks you over to a teammate, riding the elevator first if they're on another floor. A key of yours takes over. */
function walkTo(id: string) {
  const p = store.peers.get(id);
  if (!p || id === store.you) return;
  if (!store.onMyFloor(p) && !p.floor) return;
  if (player.seat) standUp();
  if (golf.active) golf.stop();
  if (darter.active) darter.stop();
  if (cueist.active) cueist.stop();
  walkingTo = { id, replanAt: 0 };
  if (store.onMyFloor(p)) toast(t('notices.walkTo', { name: p.name }));
  else {
    const floor = store.floors.find((f) => f.id === p.floor)?.name;
    toast(floor ? t('notices.walkElevator', { name: p.name, floor }) : t('notices.walkElevatorOther', { name: p.name }));
    // (Someone down in the bunker: the elevator goes as far as the casino.)
    ride(p.floor === BUNKER ? CASINO : p.floor!);
  }
}

function stopWalking() {
  walkingTo = null;
  player.stopWalking();
}

/** Where they are, sitting or standing. */
function whereIs(p: PeerInfo): { x: number; y: number; z: number } {
  return (p.seat && seatAt(p.seat)) || p;
}

/** There: stop, and turn to them. */
function arrivedAt(at: { x: number; z: number }) {
  stopWalking();
  const yaw = Math.atan2(at.x - player.pos.x, at.z - player.pos.z);
  player.facing = yaw;
  player.camYaw = yaw - Math.PI;
}

/** Each frame: keep heading for them, looking again every so often in case they've moved on. */
function walkTick(now: number) {
  if (!walkingTo || trip || climber.active || !player.enabled) return;
  // Sitting down on the way is stopping there.
  if (player.seat) return stopWalking();
  const p = store.peers.get(walkingTo.id);
  if (!p || !store.onMyFloor(p)) {
    toast(p ? t('notices.walkGone', { name: p.name }) : t('notices.walkLeftOffice'), 'warn');
    return stopWalking();
  }
  const at = whereIs(p);
  if (Math.hypot(at.x - player.pos.x, at.z - player.pos.z) < NEAR_ENOUGH && Math.abs(at.y - player.pos.y) < 1) return arrivedAt(at);
  if (now < walkingTo.replanAt) return;
  walkingTo.replanAt = now + 800;
  player.walkPath(wayTo(player.pos, at));
}

player.onPathEnd = (why) => {
  if (!walkingTo) return;
  if (why === 'cancelled') return void (walkingTo = null);
  const p = store.peers.get(walkingTo.id);
  if (!p) return stopWalking();
  const at = whereIs(p);
  // As near as the way goes (they're behind a desk, or on the couch): that'll do.
  if (Math.hypot(at.x - player.pos.x, at.z - player.pos.z) < 3) return arrivedAt(at);
  if (why === 'stuck') {
    toast(t('notices.walkNoPath', { name: p.name }), 'warn');
    stopWalking();
  } else walkingTo.replanAt = 0;
};

// ---- Workers ------------------------------------------------------------------------------------
/** How close (meters) you stop a worker jumping, and how far you go before it starts again. */
const HOLD_NEAR = 4;
const HOLD_LEAVE = 5;

function syncWorkers() {
  for (const w of store.workers.values()) {
    let v = workerViews.get(w.id);
    const desk = office.desks.get(w.deskId);
    if (!desk) continue;
    if (!v) {
      departures.vacate(w.deskId);
      const model = new Worker(w.name, w.color);
      model.setCostume(store.theme.active);
      desk.seatAnchor.add(model.root);
      // Its globe floats beside the laptop (or the kiosk's counter), out from behind the card over
      // its head and the back of its chair, so it shows from across the room.
      const beside = desk.def.station ? new THREE.Vector3(0.62, 0.9, 0) : new THREE.Vector3(0.64, 0.5, -0.1);
      model.setPropSpot(model.root.worldToLocal(desk.laptopAnchor.localToWorld(beside)));
      // Called to a meeting just now: out of the elevator and over to the table, one after another.
      if (desk.def.room && !seatedAlready) arrivals.add(model, desk);
      const laptop = new Laptop();
      desk.laptopAnchor.add(laptop.root);
      noOutline(desk.group);
      desk.chair.rotation.y = 0;
      v = { model, laptop, deskId: w.deskId, status: '', acked: true };
      workerViews.set(w.id, v);
    }
    if (v.status !== w.status || v.acked !== w.acked) {
      // It just finished or started waiting on you (not already so when this page first saw it): ding, and notify if you're away.
      if (waitingOnSomeone(w) && v.status !== '' && w.status !== v.status) {
        sound.ding(w.status);
        notifier.alert(w);
        // Playing at the arcade: one of yours stops the game.
        if (w.status === 'needs_input' && yours(w)) cabinet.needsYou(w);
      }
      // Finished what it was on: a little spin and a puff of confetti.
      if (w.status === 'done' && (v.status === 'working' || v.status === 'needs_input')) {
        v.model.celebrate();
        burstOver(w.deskId, 40);
      }
      v.status = w.status;
      v.acked = w.acked;
      v.model.setStatus(w.status, waitingOnSomeone(w));
      noOutline(v.model.root);
    }
    v.model.setAction(w.action);
    v.model.setPr(workerPr(w, store.pulls.items, store.queue.tasks));
    const engineBadge = w.kind === 'agent' ? modelBadge(w.provider, w.model, w.effort) : undefined;
    v.model.setTask(meetingCard(w) ?? (w.task && w.kind === 'agent' ? { ...w.task, name: `${providerLabel(w.provider, store.project)}${engineBadge ? ` · ${engineBadge}` : ''} · ${w.task.name}` } : w.task));
    const deskDef = DESK_BY_ID.get(w.deskId);
    // Keys clack while it types, not while it reads, watches its tests or browses.
    if (deskDef) sound.setTyping(w.id, deskDef.x, deskDef.z, w.status === 'working' && (!w.action || w.action === 'edit'));
    const asleep = w.kind === 'shell' ? 'main.laptopAsleepShell' : 'main.laptopAsleep';
    v.laptop.setPlaceholder(w.status === 'offline' ? t(asleep, { name: w.name }) : w.status === 'exited' ? t('main.laptopExited', { name: w.name }) : t('main.laptopBooting'));
  }
  for (const [id, v] of workerViews) {
    if (store.workers.has(id)) continue;
    arrivals.forget(v.model);
    const desk = office.desks.get(v.deskId);
    // Sent home: it packs up and walks out, and the seat shows as free once it's up (see departures).
    if (desk && sentHome.has(id)) departures.add(v.model, v.laptop, desk);
    else {
      v.model.root.removeFromParent();
      v.laptop.root.removeFromParent();
      v.model.dispose();
      v.laptop.dispose();
    }
    sound.removeTypist(id);
    workerViews.delete(id);
  }
  arrangeSeats();
  renderWorkers((id) => openWorkerTerminal(id));
  renderWaiting();
  notifier.sync(store.workers);
  renderTitle();
}

/** Hired by you (at a desk, or through the queue), or last given something to do by you. */
function yours(w: WorkerInfo): boolean {
  const name = store.peers.get(store.you)?.name ?? store.profile.name;
  return w.createdBy === name || w.createdBy === `${name} (queue)` || w.lastInput?.by === name;
}

/**
 * The card over a worker at the meeting table: its role, the round, and whether it has the floor
 * (working on its part) or is listening while the others work on theirs.
 */
function meetingCard(w: WorkerInfo): WorkerTask | undefined {
  const m = store.meeting.current;
  if (!w.meeting || !m || m.id !== w.meeting) return undefined;
  const i = m.seats.findIndex((s) => s.workerId === w.id);
  if (i < 0) return undefined;
  const role = m.seats[i].role;
  const p = MEETING_PATTERNS[m.pattern];
  if (m.status !== 'running') return { name: `${role} · ${p.icon} ${patternLabel(m.pattern)}`, summary: m.status === 'done' ? t('main.meetingWrote', { output: String(m.output) }) : t('main.meetingStopped', { reason: m.reason ?? t('main.stopped') }) };
  const turn = m.turns.find((x) => x.seat === i);
  const round = t('main.meetingRound', { role, round: m.round, rounds: m.rounds });
  if (!turn || turn.state === 'done') return { name: `👂 ${round}`, summary: t(turn ? 'main.partWritten' : 'main.listening') };
  return { name: `💬 ${round}`, summary: turn.state === 'working' ? turn.doing : t('main.upNext', { doing: turn.doing }) };
}

/**
 * A seat or kiosk shows it's free (its '+', or the board agent waiting there) only while nobody's at
 * it, and once every desk is taken, bean bags come out for the workers who don't fit.
 */
function arrangeSeats() {
  // Someone sent home still counts until they get up, so a bean bag stays out under them.
  const free = vacantSeats(store.workers.values(), (id) => departures.seated(id));
  for (const [id, desk] of office.desks) desk.vacancy.visible = free.has(id);
  const appeared = office.setBeanbags(beanbagsOut((id) => !free.has(id)));
  // One came out right where you're standing (on the office floor, not down in the garage): you end up on top of it.
  const p = player.pos;
  for (const c of appeared) if (p.y > -0.1 && p.y < c.top && p.x > c.minX - 0.3 && p.x < c.maxX + 0.3 && p.z > c.minZ - 0.3 && p.z < c.maxZ + 0.3) p.y = c.top;
}
store.on('workers', syncWorkers);
// Desk things from the casino's shop: on each desk, whatever whoever hired its worker has on (see shared/shop.ts).
const deskTrinkets = new DeskTrinkets();
const deskGroups = new Map(DESKS.filter((d) => !d.beanbag && !d.station && !d.room).flatMap((d) => (office.desks.has(d.id) ? [[d.id, office.desks.get(d.id)!.group] as const] : [])));
function syncDeskTrinkets() {
  const items = new Map<string, readonly string[]>();
  for (const w of store.workers.values()) {
    const worn = store.looks[w.createdBy.replace(/ \(queue\)$/, '')];
    if (worn?.length && deskGroups.has(w.deskId)) items.set(w.deskId, worn);
  }
  deskTrinkets.sync(deskGroups, items);
}
store.on('workers', syncDeskTrinkets);
store.on('looks', syncDeskTrinkets);
// A worker at the meeting table shows its role and round over its head (see meetingCard).
store.on('meeting', syncWorkers);
// A worker's bubble shows whether it has a pull request open (green) or merged (purple: send it home).
const paintPrs = () => {
  for (const [id, v] of workerViews) {
    const w = store.workers.get(id);
    if (w) v.model.setPr(workerPr(w, store.pulls.items, store.queue.tasks));
  }
};
store.on('pulls', paintPrs);
store.on('queue', paintPrs);
store.on('workers', renderUsage);

/**
 * Dresses the building up for the holiday it's set to (⚙️ Settings), or takes it all down: the sky and
 * the decorations, the dog and the cat, your hands and your character, everyone else, and every worker.
 */
function dressUp() {
  const theme = store.theme.active;
  holiday.set(theme);
  sky.setTheme(theme);
  dog.setCostume(theme);
  cat.setCostume(theme);
  hands.setCostume(theme);
  me.setCostume(theme);
  for (const r of remotes.values()) r.person.setCostume(theme);
  for (const v of workerViews.values()) v.model.setCostume(theme);
  for (const a of idleAgents) a.model.setCostume(theme);
}
store.on('theme', dressUp);
store.on('usage', renderUsage);
store.on('limits', renderLimits);
// The reset countdowns tick down between reads.
setInterval(renderLimits, 30_000);
$('limits').addEventListener('click', () => net.send({ t: 'limits.refresh' }));

// ---- Actions ------------------------------------------------------------------------------------
function freeDesk(): string | null {
  // Prefer the empty desk nearest to you; when they're all taken, the bean bag that's out.
  let best: string | null = null;
  let bestD = Infinity;
  for (const d of DESKS) {
    if (store.workerAtDesk(d.id)) continue;
    const dist = Math.hypot(d.x - player.pos.x, d.z - player.pos.z);
    if (dist < bestD) {
      bestD = dist;
      best = d.id;
    }
  }
  return best ?? nextFreeSeat((id) => !!store.workerAtDesk(id))?.id ?? null;
}

let askedToNotify = false;

/** The office is at its worker limit: says so, and says yes (the office would refuse the hire anyway). */
function officeIsFull(): boolean {
  const m = store.machine;
  if (!officeFull(m)) return false;
  toast(t('notices.officeFull', { n: m.limit! }), 'warn');
  return true;
}

function hire(deskId: string, prompt?: string, worktree = false, provider?: AgentProvider, model?: string, effort?: AgentEffort, issue?: number) {
  net.send({ t: 'worker.spawn', deskId, prompt, worktree, provider, model, effort, issue });
  // The moment notifications start to matter: ask once (it has to come from a key press or click).
  if (settings.notify && notifyPermission() === 'default' && !askedToNotify) {
    askedToNotify = true;
    void askNotifyPermission();
  }
}

function openShell(deskId: string) {
  if (officeIsFull()) return;
  net.send({ t: 'worker.spawn', deskId, kind: 'shell' });
}

function promptAtDesk(deskId: string) {
  const w = store.workerAtDesk(deskId);
  const desk = DESK_BY_ID.get(deskId)!;
  if (!w) {
    if (officeIsFull()) return;
    openPrompt({
      title: t('main.newTaskTitle', { desk: deskLabel(desk) }),
      subtitle: t('main.newTaskNote'),
      warning: pressureNote(store.machine),
      submitLabel: t('main.hireStart'),
      providerOption: true,
      worktreeOption: !!store.project?.branch,
      onSubmit: (text, o) => hire(deskId, text, o.worktree, o.provider, o.model, o.effort),
    });
  } else if (isAsleep(w.status)) {
    toast(t('notices.workerAsleep', { name: w.name }), 'warn');
  } else if (w.kind === 'shell') {
    openPrompt({
      title: t('main.runTitle', { name: w.name }),
      placeholder: 'npm run dev',
      submitLabel: t('main.run'),
      onSubmit: (text) => net.send({ t: 'worker.prompt', workerId: w.id, prompt: text }),
    });
  } else {
    openPrompt({
      title: t('main.promptTitle', { name: w.name }),
      subtitle: w.status === 'working' ? t('main.promptBusy', { name: w.name }) : undefined,
      onSubmit: (text) => net.send({ t: 'worker.prompt', workerId: w.id, prompt: text }),
    });
  }
}

/** Direct hire from an empty desk, with an optional first prompt and provider choice. */
function hireAtDesk(deskId: string) {
  const desk = DESK_BY_ID.get(deskId)!;
  if (officeIsFull()) return;
  openPrompt({
    title: t('main.hireTitle', { desk: deskLabel(desk) }),
    subtitle: t('main.hireNote'),
    warning: pressureNote(store.machine),
    placeholder: t('main.hirePlaceholder'),
    submitLabel: t('main.hireStart'),
    allowEmpty: true,
    providerOption: true,
    worktreeOption: !!store.project?.branch,
    onSubmit: (text, o) => hire(deskId, text || undefined, o.worktree, o.provider, o.model, o.effort),
  });
}

function killWorker(id: string) {
  const w = store.workers.get(id);
  if (!w) return;
  const where = deskLabelOf(w.deskId) ?? t('main.theDesk');
  const session = w.kind === 'shell' ? t('main.sharedShell') : t('main.session', { provider: providerLabel(w.provider, store.project) });
  if (w.meeting) {
    // The meeting's worktree is the whole table's: it's tidied away once they've all gone.
    const m = store.meeting.current;
    const on = m?.id === w.meeting && m.status === 'running';
    confirmDialog(t('main.sendHomeTitle', { name: w.name }), on ? t('main.inMeeting', { name: w.name, title: m.title }) : t('main.leavesMeeting', { name: w.name }), t('main.sendHome'), () => net.send({ t: 'worker.kill', workerId: id }));
    return;
  }
  if (w.worktree) {
    // A worker with its own worktree: choose what becomes of the worktree and its branch.
    sendHomeDialog({
      workerId: id,
      name: w.name,
      where,
      worktree: w.worktree,
      ask: () => net.send({ t: 'worker.worktree', workerId: id }),
      onConfirm: (cleanup) => net.send({ t: 'worker.kill', workerId: id, cleanup }),
    });
    return;
  }
  const body = DESK_BY_ID.get(w.deskId)?.station
    ? t('main.stopsStation', { session, where })
    : t('main.stopsDesk', { session, where });
  confirmDialog(t('main.sendHomeTitle', { name: w.name }), body, t('main.sendHome'), () => net.send({ t: 'worker.kill', workerId: id }));
}

/** E at a board agent: type it a request. It's hired with it when nobody is there yet. */
function askStation(deskId: string) {
  const kind = DESK_BY_ID.get(deskId)?.station;
  if (!kind) return;
  const w = store.workerAtDesk(deskId);
  const name = stationAgentName(kind);
  const info = STATION_INFO[kind];
  // A prompt typed into a question it's asking would answer it.
  if (w?.status === 'needs_input') {
    toast(t('notices.stationWaiting', { name }), 'warn');
    return openWorkerTerminal(w.id);
  }
  // Nobody there yet: asking hires the agent.
  if (!w && officeIsFull()) return;
  const subtitle = !w
    ? t('main.askNew', { does: info.does })
    : isAsleep(w.status)
      ? t('main.askAsleep', { name })
      : isBusy(w.status)
        ? t('main.askBusy', { name })
        : undefined;
  openPrompt({
    title: t('main.askTitle', { icon: info.icon, name }),
    subtitle,
    placeholder: t('main.askPlaceholder', { example: info.example }),
    submitLabel: t('main.send'),
    warning: w ? undefined : pressureNote(store.machine),
    onSubmit: (text) => net.send({ t: 'station.prompt', deskId, prompt: text }),
  });
}

function resumeWorker(w: WorkerInfo) {
  if (!w.sessionId && w.kind !== 'shell') toast(t('notices.noSession', { name: w.name }), 'warn');
  net.send({ t: 'worker.resume', workerId: w.id });
}

/** Whether a worker's branch can become a PR: it has its own worktree and isn't mid-turn. */
function prReady(w: WorkerInfo) {
  return !!w.worktree && !isBusy(w.status);
}

/** O at a desk: see the worker's pull request, or push its branch and open one. */
function pullRequestFor(w: WorkerInfo) {
  if (w.pr) {
    const it = store.pulls.items.find((p) => p.number === w.pr!.number);
    if (it) openPull(it, net, boardActions());
    else window.open(w.pr.url, '_blank', 'noopener');
    return;
  }
  if (!w.worktree) return toast(t('notices.prMainCheckout', { name: w.name }), 'warn');
  if (w.prOpening) return;
  if (!prReady(w)) return toast(t('notices.prNotReady', { name: w.name, status: STATUS_LABEL[w.status] }), 'warn');
  toast(t('notices.prPushing', { branch: w.worktree.branch }));
  net.send({ t: 'worker.pr', workerId: w.id });
}

/** Puts you in front of a desk, looking at it: the PR board's "Go to desk". */
function goToDesk(deskId: string) {
  const desk = DESK_BY_ID.get(deskId);
  if (!desk) return;
  closeAllModals();
  standAt(desk);
  const w = store.workerAtDesk(deskId);
  toast(w ? t('notices.atWorkerDesk', { desk: deskLabel(desk), name: w.name }) : t('notices.atDesk', { desk: deskLabel(desk) }));
}

/** Behind the worker, looking over their shoulder at the laptop (or in front of a board agent's kiosk). */
function standAt(desk: DeskDef) {
  if (player.seat) standUp();
  if (hanger.active) hanger.cancel();
  if (climber.active) climber.abort();
  if (golf.active) golf.stop();
  if (darter.active) darter.stop();
  if (cueist.active) cueist.stop();
  if (walkingTo) stopWalking();
  const spot = deskSeat(desk, desk.station ? -1.6 : desk.beanbag ? 1.6 : 2.4);
  player.pos.set(spot.x, 0, spot.z);
  player.vy = 0;
  player.facing = Math.atan2(desk.x - spot.x, desk.z - spot.z);
  player.camYaw = player.facing - Math.PI;
  player.lookPitch = -0.2;
}

// ---- Who's waiting on you: N, the count in the Workers panel, and the compass --------------------------
const nextUp = new NextUp();
const compass = new Compass($('compass'));
/** What the last press of N said, which the next press replaces. */
let nextToast: HTMLElement | null = null;

/** N: to the worker that has waited longest on someone, and on each press after, the next. */
function goToNextWaiting() {
  if (trip) return;
  const w = nextUp.next(store.workers.values(), waitingBeside());
  const desk = w && DESK_BY_ID.get(w.deskId);
  nextToast?.remove();
  if (!w || !desk) {
    const other = store.floors.find((f) => f.id !== store.floor && f.waiting > 0);
    nextToast = toast(other ? t('notices.nextOtherFloor', { n: other.waiting, floor: other.name }) : t('notices.nextNone'));
    return;
  }
  closeAllModals();
  standAt(desk);
  const waiting = waitingInOrder(store.workers.values());
  const of = waiting.length > 1 ? t('notices.nextOf', { i: waiting.findIndex((x) => x.id === w.id) + 1, n: waiting.length }) : '';
  nextToast = toast(t(w.status === 'needs_input' ? 'notices.nextNeedsInput' : 'notices.nextDone', { name: w.name, of }));
}

/** The waiting worker you're standing at, if any: N skips it while anyone else is waiting. */
function waitingBeside(): string | undefined {
  let best: string | undefined;
  let bestD = 2.5;
  for (const w of store.workers.values()) {
    const v = workerViews.get(w.id);
    if (!v || !waitingOnSomeone(w)) continue;
    const d = v.model.root.getWorldPosition(workerPos).distanceTo(player.pos);
    if (d < bestD) {
      bestD = d;
      best = w.id;
    }
  }
  return best;
}

function renderWaiting() {
  const waiting = waitingInOrder(store.workers.values());
  const el = $('waiting');
  el.classList.toggle('hidden', !waiting.length);
  el.classList.toggle('all-done', waiting.every((w) => w.status === 'done'));
  if (waiting.length) el.replaceChildren(h('span', {}, waitingLabel(waiting)), h('span.key', {}, 'N'));
}
$('waiting').addEventListener('click', () => goToNextWaiting());

const bearings: Bearing[] = [];
const heads: THREE.Vector3[] = [];
/** Arrows to the waiting workers you can't see from where you're looking. */
function pointToWaiting(now: number) {
  bearings.length = 0;
  if (!trip && !modalOpen()) {
    for (const w of store.workers.values()) {
      const v = workerViews.get(w.id);
      if (!v || !waitingOnSomeone(w)) continue;
      const at = v.model.root.getWorldPosition((heads[bearings.length] ??= new THREE.Vector3()));
      at.y += 1.2;
      bearings.push({ id: w.id, name: w.name, status: w.status, at });
    }
  }
  compass.update(camera, bearings, now);
}

/** Opening a sleeping worker's terminal wakes it, so there's nothing to press first. */
function openWorkerTerminal(id: string, find?: TerminalFind) {
  const w = store.workers.get(id);
  if (!w) return;
  if (isAsleep(w.status)) resumeWorker(w);
  openTerminal(net, id, () => openWorkerChanges(id), find);
}

/** 🔎 the chat and every terminal; a terminal line opens that terminal right at it. */
function showSearch() {
  openSearch(openWorkerTerminal);
}

/** What the worker changed: changed files, diff, commit / discard / open a PR. */
function openWorkerChanges(id: string) {
  if (!store.workers.has(id)) return;
  openChanges(net, id, () => openWorkerTerminal(id));
}

function showQueue() {
  openQueue(net, { openTerminal: openWorkerTerminal });
}

/** The meeting room's window: how the meeting's going, or the form to call one (prefilled from an issue or a PR). */
function showMeeting(preset?: MeetingPreset) {
  openMeeting(
    net,
    {
      openTerminal: openWorkerTerminal,
      openPr: (id) => {
        const w = store.workers.get(id);
        if (w) pullRequestFor(w);
      },
    },
    preset,
  );
}

function showJukebox() {
  openJukebox(net, showSettings);
}

/** The project on GitHub, from the floor's origin remote, when that's where it is. */
function githubUrl(remote?: string): string | undefined {
  const m = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(remote ?? '');
  return m ? `https://github.com/${m[1]}` : undefined;
}

function showBookshelf() {
  if (!store.floor) return toast(t('notices.pickFloor'));
  openBookshelf({ floor: store.floor, project: store.project?.name, repoUrl: githubUrl(store.project?.remote), onTurn: turnPage });
}

/** When a page last rustled, so a quick scroll through a doc isn't one long rustle. */
let rustledAt = 0;
/** You turned a page on the bookshelf: so does the book in your hands, for everyone watching it too. */
function turnPage() {
  me.turnPage();
  hands.turnPage();
  const now = performance.now();
  if (now - rustledAt > 400) sound.paper();
  rustledAt = now;
}

/** A prompt from the boards goes to a new worker at a free desk, or to one already at a desk. */
function sendToWorker(title: string, text: { context?: string; initial?: string }) {
  const desk = freeDesk();
  const awake = [...store.workers.values()].filter((w) => w.kind === 'agent' && !isAsleep(w.status));
  if (!desk && !awake.length) {
    toast(t('notices.seatsFull'), 'warn');
    return;
  }
  openAsk({
    title,
    ...text,
    newDesk: desk ? deskLabel(DESK_BY_ID.get(desk)!) : undefined,
    workers: awake.map((w) => ({ id: w.id, name: w.name, color: w.color, status: w.status })),
    worktreeOption: !!store.project?.branch,
    providerOption: true,
    onSubmit: (prompt, to, worktree, provider, model, effort) => {
      if (to) net.send({ t: 'worker.prompt', workerId: to, prompt });
      else if (desk) hire(desk, prompt, worktree, provider, model, effort);
    },
  });
}

function boardActions() {
  return {
    queue: (prompt: string, title: string, issue: number, provider?: AgentProvider, model?: string, effort?: AgentEffort) => net.send({ t: 'queue.add', prompt, title, issue, provider, model, effort }),
    assign: (prompt: string, title: string) => sendToWorker(`🤖 ${title}`, { initial: prompt }),
    ask: (context: string, title: string) => sendToWorker(`✍️ ${title}`, { context }),
    meeting: (preset: MeetingPreset) => showMeeting(preset),
    goToDesk,
    pickUp,
  };
}

function watchShare() {
  const streams = currentShares();
  if (!streams.length) {
    void toggleShare();
    return;
  }
  const video = h('video', { autoplay: true, playsinline: true, muted: true }) as HTMLVideoElement;
  // What's on the TV: someone else's screen before your own.
  const [who, stream] = streams.find(([name]) => name !== 'You') ?? streams[0];
  video.srcObject = stream;
  // 'You' is how currentShares marks your own screen.
  const yours = who === 'You';
  const close = h('button.btn.close', { 'aria-label': t('main.close') }, '✕');
  const el = h('div.modal.viewer', { role: 'dialog', 'aria-label': t('main.screenShare') }, h('header', {}, h('h2', {}, yours ? t('main.yourScreen') : t('main.screenOf', { who })), close), video);
  const modal = openModal(el, { doing: yours ? t('main.watchingYourScreen') : t('main.watchingScreen', { who }), onClose: () => (video.srcObject = null) });
  close.addEventListener('click', () => modal.close());
}

/** `note` is the issue note you're pointing at on the issues board, if any (see aimedNote). */
function interact(target: Interactable | null, key: DeskKey, note = aimedNote) {
  if (!target) return;
  if (target.kind !== 'issues') note = null;
  if (key === 'E' && carrying && dropCard(target, carrying, note)) return;
  if (target.kind === 'desk' && target.deskId) {
    const w = store.workerAtDesk(target.deskId);
    // Nobody is hired at the meeting table: a meeting seats its own workers there.
    if (!w && DESK_BY_ID.get(target.deskId)?.room) return key === 'E' ? showMeeting() : undefined;
    if (key === 'B' && !w) return openShell(target.deskId);
    if (key === 'P') return promptAtDesk(target.deskId);
    if (key === 'E') return w ? openWorkerTerminal(w.id) : hireAtDesk(target.deskId);
    if (key === 'C' && w) return openWorkerChanges(w.id);
    if (key === 'R' && w && isAsleep(w.status)) return resumeWorker(w);
    if (key === 'X' && w) return killWorker(w.id);
    if (key === 'O' && w) return pullRequestFor(w);
    return;
  }
  if (target.kind === 'station' && target.deskId) {
    const w = store.workerAtDesk(target.deskId);
    if (key === 'E' || key === 'P') return askStation(target.deskId);
    if (key === 'O' && w) return openWorkerTerminal(w.id);
    if (key === 'X' && w) return killWorker(w.id);
    return;
  }
  // A note on the issues board: E takes it straight off the cork, O opens it to read first.
  if (note && key === 'E') return pickUp(note);
  if (note && key === 'O') return openIssue(note, net, boardActions());
  if (key === 'F' && target.kind === 'smoke') return rollJoint();
  if (key !== 'E') return;
  if (target.kind === 'elevator') showElevator();
  else if (target.kind === 'issues' || target.kind === 'pulls') openBoard(target.kind, net, boardActions());
  else if (target.kind === 'services') openServices((msg) => net.send(msg));
  else if (target.kind === 'queue') showQueue();
  else if (target.kind === 'tv') watchTv();
  else if (target.kind === 'jukebox') showJukebox();
  else if (target.kind === 'bookshelf') showBookshelf();
  else if (target.kind === 'decor' && target.decorId) hanger.view(target.decorId);
  else if (target.kind === 'seat' && target.seatId) useSeat(target.seatId);
  else if (target.kind === 'dog') net.send({ t: 'dog.pet' });
  else if (target.kind === 'cat') net.send({ t: 'cat.pet' });
  else if (target.kind === 'aquarium') aquarium.feed();
  else if (target.kind === 'coffee') drinkCoffee();
  else if (target.kind === 'smoke') lightUp();
  else if (target.kind === 'gong') hitGong();
  else if (target.kind === 'whiteboard') openWhiteboard(net);
  else if (target.kind === 'cabinet') cabinet.play();
  else if (target.kind === 'snake') snakeMachine.play();
  else if (target.kind === 'ladder') grabLadder();
  else if (target.kind === 'pole' && target.pole !== undefined) usePole(target.pole);
  else if (target.kind === 'meeting') showMeeting();
  else if (target.kind === 'bar') showBar();
  else if (target.kind === 'bank') openCredit((amount) => net.send({ t: 'chips.credit', amount }));
  else if (target.kind === 'shop') openShop({ buy: (item) => net.send({ t: 'shop.buy', item }), wear: (item, on) => net.send({ t: 'shop.wear', item, on }) });
  else if (target.kind === 'dj') blowHorn();
  else if (target.kind === 'golf') teeOff();
  else if (target.kind === 'ball') takeBall();
  else if (target.kind === 'darts') stepUpToDarts();
  else if (target.kind === 'pool') stepUpToPool();
  else if (target.kind === 'crash') crashPanel.show();
  else if (target.kind === 'plinko') plinkoPanel.show();
  else if (target.kind === 'market') marketPanel.show();
  else if (target.kind === 'machine') showMachine();
  else if (target.kind === 'hatch') climbHatch();
  else if (target.kind === 'bunker' && target.station) openStation(target.station, bunkerHooks);
}

// ---- The rooftop bar ---------------------------------------------------------------------------------
/** What the bartender says as they slide it over. */
const CHEERS: Record<string, () => string> = {
  beer: () => t('notices.cheersBeer'),
  wine: () => t('notices.cheersWine'),
  martini: () => t('notices.cheersMartini'),
  maitai: () => t('notices.cheersMaitai'),
  shot: () => t('notices.cheersShot'),
  mojito: () => t('notices.cheersMojito'),
  water: () => t('notices.cheersWater'),
  croupier: () => t('notices.cheersCroupier'),
  highroller: () => t('notices.cheersHighroller'),
};

/** E at the bar: the menu. */
function showBar() {
  openBar({ cutOff: booze.cutOff(performance.now() / 1000), casino: downstairs, order: orderDrink });
}

/** The bartender comes over and pours it (a water, if you've had enough), and slides it across to you. */
function orderDrink(d: Drink) {
  // The roof's bar, or the casino's: the drink stays on the floor it was ordered on.
  const r = downstairs ? casinoBartender() : upTop ? roof : null;
  const at = store.floor;
  if (!r) return;
  const cut = d.strength > 0 && booze.cutOff(performance.now() / 1000);
  const drink = cut ? DRINK_BY_ID.get('water')! : d;
  r.serve(player.pos.z);
  sound.pour(r.pourAt);
  if (cut) toast(t('notices.barCut'), 'warn');
  setTimeout(() => {
    if (store.floor !== at) return;
    booze.drink(drink, performance.now() / 1000);
    reach();
    if (player.view === 'first') hands.sip();
    if (!cut) toast(t('notices.barDrink', { emoji: drink.emoji, drink: drinkName(drink), cheers: CHEERS[drink.id]?.() ?? t('notices.cheers') }));
  }, 1500);
}

// ---- The whistle ---------------------------------------------------------------------------------
/** The same limit the server keeps, so a whistle you hear yourself blow is one everyone else hears too. */
const whistleLimit = new WhistleGate();
/** Stops your own trill, while you hold L. */
let myWhistle: (() => void) | null = null;
/** Stops each trill someone else on your floor is blowing, by who. */
const whistles = new Map<string, () => void>();

/** L: the whistle, anywhere, for everyone on your floor. You hear it straight away; it trills until you let go. */
function blowWhistle() {
  if (!store.floor || myWhistle || !whistleLimit.take(performance.now())) return;
  myWhistle = sound.whistle(undefined, WHISTLE_MAX_SECS);
  reach();
  net.send({ t: 'whistle' });
}

function stopWhistle() {
  if (!myWhistle) return;
  myWhistle();
  myWhistle = null;
  net.send({ t: 'whistle.stop' });
}

let lastHorn = 0;
/** E at the DJ booth: the air horn, for everyone on the roof. */
function blowHorn() {
  const now = performance.now();
  if (now - lastHorn < 1500) return;
  lastHorn = now;
  net.send({ t: 'horn' });
}

/** How it's going to your head, the last time it changed, and when the next hiccup comes. */
let feeling: Feeling = 0;
let nextHiccup = 0;
let nextSip = 0;
/** The drink in your hand everyone else was last told about. */
let shownDrink: DrinkId | null = null;
const FEELINGS = ['notices.feelSober', 'notices.feelTipsy', 'notices.feelSpinning', 'notices.feelWasted'] as const;

/** Every frame: how drunk you are, the glass in your hand, hiccups and the odd sip. */
function drinking(now: number) {
  const secs = now / 1000;
  const amount = booze.amount(secs);
  player.drunk = reduceMotion.matches ? 0 : Math.min(1.3, amount);
  const glass = booze.holding(secs);
  me.holdDrink(glass);
  hands.holdDrink(glass);
  const id = glass?.id ?? null;
  if (id !== shownDrink) {
    shownDrink = id;
    net.send({ t: 'act', drink: id });
  }
  if (glass && player.view === 'first' && now > nextSip) {
    if (nextSip) hands.sip();
    nextSip = now + 9000 + Math.random() * 9000;
  }
  const stage = booze.stage(secs);
  if (stage !== feeling) {
    if (stage > feeling || stage === 0) toast(t(FEELINGS[stage]), stage >= 3 ? 'warn' : 'info');
    feeling = stage;
  }
  if (amount > 0.5 && now > nextHiccup) {
    if (nextHiccup) {
      sound.hiccup();
      if (!reduceMotion.matches) thud = Math.max(thud, 0.25);
    }
    nextHiccup = now + 5000 + Math.random() * 12000;
  }
  return amount;
}

/** A cup from the kitchen machine: a minute of quicker feet and higher jumps, and a mug in your hand. */
function drinkCoffee() {
  const jittery = caffeine.drink(performance.now() / 1000);
  sound.coffee();
  if (player.view === 'first') hands.sip();
  if (jittery) toast(t('notices.coffeeJitters'), 'warn');
  else if (caffeine.cups > 1) toast(t('notices.coffeeAgain'));
  else toast(t('notices.coffeeFresh'));
}

// ---- Smoke breaks ------------------------------------------------------------------------------------
/** When your smoke break ends by itself (performance.now()), or 0 when you're not on one. */
let smokeBreakUntil = 0;
/** What you're smoking, if you're on a break. */
let smoking: Smokable | false = false;
const SMOKE_BREAK_MS: Record<Smokable, number> = { cigarette: 90_000, joint: 120_000 };
/** After a joint you're mellow for a while: you amble about (performance.now(), 0 when you're not). */
let mellowUntil = 0;
const MELLOW_MS = 60_000;
/** How fast you walk while mellow. */
const MELLOW_SPEED = 0.75;

function setSmoking(what: Smokable | false) {
  if (what === smoking) return;
  if (smoking === 'joint') mellowUntil = performance.now() + MELLOW_MS;
  smoking = what;
  smokeBreakUntil = what ? performance.now() + SMOKE_BREAK_MS[what] : 0;
  me.setSmoking(what);
  hands.setSmoking(what);
  net.send({ t: 'act', smoke: what });
}

/** How high you are (0–1, see world/drunk.ts), and how high the joint you last lit gets you. */
let high = 0;
let highPeak = 0;
/** Said "the colors are really something" for this joint yet. */
let highFelt = false;

/** E at the ashtray: light a cigarette, or stub out whatever you have going. */
function lightUp() {
  if (smoking) return stubOut();
  setSmoking('cigarette');
  toast(t('notices.smokeBreak'));
}

function stubOut() {
  setSmoking(false);
  toast(t('notices.smokeStubbed'));
}

/** F at the ashtray: pick what to roll and spark it up, or stub out whatever you have going. */
function rollJoint() {
  if (smoking) return stubOut();
  openAshtray((s) => {
    // Wandered off (or lit up some other way) while choosing.
    if (smoking || !canSmoke()) return;
    // Another one on top of the last: it doesn't get any gentler.
    highPeak = Math.max(s.strength, high);
    highFelt = false;
    setSmoking('joint');
    toast(t('notices.jointLit', { emoji: s.emoji, strain: strainName(s) }));
  });
}

/**
 * Every frame: how high you are. It comes on over ten seconds or so while the joint's going, then
 * fades with the mellow minute after you put it out.
 */
function getHigh(now: number, dt: number): number {
  let target = 0;
  if (smoking === 'joint') target = highPeak;
  else if (mellowUntil > now) target = (highPeak * (mellowUntil - now)) / MELLOW_MS;
  high = target > high ? high + (target - high) * (1 - Math.exp(-dt / 4)) : Math.max(target, high - dt * 0.5);
  if (high < 0.001) high = 0;
  if (smoking === 'joint' && !highFelt && high > 0.3) {
    highFelt = true;
    toast(t('notices.highKicksIn'));
  }
  return high;
}

/** Every frame: a little slower on your feet while a joint is going and for a minute after. */
function mellowSpeed(now: number): number {
  if (smoking === 'joint') return MELLOW_SPEED;
  if (!mellowUntil) return 1;
  if (now < mellowUntil) return MELLOW_SPEED;
  mellowUntil = 0;
  toast(t('notices.hazeLifts'));
  return 1;
}

/** Out on the balcony (a little slack at the door), or down in the casino's lounge: where smoking is allowed. */
function canSmoke(): boolean {
  return canSmokeAt(store.floor, player.pos);
}

/** Ends the break when the cigarette burns down, or when you take it back inside. */
function checkSmokeBreak(now: number) {
  if (!smokeBreakUntil) return;
  if (!canSmoke()) {
    setSmoking(false);
    toast(t(downstairs ? 'notices.smokeLounge' : 'notices.smokeInside'));
  } else if (now > smokeBreakUntil) {
    const was = smoking;
    setSmoking(false);
    toast(t(was === 'joint' ? 'notices.jointDone' : 'notices.smokeDone'));
  }
}

// ---- The basketball --------------------------------------------------------------------------------
/** The floor's basketball, by the hoop on the west wall (see world/hoop.ts). */
const ball = new Basketball(() => office.colliders);
office.group.add(ball.group);
/**
 * Ball messages of yours the office hasn't answered yet (it answers every one): until it has, what
 * you did stands, so picking it up and shooting quickly doesn't snap it back into your hands.
 */
let ballPending = 0;
/** The office said where the ball is; `answer` when it's answering one of yours (it may be someone else's news). */
function ballNews(answer: boolean) {
  if (!answer) ballPending = 0;
  else if (ballPending > 0 && --ballPending > 0) return;
  ball.set(store.ball, performance.now());
  hintKey = '';
}
const holdingBall = () => ball.holder === store.you;
/** Baskets of yours in a row, as the office counts them (see 'ball.streak'), and when it last said (performance.now()). */
let streak = 0;
let streakAt = 0;
/** When you started winding up a shot (performance.now()), or 0. */
let windFrom = 0;

/** E at the ball: it's yours, if nobody beats you to it. */
function takeBall() {
  if (carrying) return toast(t('notices.handsFullCabinet'), 'warn');
  if (ball.holder) return;
  reach();
  sound.ball('bounce', ball.at, 1.5);
  ball.takeNow(store.you);
  ballPending++;
  net.send({ t: 'ball.take' });
  hintKey = '';
}

/** How a shot of yours goes from where you are: out of your hands, which way (a heading), how steep, and how hard it takes to sink it (null: you're not shooting at the hoop). */
function shotAim(): { from: THREE.Vector3; heading: number; pitch: number; ideal: number | null } {
  const rim = HOOP.rim;
  const first = player.view === 'first';
  // First person, the ball goes where you look; third, from over your head the way you face.
  const facing = first ? player.camYaw + Math.PI : player.facing;
  const from = first ? camera.position.clone() : new THREE.Vector3(player.pos.x, player.pos.y + 1.95, player.pos.z);
  from.x += Math.sin(facing) * 0.3;
  from.z += Math.cos(facing) * 0.3;
  const toRim = Math.atan2(rim.x - from.x, rim.z - from.z);
  const off = Math.abs(Math.atan2(Math.sin(toRim - facing), Math.cos(toRim - facing)));
  const far = Math.hypot(rim.x - from.x, rim.z - from.z);
  const atHoop = off < (first ? 0.35 : 0.6) && far < 16 && far > 0.4;
  if (first) {
    const look = throwPitch(player.lookPitch);
    const pitch = atHoop ? underCeiling(from, look) : look;
    return { from, heading: facing, pitch, ideal: atHoop ? idealSpeed(from, pitch) : null };
  }
  // Facing about the right way, your character squares up to the hoop.
  if (!atHoop) return { from, heading: facing, pitch: throwPitch(0.15), ideal: null };
  const pitch = underCeiling(from, throwPitch(lookAtRim(from)));
  return { from, heading: toRim, pitch, ideal: idealSpeed(from, pitch) };
}

/** Hold E (or the mouse) with the ball: the meter goes up and down until you let go. */
function windUp() {
  if (!holdingBall() || windFrom) return;
  windFrom = performance.now();
}

/** Let go: it flies as hard as the meter says (right in the green, it drops in). */
function letFly() {
  if (!windFrom) return;
  const power = meter((performance.now() - windFrom) / 1000);
  windFrom = 0;
  if (!holdingBall()) return;
  const a = shotAim();
  const shooting = a.ideal !== null;
  release(a.from, a.heading, a.pitch, shooting ? shotSpeed(a.ideal!, power) : tossSpeed(power));
  if (player.view === 'first') hands.shoot();
  else me.shoot();
}

/** Q with the ball: it drops out of your hands in front of you. */
function dropBall() {
  if (!holdingBall()) return;
  windFrom = 0;
  const f = player.view === 'first' ? player.camYaw + Math.PI : player.facing;
  const from = handsOf(store.you, new THREE.Vector3()) ?? camera.localToWorld(new THREE.Vector3(0, -0.25, -0.45));
  release(from, f, 0, 0.25);
}

function release(from: THREE.Vector3, heading: number, pitch: number, speed: number) {
  const c = Math.cos(pitch);
  const s = { x: from.x, y: from.y, z: from.z, vx: Math.sin(heading) * c * speed, vy: Math.sin(pitch) * speed, vz: Math.cos(heading) * c * speed };
  ball.throwNow({ ...s, by: store.you }, performance.now());
  ballPending++;
  net.send({ t: 'ball.throw', ...s });
  hintKey = '';
}

/** Where the ball is in `id`'s hands, or null when you can't see it there (your own, in first person, is in your view instead). */
function handsOf(id: string, out: THREE.Vector3): THREE.Vector3 | null {
  const who = id === store.you ? (player.view === 'first' ? null : me) : (remotes.get(id)?.person ?? null);
  if (!who) return null;
  who.root.updateMatrixWorld();
  return who.root.localToWorld(out.copy(IN_HANDS));
}

ball.onHit = (hit, at) => {
  if (hit.kind === 'score') {
    office.hoop.swish();
    sound.ball('score', HOOP.rim, hit.speed);
  } else if (hit.speed > 0.6) sound.ball(hit.kind, at, hit.speed);
};
ball.onThrow = (by) => remotes.get(by)?.person.shoot();
ball.onBasket = (b) => {
  const mine = b.by === store.you;
  const points = b.three ? 3 : 2;
  const peer = store.peers.get(b.by);
  const how = b.swish ? 'SWISH! ' : b.bank ? 'BANK! ' : '';
  popScore(mine ? `${how}+${points}` : `${clip(peer?.name ?? t('main.someone'), 16)} ${how}+${points}`, mine ? store.profile.color : (peer?.color ?? '#ff6b1a'));
  if (mine) {
    const said = t(b.swish ? 'notices.ballSwish' : b.bank ? 'notices.ballBank' : 'notices.ballRim');
    toast(t('notices.ballScored', { said, points, distance: b.distance.toFixed(1) }));
  }
  if (b.three) confetti.burst(HOOP.rim.x + 0.3, HOOP.rim.y, HOOP.rim.z, 140, 0.7);
};
/** The office counted your streak of baskets (its chips toast says it): 3 in a row and up, confetti. */
function streakNews(n: number) {
  if (n >= 3 && n > streak) confetti.burst(HOOP.rim.x + 0.3, HOOP.rim.y, HOOP.rim.z, 140, 0.7);
  streak = n;
  streakAt = performance.now();
  hintKey = '';
}

/** Points floating up off the hoop, and fading. */
const scorePops: { sprite: THREE.Sprite; t: number }[] = [];
function popScore(text: string, bg: string) {
  const sprite = textSprite(text, { bg, color: '#ffffff', size: 64, border: '#2b2d42' });
  sprite.position.set(HOOP.rim.x + 0.4, HOOP.rim.y + 0.9, HOOP.rim.z);
  office.group.add(sprite);
  scorePops.push({ sprite, t: 0 });
}
function updateScorePops(dt: number) {
  for (let i = scorePops.length - 1; i >= 0; i--) {
    const p = scorePops[i];
    p.t += dt;
    p.sprite.position.y = HOOP.rim.y + 0.9 + p.t * 0.45;
    p.sprite.material.opacity = Math.min(1, (2 - p.t) / 0.5);
    if (p.t < 2) continue;
    office.group.remove(p.sprite);
    disposeSprite(p.sprite);
    scorePops.splice(i, 1);
  }
}

/** Every frame: the ball flies on (or goes wherever whoever has it goes), and your hands and everyone's arms hold it. */
function updateBall(now: number, dt: number) {
  ball.update(now, handsOf);
  const mine = holdingBall();
  if (!mine) windFrom = 0;
  me.holdBall(mine);
  hands.holdBall(mine);
  hands.windUp(windFrom ? meter((now - windFrom) / 1000) : 0);
  for (const [id, r] of remotes) r.person.holdBall(ball.holder === id);
  updateScorePops(dt);
  renderShotMeter(now);
}

/** The wind-up meter over the hint, while you hold E: a green band where the shot drops in, when you're shooting at the hoop. */
let meterKey = '';
function renderShotMeter(now: number) {
  const on = windFrom > 0 && !modalOpen();
  const at = on ? meter((now - windFrom) / 1000) : 0;
  const sweet = on && shotAim().ideal !== null;
  const k = `${on}|${sweet}|${at.toFixed(3)}`;
  if (k === meterKey) return;
  meterKey = k;
  const el = $('shot-meter');
  el.classList.toggle('hidden', !on);
  el.classList.toggle('aimed', sweet);
  el.style.setProperty('--at', String(at));
  el.style.setProperty('--sweet', String(SWEET.at));
  el.style.setProperty('--width', String(SWEET.width));
}

/** With the ball in your hands: how to shoot, and how to put it down. */
function ballHint(): Hint {
  const first = player.view === 'first';
  const n = performance.now() - streakAt < STREAK_PAUSE ? streak : 0;
  return {
    k: `${n}|${first}|${!!windFrom}`,
    parts: [
      h('span.title', {}, t('main.ballInHand')),
      n > 1 ? aside(t('main.inARow', { n })) : '',
      windFrom ? aside(t('main.letGoGreen')) : key(first ? t('main.keyEClick') : 'E', t('main.holdToShoot')),
      key('Q', t('main.dropIt')),
    ],
  };
}

/** In first person, a ball at your feet is yours to pick up without looking right at it. */
function ballAtFeet(): Interactable | null {
  const it = ball.interactable;
  if (it.off) return null;
  const p = ball.at;
  return Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 1.1 && p.y - player.pos.y < 1.2 && p.y - player.pos.y > -0.5 ? it : null;
}

// ---- Carrying an issue card ------------------------------------------------------------------------
function setCarrying(card: CarriedIssue | null) {
  if ((card?.issue ?? 0) === (carrying?.issue ?? 0)) return;
  carrying = card;
  me.carry(card);
  hands.carry(card);
  net.send({ t: 'carry', issue: card?.issue, title: card?.title });
  carriedOff = [...offBoard()].join(',');
  renderIssuesBoard();
  hintKey = '';
}

/** ✋ in an issue's window, or E at its note on the board: its card comes off the board and into your hands. */
function pickUp(it: GhIssue) {
  closeAllModals();
  dropBall();
  if (carrying?.issue === it.number) return;
  if (carrying) toast(t('notices.cardWentBack', { issue: carrying.issue }));
  setCarrying({ issue: it.number, title: it.title });
  sound.paper();
  toast(t('notices.cardTaken', { issue: it.number }));
}

/** Q, or E at the issues board: the card goes back where it came from. */
function putBack() {
  if (!carrying) return;
  toast(t('notices.cardBack', { issue: carrying.issue }));
  setCarrying(null);
  sound.paper();
}

/**
 * E with a card in your hands: an empty desk hires a worker for the issue (with the prompt 🤖 Hand
 * to a worker uses), an agent at a desk gets it as its next prompt, the queue board queues it, and
 * the issues board takes it back (or swaps it for the `note` you point at there). False when it's none
 * of those, so E does what it always does there.
 */
function dropCard(it: Interactable, card: CarriedIssue, note: GhIssue | null): boolean {
  if (it.kind === 'issues') {
    if (note) pickUp(note);
    else putBack();
    return true;
  }
  const prompt = issuePrompt({ number: card.issue, title: card.title });
  if (it.kind === 'queue') {
    if (onQueue(card.issue)) toast(t('notices.cardQueued', { issue: card.issue }), 'warn');
    else {
      const { provider, model, effort } = officeChoice(store.project);
      net.send({ t: 'queue.add', prompt, title: `#${card.issue} ${card.title}`, issue: card.issue, provider, model, effort });
      putDown();
    }
    return true;
  }
  // At the meeting room: a meeting about it, and the card goes back up on the board.
  if (it.kind === 'meeting' || (it.kind === 'desk' && it.deskId && DESK_BY_ID.get(it.deskId)?.room && !store.workerAtDesk(it.deskId))) {
    putBack();
    showMeeting(issueMeeting(card.issue, card.title));
    return true;
  }
  if (it.kind !== 'desk' || !it.deskId) return false;
  const w = store.workerAtDesk(it.deskId);
  const why = w ? cantTakeCard(w) : hiringPaused() ? t('notices.budgetSpent') : '';
  if (why) toast(why, 'warn');
  else if (w) {
    net.send({ t: 'worker.prompt', workerId: w.id, prompt, issue: card.issue });
    putDown();
  } else if (!officeIsFull()) {
    const { provider, model, effort } = officeChoice(store.project);
    hire(it.deskId, prompt, !!store.project?.branch && worktreePref(), provider, model, effort, card.issue);
    putDown();
  }
  return true;
}

/** The card left your hands for a desk or the queue (the office says who took it). */
function putDown() {
  setCarrying(null);
  sound.paper();
}

function onQueue(issue: number): boolean {
  const t = store.taskForIssue(issue);
  return !!t && t.status !== 'done';
}

/** Why the worker at a desk can't be handed an issue card right now, or '' when it can. */
function cantTakeCard(w: WorkerInfo): string {
  if (w.kind === 'shell') return t('notices.workerIsShell', { name: w.name });
  if (isAsleep(w.status)) return t('notices.workerAsleep', { name: w.name });
  if (w.status === 'needs_input') return t('notices.workerWaiting', { name: w.name });
  return '';
}

// ---- Sitting ----------------------------------------------------------------------------------------
/** The free place on a seat nearest you, or null when everyone else on your floor has taken them all. */
function freePlace(seat: SeatDef): SeatPlace | null {
  const taken = new Set<string>();
  for (const p of store.peers.values()) if (p.seat && p.id !== store.you && store.onMyFloor(p)) taken.add(p.seat);
  let best: SeatPlace | null = null;
  let bestD = Infinity;
  for (let i = 0; i < seat.places.length; i++) {
    const place = seatPlace(seat, i);
    const d = Math.hypot(place.x - player.pos.x, place.z - player.pos.z);
    if (!taken.has(place.key) && d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return best;
}

/** Someone else's screen is up on the TV. */
function tvShowing(): boolean {
  return currentShares().some(([who]) => who !== 'You');
}

/** E at the TV (or on the couch facing it): a shared screen full screen, else the website on it up close, else share yours. */
function watchTv() {
  if (!currentShares().length && store.tvBrowser) tvViewer.show();
  else watchShare();
}

/** E at a seat: sit down on it. Sitting there already, get up, or on the couch facing the TV, watch it. */
function useSeat(seatId: string) {
  const seat = SEATING_BY_ID.get(seatId);
  if (!seat) return;
  if (player.seat?.seatId === seatId) {
    // On a slot machine's stool, E plays it (again): it never gets you up, Esc or walking off does.
    if (seat.play === 'slots' && seat.spot !== undefined) playSlots(seat.spot);
    else if (seat.tv && (tvShowing() || store.tvBrowser)) watchTv();
    else if (seat.game) arcade.play();
    else if (seat.play === 'roulette') playRoulette();
    else if (seat.bar) showBar();
    // At the poker table E doesn't get you up: you're playing (walk off to stand up, Esc to leave).
    else if (seat.play === 'poker') return;
    else standUp();
    return;
  }
  const place = freePlace(seat);
  if (!place) {
    toast(t('notices.noRoomOnSeat', { seat: seatNoun(seat) }), 'warn');
    return;
  }
  player.sit(place);
  me.sit(place.hips);
  net.send({ t: 'sit', seat: place.key });
  if (seat.play === 'roulette') playRoulette();
  // The couch in front of the TV is where you watch whoever's sharing, or the website on it.
  if (seat.tv && (tvShowing() || store.tvBrowser)) watchTv();
  // Sitting down at a slot machine is to play it.
  if (seat.play === 'slots' && seat.spot !== undefined) playSlots(seat.spot);
}

function standUp() {
  player.stand();
  gotUp();
}

/** On your feet again, by E or by walking off. */
function gotUp() {
  // Up off a slot machine's stool: it's kept for you a while.
  if (slotter.active) slotter.stop('away');
  me.sit(null);
  net.send({ t: 'sit' });
}
player.onStand = gotUp;

/** What you're sitting on, so it's what E is about unless you're looking at something else. */
function mySeat(): Interactable | null {
  const id = player.seat?.seatId;
  return (id && usable()[0].find((it) => it.kind === 'seat' && it.seatId === id)) || null;
}

// ---- The gong -------------------------------------------------------------------------------------
let lastHit = 0;
/** E at the gong. The office rings it for everyone on the floor, you included (see gongRang). */
function hitGong() {
  const now = performance.now();
  if (now - lastHit < 500) return;
  lastHit = now;
  net.send({ t: 'gong' });
}

/** Where confetti comes from over a desk: above the worker's head. */
function burstOver(deskId: string, n: number) {
  const d = DESK_BY_ID.get(deskId);
  if (d) confetti.burst(d.x, 2.3, d.z, n);
}

/** Where a worker at `desk` climbs up to dance, in the frame of whatever it sits or stands in. */
function stageOf(desk: DeskView, model: Worker): Stage {
  const seat = model.root.parent!;
  seat.updateWorldMatrix(true, false);
  desk.stage.updateWorldMatrix(true, false);
  const m = seat.matrixWorld.clone().invert().multiply(desk.stage.matrixWorld);
  const pos = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  m.decompose(pos, turn, new THREE.Vector3());
  const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
  return { pos, yaw: Math.atan2(ahead.x, ahead.z) };
}

/** A pull request merged: every worker awake on the floor gets up on its desk and dances. */
function danceParty() {
  for (const [id, v] of workerViews) {
    const desk = office.desks.get(v.deskId);
    if (desk && !isAsleep(store.workers.get(id)?.status ?? 'offline')) v.model.dance(stageOf(desk, v.model));
  }
  // The board agents still waiting to be asked, too.
  for (const a of idleAgents) if (a.view.vacancy.visible) a.model.dance(stageOf(a.view, a.model));
}

/** Where confetti rains from downstairs over (x, z): the ceiling, or under the loft, the underside of its floor. */
function ceilingOver(x: number, z: number): number {
  const loft = x > LOFT.minX && x < LOFT.maxX && z > LOFT.minZ && z < LOFT.maxZ;
  return loft ? LOFT.y - 0.35 : WALL_HEIGHT - 0.1;
}
/** Confetti a square meter of floor gets when a pull request merges. */
const CONFETTI_DENSITY = 3.5;
const floorArea = (a: Area) => (a.maxX - a.minX) * (a.maxZ - a.minZ);

/** Someone hit the gong, a pull request merged (a dance party under a confetti rain), or the queue emptied (a party). */
function gongRang(why: GongWhy, pr?: number) {
  office.gong.strike(why === 'hit' ? 0.7 : 1);
  sound.gong(why);
  const top = office.gong.top;
  if (why === 'merged') {
    // Confetti rains down all over the floor, and pops over the desk the PR came from while its worker's still there.
    confetti.rain(FLOOR, floorArea(FLOOR) * CONFETTI_DENSITY, 3, ceilingOver);
    confetti.rain(LOFT, floorArea(LOFT) * CONFETTI_DENSITY, 3, () => LOFT.y + LOFT.height - 0.1);
    const it = store.pulls.items.find((p) => p.number === pr);
    const w = pr === undefined ? undefined : workerForPull(store.workers.values(), it ?? { number: pr, headRefName: '' });
    if (w && workerViews.has(w.id)) burstOver(w.deskId, 220);
    else confetti.burst(top.x, top.y, top.z, 220);
    danceParty();
  } else if (why === 'queue') {
    // Three strokes (sound.gong plays them): a burst at the gong, then every desk, then a cannon.
    confetti.burst(top.x, top.y, top.z, 160);
    setTimeout(() => {
      office.gong.strike(0.85);
      for (const [id, v] of workerViews) {
        burstOver(v.deskId, 120);
        if (!isAsleep(store.workers.get(id)?.status ?? 'offline')) v.model.cheer(4);
      }
    }, 850);
    setTimeout(() => {
      office.gong.strike(1.2);
      confetti.burst(top.x, top.y, top.z, 450, 1.5);
    }, 1700);
  }
}

// ---- Interaction targeting & hint -----------------------------------------------------------------
let target: Interactable | null = null;
let hintKey = '';

function pickTarget(): Interactable | null {
  // Everything you can use is upstairs; down on the street you're under it all (but for the lobby's elevator).
  if (player.pos.y < -SLAB - 1 && !inTheLobby()) return null;
  let best: Interactable | null = null;
  let bestD = Infinity;
  for (const list of usable()) {
    for (const it of list) {
      if (it.off) continue;
      // Up on the loft, or down underneath it.
      if (Math.abs((it.y ?? 0) - player.pos.y) > 1.5) continue;
      const d = Math.hypot(it.x - player.pos.x, it.z - player.pos.z);
      if (d < it.radius && d < bestD) {
        best = it;
        bestD = d;
      }
    }
  }
  return best;
}

function key(k: string, label: string) {
  return h('span', {}, h('span.key', {}, k), label);
}

/** Secondary text in the hint bar. */
function aside(text: string) {
  return h('span', { style: 'opacity:.75;font-weight:600' }, text);
}

interface Hint {
  /** Changes whenever the hint needs redrawing. */
  k: string;
  parts: (HTMLElement | string)[];
}

function renderHint() {
  const el = $('hint');
  if (hanger.active && !modalOpen()) return renderHangHint(el);
  if (climber.active && !modalOpen()) return renderClimbHint(el);
  if (skydiver.active && !modalOpen()) return renderSkydiveHint(el);
  if (jumpSpot && !modalOpen()) return renderJumpHint(el, jumpSpot);
  if (golf.active && !modalOpen()) return renderGolfHint(el);
  if (darter.active && !modalOpen()) return renderDartsHint(el);
  if (cueist.active && !modalOpen()) return renderPoolHint(el);
  if (blackjack.active && !modalOpen()) return renderBlackjackHint(el);
  if (slotter.active && !modalOpen()) return renderSlotsHint(el);
  if (roulettePlayer.active && !modalOpen()) return renderRouletteHint(el);
  const withBall = holdingBall();
  const emoting = me.emoteLooping ? me.emoteId : null;
  if ((!target && !carrying && !withBall && !emoting) || modalOpen()) {
    if (hintKey) {
      el.classList.add('hidden');
      hintKey = '';
    }
    return;
  }
  const hint = withBall ? ballHint() : carrying ? carryHint(carrying, target) : target ? hintFor(target) : emoteHint(emoting!);
  const k = `${withBall ? 'ball!' : `${target?.kind}${target?.deskId ?? ''}`}|${carrying?.issue ?? ''}|${hint.k}|${emoting ?? ''}`;
  if (k === hintKey) return;
  hintKey = k;
  el.replaceChildren(...(emoting ? withStop(hint.parts) : hint.parts));
  el.classList.remove('hidden');
}

/** The hint bar while your looping emote plays and there's nothing else to say. */
function emoteHint(id: EmoteId): Hint {
  const e = EMOTE_BY_ID.get(id)!;
  return { k: id, parts: [h('span.title', {}, `${e.emoji} ${emoteLabel(e)}`)] };
}

/** While your looping emote plays, X stops it: that's what the X in the hint bar says, instead of what X does here otherwise. */
function withStop(parts: (HTMLElement | string)[]): (HTMLElement | string)[] {
  const stop = key('X', t('menus.emoteStop'));
  const isX = (p: HTMLElement | string) => typeof p !== 'string' && p.querySelector('.key')?.textContent === 'X';
  return parts.some(isX) ? parts.map((p) => (isX(p) ? stop : p)) : [...parts, stop];
}

/** What the hint bar says about the thing you're facing. */
function hintFor(it: Interactable): Hint {
  const title = (text: string) => h('span.title', {}, text);
  const board = (name: string): Hint => ({ k: '', parts: [title(name), key('E', t('main.open'))] });
  switch (it.kind) {
    case 'desk':
      return it.deskId ? deskHint(it.deskId) : { k: '', parts: [] };
    case 'station':
      return it.deskId ? stationHint(it.deskId) : { k: '', parts: [] };
    case 'issues':
      if (aimedNote) return { k: String(aimedNote.number), parts: [title(clip(`📌 #${aimedNote.number} ${aimedNote.title}`, 60)), key('E', t('main.takeIt')), key('O', t('main.readIt'))] };
      return issuesTex.hasNotes ? { k: 'notes', parts: [title(t('main.issuesBoard')), key('E', t('main.open')), aside(t('main.pointAtNote'))] } : board(t('main.issuesBoard'));
    case 'pulls':
      return board(t('main.pullsBoard'));
    case 'services':
      return board(t('main.servicesBoard'));
    case 'machine':
      return board(t('main.machineMonitor'));
    case 'queue': {
      const n = store.queue.tasks.filter((task) => task.status !== 'done').length;
      return { k: String(n), parts: [title(`${t('main.taskQueue')}${n ? ` · ${n}` : ''}`), key('E', t('main.open'))] };
    }
    case 'tv': {
      const any = currentShares().length > 0;
      const site = !any && store.tvBrowser;
      if (site) return { k: `site|${site.title}`, parts: [title(t('main.officeTv')), aside(site.title || site.url), key('E', t('main.useWebsite'))] };
      return { k: String(any), parts: [title(t('main.officeTv')), key('E', t(any ? 'main.watchFull' : 'main.shareYourScreen'))] };
    }
    case 'coffee': {
      const buzzed = caffeine.buzzed(performance.now() / 1000);
      return { k: String(buzzed), parts: [title(t('main.coffee')), key('E', t(buzzed ? 'main.anotherCup' : 'main.grabCup'))] };
    }
    case 'smoke':
      return smoking
        ? { k: smoking, parts: [title(t('main.ashtray')), key('E', t('main.stubOut'))] }
        : { k: '', parts: [title(t('main.ashtray')), key('E', t('main.smokeBreak')), key('F', t('main.smokeJoint'))] };
    case 'gong':
      return { k: '', parts: [title(t('main.gong')), aside(t('main.gongNote')), key('E', t('main.bangIt'))] };
    case 'golf': {
      const other = teeTaken();
      if (other) return { k: `taken|${other}`, parts: [title(t(bunker.on ? 'main.minigolfTee' : 'main.golfTee')), aside(t('main.teeingOff', { name: clip(other, 24) }))] };
      if (bunker.on) {
        // Mini golf in the bunker: your round so far, or your best.
        const r = putter.card;
        const about = r.strokes && !r.holed ? puttRoundText(r) : r.best ? t('main.minigolfBest', { n: r.best }) : '';
        return { k: `putt|${about}`, parts: [title(t('main.minigolfTee')), ...(about ? [aside(about)] : []), key('E', t(r.strokes && !r.holed ? 'main.golfCarryOn' : 'main.minigolfPutt'))] };
      }
      // A round you stepped away from: back up, and you carry on with it.
      const round = golf.card;
      if (round.shots && !round.last?.holed) {
        const score = roundText(round);
        return { k: `round|${score}`, parts: [title(t('main.golfTee')), aside(score), key('E', t('main.golfCarryOn'))] };
      }
      const { best, holes } = golfRecord();
      const about = [holes ? t('main.holesInOne', { n: holes }) : '', best !== null ? t('main.yourBest', { distance: pinText(best) }) : t('main.pinOut', { m: Math.round(PIN_DISTANCE) })].filter(Boolean).join(' · ');
      return { k: about, parts: [title(t('main.golfTee')), aside(about), key('E', t('main.teeOff'))] };
    }
    case 'darts': {
      const d = store.darts;
      const g = d.game;
      const full = d.lobby.length >= MAX_PLAYERS && d.lobby.every((s) => s.peer && s.peer !== store.you);
      const about = g && !g.over ? t('main.dartsPlaying', { names: clip(g.players.map((p) => p.name).join(', '), 40), mode: g.mode }) : d.lobby.length ? t('main.dartsAtBoard', { n: d.lobby.length }) : t('main.dartsAbout');
      return { k: `${about}|${full}`, parts: [title(t('main.dartboard')), aside(about), full ? aside(t('main.dartsFull')) : key('E', t('main.playDarts'))] };
    }
    case 'pool': {
      const d = store.pool;
      const g = d.game;
      const full = d.lobby.length >= POOL_PLAYERS && !d.lobby.some((s) => s.id === store.you || s.away);
      const about =
        g && !g.over
          ? isSolo(g)
            ? t('main.poolSoloPlaying', { a: clip(g.players[0].name, 30) })
            : t('main.poolPlaying', { a: clip(sideName(g.players, 0), 30), b: clip(sideName(g.players, 1), 30) })
          : d.lobby.length
            ? t('main.poolAtTable', { n: d.lobby.length })
            : t('main.poolAbout');
      return { k: `${about}|${full}`, parts: [title(t('main.poolTable')), aside(about), full ? aside(t('main.poolFull')) : key('E', t('main.playPool'))] };
    }
    case 'crash': {
      const c = store.crash;
      const me = myCrashBet(c, store.you);
      const about =
        c.phase === 'running' ? t('main.crashRunning', { n: c.players.length })
        : c.phase === 'betting' ? t('main.crashBetting', { n: c.players.length })
        : c.phase === 'crashed' && c.crash !== null ? t('main.crashCrashed', { m: multText(c.crash) })
        : t('main.crashAbout');
      return { k: `${about}|${!!me}`, parts: [title(t('main.crash')), aside(about), key('E', t(me && c.phase === 'running' && me.out === undefined ? 'main.crashCashOut' : 'main.crashPlay'))] };
    }
    case 'plinko': {
      const falling = store.plinkoBalls.filter((b) => performance.now() - b.start < plinkoFallMs(b.ball.rows)).length;
      const about = falling ? t('main.plinkoFalling', { n: falling }) : t('main.plinkoAbout');
      return { k: about, parts: [title(t('main.plinko')), aside(about), key('E', t('main.plinkoPlay'))] };
    }
    case 'market': {
      const m = store.market;
      const n = store.marketMine.length;
      const about = n ? t('main.marketYours', { symbol: m.symbol, price: marketPriceText(m.price), n }) : t('main.marketAbout', { symbol: m.symbol, price: marketPriceText(m.price) });
      return { k: about, parts: [title(t('main.market')), aside(about), key('E', t('main.marketPlay'))] };
    }
    case 'jukebox': {
      const j = store.jukebox;
      const what = j.on ? trackTitle(j) : '';
      return { k: `${j.on}|${what}`, parts: [title(t('main.jukebox')), aside(j.on ? `♪ ${clip(what, 40)}` : t('main.off')), key('E', t(j.on ? 'main.changeSong' : 'main.putOnSong'))] };
    }
    case 'cabinet': {
      const c = store.cabinet;
      const f = store.cabinetFrame;
      if (c.player && c.player.id !== store.you) {
        const who = c.player.name;
        return { k: `${who}|${f?.score}`, parts: [title(t('main.arcade')), aside(`${t('main.playing', { name: clip(who, 24) })}${f ? ` · ${scoreText(f.score)}` : ''}`), key('E', t('main.watch'))] };
      }
      const left = cabinet.leftAt;
      const best = c.scores[0];
      const about = left !== null ? t('main.gamePaused', { score: scoreText(left) }) : best ? `🏆 ${clip(best.name, 24)} · ${scoreText(best.score)}` : t('main.noHighScore');
      return { k: `${left}|${best?.name}|${best?.score}`, parts: [title(`🕹️ ${GAME}`), aside(about), key('E', t(left !== null ? 'main.carryOn' : 'main.play'))] };
    }
    case 'snake': {
      const s = store.snake;
      const f = store.snakeFrame;
      if (s.player && s.player.id !== store.you) {
        const who = s.player.name;
        return { k: `${who}|${f?.score}`, parts: [title(`🐍 ${SNAKE_GAME}`), aside(`${t('main.playing', { name: clip(who, 24) })}${f ? ` · ${scoreText(f.score)}` : ''}`), key('E', t('main.watch'))] };
      }
      const best = s.scores[0];
      const about = best ? `🏆 ${clip(best.name, 24)} · ${scoreText(best.score)}` : t('main.noHighScore');
      return { k: `${best?.name}|${best?.score}`, parts: [title(`🐍 ${SNAKE_GAME}`), aside(about), key('E', t('main.play'))] };
    }
    case 'aquarium': {
      const a = aquarium.hint();
      return { k: a.k, parts: [title(t('aquarium.title')), aside(a.about), key('E', t('aquarium.feed'))] };
    }
    case 'bookshelf': {
      const names = [...store.peers.values()].filter((p) => p.reading && p.id !== store.you && store.onMyFloor(p)).map((p) => p.name).join(', ');
      return { k: names, parts: [title(t('main.bookshelf')), aside(names ? t('main.reading', { names: clip(names, 40) }) : t('main.projectDocs')), key('E', t('main.readDocs'))] };
    }
    case 'whiteboard': {
      const names = store.drawing.flatMap((id) => (id === store.you ? [] : (store.peers.get(id)?.name ?? []))).join(', ');
      return { k: names, parts: [title(t('main.whiteboard')), aside(names ? t('main.drawing', { names: clip(names, 40) }) : t('main.drawTogether')), key('E', t(names ? 'main.joinIn' : 'main.draw'))] };
    }
    case 'meeting': {
      const m = store.meeting.current;
      const p = m && MEETING_PATTERNS[m.pattern];
      const what = !m || !p ? t('main.free') : m.status === 'running' ? `${p.icon} ${patternLabel(m.pattern)} · ${meetingStage(m)}` : `${p.icon} ${patternLabel(m.pattern)} ${t(m.status === 'done' ? 'main.meetingDone' : 'main.meetingHalted')}`;
      return { k: what, parts: [title(t('main.meetingRoom')), aside(clip(what, 50)), key('E', t(m?.status === 'running' ? 'main.seeHowGoing' : m ? 'main.seeOrCall' : 'main.callMeeting'))] };
    }
    case 'elevator': {
      if (inTheLobby()) return { k: 'lobby', parts: [title(t('lobby.elevator')), aside(t('lobby.elevatorAside')), key('E', t('lobby.chooseFloor'))] };
      const f = store.currentFloor();
      const n = store.floors.length;
      return { k: `${f?.name}|${n}`, parts: [title(t('main.elevator')), f ? aside(t('main.floors', { floor: f.name, n })) : '', key('E', t(n > 1 ? 'main.chooseFloor' : 'main.floorsProjects'))] };
    }
    case 'decor': {
      const d = store.decor.find((x) => x.id === it.decorId);
      return { k: `${d?.title}|${d?.by}|${d?.on}`, parts: [title(`🖼️ ${d?.title || t('main.aPicture')}`), d ? aside(t(d.on === 'desk' ? 'main.placedBy' : 'main.hungBy', { name: d.by })) : '', key('E', t('main.lookCloser'))] };
    }
    case 'seat': {
      const seat = SEATING_BY_ID.get(it.seatId ?? '');
      if (!seat) return { k: '', parts: [] };
      if (seat.play === 'poker') {
        const n = store.poker.seats.filter(Boolean).length;
        if (player.seat?.seatId === seat.id) return { k: `${seat.id}|poker`, parts: [title(seatLabel(seat)), key('Esc', t('main.pokerLeaveTable')), key('W A S D', t('main.pokerStandUp'))] };
        return { k: `${seat.id}|poker|${n}|${!freePlace(seat)}`, parts: [title(seatLabel(seat)), aside(n ? t('main.pokerAt', { n }) : t('main.pokerAbout')), !freePlace(seat) ? aside(t('main.noRoom')) : key('E', t('main.sitDown'))] };
      }
      if (player.seat?.seatId === seat.id) {
        const tv = !!seat.tv && tvShowing();
        const use = tv ? t('main.watchTv') : seat.game ? t('main.playMinesweeper') : seat.bar ? t('main.orderDrink') : '';
        return { k: `${seat.id}|sitting|${tv}`, parts: [title(seatLabel(seat)), aside(t('main.sitting')), ...(use ? [key('E', use), key('W A S D', t('main.getUp'))] : [key('E', t('main.getUp'))])] };
      }
      const full = !freePlace(seat);
      return { k: `${seat.id}|${full}`, parts: [title(seatLabel(seat)), seat.game ? aside(t('main.minesweeperOn')) : '', full ? aside(t('main.noRoom')) : key('E', t('main.sitDown'))] };
    }
    case 'ladder': {
      const up = floorThere(1)?.name;
      const down = floorThere(-1)?.name;
      const where = [up && `⬆ ${up}`, down && `⬇ ${down}`].filter(Boolean).join(' · ');
      return { k: where, parts: [title(t('main.ladder')), aside(where || t('main.noOtherFloors')), key('E', t('main.climbOn'))] };
    }
    case 'pole': {
      if (office.stack.polesGoDown()) {
        const down = floorThere(-1)?.name;
        return { k: `down|${down}`, parts: [title(t('main.firePole')), aside(down ? t('main.downTo', { floor: down }) : t('main.downBelow')), key('E', t('main.slideDown'))] };
      }
      const up = floorThere(1)?.name;
      return { k: `landing|${up}`, parts: [title(t('main.firePole')), aside(up ? t('main.comesDownFrom', { floor: up }) : t('main.comesDownAbove')), key('E', t('main.twirl'))] };
    }
    case 'hatch': {
      const down = !deep;
      return { k: String(down), parts: [title(t('bunker.common.ladder')), aside(t(down ? 'bunker.common.ladderDown' : 'bunker.common.ladderUp')), key('E', t(down ? 'bunker.common.climbDown' : 'bunker.common.climbUp'))] };
    }
    case 'bunker':
      return it.station ? { k: it.station, parts: [title(stationTitle(it.station)), key('E', t('bunker.common.use'))] } : { k: '', parts: [] };
    case 'bank': {
      const c = chips.state.credit;
      const what = c ? t('main.bankOwed', { owed: c.owed.toLocaleString(slotsLocale()), wait: workTime(creditWork(c.owed)) }) : t('main.bankCredit');
      return { k: what, parts: [title(t('main.bank')), aside(what), key('E', t(c ? 'main.bankLook' : 'main.askCredit'))] };
    }
    case 'shop':
      return { k: '', parts: [title(t('main.shop')), aside(t('main.shopWhat')), key('E', t('main.shopBrowse'))] };
    case 'bar': {
      const cut = booze.cutOff(performance.now() / 1000);
      return { k: String(cut), parts: [title(t(downstairs ? 'main.casinoBar' : 'main.skyBar')), aside(t(cut ? 'main.hadEnough' : 'main.onTheHouse')), key('E', t(cut ? 'main.askWater' : 'main.orderDrink'))] };
    }
    case 'dj': {
      const f = djFrame(djAt());
      const what = t(f.part === 'drop' ? 'main.djDrop' : f.part === 'build' ? 'main.djBuild' : f.part === 'breakdown' ? 'main.djBreakdown' : 'main.djMixing');
      return { k: what, parts: [title('🎧 DJ Merge Conflict'), aside(t('main.djGenre', { what })), key('E', t('main.airHorn'))] };
    }
    case 'ball':
      return { k: String(ball.still), parts: [title(t('main.basketball')), ball.still ? aside(t('main.shootHoops')) : '', key('E', t(ball.still ? 'main.pickUp' : 'main.catchIt'))] };
    case 'dog': {
      const doing = dog.doing(
        (id) => store.workers.get(id)?.name,
        (id) => (id === store.you ? 'you' : store.peers.get(id)?.name),
      );
      return { k: `${dog.name}|${doing}`, parts: [title(`🐶 ${dog.name}`), doing ? aside(doing) : '', key('E', t('main.pet'))] };
    }
    case 'cat': {
      const doing = cat.doing();
      return { k: `${cat.name}|${doing}`, parts: [title(`🐱 ${cat.name}`), doing ? aside(doing) : '', key('E', t('main.pet'))] };
    }
  }
}

/** With an issue card in your hands: what E does with it here, and how to put it back. */
function carryHint(card: CarriedIssue, it: Interactable | null): Hint {
  const parts = (...mid: (HTMLElement | string)[]) => [h('span.title', {}, t('main.cardInHand', { issue: card.issue })), ...mid, key('Q', t('main.putItBack'))];
  if (it?.kind === 'issues') return aimedNote ? { k: String(aimedNote.number), parts: parts(key('E', t('main.swapFor', { issue: aimedNote.number }))) } : { k: '', parts: parts(key('E', t('main.pinBack'))) };
  if (it?.kind === 'ball') return { k: 'ball', parts: parts(aside(t('main.handsFull'))) };
  if (it?.kind === 'queue') {
    const on = onQueue(card.issue);
    return { k: String(on), parts: parts(on ? aside(t('main.alreadyQueued')) : key('E', t('main.putOnQueue'))) };
  }
  if (it?.kind === 'meeting' || (it?.kind === 'desk' && it.deskId && DESK_BY_ID.get(it.deskId)?.room && !store.workerAtDesk(it.deskId))) {
    return { k: 'meeting', parts: parts(key('E', t('main.meetingAbout'))) };
  }
  if (it?.kind === 'desk' && it.deskId) {
    const w = store.workerAtDesk(it.deskId);
    if (!w) {
      const paused = hiringPaused();
      return { k: String(paused), parts: parts(paused ? h('span.cost', {}, t('main.budgetSpent')) : key('E', t('main.hireForIt'))) };
    }
    const why = cantTakeCard(w);
    return { k: w.id + w.status + why, parts: parts(why ? aside(why) : key('E', t('main.handTo', { name: w.name }))) };
  }
  // Anything else works as usual, card in hand.
  if (it) {
    const rest = hintFor(it);
    return { k: rest.k, parts: parts(...rest.parts) };
  }
  return { k: '', parts: parts(aside(t('main.takeItTo'))) };
}

function deskHint(deskId: string): Hint {
  const w = store.workerAtDesk(deskId);
  if (!w && DESK_BY_ID.get(deskId)?.room) return { k: 'room', parts: [h('span.title', {}, t('main.deskFree', { desk: deskLabel(DESK_BY_ID.get(deskId)!) })), key('E', t('main.callMeeting'))] };
  if (!w) {
    const paused = hiringPaused();
    const m = store.machine;
    const full = officeFull(m);
    return {
      k: `${paused}|${full}|${m.workers}|${m.limit}|${!!m.pressure}`,
      parts: [
        h('span.title', {}, t('main.deskEmpty', { desk: deskLabel(DESK_BY_ID.get(deskId)!) })),
        ...(full
          ? [h('span.cost', {}, t('main.officeFull', { workers: m.workers, limit: m.limit ?? 0 }))]
          : [
              m.pressure ? h('span.cost', { title: t('main.pressureTitle', { why: m.pressure }) }, t('main.pressure')) : '',
              ...(paused ? [h('span.cost', {}, t('main.budgetSpent'))] : [key('E', t('main.hire')), key('P', t('main.hireWithTask'))]),
              key('B', t('main.shell')),
            ]),
      ],
    };
  }
  const doing = w.activity ? clip(w.activity, 48) : '';
  const workerProvider = w.kind === 'agent' ? resolvedProvider(w.provider, store.project) : undefined;
  const spent = w.kind === 'agent' && w.usage ? usageLabel(w.usage, workerProvider) : '';
  const shell = w.kind === 'shell';
  return {
    k: w.status + w.id + (w.pr?.number ?? '') + (w.prOpening ? '!' : '') + doing + spent,
    parts: [
      h('span.title', {}, `${w.name} · ${STATUS_LABEL[w.status]}`),
      doing ? aside(doing) : '',
      spent ? h('span.cost', { title: usageTitle(w.usage!, workerProvider) }, spent) : '',
      key('E', t('main.openTerminal')),
      key('C', t('main.changes')),
      isAsleep(w.status) ? key('R', t(shell ? 'main.restart' : 'main.resume')) : key('P', t(shell ? 'main.runCommand' : 'main.prompt')),
      w.pr ? key('O', `PR #${w.pr.number}`) : w.prOpening ? aside(t('main.openingPr')) : prReady(w) ? key('O', t('main.openPr')) : '',
      key('X', t('main.sendHome')),
    ],
  };
}

function stationHint(deskId: string): Hint {
  const kind = DESK_BY_ID.get(deskId)?.station;
  if (!kind) return { k: '', parts: [] };
  const w = store.workerAtDesk(deskId);
  const info = STATION_INFO[kind];
  if (!w) {
    const m = store.machine;
    const full = officeFull(m);
    return {
      k: `${full}|${m.workers}|${m.limit}`,
      parts: [
        h('span.title', {}, `${info.icon} ${stationAgentName(kind)}`),
        aside(info.about),
        full ? h('span.cost', {}, t('main.officeFull', { workers: m.workers, limit: m.limit ?? 0 })) : key('E', t('main.prompt')),
      ],
    };
  }
  const doing = w.activity ? clip(w.activity, 48) : '';
  const provider = resolvedProvider(w.provider, store.project);
  const spent = w.usage ? usageLabel(w.usage, provider) : '';
  return {
    k: w.status + w.id + doing + spent,
    parts: [
      h('span.title', {}, `${info.icon} ${w.name} · ${STATUS_LABEL[w.status]}`),
      doing ? aside(doing) : '',
      spent ? h('span.cost', { title: usageTitle(w.usage!, provider) }, spent) : '',
      key('E', t(isAsleep(w.status) ? 'main.wakeWithPrompt' : 'main.prompt')),
      key('O', t('main.terminal')),
      key('X', t('main.sendHome')),
    ],
  };
}

/** On the ladder: which way it goes from here, and how to get off. Down a pole: just hold on. */
function renderClimbHint(el: HTMLElement) {
  const title = (text: string) => h('span.title', {}, text);
  const l = climber.ladder;
  let k: string;
  let parts: (HTMLElement | string)[];
  if (l) {
    const up = floorThere(1)?.name;
    const down = floorThere(-1)?.name;
    const atFloor = l.y < 0.4 && l.y > -0.05;
    const busy = l.waiting || l.auto;
    k = `ladder|${up}|${down}|${atFloor}|${busy}`;
    parts = busy
      ? [title(t('main.climbing'))]
      : [title(t('main.onLadder')), up ? key('W', t('main.upTo', { floor: up })) : aside(t('main.topFloor')), key('S', down ? t('main.downToFloor', { floor: down }) : t(atFloor ? 'main.stepOff' : 'main.down')), key('E', t(atFloor ? 'main.stepOff' : 'main.letGo'))];
  } else {
    const how = climber.sliding;
    k = `pole|${how}`;
    parts = [title(how === 'twirl' ? '🚒 Wheee!' : '🚒 Wheeeeeee!')];
  }
  if (k === hintKey) return;
  hintKey = k;
  el.replaceChildren(...parts);
  el.classList.remove('hidden');
}

/** At a window or the railing: E jumps. On the way down: how to steer. */
function renderJumpHint(el: HTMLElement, spot: JumpSpot) {
  const k = `jump|${spot.kind}|${spot.window ?? ''}`;
  if (k === hintKey) return;
  hintKey = k;
  el.replaceChildren(h('span.title', {}, t(spot.kind === 'window' ? 'skydive.window' : 'skydive.railing')), key('E', t('skydive.jump')));
  el.classList.remove('hidden');
}
function renderSkydiveHint(el: HTMLElement) {
  const stage = skydiver.doing;
  const k = `skydive|${stage}`;
  if (k === hintKey) return;
  hintKey = k;
  el.replaceChildren(...(stage === 'glide' ? [h('span.title', {}, t('skydive.gliding')), key('A D', t('skydive.steer')), key('W S', t('skydive.faster'))] : [h('span.title', {}, t('skydive.falling'))]));
  el.classList.remove('hidden');
}

/** At the golf tee: how to aim and swing, or how to get back to it while the ball's out there. */
function renderGolfHint(el: HTMLElement) {
  const title = (text: string) => h('span.title', {}, text);
  const stage = golf.doing;
  const k = `golf|${stage}`;
  if (k === hintKey) return;
  hintKey = k;
  const parts =
    stage === 'watch'
      ? [title(t('main.fore')), key(t('main.keySpace'), t(putter.active ? 'main.minigolfBackToBall' : 'main.backToTee')), key(t('main.keyEsc'), t('main.golfLeave'))]
      : stage === 'charge' || stage === 'swing'
        ? [title(t('main.letGoToHit')), aside(t('main.meterNote'))]
        : [key(t('main.keySpace'), t('main.holdToSwing')), key('A D', t('main.aim')), ...(putter.active ? [] : [key('W S', t('main.loft'))]), key(t('main.keyEsc'), t('main.golfLeave'))];
  el.replaceChildren(...parts);
  el.classList.remove('hidden');
}

/** At the dartboard: how to aim and throw on your turn, whose turn it is otherwise, and how to leave. */
function renderDartsHint(el: HTMLElement) {
  const title = (text: string) => h('span.title', {}, text);
  const stage = darter.doing;
  const up = darter.thrower;
  const k = `darts|${stage}|${up?.name}|${!!up?.peer}|${darter.pulling}|${!!store.darts.game}`;
  if (k === hintKey) return;
  hintKey = k;
  const done = key(t('main.keyEsc'), t('main.dartsLeave'));
  const parts =
    stage === 'charge'
      ? [title(t('main.dartsLetGo')), aside(t('main.dartsMeterNote'))]
      : stage === 'aim'
        ? [key(t('main.keyMouse'), t('main.aim')), key(t('main.keySpace'), t('main.dartsHoldToThrow')), done]
        : stage === 'watch' || stage === 'thrown'
          ? [title(up ? t(up.peer ? 'main.dartsTheirTurn' : 'main.dartsAway', { name: clip(up.name, 24) }) : t('main.dartsYourTurn')), ...(darter.pulling ? [aside(t('main.dartsPulling'))] : []), done]
          : [title(t('main.dartboard')), aside(t(store.darts.game?.over ? 'main.dartsGameOver' : 'main.dartsPickGame')), done];
  el.replaceChildren(...parts);
  el.classList.remove('hidden');
}

/** At a slot machine: how to spin and change the bet, and how to leave. */
function renderSlotsHint(el: HTMLElement) {
  const spinning = slotter.spinning;
  const k = `slots|${spinning}`;
  if (k === hintKey) return;
  hintKey = k;
  el.replaceChildren(
    h('span.title', {}, t('main.slotsTitle')),
    spinning ? aside(t('main.slotsSpinning')) : key(t('main.keySpace'), t('main.slotsSpin')),
    key('− / +', t('main.slotsBet')),
    key(t('main.keyEsc'), t('main.slotsLeave')),
  );
  el.classList.remove('hidden');
}

/** At the roulette table: how to bet, and how to get up or leave. */
function renderRouletteHint(el: HTMLElement) {
  const k = 'roulette';
  if (k === hintKey) return;
  hintKey = k;
  el.replaceChildren(h('span.title', {}, t('main.roulette')), key(t('main.keyMouse'), t('main.rouletteBet')), aside(t('main.rouletteUnbet')), key('WASD', t('main.rouletteStepAway')), key(t('main.keyEsc'), t('main.rouletteLeave')));
  el.classList.remove('hidden');
}

/** At the pool table: how to aim and shoot on your shot, ball in hand, whose shot it is otherwise, and how to step away. */
function renderPoolHint(el: HTMLElement) {
  const title = (text: string) => h('span.title', {}, text);
  const stage = cueist.doing;
  const up = cueist.shooter;
  const hand = cueist.ballInHand;
  const k = `pool|${stage}|${up?.name}|${hand}|${!!store.pool.game}|${store.pool.game?.over}`;
  if (k === hintKey) return;
  hintKey = k;
  const done = key(t('main.keyEsc'), t('main.poolStepAway'));
  const round = key('Q', t('main.poolOtherSide'));
  const parts =
    stage === 'draw'
      ? [title(t('main.poolLetGo')), aside(t('main.poolDrawNote')), key(t('main.keyEsc'), t('main.poolCancel'))]
      : stage === 'place'
        ? [title(t('main.poolPlacing')), aside(t(hand === 'kitchen' ? 'main.poolKitchen' : 'main.poolAnywhere'))]
        : stage === 'aim'
          ? [
              ...(hand ? [title(t('main.poolBallInHand'))] : []),
              key(t('main.keyMouse'), t('main.aim')),
              key(t('main.poolDrag'), t('main.poolShoot')),
              ...(hand ? [aside(t('main.poolMoveCue'))] : []),
              round,
              done,
            ]
          : stage === 'watch' || stage === 'shot'
            ? [title(up ? t('main.poolTheirShot', { name: clip(up.name, 24) }) : t('main.poolRolling')), round, done]
            : [title(t('main.poolTable')), aside(t(store.pool.game?.over ? 'main.poolGameOver' : 'main.poolPickSides')), round, done];
  el.replaceChildren(...parts);
  el.classList.remove('hidden');
}

/** The keys for your moves at the blackjack table (see BlackjackPanel.key). */
const BJ_KEYS = [
  ['hit', '1', 'menus.bjHit'],
  ['stand', '2', 'menus.bjStand'],
  ['double', '3', 'menus.bjDouble'],
  ['split', '4', 'menus.bjSplit'],
] as const;
/** At the blackjack table: whose turn it is, your keys on yours (only the moves you have), and how to get up. */
function renderBlackjackHint(el: HTMLElement) {
  const title = (text: string) => h('span.title', {}, text);
  const d = store.blackjack;
  const turn = d.round?.turn ? d.round.players[d.round.turn.player] : undefined;
  const mine = !!turn && d.seats.some((s) => s.id === turn.id && s.peer === store.you);
  const reserved = blackjack.reserved;
  const seat = d.seats.find((o) => o.peer === store.you);
  const can = d.round && seat ? allowed(d.round, seat.id) : [];
  const k = `blackjack|${d.stage}|${turn?.name}|${mine}|${reserved}|${can}`;
  if (k === hintKey) return;
  hintKey = k;
  const done = key(t('main.keyEsc'), t('main.bjStepAway'));
  const parts = reserved
    ? [title(t('main.bjReserved', { name: clip(reserved, 24) })), done]
    : mine
      ? [title(t('main.bjYourTurn')), ...BJ_KEYS.filter(([a]) => can.includes(a)).map(([a, k, label]) => key(k, t(label))), done]
      : [title(t('main.bjTable')), aside(t(turn ? 'main.bjTheirTurn' : 'main.bjAbout', { name: clip(turn?.name ?? '', 24) })), done];
  el.replaceChildren(...parts);
  el.classList.remove('hidden');
}

function renderHangHint(el: HTMLElement) {
  const spot = hanger.spot;
  const desk = spot?.on === 'desk';
  const k = `hang|${hanger.moving}|${spot ? spot.ok : '-'}|${desk}`;
  if (k === hintKey) return;
  hintKey = k;
  const title = t(!spot ? 'main.aimAtWall' : !spot.ok ? 'main.inTheWay' : hanger.moving ? 'main.movingPicture' : desk ? 'main.standingPicture' : 'main.hangingPicture');
  el.replaceChildren(
    h('span.title', {}, title),
    key(t('main.keyClick'), t(desk ? 'main.standIt' : 'main.hang')),
    key(t('main.keyScroll'), t('main.size')),
    key(t('main.keyQR'), t(desk ? 'main.turnStanding' : 'main.turn')),
    key('Esc', t('main.cancel')),
  );
  el.classList.remove('hidden');
}

let crossKey = '';
const finePointer = window.matchMedia('(pointer: fine)').matches;
function renderCrosshair() {
  const show = player.view === 'first' && !modalOpen() && !golf.active && !darter.active && !cueist.active && !blackjack.active && !roulettePlayer.active;
  const free = show && finePointer && player.canLock && !player.locked;
  const k = `${show}|${!!target}|${free}|${relookOnKey}`;
  if (k === crossKey) return;
  crossKey = k;
  const el = $('crosshair');
  el.classList.toggle('hidden', !show);
  el.classList.toggle('on', !!target);
  el.classList.toggle('free', free);
  el.querySelector('.look-hint')!.textContent = t(relookOnKey ? 'menus.lookAroundKey' : 'menus.lookAround');
}

// ---- Reaching out ---------------------------------------------------------------------------------
let lastActSent = 0;
/** Plays the reach on your hands and your character, and shows it to everyone else. */
function reach() {
  if (player.view === 'first') hands.reach();
  me.reach();
  const now = performance.now();
  if (now - lastActSent > 120) {
    lastActSent = now;
    net.send({ t: 'act' });
  }
}

// ---- Emotes ---------------------------------------------------------------------------------------
/** The same limit the server keeps, so an emote you see yourself do is one everyone else sees too. */
const emoteLimit = new EmoteBucket();
let emoteWarnedAt = 0;
/** Plays an emote on your character and your hands, and shows it to everyone else on the floor. */
function emote(id: EmoteId) {
  const now = performance.now();
  if (!emoteLimit.take(now)) {
    if (now - emoteWarnedAt > 3000) {
      emoteWarnedAt = now;
      toast(t('notices.emoteSlow'), 'warn');
    }
    return;
  }
  me.emote(id);
  hands.emote(id);
  if (player.view === 'first') popEmoji(id);
  net.send({ t: 'emote', emote: id });
}
const emoteWheel = new EmoteWheel(emote, (open) => (player.mouseLook = !open));
$('hud').append(emoteWheel.el);

/** X while your emote plays: it eases out, for you and everyone else on the floor. */
function stopEmote() {
  me.stopEmote();
  hands.stopEmote();
  fadeEmoji();
  net.send({ t: 'emote.stop' });
}

/** The emoji popped up on the screen in first person, while it's there. */
let emojiPop: HTMLElement | null = null;

/** In first person you can't see the emoji over your head, so it pops up on the screen instead. */
function popEmoji(id: EmoteId) {
  const e = EMOTE_BY_ID.get(id)!;
  emojiPop?.remove();
  // A one-shot fades by itself at the end; a looping one stays up until it's stopped or runs out.
  const el = h(`div.emote-pop${e.loop ? '.loop' : ''}`, { style: `--secs:${e.seconds}s;--out:${EMOTE_EASE_OUT}s`, 'aria-hidden': 'true' }, e.emoji);
  el.addEventListener('animationend', () => {
    if (!e.loop || el.classList.contains('out')) el.remove();
    if (emojiPop === el && !el.isConnected) emojiPop = null;
  });
  $('hud').append(el);
  emojiPop = el;
}

function fadeEmoji() {
  emojiPop?.classList.add('out');
}

/** G opens the emote wheel (hold it and point, or tap it and click); 1–7 play one straight away. */
function emoteKey(e: KeyboardEvent): boolean {
  if (e.code === 'KeyG') {
    if (!e.repeat) emoteWheel.press();
    return true;
  }
  if (e.code === 'Escape' && emoteWheel.isOpen) {
    emoteWheel.close();
    return true;
  }
  const n = /^(?:Digit|Numpad)([1-7])$/.exec(e.code);
  if (!n) return false;
  emoteWheel.close();
  emote(EMOTES[Number(n[1]) - 1].id);
  return true;
}

/** X stops your own emote while it plays (the desk's X waits till it's over). */
function stopEmoteKey(e: KeyboardEvent): boolean {
  if (e.code !== 'KeyX' || !me.emoteId) return false;
  if (!e.repeat) stopEmote();
  return true;
}

/** Keys that use what you're facing: at a desk, each does something else (see interact). */
const DESK_KEYS = { KeyE: 'E', KeyP: 'P', KeyR: 'R', KeyX: 'X', KeyB: 'B', KeyC: 'C', KeyO: 'O' } as const;
/** F is only a use key at the ashtray (see officeKey); anywhere else it hangs a picture. */
type DeskKey = (typeof DESK_KEYS)[keyof typeof DESK_KEYS] | 'F';

function use(it: Interactable | null, key: DeskKey, note = aimedNote) {
  if (!it) return;
  reach();
  interact(it, key, note);
}

// ---- Input ----------------------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (modalOpen() || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (relookOnKey && e.key !== 'Escape' && player.canLock) player.lock();
  if (hanger.active && hangingKey(e.code)) {
    e.preventDefault();
    return;
  }
  if (stopEmoteKey(e)) return;
  // Jumping out, nothing else is in reach (WASD steer); at a window or the railing, E jumps.
  if (skydiver.active && (e.code === 'KeyE' || e.code === 'KeyF' || e.code in DESK_KEYS)) return;
  if (e.code === 'KeyE' && jumpSpot && !e.repeat) {
    skydiver.jump(jumpSpot);
    jumpSpot = null;
    return;
  }
  // On the ladder, E gets you off it (and nothing else is in reach); W, S and Space climb.
  if (climber.active && (e.code === 'KeyE' || e.code === 'KeyF' || e.code in DESK_KEYS)) {
    if (e.code === 'KeyE') climber.letGo();
    return;
  }
  // At the golf tee, Space swings and Esc puts the club back (see Golfer); E again doesn't, nothing else is in reach, and no emotes mid-swing.
  if (golf.active && (e.code === 'KeyF' || e.code === 'KeyG' || e.code in DESK_KEYS || /^(?:Digit|Numpad)[1-7]$/.test(e.code))) return;
  // At the dartboard, nothing else is in reach, and E doesn't take you out of the game: Leave or Esc
  // does, and walking off steps away (Space throws; see Darter).
  if (darter.active && (e.code === 'KeyF' || e.code === 'KeyG' || e.code in DESK_KEYS || /^(?:Digit|Numpad)[1-7]$/.test(e.code))) return;
  // At the pool table, the same: E does nothing, as it mustn't take you out of the game. Esc or walking
  // off steps away, Leave in the panel leaves (the mouse or Space shoots, Q goes round, see Cueist).
  if (cueist.active && (e.code === 'KeyF' || e.code === 'KeyG' || e.code === 'KeyQ' || e.code in DESK_KEYS || /^(?:Digit|Numpad)[1-7]$/.test(e.code))) return;
  // At the blackjack table, 1–4 play your hand and E does nothing (it would get you up mid-round): Esc
  // or walking off gets you up, your seat kept, and Leave in the panel gives it up.
  if (blackjack.active && (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'KeyG' || e.code === 'KeyQ' || e.code in DESK_KEYS || /^(?:Digit|Numpad)[1-7]$/.test(e.code))) {
    if (e.code === 'Escape') {
      blackjack.stop();
      standUp();
    } else blackjack.key(e.code);
    return;
  }
  // At a slot machine, the same: Space spins, − and + change the bet, Esc leaves it and walking off steps away (see Slotter).
  if (slotter.active && (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'KeyG' || e.code === 'KeyQ' || e.code in DESK_KEYS || /^(?:Digit|Numpad)[1-7]$/.test(e.code))) return;
  // At the roulette table, the same: E keeps you at it, Esc or Leave in the panel leaves, getting up steps away (see RoulettePlayer).
  if (roulettePlayer.active && (e.code === 'KeyF' || e.code === 'KeyG' || e.code in DESK_KEYS || /^(?:Digit|Numpad)[1-7]$/.test(e.code))) return;
  // With the ball in your hands, E winds up a shot (let go to shoot) and Q drops it.
  if (holdingBall() && (e.code === 'KeyE' || e.code === 'KeyQ')) {
    if (e.repeat) return;
    if (e.code === 'KeyE') windUp();
    else dropBall();
    return;
  }
  if (emoteKey(e)) return;
  // Not an office key, so you can whistle on the move.
  if (e.code === 'KeyL') {
    if (!e.repeat) blowWhistle();
    return;
  }
  if (officeKey(e)) player.clearKeys();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyG') emoteWheel.release();
  if (e.code === 'KeyE') letFly();
});
window.addEventListener('blur', () => (windFrom = 0));
// Like V, letting go of L stops the whistle wherever the key comes up.
window.addEventListener('keyup', (e) => e.code === 'KeyL' && stopWhistle(), true);
window.addEventListener('blur', stopWhistle);
// First person with the mouse captured, the button winds up a shot like E does (see player.onClick).
window.addEventListener('pointerup', (e) => {
  if (e.button === 0 && windFrom && player.locked) letFly();
});
// Letting go of V mutes you again, wherever the key comes up: a window or a terminal opened meanwhile,
// or another app (the browser never says the key came up there).
window.addEventListener('keyup', (e) => e.code === 'KeyV' && voice.stopTalking(), true);
window.addEventListener('blur', () => voice.stopTalking());

/** The office's own keys; false for any other key, which is left to walking and the browser. */
function officeKey(e: KeyboardEvent): boolean {
  const deskKey = DESK_KEYS[e.code as keyof typeof DESK_KEYS];
  if (deskKey) {
    // P opens a text box, which the key mustn't land in.
    if (deskKey === 'P') e.preventDefault();
    use(target, deskKey);
    return true;
  }
  switch (e.code) {
    case 'KeyT':
    case 'Enter':
      e.preventDefault();
      // With the chat turned off, it shows while you type.
      $('chat').classList.add('peek');
      $('chat-input').focus();
      return true;
    case 'Tab':
      e.preventDefault();
      hud.toggleMenu();
      return true;
    case 'KeyV':
      // Joins voice; in it, it's push to talk (let go and you're muted, above).
      if (e.repeat) return true;
      if (voice.inVoice) voice.startTalking();
      else void joinVoice();
      return true;
    case 'KeyM':
      voice.toggleMute();
      return true;
    case 'KeyH':
      openHelp();
      return true;
    case 'KeyF':
      // At the ashtray, F rolls a joint instead.
      if (target?.kind === 'smoke' && !carrying) use(target, 'F');
      else startHanging();
      return true;
    case 'KeyN':
      goToNextWaiting();
      return true;
    case 'KeyQ':
      if (!carrying) return false;
      reach();
      putBack();
      return true;
  }
  // By the character, so it's / on any keyboard layout. The search box opens without it.
  if (e.key === '/') {
    e.preventDefault();
    showSearch();
    return true;
  }
  return false;
}

/** Keys while hanging a picture. Walking, chat and voice work as usual. */
function hangingKey(code: string): boolean {
  switch (code) {
    case 'Escape':
    case 'KeyF':
      hanger.cancel();
      return true;
    case 'KeyE':
    case 'Enter':
      reach();
      hanger.place();
      return true;
    case 'BracketLeft':
    case 'Minus':
      hanger.resize(-1);
      return true;
    case 'BracketRight':
    case 'Equal':
      hanger.resize(1);
      return true;
    case 'KeyQ':
      hanger.rotate(1);
      return true;
    case 'KeyR':
      hanger.rotate(-1);
      return true;
  }
  return false;
}

/** What you last told the office you have open (see PeerInfo.doing), and whether you're reading. */
let doingSent: string | undefined;
let readingSent = false;
/** Tells everyone what you have open now, for the line under your name tag. A reconnected office has forgotten. */
function sendDoing(reconnected = false) {
  if (reconnected) {
    doingSent = undefined;
    readingSent = false;
  }
  const reading = readingNow();
  let what = doingNow();
  // The office keeps 60 UTF-16 units of it: cut it short here instead, between whole characters.
  if (what && what.length > 60) {
    let cut = '';
    for (const ch of what) {
      if (cut.length + ch.length >= 60) break;
      cut += ch;
    }
    what = `${cut}…`;
  }
  if (what === doingSent && reading === readingSent) return;
  doingSent = what;
  readingSent = reading;
  net.send({ t: 'doing', what, reading });
}
onDoingChange(() => sendDoing());

/**
 * Set when closing the last window may not have given you the mouse back, so the next key you press
 * takes it instead (a key counts for the browser, where the Esc that closed the window doesn't).
 */
let relookOnKey = false;
onModalChange((open) => {
  player.enabled = !open;
  player.clearKeys();
  sendDoing();
  // Reading off the bookshelf: an open book in your hands, and your character's.
  const reading = readingNow();
  me.read(reading);
  hands.read(reading);
  // Opening something on the way over to someone is stopping there.
  if (open && walkingTo && !trip) stopWalking();
  if (open) {
    windFrom = 0;
    emoteWheel.close();
    // A phone has no mouse to take back afterwards.
    if (finePointer) player.yieldMouse();
    else player.unlock();
    $('hint').classList.add('hidden');
  } else {
    // A tick later, so closing one window to open the next (Settings → character) doesn't grab the mouse in between.
    setTimeout(backToGame, 0);
  }
  hintKey = '';
});

/** Once the last window is closed, the game has the keyboard again and, in first person, the mouse. */
function backToGame() {
  if (modalOpen()) return;
  if (!isTyping()) canvas.focus({ preventScroll: true });
  if (!player.canLock || player.hasMouse) return;
  // The browser lets a page re-capture the mouse it let go of itself (see yieldMouse), even on Esc
  // (which it doesn't count as a click or key), and any time after a click, like one on ✕. When it
  // won't (nothing of yours opened the window, or a stricter browser), the next key you press does.
  player.lock();
  relookOnKey = true;
}
document.addEventListener('pointerlockchange', () => {
  if (player.locked) relookOnKey = false;
});

// ---- Clicking the world: use what's under the crosshair (first person) or the mouse (third) ----------
const raycaster = new THREE.Raycaster();
const CROSSHAIR = new THREE.Vector2(0, 0);
/** How close (meters from your eyes) you must be to use each kind of thing. */
const REACH: Record<InteractKind, number> = { desk: 4.5, station: 4.5, coffee: 3, issues: 9, pulls: 9, services: 9, queue: 9, tv: 10, decor: 9, smoke: 3, elevator: 4.5, gong: 3.5, dog: 3.2, cat: 3, jukebox: 4, seat: 3, whiteboard: 7, cabinet: 4, snake: 4, ladder: 3, pole: 4, meeting: 7, bar: 3.5, dj: 6, golf: 3.5, ball: 3.2, bookshelf: 4, darts: 3.2, pool: 4, crash: 9, bank: 3.5, shop: 3.5, plinko: 5, machine: 9, market: 9, hatch: 3, bunker: 3.5, aquarium: 3.5 };
const eye = new THREE.Vector3();

/** What the ray through `ndc` lands on first, whether it is within reach (plus `slack` meters), and where it hit. */
function aimedAt(ndc: THREE.Vector2, slack = 0): { it: Interactable; near: boolean; hit: THREE.Intersection } | null {
  raycaster.setFromCamera(ndc, camera);
  eye.set(player.pos.x, player.pos.y + EYE_HEIGHT, player.pos.z);
  for (const hit of raycaster.intersectObjects(downstairs && casino ? casino.pickables : deep && drugBunker ? drugBunker.pickables : upTop && roof ? roof.pickables : [office.group, dog.root, cat.root], true)) {
    let it: Interactable | undefined;
    let shown = true;
    for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
      if (!o.visible) shown = false;
      it ??= o.userData.interact as Interactable | undefined;
    }
    if (!shown) continue;
    if (!it) return null; // a wall, the floor, a plant… is in the way
    return { it, near: hit.point.distanceTo(eye) <= REACH[it.kind] + slack, hit };
  }
  return null;
}

/** The issue whose note on the issues board an aim lands on, or null (bare cork, the frame, anything else). */
function noteUnder(aim: { it: Interactable; hit: THREE.Intersection } | null): GhIssue | null {
  if (aim?.it.kind !== 'issues' || aim.hit.object !== office.boardMeshes.issues || !aim.hit.uv) return null;
  const n = issuesTex.noteAt(aim.hit.uv);
  return n === undefined ? null : (store.issues.items.find((i) => i.number === n) ?? null);
}

/** The note on the issues board under the crosshair (or, in third person, the mouse), which E takes. */
let aimedNote: GhIssue | null = null;
/** Where the mouse is over the scene, for pointing at notes in third person; null when it's off it. */
let pointer: THREE.Vector2 | null = null;
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  (pointer ??= new THREE.Vector2()).set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
});
canvas.addEventListener('pointerleave', () => (pointer = null));

player.onClick = (ndc) => {
  // At the tee, a click is you steadying the mouse to aim: nothing else is in reach. At the dartboard, the mouse aims.
  if (modalOpen() || golf.active || darter.active || cueist.active || blackjack.active || roulettePlayer.active) return;
  if (emoteWheel.isOpen) return emoteWheel.click();
  // The ball in your hands: press to wind up, let go (or click again, with no mouse captured) to shoot.
  if (holdingBall()) {
    if (windFrom && !player.locked) letFly();
    else windUp();
    return;
  }
  if (hanger.active) {
    reach();
    hanger.place(ndc);
    return;
  }
  if (player.view === 'first') {
    // Reach out even at nothing, like poking the air.
    reach();
    if (target) interact(target, 'E');
    return;
  }
  const aim = aimedAt(ndc, 2.5);
  if (!aim) return;
  if (!aim.near) {
    toast(t('notices.walkCloser'));
    return;
  }
  use(aim.it, 'E', noteUnder(aim));
};

// Chat
const chatInput = $('chat-input') as HTMLInputElement;
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const text = chatInput.value.trim();
    if (text) net.send({ t: 'chat', text });
    chatInput.value = '';
    chatInput.blur();
    e.preventDefault();
  } else if (e.key === 'Escape') chatInput.blur();
  e.stopPropagation();
});
chatInput.addEventListener('blur', () => $('chat').classList.remove('peek'));
store.on('chat', renderChat);

// ---- Voice & screen share ---------------------------------------------------------------------------
async function toggleVoice() {
  if (voice.inVoice) voice.leaveVoice();
  else await joinVoice();
}

async function joinVoice() {
  const err = await voice.joinVoice(settings.pushToTalk);
  if (err) toast(err, 'warn');
  else if (settings.pushToTalk && voice.inVoice) toast(t('notices.voiceMuted'));
}

async function toggleShare() {
  if (voice.sharing) voice.stopShare();
  else {
    const err = await voice.startShare();
    if (err) toast(err, 'warn');
  }
}

function currentShares(): [string, MediaStream][] {
  const out: [string, MediaStream][] = [];
  const local = voice.localScreen;
  if (local) out.push(['You', local]);
  for (const [id, s] of voice.remoteScreens()) {
    const peer = store.peers.get(id);
    // A screen shared on another floor is on that floor's TV.
    if (peer && !store.onMyFloor(peer)) continue;
    out.push([peer?.name ?? t('main.someone'), s]);
  }
  return out;
}

let tvStream: MediaStream | null = null;
/** A shared screen wins the TV; without one it shows the TV browser's site, if one's on. */
function showOnTv() {
  const map = tvStream ? tvTexture : store.tvBrowser ? tvBrowser.texture : tvIdle;
  if (tvMat.map === map) return;
  tvMat.map = map;
  tvMat.needsUpdate = true;
}
store.on('tvBrowser', () => {
  tvBrowser.setState(store.tvBrowser);
  if (!store.tvBrowser) tvViewer.close();
  showOnTv();
  hintKey = '';
});
net.onMessage((msg) => {
  if (msg.t === 'tvbrowser.frame') tvBrowser.frame(msg.data);
});
function refreshShares() {
  const shares = currentShares();
  // Remote shares win the TV; your own share is what others see anyway.
  const pick = shares.find(([who]) => who !== 'You') ?? shares[0];
  const stream = pick?.[1] ?? null;
  if (stream !== tvStream) {
    tvStream = stream;
    tvVideo.srcObject = stream;
    if (stream) void tvVideo.play().catch(() => {});
    showOnTv();
  }
  const box = $('shares');
  box.replaceChildren(
    ...shares
      .filter(([who]) => who !== 'You')
      .map(([who, s]) => {
        const v = h('video', { autoplay: true, playsinline: true, muted: true }) as HTMLVideoElement;
        v.srcObject = s;
        return h('div.share-thumb', { onclick: () => watchShare(), title: t('main.watchFull') }, v, h('span.who', {}, `🖥️ ${who}`));
      }),
  );
  hintKey = '';
}

voice.onChange(() => {
  hud.refresh();
  refreshShares();
});

// Buttons must not keep focus, or Space (jump) would click them again.
$('hud').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button');
  if (btn) setTimeout(() => btn.blur(), 0);
});
// The project in the corner is the floor you're on; click it for the list of floors to go to.
$('project').addEventListener('click', () => {
  if (!store.floor) return showElevator();
  toggleFloorMenu($('project'), { go: switchFloor, elevator: showElevator, roof: () => ride(ROOF), casino: () => ride(CASINO), style: (style) => net.send({ t: 'floorStyle.set', style }) });
});

// ---- The HUD: a few buttons on the top bar, everything else in the ☰ menu ----------------------------
const waitingNow = () => waitingInOrder(store.workers.values());
const noMedia = () => (window.isSecureContext ? undefined : t('menus.noMedia'));
const hud = mountHud(
  [
    { id: 'issues', icon: '📌', label: t('menus.issues'), section: 'Open', count: () => store.issues.items.filter((i) => i.state === 'OPEN').length, run: () => openBoard('issues', net, boardActions()) },
    { id: 'pulls', icon: '🔀', label: t('menus.pulls'), section: 'Open', count: () => store.pulls.items.filter((p) => p.state === 'OPEN').length, run: () => openBoard('pulls', net, boardActions()) },
    { id: 'queue', icon: '📋', label: t('menus.queue'), section: 'Open', count: () => store.queue.tasks.filter((task) => task.status !== 'done').length, title: () => t('menus.queueTitle'), run: showQueue },
    { id: 'services', icon: '🌐', label: t('menus.services'), section: 'Open', count: () => store.services.items.length, title: () => t('menus.servicesTitle'), run: () => openServices((msg) => net.send(msg)) },
    { id: 'machine', icon: '🖥️', label: t('menus.machine'), section: 'Open', title: () => t('menus.machineTitle'), run: showMachine },
    { id: 'whiteboard', icon: '📝', label: t('menus.whiteboard'), section: 'Open', title: () => t('menus.whiteboardTitle'), run: () => openWhiteboard(net) },
    // Up on the top bar while a meeting is on: what's being worked through in the meeting room.
    {
      id: 'meeting',
      icon: '🤝',
      label: t('menus.meeting'),
      section: 'Open',
      status: () => store.meeting.current?.status === 'running',
      chip: () => t('menus.meetingChip'),
      title: () => t('menus.meetingTitle'),
      run: () => showMeeting(),
    },
    { id: 'search', icon: '🔎', label: t('menus.search'), section: 'Open', key: '/', title: () => t('menus.searchTitle'), run: showSearch },
    { id: 'elevator', icon: '🛗', label: t('menus.elevator'), section: 'Open', count: () => store.floors.reduce((n, f) => n + (f.id === store.floor ? 0 : f.waiting), 0), title: () => t('menus.elevatorTitle'), run: showElevator },
    { id: 'roof', icon: '🍸', label: t('menus.roof'), section: 'Open', shown: () => !upTop && builtFloors().length > 0, title: () => t('menus.roofTitle'), run: () => ride(ROOF) },
    { id: 'casino', icon: '🎰', label: t('menus.casino'), section: 'Open', shown: () => !downstairs && builtFloors().length > 0, title: () => t('menus.casinoTitle'), run: () => ride(CASINO) },
    // In voice, V is push to talk, so leaving is only from here.
    { id: 'voice', icon: '🎙️', label: () => t(voice.inVoice ? 'menus.leaveVoice' : 'menus.joinVoice'), section: 'Together', key: () => (voice.inVoice ? undefined : 'V'), on: () => voice.inVoice, blocked: noMedia, run: () => void toggleVoice() },
    // While you're in voice, the top bar keeps the mute button handy. Muted is the usual with push to talk, so it doesn't stand out then.
    {
      id: 'mute',
      icon: () => (voice.muted ? '🔇' : '🎙️'),
      label: () => t(voice.muted ? 'menus.unmute' : 'menus.mute'),
      section: 'Together',
      key: 'M',
      shown: () => voice.inVoice,
      status: () => voice.inVoice,
      on: () => voice.inVoice,
      tone: () => (voice.muted && !settings.pushToTalk ? 'danger' : undefined),
      title: () => t(voice.muted ? 'menus.mutedTitle' : 'menus.muteTitle'),
      run: () => voice.toggleMute(),
    },
    { id: 'share', icon: '🖥️', label: () => t(voice.sharing ? 'menus.stopSharing' : 'menus.shareScreen'), section: 'Together', on: () => voice.sharing, status: () => voice.sharing, chip: () => t('menus.sharingChip'), blocked: noMedia, run: () => void toggleShare() },
    { id: 'decor', icon: '🖼️', label: () => t(hanger.active ? 'menus.stopHanging' : 'menus.hangPicture'), section: 'Together', key: 'F', on: () => hanger.active, status: () => hanger.active, run: () => (hanger.active ? hanger.cancel() : startHanging()) },
    { id: 'team', icon: '👥', label: t('menus.invite'), section: 'Together', shown: () => store.invites, run: () => openTeam(net) },
    { id: 'accounts', icon: '🔑', label: t('menus.accounts'), section: 'Together', shown: () => store.me.admin, title: () => t('menus.accountsTitle'), run: () => openAccounts(net) },
    { id: 'settings', icon: '⚙️', label: t('menus.settings'), section: 'Office', run: showSettings },
    { id: 'help', icon: '❓', label: t('menus.controls'), section: 'Office', key: 'H', run: openHelp },
    {
      id: 'upgrade',
      icon: '⬆️',
      label: () => t(store.upgrade.phase === 'building' ? 'menus.upgrading' : store.upgrade.latest ? 'menus.update' : 'menus.upgrade'),
      section: 'Office',
      shown: () => store.upgrade.available,
      // A new version, or one being built, gets a place on the top bar until it's in.
      status: () => !!store.upgrade.latest || store.upgrade.phase === 'building',
      chip: () => t(store.upgrade.phase === 'building' ? 'menus.upgrading' : 'menus.updateChip'),
      tone: () => (store.upgrade.latest && store.upgrade.phase !== 'building' ? 'primary' : undefined),
      title: () => (store.upgrade.latest ? t('menus.newVersion', { subject: store.upgrade.latest.subject }) : t('menus.upgrade')),
      run: () => openUpgrade(net),
    },
    // Up on the top bar while workers wait on someone (N does the same), next to the Workers button.
    {
      id: 'waiting',
      icon: () => (waitingNow().some((w) => w.status === 'needs_input') ? '🙋' : '✅'),
      label: t('menus.nextWaiting'),
      section: 'Open',
      key: 'N',
      shown: () => waitingNow().length > 0,
      status: () => waitingNow().length > 0,
      chip: () => waitingLabel(waitingNow()).replace(/^(🙋|✅) /, ''),
      on: () => waitingNow().every((w) => w.status === 'done'),
      tone: () => (waitingNow().some((w) => w.status === 'needs_input') ? 'danger' : undefined),
      title: () => t('menus.nextWaitingTitle'),
      run: goToNextWaiting,
    },
  ],
  settings,
  () => saveSettings(settings),
);
/** F: hang a picture on a wall of this floor. There are no walls for them up on the roof. */
function startHanging() {
  if (upTop) return toast(t('notices.hangUpTop'), 'warn');
  if (downstairs) return toast(t('notices.hangCasino'), 'warn');
  if (deep) return toast(t('bunker.common.noPictures'), 'warn');
  hanger.start();
}
/** 🖥️ This machine, process by process: who uses how much memory and CPU, and why. */
function showMachine() {
  openMachine({ send: (msg) => net.send(msg), sendHome: killWorker, settings: showSettings });
}
function showSettings() {
  openSettings(
    net,
    settings,
    (s) => {
      // Switching to push to talk mutes you now; back to an open mic turns it on.
      const talkChanged = s.pushToTalk !== settings.pushToTalk;
      Object.assign(settings, s);
      saveSettings(settings);
      if (talkChanged) {
        voice.setMuted(settings.pushToTalk);
        hud.refresh();
      }
      player.setView(settings.view);
      sound.setVolume(settings.volume, settings.muted);
      sound.setMusicVolume(settings.music, settings.musicMuted);
    },
    editProfile,
    () => sound.ding('done'),
    notifier,
    signOut,
    store.sky ? { now: describeSky(store.sky), live: !!store.sky.city } : undefined,
  );
}

async function signOut() {
  await fetch('/api/logout', { method: 'POST' }).catch(() => {});
  location.href = '/login';
}

function editProfile() {
  openCharacter(false, (p) => {
    showMyProfile(p);
    net.send({ t: 'profile', name: p.name, color: p.color, look: p.look });
  });
}

// ---- Main loop ---------------------------------------------------------------------------------------
function resize() {
  const w = window.innerWidth;
  const hgt = window.innerHeight;
  renderer.setSize(w, hgt, false);
  camera.aspect = w / hgt;
  camera.updateProjectionMatrix();
  hands.setAspect(w / hgt);
}
window.addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
let lastSent = { x: 0, y: 0, z: 0, rotY: 0, moving: false, at: 0 };
let speakTick = 0;
/** Which half-stride your walk is on, so each one plays a footstep. */
let stride = 0;
/** How fast you were falling, so landing a jump thumps but stepping down a stair doesn't. */
let fallV = 0;
const lookDir = new THREE.Vector3();
const workerPos = new THREE.Vector3();
const headPos = new THREE.Vector3();
/** Last frame went through the drunk vision. */
let drunkVisionOn = false;

function frame(ts?: number) {
  timer.update(ts);
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  const now = performance.now();

  // Coffee: quicker feet, higher jumps, a mug in hand, and maybe the jitters.
  const secs = now / 1000;
  player.speedBoost = caffeine.speed(secs) * mellowSpeed(now);
  player.jumpBoost = caffeine.jump(secs);
  thud = Math.max(0, thud - dt * 2.5);
  player.jitter = reduceMotion.matches ? 0 : Math.max(caffeine.jitter(secs), thud);
  const mug = caffeine.buzzed(secs);
  // Both hands are on the club at the tee.
  me.holdMug(mug && !golf.active);
  hands.holdMug(mug);
  renderCaffeine(caffeine, secs);
  // Drinks from the rooftop bar: a glass in hand, and the world swaying.
  const drunk = drinking(now);

  walkTick(now);
  player.update(dt);
  jumpRun.update(dt, player.colliders === office.colliders && !trip && !player.seat && !skydiver.active);
  aquarium.update(dt, office.group.visible);
  // Walked into a pole's hole: you grab the pole on your way down it.
  const hole = office.stack.polesGoDown() ? office.stack.poles().find((s) => Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < POLE.hole - 0.15) : undefined;
  if (hole && !climber.active && !trip && !player.seat && player.enabled && player.pos.y > -1.35 && player.pos.y < 0.6) climber.slide(hole);
  arcade.update(camera, dt);
  tvViewer.update(camera, dt);
  cabinet.update(camera, dt);
  snakeMachine.update(camera, dt);
  // Pulled away from the tee (sat down, off up the ladder, into the elevator): the club goes back.
  if (golf.active && (trip || hanger.active || climber.active || player.seat || upTop || downstairs || deep)) golf.stop();
  golf.update(dt);
  if (darter.active && (trip || hanger.active || climber.active || player.seat || upTop || downstairs || deep)) darter.stop();
  darter.update(dt);
  boardDarts.update(dt);
  if (cueist.active && (trip || hanger.active || climber.active || player.seat || upTop || downstairs || deep)) cueist.stop();
  cueist.update(dt);
  if (skydiver.active && (trip || upTop || downstairs || deep)) skydiver.abort();
  skydiver.update(dt);
  blackjackSeat();
  blackjack.update(dt);
  poolBalls.update();
  // Off the stool (or out of the casino): the slot machine's kept for you a while.
  if (slotter.active && (trip || hanger.active || climber.active || !player.seat || !downstairs)) slotter.stop('away');
  slotter.update(dt);
  if (downstairs) theSlots()?.screens.update();
  // Up off the roulette stool (or out of the casino): your place at the table waits for you.
  if (roulettePlayer.active && atRoulette() === null) roulettePlayer.stop();
  roulettePlayer.update(dt);
  if (downstairs) theRouletteWheel()?.update(dt);
  showTheirCue();
  pokerer.update(pokerChair());
  // A dance that keeps going doesn't go with a club in your hands or up the ladder: it stops for everyone.
  if ((golf.active || climber.active || darter.active || cueist.active) && me.emoteLooping) stopEmote();
  balls.update(dt);
  putts.update(dt, putter.lie);
  office.tee.ball.visible = golf.doing !== 'watch' && now > teeEmptyUntil;
  me.root.position.copy(player.pos);
  me.root.position.y += player.stepOffset;
  me.root.rotation.y = player.facing;
  const grip = climber.grip;
  me.setGrip(grip);
  me.update(dt, t, (player.moving && player.grounded) || (grip === 'ladder' && player.moving), !player.grounded && !grip && !golf.active, player.speedBoost);
  me.setVoiceLevel(voice.inVoice ? voice.localLevel : 0);
  const firstPerson = player.view === 'first';
  // Its emoji is over your head again once you can see it there, and back on the screen when you can't.
  if (emojiPop && !firstPerson) {
    emojiPop.remove();
    emojiPop = null;
  } else if (!emojiPop && firstPerson && me.emoteLooping) popEmoji(me.emoteId!);
  // A looping one's goes when the emote does: stopped, or run out.
  else if (emojiPop?.classList.contains('loop') && !me.emoteLooping) fadeEmoji();
  // In first person you are the camera; in third, hide yourself when it's zoomed in right behind your head.
  // At the tee the camera's behind the ball, and you're the one holding the club; at the pool table you're there too, unless you're in the way.
  me.root.visible = golf.active || (cueist.active && !cueist.inTheWay(me.root.position)) || (!cueist.active && !firstPerson && camera.position.distanceTo(headPos.set(player.pos.x, player.pos.y + 1.3, player.pos.z)) > 1.5);
  if (firstPerson && !golf.active && !darter.active && !cueist.active && !blackjack.active && !slotter.active && !roulettePlayer.active) hands.update(dt, t, { yaw: player.camYaw, pitch: player.lookPitch, walkPhase: player.walkPhase, walking: player.moving && player.grounded, airborne: !player.grounded, jitter: player.jitter, grip });
  // Down a pole: the view widens and the edges streak past.
  const rush = reduceMotion.matches ? 0 : climber.rush;
  const fov = 55 + rush * 16;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();
  }
  whoosh.style.opacity = rush > 0.02 ? String(rush * 0.85) : '0';

  // Your ears are in your head, facing wherever the camera looks.
  camera.getWorldDirection(lookDir);
  sound.update({ x: player.pos.x, y: player.pos.y + EYE_HEIGHT, z: player.pos.z, fx: lookDir.x, fz: lookDir.z });
  const s = Math.floor(player.walkPhase / Math.PI);
  if (s !== stride) {
    stride = s;
    if (player.moving && player.grounded) sound.step();
  }
  if (!player.grounded) fallV = Math.min(fallV, player.vy);
  else {
    if (fallV < -4) sound.step('land');
    fallV = 0;
  }

  const moved = Math.abs(player.pos.x - lastSent.x) + Math.abs(player.pos.y - lastSent.y) + Math.abs(player.pos.z - lastSent.z) > 0.01 || Math.abs(player.facing - lastSent.rotY) > 0.02;
  if ((moved || player.moving !== lastSent.moving) && now - lastSent.at > 66) {
    lastSent = { x: player.pos.x, y: player.pos.y, z: player.pos.z, rotY: player.facing, moving: player.moving, at: now };
    net.send({ t: 'move', x: player.pos.x, y: player.pos.y, z: player.pos.z, rotY: player.facing, moving: player.moving });
  }

  for (const [id, r] of remotes) {
    const p = store.peers.get(id);
    if (!p) continue;
    // Sitting, they're wherever their seat puts them.
    const sat = p.seat ? seatAt(p.seat) : undefined;
    const at = sat ?? p;
    r.target.set(at.x, at.y, at.z);
    const pos = r.person.root.position;
    pos.lerp(r.target, Math.min(1, dt * 12));
    let diff = at.rotY - r.person.root.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    r.person.root.rotation.y += diff * Math.min(1, dt * 12);
    // Up over the pool table, anyone standing between the camera and it is out of the way.
    r.person.root.visible = !cueist.inTheWay(pos) && !roulettePlayer.inTheWay(pos);
    // On their feet if they're standing on something: the floor, a desk, a stair, the loft.
    const ground = groundAt(player.colliders, p.x, p.z, p.y);
    const airborne = !sat && p.y > ground + 0.05;
    // Or holding on to the ladder or a pole; off a pole onto the mat, the firehouse bell rings.
    const holding = sat || upTop || downstairs || deep ? null : gripOf(p, office.stack.poles(), ground);
    if (r.grip === 'pole' && !holding && Math.abs(p.y) < 0.2) sound.poleLanding(6, { x: pos.x, y: 0.5, z: pos.z });
    r.grip = holding;
    r.person.setGrip(holding);
    const walking = !sat && p.moving && !airborne;
    r.person.update(dt, t, walking || (holding === 'ladder' && p.moving), airborne && !holding && Math.abs(pos.y - r.target.y) > 0.01);
    // Their walk cycle takes a step every π/11 seconds.
    r.stepT = walking ? r.stepT + dt : 0.2;
    if (r.stepT >= Math.PI / 11) {
      r.stepT -= Math.PI / 11;
      sound.stepAt(pos.x, pos.z);
    }
    r.person.setVoiceLevel(p.voice && !p.muted ? voice.levelOf(id) : 0);
    r.person.emojiLift = r.bubble ? 0.45 : 0;
    if (r.bubble && now > r.bubble.until) {
      r.person.root.remove(r.bubble.sprite);
      disposeSprite(r.bubble.sprite);
      r.bubble = undefined;
    }
    const d = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
    voice.setVolume(id, d < 4 ? 1 : Math.max(0.2, 1 - (d - 4) / 16));
  }
  // Others gliding down past the windows get a chute over them.
  if (upTop || downstairs || deep) peerChutes.clear();
  else peerChutes.update(dt, [...remotes].map(([id, r]) => ({ id, root: r.person.root, color: store.peers.get(id)?.color ?? '' })), player.street);

  const camPos = camera.position;
  for (const [id, v] of workerViews) {
    const desk = DESK_BY_ID.get(v.deskId)!;
    // A jumping worker holds still while you're near enough to read its card, and jumps again once you walk away.
    const d = v.model.root.getWorldPosition(workerPos).distanceTo(player.pos);
    v.model.held = d < (v.model.held ? HOLD_LEAVE : HOLD_NEAR);
    v.model.update(dt, t);
    // A board agent's kiosk has no laptop to paint (see buildKiosk).
    if (!desk.station) v.laptop.update(dt, store.screens.get(id), Math.hypot(desk.x - camPos.x, desk.z - camPos.z));
  }
  for (const a of idleAgents) if (a.view.vacancy.visible) a.model.update(dt, t);
  departures.update(dt, t);
  arrivals.update(dt);
  dog.update(dt);
  cat.update(dt);
  if (!upTop && !downstairs && !deep) updateBall(now, dt);
  if (!upTop && !downstairs && !deep) {
    office.update(t, dt, [player.pos, ...[...remotes.values()].map((r) => r.person.root.position), ...departures.positions(), ...arrivals.positions()]);
    office.stack.update(dt, [{ x: player.pos.x, y: player.pos.y, z: player.pos.z, grip }, ...[...remotes.values()].map((r) => ({ x: r.person.root.position.x, y: r.person.root.position.y, z: r.person.root.position.z, grip: r.grip }))], camera.position);
    office.jukebox.update(t, dt, sound.beat());
    lobby.update(dt, [player.pos, ...[...remotes.values()].map((r) => r.person.root.position)]);
    // In through the lobby's door from another floor's street: over to the bottom floor's lobby.
    if (!trip && player.pos.y < -SLAB - 1 && inLobby(player.pos.x, player.pos.z) && store.floor !== lobbyFloor(store.floors)) walkIntoLobby();
  }
  checkSmokeBreak(now);
  smoke.update(dt, camera);
  confetti.update(dt);
  hanger.update();
  sky.update(dt, t, camera);
  if (!upTop && !downstairs && !deep) holiday.update(t, sky.lampsOn, camera);
  if (!upTop && !downstairs && !deep) bunker.update(dt);
  sound.setWeather(sky.rain, 1 - sky.daylight);
  if (upTop && roof) {
    // Everything up there moves to the DJ's set; strobes flash the whole roof as a drop lands.
    const strobe = roof.update(t, dt, djFrame(djAt()), { dark: sky.lampsOn, motion: !reduceMotion.matches });
    ambient.intensity += strobe * 1.5;
    hemi.intensity += strobe * 0.8;
  }
  if (deep && drugBunker) {
    lightBunker();
    drugBunker.update(t, dt, store.bunker);
  }
  if (downstairs && casino) {
    lightCasino();
    casino.update(t, dt);
    updateSecretDoor(dt);
    casinoAshtray?.update(t, dt, (smoking ? 1 : 0) + [...remotes.values()].filter((r) => r.person.smoking).length);
    casinoJukebox?.update(t, dt, sound.beat());
    updateCrash(performance.now());
    updatePlinko(performance.now());
    updateMarket();
    if (!pokerFelt) {
      pokerFelt = new PokerFelt(casino.poker);
      pokerFelt.render(store.poker, true);
    }
    pokerFelt.update(dt);
  }

  aimedNote = null;
  if (modalOpen() || hanger.active || climber.active || skydiver.active || golf.active || darter.active || cueist.active || blackjack.active || roulettePlayer.active) target = null;
  else if (firstPerson) {
    const aim = aimedAt(CROSSHAIR);
    target = aim?.near ? aim.it : (mySeat() ?? ballAtFeet());
    if (aim?.near) aimedNote = noteUnder(aim);
  } else {
    target = mySeat() ?? pickTarget();
    // By the issues board, the mouse points at the note you'd take.
    if (target?.kind === 'issues' && pointer) {
      const aim = aimedAt(pointer, 2.5);
      if (aim?.near) aimedNote = noteUnder(aim);
    }
  }
  // Office floors only, on your feet, with nothing else in reach: a window or the railing to jump from.
  const canJump = !target && !carrying && !holdingBall() && !trip && !skydiver.active && !climber.active && !player.seat && player.enabled && !upTop && !downstairs && !deep && !bunker.on && !inElevator(player.pos.x, player.pos.z);
  camera.getWorldDirection(lookDir);
  jumpSpot = canJump ? jumpSpotNear(player.pos.x, player.pos.y, player.pos.z, firstPerson ? lookDir.x : Math.sin(player.facing), firstPerson ? lookDir.z : Math.cos(player.facing)) : null;
  issuesTex.lift(aimedNote?.number ?? null);
  renderHint();
  renderCrosshair();

  if (now - speakTick > 200) {
    speakTick = now;
    // What people are up to changes as they walk about, not only when they open something.
    for (const [id, r] of remotes) {
      const p = store.peers.get(id);
      if (p) r.person.setDoing(whereabouts(p));
    }
    renderPeople(voice, editProfile, walkTo, false);
    updateSpeaking(voice);
    // People on other floors can't be heard here (their voice connection stays up for when you meet).
    for (const p of store.peers.values()) if (p.id !== store.you && !store.onMyFloor(p)) voice.setVolume(p.id, 0);
  }

  // A few drinks in, or a joint, the frame goes to the screen through the drunk vision (see world/drunk.ts).
  const stoned = getHigh(now, dt);
  const blurry = drunk > 0.01 || stoned > 0;
  if (blurry) drunkVision.begin();
  else if (drunkVisionOn) drunkVision.release();
  drunkVisionOn = blurry;
  effect.render(scene, camera);
  pointToWaiting(now);
  // Not while the camera's up at the boss's monitor or the arcade, where they'd cover the screen.
  if (firstPerson && !arcade.zoomed && !tvViewer.zoomed && !cabinet.zoomed && !snakeMachine.zoomed && !golf.active && !darter.active && !cueist.active && !blackjack.active && !slotter.active && !roulettePlayer.active) {
    // Hands go on top of everything, so they never clip into a desk you walk up to. They have
    // lights of their own, turned down to match wherever you're standing.
    renderer.clearDepth();
    hands.setLight(downstairs ? 0.75 : deep ? 0.85 : sky.lightAt(camera.position));
    sky.shading(false);
    effect.render(hands.scene, hands.camera);
    sky.shading(true);
  }
  if (blurry) drunkVision.end(drunk, stoned, t, !reduceMotion.matches);
  wheelWindow.frame(dt, downstairs && (roulettePlayer.active || byRoulette()));
  requestAnimationFrame(frame);
}

// ---- Boot ------------------------------------------------------------------------------------------
function boot() {
  net.connect();
  requestAnimationFrame(frame);
}

/** Who you're signed in as. With an account of your own, your name is that account's. */
async function whoami() {
  try {
    const res = await fetch('/api/whoami', { cache: 'no-store' });
    if (res.status === 401) location.href = '/login';
    const { me } = (await res.json()) as { me?: typeof store.me };
    if (me) store.me = me;
  } catch {
    // the welcome message says it too
  }
}

void whoami().then(() => {
  const saved = loadProfile();
  if (saved && store.me.account) saved.name = store.me.account.name;
  if (store.me.account) store.profile.name = store.me.account.name;
  store.emit('me');
  if (saved?.look) {
    store.profile = { ...saved, look: saved.look };
    showMyProfile(store.profile);
    boot();
  } else {
    // Pick a character first (people from before there was a choice keep their name and color).
    if (saved) Object.assign(store.profile, { name: saved.name, color: saved.color });
    // Render the office behind the character select screen.
    requestAnimationFrame(frame);
    openCharacter(true, (p) => {
      showMyProfile(p);
      net.connect();
    });
  }
});

// Debug handle for quick checks from the console / headless screenshots.
(window as any).__office = { aquarium, lobby, rideToLobby, roof: () => roof, casino: () => casino, drugBunker: () => drugBunker, booze, dj: () => djFrame(djAt()), store, player, caffeine, camera, arcade, cabinet, snakeMachine, workerViews, departures, arrivals, scene, net, renderer, hands, me, remotes, settings, gallery, hanger, office, ride, switchFloor, climber, skydiver, peerChutes, golf, balls, darter, boardDarts, cueist, poolBalls, blackjack, elevatorPanelOpen, confetti, dog, cat, sky, holiday, bunker, carried: () => carrying, emoteWheel, emote, ball };
(window as any).__voice = voice;
(window as any).__sound = sound;
(window as any).__notify = notifier;
