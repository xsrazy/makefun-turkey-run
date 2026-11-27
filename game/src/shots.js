// The screenshot scenes behind ?shot=start|play|power|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (jump the ground obstacles in time, step away from a knife about to land on the turkey,
// chase the nearest corn when that is safe), so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER, KIND_CORN, KIND_FEATHER, KIND_KNIFE, KIND_PUMPKIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const POWER_SECONDS = 19;
const END_LIMIT_SECONDS = 600;
/**
 * How far ahead, in seconds, the autopilot looks for a knife about to land: the play
 * scene's pilot looks well ahead and keeps all its lives; the end scene's never jumps
 * and never dodges, so the farmer catches it, as a hurried player is caught.
 */
const HORIZON_PLAY = 0.8;
const SAMPLE = 1 / 30;
/** Extra room, each side, it keeps between the turkey and a landing knife. */
const MARGIN = 14;
/**
 * The turkey leaves the ground at PLAYER.jumpVelocity against PLAYER.gravity, so it is
 * airborne for about 0.90 s and 215 px at the top. For an obstacle of height H it is
 * above the obstacle's top between the two roots of its arc: the pilot leaps late, so
 * the obstacle's front reaches the turkey only once it is already above the top, and
 * the rear clears, with a short rightward burst's help, before it sinks back below.
 */
function jumpWindow(height) {
  const discriminant = PLAYER.jumpVelocity ** 2 - 2 * PLAYER.gravity * height;
  if (discriminant <= 0) return null;
  const root = Math.sqrt(discriminant);
  return {
    from: (PLAYER.jumpVelocity - root) / PLAYER.gravity,
    to: (PLAYER.jumpVelocity + root) / PLAYER.gravity,
  };
}

function isGroundObstacle(item) {
  return (
    item.kind !== KIND_KNIFE &&
    item.kind !== KIND_CORN &&
    item.kind !== KIND_FEATHER &&
    item.kind !== KIND_PUMPKIN
  );
}

/** The nearest ground obstacle that has not fully passed the turkey, with its gap. */
function nearestObstacle(state) {
  const player = state.player;
  let best = null;
  let bestGap = Infinity;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (!item.active || !isGroundObstacle(item)) continue;
    const gap = item.x - (player.x + player.width);
    // Fully passed means its rear is left of the turkey's rear: until then it is still
    // under the turkey, and dropping it from view lets the pilot drift back over it.
    if (gap < -(item.width + player.width)) continue;
    if (gap < bestGap) {
      bestGap = gap;
      best = item;
    }
  }
  return best === null ? null : { item: best, gap: bestGap };
}

/** Whether a knife will land on the turkey's spot within the horizon; -1, 0 or 1 to step away. */
function knifeDodge(state, horizon, move) {
  const player = state.player;
  const playerCentre = player.x + player.width / 2;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (!item.active || item.kind !== KIND_KNIFE || item.landed > 0) continue;
    // Time until the knife reaches the turkey's height; where the turkey will be then.
    const timeToBand = Math.max(0, (player.y - (item.y + item.height)) / item.fallSpeed);
    if (timeToBand > horizon) continue;
    const predictedCentre = playerCentre + move * PLAYER.speed * timeToBand;
    const knifeCentre = item.x + item.width / 2;
    const overlap = Math.abs(knifeCentre - predictedCentre) < (player.width + item.width) / 2 + MARGIN;
    if (!overlap) continue;
    return knifeCentre >= predictedCentre ? -1 : 1;
  }
  return 0;
}

/**
 * How far the turkey runs right during one leap, in pixels: enough to shorten an oven's
 * pass under it, short enough not to rush it into the next obstacle or the far wall.
 */
const BURST_PX = 60;
/** The x where the current leap began; null while the turkey is on the ground. */
let jumpStartX = null;

/**
 * Whether the nearest ground obstacle is passing under the turkey right now: its front
 * has reached the turkey and its rear has not cleared the turkey's rear yet.
 */
function isPassing(state, obstacle) {
  if (obstacle === null) return false;
  const player = state.player;
  return obstacle.gap < 0 && obstacle.gap + obstacle.item.width + player.width > 0;
}

/** Pixels of clear ground to the turkey's left before the obstacle that just passed. */
function roomLeft(state) {
  const player = state.player;
  let room = Infinity;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (!item.active || !isGroundObstacle(item)) continue;
    if (item.x + item.width >= player.x) continue;
    room = Math.min(room, player.x - (item.x + item.width));
  }
  return room;
}

/**
 * The autopilot's move each step. On the ground the turkey stands still while an
 * obstacle closes in, so the leap's timing is measured from where it stands; it drifts
 * back to the safe middle of the field, or chases a low cob, only while the leap is not
 * imminent, and never steps left into the obstacle that has just passed: without that
 * the short bursts right carry it to the far wall, where there is no room left to leap
 * from. In the air it runs right only while an obstacle is passing under it, and only
 * for a short burst: running on after the pass rushes it into the next obstacle, and
 * drifting back over one it has just jumped is how the old pilot landed on the hay
 * bales and died. A knife about to land overrides the steering, but never the jump,
 * and never leftwards while an obstacle is passing under the turkey.
 */
function autopilot(state, speed, horizon) {
  const player = state.player;
  const obstacle = nearestObstacle(state);
  const passing = !player.onGround && isPassing(state, obstacle);
  const window = obstacle === null ? null : jumpWindow(obstacle.item.height);
  const leapAt = window === null ? Infinity : window.to - 0.42;
  const frontIn = obstacle === null ? Infinity : Math.max(0, obstacle.gap) / Math.max(1, speed);

  let move = 0;
  if (player.onGround) {
    jumpStartX = null;
    if (frontIn > leapAt + 0.05) {
      // The leap is not imminent: drift back to the safe middle of the field, or chase
      // a nearby low cob.
      let corn = null;
      for (let index = 0; index < state.items.length; index += 1) {
        const item = state.items[index];
        if (!item.active || item.kind !== KIND_CORN || item.y <= FIELD.groundY - 170) continue;
        const distance = Math.abs(item.x + item.width / 2 - (player.x + player.width / 2));
        if (distance < 260 && (corn === null || item.y > corn.y)) corn = item;
      }
      if (corn !== null) {
        const target = corn.x + corn.width / 2;
        const centre = player.x + player.width / 2;
        move = target > centre + 10 ? 1 : target < centre - 10 ? -1 : 0;
      } else {
        const centre = player.x + player.width / 2;
        if (centre < 340) move = 1;
        else if (centre > 460) move = -1;
      }
    }
  } else if (passing && jumpStartX !== null && player.x < jumpStartX + BURST_PX) {
    move = 1;
  }

  // A knife about to land where the turkey is headed overrides the steering.
  const dodge = knifeDodge(state, horizon, move);
  if (dodge !== 0 && !(dodge === -1 && passing)) move = dodge;
  // Never step left into the obstacle that has just passed.
  if (move === -1 && roomLeft(state) <= 40) move = 0;
  // Never retreat past the starting line: the farmer chases from behind, and a turkey
  // backed against the left edge leaves him off the screen entirely.
  if (move === -1 && player.x <= PLAYER.startX) move = 0;

  // The leap, timed late inside the arc's window for this obstacle's height: the
  // obstacle's front must reach the turkey after the turkey has risen above its top,
  // and its rear must clear the turkey, with the short burst's help, before the turkey
  // sinks back below it. Jumping early is how the old pilot came down on the next bale
  // while it was still descending, so the window opens late and closes in time for the
  // turkey to land after the obstacle is gone and before the next one arrives.
  let jump = false;
  if (player.onGround && obstacle !== null && move !== -1 && window !== null) {
    jump = frontIn >= window.from + 0.03 && frontIn <= leapAt;
  }
  if (jump) jumpStartX = player.x;
  return { move, jump };
}

/**
 * Set `world` to the named scene (start, play, power or end; any other name is start) and
 * return the screen to draw over it, whether the run ended in an escape, and the best
 * score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'power' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, 0, false, false, true);
    }
    return { screen: SCREEN_TITLE, escaped: false, best: 0 };
  }
  if (name === 'end') {
    // The careless pilot: it never jumps and never dodges, so the farmer catches it.
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, 0, false, false, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, escaped: world.state.escaped, best: world.state.score };
  }
  const seconds = name === 'power' ? POWER_SECONDS : PLAY_SECONDS;
  jumpStartX = null;
  for (let index = 0; index < seconds / STEP; index += 1) {
    const action = autopilot(world.state, world.worldSpeed(), HORIZON_PLAY);
    if (world.step(STEP, action.move, action.jump, false, false) & EVENT_OVER) break;
  }
  if (name === 'power') {
    // Stage the golden-feather moment: invincible, glowing, the farmer far behind.
    world.state.player.invincible = 3.2;
    world.state.gap = 200;
    world.state.score += 40;
  } else {
    // Keep the farmer in frame for the gameplay shot.
    world.state.gap = Math.min(world.state.gap, 150);
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, escaped: world.state.escaped, best: world.state.score };
}
