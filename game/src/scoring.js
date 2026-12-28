// End scoring and match bookkeeping, by the real rules:
// only the team with the stone closest to the button scores,
// one point for each of its stones closer than the opponent's best.
// The hammer passes to the team that did not score; a blank end
// keeps the hammer where it is.

import { SHEET, MATCH, isInHouse } from './config.js';

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
}

export function stonesInHouse(stones) {
  return stones
    .filter((s) => !s.out && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

export function scoreEnd(stones) {
  const ranked = stonesInHouse(stones);
  if (ranked.length === 0) {
    return { scoringTeam: -1, points: 0, ranked, counting: [] };
  }
  const scoringTeam = ranked[0].team;
  const counting = [];
  for (const stone of ranked) {
    if (stone.team !== scoringTeam) break;
    counting.push(stone);
  }
  return { scoringTeam, points: counting.length, ranked, counting };
}

// Who is lying shot right now, and how many they would score if the
// end stopped here. Shown live so every stone has visible stakes.
export function lyingShot(stones) {
  const { scoringTeam, points } = scoreEnd(stones);
  if (scoringTeam < 0) return null;
  return { team: scoringTeam, points };
}

export function nextHammer(currentHammer, endResult) {
  if (endResult.scoringTeam < 0) return currentHammer; // blank: hammer stays
  return 1 - endResult.scoringTeam;
}

export function matchWinner(totals, endsPlayed) {
  if (endsPlayed < MATCH.ends) return -1;
  if (totals[0] === totals[1]) return -2; // tied: play an extra end
  return totals[0] > totals[1] ? 0 : 1;
}
