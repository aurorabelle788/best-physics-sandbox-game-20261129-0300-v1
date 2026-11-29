// Every tuning number and colour in one place. The playfield is a fixed 1280x800
// logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. The bottom 64 px are the toolbar, the rest is the yard.

export const FIELD = { width: 1280, height: 800, groundY: 672, toolbarH: 64 };
export const PLAY_H = FIELD.height - FIELD.toolbarH; // 736: top of the toolbar
export const STEP = 1 / 60; // fixed simulation step, seconds
export const GRAVITY = 1400; // px per second squared
export const GRID = 20; // placement snap, px
export const MAX_BODIES = 220; // sandbox safety cap on live parts

export const DENSITY = { wood: 0.0022, crate: 0.0018, steel: 0.004, rubber: 0.003, heavy: 0.008, cargo: 0.002 };
export const RESTITUTION = { wood: 0.08, crate: 0.05, steel: 0.45, rubber: 0.3, heavy: 0.1, cargo: 0.35 };
export const FRICTION = { wood: 0.55, crate: 0.5, steel: 0.35, rubber: 0.95, heavy: 0.4, cargo: 0.4 };

/** Plank length, crate size, ball radius, wheel radius, cargo radius, wrecking-ball radius. */
export const PART_SIZE = {
  plank: { w: 120, h: 14 },
  crate: { w: 46, h: 46 },
  ball: { r: 18 },
  wheel: { r: 26 },
  cargo: { r: 20 },
  wrecker: { r: 34 },
};

/** How hard a weld joint can be pulled before it snaps, in impulse per step. */
export const WELD_BREAK = 4200;
/** Rope and spring rest behaviour. */
export const ROPE_SLACK = 4;
export const SPRING_K = 260;
export const SPRING_DAMP = 14;

/** Motor wheel drive: target spin and the torque the motor can apply. */
export const MOTOR_SPEED = 7.5;
export const MOTOR_TORQUE = 26000;

export const COLORS = {
  skyTop: '#2b3a67',
  skyMid: '#7a6a9b',
  skyLow: '#e8905a',
  sun: '#ffd98a',
  hillFar: '#5d5a86',
  hillNear: '#4a4a6e',
  ground: '#6b4a2f',
  groundTop: '#7fae4e',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d9a05b',
  crate: '#c98f4a',
  crateDark: '#9c6a2e',
  steel: '#9aa7b5',
  steelDark: '#6b7683',
  rubber: '#2e2e36',
  rubberHub: '#c8ccd4',
  cargo: '#f2c230',
  cargoDark: '#b98a12',
  wrecker: '#3a3f4a',
  rope: '#d8c49a',
  spring: '#e8e8f0',
  flag: '#ff5a5a',
  beacon: '#57e389',
  toolbar: '#232838',
  toolbarEdge: '#3a415c',
  toolbarText: '#e8eaf2',
  accent: '#ffd166',
  danger: '#ff6b6b',
  good: '#57e389',
};
