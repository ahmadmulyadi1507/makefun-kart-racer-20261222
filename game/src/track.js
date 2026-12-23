// The Kasemen coast circuit: a closed loop of road segments built from
// straights, curves and hills. Scenery, item boxes and hazards live on
// segments so the renderer and the physics read the same world.
import { SEG_LEN, RUMBLE, RACERS } from './config.js';

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

export function buildTrack() {
  const segments = [];
  const addSegment = (curve, y) => {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      p1: { world: { y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [],
      karts: [],
      boxes: [],
      hazards: [],
      color: Math.floor(n / RUMBLE) % 2 ? 'dark' : 'light',
      fog: 0, clip: 0, looped: false,
    });
  };
  const lastY = () => (segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y);

  const addRoad = (enter, hold, leave, curve, dy) => {
    const startY = lastY();
    const endY = startY + dy * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };
  const straight = (n) => addRoad(n, n, n, 0, 0);
  const curve = (n, c, dy = 0) => addRoad(n, n, n, c, dy);
  const hill = (n, dy) => addRoad(n, n, n, 0, dy);

  // The lap: start straight past the grandstand, a sweep along the sea,
  // up over the lighthouse hill, down through the palm grove, a tight
  // harbour hairpin, then the long sunset straight back to the line.
  straight(18);
  curve(28, 2.2, 6);        // gentle right along the beach
  straight(10);
  curve(24, -3.4, 14);      // climbing left toward the lighthouse
  hill(16, 10);
  curve(30, 4.6, -8);       // fast right over the crest
  straight(8);
  curve(22, -5.2, -16);     // dropping left through the palms
  curve(18, 3.0, 0);
  straight(12);
  curve(26, -6.0, 4);       // harbour hairpin
  curve(20, 2.6, -4);
  hill(14, -6);
  curve(28, 3.8, 8);        // final sweep
  straight(16);
  curve(16, -2.0, 0);

  // Close the loop smoothly back to height zero.
  const totalDy = lastY();
  const fix = 24;
  for (let n = 0; n < fix; n++) addSegment(easeInOut(0, 0, n / fix), easeInOut(totalDy, 0, n / fix));

  const trackLength = segments.length * SEG_LEN;
  decorate(segments);
  return { segments, trackLength };
}

function decorate(segments) {
  const n = segments.length;
  const put = (i, type, offset, scale = 1) => {
    segments[((i % n) + n) % n].sprites.push({ type, offset, scale });
  };
  for (let i = 0; i < n; i += 2) {
    // Palms and lamps alternate along both verges; the sea side gets
    // fishing boats' masts and beach umbrellas instead of trees.
    if (i % 14 === 0) put(i, 'lamp', -1.55);
    else if (i % 10 === 4) put(i, 'palm', -2.1 - (i % 3) * 0.35, 0.95 + (i % 5) * 0.06);
    else if (i % 12 === 6) put(i, 'bush', -1.7);
    if (i % 16 === 8) put(i, 'umbrella', 2.35);
    else if (i % 10 === 0) put(i, 'palm', 2.05 + (i % 4) * 0.3, 1.0 + (i % 3) * 0.07);
    else if (i % 14 === 10) put(i, 'lamp', 1.55);
    else if (i % 18 === 12) put(i, 'sign', 1.8);
  }
  // Landmarks: grandstand + start gantry, lighthouse on the hill,
  // harbour cranes, warung stalls, and the finish arch.
  put(6, 'grandstand', -4.1, 1.0); put(14, 'grandstand', -4.1, 1.0);
  put(0, 'gantry', 0, 1);
  put(268, 'lighthouse', 3.6, 2.2);
  put(430, 'warung', -2.6, 1.15); put(442, 'warung', 2.6, 1.15);
  put(565, 'crane', 3.8, 1.9); put(580, 'crane', -3.8, 1.9);
  put(725, 'banner', 0, 1);
  put(865, 'lighthouse', -4.2, 1.6);

  // Item boxes: rows of three across the road, respawning after a pickup.
  for (let i = 34; i < n - 70; i += 34) {
    for (const off of [-0.55, 0, 0.55]) {
      segments[i].boxes.push({ offset: off, taken: 0 });
    }
  }
  // The start/finish line segment and its chequered paint.
  segments[0].color = 'start';
  segments[n - 1].color = 'start';
}

export function findSegment(segments, z) {
  return segments[Math.floor(z / SEG_LEN) % segments.length];
}

// Starting grid: two columns behind the line, player in the last slot so
// there is a whole field to chase down — and a finish you can cross first.
export function gridSlots(trackLength) {
  const slots = [];
  for (let i = 0; i < RACERS.length; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -0.42 : 0.42;
    // Rivals fill the front rows; the player starts 8th.
    const order = i === 0 ? RACERS.length - 1 : i - 1;
    const r = Math.floor(order / 2);
    slots.push({
      offset: order % 2 === 0 ? 0.42 : -0.42,
      z: trackLength - (5 + order * 2.6) * SEG_LEN,
      row, col,
    });
  }
  return slots;
}
