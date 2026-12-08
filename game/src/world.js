// Stadium Senja: the match itself. One fixed-step simulation: players run, pass,
// shoot, press and tire; the ball rolls, rises and bounces; goals, saves, the
// clock and the crowd's excitement all live here. Nothing here draws or listens.
import { BALL_RADIUS, FORMATION, GOAL_LEFT, GOAL_RIGHT, MATCH_SECONDS, PHYSICS, PITCH, PLAYER_RADIUS, STEP, TEAMS, TEAM_SIZE } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_PASS = 1;
export const EVENT_SHOT = 2;
export const EVENT_GOAL = 4;
export const EVENT_SAVE = 8;
export const EVENT_FULLTIME = 16;
export const EVENT_TACKLE = 32;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const norm = (x, y) => {
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d };
};

function makePlayer(team, role, index) {
  return {
    team, role, index, number: index + 1,
    x: 0, y: 0, vx: 0, vy: 0,
    stamina: 100, sprinting: false, tired: false,
    tackleTimer: 0, kickTimer: 0,
    homeX: 0, homeY: 0,
  };
}

function formationSpot(player, attackingRight) {
  const anchor = FORMATION[player.index];
  const fx = attackingRight ? anchor.x : 1 - anchor.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + anchor.y * PITCH.height,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, trail: [], passInFlight: false, lastTouch: null, lastKicker: null, kickAt: -10, owner: null },
    score: { blue: 0, red: 0 },
    clock: MATCH_SECONDS,
    time: 0,
    possession: null,
    controlled: null,
    celebrate: 0,
    excitement: 0.25,
    over: false,
    winner: null,
    stats: {
      blue: { passes: 0, passesDone: 0, shots: 0, goals: 0 },
      red: { passes: 0, passesDone: 0, shots: 0, goals: 0 },
    },
    possessionTime: { blue: 0, red: 0 },
    goalFlash: 0,
    lastEventText: '',
  };
  for (const team of ['blue', 'red']) {
    for (let i = 0; i < TEAM_SIZE; i += 1) state.players.push(makePlayer(team, i === 0 ? 'gk' : i <= 2 ? 'df' : 'fw', i));
  }

  function teamOf(team) { return state.players.filter((p) => p.team === team); }
  function otherTeam(team) { return team === 'blue' ? 'red' : 'blue'; }
  function attackGoal(team) { return team === 'blue' ? GOAL_RIGHT : GOAL_LEFT; }
  function ownGoal(team) { return team === 'blue' ? GOAL_LEFT : GOAL_RIGHT; }

  function placeForKickoff(kickoffTeam) {
    for (const p of state.players) {
      const attackingRight = p.team === 'blue';
      const spot = formationSpot(p, attackingRight);
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
      p.homeX = spot.x; p.homeY = spot.y;
      p.stamina = 100; p.tackleTimer = 0; p.kickTimer = 0;
    }
    // The kickoff team's forwards start around the centre spot.
    const kickers = teamOf(kickoffTeam).filter((p) => p.role === 'fw');
    const cx = PITCH.x + PITCH.width / 2;
    const cy = PITCH.y + PITCH.height / 2;
    kickers[0].x = cx - 26; kickers[0].y = cy;
    kickers[1].x = cx + 26; kickers[1].y = cy + 12;
    state.ball.x = cx; state.ball.y = cy; state.ball.z = 0;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    state.ball.trail = []; state.ball.passInFlight = false;
    state.ball.interceptTried = new Set();
    state.possession = kickoffTeam;
    state.ball.owner = kickers[0];
    state.controlled = kickers[0];
    state.celebrate = 0;
  }

  function reset() {
    state.score = { blue: 0, red: 0 };
    state.clock = MATCH_SECONDS;
    state.time = 0;
    state.over = false; state.winner = null;
    state.excitement = 0.25; state.goalFlash = 0; state.lastEventText = '';
    state.stats = {
      blue: { passes: 0, passesDone: 0, shots: 0, goals: 0 },
      red: { passes: 0, passesDone: 0, shots: 0, goals: 0 },
    };
    state.possessionTime = { blue: 0, red: 0 };
    placeForKickoff('blue');
  }

  function nearestPlayer(x, y, list) {
    let best = null; let bestD = Infinity;
    for (const p of list) {
      const d = dist(x, y, p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return { player: best, distance: bestD };
  }

  // Who has the ball: the player who last took it, not whoever happens to
  // stand nearest a flying ball. Without this, a teammate near a pass in
  // flight would "carry" it and re-kick it mid-air, so no pass ever arrived.
  function ballCarrier() {
    return state.ball.owner;
  }

  /** Pick the pass target: best mix of direction, forward progress and openness. */
  function choosePassTarget(carrier, aimX, aimY) {
    const mates = teamOf(carrier.team).filter((p) => p !== carrier);
    const aim = norm(aimX - carrier.x, aimY - carrier.y);
    const forward = carrier.team === 'blue' ? 1 : -1;
    let best = null; let bestScore = -Infinity;
    for (const mate of mates) {
      const toMate = norm(mate.x - carrier.x, mate.y - carrier.y);
      const alignment = toMate.x * aim.x + toMate.y * aim.y;
      const d = dist(carrier.x, carrier.y, mate.x, mate.y);
      // Progress toward the opponent goal matters more than nearness: a
      // 26-pixel tap back and forth is not a pass that shapes a move.
      const progress = ((mate.x - carrier.x) * forward) / 300;
      // A mate standing on the carrier's toes is not a target at all.
      const tooClose = d < 90 ? 2.5 : 0;
      const shortPenalty = d < 70 ? 1.2 : 0;
      const foesNear = teamOf(otherTeam(carrier.team)).filter((f) => dist(f.x, f.y, mate.x, mate.y) < 70).length;
      // A defender standing in the corridor turns the pass into an
      // interception, so a blocked lane costs far more than a marked receiver.
      // The corridor is wider than the interception radius: defenders close
      // in while the ball travels.
      const laneBlocked = teamOf(otherTeam(carrier.team)).some((f) => {
        const t = clamp(((f.x - carrier.x) * toMate.x + (f.y - carrier.y) * toMate.y) / Math.max(d, 1), 0, 1);
        const px = carrier.x + toMate.x * t * d; const py = carrier.y + toMate.y * t * d;
        return dist(f.x, f.y, px, py) < 32;
      });
      const score = alignment * 2.2 + progress * 1.6 - d / 500 - foesNear * 0.8 - (laneBlocked ? 1.2 : 0) - shortPenalty - tooClose;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }

  function kickBall(from, tx, ty, speed, loft, kind) {
    const d = norm(tx - from.x, ty - from.y);
    state.ball.vx = d.x * speed;
    state.ball.vy = d.y * speed;
    state.ball.vz = loft;
    state.ball.z = Math.max(state.ball.z, 2);
    state.ball.passInFlight = true;
    state.ball.kickKind = kind;
    // A fresh kick gives every defender one interception attempt, not one
    // per step: a per-step roll would cut out nearly every pass, since the
    // ball spends several steps within reach of the lane.
    state.ball.interceptTried = new Set();
    state.ball.owner = null;
    // The kicker cannot take the ball straight back for a moment, or every
    // pass and shot would be recaptured at the kicker's feet.
    state.ball.lastKicker = from;
    state.ball.kickAt = state.time;
    from.kickTimer = 0.25;
  }

  function tryPass(carrier, aimX, aimY) {
    if (carrier.kickTimer > 0) return EVENT_NONE;
    const target = choosePassTarget(carrier, aimX, aimY);
    if (!target) return EVENT_NONE;
    const d = dist(carrier.x, carrier.y, target.x, target.y);
    const leadX = target.x + target.vx * 0.18;
    const leadY = target.y + target.vy * 0.18;
    kickBall(carrier, leadX, leadY, PHYSICS.passSpeed + d * PHYSICS.passSpeedPerMetre, 0, 'pass');
    state.stats[carrier.team].passes += 1;
    state.lastEventText = 'PASS';
    return EVENT_PASS;
  }

  function tryShoot(carrier) {
    if (carrier.kickTimer > 0) return EVENT_NONE;
    const goal = attackGoal(carrier.team);
    const gk = teamOf(otherTeam(carrier.team))[0];
    // Aim at the far corner from the keeper, with a rising ball. The aim is
    // not perfect: a shot can drift toward the keeper or just wide.
    const cornerY = clamp(goal.y + (gk.y <= goal.y ? 60 : -60) + random.range(-20, 20), goal.y - PITCH.goalMouth / 2 + 12, goal.y + PITCH.goalMouth / 2 - 12);
    kickBall(carrier, goal.x, cornerY, PHYSICS.shootSpeed, random.range(PHYSICS.shootLoftMin, PHYSICS.shootLoftMax), 'shot');
    state.stats[carrier.team].shots += 1;
    state.excitement = Math.min(1, state.excitement + 0.22);
    state.lastEventText = 'SHOT!';
    return EVENT_SHOT;
  }

  function movePlayer(p, tx, ty, sprint, dt, speedOverride) {
    const dx = tx - p.x; const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) { p.vx = 0; p.vy = 0; return; }
    const wantSprint = sprint && p.stamina > 1 && d > 12;
    p.sprinting = wantSprint;
    let speed = wantSprint ? (speedOverride ?? PHYSICS.playerSprint) : PHYSICS.playerWalk;
    if (p.stamina < PHYSICS.tiredBelow) speed *= PHYSICS.tiredSpeed;
    p.tired = p.stamina < PHYSICS.tiredBelow;
    p.vx = (dx / d) * speed; p.vy = (dy / d) * speed;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x + 8, PITCH.x + PITCH.width - 8);
    p.y = clamp(p.y, PITCH.y + 8, PITCH.y + PITCH.height - 8);
    if (wantSprint) p.stamina = Math.max(0, p.stamina - PHYSICS.sprintDrain * dt);
    else p.stamina = Math.min(100, p.stamina + PHYSICS.staminaRegen * dt);
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
    if (p.kickTimer > 0) p.kickTimer -= dt;
  }

  function pressBallCarrier(team) {
    const carrier = ballCarrier();
    if (!carrier) return null;
    const foes = teamOf(team).filter((p) => p.role !== 'gk');
    const { player } = nearestPlayer(carrier.x, carrier.y, foes);
    return player;
  }

  function goalkeeperThink(gk, dt) {
    const ball = state.ball;
    const goal = ownGoal(gk.team);
    const lineX = goal.x + (gk.team === 'blue' ? 14 : -14);
    // Track the ball along the line; dive across when a fast ball is close.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const closing = (gk.team === 'blue' && ball.vx < -260) || (gk.team === 'red' && ball.vx > 260);
    // A keeper needs a beat to react to a fresh shot; that beat is what lets
    // a well-placed shot in. Once reacting, a keeper dives faster than any
    // outfielder runs.
    const freshShot = ball.passInFlight && state.time - ball.kickAt < 0.12 && ballSpeed > 500;
    let targetY = clamp(ball.y, goal.y - PITCH.goalMouth / 2 + 8, goal.y + PITCH.goalMouth / 2 - 8);
    let sprint = false;
    if (closing && Math.abs(ball.x - goal.x) < 260 && ballSpeed > 300 && !freshShot) {
      targetY = ball.y; sprint = true;
    }
    movePlayer(gk, lineX, targetY, sprint, dt, sprint ? PHYSICS.goalkeeperDive : undefined);
  }

  function defenderThink(p, dt) {
    const carrier = ballCarrier();
    // When our own pass is in flight, the nearest mate meets the ball.
    if (state.possession === p.team && state.ball.passInFlight) {
      const mates = teamOf(p.team).filter((m) => m.role !== 'gk');
      const { player } = nearestPlayer(state.ball.x + state.ball.vx * 0.3, state.ball.y + state.ball.vy * 0.3, mates);
      if (player === p) {
        movePlayer(p, state.ball.x + state.ball.vx * 0.3, state.ball.y + state.ball.vy * 0.3, true, dt);
        return;
      }
    }
    const presser = pressBallCarrier(p.team);
    if (state.possession === otherTeam(p.team) && presser === p && carrier) {
      movePlayer(p, carrier.x, carrier.y, true, dt);
      tryTackle(p, carrier);
      return;
    }
    // Hold the line between the ball and our goal, shifted toward the ball.
    const goal = ownGoal(p.team);
    const t = 0.35;
    const tx = p.homeX + (state.ball.x - p.homeX) * t * 0.4;
    const ty = clamp(p.homeY + (state.ball.y - p.homeY) * 0.3, PITCH.y + 20, PITCH.y + PITCH.height - 20);
    void goal;
    movePlayer(p, tx, ty, false, dt);
  }

  function forwardThink(p, dt) {
    const carrier = ballCarrier();
    // When our own pass is in flight, the nearest mate meets the ball.
    if (state.possession === p.team && state.ball.passInFlight) {
      const mates = teamOf(p.team).filter((m) => m.role !== 'gk');
      const { player } = nearestPlayer(state.ball.x + state.ball.vx * 0.3, state.ball.y + state.ball.vy * 0.3, mates);
      if (player === p) {
        movePlayer(p, state.ball.x + state.ball.vx * 0.3, state.ball.y + state.ball.vy * 0.3, true, dt);
        return;
      }
    }
    if (state.possession === p.team) {
      if (carrier === p) return; // The carrier is driven by its controller.
      // Offer a passing lane: drift into space ahead of the ball, toward goal.
      const goal = attackGoal(p.team);
      const ahead = p.team === 'blue' ? 1 : -1;
      const tx = clamp(p.homeX + ahead * 90 + (state.ball.x - p.homeX) * 0.25, PITCH.x + 30, PITCH.x + PITCH.width - 30);
      const ty = clamp(p.homeY + (state.ball.y - p.homeY) * 0.2, PITCH.y + 24, PITCH.y + PITCH.height - 24);
      void goal;
      movePlayer(p, tx, ty, false, dt);
      return;
    }
    if (state.possession === otherTeam(p.team)) {
      // Press from the front when close, else fall back toward our half.
      if (carrier && dist(p.x, p.y, carrier.x, carrier.y) < 170) {
        movePlayer(p, carrier.x, carrier.y, true, dt);
        tryTackle(p, carrier);
      } else {
        movePlayer(p, p.homeX, p.homeY, false, dt);
      }
      return;
    }
    movePlayer(p, p.homeX, p.homeY, false, dt);
  }

  function tryTackle(defender, carrier) {
    if (defender.tackleTimer > 0 || defender.kickTimer > 0) return EVENT_NONE;
    if (dist(defender.x, defender.y, carrier.x, carrier.y) > PHYSICS.tackleRange) return EVENT_NONE;
    defender.tackleTimer = PHYSICS.tackleCooldown;
    const ballSpeed = Math.hypot(state.ball.vx, state.ball.vy);
    const win = random.chance(PHYSICS.tackleWin) && ballSpeed < 420;
    if (!win) return EVENT_NONE;
    // The ball pops loose away from the tackler.
    const away = norm(state.ball.x - defender.x, state.ball.y - defender.y);
    state.ball.vx = away.x * 260 + random.range(-60, 60);
    state.ball.vy = away.y * 260 + random.range(-60, 60);
    state.ball.vz = random.range(40, 120);
    state.ball.owner = null;
    state.possession = null;
    state.ball.passInFlight = false;
    state.lastEventText = 'TACKLE!';
    return EVENT_TACKLE;
  }

  /** The red carrier's own brain: dribble at goal, pass when pressed, shoot in range. */
  function redCarrierThink(carrier) {
    const goal = attackGoal('red');
    const goalDist = dist(carrier.x, carrier.y, goal.x, goal.y);
    const nearestFoe = nearestPlayer(carrier.x, carrier.y, teamOf('blue').filter((p) => p.role !== 'gk'));
    const pressed = nearestFoe.distance < 52;
    if (goalDist < 250) {
      return { move: { x: goal.x - carrier.x, y: goal.y - carrier.y }, sprint: false, pass: false, shoot: true, aimX: goal.x, aimY: goal.y };
    }
    if (pressed) {
      const mate = choosePassTarget(carrier, goal.x, goal.y);
      if (mate && random.chance(0.55)) return { move: { x: 0, y: 0 }, sprint: false, pass: true, shoot: false, aimX: mate.x, aimY: mate.y };
      // Otherwise dribble away from the presser instead of forcing a pass.
      const away = { x: carrier.x - nearestFoe.player.x, y: carrier.y - nearestFoe.player.y };
      return { move: away, sprint: true, pass: false, shoot: false, aimX: goal.x, aimY: goal.y };
    }
    // Not pressed: move the ball up the pitch with a pass when a lane is
    // open, instead of dribbling into the press. A pass whose midpoint is
    // clear of blue shirts rarely gets cut out.
    if (goalDist > 250) {
      const mate = choosePassTarget(carrier, goal.x, goal.y);
      if (mate && mate.x < carrier.x - 40) {
        const midX = (carrier.x + mate.x) / 2; const midY = (carrier.y + mate.y) / 2;
        const laneGuard = nearestPlayer(midX, midY, teamOf('blue').filter((p) => p.role !== 'gk'));
        if (laneGuard.distance > 60) return { move: { x: 0, y: 0 }, sprint: false, pass: true, shoot: false, aimX: mate.x, aimY: mate.y };
      }
    }
    return { move: { x: goal.x - carrier.x, y: (goal.y - carrier.y) * 0.6 }, sprint: goalDist > 200, pass: false, shoot: false, aimX: goal.x, aimY: goal.y };
  }

  function driveCarrier(carrier, control, dt) {
    if (!control) { movePlayer(carrier, carrier.homeX, carrier.homeY, false, dt); return EVENT_NONE; }
    // Only the player who actually has the ball may kick it: without this,
    // a teammate standing near a flying ball would "pass" a ball it never had.
    const hasBall = state.possession === carrier.team && ballCarrier() === carrier;
    const mx = control.move.x; const my = control.move.y;
    const sprint = !!control.sprint;
    if (Math.hypot(mx, my) > 0.1) {
      const d = norm(mx, my);
      const wantSprint = sprint && carrier.stamina > 1;
      carrier.sprinting = wantSprint;
      let speed = wantSprint ? PHYSICS.playerSprint : PHYSICS.playerWalk;
      if (carrier.stamina < PHYSICS.tiredBelow) speed *= PHYSICS.tiredSpeed;
      carrier.tired = carrier.stamina < PHYSICS.tiredBelow;
      carrier.vx = d.x * speed; carrier.vy = d.y * speed;
      carrier.x = clamp(carrier.x + carrier.vx * dt, PITCH.x + 8, PITCH.x + PITCH.width - 8);
      carrier.y = clamp(carrier.y + carrier.vy * dt, PITCH.y + 8, PITCH.y + PITCH.height - 8);
      if (wantSprint) carrier.stamina = Math.max(0, carrier.stamina - PHYSICS.sprintDrain * dt);
      else carrier.stamina = Math.min(100, carrier.stamina + PHYSICS.staminaRegen * dt);
    } else {
      carrier.vx = 0; carrier.vy = 0;
      carrier.sprinting = false;
      carrier.stamina = Math.min(100, carrier.stamina + PHYSICS.staminaRegen * dt);
    }
    if (carrier.tackleTimer > 0) carrier.tackleTimer -= dt;
    if (carrier.kickTimer > 0) carrier.kickTimer -= dt;
    // Defending: the driven player tackles like any defender when it reaches
    // the opposing carrier. Without this the human could chase forever and
    // never win the ball back.
    if (!hasBall) {
      const foe = ballCarrier();
      if (foe && foe.team !== carrier.team) return tryTackle(carrier, foe);
    }
    if (control.pass && hasBall) return tryPass(carrier, control.aimX, control.aimY);
    if (control.shoot && hasBall) return tryShoot(carrier);
    return EVENT_NONE;
  }

  function stepBall(dt) {
    const ball = state.ball;
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 14) ball.trail.shift();
    const friction = ball.z > 4 ? PHYSICS.ballAirFriction : PHYSICS.ballRollFriction;
    const damp = Math.max(0, 1 - friction * dt);
    ball.vx *= damp; ball.vy *= damp;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= PHYSICS.ballGravity * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 70) ball.vz = -ball.vz * PHYSICS.ballBounce;
        else ball.vz = 0;
      }
    }
    // Bounce off the top and bottom touchlines; the goals live on the ends.
    if (ball.y < PITCH.y + BALL_RADIUS) { ball.y = PITCH.y + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH.y + PITCH.height - BALL_RADIUS) { ball.y = PITCH.y + PITCH.height - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * 0.55; }
    // Behind the goal line but outside the mouth: bounce off the back wall.
    // Inside the mouth with the ball over the bar, the net behind the goal
    // takes it after a short flight, so it never leaves the stadium.
    const inMouth = Math.abs(ball.y - (PITCH.y + PITCH.height / 2)) < PITCH.goalMouth / 2;
    if (!inMouth) {
      if (ball.x < PITCH.x + BALL_RADIUS) { ball.x = PITCH.x + BALL_RADIUS; ball.vx = Math.abs(ball.vx) * 0.55; }
      if (ball.x > PITCH.x + PITCH.width - BALL_RADIUS) { ball.x = PITCH.x + PITCH.width - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * 0.55; }
    } else {
      if (ball.x < PITCH.x - 42) { ball.x = PITCH.x - 42; ball.vx = Math.abs(ball.vx) * 0.4; ball.vz = 0; }
      if (ball.x > PITCH.x + PITCH.width + 42) { ball.x = PITCH.x + PITCH.width + 42; ball.vx = -Math.abs(ball.vx) * 0.4; ball.vz = 0; }
    }
  }

  function checkGoal() {
    const ball = state.ball;
    const cy = PITCH.y + PITCH.height / 2;
    // Under the bar (z <= 90) and inside the mouth: a goal. Over the bar the
    // ball sails on and the net behind the goal takes it (see stepBall).
    if (ball.z > 90) return null;
    if (Math.abs(ball.y - cy) > PITCH.goalMouth / 2 - 6) return null;
    if (ball.x <= PITCH.x - 4) return 'red';
    if (ball.x >= PITCH.x + PITCH.width + 4) return 'blue';
    return null;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.stats[team].goals += 1;
    state.lastEventText = team === 'blue' ? 'GOAL! SENJA BLUES!' : 'GOAL! EMBER REDS!';
    placeForKickoff(otherTeam(team));
    // Set after the kickoff reset: placeForKickoff clears the celebration.
    state.celebrate = 2.6;
    state.goalFlash = 1;
    state.excitement = 1;
    return EVENT_GOAL;
  }

  function resolvePossession() {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // A fast ball can only be caught by its intended receiver; a slow ball is anyone's.
    // The player who just kicked it is out for 0.45 s.
    const candidates = state.players.filter((p) => dist(p.x, p.y, ball.x, ball.y) < PHYSICS.controlRange && ball.z < 30
      && !(p === ball.lastKicker && state.time - ball.kickAt < 0.45));
    if (candidates.length === 0) return EVENT_NONE;
    let taker = candidates[0];
    for (const c of candidates) {
      if (dist(c.x, c.y, ball.x, ball.y) < dist(taker.x, taker.y, ball.x, ball.y)) taker = c;
    }
    if (ball.passInFlight && speed > 260 && taker.team !== state.possession && state.possession) {
      // Opponents can only take a fast ball by intercepting it. Not in the
      // first quarter-second after the kick: the ball has just left the foot,
      // and the presser standing on the carrier would cut out every pass
      // otherwise. Each defender gets one attempt per kick, not one per step:
      // a per-step roll would cut out nearly every pass, since the ball
      // spends several steps within reach of the lane.
      if (state.time - ball.kickAt < 0.25) return EVENT_NONE;
      if (ball.interceptTried.has(taker)) return EVENT_NONE;
      ball.interceptTried.add(taker);
      if (random.chance(PHYSICS.interceptChance)) {
        state.possession = taker.team;
        state.ball.owner = taker;
        state.ball.passInFlight = false;
        state.ball.vx *= 0.15; state.ball.vy *= 0.15;
        state.lastEventText = 'INTERCEPTED!';
        return EVENT_TACKLE;
      }
      return EVENT_NONE;
    }
    if (state.possession && taker.team === state.possession && ball.passInFlight && ball.kickKind === 'pass') {
      state.stats[taker.team].passesDone += 1;
    }
    if (state.possession !== taker.team) state.possession = taker.team;
    state.ball.owner = taker;
    state.ball.passInFlight = false;
    state.ball.vx *= 0.25; state.ball.vy *= 0.25;
    return EVENT_NONE;
  }

  function stickBallToCarrier() {
    const carrier = ballCarrier();
    if (!carrier || state.ball.passInFlight) return;
    const speed = Math.hypot(state.ball.vx, state.ball.vy);
    if (speed > 200) return;
    const dir = norm(carrier.vx, carrier.vy);
    const moving = Math.hypot(carrier.vx, carrier.vy) > 20;
    const tx = carrier.x + (moving ? dir.x * 15 : 0);
    const ty = carrier.y + (moving ? dir.y * 15 : 0);
    state.ball.x += (tx - state.ball.x) * PHYSICS.dribbleStick;
    state.ball.y += (ty - state.ball.y) * PHYSICS.dribbleStick;
    state.ball.vx = carrier.vx * 0.9;
    state.ball.vy = carrier.vy * 0.9;
  }

  function updateControlled() {
    if (!state.possession) {
      // Chase the loose ball with the nearest outfielder.
      const { player } = nearestPlayer(state.ball.x, state.ball.y, teamOf('blue').filter((p) => p.role !== 'gk'));
      state.controlled = player;
      return;
    }
    if (state.possession === 'blue') {
      const carrier = ballCarrier();
      if (carrier && carrier.team === 'blue') state.controlled = carrier;
    } else {
      // Defending: control the nearest outfielder to the carrier.
      const carrier = ballCarrier();
      const mates = teamOf('blue').filter((p) => p.role !== 'gk');
      if (carrier) {
        const { player } = nearestPlayer(carrier.x, carrier.y, mates);
        state.controlled = player;
      }
    }
  }

  function step(dt, blueControl, autoRed) {
    let events = EVENT_NONE;
    if (state.over) return events;
    state.time += dt;
    if (state.celebrate > 0) {
      state.celebrate -= dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt * 0.5);
      state.excitement = Math.max(0.3, state.excitement - dt * 0.1);
      stepBall(dt);
      return events;
    }
    state.clock -= dt;
    state.excitement = Math.max(0.15, state.excitement - dt * 0.02);
    if (state.goalFlash > 0) state.goalFlash = Math.max(0, state.goalFlash - dt * 0.4);
    if (state.clock <= 0) {
      state.clock = 0;
      state.over = true;
      state.winner = state.score.blue === state.score.red ? 'draw'
        : state.score.blue > state.score.red ? 'blue' : 'red';
      state.lastEventText = 'FULL TIME';
      return EVENT_FULLTIME;
    }
    if (state.possession) state.possessionTime[state.possession] += dt;

    updateControlled();
    const carrier = ballCarrier();

    // Blue: the human (or autopilot) drives the controlled player; the rest think.
    for (const p of teamOf('blue')) {
      if (p === state.controlled && blueControl) {
        // The controlled player always answers the human: it only kicks when it
        // carries the ball, but it runs wherever it is told, even defending.
        const isCarrier = carrier && carrier === p && carrier.team === 'blue';
        const control = isCarrier ? blueControl : {
          move: blueControl.move, sprint: blueControl.sprint,
          pass: false, shoot: false, aimX: 0, aimY: 0,
        };
        events |= driveCarrier(p, control, dt);
      } else if (p.role === 'gk') {
        goalkeeperThink(p, dt);
      } else if (p.role === 'df') {
        defenderThink(p, dt);
      } else if (p.role === 'fw') {
        forwardThink(p, dt);
      } else {
        movePlayer(p, p.homeX, p.homeY, false, dt);
      }
    }
    // Red: fully automatic, driven by the same think functions.
    for (const p of teamOf('red')) {
      if (p.role === 'gk') goalkeeperThink(p, dt);
      else if (carrier && carrier.team === 'red' && carrier === p) {
        events |= driveCarrier(p, autoRed ? autoRed(state, p) : redCarrierThink(p), dt);
      } else if (p.role === 'df') defenderThink(p, dt);
      else if (p.role === 'fw') forwardThink(p, dt);
      else movePlayer(p, p.homeX, p.homeY, false, dt);
    }

    stepBall(dt);
    const goalTeam = checkGoal();
    if (goalTeam) return scoreGoal(goalTeam) | events;
    events |= resolvePossession();
    stickBallToCarrier();
    return events;
  }

  reset();
  return {
    state, reset, step,
    ballCarrier, choosePassTarget, tryPass, tryShoot,
    teamOf, otherTeam, attackGoal,
  };
}
