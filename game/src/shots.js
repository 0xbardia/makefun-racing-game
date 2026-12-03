// shots.js — staged states for screenshots (?shot=start|race|finish).
// These are real renders of the game's own code: the same race state the
// player drives, placed mid-race so the cover shows the game at its best.
import { pointAt, TRACK_COUNT } from './track.js';

// Put a car at a point on the loop, mid-race, at speed.
function placeAt(car, sampleIndex, lap, speed) {
  const pt = pointAt(sampleIndex);
  car.x = pt.x;
  car.y = pt.y;
  car.heading = pt.heading;
  car.sampleIndex = sampleIndex;
  car.progress = lap * TRACK_COUNT + sampleIndex;
  car.lap = lap;
  car.lapStart = 0;
  car.speed = speed;
  car.slide = 0;
  car.nextCheckpoint = 0;
  car.checkpointsPassed = 0;
  car.finished = false;
  car.finishTime = null;
  car.lapTimes = lap > 0 ? [32.415, 31.208].slice(0, lap) : [];
  car.bestLap = car.lapTimes.length ? Math.min(...car.lapTimes) : null;
}

export function applyShot(game, shot) {
  if (shot === 'start') {
    game.toTitle();
    return;
  }
  if (shot === 'race') {
    // Mid-race, lap 2, on the long south straight: the player chasing the
    // yellow Mara down the straight, the field close, speed on the dial.
    // A straight, not a corner, so the self-driving cover stays on the road.
    game.startRace(true);
    const byName = (name) => game.state.cars.find((c) => c.spec.name === name);
    placeAt(byName('Comet'), 100, 1, 540); // player, just behind Mara
    placeAt(byName('Vex'), 165, 1, 550); // Vex ahead
    placeAt(byName('Mara'), 122, 1, 545); // Mara, just ahead of the player
    placeAt(byName('Ivo'), 60, 1, 530); // Ivo behind
    game.state.raceTime = 63.0;
    game.state.cars.forEach((c) => { c.lapStart = 63.0 - 12.4; });
    game.state.autoDrivePlayer = true; // the cover drives itself
    return;
  }
  if (shot === 'finish') {
    // The player has just won: results table on screen.
    game.startRace(true);
    const byName = (name) => game.state.cars.find((c) => c.spec.name === name);
    const cars = game.state.cars;
    placeAt(byName('Comet'), 20, 3, 0);
    byName('Comet').finished = true;
    byName('Comet').finishTime = 96.732;
    byName('Comet').lapTimes = [32.415, 31.208, 33.109];
    byName('Comet').bestLap = 31.208;
    placeAt(byName('Vex'), 700, 2, 0);
    byName('Vex').lapTimes = [33.104, 32.881];
    byName('Vex').bestLap = 32.881;
    placeAt(byName('Mara'), 640, 2, 0);
    byName('Mara').lapTimes = [33.902, 33.441];
    byName('Mara').bestLap = 33.441;
    placeAt(byName('Ivo'), 500, 2, 0);
    byName('Ivo').lapTimes = [34.512, 34.002];
    byName('Ivo').bestLap = 34.002;
    game.state.raceTime = 96.732;
    game.finishRace();
    return;
  }
}
