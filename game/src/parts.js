// The buildable parts: what each one is, what it costs to place (nothing —
// this is a sandbox), and how it enters the world. Planks and crates weld
// themselves to whatever they overlap when placed, so structures hold
// together the way a player expects a nailed-together build to.

import { COLORS, DENSITY, FRICTION, PART_SIZE, RESTITUTION } from './config.js';
import { makeBody, makeCircle, makeBox, makeJoint } from './physics.js';

export const TOOLS = [
  { id: 'plank', name: 'Plank', short: 'Plank', key: '1', hint: 'Beam — welds to what it touches' },
  { id: 'crate', name: 'Crate', short: 'Crate', key: '2', hint: 'Heavy box — welds to what it touches' },
  { id: 'ball', name: 'Ball', short: 'Ball', key: '3', hint: 'Steel ball — bouncy, rolls' },
  { id: 'wheel', name: 'Motor wheel', short: 'Wheel', key: '4', hint: 'Driven wheel — axles to a body, A/D steer' },
  { id: 'cargo', name: 'Cargo', short: 'Cargo', key: '5', hint: 'Golden cargo — deliver it to the flag' },
  { id: 'rope', name: 'Rope', short: 'Rope', key: '6', hint: 'Drag from one body to another' },
  { id: 'spring', name: 'Spring', short: 'Spring', key: '7', hint: 'Drag from one body to another' },
  { id: 'wrecker', name: 'Wrecking ball', short: 'Wrecker', key: '8', hint: 'Heavy ball on a rope from the crane' },
  { id: 'erase', name: 'Erase', short: 'Erase', key: '9', hint: 'Click a part to remove it' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

/** Spawn a part body at (x, y) with the given angle, already in world units. */
export function spawnPart(world, toolId, x, y, angle = 0) {
  const size = PART_SIZE;
  switch (toolId) {
    case 'plank':
      return makeBox(x, y, size.plank.w, size.plank.h, {
        angle, density: DENSITY.wood, friction: FRICTION.wood,
        restitution: RESTITUTION.wood, material: 'wood', color: COLORS.wood, kind: 'part',
      });
    case 'crate':
      return makeBox(x, y, size.crate.w, size.crate.h, {
        angle, density: DENSITY.crate, friction: FRICTION.crate,
        restitution: RESTITUTION.crate, material: 'crate', color: COLORS.crate, kind: 'part',
      });
    case 'ball':
      return makeCircle(x, y, size.ball.r, {
        density: DENSITY.steel, friction: FRICTION.steel,
        restitution: RESTITUTION.steel, material: 'steel', color: COLORS.steel, kind: 'part',
      });
    case 'cargo':
      return makeCircle(x, y, size.cargo.r, {
        density: DENSITY.cargo, friction: FRICTION.cargo,
        restitution: RESTITUTION.cargo, material: 'cargo', color: COLORS.cargo, kind: 'cargo',
      });
    case 'wheel': {
      const wheel = makeCircle(x, y, size.wheel.r, {
        density: DENSITY.rubber, friction: FRICTION.rubber,
        restitution: RESTITUTION.rubber, material: 'rubber', color: COLORS.rubber, kind: 'wheel',
      });
      wheel.isWheel = true;
      return wheel;
    }
    case 'wrecker': {
      const ball = makeCircle(x, y, size.wrecker.r, {
        density: DENSITY.heavy, friction: FRICTION.heavy,
        restitution: RESTITUTION.heavy, material: 'heavy', color: COLORS.wrecker, kind: 'wreck',
      });
      ball.isWrecker = true;
      return ball;
    }
    default:
      return null;
  }
}

/** Do two bodies overlap (expanded by `pad` px)? Used for auto-welding. */
function bodiesOverlap(a, b, pad) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const ra = a.shape === 'circle' ? a.r : Math.hypot(a.hw, a.hh);
  const rb = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
  return dx < ra + rb + pad && dy < ra + rb + pad;
}

/**
 * Weld a freshly placed plank or crate to the bodies it overlaps. Welds only
 * to other parts and to anchors — never to the ground, so a plank lying on
 * the dirt can still be picked up. Returns the joints created.
 */
export function autoWeld(world, fresh) {
  const joints = [];
  if (fresh.kind !== 'part') return joints;
  if (fresh.shape !== 'box') return joints;
  for (const other of world.bodies) {
    if (other === fresh || other.dead || other.isStatic && other.kind !== 'anchor') continue;
    if (other.kind !== 'part' && other.kind !== 'anchor') continue;
    if (!bodiesOverlap(fresh, other, 6)) continue;
    // Weld at the midpoint between the two centres, in each body's own frame.
    // The second anchor pair sits 14 px along the direction between the
    // bodies, so the weld holds angle as well as position.
    const px = (fresh.x + other.x) / 2;
    const py = (fresh.y + other.y) / 2;
    const dx = other.x - fresh.x;
    const dy = other.y - fresh.y;
    const d = Math.hypot(dx, dy) || 1;
    const qx = px + (dx / d) * 14;
    const qy = py + (dy / d) * 14;
    const fa = toLocal(fresh, px, py);
    const oa = toLocal(other, px, py);
    const ga = toLocal(fresh, qx, qy);
    const gb = toLocal(other, qx, qy);
    const joint = makeJoint('weld', fresh, other, fa.x, fa.y, oa.x, oa.y, {
      second: { ax: ga.x, ay: ga.y, bx: gb.x, by: gb.y },
    });
    world.joints.push(joint);
    joints.push(joint);
    if (joints.length >= 2) break;
  }
  return joints;
}

/** World point (px, py) expressed in a body's local frame. */
function toLocal(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/**
 * Hang a wrecking ball from the crane hook above (x, y): the ball plus a
 * rope joint to a fixed point, so it swings like a pendulum. `rest` is the
 * rope length; a long rope lets the ball sweep a wide arc into a tower.
 */
export function hangWrecker(world, x, y, rest = null) {
  const hookY = 96;
  const ball = spawnPart(world, 'wrecker', x, y, 0);
  world.bodies.push(ball);
  const hook = makeBody('circle', x, hookY, { r: 4, isStatic: true, kind: 'anchor' });
  hook.invisible = true;
  world.bodies.push(hook);
  const ropeLength = rest ?? Math.hypot(x - hook.x, y - hook.y);
  const rope = makeJoint('rope', hook, ball, 0, 0, 0, 0, { rest: ropeLength });
  world.joints.push(rope);
  return ball;
}

/** Attach a motor wheel to the nearest body under it, if there is one. */
export function axleWheel(world, wheel) {
  let best = null;
  let bestD = Infinity;
  for (const other of world.bodies) {
    if (other === wheel || other.dead || other.isStatic) continue;
    if (other.kind !== 'part' && other.kind !== 'cargo') continue;
    const d = Math.hypot(other.x - wheel.x, other.y - wheel.y);
    if (d < bestD) { bestD = d; best = other; }
  }
  if (!best || bestD > 90) return null;
  // The axle point is the wheel's centre, in the body's own frame.
  const axle = toLocal(best, wheel.x, wheel.y);
  const joint = makeJoint('axle', best, wheel,
    axle.x, axle.y, 0, 0,
    { motor: { direction: 1 } });
  world.joints.push(joint);
  return joint;
}
