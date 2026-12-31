// The Frostline Tour: eight rival skips between you and the club
// trophy, each with a personality the AI actually plays — the
// freezer who never takes out, the peeler who hits everything,
// the glacier who draws to the button all day. Beat one to climb
// the standings; the trophy needs the whole ladder.

export const RIVAL_SKIPS = [
  { name: 'Pippa Lark', title: 'the Corner Guard', style: 'guard', difficulty: 0,
    taunt: '"Top of the house is mine, darling."', colour: '#2fd4de' },
  { name: 'Old Tam Reid', title: 'the Freezer', style: 'freeze', difficulty: 0,
    taunt: '"Kiss it gentle. That is the whole game."', colour: '#7fd0a8' },
  { name: 'Marta Voss', title: 'the Glacier', style: 'draw', difficulty: 1,
    taunt: '"I do not miss the four-foot. Ever."', colour: '#5fe3ec' },
  { name: 'Dario Flint', title: 'the Peeler', style: 'takeout', difficulty: 1,
    taunt: '"Your guard? Gone. Your shot? Gone."', colour: '#ffb703' },
  { name: 'Ines Halvorsen', title: 'the Surgeon', style: 'freeze', difficulty: 1,
    taunt: '"Every stone has exactly one right place."', colour: '#c39bff' },
  { name: 'Kazuo Mori', title: 'the Metronome', style: 'draw', difficulty: 2,
    taunt: '"Same weight. Same line. Same result."', colour: '#ff8b99' },
  { name: 'Ruth Callahan', title: 'the Hammer', style: 'takeout', difficulty: 2,
    taunt: '"Last stone is the only stone that matters."', colour: '#ffd166' },
  { name: 'Elsa Frostline', title: 'the Founder', style: 'balanced', difficulty: 2,
    taunt: '"I built this rink. Come and take it."', colour: '#ffffff' },
];

export function makeTourState() {
  return {
    rung: 2,               // Marta Voss is the current opponent
    wins: 2,
    losses: 0,
    points: 14,
    beaten: [true, true, false, false, false, false, false, false],
  };
}

export function currentRival(tour) {
  return RIVAL_SKIPS[Math.min(tour.rung, RIVAL_SKIPS.length - 1)];
}

export function tourStandings(tour) {
  const rows = RIVAL_SKIPS.map((rival, i) => ({
    name: rival.name,
    title: rival.title,
    points: 10 + i * 3 - (tour.beaten[i] ? 6 : 0),
    beaten: tour.beaten[i],
    current: i === tour.rung,
  }));
  rows.push({ name: 'YOU — Crimson Skip', title: 'the Challenger', points: tour.points, beaten: false, current: false, you: true });
  return rows.sort((a, b) => b.points - a.points);
}

export function recordTourResult(tour, won) {
  const next = { ...tour, beaten: [...tour.beaten] };
  if (won) {
    next.wins++;
    next.points += 6;
    next.beaten[next.rung] = true;
    if (next.rung < RIVAL_SKIPS.length - 1) next.rung++;
  } else {
    next.losses++;
    next.points += 1;
  }
  return next;
}

export function tourComplete(tour) {
  return tour.beaten.every(Boolean);
}

// Ice changes character between ends, as it does in a real rink:
// a fresh scrape runs fast, a worn sheet grabs and curls more.
// The skip reads the badge and adjusts weight before calling.
export const ICE_CONDITIONS = [
  { id: 'fast', name: 'FAST ICE', frictionFactor: 0.88, curlFactor: 0.9,
    note: 'fresh scrape — stones run long, take weight off' },
  { id: 'true', name: 'TRUE ICE', frictionFactor: 1.0, curlFactor: 1.0,
    note: 'honest ice — the called weight is the thrown weight' },
  { id: 'heavy', name: 'HEAVY ICE', frictionFactor: 1.13, curlFactor: 1.22,
    note: 'worn sheet — stones grab, curl bites late and hard' },
];

export function iceForEnd(end) {
  return ICE_CONDITIONS[(end - 1) % ICE_CONDITIONS.length];
}
