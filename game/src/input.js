// Keyboard and pointer input. Held keys steer and thrust; one-shot presses (launch,
// pause, scan toggle) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A mouse click on the map
// sets a navigation target on the nearest world or clears it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const TURN_LEFT = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const SURVEY = new Set(['KeyE']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, onTargetClick) {
  let left = false;
  let right = false;
  let thrust = false;
  let brake = false;
  let survey = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (TURN_LEFT.has(event.code)) left = true;
    else if (TURN_RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (SURVEY.has(event.code)) survey = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (TURN_LEFT.has(event.code)) left = false;
    else if (TURN_RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
    else if (SURVEY.has(event.code)) survey = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrust = false;
    brake = false;
    survey = false;
  });

  // Clicking the map targets the nearest world under the pointer (within its pull);
  // clicking empty space clears the target. A click also counts as confirm on the
  // title and end screens, where there is no target to set.
  canvas.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    if (onTargetClick) onTargetClick(event);
  });

  /** The steering the loop reads every frame. */
  function direction() {
    return {
      turn: (right ? 1 : 0) - (left ? 1 : 0),
      thrust,
      brake,
      survey,
    };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { direction, takeActions };
}
