// input.js — keyboard (arrows / WASD, Space handbrake, R restart,
// Enter start, M mute) and mouse clicks on menu buttons.
export function makeInput(canvas) {
  const keys = new Set(); // currently held
  // One-shot presses, queued on keydown and consumed on read: a quick tap
  // shorter than one frame must still register (R to restart, Enter, M).
  const pressedQueue = new Set();
  let click = null; // { x, y } in canvas CSS pixels, consumed by the game

  const codeOf = (e) => e.code;
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    // Ignore auto-repeat: a held key queues one press, not one per repeat.
    if (!keys.has(codeOf(e))) pressedQueue.add(codeOf(e));
    keys.add(codeOf(e));
  });
  window.addEventListener('keyup', (e) => keys.delete(codeOf(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  });

  function axis(neg, pos) {
    return (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
  }

  return {
    // Driving input for one frame.
    drive() {
      return {
        throttle: axis('ArrowDown', 'ArrowUp') || axis('KeyS', 'KeyW'),
        steer: axis('ArrowLeft', 'ArrowRight') || axis('KeyA', 'KeyD'),
        handbrake: keys.has('Space'),
      };
    },
    pressed(code) {
      const hit = pressedQueue.has(code);
      if (hit) pressedQueue.delete(code); // one-shot: a press fires once
      return hit;
    },
    has(code) { return keys.has(code); },
    // The latest click, if any; reading it consumes it.
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
  };
}
