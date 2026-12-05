// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, win and game over.
//
// ?seed=N fixes the star system. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. Clicking the map targets the nearest world near the pointer.

import { BEST_KEY, STATION, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_SCAN, EVENT_SURVEY, EVENT_WIN, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { playHit, playPickup, playScanDone, playSurveyDone, playWin, unlockAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

// Any page error is visible to the screenshot harness, so a broken build is caught.
window.addEventListener('error', (event) => {
  window.__gameError = String(event.message || event.error || 'error');
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { thrust: false }, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Clicking the map targets the nearest world near the pointer (within its pull) or
  // the station; clicking empty space clears the target.
  function targetFromClick(event) {
    if (screen !== SCREEN_PLAY) return;
    const rect = canvas.getBoundingClientRect();
    const viewX = (event.clientX - rect.left) * (VIEW.width / rect.width);
    const viewY = (event.clientY - rect.top) * (VIEW.height / rect.height);
    const camera = renderer.cameraFor(world.state);
    const worldX = viewX + camera.x;
    const worldY = viewY + camera.y;
    let target = null;
    let bestDistance = Infinity;
    const candidates = [...world.state.planets, { id: 'station', x: STATION.x, y: STATION.y, radius: STATION.radius }];
    for (const body of candidates) {
      const d = Math.hypot(body.x - worldX, body.y - worldY) - body.radius;
      if (d < 160 && d < bestDistance) {
        bestDistance = d;
        target = body;
      }
    }
    world.state.targetId = target ? target.id : null;
  }

  const input = createInput(canvas, targetFromClick);

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    unlockAudio();
    announce('Playing. Survey all 6 worlds before the clock runs out.');
  }

  function endGame() {
    if (world.state.won) {
      screen = SCREEN_WIN;
      playWin();
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      announce(`Survey complete. Score ${world.state.score}. Best ${best}.`);
    } else {
      screen = SCREEN_OVER;
      announce(`Mission over. ${world.state.credits} credits, ${world.state.planets.filter((p) => p.surveyed).length} of 6 worlds surveyed.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function playEvents(events) {
    if (events & EVENT_SCAN) playScanDone();
    if (events & EVENT_SURVEY) playSurveyDone();
    if (events & EVENT_PICKUP) playPickup();
    if (events & EVENT_HIT) playHit();
    if (events & EVENT_WIN) playWin();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      stepWorld(world, STEP, { turn: 0, thrust: false, brake: false, survey: false }, true);
      return;
    }
    const events = stepWorld(world, STEP, input.direction(), false);
    playEvents(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(`Hull hit. ${Math.round(world.state.hull)} hull left.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, input.direction(), now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kestrel Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
