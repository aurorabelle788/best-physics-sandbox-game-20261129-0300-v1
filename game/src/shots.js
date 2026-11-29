// Deterministic screenshot scenes: each one builds a real world from a seed,
// plays the real rules forward a fixed number of steps, and leaves the frame
// exactly where a short game would be. The same seed always gives the same
// frame, so the screenshots are reproducible renders of the game's own code.

import { FIELD, PART_SIZE } from './config.js';
import { createWorld, addGround, placePart, stepWorld } from './world.js';
import { buildChallenge } from './challenges.js';
import { spawnPart } from './parts.js';
import { makeJoint } from './physics.js';

function stepMany(world, steps) {
  for (let i = 0; i < steps; i++) stepWorld(world);
}

/**
 * Stage the named scene into a fresh world and return it, plus the screen
 * to draw over it. Scenes: build, collapse, flight, win.
 */
export function stageShot(name, seed = 1) {
  const world = createWorld(seed);
  world.running = true;

  if (name === 'collapse') {
    addGround(world);
    world.mode = 'tower';
    world.challenge = buildChallenge('tower', world);
    // Launch the wrecking ball as a free projectile: from high on the left
    // it is still on a slack rope when it reaches the tower, so it arrives
    // at full speed and smashes the tall tower's upper half.
    const wrecker = world.bodies.find((b) => b.isWrecker);
    if (wrecker) {
      wrecker.x = 100;
      wrecker.y = 80;
      wrecker.vx = 800;
      wrecker.vy = 0;
    }
    stepMany(world, 65);
    return { world, screen: 'play' };
  }

  if (name === 'flight') {
    addGround(world);
    world.mode = 'rover';
    world.challenge = buildChallenge('rover', world);
    // Bolt two motor wheels onto the starter crate, spaced so they cannot
    // touch each other, then drive it at the ramp.
    const crate = world.bodies.find((b) => b.kind === 'part' && b.shape === 'box');
    placePart(world, 'wheel', 265, FIELD.groundY - PART_SIZE.wheel.r, 0);
    placePart(world, 'wheel', 335, FIELD.groundY - PART_SIZE.wheel.r, 0);
    world.motorDirection = 1;
    if (crate) {
      crate.vx = 320;
      crate.vy = -40;
    }
    // 740 steps: the rover is cresting the ramp, nose up, front wheel on
    // the beacon pad and rear wheel still on the ramp — mid-action, and
    // just before the beacon win (which would cover the frame in a banner).
    stepMany(world, 740);
    return { world, screen: 'play' };
  }

  if (name === 'win') {
    addGround(world);
    world.mode = 'bridge';
    world.challenge = buildChallenge('bridge', world);
    buildDemoBridge(world);
    const cargo = world.challenge.cargo;
    cargo.x = 900;
    cargo.y = FIELD.groundY - 40;
    cargo.vx = 120;
    stepMany(world, 150);
    return { world, screen: 'play' };
  }

  // Default: 'build' — a plank bridge across the pit, cargo rolling over it,
  // a rover waiting on the left bank, the toolbar below.
  addGround(world);
  world.mode = 'bridge';
  world.challenge = buildChallenge('bridge', world);
  buildDemoBridge(world);
  const cargo = world.challenge.cargo;
  cargo.x = 590;
  cargo.y = FIELD.groundY - 48;
  cargo.vx = 180;
  placePart(world, 'crate', 300, FIELD.groundY - 60, 0);
  placePart(world, 'wheel', 265, FIELD.groundY - PART_SIZE.wheel.r, 0);
  placePart(world, 'wheel', 335, FIELD.groundY - PART_SIZE.wheel.r, 0);
  stepMany(world, 70);
  return { world, screen: 'play' };
}

/**
 * The demo bridge: two planks meeting end to end over the pit with a tiny
 * gap between them (so they never interpenetrate and fight the welds),
 * welded to each other at the joint, their ends resting on the support
 * posts. A shallow arch: the joint sits 2 px higher than the ends.
 */
function buildDemoBridge(world) {
  const plankA = spawnPart(world, 'plank', 619, 651, -0.04);
  const plankB = spawnPart(world, 'plank', 741, 651, 0.04);
  world.bodies.push(plankA, plankB);
  world.partsUsed += 2;
  weldAt(world, plankA, plankB, 680, 651);
}

/** Weld two bodies together at one shared world point. The second anchor
 * pair sits 14 px along the direction from a to b, so the weld holds angle
 * as well as position. */
function weldAt(world, a, b, px, py) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const qx = px + (dx / d) * 14;
  const qy = py + (dy / d) * 14;
  const fa = toLocal(a, px, py);
  const fb = toLocal(b, px, py);
  const ga = toLocal(a, qx, qy);
  const gb = toLocal(b, qx, qy);
  world.joints.push(makeJoint('weld', a, b, fa.x, fa.y, fb.x, fb.y, {
    second: { ax: ga.x, ay: ga.y, bx: gb.x, by: gb.y },
  }));
}

function toLocal(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}
