// The valley the courier flies: a river bending through scrub and salt flats,
// red-rock ridges on both sides, one lit runway on the flat, and the ring course.
// Everything is a pure function of position, so the world needs no stored map.

export const RUNWAY = { halfWidth: 20, zNear: -460, zFar: 460, height: 12, heading: 0 };

export const RINGS = [
  { x: 0, y: 190, z: 980, r: 46, label: 'Salt Gate' },
  { x: 560, y: 250, z: 1760, r: 44, label: 'River Bend' },
  { x: 1240, y: 320, z: 1560, r: 44, label: 'Red Shoulder' },
  { x: 1420, y: 310, z: 640, r: 42, label: 'Oasis Drop' },
  { x: 760, y: 170, z: -160, r: 42, label: 'Dust Devil' },
  { x: 0, y: 110, z: -980, r: 48, label: 'Final Approach' },
];

// Deterministic value noise from integer lattice points.
function hash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function riverCenterX(z) {
  return 820 + 340 * Math.sin(z * 0.0009) + 120 * Math.sin(z * 0.0027 + 1.7);
}

function distanceToRunway(x, z) {
  const dx = Math.max(Math.abs(x) - RUNWAY.halfWidth, 0);
  const dz = z < RUNWAY.zNear ? RUNWAY.zNear - z : z > RUNWAY.zFar ? z - RUNWAY.zFar : 0;
  return Math.hypot(dx, dz);
}

// Terrain height in metres. Ridges rise away from the valley floor; the runway
// flat and the river channel are carved back down so both read at a glance.
export function terrainHeight(x, z) {
  const ridge = Math.pow(Math.abs(x - 500) / 1500, 1.7) * 420;
  const hills = smoothNoise(x, z, 520) * 130 + smoothNoise(x, z, 170) * 42 + smoothNoise(x, z, 55) * 9;
  let h = 14 + hills * (0.35 + Math.min(1, Math.abs(x - 500) / 1600)) + ridge;
  const riverDist = Math.abs(x - riverCenterX(z));
  if (riverDist < 260) {
    const t = riverDist / 260;
    h = h * (t * t) + 3 * (1 - t * t);
  }
  // Approach corridor: a gentle valley south of the threshold, so final
  // approach is a glide over scrub, not a wall of hill.
  if (z < RUNWAY.zNear && z > -1900 && Math.abs(x) < 300) {
    const t = Math.min(1, Math.abs(x) / 300);
    const s = t * t * (3 - 2 * t);
    const corridor = 16 + Math.max(0, -z - 900) * 0.012;
    h = corridor * (1 - s) + h * s;
  }
  const flat = distanceToRunway(x, z);
  if (flat < 340) {
    const t = Math.min(1, flat / 340);
    const s = t * t * (3 - 2 * t);
    h = RUNWAY.height * (1 - s) + h * s;
  }
  return h;
}

// Ground colour by height, slope and nearness to water, in the dusk palette.
export function terrainColour(x, z, h, slope) {
  const riverDist = Math.abs(x - riverCenterX(z));
  if (riverDist < 62 && h < 9) return '#2e7f9e';            // river water
  if (riverDist < 110 && h < 16) return '#c9a86a';          // wet sand bank
  if (slope > 0.85) return h > 330 ? '#8d7d8f' : '#9c5a44'; // bare rock faces
  if (h > 400) return '#b8a6b8';                            // pale ridge tops
  if (h > 240) return '#a8643f';                            // red rock
  if (h > 130) return '#b57a45';                            // dry scrub slopes
  if (h > 60) return '#c08a4e';                             // savanna
  return '#d9b878';                                         // salt-flat sand
}

// Scattered palms and rocks, placed by the same lattice hash so they are stable.
export function scatterProps(cx, cz, radius) {
  const props = [];
  const cell = 90;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const r = hash(ix * 3 + 11, iz * 5 - 7);
      if (r < 0.42) continue;
      const x = ix * cell + hash(ix, iz) * cell;
      const z = iz * cell + hash(iz, ix) * cell;
      if (distanceToRunway(x, z) < 70) continue;
      const h = terrainHeight(x, z);
      const nearRiver = Math.abs(x - riverCenterX(z)) < 170;
      props.push({ x, z, h, kind: nearRiver && h < 40 ? 'palm' : r > 0.86 ? 'rock' : 'shrub', size: 0.7 + r });
    }
  }
  return props;
}

export function onRunway(x, z) {
  return Math.abs(x) <= RUNWAY.halfWidth && z >= RUNWAY.zNear && z <= RUNWAY.zFar;
}
