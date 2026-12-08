// Stadium Senja: everything the eye sees. A striped pitch with marked areas,
// four stands full of crowd dots that bounce when the game excites them,
// readable kits, a ball with a shadow and a trail, a TV-style scoreboard with
// a clock, stamina and possession readouts, and goal and full-time banners.
import { BALL_RADIUS, CANVAS, GOAL_LEFT, GOAL_RIGHT, MATCH_SECONDS, PHYSICS, PITCH, PLAYER_RADIUS, TEAMS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const CROWD_COLORS = ['#d8d3c8', '#c9c2b2', '#e8e2d4', '#b9b2a2', '#2f7fe0', '#e04a3a', '#f2c14e', '#7ec8e3'];

function mmss(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  canvas.width = CANVAS.width;
  canvas.height = CANVAS.height;
  const ctx = canvas.getContext('2d');
  const rng = createRandom(20261207);
  const crowd = [];
  // Four stands around the pitch; each dot keeps its seat and its own phase.
  for (let i = 0; i < 520; i += 1) {
    const side = i % 4;
    let x; let y;
    if (side === 0) { x = rng.range(6, CANVAS.width - 6); y = rng.range(10, PITCH.y - 14); }
    else if (side === 1) { x = rng.range(6, CANVAS.width - 6); y = rng.range(PITCH.y + PITCH.height + 14, CANVAS.height - 10); }
    else if (side === 2) { x = rng.range(6, PITCH.x - 14); y = rng.range(10, CANVAS.height - 10); }
    else { x = rng.range(PITCH.x + PITCH.width + 14, CANVAS.width - 6); y = rng.range(10, CANVAS.height - 10); }
    crowd.push({ x, y, color: rng.pick(CROWD_COLORS), phase: rng.range(0, Math.PI * 2), size: rng.range(2.4, 4.2) });
  }
  const confetti = [];

  function spawnConfetti() {
    for (let i = 0; i < 140; i += 1) {
      confetti.push({
        x: rng.range(200, 1080), y: rng.range(80, 240),
        vx: rng.range(-90, 90), vy: rng.range(40, 160),
        color: rng.pick(['#f2c14e', '#2f7fe0', '#e04a3a', '#ffffff', '#7ee081']),
        size: rng.range(3, 7), rot: rng.range(0, Math.PI), spin: rng.range(-6, 6),
        life: rng.range(1.2, 2.4),
      });
    }
  }

  function drawCrowd(time, excitement) {
    const wave = Math.sin(time * 1.6) * 0.5 + 0.5;
    for (const dot of crowd) {
      const bounce = excitement * (3 + 5 * wave) * Math.max(0, Math.sin(time * 9 + dot.phase));
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    ctx.fillStyle = '#1d5c2e';
    ctx.fillRect(PITCH.x - 6, PITCH.y - 6, PITCH.width + 12, PITCH.height + 12);
    for (let i = 0; i < PITCH.width / PITCH.stripeWidth; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#2a7a3c' : '#247035';
      ctx.fillRect(PITCH.x + i * PITCH.stripeWidth, PITCH.y, PITCH.stripeWidth, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + 96, 150, PITCH.height - 192);
      ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.y + 186, 62, PITCH.height - 372);
      ctx.beginPath();
      ctx.arc(x0 + dir * 150, PITCH.y + PITCH.height / 2, 62, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI], [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
    drawGoal(GOAL_LEFT, -1);
    drawGoal(GOAL_RIGHT, 1);
  }

  function drawGoal(goal, dir) {
    const top = goal.y - PITCH.goalMouth / 2;
    const gx = goal.x + dir * PITCH.goalDepth;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(goal.x + dir * (PITCH.goalDepth * i) / 5, top);
      ctx.lineTo(goal.x + dir * (PITCH.goalDepth * i) / 5, top + PITCH.goalMouth);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(goal.x, top + (PITCH.goalMouth * i) / 8);
      ctx.lineTo(gx, top + (PITCH.goalMouth * i) / 8);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(goal.x, top);
    ctx.lineTo(gx, top);
    ctx.lineTo(gx, top + PITCH.goalMouth);
    ctx.lineTo(goal.x, top + PITCH.goalMouth);
    ctx.stroke();
  }

  function drawPlayer(p, controlled, time) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS - 2, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p === controlled) {
      ctx.strokeStyle = '#ffd94a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
      // A small arrow above the controlled player.
      const bob = Math.sin(time * 5) * 3;
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 16 + bob);
      ctx.lineTo(p.x - 7, p.y - PLAYER_RADIUS - 26 + bob);
      ctx.lineTo(p.x + 7, p.y - PLAYER_RADIUS - 26 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = team.color;
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Kit stripe and number.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x - PLAYER_RADIUS + 3, p.y - 3);
    ctx.lineTo(p.x + PLAYER_RADIUS - 3, p.y - 3);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 4);
    if (p.tired) {
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('TIRED', p.x, p.y + PLAYER_RADIUS + 12);
    }
    if (p.sprinting) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y + 6);
      ctx.lineTo(p.x - 18, p.y + 10);
      ctx.moveTo(p.x + 10, p.y + 6);
      ctx.lineTo(p.x + 18, p.y + 10);
      ctx.stroke();
    }
  }

  function drawBall(ball) {
    // Trail: where the ball has just been, so speed reads at a glance.
    for (let i = 0; i < ball.trail.length; i += 1) {
      const t = ball.trail[i];
      const alpha = (i / ball.trail.length) * 0.22;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z, BALL_RADIUS * (0.4 + 0.6 * (i / ball.trail.length)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, BALL_RADIUS + 1, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - ball.z, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - ball.z - 2, 2.2, 0, Math.PI * 2);
    ctx.arc(ball.x + 3, ball.y - ball.z + 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 460; const h = 56;
    const x = (CANVAS.width - w) / 2; const y = 12;
    ctx.fillStyle = 'rgba(8,12,20,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.blue.light;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(TEAMS.blue.name, x + 96, y + 20);
    ctx.fillStyle = TEAMS.red.light;
    ctx.fillText(TEAMS.red.name, x + w - 96, y + 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${state.score.blue} — ${state.score.red}`, x + w / 2, y + 22);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(state.over ? 'FULL TIME' : mmss(state.clock), x + w / 2, y + 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '12px sans-serif';
    ctx.fillText(`STADIUM SENJA  •  ${state.over ? 'FULL TIME' : 'LIVE'}`, x + w / 2, y + h + 14);
  }

  function drawStaminaBar(state) {
    const p = state.controlled;
    if (!p) return;
    const w = 220; const h = 12;
    const x = 24; const y = CANVAS.height - 44;
    ctx.fillStyle = 'rgba(8,12,20,0.8)';
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 20, w + 16, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`YOU  •  #${p.number}  •  STAMINA`, x, y - 10);
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = p.stamina < PHYSICS.tiredBelow ? '#ff9a3d' : '#57d977';
    ctx.fillRect(x, y, w * (p.stamina / 100), h);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px sans-serif';
    ctx.fillText(p.sprinting ? 'SPRINTING' : p.tired ? 'TIRED — rest to recover' : 'READY', x, y + 22);
  }

  function drawPossession(state) {
    const total = state.possessionTime.blue + state.possessionTime.red;
    const pct = total > 1 ? Math.round((state.possessionTime.blue / total) * 100) : 50;
    const x = CANVAS.width - 244; const y = CANVAS.height - 44;
    ctx.fillStyle = 'rgba(8,12,20,0.8)';
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 20, 228, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('POSSESSION', x, y - 10);
    ctx.fillStyle = TEAMS.red.color;
    ctx.fillRect(x, y, 212, 12);
    ctx.fillStyle = TEAMS.blue.color;
    ctx.fillRect(x, y, 212 * (pct / 100), 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.strokeRect(x, y, 212, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px sans-serif';
    ctx.fillText(`SEN ${pct}%  •  ${100 - pct}% EMB`, x, y + 22);
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / Arrows — move    •    X — pass    •    C — shoot    •    Shift — sprint    •    Click — pass to that spot    •    P — pause', CANVAS.width / 2, CANVAS.height - 14);
  }

  function drawAimLine(state, aim) {
    const carrier = state.controlled;
    if (!carrier || !aim || state.possession !== 'blue') return;
    ctx.strokeStyle = 'rgba(255,217,74,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(carrier.x, carrier.y);
    ctx.lineTo(aim.x, aim.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,217,74,0.9)';
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoalBanner(state, time) {
    const pulse = 1 + Math.sin(time * 6) * 0.04;
    ctx.save();
    ctx.translate(CANVAS.width / 2, 300);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(8,12,20,0.82)';
    ctx.beginPath();
    ctx.roundRect(-260, -58, 520, 116, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -6);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(state.lastEventText, 0, 34);
    ctx.restore();
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.life -= 1 / 60;
      if (c.life <= 0) { confetti.splice(i, 1); continue; }
      c.x += c.vx / 60; c.y += c.vy / 60; c.vy += 60 / 60; c.rot += c.spin / 60;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      ctx.restore();
    }
  }

  function drawTitle(state, best, time) {
    ctx.fillStyle = 'rgba(6,10,18,0.62)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('MAKE.FUN  •  BEST SOCCER GAME', CANVAS.width / 2, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('STADIUM SENJA', CANVAS.width / 2, 248);
    ctx.fillStyle = '#cfe3ff';
    ctx.font = '22px sans-serif';
    ctx.fillText('Dusk Derby — Senja Blues vs Ember Reds  •  2-minute match, 5-a-side', CANVAS.width / 2, 306);
    ctx.fillStyle = '#ffffff';
    ctx.font = '17px sans-serif';
    ctx.fillText('Pass to shape the move. Press to win it back. Shoot with lift. Sprint costs stamina.', CANVAS.width / 2, 348);
    ctx.fillText('WASD / Arrows move  •  X pass  •  C shoot  •  Shift sprint  •  Click pass to a spot', CANVAS.width / 2, 378);
    const blink = Math.sin(time * 3.3) > 0 ? 1 : 0.25;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', CANVAS.width / 2, 446);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '15px sans-serif';
      ctx.fillText(`Best result so far: ${best}`, CANVAS.width / 2, 492);
    }
  }

  function drawFullTime(state, time) {
    ctx.fillStyle = 'rgba(6,10,18,0.66)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = state.winner === 'draw' ? 'DRAW!' : state.winner === 'blue' ? 'SENJA BLUES WIN!' : 'EMBER REDS WIN!';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText('FULL TIME', CANVAS.width / 2, 208);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(title, CANVAS.width / 2, 272);
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText(`${state.score.blue} — ${state.score.red}`, CANVAS.width / 2, 348);
    const total = state.possessionTime.blue + state.possessionTime.red;
    const pct = total > 1 ? Math.round((state.possessionTime.blue / total) * 100) : 50;
    const passPct = (s) => (s.passes > 0 ? Math.round((s.passesDone / s.passes) * 100) : 0);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#dfe9ff';
    ctx.fillText(`Shots   SEN ${state.stats.blue.shots}  •  ${state.stats.red.shots} EMB`, CANVAS.width / 2, 420);
    ctx.fillText(`Passes completed   SEN ${state.stats.blue.passesDone}/${state.stats.blue.passes} (${passPct(state.stats.blue)}%)  •  ${state.stats.red.passesDone}/${state.stats.red.passes} (${passPct(state.stats.red)}%) EMB`, CANVAS.width / 2, 452);
    ctx.fillText(`Possession   SEN ${pct}%  •  ${100 - pct}% EMB`, CANVAS.width / 2, 484);
    const blink = Math.sin(time * 3.3) > 0 ? 1 : 0.25;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('PRESS ENTER TO PLAY AGAIN', CANVAS.width / 2, 548);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,10,18,0.6)';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', CANVAS.width / 2, CANVAS.height / 2 - 12);
    ctx.font = '18px sans-serif';
    ctx.fillText('Press P or Enter to resume', CANVAS.width / 2, CANVAS.height / 2 + 34);
  }

  function draw(state, screen, extras) {
    const time = (extras && extras.time) || 0;
    ctx.fillStyle = '#101623';
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    drawCrowd(time, state.excitement);
    drawPitch();
    // Players far from the viewer first: goalkeepers, then the rest by y.
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of ordered) drawPlayer(p, state.controlled, time);
    drawBall(state.ball);
    if (screen === SCREEN_PLAY && extras && extras.aim) drawAimLine(state, extras.aim);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawStaminaBar(state);
      drawPossession(state);
      drawHints();
    }
    if (state.celebrate > 0) drawGoalBanner(state, time);
    if (screen === SCREEN_TITLE) drawTitle(state, (extras && extras.best) || 0, time);
    if (screen === SCREEN_OVER) drawFullTime(state, time);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return {
    draw,
    onGoal() { spawnConfetti(); },
    notePass() { /* pass lines are drawn from the ball trail */ },
  };
}
