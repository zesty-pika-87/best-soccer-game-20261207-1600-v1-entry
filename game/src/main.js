// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between
// four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot, with window.__shotInfo saying what the frame shows.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_PASS, EVENT_SHOT } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilotControl, stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const demo = params.get('demo') === '1';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// Debug hook for play-tests: a snapshot of the live match, nothing more.
window.__game = {
  state: world.state,
  screen: () => screen,
  version: 'stadium-senja-1',
};

let screen = SCREEN_TITLE;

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
    // Storage can be off (private windows): the best result lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  if (scene.note.startsWith('goal')) renderer.onGoal();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, screen, { time: 1.2, best: scene.best, aim: null });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = { shot: name, screen: scene.screen, note: scene.note, score: { ...world.state.score }, clock: world.state.clock };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: sx * scaleX, y: sy * scaleY };
  });
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Kick off. Senja Blues versus Ember Reds. Two minutes.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.whistle(true);
    const mine = world.state.score.blue;
    const theirs = world.state.score.red;
    const result = mine > theirs ? `Senja Blues win ${mine}-${theirs}` : mine < theirs ? `Ember Reds win ${theirs}-${mine}` : `Draw ${mine}-${mine}`;
    if (mine > best) { best = mine; saveBest(best); }
    announce(`Full time. ${result}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      renderer.onGoal();
      audio.cheer();
      announce(world.state.lastEventText);
    } else if (events & EVENT_SHOT) {
      audio.kick();
    } else if (events & EVENT_PASS) {
      audio.kick();
    }
    if (events & EVENT_FULLTIME) endGame();
  }

  function controlForFrame() {
    if (demo) return autopilotControl(world);
    // The human always drives the controlled player, with or without the
    // ball: defending is half the game. The world strips pass and shoot when
    // the controlled player is not the carrier, and tackles for it instead.
    return input.takeControl(world.state.controlled);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    // Read the control before handleActions clears the pressed keys.
    const control = screen === SCREEN_PLAY ? controlForFrame() : null;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen idles over the kickoff formation.
    } else if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, control, null);
        handleEvents(events);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.setCrowd(world.state.excitement);
    renderer.draw(world.state, screen, { time, best, aim: null });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Stadium Senja. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
