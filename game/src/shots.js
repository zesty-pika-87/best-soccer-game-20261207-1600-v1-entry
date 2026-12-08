// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (dribble at goal, pass when pressed, shoot in range, press
// the carrier when defending), so every frame is what a real match looks like
// and the same seed always gives the same frame. The goal scene tries seeds
// until a real goal is scored, then freezes mid-celebration.
import { GOAL_RIGHT, PITCH, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 0;
const PLAY_SECONDS = 32;
const GOAL_LIMIT_SECONDS = 100;
const END_SECONDS = 150;

/** The autopilot's control for the blue side: the same object a human gives. */
export function autopilotControl(world) {
  const state = world.state;
  const carrier = world.ballCarrier();
  const goal = GOAL_RIGHT;
  const move = { x: 0, y: 0 };
  let sprint = false;
  let pass = false;
  let shoot = false;
  let aimX = goal.x;
  let aimY = goal.y;
  if (state.possession === 'blue' && carrier && carrier.team === 'blue') {
    const goalDist = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
    const foes = world.teamOf('red').filter((p) => p.role !== 'gk');
    let nearestFoe = null; let nearestD = Infinity;
    for (const f of foes) {
      const d = Math.hypot(f.x - carrier.x, f.y - carrier.y);
      if (d < nearestD) { nearestD = d; nearestFoe = f; }
    }
    // Shoot only with a lane or from very close: a shot into a crowd is a
    // turnover, not a chance.
    const hasLane = nearestD > 55;
    if ((goalDist < 250 && hasLane) || goalDist < 120) {
      shoot = true;
      move.x = goal.x - carrier.x; move.y = goal.y - carrier.y;
    } else if (nearestFoe && nearestD < 56) {
      // Pressed: sometimes pass, sometimes dribble away from the presser.
      const mate = world.choosePassTarget(carrier, goal.x, goal.y);
      if (mate && Math.random() < 0.55) { pass = true; aimX = mate.x; aimY = mate.y; }
      else { move.x = carrier.x - nearestFoe.x; move.y = carrier.y - nearestFoe.y; sprint = true; }
    } else {
      move.x = goal.x - carrier.x; move.y = (goal.y - carrier.y) * 0.7;
      sprint = goalDist > 300;
    }
  } else if (state.possession === 'red' && carrier) {
    const controlled = state.controlled;
    if (controlled) { move.x = carrier.x - controlled.x; move.y = carrier.y - controlled.y; sprint = true; }
  } else {
    const controlled = state.controlled;
    if (controlled) { move.x = state.ball.x - controlled.x; move.y = state.ball.y - controlled.y; sprint = true; }
  }
  return { move, sprint, pass, shoot, aimX, aimY };
}

function simulate(world, seconds, onGoal) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const before = world.state.score.blue + world.state.score.red;
    const events = world.step(STEP, autopilotControl(world), null);
    const after = world.state.score.blue + world.state.score.red;
    if (after > before && onGoal) onGoal();
    if (world.state.over) break;
  }
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw and a note about what the frame shows.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    simulate(world, PLAY_SECONDS, null);
    // If a goal was just celebrated at the target time, the frame would be a
    // GOAL banner, not open play. Wait the celebration out, then let the
    // kickoff settle for three seconds so the frame shows the ball in play.
    let waited = 0;
    while (world.state.celebrate > 0 && waited < 5) {
      world.step(STEP, autopilotControl(world), null);
      waited += STEP;
    }
    if (waited > 0) simulate(world, 3, null);
    return { screen: SCREEN_PLAY, best: 0, note: `play at ${PLAY_SECONDS}s, ${world.state.score.blue}-${world.state.score.red}` };
  }
  if (name === 'goal') {
    // The player's team scores the goal: the frame is the Senja Blues
    // celebrating, with the crowd reacting. A red goal would read as the
    // player losing.
    for (let seedTry = 0; seedTry < 16; seedTry += 1) {
      world.reset();
      let scored = false;
      const steps = Math.floor(GOAL_LIMIT_SECONDS / STEP);
      for (let i = 0; i < steps; i += 1) {
        const before = world.state.score.blue;
        world.step(STEP, autopilotControl(world), null);
        if (world.state.score.blue > before) { scored = true; break; }
        if (world.state.over) break;
      }
      if (scored) {
        // Let the celebration run a little so the banner and crowd read.
        for (let i = 0; i < Math.floor(0.6 / STEP); i += 1) world.step(STEP, autopilotControl(world), null);
        return { screen: SCREEN_PLAY, best: 0, note: `goal, ${world.state.score.blue}-${world.state.score.red}, seed try ${seedTry}` };
      }
    }
    // No goal in sixteen tries: fall back to a lively play frame.
    world.reset();
    simulate(world, PLAY_SECONDS, null);
    return { screen: SCREEN_PLAY, best: 0, note: 'goal scene fell back to play (no goal in 16 tries)' };
  }
  if (name === 'end') {
    simulate(world, END_SECONDS, null);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0, note: `full time ${world.state.score.blue}-${world.state.score.red}` };
  }
  void START_SECONDS;
  return { screen: SCREEN_TITLE, best: 0, note: 'kickoff, 0-0' };
}
