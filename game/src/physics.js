// Stone physics: ice drag, the curl that gives the sport its name,
// granite-on-granite collisions, and the projected line the skip reads
// before calling weight. Pure functions, shared by the live game,
// the aim preview and the AI's shot search.

import { SHEET, PHYSICS } from './config.js';

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0,
    angle: 0, spin: 0, moving: false, out: false,
    id: Math.random().toString(36).slice(2, 8),
  };
}

export function releaseStone(stone, aimAngle, weight, curlDirection) {
  stone.vx = Math.cos(aimAngle) * weight;
  stone.vy = Math.sin(aimAngle) * weight;
  stone.spin = curlDirection;
  stone.moving = true;
  stone.out = false;
  return stone;
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One physics step for every stone on the sheet. Curl bites hardest
// as the stone slows, which is why a draw bends late and a takeout
// thrown with the same handle runs almost straight.
export function stepStones(stones, dt, sweeping, events) {
  const r = SHEET.stoneRadius;
  for (const s of stones) {
    if (s.out || !s.moving) continue;
    const speed = stoneSpeed(s);
    if (speed <= PHYSICS.stopSpeed) {
      s.vx = 0; s.vy = 0; s.moving = false;
      continue;
    }
    const swept = sweeping && s === sweeping.stone;
    const drag = (swept ? PHYSICS.sweptFriction : PHYSICS.friction) * PHYSICS.iceFactor;
    const ux = s.vx / speed, uy = s.vy / speed;
    // Curl: perpendicular acceleration, stronger at low speed.
    const curlScale = Math.min(1.6, 300 / Math.max(speed, 90));
    const curl = s.spin * PHYSICS.curlAccel * PHYSICS.curlFactor * curlScale *
      (swept ? PHYSICS.sweptCurlFactor : 1);
    s.vx += (-uy * curl - ux * drag) * dt;
    s.vy += (ux * curl - uy * drag) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * (0.6 + speed / 260);
    if (s.x > SHEET.backLineX + 46 || s.x < SHEET.left - 30 ||
        s.y < SHEET.top + 8 || s.y > SHEET.bottom - 8) {
      s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
      if (events) events.push({ type: 'out', stone: s });
    }
  }
  resolveStoneCollisions(stones, events);
  // A stone nudged by a collision may have crossed a boundary.
  for (const s of stones) {
    if (!s.out && (s.x > SHEET.backLineX + 46 || s.y < SHEET.top + 8 || s.y > SHEET.bottom - 8)) {
      s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
      if (events) events.push({ type: 'out', stone: s });
    }
  }
  return stones.some((s) => s.moving && !s.out);
}

// Equal-mass elastic collisions with a whisper of energy loss.
// The struck stone takes the line of centres; the shooter keeps
// the tangent — the roll that makes a hit-and-roll possible.
export function resolveStoneCollisions(stones, events) {
  const minDist = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.out) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * PHYSICS.restitution;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
      b.moving = true;
      b.spin = a.spin * 0.35;
      if (events && rel > 26) {
        events.push({
          type: 'clack', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
          power: Math.min(1, rel / 420), a, b,
        });
      }
    }
  }
}

// The skip's read: simulate the called shot on an empty sheet and
// return the dotted line plus where the stone would come to rest.
export function projectShotLine(aimAngle, weight, curlDirection) {
  const ghost = makeStone(0, SHEET.hackX + 26, SHEET.centreY);
  releaseStone(ghost, aimAngle, weight, curlDirection);
  const points = [{ x: ghost.x, y: ghost.y }];
  const stones = [ghost];
  let guard = 0;
  while (ghost.moving && guard++ < 1400) {
    stepStones(stones, 1 / 60, null, null);
    if (guard % 7 === 0) points.push({ x: ghost.x, y: ghost.y });
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, rest: { x: ghost.x, y: ghost.y }, out: ghost.out };
}

// Full simulation on cloned stones, used by the AI to grade a
// candidate shot before throwing it. Sweeping is modelled as a
// short burst of reduced drag while the stone crosses mid-sheet.
export function simulateShot(stones, team, aimAngle, weight, curlDirection, sweepBoost) {
  const clones = stones.filter((s) => !s.out).map((s) => ({ ...s, moving: false, vx: 0, vy: 0 }));
  const thrown = makeStone(team, SHEET.hackX + 26, SHEET.centreY);
  releaseStone(thrown, aimAngle, weight, curlDirection);
  clones.push(thrown);
  let guard = 0;
  while (guard++ < 1600) {
    const sweeping = sweepBoost && thrown.x > 610 && thrown.x < 770
      ? { stone: thrown } : null;
    if (!stepStones(clones, 1 / 60, sweeping, null)) break;
  }
  return { stones: clones, thrown };
}
