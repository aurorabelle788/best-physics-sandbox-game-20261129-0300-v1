// Tinker Yard — the game loop. A fixed-step simulation, a canvas that scales
// to the window, and the screenshot scenes behind ?shot=build|collapse|
// flight|win. In shot mode the world is staged, stepped a fixed number of
// times and drawn once, then left still for the camera.

import { FIELD, STEP } from './config.js';
import { createWorld, addGround, startMode, stepWorld } from './world.js';
import { buildSandboxProps } from './challenges.js';
import { attachInput, createUI } from './input.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { playImpact, playSnap, playWin, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? '1') || 1;

let world;
let ui = createUI();

if (shotName) {
  // Screenshot mode: no input, no loop — one staged frame.
  const staged = stageShot(shotName, seed);
  world = staged.world;
  ui.partsUsed = world.partsUsed;
  ui.showIntro = false;
  fitCanvas();
  drawWorld(ctx, world, ui);
  window.__shotReady = true;
} else {
  world = createWorld(seed);
  addGround(world);
  buildSandboxProps(world);
  world.mode = 'sandbox';
  attachInput(canvas, world, ui, (next) => { world = next; });
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepWorld(world);
      accumulator -= STEP;
    }
    drainEvents(world);
    ui.partsUsed = world.partsUsed;
    setMuted(world.muted);
    drawWorld(ctx, world, ui);
    announceStatus(world);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Drain the world's event queue into sounds. */
function drainEvents(world) {
  for (const event of world.events) {
    if (event.type === 'impact') playImpact(event.strength);
    else if (event.type === 'snap') playSnap();
    else if (event.type === 'win') playWin();
  }
  world.events.length = 0;
}

/** Keep the 1280x800 field filling the window without stretching it. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}

/** One-line status for screen readers, updated when the game state changes. */
let lastStatus = '';
function announceStatus(world) {
  const text = world.won
    ? `${world.challenge.name} complete, ${world.stars} stars.`
    : world.challenge
      ? `${world.challenge.name}: ${world.challenge.intro}`
      : 'Tinker Yard sandbox: build with planks, crates, balls, wheels, ropes and springs.';
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
}
