// The opposing skip. It reads the house the way a curler does —
// who is lying shot, where the guards sit, whether it holds the
// hammer, how many stones are left — then searches real simulated
// shots (draws, guards, freezes and takeouts) and throws the one
// that leaves it best off, with human error scaled by difficulty.

import { SHEET, MATCH, isGuard } from './config.js';
import { simulateShot } from './physics.js';
import { scoreEnd, distanceToButton, stonesInHouse } from './scoring.js';

// Grade a resting position from `team`'s point of view.
// Points now, shot stone, guards that protect a count, and stones
// buried behind cover all carry weight; giving up a steal hurts.
export function evaluatePosition(stones, team, context) {
  const foe = 1 - team;
  const result = scoreEnd(stones);
  let value = 0;
  if (result.scoringTeam === team) value += 3.2 * result.points;
  if (result.scoringTeam === foe) value -= 3.2 * result.points;

  const ranked = stonesInHouse(stones);
  ranked.forEach((stone, i) => {
    const closeness = Math.max(0, 1 - distanceToButton(stone) / 125);
    const worth = (1.5 - i * 0.22) * closeness;
    value += stone.team === team ? worth : -worth;
  });

  const guards = stones.filter((s) => !s.out && isGuard(s));
  const myGuards = guards.filter((s) => s.team === team);
  const foeGuards = guards.filter((s) => s.team === foe);
  // A guard is gold when you are counting, a nuisance when they are.
  if (result.scoringTeam === team && context.stonesLeft > 0) value += myGuards.length * 0.85;
  if (result.scoringTeam === foe && context.stonesLeft > 0) value -= foeGuards.length * 0.85;
  value += myGuards.length * 0.18 - foeGuards.length * 0.18;

  // With the hammer and stones running out, blanking beats a steal.
  if (context.hammer === team && context.stonesLeft <= 2 && result.scoringTeam === foe) {
    value -= 1.6;
  }
  // Last stone of the end: the score is the whole story.
  if (context.stonesLeft === 0) {
    if (result.scoringTeam === team) value += 2.4 * result.points;
    if (result.scoringTeam === foe) value -= 2.4 * result.points;
    if (result.scoringTeam < 0 && context.hammer === team) value += 0.7;
  }
  return value;
}

function aimAtPoint(x, y) {
  return Math.atan2(y - SHEET.centreY, x - (SHEET.hackX + 26));
}

// Candidate lines a skip would actually call: draws to spots in the
// house, guards in front of counting stones, freezes on shot stone,
// and takeouts aimed through the opponent's best stones.
export function candidateShots(stones, team, context) {
  const foe = 1 - team;
  const candidates = [];
  const add = (kind, aimAngle, weight, curl, label) =>
    candidates.push({ kind, aimAngle, weight, curl, label });

  for (const curl of [1, -1]) {
    // Draws: button, top four, back four, either side of the tee.
    for (const [tx, ty, w] of [
      [SHEET.teeX, SHEET.centreY - curl * 34, 318],
      [SHEET.teeX - 34, SHEET.centreY - curl * 30, 306],
      [SHEET.teeX + 40, SHEET.centreY - curl * 36, 330],
      [SHEET.teeX - 6, SHEET.centreY + 52 - curl * 20, 314],
      [SHEET.teeX - 6, SHEET.centreY - 52 - curl * 20, 314],
    ]) add('draw', aimAtPoint(tx, ty), w, curl, 'draw to the house');
    // Guards: centre guard and corner guards.
    for (const gy of [-58, 0, 58]) {
      add('guard', aimAtPoint(884, SHEET.centreY + gy - curl * 26), 286, curl, 'guard out front');
    }
  }

  const ranked = stonesInHouse(stones);
  const foeStones = ranked.filter((s) => s.team === foe);
  const myStones = ranked.filter((s) => s.team === team);
  for (const target of foeStones.slice(0, 3)) {
    for (const curl of [1, -1]) {
      // Takeout: hit it full and roll the shooter to the side.
      add('takeout', aimAtPoint(target.x, target.y - curl * 10), 498, curl, 'takeout on shot stone');
      add('takeout', aimAtPoint(target.x, target.y - curl * 16), 452, curl, 'hit and roll');
      // Freeze: die right against it.
      add('freeze', aimAtPoint(target.x - 34, target.y - curl * 22), 330, curl, 'freeze to shot stone');
    }
  }
  // Protect our count: guard directly in front of our best stone.
  if (myStones.length && scoreEnd(stones).scoringTeam === team) {
    const best = myStones[0];
    for (const curl of [1, -1]) {
      add('guard', aimAtPoint(best.x - 128, best.y - curl * 24), 288, curl, 'guard the count');
    }
  }
  // Early stones with an empty house: put one in play, don't blank.
  if (context.thrownThisEnd < 4 && ranked.length === 0) {
    add('draw', aimAtPoint(SHEET.teeX - 20, SHEET.centreY - 30), 310, 1, 'first stone in the house');
  }
  return candidates;
}

export function chooseAiShot(stones, team, context, difficulty, random) {
  const foe = 1 - team;
  const before = evaluatePosition(stones, team, context);
  let best = null;
  const candidates = candidateShots(stones, team, context);
  // Widen the search with jittered variants until the budget is spent.
  const pool = [...candidates];
  while (pool.length < difficulty.search && candidates.length) {
    const base = candidates[Math.floor(random() * candidates.length)];
    pool.push({
      ...base,
      aimAngle: base.aimAngle + (random() - 0.5) * 0.02,
      weight: base.weight + (random() - 0.5) * 42,
    });
  }
  for (const shot of pool) {
    const { stones: after, thrown } = simulateShot(
      stones, team, shot.aimAngle, shot.weight, shot.curl, true);
    const stillInPlay = !thrown.out;
    let value = evaluatePosition(after, team, {
      ...context, stonesLeft: context.stonesLeft - 1,
    });
    if (!stillInPlay) value -= 1.1; // a wasted stone
    // Free-guard-zone fouls are never worth it.
    if (context.thrownThisEnd < MATCH.freeGuardStones) {
      const removedGuard = stones.some((s) => !s.out && s.team === foe && isGuard(s) &&
        after.find((c) => c.id === s.id)?.out);
      if (removedGuard) value -= 6;
    }
    value += (random() - 0.5) * 0.06; // break ties like a human
    if (!best || value > best.value) best = { ...shot, value, gain: value - before };
  }
  // Human error: the called shot is not quite the thrown shot.
  const thrownShot = {
    ...best,
    aimAngle: best.aimAngle + (random() * 2 - 1) * difficulty.aimError,
    weight: best.weight + (random() * 2 - 1) * difficulty.weightError,
  };
  return thrownShot;
}

export function describeAiCall(shot, teamName) {
  const calls = {
    draw: `${teamName} skip calls the draw — "weight's on you, sweepers ready!"`,
    guard: `${teamName} skip calls the guard — "top of the house, protect it!"`,
    freeze: `${teamName} skip calls the freeze — "kiss it and stay right there!"`,
    takeout: `${teamName} skip calls the takeout — "peel it out, HARD!"`,
  };
  return calls[shot.kind] || `${teamName} skip makes the call.`;
}
