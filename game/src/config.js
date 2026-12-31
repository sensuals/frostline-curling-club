// Frostline Curling Club — shared sheet geometry, teams and shot presets.
// The sheet is drawn from above, hack on the left, house on the right,
// compressed to a 1280x480 logical stage that scales to any desktop window.

export const STAGE = { width: 1280, height: 480 };

export const SHEET = {
  left: 26, right: 1254, top: 66, bottom: 422,
  centreY: 244,
  hackX: 118,
  nearHogX: 318,
  farHogX: 806,
  teeX: 1012,
  backLineX: 1136,
  stoneRadius: 17,
  // House rings, outside in: 12-foot, 8-foot, 4-foot, button.
  rings: [
    { radius: 118, name: '12-FOOT' },
    { radius: 80, name: '8-FOOT' },
    { radius: 42, name: '4-FOOT' },
    { radius: 14, name: 'BUTTON' },
  ],
};

export const TEAMS = [
  {
    id: 'crimson', name: 'CRIMSON', short: 'CRI',
    stone: '#c6283c', stoneDark: '#7e1424', handle: '#ff5a6e',
    kit: '#8e1f30', glow: 'rgba(255,90,110,0.55)',
  },
  {
    id: 'teal', name: 'TEAL', short: 'TEA',
    stone: '#0e7c86', stoneDark: '#084a52', handle: '#2fd4de',
    kit: '#0a5a63', glow: 'rgba(47,212,222,0.55)',
  },
];

// Weight is release speed in px/s. A draw that just reaches the tee
// leaves the hack near 315; a firm takeout leaves near 500.
export const PHYSICS = {
  friction: 56,          // px/s^2 of ice drag on an unswept stone
  sweptFriction: 38,     // sweeping melts a film of water: far less drag
  curlAccel: 4.6,        // sideways bite at full draw speed, px/s^2
  sweptCurlFactor: 0.45, // sweeping also straightens the line
  restitution: 0.93,     // granite on granite keeps almost all its pace
  stopSpeed: 4,
  iceFactor: 1.0,       // set per end: fast ice < 1, heavy ice > 1
  curlFactor: 1.0,
  minWeight: 175,
  maxWeight: 565,
};

export const SHOT_PRESETS = [
  { key: '1', id: 'draw', name: 'DRAW', weight: 316, blurb: 'die on the button' },
  { key: '2', id: 'guard', name: 'GUARD', weight: 284, blurb: 'sit in front of the house' },
  { key: '3', id: 'freeze', name: 'FREEZE', weight: 338, blurb: 'kiss their stone and stay' },
  { key: '4', id: 'takeout', name: 'TAKEOUT', weight: 492, blurb: 'blast their shot stone out' },
];

export const MATCH = {
  ends: 6,
  stonesPerTeam: 8,
  // Free-guard-zone protection lasts for the first four stones of an end.
  freeGuardStones: 4,
};

export const DIFFICULTIES = [
  { id: 'club', name: 'CLUB', aimError: 0.011, weightError: 17, search: 90 },
  { id: 'pro', name: 'PRO', aimError: 0.005, weightError: 8, search: 220 },
  { id: 'skip', name: 'SKIP', aimError: 0.0022, weightError: 3.5, search: 420 },
];

export function ringNameAt(distance) {
  for (let i = SHEET.rings.length - 1; i >= 0; i--) {
    if (distance <= SHEET.rings[i].radius) return SHEET.rings[i].name;
  }
  return 'OUTSIDE THE HOUSE';
}

export function isInHouse(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY) <= SHEET.rings[0].radius + SHEET.stoneRadius;
}

export function isGuard(stone) {
  // Between the far hog line and the house, roughly in front of the rings.
  return stone.x > SHEET.farHogX && stone.x < SHEET.teeX - 70 &&
    Math.abs(stone.y - SHEET.centreY) < 120;
}
