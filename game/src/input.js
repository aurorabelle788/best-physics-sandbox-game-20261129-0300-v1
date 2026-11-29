// Mouse and keyboard: placing parts on the grid, dragging bodies around,
// rope and spring drags, toolbar and top-bar buttons, and every shortcut.
// All coordinates are converted from the page into the 1280x800 field.

import { FIELD, GRID, PLAY_H } from './config.js';
import { TOOLS, toolById } from './parts.js';
import { connectBodies, placePart, popUndo, removeBody, startMode } from './world.js';
import { playClick, playPlace, unlockAudio } from './audio.js';
import { toolbarButtons, topBarButtons, TOOLBAR_Y, TOPBAR_H } from './render.js';

/** The UI state the renderer reads. */
export function createUI() {
  return {
    tool: 'plank',
    mouse: { x: 0, y: 0 },
    mouseIn: false,
    ghost: { x: 0, y: 0 },
    ghostAngle: 0,
    dragFrom: null, // { body, x, y } while dragging a rope/spring
    dragBody: null, // body being picked up and moved
    dragOffset: { x: 0, y: 0 },
    showHelp: false,
    showIntro: true,
    partsUsed: 0,
    snap: true,
  };
}

/** Convert a pointer event into field coordinates. */
function toField(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const sx = FIELD.width / rect.width;
  const sy = FIELD.height / rect.height;
  return {
    x: (event.clientX - rect.left) * sx,
    y: (event.clientY - rect.top) * sy,
  };
}

function snapValue(v) { return Math.round(v / GRID) * GRID; }

/** The topmost live body under a point (circles and boxes). */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.dead || b.invisible) continue;
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 2) return b;
    } else {
      const c = Math.cos(-b.angle);
      const s = Math.sin(-b.angle);
      const dx = x - b.x;
      const dy = y - b.y;
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.hw + 2 && Math.abs(ly) <= b.hh + 2) return b;
    }
  }
  return null;
}

/** Hit-test the toolbar and top bar; run the button, return true if hit. */
function hitButtons(world, ui, x, y, canvas) {
  if (y >= TOOLBAR_Y) {
    for (const b of toolbarButtons()) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        ui.tool = b.tool;
        playClick();
        return true;
      }
    }
    return true; // clicks on the bar itself do nothing else
  }
  if (y <= TOPBAR_H) {
    const { modes, actions } = topBarButtons();
    for (const m of modes) {
      if (x >= m.x && x <= m.x + m.w && y >= 8 && y <= 36) {
        if (world.mode !== m.mode) {
          const next = startMode(world, m.mode, world.seed);
          Object.assign(world, next);
          ui.showIntro = true;
          playClick();
        }
        return true;
      }
    }
    for (const a of actions) {
      if (x >= a.x && x <= a.x + a.w && y >= 8 && y <= 36) {
        if (a.id === 'play') world.running = !world.running;
        else if (a.id === 'reset') {
          const next = startMode(world, world.mode, world.seed);
          Object.assign(world, next);
          ui.showIntro = true;
        } else if (a.id === 'undo') popUndo(world);
        else if (a.id === 'sound') world.muted = !world.muted;
        else if (a.id === 'help') ui.showHelp = !ui.showHelp;
        playClick();
        return true;
      }
    }
    return true;
  }
  return false;
}

/** Wire the canvas and the keyboard to one world. */
export function attachInput(canvas, worldRef, ui, onModeChange) {
  let world = worldRef;
  const setWorld = (next) => { world = next; onModeChange(next); };

  canvas.addEventListener('pointermove', (event) => {
    const p = toField(canvas, event);
    ui.mouse = p;
    ui.mouseIn = true;
    const gx = ui.snap ? snapValue(p.x) : p.x;
    const gy = ui.snap ? snapValue(p.y) : p.y;
    ui.ghost = { x: gx, y: gy };
    if (ui.dragBody) {
      // Picked-up body follows the pointer, gently, like a crane.
      const targetX = p.x - ui.dragOffset.x;
      const targetY = p.y - ui.dragOffset.y;
      ui.dragBody.vx = (targetX - ui.dragBody.x) * 12;
      ui.dragBody.vy = (targetY - ui.dragBody.y) * 12;
      ui.dragBody.av *= 0.9;
    }
  });

  canvas.addEventListener('pointerleave', () => { ui.mouseIn = false; });

  canvas.addEventListener('pointerdown', (event) => {
    unlockAudio();
    const p = toField(canvas, event);
    ui.mouse = p;
    ui.showIntro = false;
    if (ui.showHelp) { ui.showHelp = false; return; }
    if (hitButtons(world, ui, p.x, p.y, canvas)) return;
    if (p.y >= PLAY_H) return;
    if (event.button === 2) {
      const body = bodyAt(world, p.x, p.y);
      if (body) removeBody(world, body);
      return;
    }
    if (event.button !== 0) return;
    const tool = ui.tool;
    if (tool === 'erase') {
      const body = bodyAt(world, p.x, p.y);
      if (body) removeBody(world, body);
      return;
    }
    if (tool === 'rope' || tool === 'spring') {
      const body = bodyAt(world, p.x, p.y);
      if (body && !body.isStatic) ui.dragFrom = { body, x: p.x, y: p.y };
      return;
    }
    // Pick up a body to drag it — unless the click is on empty space,
    // where the current tool places a part.
    const body = bodyAt(world, p.x, p.y);
    if (body && !body.isStatic && body.kind !== 'ground' && body.kind !== 'anchor' && body.kind !== 'flag') {
      ui.dragBody = body;
      ui.dragOffset = { x: p.x - body.x, y: p.y - body.y };
      return;
    }
    const gx = ui.snap ? snapValue(p.x) : p.x;
    const gy = ui.snap ? snapValue(p.y) : p.y;
    const placed = placePart(world, tool, gx, gy, ui.ghostAngle);
    if (placed) playPlace();
  });

  canvas.addEventListener('pointerup', (event) => {
    const p = toField(canvas, event);
    if (ui.dragFrom) {
      const target = bodyAt(world, p.x, p.y);
      if (target && target !== ui.dragFrom.body && !target.isStatic) {
        connectBodies(world, ui.tool, ui.dragFrom.body, ui.dragFrom.x, ui.dragFrom.y, target, p.x, p.y);
        playPlace();
      }
      ui.dragFrom = null;
    }
    ui.dragBody = null;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    const tool = TOOLS.find((t) => t.key === key);
    if (tool) { ui.tool = tool.id; playClick(); return; }
    if (key === ' ') { world.running = !world.running; event.preventDefault(); }
    else if (key === 'q') ui.ghostAngle -= Math.PI / 12;
    else if (key === 'e') ui.ghostAngle += Math.PI / 12;
    else if (key === 'a' || key === 'arrowleft') world.motorDirection = -1;
    else if (key === 'd' || key === 'arrowright') world.motorDirection = 1;
    else if (key === 'g') ui.snap = !ui.snap;
    else if (key === 'm') world.muted = !world.muted;
    else if (key === 'h') ui.showHelp = !ui.showHelp;
    else if (key === 'c') {
      const next = startMode(world, world.mode, world.seed);
      Object.assign(world, next);
      ui.showIntro = true;
    } else if (key === 'r') {
      const next = startMode(world, world.mode, world.seed);
      Object.assign(world, next);
      ui.showIntro = true;
    } else if ((event.ctrlKey || event.metaKey) && key === 'z') {
      popUndo(world);
    } else if (key === 'delete' || key === 'backspace') {
      const body = bodyAt(world, ui.mouse.x, ui.mouse.y);
      if (body) removeBody(world, body);
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'a' || key === 'arrowleft' || key === 'd' || key === 'arrowright') {
      world.motorDirection = 1;
    }
  });

  return { getWorld: () => world, setWorld };
}
