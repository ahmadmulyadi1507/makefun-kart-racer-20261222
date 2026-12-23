// Senja Grand Prix — shared tuning. One sunset coastal circuit, eight karts,
// three laps. Everything is procedural: no image, font or sound files.
export const W = 1280;
export const H = 720;

export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip colour band
export const ROAD_W = 2100;          // half-width of the asphalt in world units
export const LANES = 3;
export const DRAW_DIST = 110;        // segments drawn ahead
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // 1 / tan(fov/2)
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const CENTRIFUGAL = 0.31;
export const FOG_DENSITY = 4.6;

export const MAX_SPEED = SEG_LEN * 60;         // world units / second
export const BOOST_SPEED = MAX_SPEED * 1.38;
export const ACCEL = MAX_SPEED / 4.2;
export const BRAKE = -MAX_SPEED * 0.85;
export const DECEL = -MAX_SPEED / 6;
export const OFFROAD_DECEL = -MAX_SPEED * 0.72;
export const OFFROAD_LIMIT = MAX_SPEED / 3.4;
export const TOTAL_LAPS = 3;

export const RACERS = [
  { name: 'AA',     kart: '#ffcf3f', suit: '#20306e', skin: '#c98a5a', skill: 1.00, player: true },
  { name: 'SARI',   kart: '#ff5d73', suit: '#5e1a2e', skin: '#d99a68', skill: 0.985 },
  { name: 'BIMO',   kart: '#37c8a3', suit: '#0d4a3a', skin: '#b97a4e', skill: 0.975 },
  { name: 'DEWI',   kart: '#9b6bff', suit: '#341a6e', skin: '#e0a878', skill: 0.965 },
  { name: 'RIZKI',  kart: '#3fa9ff', suit: '#123a6e', skin: '#c98a5a', skill: 0.955 },
  { name: 'PUTRI',  kart: '#ff8a3d', suit: '#6e2e0d', skin: '#d99a68', skill: 0.945 },
  { name: 'AGUS',   kart: '#7ee06b', suit: '#245e14', skin: '#a96f45', skill: 0.935 },
  { name: 'LALA',   kart: '#ff6bd5', suit: '#6e1455', skin: '#e8b088', skill: 0.925 },
];

export const ITEMS = {
  chili:   { label: 'CABAI TURBO',   hint: 'SPACE — fiery boost',        color: '#ff4b33' },
  shell:   { label: 'KERANG SHIELD', hint: 'SPACE — blocks one hit',      color: '#ffd9ec' },
  coconut: { label: 'KELAPA DROP',   hint: 'SPACE — drop a hazard behind', color: '#8a5a33' },
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const overlap = (x1, w1, x2, w2, pct = 1) => {
  const h1 = (w1 * pct) / 2, h2 = (w2 * pct) / 2;
  return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2);
};
export const fmtTime = (s) => {
  if (!isFinite(s) || s == null) return '--:--.-';
  const m = Math.floor(s / 60), sec = s - m * 60;
  return `${m}:${sec.toFixed(1).padStart(4, '0')}`;
};
