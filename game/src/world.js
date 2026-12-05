// The survey itself: ship physics, gravity, scanning and surveying planets, fuel and
// time pressure, asteroids, supply caches, the log of what was found, and the win/loss
// conditions. Pure simulation — no canvas, no input — so it can be stepped by the game
// loop and by the screenshot autopilot alike.

import {
  ANOMALY, ASTEROID_COUNT, CACHE_FUEL, CACHES, FUEL_CACHE_PAY, MISSION_TIME,
  PLANETS, SCAN_PAY, SCAN_RANGE, SCAN_SECONDS, SHIP, STATION, SURVEY_MAX_SPEED,
  SURVEY_RANGE, SURVEY_SECONDS, TIME_BEACON_PAY, VAULT_PAY, WORLD,
} from './config.js';
import { createRandom, range } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_SURVEY = 2;
export const EVENT_PICKUP = 4;
export const EVENT_HIT = 8;
export const EVENT_WIN = 16;
export const EVENT_OVER = 32;

const LOG_MAX = 40;
const TAU = Math.PI * 2;

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Wrap an angle to (-PI, PI]. */
export function angleDifference(from, to) {
  let diff = (to - from) % TAU;
  if (diff > Math.PI) diff -= TAU;
  if (diff < -Math.PI) diff += TAU;
  return diff;
}

/** Build a fresh mission from a seed. */
export function createWorld(random, seed = 7) {
  const state = {
    random,
    elapsed: 0,
    timeLeft: MISSION_TIME,
    credits: 0,
    fuel: 100,
    hull: 100,
    ship: { x: STATION.x + 120, y: STATION.y, vx: 0, vy: 0, angle: -Math.PI / 2 },
    planets: PLANETS.map((def) => ({ ...def, scanned: false, surveyed: false })),
    asteroids: [],
    caches: CACHES.map((spot) => ({ ...spot, taken: false })),
    log: [],
    particles: [],
    scan: null, // { planet, progress } while a scan is running
    survey: null, // { planet, progress } while a survey is running
    targetId: null,
    invulnerable: 0,
    docked: false,
    dockAnnounced: false,
    won: false,
    over: false,
    overReason: '',
    score: 0,
  };
  // The starfield and every asteroid are fixed by the seed, so the same seed always
  // paints the same system.
  state.stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 90; i += 1) {
      state.stars.push({
        x: random() * WORLD.width, y: random() * WORLD.height,
        size: range(random, 0.6, 1.8 + layer * 0.7), layer,
        twinkle: random() * TAU,
      });
    }
  }
  state.nebulae = [];
  for (let i = 0; i < 6; i += 1) {
    state.nebulae.push({
      x: random() * WORLD.width, y: random() * WORLD.height,
      radius: range(random, 220, 420),
      colour: ['#24365e', '#3a2350', '#1d4038', '#4a2a1e'][i % 4],
    });
  }
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    let x = 0;
    let y = 0;
    let clear = false;
    while (!clear) {
      x = range(random, 120, WORLD.width - 120);
      y = range(random, 120, WORLD.height - 120);
      clear = distance(x, y, STATION.x, STATION.y) > 260
        && state.planets.every((p) => distance(x, y, p.x, p.y) > p.radius + 220);
    }
    const points = [];
    const count = 7 + Math.floor(random() * 4);
    for (let k = 0; k < count; k += 1) points.push(range(random, 0.7, 1.25));
    state.asteroids.push({
      x, y, vx: range(random, -14, 14), vy: range(random, -14, 14),
      radius: range(random, 14, 30), rotation: random() * TAU,
      spin: range(random, -0.4, 0.4), points, seed: random() * 1000,
    });
  }
  addLog(state, 'Launched from Haven Station. Survey all 6 sites!');
  addLog(state, 'Tip: hold E to scan a world, then survey it slow and close.');
  return { state, random, seed };
}

export function addLog(state, text) {
  state.log.push({ time: formatClock(state.elapsed), text });
  if (state.log.length > LOG_MAX) state.log.shift();
}

/** The nearest planet within `extra` of its edge, or null. */
function nearestPlanet(state, extra) {
  let best = null;
  let bestDistance = Infinity;
  for (const planet of state.planets) {
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius;
    if (d < extra && d < bestDistance) {
      best = planet;
      bestDistance = d;
    }
  }
  return best;
}

function applyAnomaly(state, planet) {
  if (planet.anomaly === ANOMALY.FUEL) {
    state.fuel = Math.min(100, state.fuel + FUEL_CACHE_PAY);
    addLog(state, `${planet.name}: fuel cache tapped — +${FUEL_CACHE_PAY} fuel.`);
  } else if (planet.anomaly === ANOMALY.TIME) {
    state.timeLeft += TIME_BEACON_PAY;
    addLog(state, `${planet.name}: old beacon restarted — +${TIME_BEACON_PAY}s on the clock.`);
  } else if (planet.anomaly === ANOMALY.VEIN) {
    addLog(state, `${planet.name}: RICH VEIN found — surveying here pays double.`);
  } else if (planet.anomaly === ANOMALY.VAULT) {
    addLog(state, `${planet.name}: sealed vault detected — +${VAULT_PAY} cr when surveyed.`);
  }
}

function finishScan(state, planet) {
  planet.scanned = true;
  state.credits += SCAN_PAY;
  addLog(state, `Scanned ${planet.name} (${planet.blurb}): ${planet.resource}, worth ${planet.value} cr. +${SCAN_PAY} cr scan data.`);
  applyAnomaly(state, planet);
}

function finishSurvey(state, planet) {
  planet.surveyed = true;
  let pay = planet.value;
  if (planet.anomaly === ANOMALY.VEIN) pay *= 2;
  if (planet.anomaly === ANOMALY.VAULT) pay += VAULT_PAY;
  state.credits += pay;
  addLog(state, `Surveyed ${planet.name}: ${planet.resource} secured. +${pay} cr. (${surveyedCount(state)}/6 sites done)`);
  spawnBurst(state, planet.x, planet.y, '#ffd76a', 26);
}

function surveyedCount(state) {
  return state.planets.filter((p) => p.surveyed).length;
}

export function surveyedTotal(state) {
  return surveyedCount(state);
}

function spawnBurst(state, x, y, colour, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.random() * TAU;
    const speed = range(state.random, 30, 160);
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: range(state.random, 0.4, 0.9), maxLife: 0.9, colour, size: range(state.random, 1.5, 3.5),
    });
  }
}

function damageHull(state, amount, what) {
  if (state.invulnerable > 0 || state.over) return false;
  state.hull = Math.max(0, state.hull - amount);
  state.invulnerable = 1.2;
  addLog(state, `Hull hit by ${what} — ${Math.round(amount)} damage. Hull ${Math.round(state.hull)}.`);
  spawnBurst(state, state.ship.x, state.ship.y, '#ff7a5c', 18);
  return true;
}

function endMission(state, reason) {
  state.over = true;
  state.overReason = reason;
  if (reason === 'win') {
    state.won = true;
    state.score = state.credits + Math.round(state.timeLeft) * 2 + Math.round(state.hull);
    addLog(state, `SURVEY COMPLETE — all 6 sites charted. Score ${state.score}.`);
  } else if (reason === 'time') {
    addLog(state, 'Mission clock hit zero. The survey window closed.');
  } else if (reason === 'fuel') {
    addLog(state, 'Fuel tanks empty. The Kestrel drifts, unpowered.');
  } else if (reason === 'hull') {
    addLog(state, 'Hull integrity lost. The Kestrel breaks apart.');
  }
}

/**
 * Advance the mission one fixed step. `input` is { turn: -1|0|1, thrust, brake, survey }
 * (survey = the E key held). Returns an event bitmask. `demo` keeps the title-screen
 * backdrop drifting without counting the clock.
 */
export function stepWorld(world, dt, input, demo = false) {
  const state = world.state;
  if (state.over) return 0;
  let events = 0;
  const ship = state.ship;

  if (!demo) {
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      endMission(state, 'time');
      return EVENT_OVER;
    }
  }
  if (state.invulnerable > 0) state.invulnerable -= dt;

  // --- steering and thrust: the ship drifts, it never stops on its own ---
  ship.angle += input.turn * SHIP.turn * dt;
  if (input.thrust && state.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
    // The title-screen backdrop drifts for free: no fuel burn, no damage there.
    if (!demo) state.fuel = Math.max(0, state.fuel - SHIP.thrustFuel * dt);
    state.particles.push({
      x: ship.x - Math.cos(ship.angle) * 18, y: ship.y - Math.sin(ship.angle) * 18,
      vx: -Math.cos(ship.angle) * 90 + range(state.random, -14, 14),
      vy: -Math.sin(ship.angle) * 90 + range(state.random, -14, 14),
      life: 0.35, maxLife: 0.35, colour: '#ffb347', size: range(state.random, 1.5, 3),
    });
  }
  if (input.brake && state.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const stop = Math.min(speed, SHIP.accel * 0.9 * dt);
      ship.vx -= (ship.vx / speed) * stop;
      ship.vy -= (ship.vy / speed) * stop;
      if (!demo) state.fuel = Math.max(0, state.fuel - SHIP.brakeFuel * dt);
    }
  }

  // --- gentle gravity near a planet: close passes bend the route ---
  for (const planet of state.planets) {
    const dx = planet.x - ship.x;
    const dy = planet.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > planet.radius && d < planet.radius * 3.5) {
      const pull = 34 * (planet.radius / d) * (planet.radius / d);
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }
  }

  // --- speed cap, then move, then bounce off the chart's edge ---
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 20) { ship.x = WORLD.width - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 20) { ship.y = WORLD.height - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // --- planets: a hard hit hurts, a slow touch is safe ---
  for (const planet of state.planets) {
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    const min = planet.radius + SHIP.radius;
    if (d < min) {
      const nx = (ship.x - planet.x) / (d || 1);
      const ny = (ship.y - planet.y) / (d || 1);
      ship.x = planet.x + nx * min;
      ship.y = planet.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.4 * into * nx;
        ship.vy -= 1.4 * into * ny;
      }
      const hitSpeed = Math.hypot(ship.vx, ship.vy);
      if (!demo && hitSpeed > SHIP.safeTouch && damageHull(state, 6 + (hitSpeed - SHIP.safeTouch) * 0.12, planet.name)) {
        events |= EVENT_HIT;
      }
    }
  }

  // --- Haven Station: dock slow and close to refuel and patch up ---
  const stationDistance = distance(ship.x, ship.y, STATION.x, STATION.y);
  const docked = stationDistance < STATION.radius + 34 && Math.hypot(ship.vx, ship.vy) < SHIP.dockSpeed;
  state.docked = docked;
  if (docked) {
    if (!state.dockAnnounced) {
      addLog(state, 'Docked at Haven Station — refuelling and patching the hull.');
      state.dockAnnounced = true;
    }
    state.fuel = Math.min(100, state.fuel + 30 * dt);
    state.hull = Math.min(100, state.hull + 2 * dt);
  } else {
    state.dockAnnounced = false;
  }

  // --- asteroids drift and hurt on impact ---
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rotation += rock.spin * dt;
    if (rock.x < 30 || rock.x > WORLD.width - 30) rock.vx *= -1;
    if (rock.y < 30 || rock.y > WORLD.height - 30) rock.vy *= -1;
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + SHIP.radius) {
      const nx = (ship.x - rock.x) / (d || 1);
      const ny = (ship.y - rock.y) / (d || 1);
      ship.x = rock.x + nx * (rock.radius + SHIP.radius);
      ship.y = rock.y + ny * (rock.radius + SHIP.radius);
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.6 * into * nx;
        ship.vy -= 1.6 * into * ny;
      }
      if (!demo && damageHull(state, 8, 'an asteroid')) events |= EVENT_HIT;
    }
  }

  // --- supply caches: fly through one for fuel ---
  for (const cache of state.caches) {
    if (!cache.taken && distance(ship.x, ship.y, cache.x, cache.y) < 30) {
      cache.taken = true;
      state.fuel = Math.min(100, state.fuel + CACHE_FUEL);
      addLog(state, `Supply cache collected — +${CACHE_FUEL} fuel.`);
      spawnBurst(state, cache.x, cache.y, '#7de3a8', 16);
      events |= EVENT_PICKUP;
    }
  }

  // --- scan or survey: hold E near a world, slow for a survey ---
  const shipSpeed = Math.hypot(ship.vx, ship.vy);
  if (input.survey && !demo) {
    const unscanned = state.planets.find((p) => !p.scanned && distance(ship.x, ship.y, p.x, p.y) - p.radius < SCAN_RANGE);
    const surveyable = state.planets.find((p) => p.scanned && !p.surveyed && distance(ship.x, ship.y, p.x, p.y) - p.radius < SURVEY_RANGE);
    if (unscanned && !state.survey) {
      if (!state.scan || state.scan.planet !== unscanned) state.scan = { planet: unscanned, progress: 0 };
      state.scan.progress += dt / SCAN_SECONDS;
      if (state.scan.progress >= 1) {
        finishScan(state, unscanned);
        state.scan = null;
        events |= EVENT_SCAN;
      }
    } else if (surveyable && shipSpeed < SURVEY_MAX_SPEED) {
      if (!state.survey || state.survey.planet !== surveyable) state.survey = { planet: surveyable, progress: 0 };
      state.survey.progress += dt / SURVEY_SECONDS;
      if (state.survey.progress >= 1) {
        finishSurvey(state, surveyable);
        state.survey = null;
        events |= EVENT_SURVEY;
        if (surveyedCount(state) === state.planets.length) {
          endMission(state, 'win');
          return events | EVENT_WIN | EVENT_OVER;
        }
      }
    } else {
      state.scan = null;
      state.survey = null;
    }
  } else {
    state.scan = null;
    state.survey = null;
  }

  // --- particles fade ---
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  if (!demo && state.fuel <= 0) {
    endMission(state, 'fuel');
    return events | EVENT_OVER;
  }
  if (!demo && state.hull <= 0) {
    endMission(state, 'hull');
    return events | EVENT_OVER;
  }
  return events;
}

/** Reset a world to a fresh mission with the same seed. */
export function resetWorld(world) {
  const fresh = createWorld(createRandom(world.seed ?? 7), world.seed ?? 7);
  world.state = fresh.state;
  world.random = fresh.random;
}

/** The mission's final score line for the end screens. */
export function scoreLine(state) {
  return `Credits ${state.credits}  •  Surveyed ${surveyedCount(state)}/6  •  Time left ${formatClock(state.timeLeft)}  •  Hull ${Math.round(state.hull)}`;
}

export { formatClock };
