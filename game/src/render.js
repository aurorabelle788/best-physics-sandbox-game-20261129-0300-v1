// Everything the player sees: dusk sky, hills, textured materials, ropes
// and springs, dust and confetti, the toolbar, the top bar and the banners.
// All drawing is canvas 2D from code — no images, no fonts fetched.

import { COLORS, FIELD, PART_SIZE, PLAY_H } from './config.js';
import { TOOLS } from './parts.js';

export const TOOLBAR_Y = PLAY_H;
export const TOPBAR_H = 44;

/** Top-bar buttons, laid out left to right after the title. */
export function topBarButtons() {
  const modes = [
    { id: 'mode-sandbox', label: 'Sandbox', mode: 'sandbox', x: 250, w: 92 },
    { id: 'mode-bridge', label: 'Bridge', mode: 'bridge', x: 348, w: 76 },
    { id: 'mode-rover', label: 'Rover', mode: 'rover', x: 430, w: 72 },
    { id: 'mode-tower', label: 'Tower', mode: 'tower', x: 508, w: 72 },
  ];
  const actions = [
    { id: 'play', label: '⏸ Pause', w: 96, x: 620 },
    { id: 'reset', label: '↺ Reset', w: 92, x: 722 },
    { id: 'undo', label: '↩ Undo', w: 86, x: 820 },
    { id: 'sound', label: '♪ Sound', w: 96, x: 912 },
    { id: 'help', label: '? Help', w: 78, x: 1014 },
  ];
  return { modes, actions };
}

/** Toolbar buttons, one per tool, across the bottom bar. */
export function toolbarButtons() {
  const w = 118;
  const gap = 8;
  return TOOLS.map((tool, i) => ({
    id: `tool-${tool.id}`,
    tool: tool.id,
    label: tool.short ?? tool.name,
    key: tool.key,
    x: 12 + i * (w + gap),
    y: TOOLBAR_Y + 7,
    w,
    h: 50,
  }));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The dusk sky: gradient, low sun, drifting clouds, two hill ridges. */
export function drawSky(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, PLAY_H);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(0.55, COLORS.skyMid);
  g.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, PLAY_H);
  // Low sun with a soft halo.
  const sunX = 1050;
  const sunY = 150;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 120);
  halo.addColorStop(0, 'rgba(255, 217, 138, 0.9)');
  halo.addColorStop(1, 'rgba(255, 217, 138, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  // Clouds drift slowly with the clock.
  ctx.fillStyle = 'rgba(255, 235, 220, 0.55)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 317 + time * 12) % (FIELD.width + 260)) - 130;
    const cy = 70 + (i % 3) * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 44, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two hill ridges, far then near.
  drawHills(ctx, 0.35, COLORS.hillFar, 560);
  drawHills(ctx, 0.7, COLORS.hillNear, 610);
}

function drawHills(ctx, freq, color, baseY) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, PLAY_H);
  for (let x = 0; x <= FIELD.width; x += 16) {
    const y = baseY + Math.sin(x * 0.004 * freq + freq * 9) * 34
      + Math.sin(x * 0.011 * freq) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(FIELD.width, PLAY_H);
  ctx.closePath();
  ctx.fill();
}

/** A static ground box: dirt with a grassy top edge and speckles. Drawn in
 * the body's own frame — drawBody already translated and rotated. */
function drawGround(ctx, body) {
  const w = body.hw * 2;
  const h = body.hh * 2;
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(-body.hw, -body.hh, w, h);
  // Dirt speckles, placed from the body's id so they never move.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 26; i++) {
    const sx = ((body.id * 97 + i * 53) % 1000) / 1000 * w - body.hw;
    const sy = ((body.id * 61 + i * 29) % 1000) / 1000 * h - body.hh;
    ctx.fillRect(sx, sy, 3, 3);
  }
  // Grassy top, only when the box is level.
  if (Math.abs(body.angle) < 0.01) {
    ctx.fillStyle = COLORS.groundTop;
    ctx.fillRect(-body.hw, -body.hh, w, 10);
    ctx.fillStyle = '#6d9c3f';
    for (let x = -body.hw + 6; x < body.hw - 4; x += 18) {
      ctx.fillRect(x, -body.hh - 5, 3, 6);
    }
  }
}

function woodGrain(ctx, hw, hh, seed) {
  ctx.strokeStyle = 'rgba(90, 55, 15, 0.5)';
  ctx.lineWidth = 1.5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(-hw + 6, i * hh * 0.5);
    ctx.bezierCurveTo(-hw * 0.3, i * hh * 0.5 + (seed % 5) - 2, hw * 0.3, i * hh * 0.5 - (seed % 5) + 2, hw - 6, i * hh * 0.5);
    ctx.stroke();
  }
}

/** One body, drawn by its material: wood, crate, steel, rubber, gold cargo. */
export function drawBody(ctx, body) {
  if (body.invisible) return;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.shape === 'circle') {
    drawCircleBody(ctx, body);
  } else if (body.kind === 'ground') {
    drawGround(ctx, body);
  } else if (body.kind === 'anchor') {
    ctx.fillStyle = COLORS.steelDark;
    roundRect(ctx, -body.hw, -body.hh, body.hw * 2, body.hh * 2, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚓', 0, -body.hh - 4);
  } else if (body.kind === 'flag') {
    ctx.fillStyle = '#e8e8f0';
    ctx.fillRect(-3, -body.hh, 6, body.hh * 2);
    ctx.fillStyle = COLORS.flag;
    ctx.beginPath();
    ctx.moveTo(3, -body.hh);
    ctx.lineTo(38, -body.hh + 10);
    ctx.lineTo(3, -body.hh + 20);
    ctx.closePath();
    ctx.fill();
  } else if (body.material === 'crate') {
    ctx.fillStyle = COLORS.crate;
    roundRect(ctx, -body.hw, -body.hh, body.hw * 2, body.hh * 2, 3);
    ctx.fill();
    ctx.strokeStyle = COLORS.crateDark;
    ctx.lineWidth = 3;
    ctx.strokeRect(-body.hw + 3, -body.hh + 3, body.hw * 2 - 6, body.hh * 2 - 6);
    ctx.beginPath();
    ctx.moveTo(-body.hw + 3, -body.hh + 3);
    ctx.lineTo(body.hw - 3, body.hh - 3);
    ctx.moveTo(body.hw - 3, -body.hh + 3);
    ctx.lineTo(-body.hw + 3, body.hh - 3);
    ctx.stroke();
  } else {
    // Plank: wood with grain and bolt heads at the ends.
    ctx.fillStyle = COLORS.wood;
    roundRect(ctx, -body.hw, -body.hh, body.hw * 2, body.hh * 2, 5);
    ctx.fill();
    ctx.strokeStyle = COLORS.woodDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    woodGrain(ctx, body.hw, body.hh, body.id);
    ctx.fillStyle = COLORS.woodDark;
    for (const sx of [-body.hw + 9, body.hw - 9]) {
      ctx.beginPath();
      ctx.arc(sx, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCircleBody(ctx, body) {
  const r = body.r;
  if (body.material === 'rubber') {
    // Motor wheel: tyre, hub, spokes that spin with the body.
    ctx.fillStyle = COLORS.rubber;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#55555f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.rubberHub;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a8f99';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
      ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
      ctx.stroke();
    }
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.material === 'cargo') {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
    g.addColorStop(0, '#ffe98a');
    g.addColorStop(1, COLORS.cargoDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.cargoDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.font = `bold ${Math.floor(r * 0.9)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 1);
  } else if (body.material === 'heavy') {
    ctx.fillStyle = COLORS.wrecker;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14161c';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.35, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ccd4';
    ctx.font = `bold ${Math.floor(r * 0.7)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', 0, 1);
  } else {
    // Steel ball: shaded sphere with a highlight.
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, 2, 0, 0, r);
    g.addColorStop(0, '#e8edf2');
    g.addColorStop(1, COLORS.steelDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.steelDark;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** World-space position of a body's local anchor. */
function anchorOf(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** Ropes sag, springs zigzag, welds show as bolt dots. */
export function drawJoints(ctx, world) {
  for (const joint of world.joints) {
    if (joint.broken) continue;
    const pa = anchorOf(joint.a, joint.ax, joint.ay);
    const pb = anchorOf(joint.b, joint.bx, joint.by);
    if (joint.type === 'rope') {
      const sag = Math.max(0, (joint.rest - Math.hypot(pb.x - pa.x, pb.y - pa.y)) * 0.4 + 6);
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2 + sag;
      ctx.strokeStyle = COLORS.rope;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      ctx.stroke();
    } else if (joint.type === 'spring') {
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      const px = -ny;
      const py = nx;
      const coils = 7;
      ctx.strokeStyle = COLORS.spring;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      for (let i = 1; i < coils; i++) {
        const t = i / coils;
        const off = (i % 2 === 0 ? 1 : -1) * 7;
        ctx.lineTo(pa.x + dx * t + px * off, pa.y + dy * t + py * off);
      }
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    } else if (joint.type === 'weld') {
      ctx.fillStyle = '#3a2c14';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(pa.x - 1, pa.y - 1, 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (joint.type === 'axle') {
      ctx.fillStyle = '#d8dbe2';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Dust, sparks and confetti. */
export function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 6);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? (1.6 - alpha * 0.6) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** The beacon zone of the rover challenge, pulsing gently. */
export function drawBeacon(ctx, beacon, time) {
  const pulse = 0.5 + 0.3 * Math.sin(time * 3);
  ctx.save();
  ctx.globalAlpha = 0.25 + pulse * 0.25;
  ctx.fillStyle = COLORS.beacon;
  ctx.fillRect(beacon.x, beacon.y, beacon.w, beacon.h);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = COLORS.beacon;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(beacon.x, beacon.y, beacon.w, beacon.h);
  ctx.setLineDash([]);
  ctx.fillStyle = COLORS.beacon;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('◈ BEACON ◈', beacon.x + beacon.w / 2, beacon.y - 10);
  ctx.restore();
}

function toolIcon(ctx, toolId, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  switch (toolId) {
    case 'plank':
      ctx.fillStyle = COLORS.wood;
      ctx.fillRect(-size / 2, -5, size, 10);
      ctx.strokeStyle = COLORS.woodDark;
      ctx.strokeRect(-size / 2, -5, size, 10);
      break;
    case 'crate':
      ctx.fillStyle = COLORS.crate;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.strokeStyle = COLORS.crateDark;
      ctx.strokeRect(-size / 2, -size / 2, size, size);
      ctx.beginPath();
      ctx.moveTo(-size / 2, -size / 2);
      ctx.lineTo(size / 2, size / 2);
      ctx.moveTo(size / 2, -size / 2);
      ctx.lineTo(-size / 2, size / 2);
      ctx.stroke();
      break;
    case 'ball':
      ctx.fillStyle = COLORS.steel;
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'wheel':
      ctx.fillStyle = COLORS.rubber;
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.rubberHub;
      ctx.beginPath();
      ctx.arc(0, 0, size / 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'cargo':
      ctx.fillStyle = COLORS.cargo;
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.font = `bold ${size * 0.55}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
      break;
    case 'rope':
      ctx.strokeStyle = COLORS.rope;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-size / 2, -size / 3);
      ctx.quadraticCurveTo(0, size / 2, size / 2, -size / 3);
      ctx.stroke();
      break;
    case 'spring':
      ctx.strokeStyle = COLORS.spring;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-size / 2, 0);
      for (let i = 1; i < 7; i++) {
        ctx.lineTo(-size / 2 + (size * i) / 7, (i % 2 === 0 ? 1 : -1) * 7);
      }
      ctx.lineTo(size / 2, 0);
      ctx.stroke();
      break;
    case 'wrecker':
      ctx.strokeStyle = COLORS.rope;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -size / 2);
      ctx.lineTo(0, 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.wrecker;
      ctx.beginPath();
      ctx.arc(0, size / 4, size / 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'erase':
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-size / 3, -size / 3);
      ctx.lineTo(size / 3, size / 3);
      ctx.moveTo(size / 3, -size / 3);
      ctx.lineTo(-size / 3, size / 3);
      ctx.stroke();
      break;
    default:
      break;
  }
  ctx.restore();
}

/** The bottom toolbar: every tool, its key, and the selected highlight. */
export function drawToolbar(ctx, ui) {
  ctx.fillStyle = COLORS.toolbar;
  ctx.fillRect(0, TOOLBAR_Y, FIELD.width, FIELD.toolbarH);
  ctx.fillStyle = COLORS.toolbarEdge;
  ctx.fillRect(0, TOOLBAR_Y, FIELD.width, 2);
  const buttons = toolbarButtons();
  for (const b of buttons) {
    const selected = ui.tool === b.tool;
    ctx.fillStyle = selected ? '#3d4a78' : '#2e3448';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    toolIcon(ctx, b.tool, b.x + 22, b.y + 25, 26);
    ctx.fillStyle = COLORS.toolbarText;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + 40, b.y + 19);
    ctx.fillStyle = '#9aa3bd';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`[${b.key}]`, b.x + 40, b.y + 37);
  }
  // Parts counter on the right end of the bar.
  ctx.fillStyle = '#9aa3bd';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`parts: ${ui.partsUsed}`, FIELD.width - 14, TOOLBAR_Y + 32);
}

/** The top bar: title, challenge, mode tabs and action buttons. */
export function drawTopBar(ctx, ui, world) {
  ctx.fillStyle = 'rgba(20, 24, 40, 0.82)';
  ctx.fillRect(0, 0, FIELD.width, TOPBAR_H);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚒ TINKER YARD', 14, TOPBAR_H / 2 + 1);
  const { modes, actions } = topBarButtons();
  for (const m of modes) {
    const active = world.mode === m.mode;
    ctx.fillStyle = active ? '#3d4a78' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, m.x, 8, m.w, 28, 7);
    ctx.fill();
    ctx.fillStyle = active ? COLORS.accent : '#c9cede';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.label, m.x + m.w / 2, 23);
  }
  for (const a of actions) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, a.x, 8, a.w, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#dfe3ef';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    let label = a.label;
    if (a.id === 'play') label = world.running ? '⏸ Pause' : '▶ Play';
    if (a.id === 'sound') label = world.muted ? '♪ Muted' : '♪ Sound';
    ctx.fillText(label, a.x + a.w / 2, 23);
  }
  // Challenge name and stars, right side.
  ctx.fillStyle = '#e8eaf2';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const name = world.challenge ? world.challenge.name : 'Free play — build anything';
  ctx.fillText(name, FIELD.width - 14, 17);
  if (world.challenge) {
    const stars = '★'.repeat(world.stars) + '☆'.repeat(3 - world.stars);
    ctx.fillStyle = COLORS.accent;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(stars, FIELD.width - 14, 35);
  }
}

/** The ghost preview of the part about to be placed. */
export function drawGhost(ctx, ui) {
  if (!ui.mouseIn || ui.tool === 'erase' || ui.tool === 'rope' || ui.tool === 'spring') return;
  const { x, y } = ui.ghost;
  ctx.save();
  ctx.globalAlpha = 0.65;
  if (ui.tool === 'plank') {
    ctx.translate(x, y);
    ctx.rotate(ui.ghostAngle);
    ctx.fillStyle = COLORS.woodLight;
    roundRect(ctx, -PART_SIZE.plank.w / 2, -PART_SIZE.plank.h / 2, PART_SIZE.plank.w, PART_SIZE.plank.h, 5);
    ctx.fill();
  } else if (ui.tool === 'crate') {
    ctx.fillStyle = COLORS.crate;
    ctx.fillRect(x - 23, y - 23, 46, 46);
  } else {
    const r = ui.tool === 'wheel' ? PART_SIZE.wheel.r : ui.tool === 'cargo' ? PART_SIZE.cargo.r
      : ui.tool === 'wrecker' ? PART_SIZE.wrecker.r : PART_SIZE.ball.r;
    ctx.fillStyle = ui.tool === 'cargo' ? COLORS.cargo : COLORS.steel;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Snap grid crosshair.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.lineTo(x + 10, y);
  ctx.moveTo(x, y - 10);
  ctx.lineTo(x, y + 10);
  ctx.stroke();
}

/** Intro card for a challenge, and the win banner with stars. */
export function drawOverlays(ctx, ui, world) {
  if (world.won) {
    ctx.fillStyle = 'rgba(20, 24, 40, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, PLAY_H);
    ctx.fillStyle = '#232838';
    roundRect(ctx, 390, 230, 500, 220, 16);
    ctx.fill();
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ CHALLENGE COMPLETE ★', 640, 290);
    ctx.fillStyle = '#e8eaf2';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(world.challenge ? world.challenge.name : '', 640, 330);
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('★'.repeat(world.stars) + '☆'.repeat(3 - world.stars), 640, 385);
    ctx.fillStyle = '#c9cede';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Press R to play it again, or pick another challenge above.', 640, 425);
    return;
  }
  if (ui.showIntro && world.challenge && world.time < 14) {
    ctx.fillStyle = 'rgba(20, 24, 40, 0.72)';
    roundRect(ctx, 290, 120, 700, 130, 14);
    ctx.fill();
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.challenge.name, 640, 158);
    ctx.fillStyle = '#e8eaf2';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(world.challenge.intro, 640, 192);
    ctx.fillStyle = '#9aa3bd';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(world.challenge.hint, 640, 222);
  }
  if (ui.showHelp) {
    ctx.fillStyle = 'rgba(15, 18, 32, 0.88)';
    ctx.fillRect(0, 0, FIELD.width, PLAY_H);
    ctx.fillStyle = '#e8eaf2';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('How to play', 640, 120);
    const lines = [
      '1–9  pick a tool    •    Click to place a part (grid-snapped)',
      'Q / E  rotate the part before placing    •    Right-click a part to erase it',
      'Drag a body to pick it up and move it    •    Drag rope/spring from one body to another',
      'Space  pause the simulation    •    A / D  drive motor wheels',
      'Ctrl+Z  undo    •    R  restart the challenge    •    C  clear the yard',
      'Planks and crates weld to what they overlap — build bridges, towers, rovers.',
      'Wheels axle themselves to the body they overlap. Welds snap under hard hits.',
      'Goals: bridge the pit and roll the cargo to the flag, drive the rover to the beacon,',
      'or swing the wrecking ball and knock the golden crown off the tower.',
    ];
    ctx.font = '16px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 640, 170 + i * 32));
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Click anywhere to close this help.', 640, 170 + lines.length * 32 + 12);
  }
}

/** Draw one whole frame of the world. */
export function drawWorld(ctx, world, ui) {
  ctx.save();
  if (world.shake > 0.3) {
    const t = world.time * 47;
    ctx.translate(Math.sin(t * 1.3) * world.shake, Math.cos(t * 1.7) * world.shake);
  }
  drawSky(ctx, world.time);
  if (world.challenge && world.challenge.beacon) drawBeacon(ctx, world.challenge.beacon, world.time);
  for (const body of world.bodies) drawBody(ctx, body);
  drawJoints(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
  drawTopBar(ctx, ui, world);
  drawToolbar(ctx, ui);
  drawGhost(ctx, ui);
  drawOverlays(ctx, ui, world);
  // Drag line for rope / spring tools.
  if (ui.dragFrom) {
    ctx.strokeStyle = ui.tool === 'spring' ? COLORS.spring : COLORS.rope;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(ui.dragFrom.x, ui.dragFrom.y);
    ctx.lineTo(ui.mouse.x, ui.mouse.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
