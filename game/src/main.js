// main.js — the race itself: the state machine (title, countdown, racing,
// finished), the game loop, the grid, positions, and the camera.
// The player starts last on the grid and has three laps to win it.
import { CONFIG } from './config.js';
import { CHECKPOINTS, TRACK_COUNT, TRACK_POINTS, pointAt } from './track.js';
import { advanceProgress, makeCar, separateCars, stepCar } from './car.js';
import { driveAi, driveAuto, makeDriver } from './ai.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeRenderer } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;
const input = makeInput(canvas);
const audio = makeAudio();
const renderer = makeRenderer(canvas);
const statusEl = document.getElementById('status');

function buildGrid() {
  // Grid slots behind the start line: the player starts last, the rivals
  // ahead, two by two, so the first corner is a fight.
  const cars = [];
  const gridOrder = [1, 2, 3, 0]; // AI first, the player last
  for (let slot = 0; slot < 4; slot++) {
    const specIndex = gridOrder[slot];
    const spec = CONFIG.cars[specIndex];
    const startIndex = TRACK_COUNT - 40 - slot * 45;
    const lateral = slot % 2 === 0 ? -26 : 26;
    cars.push(makeCar(spec, startIndex, lateral));
  }
  return cars;
}

const state = {
  phase: 'title', // title | countdown | racing | finished
  time: 0,
  raceTime: 0,
  countdownLeft: CONFIG.countdownSeconds,
  countdownBeep: CONFIG.countdownSeconds,
  cars: buildGrid(),
  drivers: [],
  positions: [],
  camera: { x: 1500, y: 1750, scale: 0.55 },
  autoDrivePlayer: false,
  muted: false,
};
state.drivers = state.cars
  .filter((c) => !c.spec.player)
  .map((c, i) => makeDriver(c, i, 0));
state.positions = [...state.cars];

function player() {
  return state.cars.find((c) => c.spec.player);
}

// Positions: finished cars by finish time, the rest by progress.
function sortPositions() {
  state.positions = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function resetRace() {
  state.cars = buildGrid();
  state.drivers = state.cars
    .filter((c) => !c.spec.player)
    .map((c, i) => makeDriver(c, i, 0));
  state.positions = [...state.cars];
  state.raceTime = 0;
  state.autoDrivePlayer = false;
}

export function toTitle() {
  resetRace();
  state.phase = 'title';
}

export function startRace(skipCountdown) {
  resetRace();
  state.countdownLeft = CONFIG.countdownSeconds;
  state.countdownBeep = CONFIG.countdownSeconds;
  if (skipCountdown) {
    state.phase = 'racing';
    state.raceTime = 0;
  } else {
    state.phase = 'countdown';
  }
}

export function finishRace() {
  sortPositions();
  state.phase = 'finished';
  audio.finishFanfare();
}

function updateCamera(dt) {
  const p = player();
  const speedRatio = Math.min(Math.abs(p.speed) / CONFIG.car.maxSpeed, 1);
  // The frame pulls back a little as you go faster: speed you can see.
  const targetScale = 1 - speedRatio * 0.12;
  const cam = state.camera;
  cam.scale += (targetScale - cam.scale) * Math.min(1, dt * 3);
  const tx = p.x + Math.cos(p.heading) * 90;
  const ty = p.y + Math.sin(p.heading) * 90;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5);
  cam.y += (ty - cam.y) * Math.min(1, dt * 5);
  // Keep the view inside the world.
  const halfW = (CONFIG.viewWidth / 2) / cam.scale;
  const halfH = (CONFIG.viewHeight / 2) / cam.scale;
  cam.x = Math.max(halfW, Math.min(CONFIG.worldWidth - halfW, cam.x));
  cam.y = Math.max(halfH, Math.min(CONFIG.worldHeight - halfH, cam.y));
}

function step(dt) {
  state.time += dt;
  if (state.phase === 'countdown') {
    const before = state.countdownLeft;
    state.countdownLeft -= dt;
    if (Math.ceil(state.countdownLeft) < state.countdownBeep && state.countdownLeft > 0) {
      state.countdownBeep = Math.ceil(state.countdownLeft);
      audio.countdownBeep();
    }
    if (state.countdownLeft <= 0) {
      state.phase = 'racing';
      state.raceTime = 0;
      state.cars.forEach((c) => { c.lapStart = 0; });
      audio.goBeep();
    }
    void before;
    return;
  }
  if (state.phase !== 'racing') return;

  state.raceTime += dt;
  const p = player();

  // The player: real keys, or the racing-line driver in shot mode.
  const drive = state.autoDrivePlayer
    ? driveAuto(p, p.progress)
    : input.drive();
  const stepInfo = stepCar(p, drive, dt, state.raceTime);
  const event = advanceProgress(p, stepInfo.indexDelta, state.raceTime, CHECKPOINTS);
  if (event === 'checkpoint') audio.checkpointBeep();
  if (event === 'lap' && p.finished) finishRace();

  // The rivals.
  for (const driver of state.drivers) {
    const d = driveAi(driver, p.progress, dt);
    const info = stepCar(driver.car, d, dt, state.raceTime);
    advanceProgress(driver.car, info.indexDelta, state.raceTime, CHECKPOINTS);
  }

  // Bumpers: cars cannot pass through each other.
  for (let i = 0; i < state.cars.length; i++) {
    for (let j = i + 1; j < state.cars.length; j++) {
      separateCars(state.cars[i], state.cars[j]);
    }
  }

  // Tyre marks while sliding.
  for (const car of state.cars) {
    if (car.drifting && Math.abs(car.speed) > 150) {
      renderer.addSkid(
        car.x - Math.cos(car.heading) * 20,
        car.y - Math.sin(car.heading) * 20,
        car.heading,
      );
    }
  }

  sortPositions();
  updateCamera(dt);

  // Sound follows the player's speed and slide.
  audio.engine(Math.min(Math.abs(p.speed) / CONFIG.car.maxSpeed, 1), true);
  audio.skid(p.skid);
}

function handleInput() {
  // Buttons (mouse) and their keyboard twins.
  const click = input.takeClick();
  const buttons = renderer.buttons;
  if (click) {
    audio.unlock();
    for (const [name, b] of Object.entries(buttons)) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        if (name === 'start' && state.phase === 'title') startRace(false);
        if (name === 'again' && state.phase === 'finished') startRace(false);
      }
    }
  }
  if (input.pressed('Enter')) {
    audio.unlock();
    if (state.phase === 'title' || state.phase === 'finished') startRace(false);
  }
  if (input.pressed('KeyR')) {
    if (state.phase === 'racing' || state.phase === 'finished' || state.phase === 'countdown') {
      startRace(false);
    }
  }
  if (input.pressed('KeyM')) {
    state.muted = audio.toggleMute();
  }
  if (input.pressed('Space')) audio.unlock();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleInput();
  step(dt);
  renderer.render(state);
  if (statusEl) {
    const p = player();
    statusEl.textContent = state.phase === 'racing'
      ? `Lap ${Math.min(p.lap + 1, CONFIG.lapsToWin)} of ${CONFIG.lapsToWin}, position ${state.positions.indexOf(p) + 1} of 4, ${Math.round(Math.abs(p.speed) * 0.36)} km/h`
      : `${CONFIG.raceName} — ${CONFIG.trackName}`;
  }
  requestAnimationFrame(frame);
}

// Shot mode (?shot=start|race|finish): a staged, real render of the game
// for screenshots. It applies once the first frame has run.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  requestAnimationFrame(() => {
    applyShot({ state, toTitle, startRace, finishRace }, shot);
  });
}

sortPositions();
requestAnimationFrame(frame);

// Play-test hook: the real game state, read-only from outside.
window.__cliffside = {
  state,
  toTitle,
  startRace,
  config: CONFIG,
  trackPoints: TRACK_POINTS,
  trackPoint: (i) => pointAt(i),
};
