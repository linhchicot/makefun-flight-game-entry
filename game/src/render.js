// Chase-camera renderer: a projected terrain mesh at dusk, the river, the lit
// runway, glowing course rings, scattered palms, and the courier plane itself
// drawn large in frame with its prop, nav lights and banking wings.
import { RINGS, RUNWAY, terrainHeight, terrainColour, scatterProps } from './world.js';

export function makeCamera(f, w, h) {
  const back = 30, up = 10.5;
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  return {
    x: f.x - fx * back, y: f.y + up, z: f.z - fz * back,
    fx, fz, rx: Math.cos(f.heading), rz: -Math.sin(f.heading),
    cx: w / 2, cy: h * 0.46, focal: h * 0.92,
    pitchTan: Math.tan(f.pitch * 0.55 - 0.1),
    roll: f.roll,
  };
}

// World point -> screen point, or null when behind the camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * cam.fx + dz * cam.fz;
  if (depth < 4) return null;
  const side = dx * cam.rx + dz * cam.rz;
  let sx = cam.cx + (side / depth) * cam.focal;
  let sy = cam.cy - (dy / depth - cam.pitchTan) * cam.focal;
  // The horizon tilts against the bank, the way it does from a chase plane.
  const tilt = -cam.roll * 0.42;
  const ox = sx - cam.cx, oy = sy - cam.cy;
  sx = cam.cx + ox * Math.cos(tilt) - oy * Math.sin(tilt);
  sy = cam.cy + ox * Math.sin(tilt) + oy * Math.cos(tilt);
  return { x: sx, y: sy, depth, scale: cam.focal / depth };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, w, h, f) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2b1b4d');
  grad.addColorStop(0.34, '#6d2f63');
  grad.addColorStop(0.52, '#c95d4e');
  grad.addColorStop(0.62, '#f2a65a');
  grad.addColorStop(0.68, '#f7c873');
  grad.addColorStop(1, '#8a5638');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Low sun ahead-left, with a halo; it swings as the heading turns.
  const sunAngle = -0.55 - f.heading;
  const sunX = w / 2 + Math.sin(sunAngle) * w * 0.62;
  const sunY = h * 0.6 + f.pitch * h * 0.3;
  if (sunX > -200 && sunX < w + 200) {
    const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 240);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)');
    halo.addColorStop(0.18, 'rgba(255,196,110,0.55)');
    halo.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9b8';
    ctx.fill();
  }

  // Drifting dusk cloud bands, parallaxed by heading.
  ctx.fillStyle = 'rgba(70,34,84,0.5)';
  for (let i = 0; i < 9; i++) {
    const seed = i * 137.5;
    const cx = ((seed - f.heading * 420 - f.x * 0.02) % (w + 520) + w + 520) % (w + 520) - 260;
    const cy = h * (0.08 + (i % 4) * 0.09) + Math.sin(seed) * 12;
    const cw = 190 + (i % 3) * 110;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, 13 + (i % 3) * 5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.4, cy + 8, cw * 0.6, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // First stars up top.
  ctx.fillStyle = 'rgba(255,244,214,0.8)';
  for (let i = 0; i < 46; i++) {
    const sx = ((i * 271.3 - f.heading * 300) % w + w) % w;
    const sy = (i * 97.7) % (h * 0.3);
    ctx.fillRect(sx, sy, i % 5 === 0 ? 2.4 : 1.4, i % 5 === 0 ? 2.4 : 1.4);
  }
}

export function drawTerrain(ctx, cam, f) {
  const step = 64, span = 34; // mesh cells each way from the plane
  const gx = Math.round(f.x / step), gz = Math.round(f.z / step);
  const cells = [];
  for (let iz = -span; iz < span; iz++) {
    for (let ix = -span; ix < span; ix++) {
      const x = (gx + ix) * step, z = (gz + iz) * step;
      const corners = [
        [x, z], [x + step, z], [x + step, z + step], [x, z + step],
      ].map(([px, pz]) => {
        const ph = terrainHeight(px, pz);
        return { p: project(cam, px, ph, pz), h: ph, x: px, z: pz };
      });
      if (corners.some((c) => !c.p)) continue;
      const depth = corners.reduce((s, c) => s + c.p.depth, 0) / 4;
      // Cells grazing the camera project inside-out; the plane covers that ground anyway.
      if (depth > 2600 || Math.min(...corners.map((c) => c.p.depth)) < 58) continue;
      cells.push({ corners, depth });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const { corners, depth } of cells) {
    const hAvg = corners.reduce((s, c) => s + c.h, 0) / 4;
    const slope = Math.max(...corners.map((c) => c.h)) - Math.min(...corners.map((c) => c.h));
    let colour = terrainColour(corners[0].x, corners[0].z, hAvg, slope / step);
    // Aerial perspective: far ground melts into the dusk haze.
    const haze = Math.min(0.72, Math.max(0, (depth - 700) / 2400));
    if (haze > 0) colour = mix(colour, '#c97a5e', haze);
    // Clamp wild projections so near ground still fills the bottom of frame.
    const pts = corners.map((c) => ({
      x: Math.max(-2600, Math.min(cam.cx * 2 + 2600, c.p.x)),
      y: Math.max(-2600, Math.min(cam.cy * 2.2 + 2600, c.p.y)),
    }));
    poly(ctx, pts, colour);
    ctx.strokeStyle = colour; // seal antialiasing seams between cells
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function mix(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

export function drawRunway(ctx, cam, time) {
  const hw = RUNWAY.halfWidth, y = RUNWAY.height + 0.4;
  const quad = [
    project(cam, -hw, y, RUNWAY.zNear), project(cam, hw, y, RUNWAY.zNear),
    project(cam, hw, y, RUNWAY.zFar), project(cam, -hw, y, RUNWAY.zFar),
  ];
  if (quad.some((p) => !p)) {
    // Partially behind us: draw the visible half from the plane onward.
    return;
  }
  poly(ctx, quad, '#3d3a44');
  // Centreline dashes.
  ctx.fillStyle = '#f5eeda';
  for (let z = RUNWAY.zNear + 26; z < RUNWAY.zFar - 20; z += 64) {
    const a = project(cam, -1.6, y + 0.2, z), b = project(cam, 1.6, y + 0.2, z);
    const c = project(cam, 1.6, y + 0.2, z + 30), d = project(cam, -1.6, y + 0.2, z + 30);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#f5eeda');
  }
  // Threshold bars at the near end.
  for (let i = -3; i <= 3; i++) {
    const x = i * 5.2;
    const a = project(cam, x - 1.4, y + 0.2, RUNWAY.zNear + 8);
    const b = project(cam, x + 1.4, y + 0.2, RUNWAY.zNear + 8);
    const c = project(cam, x + 1.4, y + 0.2, RUNWAY.zNear + 44);
    const d = project(cam, x - 1.4, y + 0.2, RUNWAY.zNear + 44);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#ffffff');
  }
  // Edge lights, pulsing gently; green threshold, amber edges, red far end.
  for (let z = RUNWAY.zNear; z <= RUNWAY.zFar; z += 58) {
    for (const side of [-1, 1]) {
      const p = project(cam, side * (hw + 3), y + 1.6, z);
      if (!p) continue;
      const r = Math.max(1.6, Math.min(7, p.scale * 1.1));
      const glow = 0.65 + 0.35 * Math.sin(time * 2.4 + z * 0.05);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,190,90,${0.22 * glow})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = z === RUNWAY.zNear ? '#5dff8f' : z >= RUNWAY.zFar - 1 ? '#ff5d5d' : '#ffc46b';
      ctx.fill();
    }
  }
}

export function drawRings(ctx, cam, f) {
  RINGS.forEach((ring, i) => {
    const done = i < f.ring, next = i === f.ring;
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre || centre.depth > 3200) return;
    // Ring faces the course direction: use the segment from the previous point.
    const prev = i === 0 ? { x: 0, z: -1500 } : RINGS[i - 1];
    const ang = Math.atan2(ring.x - prev.x, ring.z - prev.z);
    const rx = Math.cos(ang), rz = -Math.sin(ang);
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const t = (k / 40) * Math.PI * 2;
      const px = ring.x + rx * Math.cos(t) * ring.r;
      const pz = ring.z + rz * Math.cos(t) * ring.r;
      const py = ring.y + Math.sin(t) * ring.r;
      const p = project(cam, px, py, pz);
      if (p) pts.push(p);
    }
    if (pts.length < 8) return;
    const pulse = next ? 0.75 + 0.25 * Math.sin(f.time * 4) : 1;
    ctx.beginPath();
    pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.lineWidth = Math.max(2, Math.min(16, centre.scale * 2.6));
    ctx.strokeStyle = done ? 'rgba(120,255,170,0.35)'
      : next ? `rgba(255,214,90,${pulse})` : 'rgba(140,220,255,0.55)';
    ctx.shadowColor = next ? '#ffbe3c' : 'transparent';
    ctx.shadowBlur = next ? 22 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (next && centre.depth < 1500) {
      ctx.font = `700 ${Math.max(13, Math.min(30, centre.scale * 7))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(ring.label.toUpperCase(), centre.x, centre.y - ring.r * centre.scale - 14);
    }
  });
}

export function drawProps(ctx, cam, f) {
  const props = scatterProps(f.x, f.z, 1500)
    .map((p) => ({ ...p, s: project(cam, p.x, p.h, p.z) }))
    .filter((p) => p.s && p.s.depth < 1700)
    .sort((a, b) => b.s.depth - a.s.depth);
  for (const p of props) {
    const u = p.s.scale * p.size;
    if (u < 0.35) continue;
    if (p.kind === 'palm') {
      ctx.strokeStyle = '#5d4630';
      ctx.lineWidth = Math.max(1, u * 0.5);
      ctx.beginPath();
      ctx.moveTo(p.s.x, p.s.y);
      ctx.quadraticCurveTo(p.s.x + u * 1.2, p.s.y - u * 6, p.s.x + u * 2.4, p.s.y - u * 10);
      ctx.stroke();
      ctx.strokeStyle = '#2f7d4f';
      ctx.lineWidth = Math.max(1, u * 0.42);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(p.s.x + u * 2.4, p.s.y - u * 10);
        ctx.quadraticCurveTo(
          p.s.x + u * 2.4 + Math.cos(a) * u * 4.4, p.s.y - u * 10 + Math.sin(a) * u * 1.6 - u * 1.6,
          p.s.x + u * 2.4 + Math.cos(a) * u * 6.4, p.s.y - u * 10 + Math.sin(a) * u * 2.6 + u * 2.2);
        ctx.stroke();
      }
    } else if (p.kind === 'rock') {
      poly(ctx, [
        { x: p.s.x - u * 3.4, y: p.s.y }, { x: p.s.x - u * 1.2, y: p.s.y - u * 3.6 },
        { x: p.s.x + u * 1.8, y: p.s.y - u * 2.8 }, { x: p.s.x + u * 3.6, y: p.s.y },
      ], '#7d4b3a');
    } else {
      ctx.beginPath();
      ctx.ellipse(p.s.x, p.s.y - u * 1.1, u * 2.6, u * 1.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5c7a3c';
      ctx.fill();
    }
  }
}

// The courier plane from behind and above: saffron wings, teal fuselage, a
// spinning prop disc, lit nav lights, parcel crate strapped behind the canopy.
export function drawPlane(ctx, w, h, f) {
  const cx = w / 2 + Math.sin(f.time * 31) * f.shake * 7;
  const cy = h * 0.62 + Math.cos(f.time * 27) * f.shake * 6 - f.pitch * h * 0.05;
  const s = Math.min(w, h) / 560; // plane scale
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.82);
  ctx.scale(s, s);

  // Propeller disc, ahead of the nose.
  ctx.beginPath();
  ctx.ellipse(0, -58, 62, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,230,210,0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,230,210,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let k = 0; k < 2; k++) {
    const a = f.propAngle + k * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -58, -58 + Math.sin(a) * 15);
    ctx.lineTo(Math.cos(a) * 58, -58 - Math.sin(a) * 15);
    ctx.strokeStyle = 'rgba(60,44,30,0.75)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Wings with saffron tops, teal tips and lit nav lights.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 16, -6);
    ctx.lineTo(side * 196, 26);
    ctx.lineTo(side * 204, 44);
    ctx.lineTo(side * 22, 30);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -8, 0, 46);
    g.addColorStop(0, '#f6b73c');
    g.addColorStop(1, '#d97e26');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * 168, 20);
    ctx.lineTo(side * 196, 26);
    ctx.lineTo(side * 204, 44);
    ctx.lineTo(side * 172, 38);
    ctx.closePath();
    ctx.fillStyle = '#16697a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 200, 40, 6, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4d4d' : '#51ff7e';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  wing(-1);
  wing(1);

  // Tailplane and fin.
  ctx.beginPath();
  ctx.moveTo(-58, 92); ctx.lineTo(58, 92); ctx.lineTo(66, 108); ctx.lineTo(-66, 108);
  ctx.closePath();
  ctx.fillStyle = '#e89a30';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 44); ctx.lineTo(0, 104); ctx.lineTo(16, 108); ctx.lineTo(10, 58);
  ctx.closePath();
  ctx.fillStyle = '#16697a';
  ctx.fill();

  // Fuselage, nose to tail, with a cream cheatline.
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.bezierCurveTo(26, -58, 30, -18, 24, 26);
  ctx.bezierCurveTo(19, 62, 12, 92, 7, 110);
  ctx.lineTo(-7, 110);
  ctx.bezierCurveTo(-12, 92, -19, 62, -24, 26);
  ctx.bezierCurveTo(-30, -18, -26, -58, 0, -72);
  const body = ctx.createLinearGradient(-28, 0, 28, 0);
  body.addColorStop(0, '#0f5566');
  body.addColorStop(0.5, '#1d8aa0');
  body.addColorStop(1, '#0f5566');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -66, 13, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f6b73c';
  ctx.fill();

  // Canopy glass with a dusk glint, and the parcel crate behind it.
  ctx.beginPath();
  ctx.ellipse(0, -22, 17, 30, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-16, -50, 16, 6);
  glass.addColorStop(0, '#ffe3a3');
  glass.addColorStop(0.45, '#7fc4d4');
  glass.addColorStop(1, '#24506e');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-15, 22, 30, 26);
  ctx.strokeStyle = '#5d3b1f';
  ctx.lineWidth = 3;
  ctx.strokeRect(-15, 22, 30, 26);
  ctx.beginPath();
  ctx.moveTo(-15, 35); ctx.lineTo(15, 35);
  ctx.moveTo(0, 22); ctx.lineTo(0, 48);
  ctx.stroke();

  // Landing gear legs and spats.
  ctx.strokeStyle = '#33302e';
  ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18, 30);
    ctx.lineTo(side * 34, 62);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 36, 68, 9, 14, side * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#22201e';
    ctx.fill();
  }
  ctx.restore();
}
