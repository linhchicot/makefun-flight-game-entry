// Keyboard and mouse controls. Arrows / WASD steer, W and S work the throttle
// when Shift is not held... in practice: ArrowUp/Down pitch, ArrowLeft/Right bank,
// W/S throttle, A/D also bank, Space air-brake, mouse position steers gently.
export function makeInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  const pressed = new Set();

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', () => pressed.add('Pointer'));

  const down = (...codes) => codes.some((c) => keys.has(c));

  return {
    // One-shot key presses since the last frame (Enter, R, P, M, click...).
    takePressed() {
      const out = [...pressed];
      pressed.clear();
      return out;
    },
    axes() {
      let pitch = (down('ArrowUp') ? 1 : 0) - (down('ArrowDown') ? 1 : 0);
      let roll = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0);
      if (mouse.active && pitch === 0 && roll === 0) {
        // Mouse above centre climbs, below centre descends; sides bank.
        pitch = Math.max(-1, Math.min(1, -mouse.y * 1.5));
        roll = Math.max(-1, Math.min(1, mouse.x * 1.6));
        if (Math.abs(pitch) < 0.08) pitch = 0;
        if (Math.abs(roll) < 0.08) roll = 0;
      }
      return {
        pitch,
        roll,
        throttleDelta: (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0),
        brake: down('Space'),
      };
    },
  };
}
