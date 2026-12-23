// All drawing: sunset sky over the Sunda Strait, the pseudo-3D road,
// procedural karts and scenery, and the race HUD. Canvas 2D only.
import { W, H, ROAD_W, SEG_LEN, DRAW_DIST, CAM_H, CAM_DEPTH, PLAYER_Z, FOG_DENSITY, TOTAL_LAPS, ITEMS, clamp, lerp, fmtTime } from './config.js';

const COLORS = {
  skyTop: '#2b1454', skyMid: '#7a2a6e', skyLow: '#e85d75', horizon: '#ffb35c',
  sun: '#ffd98a', sea: '#274b7a', seaGlint: '#ffb35c',
  mountain: '#3a2158', mountainFar: '#54306e',
  light: { road: '#4a4a58', grass: '#2e7d5b', sand: '#e8c98a', rumble: '#f2f2f2', lane: '#f7e8b0' },
  dark:  { road: '#43434f', grass: '#28704f', sand: '#dfc07e', rumble: '#d63b4a', lane: '#43434f' },
  start: { road: '#3c3c46', grass: '#2e7d5b', sand: '#e8c98a', rumble: '#f2f2f2', lane: '#f7e8b0' },
  fog: '#e8907a',
};

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * width) / 2);
}

// ---------------------------------------------------------------- sky/sea
export function drawBackdrop(ctx, skyOffset, hillOffset, time) {
  const horizonY = H * 0.52;
  const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
  grad.addColorStop(0, COLORS.skyTop);
  grad.addColorStop(0.45, COLORS.skyMid);
  grad.addColorStop(0.78, COLORS.skyLow);
  grad.addColorStop(1, COLORS.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, horizonY + 2);

  // Stars fading in at the top of the dusk.
  ctx.fillStyle = 'rgba(255,240,210,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173 + 41) % W;
    const sy = (i * 67 + 13) % Math.floor(H * 0.3);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * (1 - sy / (H * 0.34));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun, low over the strait, with a soft halo.
  const sunX = W * 0.68 - (skyOffset % W) * 0.12;
  const sunY = horizonY - 86;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,190,90,0.85)');
  halo.addColorStop(0.35, 'rgba(255,130,90,0.35)');
  halo.addColorStop(1, 'rgba(255,130,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(232,93,117,0.55)';
  for (let i = 0; i < 4; i++) ctx.fillRect(sunX - 64, sunY + 12 + i * 15, 128, 4 + i * 2);

  // Krakatau-like volcanic silhouettes across the water, two parallax rows.
  drawRidge(ctx, horizonY, 118, COLORS.mountainFar, hillOffset * 0.35, 7);
  drawRidge(ctx, horizonY, 76, COLORS.mountain, hillOffset * 0.7, 13);

  // Sea band with the sun's glitter path.
  const seaGrad = ctx.createLinearGradient(0, horizonY, 0, H * 0.66);
  seaGrad.addColorStop(0, '#7a4a72');
  seaGrad.addColorStop(0.25, COLORS.sea);
  seaGrad.addColorStop(1, '#1c3a63');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, horizonY, W, H * 0.16);
  ctx.fillStyle = COLORS.seaGlint;
  for (let i = 0; i < 46; i++) {
    const gy = horizonY + 4 + ((i * 29) % Math.floor(H * 0.13));
    const spread = 14 + (gy - horizonY) * 0.9;
    const gx = sunX + Math.sin(i * 12.9898) * spread + Math.sin(time * 2 + i) * 3;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.6 + i * 2.3));
    ctx.fillRect(gx - 9, gy, 18, 2.4);
  }
  ctx.globalAlpha = 1;
  // A couple of fishing boats with lanterns.
  drawBoat(ctx, W * 0.16 - (hillOffset % W) * 0.2, horizonY + 26, 1, time);
  drawBoat(ctx, W * 0.88 - (hillOffset % W) * 0.15, horizonY + 44, 1.35, time + 2);
}

function drawRidge(ctx, baseY, amp, color, offset, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= W; x += 16) {
    const t = (x + offset) * 0.004 + seed;
    const y = baseY - amp * (0.35 + 0.65 * Math.abs(Math.sin(t) * 0.7 + Math.sin(t * 2.7) * 0.3));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, baseY);
  ctx.closePath(); ctx.fill();
}

function drawBoat(ctx, x, y, s, time) {
  const bob = Math.sin(time * 1.4 + x * 0.01) * 2;
  ctx.save();
  ctx.translate(x, y + bob); ctx.scale(s, s);
  ctx.fillStyle = '#241436';
  ctx.beginPath();
  ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.lineTo(22, 10); ctx.lineTo(-22, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(-2, -30, 3, 30);
  ctx.beginPath();
  ctx.moveTo(1, -30); ctx.lineTo(1, -2); ctx.lineTo(24, -2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,220,170,0.85)';
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(-16, -8, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------- road
export function renderRoad(ctx, state) {
  const { segments, trackLength, positionZ: position, playerX, playerY } = state;
  const baseSegment = segments[Math.floor(position / SEG_LEN) % segments.length];
  const basePct = (position % SEG_LEN) / SEG_LEN;
  const playerSegment = segments[Math.floor((position + PLAYER_Z) / SEG_LEN) % segments.length];
  const playerPct = ((position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerYNow = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPct);
  let maxY = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePct);

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2) * FOG_DENSITY / 5;
    seg.clip = maxY;
    const camZ = position - (seg.looped ? trackLength : 0);
    project(seg.p1, playerX * ROAD_W - x, playerYNow + CAM_H, camZ, W, H);
    project(seg.p2, playerX * ROAD_W - x - dx, playerYNow + CAM_H, camZ, W, H);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawSegment(ctx, seg);
    maxY = seg.p1.screen.y;
  }

  // Sprites, boxes, hazards and rival karts, far to near.
  for (let n = DRAW_DIST - 1; n > 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    for (const spr of seg.sprites) drawSprite(ctx, seg, spr, state);
    for (const box of seg.boxes) if (box.taken <= 0) drawItemBox(ctx, seg, box, state.time);
    for (const hz of seg.hazards) drawHazard(ctx, seg, hz);
    for (const kart of seg.karts) drawRival(ctx, seg, kart, state);
  }
  void playerY;
}

function drawSegment(ctx, seg) {
  const c = COLORS[seg.color];
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const r1 = p1.w / 7, r2 = p2.w / 7;
  const l1 = p1.w / 36, l2 = p2.w / 36;
  // Ground: sand verge, then grass beyond.
  ctx.fillStyle = c.grass;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  poly(ctx, p1.x - p1.w - r1 * 2.6, p1.y, p1.x + p1.w + r1 * 2.6, p1.y,
            p2.x + p2.w + r2 * 2.6, p2.y, p2.x - p2.w - r2 * 2.6, p2.y, c.sand);
  poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, c.rumble);
  poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, c.rumble);
  poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, c.road);
  if (seg.color === 'start') {
    // Chequered start/finish paint across the asphalt.
    const cols = 8;
    for (let i = 0; i < cols; i++) {
      const t0 = i / cols, t1 = (i + 1) / cols;
      const col = (i + seg.index) % 2 ? '#f5f5f5' : '#22222c';
      poly(ctx,
        lerp(p1.x - p1.w, p1.x + p1.w, t0), p1.y, lerp(p1.x - p1.w, p1.x + p1.w, t1), p1.y,
        lerp(p2.x - p2.w, p2.x + p2.w, t1), p2.y, lerp(p2.x - p2.w, p2.x + p2.w, t0), p2.y, col);
    }
  } else if (seg.color === 'light') {
    for (const laneX of [-1 / 3, 1 / 3]) {
      poly(ctx, p1.x + p1.w * laneX - l1 / 2, p1.y, p1.x + p1.w * laneX + l1 / 2, p1.y,
                p2.x + p2.w * laneX + l2 / 2, p2.y, p2.x + p2.w * laneX - l2 / 2, p2.y, c.lane);
    }
  }
}

// ---------------------------------------------------------------- sprites
function spriteXY(seg, offset) {
  const scale = seg.p1.screen.scale;
  const x = seg.p1.screen.x + scale * offset * ROAD_W * (W / 2);
  const y = seg.p1.screen.y;
  return { x, y, scale };
}

function drawSprite(ctx, seg, spr, state) {
  const { x, y, scale } = spriteXY(seg, spr.offset);
  const s = scale * 470000 * (spr.scale || 1);
  if (s < 0.6 || y < -200) return;
  ctx.save();
  if (seg.clip < H) { ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip(); }
  ctx.translate(x, y);
  switch (spr.type) {
    case 'palm': drawPalm(ctx, s, spr.offset); break;
    case 'lamp': drawLamp(ctx, s, state.time); break;
    case 'bush': drawBush(ctx, s); break;
    case 'umbrella': drawUmbrella(ctx, s); break;
    case 'sign': drawSign(ctx, s); break;
    case 'grandstand': drawGrandstand(ctx, s, state.time); break;
    case 'gantry': drawGantry(ctx, seg, state); break;
    case 'banner': drawBanner(ctx, seg, 'SENJA GRAND PRIX'); break;
    case 'lighthouse': drawLighthouse(ctx, s, state.time); break;
    case 'warung': drawWarung(ctx, s); break;
    case 'crane': drawCrane(ctx, s); break;
  }
  ctx.restore();
}

function drawPalm(ctx, s, offset) {
  const lean = offset > 0 ? -0.16 : 0.16;
  ctx.strokeStyle = '#5a4030';
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(lean * s * 0.5, -s * 0.55, lean * s, -s * 1.05);
  ctx.stroke();
  const tx = lean * s, ty = -s * 1.05;
  ctx.strokeStyle = '#1f7a4d';
  ctx.lineWidth = Math.max(1, s * 0.028);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + i * 0.14);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * s * 0.34, ty - Math.sin(a) * s * 0.3,
                         tx + Math.cos(a) * s * 0.52, ty - Math.sin(a) * s * 0.3 + s * 0.22);
    ctx.stroke();
  }
  ctx.fillStyle = '#6e4a26';
  for (const d of [-0.05, 0.05]) { ctx.beginPath(); ctx.arc(tx + d * s, ty + s * 0.05, s * 0.045, 0, Math.PI * 2); ctx.fill(); }
}

function drawLamp(ctx, s, time) {
  ctx.strokeStyle = '#2c2c3a';
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.95); ctx.stroke();
  const glow = ctx.createRadialGradient(0, -s * 0.98, 1, 0, -s * 0.98, s * 0.34);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)');
  glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-s * 0.36, -s * 1.34, s * 0.72, s * 0.72);
  ctx.fillStyle = '#ffe2a0';
  ctx.beginPath(); ctx.arc(0, -s * 0.98, Math.max(1.2, s * 0.055), 0, Math.PI * 2); ctx.fill();
  void time;
}

function drawBush(ctx, s) {
  ctx.fillStyle = '#1c6b44';
  for (const [dx, dy, r] of [[-0.16, -0.1, 0.2], [0.05, -0.18, 0.26], [0.24, -0.08, 0.17]]) {
    ctx.beginPath(); ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ff8fb0';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(Math.sin(i * 7.3) * s * 0.22, -s * (0.1 + (i % 3) * 0.09), Math.max(1, s * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawUmbrella(ctx, s) {
  ctx.strokeStyle = '#e8e0d0';
  ctx.lineWidth = Math.max(1, s * 0.025);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * 0.06, -s * 0.62); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#ff5d73' : '#fff3e0';
    ctx.beginPath();
    ctx.moveTo(s * 0.06, -s * 0.66);
    const a0 = Math.PI + (i / 6) * Math.PI, a1 = Math.PI + ((i + 1) / 6) * Math.PI;
    ctx.arc(s * 0.06, -s * 0.62, s * 0.46, a0, a1);
    ctx.closePath(); ctx.fill();
  }
}

function drawSign(ctx, s) {
  ctx.fillStyle = '#4a4a58';
  ctx.fillRect(-s * 0.025, -s * 0.62, s * 0.05, s * 0.62);
  ctx.fillStyle = '#ffb35c';
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, -s * 0.92); ctx.lineTo(s * 0.3, -s * 0.92);
  ctx.lineTo(s * 0.3, -s * 0.6); ctx.lineTo(-s * 0.3, -s * 0.6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#33200f';
  ctx.font = `bold ${Math.max(6, s * 0.17)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('KASEMEN', 0, -s * 0.76);
}

function drawGrandstand(ctx, s, time) {
  const w = s * 2.5, h = s * 0.95;
  ctx.fillStyle = '#3a2a5e';
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = '#ff5d73';
  ctx.beginPath();
  ctx.moveTo(-w / 2 - s * 0.12, -h); ctx.lineTo(w / 2 + s * 0.12, -h);
  ctx.lineTo(w / 2, -h - s * 0.22); ctx.lineTo(-w / 2, -h - s * 0.22);
  ctx.closePath(); ctx.fill();
  const crowd = ['#ffd166', '#7ee06b', '#3fa9ff', '#ff8fb0', '#fff3e0', '#9b6bff'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 22; i++) {
      const bob = Math.sin(time * 5 + i * 1.3 + row) * s * 0.012;
      ctx.fillStyle = crowd[(i + row * 3) % crowd.length];
      ctx.beginPath();
      ctx.arc(-w / 2 + (i + 0.5) * (w / 22), -h + s * (0.18 + row * 0.19) + bob, Math.max(1, s * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#fff3e0';
  ctx.font = `bold ${Math.max(7, s * 0.16)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SENJA GP', 0, -h - s * 0.3);
}

function arch(ctx, seg, topColor, text, textColor) {
  const scale = seg.p1.screen.scale;
  const cx = seg.p1.screen.x, y = seg.p1.screen.y;
  const halfW = scale * ROAD_W * (W / 2) * 1.18;
  const top = y - scale * 684000;
  if (halfW < 8) return;
  ctx.fillStyle = '#2c2c3a';
  const postW = Math.max(2, halfW * 0.045);
  ctx.fillRect(cx - halfW - postW / 2, top, postW, y - top);
  ctx.fillRect(cx + halfW - postW / 2, top, postW, y - top);
  ctx.fillStyle = topColor;
  const beamH = Math.max(6, halfW * 0.17);
  ctx.fillRect(cx - halfW - postW, top, halfW * 2 + postW * 2, beamH);
  // Chequered trim under the beam.
  const sq = beamH / 2;
  for (let x = cx - halfW; x < cx + halfW; x += sq) {
    ctx.fillStyle = Math.floor((x - cx) / sq) % 2 ? '#f5f5f5' : '#22222c';
    ctx.fillRect(x, top + beamH, sq, sq);
  }
  ctx.fillStyle = textColor;
  ctx.font = `900 ${Math.max(8, beamH * 0.62)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, top + beamH / 2 + 1);
}

function drawGantry(ctx, seg, state) {
  const label = state.phase === 'countdown' ? 'READY…' : 'START · FINISH';
  arch(ctx, seg, '#20306e', label, '#ffd98a');
}
function drawBanner(ctx, seg, text) { arch(ctx, seg, '#7a2a6e', text, '#fff3e0'); }

function drawLighthouse(ctx, s, time) {
  const h = s * 1.9, w = s * 0.34;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f5f0e6' : '#d63b4a';
    const y0 = -h * (i / 5), y1 = -h * ((i + 1) / 5);
    const w0 = w * (1 - i * 0.09), w1 = w * (1 - (i + 1) * 0.09);
    poly(ctx, -w0 / 2, y0, w0 / 2, y0, w1 / 2, y1, -w1 / 2, y1, ctx.fillStyle);
  }
  ctx.fillStyle = '#2c2c3a';
  ctx.fillRect(-w * 0.34, -h - s * 0.16, w * 0.68, s * 0.16);
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, -h - s * 0.16); ctx.lineTo(w * 0.44, -h - s * 0.16); ctx.lineTo(0, -h - s * 0.42);
  ctx.closePath(); ctx.fill();
  // Rotating beam.
  const beamA = Math.sin(time * 0.9) * 0.5;
  const bx = Math.cos(beamA) * s * 2.6, by = -h - s * 0.08 + Math.sin(beamA) * s * 0.5;
  const grad = ctx.createLinearGradient(0, -h, bx, by);
  grad.addColorStop(0, 'rgba(255,230,160,0.75)');
  grad.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -h - s * 0.14); ctx.lineTo(bx, by - s * 0.3); ctx.lineTo(bx, by + s * 0.3); ctx.lineTo(0, -h + s * 0.02);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(0, -h - s * 0.08, Math.max(1.5, s * 0.07), 0, Math.PI * 2); ctx.fill();
}

function drawWarung(ctx, s) {
  const w = s * 1.15, h = s * 0.62;
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = '#37c8a3';
  ctx.beginPath();
  ctx.moveTo(-w / 2 - s * 0.1, -h); ctx.lineTo(w / 2 + s * 0.1, -h);
  ctx.lineTo(w / 2 - s * 0.08, -h - s * 0.3); ctx.lineTo(-w / 2 + s * 0.08, -h - s * 0.3);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.font = `bold ${Math.max(6, s * 0.15)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('WARUNG KOPI', 0, -h - s * 0.12);
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(-w / 2 + (i + 0.5) * (w / 5), -h + s * 0.16, Math.max(1, s * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(20,12,30,0.75)';
  ctx.fillRect(-w / 2 + s * 0.08, -h + s * 0.3, w - s * 0.16, h - s * 0.3);
}

function drawCrane(ctx, s) {
  ctx.strokeStyle = '#33415e';
  ctx.lineWidth = Math.max(1.5, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -s * 1.7);
  ctx.moveTo(-s * 0.9, -s * 1.7); ctx.lineTo(s * 1.15, -s * 1.7);
  ctx.moveTo(0, -s * 1.95); ctx.lineTo(s * 1.15, -s * 1.7);
  ctx.moveTo(0, -s * 1.95); ctx.lineTo(-s * 0.9, -s * 1.7);
  ctx.moveTo(s * 0.85, -s * 1.7); ctx.lineTo(s * 0.85, -s * 1.05);
  ctx.stroke();
  ctx.fillStyle = '#e85d75';
  ctx.fillRect(s * 0.62, -s * 1.05, s * 0.46, s * 0.24);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, -s * 1.95, Math.max(1.5, s * 0.05), 0, Math.PI * 2); ctx.fill();
}

// ------------------------------------------------------------- item boxes
export function drawItemBox(ctx, seg, box, time) {
  const { x, y, scale } = spriteXY(seg, box.offset);
  const s = scale * 180000;
  if (s < 2) return;
  const bob = Math.sin(time * 3.2 + seg.index) * s * 0.14;
  const cy = y - s * 0.85 + bob;
  ctx.save();
  if (seg.clip < H) { ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip(); }
  const glow = ctx.createRadialGradient(x, cy, 1, x, cy, s * 1.5);
  glow.addColorStop(0, 'rgba(255,209,102,0.75)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 1.5, cy - s * 1.5, s * 3, s * 3);
  // Spinning gift cube, two faces.
  const spin = Math.abs(Math.cos(time * 2.4 + seg.index * 0.7));
  const hw = s * (0.35 + spin * 0.4);
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(x - hw, cy - s * 0.55, hw * 2, s * 1.1);
  ctx.fillStyle = '#e85d75';
  ctx.fillRect(x - hw, cy - s * 0.12, hw * 2, s * 0.24);
  ctx.fillRect(x - s * 0.09, cy - s * 0.55, s * 0.18, s * 1.1);
  ctx.fillStyle = '#fff3e0';
  ctx.font = `900 ${Math.max(7, s * 0.72)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', x, cy + 1);
  ctx.restore();
}

function drawHazard(ctx, seg, hz) {
  const { x, y, scale } = spriteXY(seg, hz.offset);
  const s = scale * 93600;
  if (s < 1.5) return;
  ctx.save();
  if (seg.clip < H) { ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip(); }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y, s * 1.15, s * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a26';
  ctx.beginPath(); ctx.arc(x, y - s * 0.72, s * 0.78, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5e3818';
  for (const d of [-0.28, 0, 0.28]) {
    ctx.beginPath(); ctx.arc(x + d * s, y - s * 0.98, s * 0.13, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------- karts
// Rear-view kart, drawn procedurally: fat rear tyres, bodywork, seat,
// driver with helmet, steering arms, exhausts. `w` is the on-screen width.
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.78;
  const steer = opts.steer || 0;
  const bounce = opts.bounce || 0;
  ctx.save();
  ctx.translate(x, y + bounce);
  if (opts.spin) ctx.rotate(opts.spin);
  ctx.rotate(steer * 0.045);

  // Shadow.
  ctx.fillStyle = 'rgba(10,6,24,0.42)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.015, w * 0.54, h * 0.085, 0, 0, Math.PI * 2); ctx.fill();

  // Boost flames.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const fl = h * (0.34 + Math.random() * 0.22);
      const grad = ctx.createLinearGradient(side * w * 0.17, -h * 0.16, side * w * 0.17, -h * 0.16 + fl);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.4, '#ff9a3d'); grad.addColorStop(1, 'rgba(255,75,51,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.17 - w * 0.055, -h * 0.17);
      ctx.lineTo(side * w * 0.17 + w * 0.055, -h * 0.17);
      ctx.lineTo(side * w * 0.17, -h * 0.17 + fl);
      ctx.closePath(); ctx.fill();
    }
  }

  // Rear tyres with hubcaps and tread blocks.
  for (const side of [-1, 1]) {
    const tx = side * w * 0.40, tw = w * 0.20, th = h * 0.42;
    ctx.fillStyle = '#191922';
    roundRect(ctx, tx - tw / 2, -th, tw, th, tw * 0.34); ctx.fill();
    ctx.fillStyle = '#2c2c3a';
    for (let i = 0; i < 4; i++) ctx.fillRect(tx - tw / 2, -th + (i + 0.5) * (th / 4) - th * 0.045, tw, th * 0.09);
    ctx.fillStyle = '#c8ccd8';
    ctx.beginPath(); ctx.arc(tx, -th / 2, tw * 0.30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = racer.kart;
    ctx.beginPath(); ctx.arc(tx, -th / 2, tw * 0.17, 0, Math.PI * 2); ctx.fill();
  }
  // Front tyres peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#191922';
    roundRect(ctx, side * w * 0.335 - w * 0.055, -h * 0.47, w * 0.11, h * 0.27, w * 0.04); ctx.fill();
  }

  // Chassis + rear bodywork.
  ctx.fillStyle = shade(racer.kart, -38);
  roundRect(ctx, -w * 0.36, -h * 0.34, w * 0.72, h * 0.26, h * 0.07); ctx.fill();
  ctx.fillStyle = racer.kart;
  roundRect(ctx, -w * 0.345, -h * 0.42, w * 0.69, h * 0.24, h * 0.08); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -w * 0.345, -h * 0.42, w * 0.69, h * 0.07, h * 0.035); ctx.fill();
  // Number plate.
  ctx.fillStyle = '#fff8ea';
  roundRect(ctx, -w * 0.105, -h * 0.40, w * 0.21, h * 0.185, h * 0.03); ctx.fill();
  ctx.fillStyle = '#20306e';
  ctx.font = `900 ${h * 0.15}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(opts.number ?? ''), 0, -h * 0.305);
  // Exhaust pipes.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#9aa0b0';
    roundRect(ctx, side * w * 0.17 - w * 0.045, -h * 0.235, w * 0.09, h * 0.085, h * 0.03); ctx.fill();
    ctx.fillStyle = '#3a3a48';
    ctx.beginPath(); ctx.ellipse(side * w * 0.17, -h * 0.155, w * 0.036, h * 0.026, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Rear wing.
  ctx.fillStyle = shade(racer.kart, -18);
  roundRect(ctx, -w * 0.40, -h * 0.60, w * 0.80, h * 0.085, h * 0.03); ctx.fill();
  ctx.fillRect(-w * 0.05, -h * 0.53, w * 0.10, h * 0.13);
  for (const side of [-1, 1]) ctx.fillRect(side * w * 0.40 - w * 0.022, -h * 0.66, w * 0.045, h * 0.17);

  // Seat back + driver torso.
  ctx.fillStyle = '#26263a';
  roundRect(ctx, -w * 0.20, -h * 0.72, w * 0.40, h * 0.34, h * 0.09); ctx.fill();
  ctx.fillStyle = racer.suit;
  roundRect(ctx, -w * 0.165, -h * 0.80, w * 0.33, h * 0.34, h * 0.11); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.028, -h * 0.80, w * 0.056, h * 0.30);
  // Arms to the wheel, turned by steering.
  ctx.strokeStyle = racer.suit;
  ctx.lineWidth = Math.max(1.5, w * 0.075);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.15, -h * 0.72);
    ctx.quadraticCurveTo(side * w * 0.27, -h * 0.62, side * w * 0.185 + steer * w * 0.05, -h * 0.545 + side * steer * h * 0.035);
    ctx.stroke();
    ctx.fillStyle = racer.skin;
    ctx.beginPath();
    ctx.arc(side * w * 0.185 + steer * w * 0.05, -h * 0.545 + side * steer * h * 0.035, w * 0.042, 0, Math.PI * 2);
    ctx.fill();
  }
  // Steering wheel.
  ctx.strokeStyle = '#191922';
  ctx.lineWidth = Math.max(1.5, w * 0.035);
  ctx.beginPath();
  ctx.ellipse(steer * w * 0.05, -h * 0.545, w * 0.185, h * 0.085, steer * 0.28, 0, Math.PI * 2);
  ctx.stroke();

  // Helmet: shell, stripe, visor band at the back, chin bar.
  const hx = steer * w * 0.035, hy = -h * 0.955, hr = w * 0.168;
  ctx.fillStyle = racer.kart;
  ctx.beginPath(); ctx.arc(hx, hy, hr, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(hx - hr, hy - hr * 0.12, hr * 2, hr * 0.72);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(hx - hr * 0.22, hy - hr * 0.98, hr * 0.44, hr * 1.5);
  ctx.fillStyle = '#20306e';
  roundRect(ctx, hx - hr * 0.92, hy + hr * 0.18, hr * 1.84, hr * 0.34, hr * 0.16); ctx.fill();
  ctx.fillStyle = racer.skin;
  roundRect(ctx, hx - hr * 0.55, hy + hr * 0.55, hr * 1.1, hr * 0.34, hr * 0.15); ctx.fill();

  // Shield bubble.
  if (opts.shield) {
    const grad = ctx.createRadialGradient(0, -h * 0.55, w * 0.1, 0, -h * 0.55, w * 0.62);
    grad.addColorStop(0, 'rgba(180,240,255,0.05)');
    grad.addColorStop(0.85, 'rgba(140,220,255,0.16)');
    grad.addColorStop(1, 'rgba(200,245,255,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(0, -h * 0.52, w * 0.60, h * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(210,248,255,0.8)';
    ctx.lineWidth = Math.max(1.5, w * 0.012);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amt, 0, 255);
  const b = clamp((n & 0xff) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawRival(ctx, seg, kart, state) {
  const scale = seg.p1.screen.scale;
  const destX = seg.p1.screen.x + scale * kart.offset * ROAD_W * (W / 2);
  const destY = seg.p1.screen.y;
  const destW = seg.p1.screen.w * 0.30;
  if (destW < 3) return;
  ctx.save();
  if (seg.clip < H) { ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip(); }
  const bounce = Math.sin(state.time * 22 + kart.racerIndex * 2.4) * destW * 0.006 * kart.speedRatio;
  drawKart(ctx, destX, destY, destW, kart.racer, {
    steer: kart.steerVis, number: kart.racerIndex + 1,
    boost: kart.boostT > 0, shield: kart.shield, bounce,
    spin: kart.spinT > 0 ? Math.sin(state.time * 26) * 0.5 : 0,
  });
  // Name plate so the field reads at a glance.
  if (destW > 34) {
    ctx.font = `800 ${clamp(destW * 0.13, 9, 17)}px sans-serif`;
    ctx.textAlign = 'center';
    const label = kart.racer.name;
    const tw = ctx.measureText(label).width + 14;
    const ly = destY - destW * 0.92;
    ctx.fillStyle = 'rgba(16,10,36,0.62)';
    roundRect(ctx, destX - tw / 2, ly - 11, tw, 21, 10); ctx.fill();
    ctx.fillStyle = '#fff3e0';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, destX, ly);
    ctx.fillStyle = kart.racer.kart;
    ctx.beginPath();
    ctx.moveTo(destX - 5, ly + 10); ctx.lineTo(destX + 5, ly + 10); ctx.lineTo(destX, ly + 17);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawPlayer(ctx, state) {
  const speedRatio = state.speed / (200 * 60);
  const bounce = Math.sin(state.time * 26) * 2.2 * clamp(speedRatio, 0, 1);
  const w = 330;
  const x = W / 2 + state.steerVis * 26;
  const y = H - 26 + bounce;
  // Drift smoke / off-road dust.
  if ((Math.abs(state.steerVis) > 0.75 && speedRatio > 0.55) || state.offroad) {
    ctx.fillStyle = state.offroad ? 'rgba(232,201,138,0.5)' : 'rgba(240,240,245,0.45)';
    for (let i = 0; i < 7; i++) {
      const px = x + (Math.random() - 0.5) * w * 0.85;
      const py = y - Math.random() * 26;
      ctx.beginPath(); ctx.arc(px, py, 9 + Math.random() * 17, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawKart(ctx, x, y, w, state.playerRacer, {
    steer: state.steerVis, number: 1,
    boost: state.boostT > 0, shield: state.shield, bounce: 0,
    spin: state.spinT > 0 ? Math.sin(state.time * 26) * 0.55 : 0,
  });
  // Speed streaks at boost.
  if (state.boostT > 0) {
    ctx.strokeStyle = 'rgba(255,240,200,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + state.time * 3;
      const r0 = 330 + (i % 3) * 60, r1 = r0 + 90;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
      ctx.stroke();
    }
  }
}

// --------------------------------------------------------------------- HUD
let minimapCache = null;
// Stylised circuit outline (start at bottom-left, beach sweep along the top,
// lighthouse hill right, harbour hairpin bottom-right), sampled from a
// closed Catmull-Rom spline so progress maps cleanly onto the loop.
function minimapPoints() {
  if (minimapCache) return minimapCache;
  const ctrl = [
    [0.10, 0.86], [0.30, 0.78], [0.44, 0.52], [0.40, 0.24], [0.58, 0.08],
    [0.82, 0.14], [0.94, 0.38], [0.80, 0.58], [0.88, 0.84], [0.64, 0.94],
    [0.42, 0.88], [0.22, 0.96],
  ];
  const pts = [];
  const per = 40;
  for (let i = 0; i < ctrl.length; i++) {
    const p0 = ctrl[(i - 1 + ctrl.length) % ctrl.length];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % ctrl.length];
    const p3 = ctrl[(i + 2) % ctrl.length];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const cat = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push({ x: cat(p0[0], p1[0], p2[0], p3[0]), y: cat(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  minimapCache = pts;
  return minimapCache;
}

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(16,10,36,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,140,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');

export function drawHUD(ctx, state) {
  ctx.textBaseline = 'alphabetic';

  // Position + lap, top-left.
  panel(ctx, 22, 20, 218, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 54px sans-serif';
  const posLabel = ordinal(state.position);
  ctx.fillText(posLabel, 40, 82);
  const posW = ctx.measureText(posLabel).width;
  ctx.fillStyle = 'rgba(255,243,224,0.75)';
  ctx.font = '700 17px sans-serif';
  ctx.fillText(`of ${state.fieldSize}`, 48 + posW, 82);
  ctx.fillStyle = '#fff3e0';
  ctx.font = '900 25px sans-serif';
  ctx.fillText(`LAP ${Math.min(state.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 40, 114);
  if (state.lap === TOTAL_LAPS && state.phase === 'racing') {
    ctx.fillStyle = '#ff8a5c';
    ctx.font = '900 15px sans-serif';
    ctx.fillText('FINAL LAP!', 150, 114);
  }

  // Race clock + lap times, top-centre.
  panel(ctx, W / 2 - 128, 20, 256, 76);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3e0';
  ctx.font = '900 32px sans-serif';
  ctx.fillText(fmtTime(state.raceTime), W / 2, 58);
  ctx.fillStyle = 'rgba(255,243,224,0.8)';
  ctx.font = '700 15px sans-serif';
  const last = state.lapTimes[state.lapTimes.length - 1];
  const best = state.lapTimes.length ? Math.min(...state.lapTimes) : null;
  ctx.fillText(`LAST ${fmtTime(last)}   BEST ${fmtTime(best)}`, W / 2, 84);

  // Minimap + standings, top-right.
  panel(ctx, W - 238, 20, 216, 196);
  const pts = minimapPoints(state.segments);
  const mx = W - 222, my = 34, mw = 184, mh = 108;
  ctx.strokeStyle = 'rgba(255,243,224,0.85)';
  ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = mx + p.x * mw, py = my + p.y * mh;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  for (const r of state.standings) {
    const frac = (((r.z % state.trackLength) + state.trackLength) % state.trackLength) / state.trackLength;
    const idx = Math.floor(frac * pts.length) % pts.length;
    const p = pts[idx];
    ctx.fillStyle = r.racer.kart;
    ctx.beginPath(); ctx.arc(mx + p.x * mw, my + p.y * mh, r.racer.player ? 6 : 4.4, 0, Math.PI * 2); ctx.fill();
    if (r.racer.player) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  ctx.textAlign = 'left';
  ctx.font = '800 13px sans-serif';
  state.standings.slice(0, 4).forEach((r, i) => {
    const y = 166 + i * 0; // standings list lives under the map in one row of chips
    void y;
    const cx = W - 222 + i * 47;
    ctx.fillStyle = r.racer.kart;
    roundRect(ctx, cx, 158, 42, 22, 7); ctx.fill();
    ctx.fillStyle = '#1b1035';
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1} ${r.racer.name.slice(0, 3)}`, cx + 21, 174);
  });
  const me = state.standings.findIndex((r) => r.racer.player);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,243,224,0.85)';
  ctx.font = '700 14px sans-serif';
  const ahead = me > 0 ? state.standings[me - 1].racer.name : '—';
  const behind = me < state.standings.length - 1 ? state.standings[me + 1].racer.name : '—';
  ctx.fillText(`▲ ${ahead}    ▼ ${behind}`, W - 222, 204);

  // Item slot, bottom-left.
  panel(ctx, 22, H - 132, 196, 110);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,243,224,0.75)';
  ctx.font = '800 14px sans-serif';
  ctx.fillText('ITEM', 40, H - 104);
  if (state.item) {
    drawItemIcon(ctx, 74, H - 72, 26, state.item);
    ctx.fillStyle = ITEMS[state.item].color;
    ctx.font = '900 19px sans-serif';
    ctx.fillText(ITEMS[state.item].label, 40, H - 24);
  } else if (state.shield) {
    drawItemIcon(ctx, 74, H - 72, 26, 'shell');
    ctx.fillStyle = '#bfe9ff';
    ctx.font = '900 19px sans-serif';
    ctx.fillText('SHIELD UP', 40, H - 24);
  } else {
    ctx.fillStyle = 'rgba(255,243,224,0.45)';
    ctx.font = '900 30px sans-serif';
    ctx.fillText('— empty —', 40, H - 58);
    ctx.font = '700 14px sans-serif';
    ctx.fillText('drive through a ? box', 40, H - 32);
  }

  // Speedometer, bottom-right.
  const kmh = Math.round((state.speed / (200 * 60)) * 118);
  panel(ctx, W - 218, H - 132, 196, 110);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.boostT > 0 ? '#ffb35c' : '#fff3e0';
  ctx.font = '900 56px sans-serif';
  ctx.fillText(String(kmh), W - 84, H - 52);
  ctx.font = '800 17px sans-serif';
  ctx.fillStyle = 'rgba(255,243,224,0.8)';
  ctx.fillText('km/h', W - 40, H - 52);
  // Speed bar.
  const ratio = clamp(state.speed / (200 * 60 * 1.38), 0, 1);
  ctx.fillStyle = 'rgba(255,243,224,0.18)';
  roundRect(ctx, W - 198, H - 42, 156, 12, 6); ctx.fill();
  const barGrad = ctx.createLinearGradient(W - 198, 0, W - 42, 0);
  barGrad.addColorStop(0, '#37c8a3'); barGrad.addColorStop(0.7, '#ffd166'); barGrad.addColorStop(1, '#ff4b33');
  ctx.fillStyle = barGrad;
  if (ratio > 0.01) { roundRect(ctx, W - 198, H - 42, 156 * ratio, 12, 6); ctx.fill(); }

  // Centre message (countdown, lap banners, item toasts).
  if (state.message && state.time < state.messageUntil) {
    ctx.textAlign = 'center';
    const pop = 1 + Math.max(0, (state.messageUntil - state.time - 0.85)) * 0.6;
    ctx.font = `900 ${Math.round(64 * clamp(pop, 1, 1.35))}px sans-serif`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(27,16,53,0.85)';
    ctx.strokeText(state.message, W / 2, H * 0.34);
    ctx.fillStyle = state.messageColor || '#ffd98a';
    ctx.fillText(state.message, W / 2, H * 0.34);
    if (state.subMessage) {
      ctx.font = '800 24px sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText(state.subMessage, W / 2, H * 0.34 + 44);
      ctx.fillStyle = '#fff3e0';
      ctx.fillText(state.subMessage, W / 2, H * 0.34 + 44);
    }
  }

  // Wrong-way / off-road warnings.
  if (state.offroad && state.phase === 'racing' && state.speed > 800) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('OFF ROAD — SAND SLOWS YOU DOWN', W / 2, H - 148);
  }
}

export function drawItemIcon(ctx, x, y, s, item) {
  ctx.save();
  ctx.translate(x, y);
  if (item === 'chili') {
    ctx.fillStyle = '#ff4b33';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.55);
    ctx.quadraticCurveTo(s * 0.75, -s * 0.25, s * 0.3, s * 0.62);
    ctx.quadraticCurveTo(s * 0.05, s * 0.95, -s * 0.42, s * 0.8);
    ctx.quadraticCurveTo(s * 0.25, s * 0.35, -s * 0.35, -s * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1f7a4d';
    ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, -s * 0.45);
    ctx.quadraticCurveTo(-s * 0.5, -s * 0.85, -s * 0.05, -s * 0.95);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(s * 0.08, s * 0.05, s * 0.13, s * 0.34, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'shell') {
    ctx.fillStyle = '#ffd9ec';
    ctx.beginPath(); ctx.arc(0, s * 0.28, s * 0.78, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e85d9e';
    ctx.lineWidth = s * 0.09;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.28);
      ctx.lineTo(Math.sin(i * 0.42) * s * 0.78, s * 0.28 - Math.cos(i * 0.42) * s * 0.78);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff3e0';
    ctx.beginPath(); ctx.arc(0, s * 0.3, s * 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'coconut') {
    ctx.fillStyle = '#7a4a26';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5e3818';
    for (const d of [-0.26, 0, 0.26]) {
      ctx.beginPath(); ctx.arc(d * s, -s * 0.3, s * 0.12, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,243,224,0.5)';
    ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.52, 0.4, 2.2); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------- title / results
export function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(13,8,32,0.34)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 92px sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(27,16,53,0.9)';
  ctx.strokeText('SENJA GRAND PRIX', W / 2, 168);
  const grad = ctx.createLinearGradient(0, 90, 0, 180);
  grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.55, '#ffb35c'); grad.addColorStop(1, '#ff5d73');
  ctx.fillStyle = grad;
  ctx.fillText('SENJA GRAND PRIX', W / 2, 168);
  ctx.font = '800 30px sans-serif';
  ctx.fillStyle = '#fff3e0';
  ctx.fillText('Kart Pantai Kasemen · 8 karts · 3 laps · one sunset', W / 2, 216);

  panel(ctx, W / 2 - 330, 248, 660, 196, 0.62);
  ctx.font = '700 23px sans-serif';
  ctx.fillStyle = '#fff3e0';
  const lines = [
    '↑ / W  accelerate        ↓ / S  brake',
    '← → / A D  steer          SPACE  use item',
    'Drive through ? boxes: CABAI TURBO boost,',
    'KERANG shield, KELAPA drop. Sand is slow!',
    'P pause · M mute · R restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 292 + i * 36));

  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  ctx.font = '900 40px sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', W / 2, 540);
  ctx.globalAlpha = 1;
  ctx.font = '700 19px sans-serif';
  ctx.fillStyle = 'rgba(255,243,224,0.85)';
  ctx.fillText('You start 8th on the grid. Cross the finish first!', W / 2, 584);
}

export function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(13,8,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  // Confetti.
  const colors = ['#ffd166', '#ff5d73', '#37c8a3', '#3fa9ff', '#ff8fb0'];
  for (let i = 0; i < 90; i++) {
    const cx = (i * 137 + state.time * (30 + (i % 5) * 14)) % W;
    const cy = (i * 89 + state.time * (55 + (i % 7) * 16)) % H;
    ctx.fillStyle = colors[i % colors.length];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.time * 3 + i);
    ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.font = '900 74px sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(27,16,53,0.9)';
  const headline = state.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(state.position).toUpperCase()}`;
  ctx.strokeText(headline, W / 2, 128);
  ctx.fillStyle = state.position === 1 ? '#ffd166' : '#fff3e0';
  ctx.fillText(headline, W / 2, 128);
  ctx.font = '800 26px sans-serif';
  ctx.fillStyle = '#fff3e0';
  ctx.fillText(`Race time ${fmtTime(state.finishTime)} · Best lap ${fmtTime(Math.min(...state.lapTimes))}`, W / 2, 172);

  panel(ctx, W / 2 - 300, 200, 600, 330, 0.68);
  ctx.textAlign = 'left';
  state.finalStandings.forEach((r, i) => {
    const y = 242 + i * 38;
    if (r.racer.player) {
      ctx.fillStyle = 'rgba(255,209,102,0.22)';
      roundRect(ctx, W / 2 - 282, y - 27, 564, 36, 9); ctx.fill();
    }
    ctx.fillStyle = r.racer.kart;
    ctx.beginPath(); ctx.arc(W / 2 - 248, y - 8, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3e0';
    ctx.font = r.racer.player ? '900 24px sans-serif' : '700 24px sans-serif';
    ctx.fillText(`${i + 1}.  ${r.racer.name}${r.racer.player ? '  (YOU)' : ''}`, W / 2 - 222, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,243,224,0.85)';
    ctx.fillText(r.finishTime ? fmtTime(r.finishTime) : 'DNF', W / 2 + 262, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.font = '900 32px sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('PRESS ENTER TO RACE AGAIN', W / 2, 606);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(13,8,32,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3e0';
  ctx.font = '900 64px sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.font = '700 24px sans-serif';
  ctx.fillText('P or Esc to resume · R to restart', W / 2, H / 2 + 40);
}
