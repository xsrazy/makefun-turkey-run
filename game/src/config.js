// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The turkey runs left to right across a farm at dusk while the farmer chases from behind.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  width: 66,
  height: 58,
  startX: 300,
  speed: 560,
  jumpVelocity: 950,
  gravity: 2100,
  invulnerable: 1.6,
  dashTime: 0.4,
  dashCooldown: 5,
  dashBoost: 1.7,
};

export const LIVES = 3;

/** The farmer's gap behind the turkey, in pixels: a hit closes it, corn opens it. */
export const FARMER = {
  gapStart: 170,
  gapMax: 200,
  gapHit: 55,
  gapCorn: 5,
  gapFeather: 30,
  gapRegen: 8,
  width: 62,
  height: 96,
};

export const WORLD = {
  speedStart: 265,
  speedPerLevel: 20,
  speedMax: 470,
  /** Pixels of scroll per metre of distance. */
  pxPerMetre: 24,
  /** Reach this distance to escape the farm for good. */
  escapeMetres: 1200,
};

export const OBSTACLE = {
  interval: 1.25,
  intervalScale: 0.94,
  minInterval: 0.5,
  dodgePoints: 2,
};

export const KNIFE = {
  interval: 2.8,
  intervalScale: 0.95,
  minInterval: 1.2,
  fallSpeed: 520,
  fallSpeedPerLevel: 26,
  width: 26,
  height: 74,
  /** Seconds a knife stays stuck in the ground after landing. */
  stuckTime: 0.6,
};

export const CORN = {
  size: 26,
  interval: 1.1,
  intervalJitter: 0.7,
  points: 10,
};

export const FEATHER = {
  interval: 24,
  invincibleSeconds: 4,
};

export const PUMPKIN = {
  interval: 34,
};

/** Seconds of play per level, and the last level: speeds and spawn rates stop growing there. */
export const LEVEL = { seconds: 18, max: 10 };

/** How many falling things and particles can exist at once; pools are allocated once, at boot. */
export const POOL_SIZE = 72;
export const PARTICLE_POOL = 160;

export const PALETTE = {
  backdrop: '#1c130c',
  skyTop: '#f79b3d',
  skyMid: '#f8c06a',
  skyBot: '#fdeec8',
  sun: '#fff3b0',
  cloud: '#fff6e0',
  hillFar: '#d9b380',
  hillNear: '#b98d54',
  barn: '#a63a2e',
  barnRoof: '#7c2a20',
  fence: '#7a5230',
  fenceDark: '#5d3d22',
  dirt: '#9c6b3f',
  dirtDark: '#7d5230',
  grass: '#6f8f3a',
  grassDark: '#55702c',
  turkey: '#8a5a2b',
  turkeyDark: '#6b4423',
  tail: ['#c96f2e', '#e8a33c', '#b23a2e', '#7a4a26', '#d2691e'],
  head: '#e8e0d0',
  wattle: '#d9382b',
  beak: '#f2a541',
  leg: '#e8862e',
  farmerShirt: '#c0392b',
  farmerOveralls: '#3a5a8c',
  farmerHat: '#e8c85a',
  farmerSkin: '#e8b88a',
  knife: '#dfe3e8',
  knifeEdge: '#aab2bd',
  handle: '#6b4423',
  corn: '#f7d54d',
  husk: '#5d8a3c',
  oven: '#2e2a28',
  ovenGlow: '#ff7a1a',
  pumpkin: '#e8862e',
  feather: '#ffd94d',
  panel: '#2b1d12',
  panelEdge: '#ffb347',
  text: '#fff3d6',
  muted: '#d9b98a',
  heart: '#e5534b',
  heartEmpty: '#5d4632',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
