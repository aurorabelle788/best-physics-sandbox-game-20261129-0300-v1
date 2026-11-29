// The world: every body, joint and particle, the running clock, and one
// fixed step that advances the physics, the particles and the goals.

import { FIELD, MAX_BODIES, STEP } from './config.js';
import { makeRng } from './random.js';
import { makeBody, makeBox, makeJoint, stepPhysics } from './physics.js';
import { axleWheel, autoWeld, hangWrecker, spawnPart } from './parts.js';
import { buildChallenge } from './challenges.js';

/** A fresh, empty world. */
export function createWorld(seed = 1) {
  return {
    rng: makeRng(seed),
    seed,
    bodies: [],
    joints: [],
    particles: [],
    time: 0,
    steps: 0,
    running: true,
    mode: 'sandbox', // sandbox | bridge | rover | tower
    challenge: null,
    partsUsed: 0,
    won: false,
    winTime: 0,
    stars: 0,
    shake: 0,
    motorDirection: 1,
    muted: false,
    events: [], // { type, x, y, strength } — consumed by audio + particles
    undoStack: [],
  };
}

/** The yard's static ground, walls and skyline anchors. */
export function addGround(world) {
  const ground = makeBox(FIELD.width / 2, FIELD.groundY + 32, FIELD.width, 64, {
    isStatic: true, kind: 'ground', friction: 0.8, restitution: 0.05,
  });
  const leftWall = makeBox(-16, FIELD.height / 2, 32, FIELD.height, { isStatic: true, kind: 'ground' });
  const rightWall = makeBox(FIELD.width + 16, FIELD.height / 2, 32, FIELD.height, { isStatic: true, kind: 'ground' });
  world.bodies.push(ground, leftWall, rightWall);
  return ground;
}

/** Snapshot the placeable bodies for undo (one level per placement). */
export function pushUndo(world) {
  const snapshot = {
    bodies: world.bodies.filter((b) => !b.isStatic).map((b) => ({ ...b })),
    joints: world.joints.map((j) => ({ ...j, a: j.a.id, b: j.b.id })),
    partsUsed: world.partsUsed,
  };
  world.undoStack.push(snapshot);
  if (world.undoStack.length > 40) world.undoStack.shift();
}

export function popUndo(world) {
  const snapshot = world.undoStack.pop();
  if (!snapshot) return false;
  const byId = new Map(snapshot.bodies.map((b) => [b.id, b]));
  world.bodies = world.bodies.filter((b) => b.isStatic);
  for (const b of snapshot.bodies) world.bodies.push({ ...b });
  const live = new Map(world.bodies.map((b) => [b.id, b]));
  world.joints = snapshot.joints
    .map((j) => ({ ...j, a: live.get(j.a), b: live.get(j.b) }))
    .filter((j) => j.a && j.b);
  world.partsUsed = snapshot.partsUsed;
  world.won = false;
  world.stars = 0;
  return true;
}

/** Place a part from the toolbar at (x, y). Returns the body or null. */
export function placePart(world, toolId, x, y, angle = 0) {
  const live = world.bodies.filter((b) => !b.isStatic && !b.dead).length;
  if (live >= MAX_BODIES) return null;
  pushUndo(world);
  if (toolId === 'wrecker') {
    const ball = hangWrecker(world, x, y);
    world.partsUsed += 1;
    return ball;
  }
  const body = spawnPart(world, toolId, x, y, angle);
  if (!body) return null;
  world.bodies.push(body);
  world.partsUsed += 1;
  if (toolId === 'wheel') axleWheel(world, body);
  else autoWeld(world, body);
  return body;
}

/** Remove a body and every joint touching it. */
export function removeBody(world, body) {
  if (!body || body.isStatic) return false;
  pushUndo(world);
  body.dead = true;
  for (const joint of world.joints) {
    if (joint.a === body || joint.b === body) joint.broken = true;
  }
  world.bodies = world.bodies.filter((b) => !b.dead);
  world.joints = world.joints.filter((j) => !j.broken);
  return true;
}

/** Connect two bodies with a rope or a spring between two anchor points. */
export function connectBodies(world, toolId, a, ax, ay, b, bx, by) {
  if (!a || !b || a === b) return null;
  pushUndo(world);
  const rest = Math.hypot(bx - ax, by - ay);
  const fa = toLocal(a, ax, ay);
  const fb = toLocal(b, bx, by);
  const joint = makeJoint(toolId === 'spring' ? 'spring' : 'rope', a, b, fa.x, fa.y, fb.x, fb.y, { rest });
  world.joints.push(joint);
  world.partsUsed += 1;
  return joint;
}

/** World point (px, py) expressed in a body's local frame. */
function toLocal(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/** Burst of dust / sparks / confetti at a point. */
export function burst(world, x, y, kind, count, speed = 160) {
  for (let i = 0; i < count; i++) {
    const angle = world.rng.range(0, Math.PI * 2);
    const v = world.rng.range(speed * 0.3, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - speed * 0.35,
      life: world.rng.range(0.4, 1.1),
      maxLife: 1.1,
      size: world.rng.range(2, 6),
      kind,
      color: kind === 'confetti'
        ? world.rng.pick(['#ffd166', '#57e389', '#ff6b6b', '#6aa8ff', '#c77dff'])
        : kind === 'spark' ? '#ffd98a' : '#c9b18a',
    });
  }
}

/** Advance the world one fixed step. */
export function stepWorld(world) {
  if (!world.running) return;
  world.time += STEP;
  world.steps += 1;
  // Motor direction follows the player's keys.
  for (const joint of world.joints) {
    if (joint.motor) joint.motor.direction = world.motorDirection;
  }
  const impacts = [];
  const snapped = stepPhysics(world.bodies, world.joints, STEP, impacts);
  for (const impact of impacts) {
    world.events.push({ type: 'impact', x: impact.x, y: impact.y, strength: impact.strength });
    if (impact.strength > 0.45) {
      world.shake = Math.max(world.shake, impact.strength * 7);
      burst(world, impact.x, impact.y, 'dust', Math.floor(impact.strength * 8), 120);
    }
  }
  for (const joint of snapped) {
    const mx = (joint.a.x + joint.b.x) / 2;
    const my = (joint.a.y + joint.b.y) / 2;
    world.events.push({ type: 'snap', x: mx, y: my, strength: 0.9 });
    world.shake = Math.max(world.shake, 6);
    burst(world, mx, my, 'spark', 10, 220);
  }
  world.joints = world.joints.filter((j) => !j.broken);
  // Particles: gravity-lite, fade out.
  for (const p of world.particles) {
    p.vy += 500 * STEP;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    p.life -= STEP;
  }
  world.particles = world.particles.filter((p) => p.life > 0 && p.y < FIELD.height);
  world.shake *= 0.86;
  if (world.shake < 0.2) world.shake = 0;
  if (world.challenge && !world.won) {
    const result = world.challenge.check(world);
    if (result) {
      world.won = true;
      world.winTime = world.time;
      world.stars = result.stars;
      world.events.push({ type: 'win', x: FIELD.width / 2, y: 300, strength: 1 });
      for (let i = 0; i < 5; i++) {
        burst(world, world.rng.range(300, 980), world.rng.range(140, 320), 'confetti', 24, 260);
      }
    }
  }
}

/** Start a mode: sandbox or one of the three challenges. */
export function startMode(world, mode, seed = 1) {
  const fresh = createWorld(seed);
  fresh.mode = mode;
  fresh.muted = world.muted;
  addGround(fresh);
  if (mode !== 'sandbox') {
    fresh.challenge = buildChallenge(mode, fresh);
  }
  return fresh;
}
