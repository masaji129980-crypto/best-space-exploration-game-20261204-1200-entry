// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (turn toward the nearest unsurveyed world, thrust when lined up, brake when close and
// fast, hold E to scan and survey when in range), so the frame is what a short game
// really looks like and the same seed always gives the same frame.

import { SCAN_RANGE, STATION, STEP, SURVEY_RANGE } from './config.js';
import { angleDifference, EVENT_OVER, EVENT_WIN, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;

/** Steer the ship toward `tx, ty` and brake when close and fast. */
function steerTo(state, tx, ty, stopDistance) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const distance = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const wantedAngle = Math.atan2(dy, dx);
  const diff = angleDifference(ship.angle, wantedAngle);
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  // Close and fast: kill speed first, then creep in. Brake early, too: the ship
  // drifts, and a planet's pull bends a fast approach into its surface.
  if (distance < stopDistance && speed > 70) {
    return { turn: 0, thrust: false, brake: true, survey: true };
  }
  if (distance < stopDistance * 2.5 && speed > 140) {
    return { turn: 0, thrust: false, brake: true, survey: true };
  }
  // Coast once up to speed: thrust is fuel, and drift is free.
  const cruise = speed < 330;
  return {
    turn,
    thrust: cruise && Math.abs(diff) < 0.6 && distance > stopDistance * 0.6,
    brake: false,
    survey: true,
  };
}

/** The autopilot's next input: refuel at the station when low, else fly to the
 *  nearest unsurveyed world and work it. */
function autopilot(state) {
  const ship = state.ship;
  if (state.fuel < 28 && Math.hypot(ship.x - STATION.x, ship.y - STATION.y) > STATION.radius + 60) {
    return steerTo(state, STATION.x, STATION.y, STATION.radius + 40);
  }
  let target = null;
  let bestDistance = Infinity;
  for (const planet of state.planets) {
    if (planet.surveyed) continue;
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    if (d < bestDistance) {
      bestDistance = d;
      target = planet;
    }
  }
  if (!target) return { turn: 0, thrust: false, brake: true, survey: false };
  const stop = target.radius + (target.scanned ? SURVEY_RANGE : SCAN_RANGE) * 0.5;
  return steerTo(state, target.x, target.y, stop);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      stepWorld(world, STEP, autopilot(state), true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = stepWorld(world, STEP, autopilot(state), false);
    if (events & EVENT_WIN) return { screen: SCREEN_WIN, best: state.score };
    if (events & EVENT_OVER) break;
  }
  const over = state.over;
  return {
    screen: over ? (state.won ? SCREEN_WIN : SCREEN_OVER) : SCREEN_PLAY,
    best: state.won ? state.score : state.credits,
  };
}
