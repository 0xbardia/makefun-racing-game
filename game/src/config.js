// config.js — every tunable number for Sunset Cliff Circuit lives here.
// One place to tune the race: track shape, laps, car feel, AI pace.
export const CONFIG = {
  trackName: 'Sunset Cliff Circuit',
  raceName: 'Cliffside Grand Prix',
  lapsToWin: 3,
  worldWidth: 3200,
  worldHeight: 2200,
  roadHalfWidth: 58,
  viewWidth: 1280,
  viewHeight: 720,

  // Player car feel (pixels, seconds).
  car: {
    accel: 430, // px/s^2 at full throttle
    brake: 760,
    reverseAccel: 260,
    maxSpeed: 640, // px/s ~ 230 km/h on the readout
    maxReverse: 130,
    offThrottleDrag: 130,
    offTrackDrag: 520, // grass and gravel bleed speed fast
    offTrackMax: 250, // soft cap while off the asphalt
    steerRate: 2.7, // rad/s at low speed
    steerAtSpeed: 0.45, // steering authority left at top speed
    grip: 9.0, // how fast sideways slide is killed on asphalt
    offTrackGrip: 4.0,
    driftGrip: 1.4, // handbrake / hard cornering slide
    driftSpeed: 380, // above this, hard steering starts a slide
    carLength: 46,
    carWidth: 24,
  },

  // Rival pace: a touch below the player's top speed so a clean race wins.
  ai: {
    baseSpeed: 0.78, // fraction of the player's max speed: quick enough to
    // punish sloppy driving, slow enough that a clean race wins
    skillSpread: 0.03, // rivals differ by up to this much
    rubberBand: 0.12, // pace swings at most this far either way
    lookAhead: 40, // samples ahead on the racing line to steer at (~500 px)
    cornerBrake: 0.72, // slow to this fraction before a tight corner
  },

  // The four cars on the grid. The player drives the red Comet.
  cars: [
    { name: 'Comet', driver: 'You', color: '#e5484d', dark: '#8f1d20', number: 7, player: true },
    { name: 'Vex', driver: 'Vex', color: '#2fb8a6', dark: '#14685e', number: 12, player: false },
    { name: 'Mara', driver: 'Mara', color: '#f2b705', dark: '#8a6a04', number: 23, player: false },
    { name: 'Ivo', driver: 'Ivo', color: '#8b5cf6', dark: '#4c2a9e', number: 41, player: false },
  ],

  // Countdown and race timing.
  countdownSeconds: 3,
  hudHeight: 64,
};

// km/h shown on the speedometer for a speed in px/s.
export function toKmh(pxPerSecond) {
  return Math.round(pxPerSecond * 0.36);
}

// "1:23.456" from a time in seconds.
export function formatLapTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

// Deterministic random: same seed, same trees and rocks every load.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
