// Keyboard and mouse, read as one control object per frame: a move vector, an
// aim point, and pass / shoot / sprint intents. The canvas reports its own
// size so a click maps back onto pitch coordinates.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyX: 'pass', KeyC: 'shoot', Space: 'shoot',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Enter: 'confirm', NumpadEnter: 'confirm',
  KeyP: 'pause', Escape: 'pause',
};

export function createInput(canvas, toPitch) {
  const held = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, inside: false };
  let clicked = null;

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) held.delete(action);
  });
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, inside: true };
  });
  canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicked = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  function direction() {
    let x = 0; let y = 0;
    if (held.has('left')) x -= 1;
    if (held.has('right')) x += 1;
    if (held.has('up')) y -= 1;
    if (held.has('down')) y += 1;
    return { x, y };
  }

  /** The control object the world drives the blue carrier with, or null. */
  function takeControl(carrier) {
    const move = direction();
    const aim = mouse.inside && toPitch ? toPitch(mouse.x, mouse.y) : null;
    const control = {
      move,
      sprint: held.has('sprint'),
      pass: false, shoot: false,
      aimX: aim ? aim.x : carrier.x + (move.x || 1) * 120,
      aimY: aim ? aim.y : carrier.y + move.y * 120,
    };
    if (pressed.has('pass')) control.pass = true;
    if (pressed.has('shoot')) control.shoot = true;
    if (clicked) {
      const point = toPitch ? toPitch(clicked.x, clicked.y) : null;
      if (point) { control.pass = true; control.aimX = point.x; control.aimY = point.y; }
      clicked = null;
    }
    return control;
  }

  function takeActions() {
    let actions = 0;
    if (pressed.has('confirm')) actions |= ACTION_CONFIRM;
    if (pressed.has('pause')) actions |= ACTION_PAUSE;
    pressed.clear();
    return actions;
  }

  function peekActions() {
    let actions = 0;
    if (pressed.has('confirm')) actions |= ACTION_CONFIRM;
    if (pressed.has('pause')) actions |= ACTION_PAUSE;
    return actions;
  }

  return { takeControl, takeActions, peekActions, held };
}
