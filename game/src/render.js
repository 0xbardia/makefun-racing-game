// render.js — everything the player sees: the cliffside world, the cars,
// the HUD that stays off the road, and the title / countdown / results
// screens. All drawing is plain canvas 2D, no images, no network.
import { CONFIG, formatLapTime, toKmh } from './config.js';
import { CHECKPOINTS, SCENERY, TRACK_COUNT, TRACK_POINTS } from './track.js';

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = CONFIG.viewWidth;
  const H = CONFIG.viewHeight;
  const buttons = {}; // name -> { x, y, w, h } for mouse clicks
  const skids = []; // fading tyre marks: { x, y, heading, life }

  function addSkid(x, y, heading) {
    skids.push({ x, y, heading, life: 1 });
    if (skids.length > 220) skids.shift();
  }

  function drawWorld(state, cam) {
    const { x: cx, y: cy, scale } = cam;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);

    // Grass base.
    ctx.fillStyle = '#4a7d3d';
    ctx.fillRect(cx - W / scale, cy - H / scale, (W / scale) * 2, (H / scale) * 2);

    // The ocean, east of the cliff: a blue band with a sandy shore.
    ctx.fillStyle = '#e8d9a0';
    ctx.fillRect(2930, 0, 40, CONFIG.worldHeight);
    ctx.fillStyle = '#2f6fb2';
    ctx.fillRect(2970, 0, CONFIG.worldWidth - 2970, CONFIG.worldHeight);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let y = 0; y < CONFIG.worldHeight; y += 90) {
      ctx.fillRect(2982, y + ((state.time * 12) % 90), 60, 4);
    }
    // Cliff edge: a dark rock line the east straight runs beside.
    ctx.strokeStyle = '#5d4a33';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(2928, 0);
    ctx.lineTo(2928, CONFIG.worldHeight);
    ctx.stroke();

    // Scenery.
    for (const r of SCENERY.rocks) {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(r.x - r.r * 0.3, r.y - r.r * 0.3, r.r * 0.5, 0, TAU);
      ctx.fill();
    }
    for (const t of SCENERY.trees) {
      ctx.fillStyle = '#2c5a24';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = t.shade > 0.5 ? '#3a7a30' : '#2f6b28';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, TAU);
      ctx.fill();
    }

    drawTrack(state);

    // Skid marks fade over a few seconds.
    for (const s of skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.heading);
      ctx.fillStyle = `rgba(20,20,20,${0.35 * s.life})`;
      ctx.fillRect(-14, -11, 28, 5);
      ctx.fillRect(-14, 6, 28, 5);
      ctx.restore();
    }

    // Cars, furthest first so overlaps look right.
    const order = [...state.cars].sort((a, b) => (a.y - b.y));
    for (const car of order) drawCar(car);

    ctx.restore();
  }

  function drawTrack(state) {
    const half = CONFIG.roadHalfWidth;
    // Asphalt.
    ctx.beginPath();
    TRACK_POINTS.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = '#3a3d46';
    ctx.lineWidth = half * 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Centre dashes.
    ctx.beginPath();
    TRACK_POINTS.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs where the road bends hard: the corners that reward
    // braking early.
    for (let i = 0; i < TRACK_COUNT; i += 6) {
      const p = TRACK_POINTS[i];
      if (p.curve < 0.012) continue;
      const nx = Math.cos(p.heading + Math.PI / 2);
      const ny = Math.sin(p.heading + Math.PI / 2);
      const red = Math.floor(i / 6) % 2 === 0;
      ctx.fillStyle = red ? '#d23c3c' : '#f2f2f2';
      ctx.fillRect(p.x + nx * half - 4, p.y + ny * half - 4, 8, 8);
      ctx.fillRect(p.x - nx * half - 4, p.y - ny * half - 4, 8, 8);
    }
    // Start/finish: a chequered band across the road.
    const s = TRACK_POINTS[0];
    const nx = Math.cos(s.heading + Math.PI / 2);
    const ny = Math.sin(s.heading + Math.PI / 2);
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        const along = (r + 0.5) * 8;
        const across = -half + (c + 0.5) * (half * 2 / 8);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(
          s.x + Math.cos(s.heading) * along + nx * across - 4,
          s.y + Math.sin(s.heading) * along + ny * across - 4, 8, 8,
        );
      }
    }
    // Checkpoint flags: small chequered posts at each quarter.
    for (const cp of CHECKPOINTS) {
      const p = TRACK_POINTS[cp];
      ctx.fillStyle = '#111';
      ctx.fillRect(p.x - 2, p.y - 34, 4, 34);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(p.x + 2, p.y - 34);
      ctx.lineTo(p.x + 18, p.y - 29);
      ctx.lineTo(p.x + 2, p.y - 24);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawCar(car) {
    const len = CONFIG.car.carLength;
    const wid = CONFIG.car.carWidth;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 4, len * 0.55, wid * 0.62, car.heading, 0, TAU);
    ctx.fill();
    ctx.rotate(car.heading);
    // Wheels.
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [[-len * 0.3, -wid / 2], [len * 0.3, -wid / 2], [-len * 0.3, wid / 2], [len * 0.3, wid / 2]]) {
      ctx.fillRect(wx - 7, wy - 3, 14, 6);
    }
    // Body: a nose, a cabin and a spoiler, so each car reads by silhouette.
    ctx.fillStyle = car.spec.color;
    roundRect(ctx, -len / 2, -wid / 2, len, wid, 8);
    ctx.fill();
    ctx.fillStyle = car.spec.dark;
    roundRect(ctx, -len * 0.18, -wid * 0.34, len * 0.36, wid * 0.68, 5);
    ctx.fill();
    ctx.fillStyle = '#bfe3f5';
    roundRect(ctx, -len * 0.08, -wid * 0.28, len * 0.2, wid * 0.56, 4);
    ctx.fill();
    // Spoiler.
    ctx.fillStyle = car.spec.dark;
    ctx.fillRect(-len / 2 - 2, -wid / 2 - 2, 5, wid + 4);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(len / 2 - 2, -wid / 2 + 3, 3, 5);
    ctx.fillRect(len / 2 - 2, wid / 2 - 8, 3, 5);
    // Number on the roof.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.spec.number), 2, 0);
    ctx.restore();

    // Off-track dust when the car is sliding on grass.
    if (car.offTrack && Math.abs(car.speed) > 60) {
      ctx.fillStyle = 'rgba(210,190,140,0.5)';
      ctx.beginPath();
      ctx.arc(car.x - Math.cos(car.heading) * 20, car.y - Math.sin(car.heading) * 20, 10, 0, TAU);
      ctx.fill();
    }
  }

  function drawMinimap(state) {
    const mw = 200;
    const mh = 132;
    const mx = W - mw - 16;
    const my = CONFIG.hudHeight + 12;
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(ctx, mx - 8, my - 8, mw + 16, mh + 16, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const sx = mw / CONFIG.worldWidth;
    const sy = mh / CONFIG.worldHeight;
    // Track outline.
    ctx.beginPath();
    TRACK_POINTS.forEach((p, i) => {
      const px = mx + p.x * sx;
      const py = my + p.y * sy;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = '#9aa0ad';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Start line.
    const s = TRACK_POINTS[0];
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(mx + s.x * sx - 3, my + s.y * sy - 3, 6, 6);
    // Cars as dots, the player bigger and white-ringed.
    for (const car of state.cars) {
      ctx.fillStyle = car.spec.color;
      ctx.beginPath();
      ctx.arc(mx + car.x * sx, my + car.y * sy, car.spec.player ? 5 : 4, 0, TAU);
      ctx.fill();
      if (car.spec.player) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(CONFIG.trackName.toUpperCase(), mx, my + mh + 22);
  }

  function drawHud(state) {
    const player = state.cars.find((c) => c.spec.player);
    // Top bar: the interface stays off the road.
    ctx.fillStyle = 'rgba(8,12,18,0.88)';
    ctx.fillRect(0, 0, W, CONFIG.hudHeight);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(0, CONFIG.hudHeight, W, 3);

    ctx.textBaseline = 'middle';
    // Left: lap.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lap + 1, CONFIG.lapsToWin)}/${CONFIG.lapsToWin}`, 18, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '13px sans-serif';
    ctx.fillText(CONFIG.trackName, 18, 50);
    // Position, big and centred.
    const pos = state.positions.indexOf(player) + 1;
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'}`, W / 2 - 130, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '13px sans-serif';
    ctx.fillText('POSITION', W / 2 - 130, 52);
    // Lap times.
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'left';
    const lapTime = state.raceTime - player.lapStart;
    ctx.fillText(`LAP ${formatLapTime(lapTime)}`, W / 2 - 40, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '13px sans-serif';
    ctx.fillText(`BEST ${formatLapTime(player.bestLap)}`, W / 2 - 40, 48);
    // Speed, big on the right.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(toKmh(Math.abs(player.speed))), W - 70, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('km/h', W - 62, 32);
    if (player.offTrack) {
      ctx.fillStyle = '#ff9d5c';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('OFF TRACK — SLOWING', W - 18, 54);
    }
    drawMinimap(state);
  }

  function drawButton(name, x, y, w, h, label, accent) {
    buttons[name] = { x, y, w, h };
    ctx.fillStyle = accent ? '#ffd23e' : 'rgba(255,255,255,0.16)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = accent ? '#8a6a04' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = accent ? '#1a1a1a' : '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  }

  function drawTrackOverview(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    roundRect(ctx, x - 12, y - 12, w + 24, h + 24, 12);
    ctx.fill();
    const sx = w / CONFIG.worldWidth;
    const sy = h / CONFIG.worldHeight;
    ctx.beginPath();
    TRACK_POINTS.forEach((p, i) => {
      const px = x + p.x * sx;
      const py = y + p.y * sy;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = '#3a3d46';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 2;
    ctx.stroke();
    const s = TRACK_POINTS[0];
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(x + s.x * sx - 5, y + s.y * sy - 5, 10, 10);
  }

  function drawTitle(state) {
    // The world behind the title, camera parked over the start straight.
    drawWorld(state, { x: 1500, y: 1750, scale: 0.55 });
    ctx.fillStyle = 'rgba(6,10,16,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('CLIFFSIDE GRAND PRIX', W / 2, 92);
    ctx.fillStyle = '#fff';
    ctx.font = '28px sans-serif';
    ctx.fillText(CONFIG.trackName, W / 2, 140);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '17px sans-serif';
    ctx.fillText('3 laps · 4 cars · one cliff-top circuit above the ocean', W / 2, 172);

    drawTrackOverview(W / 2 - 300, 210, 600, 300);
    // Grid cars on the overview, lined up behind the start line.
    ctx.font = 'bold 15px sans-serif';
    state.cars.forEach((car, i) => {
      ctx.fillStyle = car.spec.color;
      ctx.beginPath();
      ctx.arc(W / 2 - 54 + i * 36, 528, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(car.spec.name, W / 2 - 54 + i * 36, 552);
    });

    drawButton('start', W / 2 - 130, 590, 260, 56, 'START RACE  ▶', true);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '16px sans-serif';
    ctx.fillText('Drive: ↑ / W accelerate · ↓ / S brake · ← → steer · SPACE drift · R restart · M mute', W / 2, 672);
  }

  function drawCountdown(state) {
    drawWorld(state, state.camera);
    drawHud(state);
    const left = state.countdownLeft;
    const text = left > 0.2 ? String(Math.ceil(left)) : 'GO!';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = text === 'GO!' ? '#7ee787' : '#ffd23e';
    ctx.font = 'bold 130px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.fillText(text, W / 2, H / 2 - 20);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '20px sans-serif';
    ctx.fillText('Hold ↑ to launch — brake early for the hairpin', W / 2, H / 2 + 70);
  }

  function drawFinished(state) {
    drawWorld(state, state.camera);
    ctx.fillStyle = 'rgba(6,10,16,0.62)';
    ctx.fillRect(0, 0, W, H);
    const player = state.cars.find((c) => c.spec.player);
    const pos = state.positions.indexOf(player) + 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pos === 1 ? '#ffd23e' : '#fff';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : 'RACE COMPLETE', W / 2, 96);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '20px sans-serif';
    ctx.fillText(
      `You finished ${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} · best lap ${formatLapTime(player.bestLap)}`,
      W / 2, 140,
    );

    // Standings table.
    const tx = W / 2 - 260;
    const ty = 190;
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    roundRect(ctx, tx, ty, 520, 40 + state.positions.length * 44, 12);
    ctx.fill();
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'left';
    state.positions.forEach((car, i) => {
      const y = ty + 44 + i * 44;
      ctx.fillStyle = car.spec.color;
      ctx.beginPath();
      ctx.arc(tx + 30, y, 10, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(`${i + 1}. ${car.spec.driver} — ${car.spec.name}`, tx + 52, y);
      ctx.textAlign = 'right';
      const total = car.finished && car.finishTime != null
        ? formatLapTime(car.finishTime)
        : `LAP ${Math.min(car.lap + 1, CONFIG.lapsToWin)}/${CONFIG.lapsToWin}`;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(total, tx + 500, y);
      ctx.textAlign = 'left';
    });
    drawButton('again', W / 2 - 130, 560, 260, 56, 'RACE AGAIN  ↻', true);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('or press R', W / 2, 640);
  }

  function render(state) {
    ctx.clearRect(0, 0, W, H);
    // Skid marks age out.
    for (let i = skids.length - 1; i >= 0; i--) {
      skids[i].life -= 0.004;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
    if (state.phase === 'title') drawTitle(state);
    else if (state.phase === 'countdown') drawCountdown(state);
    else if (state.phase === 'finished') drawFinished(state);
    else {
      drawWorld(state, state.camera);
      drawHud(state);
      // Speed streaks at full tilt: the frame itself shows the speed.
      const player = state.cars.find((c) => c.spec.player);
      if (Math.abs(player.speed) > 520) {
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          const y = ((state.time * 900 + i * 97) % (H + 120)) - 60;
          ctx.beginPath();
          ctx.moveTo(20 + (i % 3) * 14, y);
          ctx.lineTo(90 + (i % 3) * 14, y + 46);
          ctx.stroke();
        }
      }
    }
    return buttons;
  }

  return { render, addSkid, buttons };
}
