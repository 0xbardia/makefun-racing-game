// ai.js — the rival drivers. Each one chases a point ahead on the racing
// line, brakes before tight corners, and runs a slightly different pace,
// so the field stays close for a whole race instead of spreading out.
import { CONFIG } from './config.js';
import { pointAt, TRACK_COUNT, TRACK_POINTS } from './track.js';

// One driver per rival car: its own pace and its own line offset.
export function makeDriver(car, index, playerProgress) {
  const spread = CONFIG.ai.skillSpread;
  return {
    car,
    // Pace: the first rival is quickest, the last slowest, inside the spread.
    pace: 1 - index * (spread / 2),
    // Each rival holds its own line: inside, centre, outside.
    lineOffset: [-26, 0, 26][index % 3],
    playerProgress,
  };
}

// Decide throttle / steer / handbrake for one frame.
export function driveAi(driver, playerProgress, dt) {
  const car = driver.car;
  const cfg = CONFIG.ai;
  // Steer by the road's direction, not by a chord to a far point: a
  // chord to a point around a bend cuts the corner, but the heading of
  // the road ahead, corrected back toward this driver's own line,
  // follows it. The heading lookahead stays SHORT: reading the road's
  // direction far ahead turns the car in before the corner arrives.
  const look = Math.floor(cfg.lookAhead * (0.5 + Math.abs(car.speed) / CONFIG.car.maxSpeed));
  const steerLook = 10 + Math.floor(8 * Math.abs(car.speed) / CONFIG.car.maxSpeed);
  const ahead = pointAt(car.sampleIndex + steerLook);
  const here = pointAt(car.sampleIndex);
  const nx = Math.cos(here.heading + Math.PI / 2);
  const ny = Math.sin(here.heading + Math.PI / 2);
  // Signed distance from this driver's line (offset from the centreline).
  const lateral = (car.x - here.x) * nx + (car.y - here.y) * ny - driver.lineOffset;
  const want = ahead.heading - Math.atan2(lateral, 300);
  let diff = want - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Rubber-band: a rival the player has dropped gains a little pace,
  // one pulling away loses a little, so the race stays a race.
  const gap = playerProgress - car.progress;
  const band = Math.max(-cfg.rubberBand, Math.min(cfg.rubberBand, gap / 1500));
  const targetSpeed = CONFIG.car.maxSpeed * cfg.baseSpeed * driver.pace * (1 + band);

  // Brake early for the corner ahead: measure how much the road turns
  // over the next stretch, work out the corner's radius, and enter it at
  // a speed the steering can actually hold.
  const span = 50;
  let turnSum = 0;
  for (let k = 0; k < span; k++) {
    turnSum += TRACK_POINTS[(car.sampleIndex + look + k) % TRACK_COUNT].curve;
  }
  const radius = turnSum > 0.001 ? (span * 12) / turnSum : Infinity;
  // Enter at a speed the steering can hold: the required turn rate
  // (speed / radius) must stay comfortably inside the steering
  // authority, which itself fades with speed, so cap at radius * 1.0.
  const cornerCap = Math.min(targetSpeed, Math.max(200, radius * 1.0));
  const speedCap = Math.min(targetSpeed, cornerCap);

  let throttle = 1;
  if (car.speed > speedCap) throttle = car.speed > speedCap + 60 ? -0.6 : 0;
  if (car.speed < -20) throttle = 1; // never sit in reverse
  return { throttle, steer, handbrake: false };
}

// The same racing-line driver, used to stage screenshots and to let the
// player car drive itself in shot mode so the cover shows a real race.
export function driveAuto(car, playerProgress) {
  const driver = { car, pace: 1, lineOffset: 0 };
  return driveAi(driver, playerProgress, 0);
}
