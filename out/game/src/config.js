// Stadium Senja: every tuning number for the match lives here, so the world,
// the autopilot and the renderer all agree on one pitch.
export const STEP = 1 / 60;
export const CANVAS = { width: 1280, height: 720 };

// The pitch sits inside the stands. Goals stand on the left and right edges.
export const PITCH = {
  x: 88, y: 96, width: 1104, height: 528,
  goalMouth: 150, goalDepth: 26,
  stripeWidth: 92,
};
export const GOAL_LEFT = { x: PITCH.x, y: PITCH.y + PITCH.height / 2 };
export const GOAL_RIGHT = { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };

// A match is one half of two minutes; the clock only runs while the ball is live.
export const MATCH_SECONDS = 120;
export const TEAM_SIZE = 5;
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 7;

export const PHYSICS = {
  playerWalk: 168,
  playerSprint: 246,
  goalkeeperDive: 335,
  sprintDrain: 16,
  staminaRegen: 9,
  tiredBelow: 20,
  tiredSpeed: 0.82,
  ballRollFriction: 1.35,
  ballAirFriction: 0.25,
  ballGravity: 920,
  ballBounce: 0.45,
  passSpeed: 430,
  passSpeedPerMetre: 0.42,
  shootSpeed: 660,
  shootLoftMin: 230,
  shootLoftMax: 380,
  dribbleStick: 0.6,
  tackleRange: 21,
  tackleCooldown: 1.2,
  tackleWin: 0.45,
  interceptChance: 0.55,
  receiveRange: 19,
  interceptRange: 14,
  controlRange: 17,
};

export const TEAMS = {
  blue: { name: 'SENJA BLUES', short: 'SEN', color: '#2f7fe0', dark: '#174a8f', light: '#9cc6f5' },
  red: { name: 'EMBER REDS', short: 'EMB', color: '#e04a3a', dark: '#8f2318', light: '#f5a89c' },
};

// Formation anchors, as fractions of the pitch (x from the team's own goal).
// Roles: 0 goalkeeper, 1-2 defenders, 3-4 forwards.
export const FORMATION = [
  { x: 0.05, y: 0.5 },
  { x: 0.3, y: 0.28 },
  { x: 0.3, y: 0.72 },
  { x: 0.58, y: 0.3 },
  { x: 0.58, y: 0.7 },
];

export const BEST_KEY = 'stadium-senja-best';
