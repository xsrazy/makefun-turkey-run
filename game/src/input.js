// Keyboard and pointer input. Held keys give a steering direction; one-shot presses
// (jump, dash, start or restart, pause, mute) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. The mouse
// steers too: the turkey runs toward the pointer, and a click jumps.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);
const DASH = new Set(['ShiftLeft', 'ShiftRight', 'KeyX']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let left = false;
  let right = false;
  let jumpQueued = false;
  let dashQueued = false;
  let actions = 0;
  let pointerX = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (JUMP.has(event.code)) {
      if (!event.repeat) jumpQueued = true;
      // Space also confirms on the title and end screens; the loop decides what it means.
      if (event.code === 'Space' && !event.repeat) actions |= ACTION_CONFIRM;
    } else if (DASH.has(event.code)) {
      if (!event.repeat) dashQueued = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    pointerX = null;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    pointerX = event.clientX - rect.left;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    pointerX = event.clientX - rect.left;
    jumpQueued = true;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerleave', () => {
    pointerX = null;
  });

  return {
    /**
     * -1 for left, 1 for right, 0 for neither or both; the mouse steers toward the
     * pointer when no arrow key is held. `viewScale` and `viewX` map canvas pixels
     * back to the 1280-wide playfield, and `playerCentreX` is the turkey's centre
     * in playfield coordinates.
     */
    direction(viewScale, viewX, playerCentreX) {
      const keys = (right ? 1 : 0) - (left ? 1 : 0);
      if (keys !== 0 || pointerX === null) return keys;
      const fieldX = (pointerX - viewX) / viewScale;
      if (fieldX > playerCentreX + 24) return 1;
      if (fieldX < playerCentreX - 24) return -1;
      return 0;
    },
    /** Whether a jump was queued since the last call; cleared on read. */
    takeJump() {
      const taken = jumpQueued;
      jumpQueued = false;
      return taken;
    },
    /** Whether a dash was queued since the last call; cleared on read. */
    takeDash() {
      const taken = dashQueued;
      dashQueued = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
