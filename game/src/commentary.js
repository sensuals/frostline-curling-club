// Play-by-play from the booth above the sheet. Every call, sweep,
// takeout and measure gets a line, so the match reads like a
// broadcast instead of a physics demo.

const LINES = {
  drawCalled: [
    'The skip taps the button — draw weight, sweepers ready.',
    'Draw called. The whole rink holds its breath.',
    'They want it buried behind the guard. Weight is everything.',
  ],
  guardCalled: [
    'Guard called — top of the house, protect the count.',
    'A guard goes up. That is a wall the other skip must climb.',
  ],
  freezeCalled: [
    'Freeze called! Die right against shot stone.',
    'The hardest shot in the book — kiss it and stay.',
  ],
  takeoutCalled: [
    'Takeout called — peel it out, HARD!',
    'The skip wants granite on granite. Here it comes!',
  ],
  sweeping: [
    'SWEEP! HARD! The line is straightening!',
    'Brooms down — they are dragging it past the guard!',
    'Hurry hard! Every brush stroke is a foot of carry!',
  ],
  takeoutLanded: [
    'BOOM — shot stone is gone and the shooter rolls safe!',
    'Clean takeout! The house belongs to them now.',
  ],
  lyingOne: [
    'Lying one. The hammer still to come, though.',
    'One counting. Steal is on if the last stone misses.',
  ],
  lyingMany: [
    'That is a crooked number building in the house!',
    'Multiple counting — the end is slipping away.',
  ],
  blankEnd: [
    'Blank end. The hammer stays, and so does the tension.',
  ],
  measure: [
    'Too close to call — bring out the measure!',
    'The umpire kneels with the measure. Silence on the sheet.',
  ],
  steal: [
    'A STEAL! Scoring without the hammer!',
  ],
  lastStone: [
    'Last stone of the end. Everything rides on this delivery.',
  ],
};

let lineIndex = 0;
function pick(pool) {
  lineIndex = (lineIndex + 1) % pool.length;
  return pool[lineIndex];
}

export function commentaryForCall(kind) {
  const map = {
    draw: LINES.drawCalled, guard: LINES.guardCalled,
    freeze: LINES.freezeCalled, takeout: LINES.takeoutCalled,
  };
  return pick(map[kind] || LINES.drawCalled);
}

export function commentaryForSweep() { return pick(LINES.sweeping); }
export function commentaryForTakeout() { return pick(LINES.takeoutLanded); }
export function commentaryForMeasure() { return pick(LINES.measure); }
export function commentaryForLastStone() { return pick(LINES.lastStone); }

export function commentaryForLying(points, teamName) {
  if (points >= 3) return `${teamName} lying ${points}! ${pick(LINES.lyingMany)}`;
  if (points === 2) return `${teamName} lying two — pressure on the hammer.`;
  if (points === 1) return `${teamName} ${pick(LINES.lyingOne)}`;
  return 'House empty. First stone in sets the terms.';
}

export function commentaryForEnd(result, hammerTeam) {
  if (result.scoringTeam < 0) return pick(LINES.blankEnd);
  const stole = result.scoringTeam !== hammerTeam;
  if (stole) return `${pick(LINES.steal)} ${result.points} on the board.`;
  return `Hammer converted for ${result.points}. Textbook end.`;
}
