// Saffron Courier: thread six glowing rings over a dusk valley, then land on
// the lit runway heading north. Entry point — owns the canvas, the frame loop,
// screen states, pause, and the deterministic screenshot poses (?shot=...).
import { newFlight, startSortie, stepFlight } from './flight.js';
import { makeCamera, drawSky, drawTerrain, drawRunway, drawRings, drawProps, drawPlane } from './render.js';
import { drawHud, drawTitle, drawEnd } from './hud.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = makeInput(canvas);
const audio = makeAudio();
const flight = newFlight();
let paused = false;
let lastRing = 0;
let announcedMode = '';

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

// Screenshot poses: fixed, photogenic moments of real gameplay states, so the
// maker's screenshots show the game exactly as its own code renders it.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  flight.mode = 'flying';
  flight.time = 74;
  if (shot === 'cover') {
    // Banking toward the Salt Gate, river and ridges beyond.
    Object.assign(flight, { x: -130, y: 200, z: 600, heading: 0.3, pitch: 0.05, roll: 0.42, speed: 64, throttle: 0.74, fuel: 86, score: 0, ring: 0 });
  } else if (shot === 'river') {
    // Low over the river bend, second ring ahead, palms below.
    Object.assign(flight, { x: 330, y: 235, z: 1180, heading: 0.42, pitch: 0.02, roll: -0.3, speed: 71, throttle: 0.8, fuel: 71, score: 980, ring: 1 });
  } else if (shot === 'landing') {
    // Final approach: runway lights and threshold dead ahead, gear down.
    Object.assign(flight, { x: 10, y: 56, z: -760, heading: 0.012, pitch: -0.07, roll: 0.05, speed: 43, throttle: 0.34, fuel: 38, score: 5640, ring: 6 });
  } else if (shot === 'title') {
    flight.mode = 'title';
    Object.assign(flight, { x: -260, y: 230, z: -1150, heading: 0.3, roll: 0.25, speed: 58 });
  }
  flight.message = '';
}

function handleKeys() {
  for (const code of input.takePressed()) {
    if (code === 'Enter' || code === 'Pointer') {
      audio.start();
      if (flight.mode !== 'flying') { startSortie(flight); lastRing = 0; paused = false; }
    } else if (code === 'KeyR' && flight.mode === 'flying') {
      startSortie(flight);
      lastRing = 0;
    } else if (code === 'KeyP' && flight.mode === 'flying') {
      paused = !paused;
    } else if (code === 'KeyM') {
      audio.toggleMute();
    }
  }
}

function announce() {
  if (flight.mode === announcedMode) return;
  announcedMode = flight.mode;
  status.textContent = {
    title: 'Saffron Courier title screen. Press Enter to fly.',
    flying: 'Flying. Thread the glowing rings, then land on the runway heading north.',
    landed: `Delivered. Final score ${flight.score}. Press Enter to fly again.`,
    crashed: `${flight.crashWhy || 'Crashed.'} Press Enter to try again.`,
  }[flight.mode] || '';
  if (flight.mode === 'landed') audio.fanfare();
  if (flight.mode === 'crashed') audio.thud();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys();

  if (!shot && flight.mode === 'flying' && !paused) {
    stepFlight(flight, input.axes(), dt);
    if (flight.ring !== lastRing) { lastRing = flight.ring; audio.ring(); }
  } else if (flight.mode === 'title' && !shot) {
    // A slow cinematic drift behind the title card.
    flight.time += dt;
    flight.heading += dt * 0.045;
    flight.x += Math.sin(flight.heading) * 26 * dt;
    flight.z += Math.cos(flight.heading) * 26 * dt;
    flight.roll = Math.sin(flight.time * 0.4) * 0.22;
    flight.propAngle += dt * 30;
  } else {
    flight.propAngle += dt * (flight.mode === 'flying' ? 34 : 4);
  }
  audio.update(flight);
  announce();

  const w = canvas.width, h = canvas.height;
  const cam = makeCamera(flight, w, h);
  drawSky(ctx, w, h, flight);
  drawTerrain(ctx, cam, flight);
  drawRunway(ctx, cam, flight.time);
  drawProps(ctx, cam, flight);
  drawRings(ctx, cam, flight);
  if (flight.mode !== 'crashed') drawPlane(ctx, w, h, flight);
  if (flight.mode === 'flying' || flight.mode === 'landed') drawHud(ctx, w, h, flight);
  if (paused) {
    ctx.textAlign = 'center';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('PAUSED — P to resume', w / 2, h * 0.42);
  }
  if (flight.mode === 'title') drawTitle(ctx, w, h, flight);
  if (flight.mode === 'landed' || flight.mode === 'crashed') drawEnd(ctx, w, h, flight);
}
requestAnimationFrame(frame);
