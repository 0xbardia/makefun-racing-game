// car.js — arcade car physics shared by the player and the AI rivals:
// throttle, braking, steering that fades with speed, sideways slide,
// drift on the handbrake, and the grass slowing you down.
import { CONFIG } from './config.js';
import { nearestSample, pointAt, TRACK_COUNT } from './track.js';

export function makeCar(spec, startIndex, lateralOffset) {
  const s = pointAt(startIndex);
  // Place the car on the road, offset sideways from the racing line.
  const nx = Math.cos(s.heading + Math.PI / 2);
  const ny = Math.sin(s.heading + Math.PI / 2);
  return {
    spec,
    x: s.x + nx * lateralOffset,
    y: s.y + ny * lateralOffset,
    heading: s.heading,
    // Velocity is stored as forward speed plus sideways slide, so a drift
    // reads as the car pointing one way and travelling another.
    speed: 0,
    slide: 0,
    steer: 0,
    sampleIndex: startIndex,
    // Unwrapped progress along the loop. The grid sits just before the
    // start line, so a car there is at a *negative* progress: the line
    // is the first thing it crosses, and lap 1 only ends a full loop later.
    progress: startIndex >= TRACK_COUNT / 2 ? startIndex - TRACK_COUNT : startIndex,
    lap: 0,
    nextCheckpoint: 0, // index into CHECKPOINTS not yet crossed this lap
    checkpointsPassed: 0,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    drifting: false,
    offTrack: false,
    skid: 0, // 0..1, how hard the tyres are sliding right now
  };
}

// One physics step. `drive` is { throttle: -1..1, steer: -1..1, handbrake: bool }.
export function stepCar(car, drive, dt, raceTime) {
  const c = CONFIG.car;
  const speedAbs = Math.abs(car.speed);
  const speedRatio = Math.min(speedAbs / c.maxSpeed, 1);

  // Steering: full lock at low speed, fading as the car gets fast.
  const steerAuthority = c.steerRate * (1 - (1 - c.steerAtSpeed) * speedRatio);
  const targetSteer = drive.steer * steerAuthority * Math.sign(car.speed >= 0 ? 1 : -1);
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  car.heading += car.steer * dt;

  // Throttle / brake / reverse.
  if (drive.throttle > 0) {
    car.speed += c.accel * drive.throttle * dt * (1 - speedRatio * 0.55);
  } else if (drive.throttle < 0) {
    if (car.speed > 20) car.speed += c.brake * drive.throttle * dt; // brake
    else car.speed += c.reverseAccel * drive.throttle * dt; // reverse
  }
  // Drag: gentle on asphalt, brutal on grass.
  const drag = car.offTrack ? c.offTrackDrag : c.offThrottleDrag;
  car.speed -= car.speed * (drag / c.maxSpeed) * dt;
  if (car.offTrack && car.speed > c.offTrackMax) {
    car.speed += (c.offTrackMax - car.speed) * Math.min(1, dt * 3);
  }
  car.speed = Math.max(-c.maxReverse, Math.min(c.maxSpeed, car.speed));

  // Slide: a hard steer at speed, or the handbrake, breaks the rear loose.
  const hardTurn = Math.abs(drive.steer) > 0.75 && speedAbs > c.driftSpeed;
  car.drifting = drive.handbrake || hardTurn;
  const grip = car.drifting ? c.driftGrip : (car.offTrack ? c.offTrackGrip : c.grip);
  car.slide *= Math.exp(-grip * dt);
  // Steering at speed feeds a little sideways velocity: the drift itself.
  // Only the handbrake breaks the rear loose in a big way; hard cornering
  // without it stays grippy, so a fast corner does not slide the car off
  // the inside edge on its own. Kept small on purpose either way.
  car.slide += car.steer * car.speed * dt * (drive.handbrake ? 0.35 : 0.1);
  car.slide = Math.max(-260, Math.min(260, car.slide));
  car.skid = Math.min(1, Math.abs(car.slide) / 220 + (car.drifting ? 0.45 : 0));

  // Move: forward along the heading plus the sideways slide.
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const px = -fy;
  const py = fx;
  car.x += (fx * car.speed + px * car.slide) * dt;
  car.y += (fy * car.speed + py * car.slide) * dt;

  // Keep the car inside the world.
  car.x = Math.max(30, Math.min(CONFIG.worldWidth - 30, car.x));
  car.y = Math.max(30, Math.min(CONFIG.worldHeight - 30, car.y));

  // Where are we on the track, and are we still on the asphalt?
  const near = nearestSample(car.x, car.y);
  car.offTrack = near.distance > CONFIG.roadHalfWidth;
  const prevIndex = car.sampleIndex;
  car.sampleIndex = near.index;

  // Unwrapped progress: a small index step forwards or backwards, with
  // the loop's wraparound folded in. A huge jump (a cut across the
  // infield) is ignored for lap purposes — see advanceProgress.
  let d = near.index - prevIndex;
  if (d < -TRACK_COUNT / 2) d += TRACK_COUNT;
  if (d > TRACK_COUNT / 2) d -= TRACK_COUNT;
  return { indexDelta: d, raceTime };
}

// Advance lap/checkpoint state from a small, honest index step. Returns
// 'lap' when a lap completes, 'checkpoint' when one is crossed, else null.
export function advanceProgress(car, indexDelta, raceTime, checkpoints) {
  // A step bigger than this in one frame is a teleport or a cut, not driving.
  if (Math.abs(indexDelta) > 60) return null;
  const before = car.progress;
  car.progress += indexDelta;

  // Crossed a checkpoint quarter this lap?
  let crossedCheckpoint = false;
  for (let k = car.nextCheckpoint; k < checkpoints.length; k++) {
    const line = car.lap * TRACK_COUNT + checkpoints[k];
    if (before < line && car.progress >= line) {
      car.nextCheckpoint = k + 1;
      car.checkpointsPassed++;
      crossedCheckpoint = true;
    }
  }

  // Crossed the start/finish line with every checkpoint behind us.
  const finishLine = (car.lap + 1) * TRACK_COUNT;
  if (before < finishLine && car.progress >= finishLine) {
    if (car.nextCheckpoint >= checkpoints.length) {
      const lapTime = raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap++;
      car.lapStart = raceTime;
      car.nextCheckpoint = 0;
      if (car.lap >= CONFIG.lapsToWin) {
        car.finished = true;
        car.finishTime = raceTime;
      }
      return 'lap';
    }
    // Crossed the line early (cut the last quarter): the lap does not count.
    car.progress = finishLine - 1;
    return null;
  }
  return crossedCheckpoint ? 'checkpoint' : null;
}

// Push two overlapping cars apart so the field cannot stack.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CONFIG.car.carLength * 0.8;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  a.speed *= 0.985; b.speed *= 0.985;
}
