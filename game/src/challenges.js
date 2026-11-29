// The three goals beyond free play. Each challenge builds its own scene
// (platforms, flags, a tower, a ramp), names its win condition, and hands
// out stars for doing it with fewer parts or less time.

import { COLORS, FIELD, PART_SIZE } from './config.js';
import { makeBox, makeCircle } from './physics.js';
import { hangWrecker, spawnPart } from './parts.js';

function flagAt(world, x) {
  const pole = makeBox(x, FIELD.groundY - 56, 6, 112, {
    isStatic: true, kind: 'flag', color: COLORS.flag,
  });
  world.bodies.push(pole);
  return { type: 'flag', x, topY: FIELD.groundY - 112 };
}

/** Bridge the gap: roll the golden cargo across a plank bridge to the flag. */
function buildBridge(world) {
  // Replace the full ground with two banks and a pit floor between them.
  world.bodies = world.bodies.filter((b) => b.kind !== 'ground');
  const leftBank = makeBox(280, FIELD.groundY + 32, 560, 64, { isStatic: true, kind: 'ground', friction: 0.8 });
  const rightBank = makeBox(1020, FIELD.groundY + 32, 520, 64, { isStatic: true, kind: 'ground', friction: 0.8 });
  const pitFloor = makeBox(660, 716, 200, 40, { isStatic: true, kind: 'ground', friction: 0.8 });
  world.bodies.push(leftBank, rightBank, pitFloor);
  // Bolted support posts at the gap's edges: their tops are the bridge's
  // bearings, so a plank end rests on a post instead of sinking into it.
  for (const x of [560, 760]) {
    const anchor = makeBox(x, FIELD.groundY + 18, 24, 64, {
      isStatic: true, kind: 'anchor', color: COLORS.steelDark,
    });
    world.bodies.push(anchor);
  }
  const cargo = spawnPart(world, 'cargo', 200, FIELD.groundY - 40, 0);
  world.bodies.push(cargo);
  const flag = flagAt(world, 1080);
  const challenge = {
    id: 'bridge',
    name: 'Bridge the Gap',
    intro: 'Build a bridge across the pit, then roll the golden cargo to the flag.',
    hint: 'Planks weld to each other — rest their ends on the posts. Drag the cargo to roll it.',
    cargo,
    flag,
    check(w) {
      const c = w.bodies.find((b) => b === challenge.cargo);
      if (!c || c.dead) return null;
      if (c.x > 980 && c.y < FIELD.groundY) {
        const stars = w.partsUsed <= 6 ? 3 : w.partsUsed <= 10 ? 2 : 1;
        return { stars };
      }
      return null;
    },
  };
  return challenge;
}

/** Rover ramp: build a wheeled rover and drive it up the ramp to the beacon. */
function buildRover(world) {
  // The ramp's foot is buried in the ground (no step to climb) and its top
  // ends flush with the beacon pad, so a rover rolls straight onto it.
  const ramp = makeBox(905, 610, 320, 20, {
    angle: -0.42, isStatic: true, kind: 'ground', friction: 0.7,
  });
  const beaconPad = makeBox(1150, 540, 190, 18, { isStatic: true, kind: 'ground', friction: 0.8 });
  world.bodies.push(ramp, beaconPad);
  // A starter crate, waiting for wheels. The player adds two motor wheels.
  const crate = spawnPart(world, 'crate', 300, FIELD.groundY - 60, 0);
  world.bodies.push(crate);
  const beacon = { type: 'beacon', x: 1060, y: 430, w: 180, h: 130 };
  const challenge = {
    id: 'rover',
    name: 'Rover Ramp',
    intro: 'Bolt motor wheels onto the crate, then drive it (A / D) up the ramp to the beacon.',
    hint: 'Place a wheel overlapping the crate to axle it. A drives left, D drives right.',
    beacon,
    check(w) {
      const inZone = w.bodies.some((b) =>
        !b.isStatic && !b.dead && (b.kind === 'wheel' || b.kind === 'part')
        && b.x > beacon.x && b.x < beacon.x + beacon.w
        && b.y > beacon.y && b.y < beacon.y + beacon.h);
      if (!inZone) return null;
      const stars = w.partsUsed <= 4 ? 3 : w.partsUsed <= 7 ? 2 : 1;
      return { stars };
    },
  };
  return challenge;
}

/** Wrecking crew: swing the wrecking ball and knock the crown off its tower. */
function buildTower(world) {
  const ledge = makeBox(640, 430, 280, 18, { isStatic: true, kind: 'ground', friction: 0.7 });
  world.bodies.push(ledge);
  // The crown rests on the single top crate of a tall, narrow tower —
  // a good hit topples it instead of just shoving it along.
  const crown = spawnPart(world, 'cargo', 640, 260, 0);
  world.bodies.push(crown);
  // A crate tower, two wide at the base, one wide at the top.
  const rows = [
    { y: 396, xs: [605, 675] },
    { y: 350, xs: [605, 675] },
    { y: 304, xs: [640] },
  ];
  for (const row of rows) {
    for (const x of row.xs) {
      const crate = spawnPart(world, 'crate', x, row.y, 0);
      world.bodies.push(crate);
    }
  }
  // A wrecking ball already hangs from the crane on a long rope, ready to
  // swing: the arc of a 420 px rope from the hook (330, 96) sweeps through
  // the tower's middle (640, 380).
  hangWrecker(world, 330, 300, 420);
  const challenge = {
    id: 'tower',
    name: 'Wrecking Crew',
    intro: 'Drag the wrecking ball back, let go, and knock the golden crown off the tower.',
    hint: 'Drag the ball with the mouse, release to swing. Hard hits snap welds.',
    crown,
    check(w) {
      const c = w.bodies.find((b) => b === challenge.crown);
      if (!c || c.dead) return null;
      const offLedge = c.y > 450 || c.x < 490 || c.x > 790;
      if (!offLedge) return null;
      const stars = w.winTime < 15 ? 3 : w.winTime < 30 ? 2 : 1;
      return { stars };
    },
  };
  return challenge;
}

/** Build the named challenge into `world` and return its descriptor. */
export function buildChallenge(mode, world) {
  if (mode === 'bridge') return buildBridge(world);
  if (mode === 'rover') return buildRover(world);
  if (mode === 'tower') return buildTower(world);
  return null;
}

/** Starter props for free play: a small pile to knock over, a ball, a plank. */
export function buildSandboxProps(world) {
  const pile = [
    [420, FIELD.groundY - 23, 'crate'],
    [466, FIELD.groundY - 23, 'crate'],
    [443, FIELD.groundY - 69, 'crate'],
    [443, FIELD.groundY - 115, 'ball'],
  ];
  for (const [x, y, kind] of pile) {
    const body = spawnPart(world, kind, x, y, 0);
    if (body) world.bodies.push(body);
  }
  const plank = spawnPart(world, 'plank', 900, FIELD.groundY - 8, 0.12);
  if (plank) world.bodies.push(plank);
  hangWrecker(world, 1050, 300);
}
