// Hand-rolled 2D rigid-body physics: circles and oriented boxes, gravity,
// sequential-impulse contacts with friction and restitution, and joints
// (rope, spring, weld, motor axle). No library, no network, deterministic:
// the same bodies and the same steps always give the same world.

import { GRAVITY, MOTOR_SPEED, MOTOR_TORQUE, ROPE_SLACK, SPRING_DAMP, SPRING_K, WELD_BREAK } from './config.js';

let nextBodyId = 1;
let nextJointId = 1;

/** A rigid body. Static bodies have invMass 0 and never move. */
export function makeBody(shape, x, y, opts = {}) {
  const density = opts.density ?? 0.002;
  const body = {
    id: nextBodyId++,
    shape, // 'circle' | 'box'
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    av: opts.av ?? 0,
    r: shape === 'circle' ? opts.r : 0,
    hw: shape === 'box' ? opts.w / 2 : 0,
    hh: shape === 'box' ? opts.h / 2 : 0,
    friction: opts.friction ?? 0.5,
    restitution: opts.restitution ?? 0.2,
    material: opts.material ?? 'wood',
    color: opts.color ?? '#b07a3e',
    label: opts.label ?? '',
    kind: opts.kind ?? 'part', // part | ground | anchor | flag | zone | wreck
    isStatic: !!opts.isStatic,
    dead: false,
    // Scratch, reused by the solver so a step allocates nothing.
    sleep: 0,
  };
  if (body.isStatic) {
    body.invMass = 0;
    body.invI = 0;
  } else if (shape === 'circle') {
    const mass = Math.PI * body.r * body.r * density;
    body.invMass = 1 / mass;
    body.invI = 1 / (0.5 * mass * body.r * body.r);
  } else {
    const mass = 4 * body.hw * body.hh * density;
    body.invMass = 1 / mass;
    body.invI = 1 / ((mass / 12) * (4 * body.hw * body.hw + 4 * body.hh * body.hh));
  }
  return body;
}

export function makeCircle(x, y, r, opts) { return makeBody('circle', x, y, { ...opts, r }); }
export function makeBox(x, y, w, h, opts) { return makeBody('box', x, y, { ...opts, w, h }); }

/** A joint between two bodies. Local anchors are in each body's own frame. */
export function makeJoint(type, a, b, ax, ay, bx, by, opts = {}) {
  const second = opts.second ?? null;
  return {
    id: nextJointId++,
    type, // 'rope' | 'spring' | 'weld' | 'axle'
    a, b,
    ax, ay, bx, by,
    // A weld's second anchor pair: two fixed local points make the joint
    // rigid (position and angle); without it a weld can only hold position.
    ax2: second ? second.ax : ax,
    ay2: second ? second.ay : ay,
    bx2: second ? second.bx : bx,
    by2: second ? second.by : by,
    rest: opts.rest ?? 0,
    maxForce: opts.maxForce ?? (type === 'weld' ? WELD_BREAK : Infinity),
    motor: opts.motor ?? null, // { direction: 1 | -1 } for a driven axle
    broken: false,
    peak: 0, // largest impulse this step, for breakable welds
  };
}

/** World-space position of a body's local anchor point. */
function anchorPoint(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** Apply a linear + angular impulse at a world point. */
function applyImpulse(body, px, py, ix, iy) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invI * (rx * iy - ry * ix);
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * Solve one point-to-point constraint (the two anchor points must coincide)
 * with a 2x2 effective-mass solve. `bias` pulls the points together over
 * the step; returns the impulse magnitude applied, for break tracking.
 */
function solvePointPair(a, pa, b, pb, biasX, biasY) {
  const rxA = pa.x - a.x;
  const ryA = pa.y - a.y;
  const rxB = pb.x - b.x;
  const ryB = pb.y - b.y;
  const invM = a.invMass + b.invMass;
  const k11 = invM + a.invI * ryA * ryA + b.invI * ryB * ryB;
  const k12 = -a.invI * rxA * ryA - b.invI * rxB * ryB;
  const k22 = invM + a.invI * rxA * rxA + b.invI * rxB * rxB;
  // Relative velocity of the two anchor points.
  const rvx = (b.vx - b.av * ryB) - (a.vx - a.av * ryA);
  const rvy = (b.vy + b.av * rxB) - (a.vy + a.av * rxA);
  const bx = rvx + biasX;
  const by = rvy + biasY;
  const det = k11 * k22 - k12 * k12;
  if (Math.abs(det) < 1e-9) return 0;
  // Solve K λ = rv + bias: the impulse that drives the anchors' relative
  // velocity to -bias, pulling the points together. (The sign matters: the
  // impulse on a is +λ and on b is -λ, so λ must be +K⁻¹(rv + bias).)
  const lx = (k22 * bx - k12 * by) / det;
  const ly = (-k12 * bx + k11 * by) / det;
  applyImpulse(a, pa.x, pa.y, lx, ly);
  applyImpulse(b, pb.x, pb.y, -lx, -ly);
  return Math.hypot(lx, ly);
}

/** Solve one joint for a single solver pass. Returns impulse applied. */
function solveJoint(joint, dt) {
  const { a, b } = joint;
  if (a.dead || b.dead || joint.broken) return 0;
  const pa = anchorPoint(a, joint.ax, joint.ay);
  const pb = anchorPoint(b, joint.bx, joint.by);
  if (joint.type === 'spring') {
    // A spring pushes and pulls along its axis, with damping: force based,
    // applied as a velocity change so the solver stays stable.
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;
    const rvx = (b.vx - b.av * (pb.y - b.y)) - (a.vx - a.av * (pa.y - a.y));
    const rvy = (b.vy + b.av * (pb.x - b.x)) - (a.vy + a.av * (pa.x - a.x));
    const stretch = dist - joint.rest;
    const force = -SPRING_K * stretch - SPRING_DAMP * (rvx * nx + rvy * ny);
    const impulse = force * dt;
    applyImpulse(a, pa.x, pa.y, -impulse * nx, -impulse * ny);
    applyImpulse(b, pb.x, pb.y, impulse * nx, impulse * ny);
    return Math.abs(impulse);
  }
  if (joint.type === 'rope') {
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= joint.rest + ROPE_SLACK) return 0; // slack: a rope never pushes
    const nx = dx / dist;
    const ny = dy / dist;
    // Scalar distance constraint along the rope, with positional bias.
    const rvx = (b.vx - b.av * (pb.y - b.y)) - (a.vx - a.av * (pa.y - a.y));
    const rvy = (b.vy + b.av * (pb.x - b.x)) - (a.vy + a.av * (pa.x - a.x));
    const rel = rvx * nx + rvy * ny;
    const bias = (dist - joint.rest) * 0.2 / dt;
    const eff = a.invMass + b.invMass
      + a.invI * Math.pow((pa.x - a.x) * ny - (pa.y - a.y) * nx, 2)
      + b.invI * Math.pow((pb.x - b.x) * ny - (pb.y - b.y) * nx, 2);
    if (eff < 1e-9) return 0;
    // Pull the anchors together at rate bias when stretched; never push.
    const lambda = Math.max(0, (rel + bias) / eff);
    applyImpulse(a, pa.x, pa.y, lambda * nx, lambda * ny);
    applyImpulse(b, pb.x, pb.y, -lambda * nx, -lambda * ny);
    return lambda;
  }
  if (joint.type === 'weld') {
    // Two point constraints at two fixed anchor pairs hold position and
    // angle together, so welded planks act as one rigid structure.
    const bias = 0.2 / dt;
    const pa = anchorPoint(a, joint.ax, joint.ay);
    const pb = anchorPoint(b, joint.bx, joint.by);
    const pa2 = anchorPoint(a, joint.ax2, joint.ay2);
    const pb2 = anchorPoint(b, joint.bx2, joint.by2);
    const i1 = solvePointPair(a, pa, b, pb, (pb.x - pa.x) * bias, (pb.y - pa.y) * bias);
    const i2 = solvePointPair(a, pa2, b, pb2, (pb2.x - pa2.x) * bias, (pb2.y - pa2.y) * bias);
    return i1 + i2;
  }
  if (joint.type === 'axle') {
    const bias = 0.2 / dt;
    const applied = solvePointPair(a, pa, b, pb, (pb.x - pa.x) * bias, (pb.y - pa.y) * bias);
    if (joint.motor) {
      // Drive the wheel toward its target spin, capped by motor torque.
      const target = MOTOR_SPEED * joint.motor.direction;
      const dv = target - b.av;
      const maxImpulse = MOTOR_TORQUE * dt;
      const impulse = clamp(dv / (b.invI || 1), -maxImpulse, maxImpulse);
      b.av += impulse * b.invI;
    }
    return applied;
  }
  return 0;
}

// ---- collision detection ----

function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { ax: { x: c, y: s }, ay: { x: -s, y: c } };
}

/** Vertices of a box in world space. */
function boxVerts(body) {
  const { ax, ay } = boxAxes(body);
  const corners = [
    [body.hw, body.hh], [body.hw, -body.hh],
    [-body.hw, body.hh], [-body.hw, -body.hh],
  ];
  return corners.map(([lx, ly]) => ({
    x: body.x + lx * ax.x + ly * ay.x,
    y: body.y + lx * ax.y + ly * ay.y,
  }));
}

/** Is world point p inside box body (with a small tolerance)? */
function pointInBox(p, body) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = p.x - body.x;
  const dy = p.y - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= body.hw + 0.5 && Math.abs(ly) <= body.hh + 0.5;
}

function circleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rSum = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rSum * rSum || d2 === 0) return;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  out.push({
    a, b, nx, ny,
    px: a.x + nx * a.r, py: a.y + ny * a.r,
    pen: rSum - d, jn: 0, jt: 0,
  });
}

function circleBox(circle, box, out) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const cx = clamp(lx, -box.hw, box.hw);
  const cy = clamp(ly, -box.hh, box.hh);
  let nx, ny, pen, px, py;
  if (cx === lx && cy === ly) {
    // Centre inside the box: push out along the least-penetrating axis.
    // The normal points from the circle (a) to the box (b), so the impulse
    // on the circle (-λn) pushes it back out of the box.
    const pxPen = box.hw - Math.abs(lx);
    const pyPen = box.hh - Math.abs(ly);
    const cc = Math.cos(box.angle);
    const ss = Math.sin(box.angle);
    if (pxPen < pyPen) {
      const sign = lx >= 0 ? 1 : -1;
      nx = -sign * cc; ny = -sign * ss; pen = pxPen + circle.r;
      px = circle.x; py = circle.y;
    } else {
      const sign = ly >= 0 ? 1 : -1;
      nx = sign * ss; ny = -sign * cc; pen = pyPen + circle.r;
      px = circle.x; py = circle.y;
    }
  } else {
    const cc = Math.cos(box.angle);
    const ss = Math.sin(box.angle);
    px = box.x + cx * cc - cy * ss;
    py = box.y + cx * ss + cy * cc;
    const ddx = circle.x - px;
    const ddy = circle.y - py;
    const d = Math.hypot(ddx, ddy);
    if (d >= circle.r || d === 0) return;
    // Normal from the circle (a) to the box (b): closest point minus centre.
    nx = -ddx / d; ny = -ddy / d; pen = circle.r - d;
  }
  out.push({ a: circle, b: box, nx, ny, px, py, pen, jn: 0, jt: 0 });
}

function boxBox(a, b, out) {
  const axesA = boxAxes(a);
  const axesB = boxAxes(b);
  const axes = [axesA.ax, axesA.ay, axesB.ax, axesB.ay];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let minPen = Infinity;
  let minAxis = null;
  for (const axis of axes) {
    const ra = a.hw * Math.abs(axesA.ax.x * axis.x + axesA.ax.y * axis.y)
      + a.hh * Math.abs(axesA.ay.x * axis.x + axesA.ay.y * axis.y);
    const rb = b.hw * Math.abs(axesB.ax.x * axis.x + axesB.ax.y * axis.y)
      + b.hh * Math.abs(axesB.ay.x * axis.x + axesB.ay.y * axis.y);
    const overlap = ra + rb - Math.abs(dx * axis.x + dy * axis.y);
    if (overlap <= 0) return;
    if (overlap < minPen) { minPen = overlap; minAxis = axis; }
  }
  // Normal points from a to b.
  let nx = minAxis.x;
  let ny = minAxis.y;
  if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: vertices of each box inside the other, deepest first.
  const points = [];
  for (const v of boxVerts(a)) if (pointInBox(v, b)) points.push(v);
  for (const v of boxVerts(b)) if (pointInBox(v, a)) points.push(v);
  if (points.length === 0) {
    // Edge-on-edge: fall back to the midpoint between the centres.
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  const use = points.slice(0, 2);
  for (const p of use) {
    out.push({ a, b, nx, ny, px: p.x, py: p.y, pen: minPen, jn: 0, jt: 0 });
  }
}

/** Fill `contacts` with every colliding pair among `bodies`. */
export function findContacts(bodies, contacts) {
  contacts.length = 0;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead) continue;
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.shape === 'circle' && b.shape === 'circle') circleCircle(a, b, contacts);
      else if (a.shape === 'circle') circleBox(a, b, contacts);
      else if (b.shape === 'circle') circleBox(b, a, contacts);
      else boxBox(a, b, contacts);
    }
  }
  return contacts;
}

/** One velocity-solver pass over a contact, with restitution and friction. */
function solveContact(contact, restitutionOn) {
  const { a, b, nx, ny, px, py } = contact;
  const rxA = px - a.x;
  const ryA = py - a.y;
  const rxB = px - b.x;
  const ryB = py - b.y;
  const rvx = (b.vx - b.av * ryB) - (a.vx - a.av * ryA);
  const rvy = (b.vy + b.av * rxB) - (a.vy + a.av * rxA);
  const vn = rvx * nx + rvy * ny;
  const massN = a.invMass + b.invMass
    + a.invI * Math.pow(rxA * ny - ryA * nx, 2)
    + b.invI * Math.pow(rxB * ny - ryB * nx, 2);
  if (massN < 1e-9) return 0;
  // Restitution: only on the first pass, only when hitting hard enough.
  let bias = 0;
  if (restitutionOn && vn < -80) {
    bias = -vn * Math.max(a.restitution, b.restitution);
  }
  let lambda = (-(vn - bias)) / massN;
  const oldJn = contact.jn;
  contact.jn = Math.max(0, oldJn + lambda);
  lambda = contact.jn - oldJn;
  applyImpulse(a, px, py, -lambda * nx, -lambda * ny);
  applyImpulse(b, px, py, lambda * nx, lambda * ny);
  // Friction, clamped by the normal impulse so far.
  const tx = -ny;
  const ty = nx;
  const rvx2 = (b.vx - b.av * ryB) - (a.vx - a.av * ryA);
  const rvy2 = (b.vy + b.av * rxB) - (a.vy + a.av * rxA);
  const vt = rvx2 * tx + rvy2 * ty;
  const massT = a.invMass + b.invMass
    + a.invI * Math.pow(rxA * ty - ryA * tx, 2)
    + b.invI * Math.pow(rxB * ty - ryB * tx, 2);
  if (massT < 1e-9) return Math.abs(lambda);
  let jt = -vt / massT;
  const mu = Math.sqrt(a.friction * b.friction);
  const maxFriction = mu * contact.jn;
  const oldJt = contact.jt;
  contact.jt = clamp(oldJt + jt, -maxFriction, maxFriction);
  jt = contact.jt - oldJt;
  applyImpulse(a, px, py, -jt * tx, -jt * ty);
  applyImpulse(b, px, py, jt * tx, jt * ty);
  return Math.abs(lambda);
}

/** Push overlapping bodies apart along each contact normal. Gentle: only
 * 20% of the penetration per step, so a contact never shoves a body
 * further than a joint can pull it back in the same step. */
function correctPositions(contacts) {
  for (const c of contacts) {
    const { a, b, nx, ny, pen } = c;
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) continue;
    const push = Math.max(pen - 0.5, 0) * 0.2 / totalInv;
    a.x -= nx * push * a.invMass;
    a.y -= ny * push * a.invMass;
    b.x += nx * push * b.invMass;
    b.y += ny * push * b.invMass;
  }
}

/**
 * Advance `bodies` and `joints` by dt seconds. `impacts` collects
 * {x, y, strength} for the loudest contacts, for sound and particles.
 * Returns the joints that snapped this step.
 */
export function stepPhysics(bodies, joints, dt, impacts) {
  for (const body of bodies) {
    if (body.dead || body.invMass === 0) continue;
    body.vy += GRAVITY * dt;
    body.vx *= 0.999;
    body.vy *= 0.999;
    body.av *= 0.995;
  }
  const contacts = [];
  findContacts(bodies, contacts);
  for (let iter = 0; iter < 8; iter++) {
    for (const c of contacts) solveContact(c, iter === 0);
    for (const joint of joints) {
      if (joint.broken) continue;
      const applied = solveJoint(joint, dt);
      joint.peak = Math.max(joint.peak, applied);
    }
  }
  correctPositions(contacts);
  for (const body of bodies) {
    if (body.dead || body.invMass === 0) continue;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.av * dt;
  }
  // Impacts worth hearing: a contact that was closing fast.
  if (impacts) {
    for (const c of contacts) {
      const rvx = (c.b.vx - c.b.av * (c.py - c.b.y)) - (c.a.vx - c.a.av * (c.py - c.a.y));
      const rvy = (c.b.vy + c.b.av * (c.px - c.b.x)) - (c.a.vy + c.a.av * (c.px - c.a.x));
      const closing = -(rvx * c.nx + rvy * c.ny);
      if (closing > 140 && c.jn > 0) {
        impacts.push({ x: c.px, y: c.py, strength: Math.min(1, closing / 900) });
      }
    }
  }
  // Snap welds that took more than they can hold.
  const snapped = [];
  for (const joint of joints) {
    if (!joint.broken && joint.maxForce !== Infinity && joint.peak > joint.maxForce) {
      joint.broken = true;
      snapped.push(joint);
    }
    joint.peak = 0;
  }
  return snapped;
}
