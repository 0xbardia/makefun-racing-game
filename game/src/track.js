// track.js — the Sunset Cliff Circuit: its shape, its racing line, and
// everything a car needs to know about where it is on it.
// The track is a closed Catmull-Rom loop through hand-placed corners:
// a long south straight, a cliff-top east straight above the ocean,
// a tight north hairpin, and an S-curve back down the west side.
import { CONFIG, mulberry32 } from './config.js';

// Control points, clockwise. The loop never crosses itself, so the
// racing line is unambiguous and the minimap reads at a glance.
const CONTROL_POINTS = [
  [700, 1750], [1500, 1800], [2300, 1750], [2750, 1500],
  [2850, 1000], [2700, 500], [2100, 350], [1600, 300],
  [1200, 550], [900, 900], [1100, 1200], [700, 1400],
];

const SAMPLES_PER_SEGMENT = 60;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the loop into evenly spaced points with headings and curvature.
function sampleLoop() {
  const raw = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Resample to even spacing so progress maps cleanly to distance.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const count = Math.round(total / 12); // one sample about every 12 px
  const pts = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (j < raw.length - 1 && cum[j + 1] < target) j++;
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    const segLen = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / segLen;
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  const samples = pts.map((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const heading = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    const hPrev = Math.atan2(p[1] - prev[1], p[0] - prev[0]);
    let turn = heading - hPrev;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return { x: p[0], y: p[1], heading, curve: Math.abs(turn) };
  });
  return { samples, totalLength: total, count };
}

const track = sampleLoop();
export const TRACK_POINTS = track.samples;
export const TRACK_COUNT = track.count;
export const TRACK_LENGTH = track.totalLength;

// Four checkpoints: quarters of the lap. A lap only counts when a car
// has crossed each one in order, so cutting the infield gains nothing.
export const CHECKPOINTS = [
  Math.floor(TRACK_COUNT * 0.25),
  Math.floor(TRACK_COUNT * 0.5),
  Math.floor(TRACK_COUNT * 0.75),
];
export const START_INDEX = 0;

// Nearest centreline sample to a point. Brute force over ~800 samples is
// cheap, and the track never folds back on itself, so it is unambiguous.
export function nearestSample(x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < TRACK_COUNT; i++) {
    const s = TRACK_POINTS[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

export function pointAt(index) {
  return TRACK_POINTS[((index % TRACK_COUNT) + TRACK_COUNT) % TRACK_COUNT];
}

export function isOffTrack(x, y) {
  return nearestSample(x, y).distance > CONFIG.roadHalfWidth;
}

// Average curvature ahead of a sample, over the next `ahead` samples:
// 0 is a straight, 1 is the hairpin. The AI brakes on this.
export function curvatureAhead(index, ahead) {
  let sum = 0;
  for (let k = 0; k < ahead; k++) sum += TRACK_POINTS[(index + k) % TRACK_COUNT].curve;
  return sum / ahead;
}

// --- Scenery: trees, rocks and the cliff edge, placed once, deterministically.
function scatter() {
  const rng = mulberry32(20261202);
  const trees = [];
  const rocks = [];
  for (let i = 0; i < 260; i++) {
    const x = 80 + rng() * (CONFIG.worldWidth - 160);
    const y = 80 + rng() * (CONFIG.worldHeight - 160);
    if (nearestSample(x, y).distance < 150) continue; // keep the road clear
    if (x > 2920) continue; // the ocean side stays open
    if (rng() < 0.75) trees.push({ x, y, r: 12 + rng() * 14, shade: rng() });
    else rocks.push({ x, y, r: 8 + rng() * 12 });
  }
  return { trees, rocks };
}

export const SCENERY = scatter();
