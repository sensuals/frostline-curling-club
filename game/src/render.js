// All drawing: the pebbled sheet from above, house rings, granite
// stones with team handles, sweepers and their brush trail, the
// scoreboard with end / hammer / score, and the shot-calling HUD.

import { STAGE, SHEET, TEAMS, SHOT_PRESETS, PHYSICS, ringNameAt } from './config.js';
import { distanceToButton } from './scoring.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

// Deterministic pebble speckle so the ice looks the same every frame.
const pebbles = [];
{
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 900; i++) {
    pebbles.push({
      x: SHEET.left + rand() * (SHEET.right - SHEET.left),
      y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
      r: 0.7 + rand() * 1.6, a: 0.05 + rand() * 0.13,
    });
  }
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

function label(ctx, text, x, y, size, colour, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  grad.addColorStop(0, '#0d1d33');
  grad.addColorStop(1, '#081120');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  // Wooden side boards with the club name, like a real rink.
  ctx.fillStyle = '#274b6d';
  ctx.fillRect(0, 104, STAGE.width, 14);
  ctx.fillRect(0, 602, STAGE.width, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `800 11px ${FONT}`;
  ctx.textAlign = 'center';
  for (let x = 160; x < STAGE.width; x += 320) {
    ctx.fillText('F R O S T L I N E   C U R L I N G   C L U B', x, 111.5);
    ctx.fillText('D R A W   ·   G U A R D   ·   F R E E Z E   ·   T A K E O U T', x, 609.5);
  }
}

export function drawSheet(ctx) {
  const { left, right, top, bottom, centreY, teeX } = SHEET;
  // Ice with a cold centre sheen.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#dceef7');
  ice.addColorStop(0.55, '#eef7fc');
  ice.addColorStop(1, '#d4e9f4');
  ctx.fillStyle = ice;
  ctx.fillRect(left, top, right - left, bottom - top);
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(90,140,180,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // Skating scuffs along the middle.
  ctx.strokeStyle = 'rgba(120,170,205,0.16)';
  ctx.lineWidth = 7;
  for (const off of [-52, 0, 52]) {
    ctx.beginPath();
    ctx.moveTo(left + 30, centreY + off);
    ctx.bezierCurveTo(420, centreY + off - 14, 760, centreY + off + 14, right - 40, centreY + off);
    ctx.stroke();
  }

  // House rings, outside in.
  const ringColours = ['#2b6cb0', '#f4f9fc', '#c6283c', '#f7f7f2'];
  SHEET.rings.forEach((ring, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath(); ctx.arc(teeX, centreY, ring.radius, 0, Math.PI * 2); ctx.fill();
  });
  ctx.strokeStyle = 'rgba(20,50,80,0.35)';
  ctx.lineWidth = 1.5;
  for (const ring of SHEET.rings) {
    ctx.beginPath(); ctx.arc(teeX, centreY, ring.radius, 0, Math.PI * 2); ctx.stroke();
  }
  // Ring names so the target reads at a glance.
  label(ctx, '12-FOOT', teeX, centreY - 96, 10, 'rgba(255,255,255,0.95)', 'center', 800);
  label(ctx, '8-FOOT', teeX, centreY - 60, 10, '#2b6cb0', 'center', 800);
  label(ctx, '4-FOOT', teeX, centreY - 27, 9, 'rgba(255,255,255,0.95)', 'center', 800);

  // The far house around the hack, painted faint under the delivery end.
  ctx.save();
  ctx.globalAlpha = 0.2;
  SHEET.rings.forEach((ring, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath(); ctx.arc(SHEET.hackX, centreY, ring.radius, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
  // Centre-ice club crest.
  ctx.strokeStyle = 'rgba(43,108,176,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(462, centreY, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(462, centreY, 40, 0, Math.PI * 2); ctx.stroke();
  label(ctx, 'FROSTLINE', 462, centreY - 8, 13, 'rgba(30,80,130,0.42)', 'center', 900);
  label(ctx, 'EST. ON ICE', 462, centreY + 10, 8.5, 'rgba(30,80,130,0.42)', 'center', 800);

  // Lines: centre, tee, hog lines, back line, hack.
  ctx.strokeStyle = 'rgba(30,70,110,0.55)';
  ctx.lineWidth = 2;
  line(ctx, left, centreY, right, centreY);
  line(ctx, teeX, top + 6, teeX, bottom - 6);
  ctx.strokeStyle = '#c6283c';
  ctx.lineWidth = 5;
  line(ctx, SHEET.nearHogX, top + 4, SHEET.nearHogX, bottom - 4);
  line(ctx, SHEET.farHogX, top + 4, SHEET.farHogX, bottom - 4);
  ctx.strokeStyle = 'rgba(30,70,110,0.8)';
  ctx.lineWidth = 3;
  line(ctx, SHEET.backLineX, top + 4, SHEET.backLineX, bottom - 4);
  // Free-guard zone tint between far hog line and house.
  ctx.fillStyle = 'rgba(43,108,176,0.07)';
  ctx.fillRect(SHEET.farHogX, top, teeX - 110 - SHEET.farHogX, bottom - top);
  label(ctx, 'HOG LINE', SHEET.farHogX, top + 13, 9, '#a51f31', 'center', 800);
  label(ctx, 'FREE GUARD ZONE', (SHEET.farHogX + teeX - 110) / 2, bottom - 12, 9, 'rgba(30,80,130,0.75)', 'center', 800);
  label(ctx, 'BACK LINE', SHEET.backLineX, top + 13, 9, 'rgba(30,70,110,0.8)', 'center', 800);
  // The hack: two footholds the deliverer pushes from.
  ctx.fillStyle = '#33475e';
  roundRect(ctx, SHEET.hackX - 16, centreY - 26, 30, 13, 4); ctx.fill();
  roundRect(ctx, SHEET.hackX - 16, centreY + 13, 30, 13, 4); ctx.fill();
  label(ctx, 'HACK', SHEET.hackX, centreY + 52, 9, 'rgba(30,70,110,0.8)', 'center', 800);
  // Distance markers down the sheet.
  ctx.fillStyle = 'rgba(30,70,110,0.5)';
  for (let x = 420; x <= 720; x += 100) {
    ctx.fillRect(x, top + 4, 2, 12);
    ctx.fillRect(x, bottom - 16, 2, 12);
  }
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

// The brush trail: pale swept streaks with bristle ticks, fading
// as the ice refreezes. This is the visible record of sweeping.
export function drawBrushTrail(ctx, trail, now) {
  for (const mark of trail) {
    const age = (now - mark.born) / 1000;
    const alpha = Math.max(0, 0.42 - age * 0.07);
    if (alpha <= 0) continue;
    // Band along the direction of travel (dx,dy is the perpendicular).
    const tx = -mark.dy, ty = mark.dx;
    ctx.strokeStyle = `rgba(96,156,205,${alpha + 0.1})`;
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mark.x - tx * 12, mark.y - ty * 12);
    ctx.lineTo(mark.x + tx * 12, mark.y + ty * 12);
    ctx.stroke();
    ctx.strokeStyle = `rgba(140,190,225,${alpha * 0.45})`;
    ctx.lineWidth = 1.4;
    for (let i = -3; i <= 3; i++) {
      const ox = -mark.dy * i * 3.4, oy = mark.dx * i * 3.4;
      ctx.beginPath();
      ctx.moveTo(mark.x + ox - mark.dx * 11, mark.y + oy - mark.dy * 11);
      ctx.lineTo(mark.x + ox + mark.dx * 11, mark.y + oy + mark.dy * 11);
      ctx.stroke();
    }
  }
}

export function drawStone(ctx, stone, options = {}) {
  if (stone.out) return;
  const team = TEAMS[stone.team];
  const r = SHEET.stoneRadius;
  // Shadow and granite body.
  ctx.fillStyle = 'rgba(20,45,75,0.28)';
  ctx.beginPath(); ctx.ellipse(stone.x + 3, stone.y + 5, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  const granite = ctx.createRadialGradient(stone.x - 5, stone.y - 6, 3, stone.x, stone.y, r);
  granite.addColorStop(0, '#f2f5f7');
  granite.addColorStop(0.55, '#c9d4dc');
  granite.addColorStop(1, '#8fa3b2');
  ctx.fillStyle = granite;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,85,0.55)';
  ctx.lineWidth = 1.4; ctx.stroke();
  // Running band and team-coloured top with handle.
  ctx.fillStyle = team.stone;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r * 0.72, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = team.stoneDark;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle || 0);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -9, -3.2, 18, 6.4, 3.2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  roundRect(ctx, -9, -3.2, 18, 2.2, 1.1); ctx.fill();
  ctx.restore();
  if (options.counting) {
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 4.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(stone.x + r + 2, stone.y - r - 2, 9, 0, Math.PI * 2); ctx.fill();
    label(ctx, String(options.counting), stone.x + r + 2, stone.y - r - 1, 11, '#4a3200', 'center', 900);
  }
  if (options.shot) {
    ctx.strokeStyle = 'rgba(255,183,3,0.85)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 8, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// A top-down curler: kit-coloured body, head, and a broom whose head
// scrubs side to side in front of the sliding stone.
export function drawSweeper(ctx, x, y, team, phase, facing) {
  const t = TEAMS[team];
  ctx.fillStyle = 'rgba(20,45,75,0.25)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 6, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
  // Legs in a skating stride.
  ctx.strokeStyle = '#22344a';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  const stride = Math.sin(phase * 2.2) * 8;
  line(ctx, x, y + 4, x - 10 - stride, y + 15);
  line(ctx, x, y + 4, x - 10 + stride, y - 9);
  // Body leaning into the sweep.
  ctx.fillStyle = t.kit;
  ctx.beginPath(); ctx.ellipse(x, y, 12.5, 10, facing * 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(x - 11, y - 2.4, 22, 4.8);
  // Head with team cap.
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(x + 3, y - 1, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = t.stone;
  ctx.beginPath(); ctx.arc(x + 3, y - 1, 6.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  // Broom: shaft from hands to a scrubbing head ahead of the stone.
  const scrub = Math.sin(phase * 9) * 13;
  const headX = x + 34, headY = y + scrub;
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 3.4;
  line(ctx, x + 8, y + 3, headX, headY);
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(0.5 + Math.sin(phase * 9) * 0.22);
  ctx.fillStyle = '#e8b23a';
  roundRect(ctx, -4, -13, 8, 26, 3); ctx.fill();
  ctx.fillStyle = '#b97f16';
  for (let i = -10; i <= 10; i += 4) ctx.fillRect(-4, i, 8, 1.6);
  ctx.restore();
}

export function drawDeliverer(ctx, team, crouch) {
  const t = TEAMS[team];
  const x = SHEET.hackX - 4, y = SHEET.centreY;
  ctx.fillStyle = 'rgba(20,45,75,0.25)';
  ctx.beginPath(); ctx.ellipse(x + 4, y + 8, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#22344a';
  ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  line(ctx, x, y + 2, x - 16, y + 16);            // back leg in the hack
  line(ctx, x, y + 2, x + 18 + crouch * 8, y - 4); // sliding leg
  ctx.fillStyle = t.kit;
  ctx.beginPath(); ctx.ellipse(x + crouch * 7, y - 2, 13.5, 10.5, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(x - 12 + crouch * 7, y - 4.4, 24, 4.8);
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(x + 6 + crouch * 7, y - 4, 6.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = t.stone;
  ctx.beginPath(); ctx.arc(x + 6 + crouch * 7, y - 4, 6.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  // Stabiliser broom in the free hand.
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 3.2;
  line(ctx, x + 10, y + 6, x + 30, y + 30);
  ctx.fillStyle = '#e8b23a';
  roundRect(ctx, x + 24, y + 26, 14, 7, 3); ctx.fill();
}

export function drawAimPreview(ctx, projection, team, weight) {
  const t = TEAMS[team];
  ctx.fillStyle = t.stone;
  projection.points.forEach((p, i) => {
    if (i % 2) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.6 - Math.min(1.8, i * 0.04), 0, Math.PI * 2);
    ctx.fill();
  });
  const rest = projection.rest;
  const dist = Math.hypot(rest.x - SHEET.teeX, rest.y - SHEET.centreY);
  ctx.strokeStyle = t.stone;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(rest.x, rest.y, SHEET.stoneRadius, 0, Math.PI * 2); ctx.stroke();
  line(ctx, rest.x - 8, rest.y, rest.x + 8, rest.y);
  line(ctx, rest.x, rest.y - 8, rest.x, rest.y + 8);
  const where = projection.out ? 'THROUGH THE HOUSE — TOO HEAVY'
    : rest.x < SHEET.farHogX ? 'SHORT — HOGGED'
    : dist <= 165 ? `RESTS: ${ringNameAt(dist)}`
    : rest.x < SHEET.teeX - 90 ? 'RESTS: GUARD' : 'RESTS: BACK OF THE HOUSE';
  const tagW = ctx.measureText(where).width + 90;
  ctx.font = `800 11px ${FONT}`;
  const w = ctx.measureText(where).width + 22;
  const tx = Math.min(rest.x + 20, STAGE.width - w - 14);
  const ty = Math.max(SHEET.top + 18, rest.y - 34);
  ctx.fillStyle = 'rgba(8,22,40,0.88)';
  roundRect(ctx, tx, ty - 12, w, 24, 7); ctx.fill();
  label(ctx, where, tx + w / 2, ty + 0.5, 11, '#ffffff', 'center', 800);
  void tagW; void weight;
}

export function drawIceSpray(ctx, particles) {
  for (const p of particles) {
    ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}

// Top scoreboard: title, per-end scores, totals, end and hammer.
// The hammer is drawn as an actual hammer beside its owner's name.
export function drawScoreboard(ctx, state) {
  ctx.fillStyle = 'rgba(7,19,36,0.96)';
  ctx.fillRect(0, 0, STAGE.width, 104);
  label(ctx, 'FROSTLINE CURLING CLUB', 22, 34, 23, '#ffffff', 'left', 900);
  label(ctx, `${state.modeLabel} · ${state.difficultyLabel}`, 22, 70, 14, '#8fb8d8', 'left', 700);

  // End-by-end grid.
  const gridX = 436, cellW = 46, rowH = 26, gridY = 10;
  label(ctx, 'END', gridX - 8, gridY + rowH / 2, 11, '#8fb8d8', 'right', 800);
  for (let e = 0; e < state.scoreGrid[0].length; e++) {
    const x = gridX + e * cellW;
    const current = e === state.end - 1 && !state.matchOver;
    ctx.fillStyle = current ? 'rgba(255,183,3,0.28)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x, gridY, cellW - 3, rowH, 4); ctx.fill();
    label(ctx, String(e + 1), x + (cellW - 3) / 2, gridY + rowH / 2 + 0.5, 13, current ? '#ffd166' : '#cfe6f5', 'center', 800);
  }
  TEAMS.forEach((team, ti) => {
    const y = gridY + (ti + 1) * (rowH + 2);
    ctx.fillStyle = team.stone;
    ctx.beginPath(); ctx.arc(gridX - 52, y + rowH / 2, 9, 0, Math.PI * 2); ctx.fill();
    label(ctx, team.short, gridX - 38, y + rowH / 2 + 0.5, 13, '#ffffff', 'left', 900);
    if (state.hammer === ti) drawHammer(ctx, gridX - 70, y + rowH / 2);
    for (let e = 0; e < state.scoreGrid[ti].length; e++) {
      const x = gridX + e * cellW;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      roundRect(ctx, x, y, cellW - 3, rowH, 4); ctx.fill();
      const v = state.scoreGrid[ti][e];
      if (v !== null && v !== undefined) {
        label(ctx, String(v), x + (cellW - 3) / 2, y + rowH / 2 + 0.5, 15,
          v > 0 ? '#ffd166' : '#7d99b5', 'center', 900);
      }
    }
    const totalX = gridX + state.scoreGrid[ti].length * cellW + 6;
    ctx.fillStyle = team.stoneDark;
    roundRect(ctx, totalX, y - 1, 56, rowH + 2, 5); ctx.fill();
    label(ctx, String(state.totals[ti]), totalX + 28, y + rowH / 2 + 0.5, 19, '#ffffff', 'center', 900);
  });
  label(ctx, 'TOTAL', gridX + state.scoreGrid[0].length * cellW + 34, gridY + rowH / 2, 11, '#8fb8d8', 'center', 800);

  // End, hammer and lying shot, spelled out on the right.
  const rx = STAGE.width - 18;
  label(ctx, state.matchOver ? 'MATCH OVER' : `END ${state.end} OF ${state.endsTotal}`,
    rx, 26, 21, '#ffd166', 'right', 900);
  const hammerTeam = TEAMS[state.hammer];
  label(ctx, `HAMMER: ${hammerTeam.name} (last stone)`, rx, 58, 15, hammerTeam.handle, 'right', 800);
  if (state.lying) {
    const lt = TEAMS[state.lying.team];
    label(ctx, `LYING ${state.lying.points} — ${lt.name}`, rx, 84, 14, '#cfe6f5', 'right', 700);
  } else {
    label(ctx, 'HOUSE IS EMPTY', rx, 84, 14, '#7d99b5', 'right', 700);
  }
}

function drawHammer(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#c98d4b';
  ctx.fillRect(-1.6, -2, 3.2, 11);
  ctx.fillStyle = '#e8eef4';
  roundRect(ctx, -6, -8, 12, 6.5, 2); ctx.fill();
  ctx.restore();
}

// Bottom control bar: whose stone, stones left as mini stones,
// shot presets, weight meter, curl handle, and the sweep call.
export function drawControlBar(ctx, state) {
  ctx.fillStyle = 'rgba(7,19,36,0.96)';
  ctx.fillRect(0, 616, STAGE.width, 104);
  const team = TEAMS[state.turn];
  ctx.fillStyle = team.stone;
  ctx.beginPath(); ctx.arc(38, 668, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(38, 668, 7, 0, Math.PI * 2); ctx.fill();
  label(ctx, state.turnLabel, 66, 652, 19, '#ffffff', 'left', 900);
  label(ctx, state.hintLabel, 66, 684, 14, '#8fb8d8', 'left', 600);

  // Stones remaining for both teams.
  TEAMS.forEach((t, ti) => {
    const baseX = 470 + ti * 190;
    label(ctx, t.short, baseX, 668, 13, t.handle, 'left', 900);
    for (let i = 0; i < 8; i++) {
      const x = baseX + 40 + i * 18;
      const left = i < state.stonesLeft[ti];
      ctx.fillStyle = left ? t.stone : 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(x, 668, 7, 0, Math.PI * 2); ctx.fill();
      if (left) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.arc(x, 668, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  });

  if (state.phase === 'aim' && state.humanTurn) {
    // Shot presets.
    SHOT_PRESETS.forEach((preset, i) => {
      const x = 880 + i * 94;
      const active = state.preset === preset.id;
      ctx.fillStyle = active ? '#ffb703' : 'rgba(255,255,255,0.1)';
      roundRect(ctx, x, 634, 88, 66, 9); ctx.fill();
      label(ctx, `${preset.key} ${preset.name}`, x + 44, 656, 14,
        active ? '#3a2800' : '#eaf4fb', 'center', 900);
      label(ctx, preset.blurb.split(' ').slice(0, 3).join(' '), x + 44, 682, 10,
        active ? '#6b4d00' : '#8fb8d8', 'center', 600);
    });
  } else if (state.phase === 'sliding') {
    const sweepW = 368;
    ctx.fillStyle = state.sweeping ? '#ffb703' : 'rgba(255,255,255,0.12)';
    roundRect(ctx, 880, 634, sweepW, 66, 9); ctx.fill();
    label(ctx, state.sweeping ? 'SWEEPING — STONE CARRIES' : 'HOLD MOUSE / SPACE TO SWEEP',
      880 + sweepW / 2, 668, 15, state.sweeping ? '#3a2800' : '#eaf4fb', 'center', 900);
  } else {
    label(ctx, state.bannerSmall || '', 1064, 668, 15, '#cfe6f5', 'center', 700);
  }
}

// Weight and curl readouts floating by the hack while aiming.
export function drawWeightMeter(ctx, state) {
  if (state.phase !== 'aim' || !state.humanTurn) return;
  const x = 224, y = 140, w = 268, h = 92;
  ctx.fillStyle = 'rgba(8,22,40,0.88)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  label(ctx, 'WEIGHT', x + 14, y + 15, 10, '#8fb8d8', 'left', 800);
  const frac = (state.weight - PHYSICS.minWeight) / (PHYSICS.maxWeight - PHYSICS.minWeight);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x + 14, y + 24, w - 28, 11, 5); ctx.fill();
  const grad = ctx.createLinearGradient(x + 14, 0, x + w - 14, 0);
  grad.addColorStop(0, '#2fd4de'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#ff5a6e');
  ctx.fillStyle = grad;
  roundRect(ctx, x + 14, y + 24, Math.max(11, (w - 28) * frac), 11, 5); ctx.fill();
  // Tick marks: guard, draw, takeout weights.
  for (const [wgt, name] of [[284, 'GUARD'], [316, 'DRAW'], [492, 'HIT']]) {
    const tx = x + 14 + (w - 28) * (wgt - PHYSICS.minWeight) / (PHYSICS.maxWeight - PHYSICS.minWeight);
    ctx.fillStyle = '#fff';
    ctx.fillRect(tx - 1, y + 22, 2, 15);
    label(ctx, name, tx, y + (name === 'DRAW' ? 52 : 45), 8, '#cfe6f5', 'center', 800);
  }
  const curlText = state.curl > 0 ? 'CURL: IN-TURN ↷ (Q/E)' : 'CURL: OUT-TURN ↶ (Q/E)';
  label(ctx, curlText, x + w - 14, y + 15, 10, '#ffd166', 'right', 800);
  label(ctx, 'mouse aim · W/S weight · SPACE deliver', x + w / 2, y + 60, 8.5, '#8fb8d8', 'center', 600);
}

export function drawBanner(ctx, text, sub, colour = '#ffffff') {
  ctx.font = `900 46px ${FONT}`;
  const titleW = ctx.measureText(text).width;
  ctx.font = `700 17px ${FONT}`;
  const subW = sub ? ctx.measureText(sub).width : 0;
  const w = Math.max(titleW, subW) + 56;
  const x = Math.max(36, 560 - w / 2), y = 196;
  ctx.fillStyle = 'rgba(7,19,36,0.88)';
  roundRect(ctx, x, y, w, sub ? 112 : 80, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,3,0.7)';
  ctx.lineWidth = 2; ctx.stroke();
  label(ctx, text, x + w / 2, y + 40, 46, colour, 'center', 900);
  if (sub) label(ctx, sub, x + w / 2, y + 84, 17, '#cfe6f5', 'center', 700);
}

export function drawHelpOverlay(ctx) {
  ctx.fillStyle = 'rgba(5,14,28,0.92)';
  roundRect(ctx, 240, 140, 800, 440, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,3,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, 'HOW TO PLAY FROSTLINE CURLING', 640, 182, 27, '#ffd166', 'center', 900);
  const rows = [
    ['AIM', 'Move the mouse — the dotted line is the skip\u2019s read of the shot.'],
    ['WEIGHT', 'W / S or mouse wheel. Guard 284 · Draw 316 · Takeout 492.'],
    ['CURL', 'Q / E flips the handle. The stone bends late as it slows.'],
    ['DELIVER', 'SPACE or click. 1–4 call Draw, Guard, Freeze, Takeout.'],
    ['SWEEP', 'Hold mouse / SPACE while it slides: less drag, straighter line,'],
    ['', 'and the brush trail shows exactly where you swept.'],
    ['SCORING', 'Only the team closest to the button scores, one per stone'],
    ['', 'closer than the opponent\u2019s best. Hammer = last stone.'],
    ['RULES', 'Free guards cannot be removed in the first four stones.'],
    ['MATCH', '6 ends, 8 stones each. Tied? An extra end decides it.'],
    ['KEYS', 'T two-player hotseat · D difficulty · M mute · R restart · H help'],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, 292, 232 + i * 31, 16, '#2fd4de', 'left', 900);
    label(ctx, v, 420, 232 + i * 31, 16, '#eaf4fb', 'left', 600);
  });
}

export function drawShotClock(ctx, state) {
  if (!state.lying) return;
  const team = TEAMS[state.lying.team];
  const x = SHEET.teeX, y = SHEET.top + 22;
  ctx.fillStyle = 'rgba(8,22,40,0.85)';
  roundRect(ctx, x - 92, y - 13, 184, 26, 8); ctx.fill();
  label(ctx, `${team.name} LYING ${state.lying.points}`, x, y + 0.5, 12, team.handle, 'center', 900);
}

export { distanceToButton };

// Spectators along both boards, flags up for the home rink.
export function drawCrowd(ctx, time) {
  const colours = ['#ff8b99', '#5fe3ec', '#ffd166', '#c39bff', '#7fd0a8', '#f4f9fc'];
  let seed = 987654;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 110; i++) {
    const x = 24 + rand() * (STAGE.width - 48);
    const top = i % 2 === 0;
    const y = top ? 108 + rand() * 4 : 606 + rand() * 4;
    const bob = Math.sin(time / 300 + i * 1.7) * 1.1;
    ctx.fillStyle = colours[i % colours.length];
    ctx.beginPath(); ctx.arc(x, y + bob, 3.1, 0, Math.PI * 2); ctx.fill();
    if (i % 17 === 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      line(ctx, x, y + bob, x, y + bob - 11);
      ctx.fillStyle = i % 34 === 0 ? '#c6283c' : '#0e7c86';
      ctx.beginPath();
      ctx.moveTo(x, y + bob - 11);
      ctx.lineTo(x + 9, y + bob - 8.4);
      ctx.lineTo(x, y + bob - 5.8);
      ctx.fill();
    }
  }
}

// Broadcast zoom: the house magnified in the corner so every stone
// around the button can be read while the full sheet stays in view.
export function drawHouseZoom(ctx, stones, countingIds) {
  const x = 36, y = 404, w = 248, h = 186;
  ctx.fillStyle = 'rgba(7,19,36,0.92)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,3,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, 'HOUSE ZOOM', x + w / 2, y + 13, 10, '#ffd166', 'center', 900);
  const cx = x + w / 2, cy = y + 118, scale = 0.6;
  const ringColours = ['#2b6cb0', '#f4f9fc', '#c6283c', '#f7f7f2'];
  SHEET.rings.forEach((ring, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath(); ctx.arc(cx, cy, ring.radius * scale, 0, Math.PI * 2); ctx.fill();
  });
  ctx.strokeStyle = 'rgba(20,50,80,0.4)'; ctx.lineWidth = 1;
  line(ctx, cx - 76, cy, cx + 76, cy);
  line(ctx, cx, cy - 68, cx, cy + 68);
  for (const stone of stones) {
    if (stone.out) continue;
    const dx = (stone.x - SHEET.teeX) * scale;
    const dy = (stone.y - SHEET.centreY) * scale;
    if (Math.abs(dx) > 84 || Math.abs(dy) > 66) continue;
    drawStone(ctx, { ...stone, x: cx + dx, y: cy + dy }, {
      counting: countingIds ? countingIds.get(stone.id) : undefined,
    });
  }
}

// The measure: umpire's line from the button to the closest stones,
// distances called out when an end is too close to eyeball.
export function drawMeasure(ctx, ranked) {
  if (!ranked || ranked.length < 2) return;
  const [first, second] = ranked;
  for (const [stone, tag, dy] of [[first, 'SHOT', -24], [second, '2ND', 24]]) {
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    line(ctx, SHEET.teeX, SHEET.centreY, stone.x, stone.y);
    ctx.setLineDash([]);
    const dist = Math.round(Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY));
    const mx = (SHEET.teeX + stone.x) / 2, my = (SHEET.centreY + stone.y) / 2 + dy;
    ctx.fillStyle = 'rgba(8,22,40,0.9)';
    roundRect(ctx, mx - 34, my - 10, 68, 20, 6); ctx.fill();
    label(ctx, `${tag} ${dist}`, mx, my + 0.5, 10, '#ffd166', 'center', 900);
  }
  ctx.fillStyle = '#ffb703';
  ctx.beginPath(); ctx.arc(SHEET.teeX, SHEET.centreY, 4.5, 0, Math.PI * 2); ctx.fill();
}

// Tour standings card: the ladder, who is beaten, who is next,
// and where the challenger stands on points.
export function drawTourStandings(ctx, rows, rival) {
  const x = 36, y = 132, w = 296, h = 222;
  ctx.fillStyle = 'rgba(7,19,36,0.93)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,3,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, 'FROSTLINE TOUR — ROAD TO THE TROPHY', x + w / 2, y + 15, 10.5, '#ffd166', 'center', 900);
  rows.slice(0, 7).forEach((row, i) => {
    const ry = y + 48 + i * 23;
    if (row.you) {
      ctx.fillStyle = 'rgba(198,40,60,0.35)';
      roundRect(ctx, x + 7, ry - 8, w - 14, 16, 5); ctx.fill();
    } else if (row.current) {
      ctx.fillStyle = 'rgba(14,124,134,0.4)';
      roundRect(ctx, x + 7, ry - 8, w - 14, 16, 5); ctx.fill();
    }
    label(ctx, `${i + 1}. ${row.name}`, x + 13, ry, 10.5,
      row.beaten ? '#7d99b5' : '#ffffff', 'left', row.you || row.current ? 900 : 700);
    label(ctx, row.beaten ? 'BEATEN' : row.current ? 'NEXT' : `${row.points} PTS`,
      x + w - 13, ry, 9.5, row.beaten ? '#7fd0a8' : row.current ? '#5fe3ec' : '#cfe6f5', 'right', 800);
  });
  label(ctx, `Next: ${rival.name}, ${rival.title}`,
    x + w / 2, y + h - 11, 9.5, '#8fb8d8', 'center', 700);
}

// Broadcast ticker along the bottom of the sheet.
export function drawCommentaryTicker(ctx, text) {
  if (!text) return;
  ctx.font = `700 12px ${FONT}`;
  const w = Math.min(ctx.measureText(text).width + 86, 820);
  const x = (STAGE.width - w) / 2, y = 560;
  ctx.fillStyle = 'rgba(7,19,36,0.88)';
  roundRect(ctx, x, y, w, 24, 8); ctx.fill();
  ctx.fillStyle = '#c6283c';
  roundRect(ctx, x, y, 52, 24, 8); ctx.fill();
  label(ctx, 'LIVE', x + 26, y + 12.5, 10.5, '#ffffff', 'center', 900);
  label(ctx, text, x + 62, y + 12.5, 12, '#eaf4fb', 'left', 700);
}

// Rival skip badge: portrait disc, name, title and ice condition.
export function drawRivalBadge(ctx, rival, ice) {
  const x = 516, y = 132, w = 308, h = 68;
  ctx.fillStyle = 'rgba(7,19,36,0.92)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(95,227,236,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = rival.colour;
  ctx.beginPath(); ctx.arc(x + 27, y + 27, 18, 0, Math.PI * 2); ctx.fill();
  const initials = rival.name.split(' ').map((s) => s[0]).join('');
  label(ctx, initials, x + 27, y + 27.5, 14, '#081120', 'center', 900);
  label(ctx, `${rival.name}`, x + 54, y + 16, 13, '#ffffff', 'left', 900);
  label(ctx, `${rival.title} · TEAL SKIP`, x + 54, y + 31, 9.5, '#5fe3ec', 'left', 800);
  label(ctx, `${ice.name} · ${ice.note.split('—')[0].trim()}`, x + 54, y + 46, 9, '#ffd166', 'left', 700);
}

// Ghost of the last delivery's path, for the replay read.
export function drawReplayGhost(ctx, path) {
  if (!path || path.length < 2) return;
  ctx.strokeStyle = 'rgba(255,183,3,0.55)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([2, 6]);
  ctx.beginPath();
  path.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.stroke();
  ctx.setLineDash([]);
  const end = path[path.length - 1];
  label(ctx, 'REPLAY', end.x, end.y - 26, 9, '#ffb703', 'center', 900);
}

// The opposing skip thinking out loud: how many simulated lines the
// search read, and the call it settled on. Shown while the AI aims.
export function drawSkipThought(ctx, rival, lines, call) {
  const x = 700, y = 216, w = 330, h = 74;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = rival.colour; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + w - 70, y + h - 2);
  ctx.lineTo(x + w - 34, y + h + 30);
  ctx.lineTo(x + w - 118, y + h - 2);
  ctx.closePath(); ctx.fill();
  label(ctx, `${rival.name} is reading the house…`, x + 20, y + 24, 16, '#12314e', 'left', 900);
  label(ctx, `Simulated ${lines} lines — ${call}`, x + 20, y + 52, 14, '#3d647f', 'left', 700);
}
