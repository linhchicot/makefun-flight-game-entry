// Flight model and mission state: throttle, pitch and bank in; speed, climb,
// turn, fuel burn, stall, ground contact and the ring course out.
import { RINGS, RUNWAY, terrainHeight, onRunway } from './world.js';

export function newFlight() {
  return {
    mode: 'title',           // title | flying | landed | crashed
    x: 0, y: 210, z: -1500,  // metres; z north, x east, y up
    heading: 0,              // radians, 0 = north, clockwise seen from above
    pitch: 0.02, roll: 0,
    speed: 52,               // m/s
    throttle: 0.62,
    fuel: 100, damage: 0,
    ring: 0, score: 0, time: 0,
    message: '', messageUntil: 0,
    shake: 0, propAngle: 0,
    best: Number(localStorage.getItem('saffron-best') || 0),
  };
}

export function startSortie(f) {
  const best = f.best;
  Object.assign(f, newFlight(), { mode: 'flying', best });
  say(f, 'Thread the Salt Gate — W/S throttle, arrows or mouse to steer', 5);
}

export function say(f, text, seconds = 3.5) {
  f.message = text;
  f.messageUntil = f.time + seconds;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: { pitch: -1..1 (pull up positive), roll: -1..1, throttleDelta, brake }
export function stepFlight(f, input, dt) {
  if (f.mode !== 'flying') return;
  f.time += dt;
  f.propAngle += dt * (6 + f.throttle * 46);

  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (f.fuel <= 0) f.throttle = 0;
  f.fuel = Math.max(0, f.fuel - dt * (0.16 + f.throttle * 0.85));

  const authority = clamp(f.speed / 46, 0.35, 1.15); // controls bite harder with speed
  f.pitch = clamp(f.pitch + input.pitch * dt * 0.85 * authority, -0.5, 0.48);
  f.roll += (input.roll * 1.05 - f.roll) * Math.min(1, dt * 3.4);
  if (Math.abs(input.roll) < 0.02) f.roll *= Math.max(0, 1 - dt * 1.6); // wings level themselves

  // Energy: thrust fights drag and gravity along the flight path.
  const thrust = f.throttle * 19;
  const drag = 0.0026 * f.speed * f.speed + (input.brake ? 7 : 0);
  f.speed = clamp(f.speed + (thrust - drag - Math.sin(f.pitch) * 9.8) * dt, 12, 108);

  const stallSpeed = 27;
  const stalled = f.speed < stallSpeed;
  if (stalled) {
    f.pitch -= dt * 0.55;                       // nose drops on its own
    if (f.time > (f.stallWarned || 0)) { say(f, 'STALL — nose down, add throttle!', 1.6); f.stallWarned = f.time + 2; }
  }
  // Below cruise the wing carries less: a flared, slow approach still settles.
  const liftSink = (stalled ? (stallSpeed - f.speed) * 0.55 : 0)
    + Math.max(0, 42 - f.speed) * 0.16;

  const turnRate = Math.sin(f.roll) * 9.8 / Math.max(24, f.speed) * 2.1;
  f.heading += turnRate * dt;
  const climb = Math.sin(f.pitch) * f.speed - liftSink;
  f.x += Math.sin(f.heading) * f.speed * dt;
  f.z += Math.cos(f.heading) * f.speed * dt;
  f.y += climb * dt;
  f.y = Math.min(f.y, 950);
  f.shake = Math.max(0, f.shake - dt * 2.2);

  checkRing(f);
  checkGround(f, climb);
}

function checkRing(f) {
  const ring = RINGS[f.ring];
  if (!ring) return;
  const d = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
  if (d < ring.r) {
    const centred = Math.max(0, 1 - d / ring.r);
    const gained = 400 + Math.round(600 * centred);
    f.score += gained;
    f.ring += 1;
    f.fuel = Math.min(100, f.fuel + 9); // courier caches top the tank up a little
    say(f, f.ring < RINGS.length
      ? `${ring.label} threaded  +${gained} — next: ${RINGS[f.ring].label}`
      : `${ring.label} threaded  +${gained} — now land on the runway, heading north`, 4);
  }
}

function checkGround(f, climb) {
  const ground = terrainHeight(f.x, f.z);
  const gearHeight = 3.2;
  if (f.y > ground + gearHeight) return;
  const gentle = climb > -8 && Math.abs(f.roll) < 0.38 && Math.abs(f.pitch) < 0.34;
  if (onRunway(f.x, f.z) && gentle && f.speed < 58) {
    if (f.ring >= RINGS.length) {
      const landingBonus = Math.round(900 + f.fuel * 9 - f.damage * 6 - f.time * 1.5);
      f.score += Math.max(250, landingBonus);
      f.mode = 'landed';
      f.y = RUNWAY.height + gearHeight;
      if (f.score > f.best) { f.best = f.score; localStorage.setItem('saffron-best', String(f.best)); }
      say(f, 'Delivered. The valley keeps the change.', 99);
    } else {
      // A touch-and-go on the strip: bounce back into the air, lightly scolded.
      f.y = ground + gearHeight + 2;
      f.pitch = Math.max(f.pitch, 0.14);
      f.speed = Math.max(f.speed, 44);
      say(f, 'Touch-and-go! The parcel is not delivered yet — finish the rings.', 3.5);
    }
    return;
  }
  if (gentle && f.speed < 40 && !onRunway(f.x, f.z)) {
    f.damage += 34;
    f.shake = 1;
    f.y = ground + gearHeight + 3;
    f.speed = 42;
    f.pitch = 0.18;
    say(f, f.damage >= 100 ? '' : 'Rough ground! The airframe groans — climb away!', 3.5);
    if (f.damage >= 100) crash(f, 'The courier plane broke up on the scrub.');
    return;
  }
  crash(f, onRunway(f.x, f.z)
    ? 'Came in too hot and folded the gear on the runway.'
    : 'Flew into the valley floor.');
}

function crash(f, why) {
  f.mode = 'crashed';
  f.shake = 1.4;
  f.crashWhy = why;
  if (f.score > f.best) { f.best = f.score; localStorage.setItem('saffron-best', String(f.best)); }
}

export function nextTarget(f) {
  if (f.ring < RINGS.length) return RINGS[f.ring];
  return { x: 0, y: RUNWAY.height, z: 0, r: 60, label: 'Runway' };
}

export function headingDegrees(f) {
  return ((f.heading * 180 / Math.PI) % 360 + 360) % 360;
}
