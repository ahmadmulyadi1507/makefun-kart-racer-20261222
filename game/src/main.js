// Senja Grand Prix — Kart Pantai Kasemen.
// A complete kart racer: starting grid, 8 karts, 3 laps, item boxes
// (chili boost / shell shield / coconut drop), rival AI with rubber
// banding, lap timing, positions, minimap, results and restart.
// Keyboard + mouse/touch, static files, no network requests.
import {
  W, H, SEG_LEN, PLAYER_Z, CENTRIFUGAL, MAX_SPEED, BOOST_SPEED, ACCEL, BRAKE,
  DECEL, OFFROAD_DECEL, OFFROAD_LIMIT, TOTAL_LAPS, RACERS, ITEMS, clamp, overlap,
} from './config.js';
import { buildTrack, findSegment, gridSlots } from './track.js';
import { drawBackdrop, renderRoad, drawPlayer, drawHUD, drawTitle, drawResults, drawPause } from './render.js';
import { initAudio, engine, sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const { segments, trackLength } = buildTrack();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  segments, trackLength,
  phase: 'title',           // title | countdown | racing | paused | finished
  time: 0,
  position: 8, fieldSize: RACERS.length,
  lap: 1, raceTime: 0, lapStart: 0, lapTimes: [], finishTime: null,
  playerX: 0, playerY: 0, speed: 0, steerVis: 0, offroad: false,
  progress: 0,              // player distance from the line (negative on grid)
  item: null, shield: false, boostT: 0, spinT: 0,
  message: '', subMessage: '', messageUntil: 0, messageColor: '#ffd98a',
  standings: [], finalStandings: [],
  playerRacer: RACERS[0],
  skyOffset: 0, hillOffset: 0,
  countdownT: 0, lastCount: 4, bumpCooldown: 0,
};

let rivals = [];
function resetRace() {
  const slots = gridSlots(trackLength);
  state.progress = slots[0].z - trackLength;
  state.playerX = slots[0].offset;
  state.speed = 0; state.steerVis = 0; state.offroad = false;
  state.lap = 1; state.raceTime = 0; state.lapStart = 0; state.lapTimes = [];
  state.finishTime = null; state.item = null; state.shield = false;
  state.boostT = 0; state.spinT = 0; state.position = RACERS.length;
  state.message = ''; state.subMessage = ''; state.messageUntil = 0;
  for (const seg of segments) {
    seg.karts = [];
    seg.hazards = [];
    for (const box of seg.boxes) box.taken = 0;
  }
  rivals = RACERS.slice(1).map((racer, i) => ({
    racer, racerIndex: i + 1,
    progress: slots[i + 1].z - trackLength,
    offset: slots[i + 1].offset,
    speed: 0, speedRatio: 0, steerVis: 0,
    laneTarget: slots[i + 1].offset,
    laneTimer: 2 + i, item: null, itemTimer: 4 + i * 2.5,
    boostT: 0, shield: false, spinT: 0, finished: false, finishTime: null,
    wobble: i * 1.37,
  }));
  updateStandings();
  syncCamera();
}

function syncCamera() {
  const playerZ = ((state.progress % trackLength) + trackLength) % trackLength;
  state.positionZ = ((playerZ - PLAYER_Z) % trackLength + trackLength) % trackLength;
  if (state.phase !== 'finished') state.position = computePosition();
}

function computePosition() {
  let ahead = 0;
  for (const r of rivals) if (r.progress > state.progress) ahead++;
  return ahead + 1;
}

function updateStandings() {
  const me = { racer: RACERS[0], z: state.progress, progress: state.progress, finishTime: state.finishTime };
  const all = [me, ...rivals.map((r) => ({ racer: r.racer, z: r.progress, progress: r.progress, finishTime: r.finishTime }))];
  all.sort((a, b) => {
    if (a.finishTime && b.finishTime) return a.finishTime - b.finishTime;
    if (a.finishTime) return -1;
    if (b.finishTime) return 1;
    return b.progress - a.progress;
  });
  state.standings = all;
  state.position = computePosition();
}

function toast(message, sub = '', seconds = 1.6, color = '#ffd98a') {
  state.message = message;
  state.subMessage = sub;
  state.messageColor = color;
  state.messageUntil = state.time + seconds;
}

// ------------------------------------------------------------------- input
const keys = {};
let pointerSteer = null;
let pointerGas = false;
let drivePointerId = null;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  initAudio();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (state.phase === 'title' || state.phase === 'finished') startCountdown();
    else if (e.code === 'Space' && state.phase === 'racing') useItem();
  }
  if (e.code === 'KeyM') { setMuted(!isMuted()); toast(isMuted() ? 'SOUND OFF' : 'SOUND ON', '', 0.9); }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyR' && state.phase !== 'title') startCountdown();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => {
  for (const code of Object.keys(keys)) keys[code] = false;
  endPointer(null);
});

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
}
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  const p = canvasPoint(e);
  if (state.phase === 'title' || state.phase === 'finished') {
    startCountdown();
    // Holding the start click keeps the gas on for the GO.
    drivePointerId = e.pointerId;
    pointerGas = true;
    pointerSteer = clamp((p.x / W - 0.5) * 2.4, -1, 1);
    return;
  }
  if (p.y > H * 0.78 && p.x > W * 0.36 && p.x < W * 0.64) { useItem(); return; }
  if (drivePointerId !== null) return; // second finger: item tap only
  drivePointerId = e.pointerId;
  pointerGas = true;
  pointerSteer = clamp((p.x / W - 0.5) * 2.4, -1, 1);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerGas || e.pointerId !== drivePointerId) return;
  const p = canvasPoint(e);
  pointerSteer = clamp((p.x / W - 0.5) * 2.4, -1, 1);
});
const endPointer = (e) => {
  if (e && e.pointerId !== drivePointerId) return; // item-tap finger lifting
  drivePointerId = null;
  pointerGas = false;
  pointerSteer = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

function togglePause() {
  if (state.phase === 'racing' || state.phase === 'countdown') {
    state.phaseBeforePause = state.phase;
    state.phase = 'paused';
    engine(0, false);
  } else if (state.phase === 'paused') {
    state.phase = state.phaseBeforePause || 'racing';
  }
}

function startCountdown() {
  initAudio();
  resetRace();
  state.phase = 'countdown';
  state.countdownT = 3.6;
  state.lastCount = 4;
}

// ------------------------------------------------------------------- items
function grantItem() {
  // Catch-up weighting: the further back you are, the likelier a chili.
  const roll = Math.random();
  const chiliChance = 0.34 + (state.position - 1) * 0.045;
  const item = roll < chiliChance ? 'chili' : roll < chiliChance + 0.33 ? 'shell' : 'coconut';
  state.item = item;
  sfx.pickup();
  toast(`+ ${ITEMS[item].label}`, ITEMS[item].hint, 1.5, ITEMS[item].color);
}

function useItem() {
  if (!state.item || state.spinT > 0) return;
  const item = state.item;
  state.item = null;
  if (item === 'chili') {
    state.boostT = 2.6;
    sfx.boost();
    toast('CABAI TURBO!', 'feel the burn', 1.1, '#ff8a5c');
  } else if (item === 'shell') {
    state.shield = true;
    sfx.shield();
    toast('KERANG SHIELD UP', 'blocks one hit', 1.1, '#bfe9ff');
  } else if (item === 'coconut') {
    const behindZ = ((state.progress - SEG_LEN * 2.2) % trackLength + trackLength) % trackLength;
    findSegment(segments, behindZ).hazards.push({ offset: state.playerX, owner: 'player', life: 26 });
    sfx.drop();
    toast('KELAPA DROPPED', 'watch them swerve', 1.1, '#e8c98a');
  }
}

function hitHazard(kart, isPlayer) {
  if (kart.shield) {
    kart.shield = false;
    if (isPlayer) { sfx.shield(); toast('SHIELD BLOCKED IT!', '', 1.2, '#bfe9ff'); }
    return;
  }
  kart.spinT = 1.25;
  kart.boostT = 0;
  if (isPlayer) { sfx.spin(); toast('COCONUT!', 'you spun out', 1.3, '#ff8a5c'); }
}

// ------------------------------------------------------------------ update
function updatePlayer(dt) {
  const playerSeg = findSegment(segments, ((state.progress % trackLength) + trackLength) % trackLength);
  const speedRatio = state.speed / MAX_SPEED;
  const dx = dt * 2.15 * clamp(speedRatio, 0.25, 1.25);
  const startX = state.playerX;
  let steer = 0;
  if (keys.ArrowLeft || keys.KeyA) steer -= 1;
  if (keys.ArrowRight || keys.KeyD) steer += 1;
  if (pointerSteer != null) steer = pointerSteer;
  if (state.spinT > 0) steer = 0;
  state.playerX += steer * dx;
  state.steerVis += ((steer) - state.steerVis) * Math.min(1, dt * 10);
  // Centrifugal push in curves.
  state.playerX -= dx * speedRatio * playerSeg.curve * CENTRIFUGAL * 0.62;

  const gas = keys.ArrowUp || keys.KeyW || pointerGas;
  const brake = keys.ArrowDown || keys.KeyS;
  if (state.boostT > 0) {
    state.boostT -= dt;
    state.speed += (BOOST_SPEED - state.speed) * Math.min(1, dt * 1.9);
  } else if (state.spinT > 0) {
    state.spinT -= dt;
    state.speed = Math.max(0, state.speed - MAX_SPEED * 1.5 * dt);
  } else if (gas) {
    state.speed += ACCEL * dt * (1 - clamp(state.speed / MAX_SPEED, 0, 1) * 0.55);
  } else if (brake) {
    state.speed += BRAKE * dt;
  } else {
    state.speed += DECEL * dt;
  }

  state.offroad = Math.abs(state.playerX) > 1;
  if (state.offroad && state.boostT <= 0) {
    if (state.speed > OFFROAD_LIMIT) state.speed += OFFROAD_DECEL * dt;
  }
  state.playerX = clamp(state.playerX, -2.35, 2.35);
  state.speed = clamp(state.speed, 0, BOOST_SPEED);

  // Rival contact: rear-ending a kart costs speed and nudges you aside.
  state.bumpCooldown -= dt;
  for (const r of rivals) {
    const dz = r.progress - state.progress;
    if (dz > -SEG_LEN * 0.4 && dz < SEG_LEN * 0.85 && overlap(state.playerX, 0.52, r.offset, 0.52, 0.82)) {
      if (state.speed > r.speed) {
        state.speed = Math.max(r.speed * 0.9, state.speed * 0.72);
        state.playerX += (state.playerX < r.offset ? -1 : 1) * dt * 1.5;
        if (state.bumpCooldown <= 0) { sfx.bump(); state.bumpCooldown = 0.5; }
      }
    }
  }

  const prevLap = Math.floor(Math.max(0, state.progress) / trackLength) + 1;
  state.progress += state.speed * dt;
  const newLap = Math.floor(Math.max(0, state.progress) / trackLength) + 1;
  if (newLap > prevLap && state.progress < TOTAL_LAPS * trackLength) {
    const lapTime = state.raceTime - state.lapStart;
    state.lapTimes.push(lapTime);
    state.lapStart = state.raceTime;
    state.lap = newLap;
    if (newLap === TOTAL_LAPS) { sfx.finalLap(); toast('FINAL LAP!', 'bring it home', 1.8, '#ff8a5c'); }
    else { sfx.lap(); toast(`LAP ${newLap}/${TOTAL_LAPS}`, `last lap ${lapTime.toFixed(1)}s`, 1.6); }
  }
  state.lap = clamp(Math.floor(Math.max(0, state.progress) / trackLength) + 1, 1, TOTAL_LAPS);

  // Item boxes + hazards on the player's segment.
  const seg = findSegment(segments, ((state.progress % trackLength) + trackLength) % trackLength);
  for (const box of seg.boxes) {
    if (box.taken <= 0 && !state.item && overlap(state.playerX, 0.5, box.offset, 0.42, 1)) {
      box.taken = 7;
      grantItem();
    }
  }
  for (let i = seg.hazards.length - 1; i >= 0; i--) {
    const hz = seg.hazards[i];
    if (hz.owner !== 'player' && overlap(state.playerX, 0.46, hz.offset, 0.34, 1)) {
      seg.hazards.splice(i, 1);
      hitHazard(state, true);
    }
  }
  void startX;

  if (state.progress >= TOTAL_LAPS * trackLength && state.phase === 'racing') finishRace();
}

function updateRival(r, dt) {
  const z = ((r.progress % trackLength) + trackLength) % trackLength;
  const seg = findSegment(segments, z);
  const aheadSeg = segments[(seg.index + 9) % segments.length];
  // Target speed: skill, eased for sharp curves, rubber-banded to the player.
  let target = MAX_SPEED * r.racer.skill;
  if (r.finished) target = MAX_SPEED * 0.35; // victory roll-out, no more racing
  const curveLoad = Math.max(Math.abs(seg.curve), Math.abs(aheadSeg.curve));
  target *= clamp(1 - Math.max(0, curveLoad - 2.4) * 0.055, 0.68, 1);
  const gap = r.progress - state.progress;
  if (gap > SEG_LEN * 55) target *= 0.93;
  else if (gap < -SEG_LEN * 55) target *= 1.045;
  if (r.boostT > 0) { r.boostT -= dt; target = BOOST_SPEED * 0.96; }
  if (r.spinT > 0) { r.spinT -= dt; target = 0; }
  const rate = r.speed < target ? ACCEL * 0.82 : MAX_SPEED * 1.1;
  r.speed += clamp(target - r.speed, -rate * dt, rate * dt);
  r.speed = clamp(r.speed, 0, BOOST_SPEED);
  r.speedRatio = r.speed / MAX_SPEED;

  // Lane choice: wander, lean into curves, dodge hazards, chase boxes.
  r.laneTimer -= dt;
  if (r.laneTimer <= 0) {
    r.laneTimer = 1.6 + Math.random() * 2.6;
    r.laneTarget = clamp((Math.random() * 2 - 1) * 0.72 + Math.sin(state.time * 0.4 + r.wobble) * 0.18, -0.82, 0.82);
  }
  for (let ahead = 2; ahead <= 12; ahead++) {
    const lookSeg = segments[(seg.index + ahead) % segments.length];
    for (const hz of lookSeg.hazards) {
      if (hz.owner !== r.racer.name && Math.abs(hz.offset - r.offset) < 0.42) {
        r.laneTarget = clamp(hz.offset + (r.offset < hz.offset ? -0.62 : 0.62), -0.85, 0.85);
      }
    }
  }
  const prevOffset = r.offset;
  r.offset += clamp(r.laneTarget - r.offset, -dt * 0.85, dt * 0.85);
  r.offset -= (r.speed / MAX_SPEED) * seg.curve * CENTRIFUGAL * dt * 0.34;
  r.offset = clamp(r.offset, -0.92, 0.92);
  r.steerVis = clamp((r.offset - prevOffset) / Math.max(dt, 0.001) * 0.55, -1, 1);

  r.progress += r.speed * dt;
  if (!r.finished && r.progress >= TOTAL_LAPS * trackLength) {
    r.finished = true;
    r.finishTime = state.raceTime;
  }
  // Items: pick up from boxes, use after a while. Finished karts are done.
  if (r.finished) r.item = null;
  for (const box of seg.boxes) {
    if (box.taken <= 0 && !r.item && overlap(r.offset, 0.5, box.offset, 0.42, 1)) {
      box.taken = 7;
      r.item = ['chili', 'shell', 'coconut'][Math.floor(Math.random() * 3)];
      r.itemTimer = 1.5 + Math.random() * 4;
    }
  }
  if (r.item) {
    r.itemTimer -= dt;
    if (r.itemTimer <= 0) {
      if (r.item === 'chili') r.boostT = 2.4;
      else if (r.item === 'shell') r.shield = true;
      else {
        const behindZ = ((r.progress - SEG_LEN * 2.2) % trackLength + trackLength) % trackLength;
        findSegment(segments, behindZ).hazards.push({ offset: r.offset, owner: r.racer.name, life: 26 });
      }
      r.item = null;
    }
  }
  for (let i = seg.hazards.length - 1; i >= 0; i--) {
    const hz = seg.hazards[i];
    if (hz.owner !== r.racer.name && overlap(r.offset, 0.46, hz.offset, 0.34, 1)) {
      seg.hazards.splice(i, 1);
      hitHazard(r, false);
    }
  }
}

// Gentle separation so no two karts ever occupy the same patch of road:
// the kart behind is held to the leader's speed and nudged sideways.
function separateKarts(dt) {
  const all = [{ progress: state.progress, offset: state.playerX, speed: state.speed, isPlayer: true },
               ...rivals.map((r) => ({ progress: r.progress, offset: r.offset, speed: r.speed, rival: r }))];
  for (let i = 0; i < all.length; i++) {
    for (let j = 0; j < all.length; j++) {
      if (i === j) continue;
      const behind = all[i], aheadKart = all[j];
      const dz = aheadKart.progress - behind.progress;
      if (dz > 0 && dz < SEG_LEN * 0.8 && overlap(behind.offset, 0.5, aheadKart.offset, 0.5, 0.8)) {
        const push = (behind.offset < aheadKart.offset ? -1 : 1) * dt * 0.9;
        if (behind.isPlayer) state.playerX = clamp(state.playerX + push, -2.35, 2.35);
        else behind.rival.offset = clamp(behind.rival.offset + push, -0.92, 0.92);
        if (!behind.isPlayer && behind.rival.speed > aheadKart.speed) {
          behind.rival.speed = Math.max(aheadKart.speed * 0.94, behind.rival.speed * 0.96);
        }
      }
    }
  }
}

function placeRivalsOnSegments() {
  for (const seg of segments) seg.karts = [];
  for (const r of rivals) {
    const z = ((r.progress % trackLength) + trackLength) % trackLength;
    findSegment(segments, z).karts.push(r);
  }
}

function finishRace() {
  const lapTime = state.raceTime - state.lapStart;
  state.lapTimes.push(lapTime);
  state.finishTime = state.raceTime;
  state.phase = 'finished';
  updateStandings();
  state.finalStandings = state.standings;
  state.position = state.finalStandings.findIndex((r) => r.racer.player) + 1;
  sfx.finish();
  engine(0, false);
}

// -------------------------------------------------------------------- loop
function update(dt) {
  state.time += dt;
  // Item boxes respawn; dropped coconuts eventually rot away.
  for (const seg of segments) {
    for (const box of seg.boxes) if (box.taken > 0) box.taken -= dt;
    for (let i = seg.hazards.length - 1; i >= 0; i--) {
      seg.hazards[i].life -= dt;
      if (seg.hazards[i].life <= 0) seg.hazards.splice(i, 1);
    }
  }

  if (state.phase === 'countdown') {
    state.countdownT -= dt;
    const count = Math.ceil(state.countdownT - 0.6);
    if (count !== state.lastCount && count >= 1 && count <= 3) {
      state.lastCount = count;
      sfx.countBeep();
      toast(String(count), count === 3 ? 'SENJA GRAND PRIX — 8 karts on the grid' : 'ready…', 0.95, '#ffd98a');
    }
    // Revving on the grid.
    state.steerVis = Math.sin(state.time * 9) * 0.04;
    if (state.countdownT <= 0.6) {
      state.phase = 'racing';
      state.raceTime = 0;
      state.lapStart = 0;
      sfx.goBeep();
      toast('GO!', 'cross the finish first', 1.2, '#7ee06b');
    }
  } else if (state.phase === 'racing') {
    state.raceTime += dt;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      updatePlayer(step);
      for (const r of rivals) updateRival(r, step);
      separateKarts(step);
    }
  } else if (state.phase === 'finished') {
    // Victory roll-out: coast to a stop while rivals finish behind you.
    // The clock keeps running so their finish times stay honest; the
    // player's own finishTime and position are already locked.
    state.raceTime += dt;
    state.speed = Math.max(0, state.speed - MAX_SPEED * 0.35 * dt);
    state.progress += state.speed * dt;
    for (const r of rivals) updateRival(r, dt);
    updateStandings();
    state.finalStandings = state.standings;
    state.position = state.finalStandings.findIndex((r) => r.racer.player) + 1;
  } else if (state.phase === 'title') {
    // Slow dolly behind the grid so the title sits over the real scene.
    state.steerVis = Math.sin(state.time * 0.6) * 0.12;
  }

  placeRivalsOnSegments();
  if (state.phase !== 'finished') updateStandings();
  syncCamera();
  const playerSeg = findSegment(segments, ((state.progress % trackLength) + trackLength) % trackLength);
  state.skyOffset += playerSeg.curve * (state.speed / MAX_SPEED) * dt * 14;
  state.hillOffset += playerSeg.curve * (state.speed / MAX_SPEED) * dt * 30;
  engine(clamp(state.speed / MAX_SPEED, 0, 1.4), state.phase === 'racing' || state.phase === 'countdown');
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!frame.last) frame.last = now;
  let dt = Math.min(0.05, (now - frame.last) / 1000);
  frame.last = now;
  if (shot) dt = 0; // frozen, deterministic screenshot poses
  if (state.phase !== 'paused') update(dt);

  drawBackdrop(ctx, state.skyOffset, state.hillOffset, state.time);
  renderRoad(ctx, state);
  drawPlayer(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  else if (state.phase === 'finished') drawResults(ctx, state);
  else drawHUD(ctx, state);
  if (state.phase === 'paused') drawPause(ctx);
  drawTouchHints();
}

function drawTouchHints() {
  if (state.phase !== 'racing' || !('ontouchstart' in window)) return;
  ctx.fillStyle = 'rgba(16,10,36,0.4)';
  ctx.font = '900 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('◀', 60, H - 170);
  ctx.fillText('▶', W - 60, H - 170);
  ctx.font = '800 18px sans-serif';
  ctx.fillText('HOLD TO DRIVE · TAP CENTRE = ITEM', W / 2, H - 158);
}

// Fit the 1280x720 stage into the window, keeping the aspect ratio.
function resize() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
addEventListener('resize', resize);
resize();

// --------------------------------------------------------- screenshot poses
// ?shot=grid|race|boost|finish freezes a real game state (same code paths,
// same renderer) so the entry screenshots are honest renders of play.
function setupShot(name) {
  resetRace();
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdownT = 3.4;
    state.time = 12;
    toast('3', 'SENJA GRAND PRIX — 8 karts on the grid', 99, '#ffd98a');
  } else if (name === 'race') {
    state.phase = 'racing';
    state.time = 48;
    state.progress = trackLength + 21 * SEG_LEN; // lap 2, item row ahead
    state.playerX = -0.18;
    state.speed = MAX_SPEED * 0.86;
    state.steerVis = 0.35;
    state.lap = 2;
    state.raceTime = 24.6;
    state.lapTimes = [19.4];
    state.lapStart = 19.4;
    state.item = 'chili';
    const gaps = [26, 15, 7, -6, -14, -24, -38];
    rivals.forEach((r, i) => {
      r.progress = state.progress + gaps[i] * SEG_LEN;
      r.offset = [-0.5, 0.45, -0.62, 0.55, -0.55, 0.2, -0.3][i];
      r.speed = MAX_SPEED * 0.85;
      r.speedRatio = 0.85;
      r.steerVis = [0.3, -0.4, 0.2, -0.2, 0.4, -0.3, 0.1][i];
    });
    toast('+ CABAI TURBO', 'SPACE — fiery boost', 99, '#ff8a5c');
  } else if (name === 'boost') {
    state.phase = 'racing';
    state.time = 96;
    state.progress = trackLength * 2 + 248 * SEG_LEN; // final lap, lighthouse hill
    state.playerX = 0.22;
    state.speed = BOOST_SPEED * 0.97;
    state.steerVis = -0.55;
    state.lap = 3;
    state.raceTime = 49.8;
    state.lapTimes = [19.4, 18.7];
    state.lapStart = 38.1;
    state.boostT = 1.8;
    state.shield = false;
    state.item = null;
    const gaps = [9, -7, -16, -27, -40, -55, -72];
    rivals.forEach((r, i) => {
      r.progress = state.progress + gaps[i] * SEG_LEN;
      r.offset = [0.1, -0.5, 0.5, -0.25, 0.35, -0.6, 0.15][i];
      r.speed = MAX_SPEED * 0.92;
      r.speedRatio = 0.92;
      r.boostT = i === 0 ? 1.2 : 0;
      r.shield = i === 1;
    });
    toast('FINAL LAP!', 'one kart ahead — cabai turbo lit', 99, '#ff8a5c');
  } else if (name === 'finish') {
    state.phase = 'finished';
    state.time = 132;
    state.progress = TOTAL_LAPS * trackLength + 14 * SEG_LEN;
    state.playerX = 0;
    state.speed = MAX_SPEED * 0.4;
    state.lap = TOTAL_LAPS;
    state.raceTime = 57.3;
    state.lapTimes = [19.4, 18.7, 19.2];
    state.finishTime = 57.3;
    const gaps = [-11, -23, -38, -54, -73, -95, -120];
    rivals.forEach((r, i) => {
      r.progress = TOTAL_LAPS * trackLength + gaps[i] * SEG_LEN;
      r.offset = [-0.45, 0.4, -0.2, 0.55, -0.55, 0.25, -0.35][i];
      r.speed = MAX_SPEED * 0.7;
      r.speedRatio = 0.7;
      r.finishTime = i < 2 ? 58.1 + i * 1.3 : null;
      r.finished = i < 2;
    });
    updateStandings();
    state.finalStandings = state.standings;
    state.position = 1;
  } else {
    state.phase = 'title';
    state.time = 8;
  }
  placeRivalsOnSegments();
  if (name !== 'finish') updateStandings();
  syncCamera();
  if (name === 'finish') state.position = 1;
}

if (shot) setupShot(shot);
else { resetRace(); state.phase = 'title'; }
requestAnimationFrame(frame);
