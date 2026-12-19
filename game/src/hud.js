// Lit cockpit instruments and screen furniture: airspeed, altimeter, compass
// strip, artificial horizon, throttle / fuel / damage bars, the mission line,
// and the title / landed / crashed cards.
import { RINGS } from './world.js';
import { headingDegrees, nextTarget } from './flight.js';

const INK = '#ffe9c4';
const PANEL = 'rgba(24,16,34,0.82)';

function gauge(ctx, x, y, r, label, value, min, max, unit, danger) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,205,130,0.75)';
  ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    ctx.strokeStyle = danger && i >= 8 ? '#ff7a6b' : INK;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.stroke();
  }
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = a0 + (a1 - a0) * t;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * (r - 11), y + Math.sin(na) * (r - 11));
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `700 ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(value)), x, y + r * 0.52);
  ctx.font = `600 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,233,196,0.75)';
  ctx.fillText(`${label} ${unit}`, x, y + r * 0.78);
}

function horizon(ctx, x, y, r, f) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-f.roll);
  const drop = f.pitch * r * 1.7;
  ctx.fillStyle = '#3f7fae';
  ctx.fillRect(-r * 1.6, -r * 1.6 + drop, r * 3.2, r * 1.6);
  ctx.fillStyle = '#a8643f';
  ctx.fillRect(-r * 1.6, drop, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffe9c4';
  ctx.fillRect(-r * 1.6, drop - 1.2, r * 3.2, 2.4);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,205,130,0.75)';
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd23c';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y);
  ctx.moveTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23c';
  ctx.fill();
}

function bar(ctx, x, y, w, label, t, colour) {
  ctx.textAlign = 'left';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(255,233,196,0.18)';
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, t)), 9);
}

export function drawHud(ctx, w, h, f) {
  const knots = f.speed * 1.944;
  const feet = f.y * 3.281;
  const hdg = headingDegrees(f);

  // Compass strip across the top.
  const stripW = Math.min(520, w * 0.52), sx = w / 2 - stripW / 2, sy = 16;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(sx, sy, stripW, 38, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * (stripW / 130);
    if (x < sx + 22 || x > sx + stripW - 22) continue;
    ctx.fillStyle = INK;
    if (names[deg]) {
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText(names[deg], x, sy + 24);
    } else if (deg % 30 === 0) {
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(String(deg / 10).padStart(2, '0'), x, sy + 23);
    } else {
      ctx.fillRect(x - 0.8, sy + 26, 1.6, 7);
    }
  }
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, sy + 2); ctx.lineTo(w / 2 + 8, sy + 2); ctx.lineTo(w / 2, sy + 13);
  ctx.closePath();
  ctx.fillStyle = '#ffd23c';
  ctx.fill();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23c';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, sy + 62);

  // Mission line, top-left; score and clock, top-right.
  const target = nextTarget(f);
  const dist = Math.round(Math.hypot(f.x - target.x, f.z - target.z));
  ctx.textAlign = 'left';
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(16, 16, 330, 74, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd23c';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(f.ring < RINGS.length ? `RING ${f.ring + 1}/${RINGS.length} · ${target.label}` : 'LAND ON THE RUNWAY · NORTH', 30, 42);
  ctx.fillStyle = INK;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(`${dist} m to go   ·   parcel aboard`, 30, 66);
  // Ring pips.
  RINGS.forEach((_, i) => {
    ctx.beginPath();
    ctx.arc(36 + i * 24, 80, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < f.ring ? '#51ff7e' : i === f.ring ? '#ffd23c' : 'rgba(255,233,196,0.3)';
    ctx.fill();
  });

  ctx.textAlign = 'right';
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(w - 236, 16, 220, 74, 10);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(`${f.score}`, w - 32, 48);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.8)';
  const mm = String(Math.floor(f.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(f.time % 60)).padStart(2, '0');
  ctx.fillText(`SCORE · ${mm}:${ss} · BEST ${f.best}`, w - 32, 72);

  // Instrument cluster along the bottom.
  const gy = h - 86, gr = 62;
  gauge(ctx, 96, gy, gr, 'SPEED', knots, 0, 220, 'KT', true);
  gauge(ctx, 96 + gr * 2 + 26, gy, gr, 'ALT', feet, 0, 3200, 'FT', false);
  horizon(ctx, w / 2, gy, gr, f);
  const bx = w - 236;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(bx - 16, gy - gr - 8, 236, gr * 2 + 16, 12);
  ctx.fill();
  bar(ctx, bx, gy - 52, 196, `THROTTLE ${Math.round(f.throttle * 100)}%`, f.throttle, '#ffb03a');
  bar(ctx, bx, gy - 12, 196, `FUEL ${Math.round(f.fuel)}%`, f.fuel / 100, f.fuel < 22 ? '#ff7a6b' : '#51d88f');
  bar(ctx, bx, gy + 28, 196, `DAMAGE ${Math.round(f.damage)}%`, f.damage / 100, '#ff7a6b');
  ctx.textAlign = 'left';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.75)';
  ctx.fillText('W/S throttle · arrows · Space brake', bx, gy + 62);

  // Centre message.
  if (f.message && f.time < f.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(24,16,34,0.55)';
    const tw = ctx.measureText(f.message).width;
    ctx.beginPath();
    ctx.roundRect(w / 2 - tw / 2 - 18, h * 0.2 - 34, tw + 36, 50, 12);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(f.message, w / 2, h * 0.2);
  }
}

function card(ctx, w, h, title, lines, prompt) {
  ctx.fillStyle = 'rgba(20,10,30,0.45)';
  ctx.fillRect(0, 0, w, h);
  const cw = Math.min(720, w * 0.86), ch = 150 + lines.length * 34;
  const x = w / 2 - cw / 2, y = h * 0.16;
  ctx.fillStyle = 'rgba(28,17,42,0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 18);
  ctx.fill();
  ctx.strokeStyle = '#f6b73c';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23c';
  ctx.font = '900 54px Georgia, serif';
  ctx.fillText(title, w / 2, y + 72);
  ctx.fillStyle = INK;
  ctx.font = '600 19px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 116 + i * 34));
  ctx.fillStyle = '#51ff7e';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(prompt, w / 2, y + ch - 22);
}

export function drawTitle(ctx, w, h, f) {
  card(ctx, w, h, 'SAFFRON COURIER', [
    'One parcel, six glowing rings, a valley at dusk, a runway home.',
    'W / S throttle · Arrow keys or mouse steer · Space air-brake',
    'Thread every ring, mind the fuel and the stall, then land heading north.',
    f.best ? `Best delivery so far: ${f.best}` : 'The valley is waiting, courier.',
  ], 'PRESS ENTER OR CLICK TO FLY');
}

export function drawEnd(ctx, w, h, f) {
  if (f.mode === 'landed') {
    card(ctx, w, h, 'DELIVERED!', [
      `Score ${f.score} · time ${Math.floor(f.time / 60)}:${String(Math.floor(f.time % 60)).padStart(2, '0')} · fuel left ${Math.round(f.fuel)}%`,
      `Damage ${Math.round(f.damage)}% · best ${f.best}`,
      'The parcel made it before dark. The valley applauds, quietly.',
    ], 'PRESS ENTER TO FLY AGAIN');
  } else if (f.mode === 'crashed') {
    card(ctx, w, h, 'DOWN IN THE DUST', [
      f.crashWhy || 'The sortie ended early.',
      `Rings threaded ${f.ring}/${RINGS.length} · score ${f.score} · best ${f.best}`,
      'Shake the sand off, courier. The parcel still needs you.',
    ], 'PRESS ENTER TO TRY AGAIN');
  }
}
