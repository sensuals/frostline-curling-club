// Frostline Curling Club — match flow.
// Six ends, eight stones a side, hammer to the team that did not
// score. You skip Crimson against an AI skip (or a friend, hotseat):
// call the shot, set weight and curl, deliver, then sweep the line
// straight or let it bend into the house.

import { STAGE, SHEET, TEAMS, MATCH, PHYSICS, SHOT_PRESETS, DIFFICULTIES, isGuard } from './config.js';
import { makeStone, releaseStone, stepStones, projectShotLine, stoneSpeed } from './physics.js';
import { scoreEnd, lyingShot, nextHammer, matchWinner, stonesInHouse } from './scoring.js';
import { chooseAiShot, describeAiCall } from './ai.js';
import {
  drawBackdrop, drawSheet, drawBrushTrail, drawStone, drawSweeper,
  drawDeliverer, drawAimPreview, drawIceSpray, drawScoreboard,
  drawControlBar, drawWeightMeter, drawBanner, drawHelpOverlay, drawShotClock,
  drawCrowd, drawHouseZoom, drawMeasure, drawTourStandings,
  drawCommentaryTicker, drawRivalBadge, drawReplayGhost, drawSkipThought,
} from './render.js';
import {
  makeTourState, currentRival, tourStandings, recordTourResult, iceForEnd,
} from './tournament.js';
import {
  commentaryForCall, commentaryForSweep, commentaryForTakeout,
  commentaryForMeasure, commentaryForLying, commentaryForEnd,
} from './commentary.js';
import {
  initAudio, setRumble, setSweepSound, playClack, playRelease,
  playScoreChime, toggleMute, isMuted,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const state = {
  phase: 'aim',            // aim | sliding | settle | endBanner | matchOver
  stones: [],
  end: 1,
  endsTotal: MATCH.ends,
  hammer: 0,
  turn: 1,                 // non-hammer team throws first
  thrown: [0, 0],
  scoreGrid: [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)],
  totals: [0, 0],
  aimAngle: 0,
  weight: 316,
  curl: 1,
  preset: 'draw',
  sweeping: false,
  sweepHeld: false,
  slidingStone: null,
  trail: [],
  particles: [],
  banner: null,
  bannerUntil: 0,
  callText: '',
  aiTimer: 0,
  aiShot: null,
  settleTimer: 0,
  twoPlayer: false,
  difficultyIndex: 1,
  showHelp: false,
  matchOver: false,
  countingIds: new Map(),
  lastShotSummary: '',
  time: 0,
  preShotSnapshot: null,
  tour: makeTourState(),
  ice: iceForEnd(1),
  commentary: 'Welcome to the Frostline Tour. Marta Voss, the Glacier, awaits.',
  replayPath: [],
  sweepCommentaryDone: false,
  showStandings: false,
};

function humanTurn() {
  return state.twoPlayer || state.turn === 0;
}

function stonesLeft() {
  return [
    MATCH.stonesPerTeam - state.thrown[0],
    MATCH.stonesPerTeam - state.thrown[1],
  ];
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startMatch() {
  state.end = 1;
  state.endsTotal = MATCH.ends;
  state.hammer = 0;
  state.totals = [0, 0];
  state.scoreGrid = [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)];
  state.matchOver = false;
  startEnd();
  state.banner = { text: 'END 1 — CRIMSON HAS THE HAMMER', sub: 'Teal throws first. Closest to the button scores.' };
  state.bannerUntil = state.time + 2600;
}

function startEnd() {
  state.ice = iceForEnd(state.end);
  PHYSICS.iceFactor = state.ice.frictionFactor;
  PHYSICS.curlFactor = state.ice.curlFactor;
  state.stones = [];
  state.thrown = [0, 0];
  state.turn = 1 - state.hammer;
  state.trail = [];
  state.particles = [];
  state.countingIds = new Map();
  state.phase = 'aim';
  state.callText = '';
  state.lastShotSummary = '';
  state.replayPath = [];
  state.commentary = `End ${state.end} on ${state.ice.name.toLowerCase()} — ${state.ice.note}.`;
  resetAim();
  maybeScheduleAi();
}

function resetAim() {
  state.aimAngle = Math.atan2(-30, SHEET.teeX - SHEET.hackX);
  state.weight = 316;
  state.curl = 1;
  state.preset = 'draw';
}

function maybeScheduleAi() {
  if (!humanTurn() && !state.matchOver && state.phase === 'aim') {
    state.aiTimer = state.time + 950;
    state.aiShot = null;
  }
}

function deliverCurrentStone(shot) {
  const stone = makeStone(state.turn, SHEET.hackX + 26, SHEET.centreY);
  state.preShotSnapshot = state.stones
    .filter((s) => !s.out)
    .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y }));
  state.stones.push(stone);
  releaseStone(stone, shot.aimAngle, shot.weight, shot.curl);
  state.slidingStone = stone;
  state.phase = 'sliding';
  state.sweeping = false;
  state.sweepCommentaryDone = false;
  state.replayPath = [{ x: stone.x, y: stone.y }];
  state.commentary = commentaryForCall(state.preset);
  playRelease();
  announce(`${TEAMS[state.turn].name} delivers.`);
}

function playerDeliver() {
  if (state.phase !== 'aim' || !humanTurn()) return;
  initAudio();
  deliverCurrentStone({ aimAngle: state.aimAngle, weight: state.weight, curl: state.curl });
}

function aiDeliver() {
  const difficulty = DIFFICULTIES[Math.max(state.difficultyIndex, currentRival(state.tour).difficulty)];
  const context = {
    hammer: state.hammer,
    stonesLeft: stonesLeft()[state.turn] + stonesLeft()[1 - state.turn],
    thrownThisEnd: state.thrown[0] + state.thrown[1],
  };
  const shot = chooseAiShot(state.stones, state.turn, context, difficulty, Math.random);
  state.callText = describeAiCall(shot, TEAMS[state.turn].name);
  state.preset = shot.kind;
  deliverCurrentStone(shot);
}

// After every stone settles: free-guard-zone check, then next turn,
// end scoring, hammer pass, or the match result.
function onStoneSettled() {
  const thrownStone = state.slidingStone;
  state.slidingStone = null;
  state.sweeping = false;
  setRumble(0); setSweepSound(false, 0);
  state.thrown[state.turn]++;

  const totalThrown = state.thrown[0] + state.thrown[1];
  const removedGuard = state.preShotSnapshot?.find((before) =>
    before.team !== state.turn &&
    isGuard(before) &&
    state.stones.find((s) => s.id === before.id)?.out);
  if (removedGuard && totalThrown <= MATCH.freeGuardStones && thrownStone && !thrownStone.out) {
    // Free-guard-zone foul: guard is replaced, thrown stone is removed.
    const guard = state.stones.find((s) => s.id === removedGuard.id);
    if (guard) { guard.out = false; guard.x = removedGuard.x; guard.y = removedGuard.y; guard.vx = 0; guard.vy = 0; }
    thrownStone.out = true;
    state.banner = { text: 'FREE GUARD ZONE FOUL', sub: 'The guard is replaced and the thrown stone is removed.' };
    state.bannerUntil = state.time + 2400;
  } else if (thrownStone) {
    state.lastShotSummary = describeRestingStone(thrownStone);
    const lyingNow = lyingShot(state.stones);
    state.commentary = lyingNow
      ? commentaryForLying(lyingNow.points, TEAMS[lyingNow.team].name)
      : 'House empty. First stone in sets the terms.';
  }

  const left = stonesLeft();
  if (left[0] === 0 && left[1] === 0) {
    finishEnd();
    return;
  }
  state.turn = 1 - state.turn;
  state.phase = 'aim';
  resetAim();
  maybeScheduleAi();
}

function describeRestingStone(stone) {
  if (stone.out) return `${TEAMS[stone.team].name} stone is out of play.`;
  const dist = Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
  const lying = lyingShot(state.stones);
  const lyingText = lying ? `${TEAMS[lying.team].name} lying ${lying.points}.` : 'House still empty.';
  if (dist <= 125) return `Stone rests in the house. ${lyingText}`;
  if (isGuard(stone)) return `Guard sits in front. ${lyingText}`;
  return `Stone comes to rest. ${lyingText}`;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.countingIds = new Map(result.counting.map((s, i) => [s.id, i + 1]));
  const endIndex = state.end - 1;
  if (endIndex >= state.scoreGrid[0].length) {
    state.scoreGrid[0].push(null); state.scoreGrid[1].push(null);
    state.endsTotal = state.scoreGrid[0].length;
  }
  state.scoreGrid[0][endIndex] = result.scoringTeam === 0 ? result.points : 0;
  state.scoreGrid[1][endIndex] = result.scoringTeam === 1 ? result.points : 0;
  if (result.scoringTeam >= 0) state.totals[result.scoringTeam] += result.points;
  state.hammer = nextHammer(state.hammer, result);
  state.phase = 'endBanner';
  state.settleTimer = state.time + 3400;
  playScoreChime(result.points);
  if (result.scoringTeam < 0) {
    state.banner = {
      text: `END ${state.end} — BLANK END`,
      sub: `${TEAMS[state.hammer].name} keeps the hammer. Score ${state.totals[0]}–${state.totals[1]}.`,
    };
  } else {
    state.banner = {
      text: `${TEAMS[result.scoringTeam].name} SCORES ${result.points}`,
      sub: `End ${state.end} done. Score ${state.totals[0]}–${state.totals[1]} · hammer to ${TEAMS[state.hammer].name}.`,
    };
  }
  state.bannerUntil = state.time + 3400;
  state.commentary = result.ranked.length >= 2 &&
    Math.abs(Math.hypot(result.ranked[0].x - SHEET.teeX, result.ranked[0].y - SHEET.centreY) -
             Math.hypot(result.ranked[1].x - SHEET.teeX, result.ranked[1].y - SHEET.centreY)) < 26
    ? commentaryForMeasure()
    : commentaryForEnd(result, state.hammer);
  announce(state.banner.text);
}

function advanceAfterEnd() {
  const winner = matchWinner(state.totals, state.end);
  if (winner >= 0) {
    state.matchOver = true;
    state.phase = 'matchOver';
    if (!state.twoPlayer) state.tour = recordTourResult(state.tour, winner === 0);
    state.showStandings = true;
    state.banner = {
      text: `${TEAMS[winner].name} WINS ${state.totals[winner]}–${state.totals[1 - winner]}`,
      sub: winner === 0 && !state.twoPlayer
        ? 'The club trophy is yours. Press R for a rematch.'
        : 'Press R to play another match.',
    };
    state.bannerUntil = Infinity;
    announce(state.banner.text);
    return;
  }
  if (winner === -2) {
    state.banner = { text: 'TIED — EXTRA END', sub: 'One more end decides the match.' };
    state.bannerUntil = state.time + 2400;
  }
  state.end++;
  if (state.end > state.endsTotal) state.endsTotal = state.end;
  startEnd();
}

// ---- input ----------------------------------------------------------

let mouse = { x: SHEET.teeX, y: SHEET.centreY - 30, down: false };

function toStage(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / STAGE.width, rect.height / STAGE.height);
  const ox = (rect.width - STAGE.width * scale) / 2;
  const oy = (rect.height - STAGE.height * scale) / 2;
  return {
    x: (event.clientX - rect.left - ox) / scale,
    y: (event.clientY - rect.top - oy) / scale,
  };
}

canvas.addEventListener('pointermove', (event) => {
  mouse = { ...mouse, ...toStage(event) };
  if (state.phase === 'aim' && humanTurn()) {
    const dx = mouse.x - (SHEET.hackX + 26);
    const dy = mouse.y - SHEET.centreY;
    if (dx > 60) {
      state.aimAngle = Math.max(-0.24, Math.min(0.24, Math.atan2(dy, dx)));
    }
  }
});

canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  mouse.down = true;
  mouse = { ...mouse, ...toStage(event) };
  if (state.phase === 'aim' && humanTurn() && mouse.y < 434) playerDeliver();
  if (state.phase === 'sliding') state.sweepHeld = true;
});

window.addEventListener('pointerup', () => {
  mouse.down = false;
  state.sweepHeld = false;
});

canvas.addEventListener('wheel', (event) => {
  if (state.phase === 'aim' && humanTurn()) {
    event.preventDefault();
    state.weight = clampWeight(state.weight - Math.sign(event.deltaY) * 6);
  }
}, { passive: false });

function clampWeight(w) {
  return Math.max(PHYSICS.minWeight, Math.min(PHYSICS.maxWeight, w));
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  initAudio();
  if (key === 'h') { state.showHelp = !state.showHelp; return; }
  if (key === 'l') { state.showStandings = !state.showStandings; return; }
  if (key === 'm') { toggleMute(); return; }
  if (key === 'r') { startMatch(); return; }
  if (key === 't') {
    state.twoPlayer = !state.twoPlayer;
    state.banner = {
      text: state.twoPlayer ? 'TWO-PLAYER HOTSEAT' : 'YOU SKIP CRIMSON VS THE AI',
      sub: state.twoPlayer ? 'Pass the mouse each stone.' : `AI difficulty: ${DIFFICULTIES[state.difficultyIndex].name}.`,
    };
    state.bannerUntil = state.time + 2000;
    maybeScheduleAi();
    return;
  }
  if (key === 'd') {
    state.difficultyIndex = (state.difficultyIndex + 1) % DIFFICULTIES.length;
    state.banner = { text: `AI SKIP: ${DIFFICULTIES[state.difficultyIndex].name}`, sub: 'Deeper shot search, smaller misses.' };
    state.bannerUntil = state.time + 1600;
    return;
  }
  if (state.phase === 'aim' && humanTurn()) {
    const preset = SHOT_PRESETS.find((p) => p.key === key);
    if (preset) {
      state.preset = preset.id;
      state.weight = preset.weight;
      if (preset.id === 'takeout' || preset.id === 'freeze') aimAtShotStone();
      return;
    }
    if (key === 'w' || key === 'arrowup') state.weight = clampWeight(state.weight + 5);
    if (key === 's' || key === 'arrowdown') state.weight = clampWeight(state.weight - 5);
    if (key === 'a' || key === 'arrowleft') state.aimAngle -= 0.0035;
    if (key === 'd' && false) state.aimAngle += 0.0035;
    if (key === 'arrowright') state.aimAngle += 0.0035;
    if (key === 'q') state.curl = -1;
    if (key === 'e') state.curl = 1;
    if (key === ' ' || key === 'enter') { event.preventDefault(); playerDeliver(); }
  } else if (state.phase === 'sliding' && (key === ' ' || key === 's')) {
    event.preventDefault();
    state.sweepHeld = true;
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ' || event.key.toLowerCase() === 's') state.sweepHeld = false;
});

function aimAtShotStone() {
  const ranked = stonesInHouse(state.stones).filter((s) => s.team !== state.turn);
  const target = ranked[0];
  if (!target) return;
  state.aimAngle = Math.atan2(
    target.y - state.curl * 12 - SHEET.centreY,
    target.x - (SHEET.hackX + 26));
}

// ---- simulation -----------------------------------------------------

function update(dt) {
  state.time += dt * 1000;
  if (state.phase === 'aim' && !humanTurn() && state.time >= state.aiTimer && !state.matchOver) {
    aiDeliver();
  }
  if (state.phase === 'sliding') {
    const humanSweeping = humanTurn() && (state.sweepHeld || mouse.down);
    const aiSweeping = !humanTurn() && state.slidingStone &&
      state.slidingStone.x > 420 && state.slidingStone.x < 820 &&
      stoneSpeed(state.slidingStone) < 330;
    state.sweeping = Boolean(humanSweeping || aiSweeping);
    const events = [];
    const sweepingArg = state.sweeping && state.slidingStone
      ? { stone: state.slidingStone } : null;
    // Sub-step so fast takeouts never tunnel through a stone.
    let stillMoving = true;
    for (let i = 0; i < 3; i++) {
      stillMoving = stepStones(state.stones, dt / 3, sweepingArg, events);
    }
    for (const ev of events) {
      if (ev.type === 'clack') {
        playClack(ev.power);
        burstIce(ev.x, ev.y, 10 + ev.power * 22);
        if (ev.power > 0.45) {
          state.commentary = commentaryForTakeout();
          state.banner = { text: 'TAKEOUT!', sub: 'Granite on granite — that stone is gone.' };
          state.bannerUntil = state.time + 1100;
        }
      }
    }
    if (state.slidingStone && !state.slidingStone.out) {
      const rp = state.replayPath[state.replayPath.length - 1];
      if (!rp || Math.hypot(state.slidingStone.x - rp.x, state.slidingStone.y - rp.y) > 16) {
        state.replayPath.push({ x: state.slidingStone.x, y: state.slidingStone.y });
      }
      if (state.sweeping && !state.sweepCommentaryDone) {
        state.sweepCommentaryDone = true;
        state.commentary = commentaryForSweep();
      }
      setRumble(stoneSpeed(state.slidingStone));
      setSweepSound(state.sweeping, state.sweeping ? 0.8 : 0);
      const lastMark = state.trail[state.trail.length - 1];
      if (state.sweeping && state.slidingStone.x > SHEET.nearHogX &&
          (!lastMark || Math.hypot(state.slidingStone.x - lastMark.x, state.slidingStone.y - lastMark.y) > 9)) {
        const s = state.slidingStone;
        const speed = Math.max(stoneSpeed(s), 1);
        state.trail.push({
          x: s.x + (s.vx / speed) * 30, y: s.y + (s.vy / speed) * 30,
          dx: -s.vy / speed, dy: s.vx / speed, born: state.time,
        });
        if (state.trail.length > 260) state.trail.splice(0, state.trail.length - 260);
      }
    }
    if (!stillMoving) {
      state.phase = 'settle';
      state.settleTimer = state.time + 650;
    }
  } else if (state.phase === 'settle' && state.time >= state.settleTimer) {
    onStoneSettled();
  } else if (state.phase === 'endBanner' && state.time >= state.settleTimer) {
    advanceAfterEnd();
  }
  // Ice spray particles.
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
    p.alpha -= dt * 1.6;
  }
  state.particles = state.particles.filter((p) => p.alpha > 0);
  state.trail = state.trail.filter((m) => state.time - m.born < 6500);
}

function burstIce(x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 130;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 1 + Math.random() * 2.6, alpha: 0.85,
    });
  }
}

// ---- drawing --------------------------------------------------------

function viewState() {
  const left = stonesLeft();
  const lying = lyingShot(state.stones);
  let turnLabel, hintLabel;
  if (state.matchOver) {
    turnLabel = 'MATCH OVER';
    hintLabel = 'Press R for a rematch · T hotseat · D difficulty';
  } else if (state.phase === 'aim') {
    turnLabel = humanTurn()
      ? `${TEAMS[state.turn].name} TO THROW — YOUR CALL, SKIP`
      : `${TEAMS[state.turn].name} SKIP IS READING THE ICE…`;
    hintLabel = humanTurn()
      ? 'Mouse aim · W/S weight · Q/E curl · SPACE deliver · 1–4 shot calls'
      : state.callText || 'Watch the guards. Your stone is next.';
  } else if (state.phase === 'sliding') {
    turnLabel = `${TEAMS[state.turn].name} STONE SLIDING${state.sweeping ? ' — SWEEP! HARD!' : ''}`;
    hintLabel = humanTurn()
      ? 'Hold mouse / SPACE to sweep: straighter line, longer carry.'
      : state.callText;
  } else {
    turnLabel = state.lastShotSummary || 'Stones settling…';
    hintLabel = lying ? `${TEAMS[lying.team].name} lying ${lying.points} in the house.` : 'House is empty.';
  }
  return {
    ...state,
    stonesLeft: left,
    lying,
    humanTurn: humanTurn(),
    modeLabel: state.twoPlayer ? 'TWO-PLAYER HOTSEAT' : 'YOU: CRIMSON vs AI SKIP',
    difficultyLabel: `AI ${DIFFICULTIES[state.difficultyIndex].name}${isMuted() ? ' · MUTED' : ''}`,
    turnLabel, hintLabel,
    bannerSmall: state.callText,
  };
}

function draw() {
  const view = viewState();
  drawBackdrop(ctx);
  drawSheet(ctx);
  drawBrushTrail(ctx, state.trail, state.time);
  if (state.phase === 'aim' && humanTurn()) {
    const projection = projectShotLine(state.aimAngle, state.weight, state.curl);
    drawAimPreview(ctx, projection, state.turn, state.weight);
  }
  const shotStone = stonesInHouse(state.stones)[0];
  for (const stone of state.stones) {
    drawStone(ctx, stone, {
      counting: state.countingIds.get(stone.id),
      shot: shotStone === stone && state.phase !== 'endBanner',
    });
  }
  // The stone about to be delivered waits at the hack with its skip.
  if (state.phase === 'aim') {
    drawDeliverer(ctx, state.turn, 0.4 + Math.sin(state.time / 420) * 0.18);
    drawStone(ctx, { team: state.turn, x: SHEET.hackX + 26, y: SHEET.centreY, angle: state.curl * 0.5, out: false });
  }
  if (state.phase === 'sliding' && state.slidingStone && !state.slidingStone.out) {
    const s = state.slidingStone;
    if (state.sweeping) {
      drawSweeper(ctx, s.x + 6, s.y - 34, state.turn, state.time / 1000, -1);
      drawSweeper(ctx, s.x + 6, s.y + 34, state.turn, state.time / 1000 + 0.5, 1);
    } else if (s.x < SHEET.farHogX + 120) {
      drawSweeper(ctx, s.x - 26, s.y - 36, state.turn, state.time / 1000, -1);
      drawSweeper(ctx, s.x - 26, s.y + 36, state.turn, state.time / 1000 + 0.5, 1);
    }
  }
  drawIceSpray(ctx, state.particles);
  if (state.phase !== 'sliding') drawReplayGhost(ctx, state.replayPath);
  if (state.phase === 'endBanner') drawMeasure(ctx, stonesInHouse(state.stones));
  drawRivalBadge(ctx, currentRival(state.tour), state.ice);
  if (state.showStandings || shotMode === 'cover') {
    drawTourStandings(ctx, tourStandings(state.tour), currentRival(state.tour));
  }
  if (state.phase === 'aim' || state.phase === 'endBanner') {
    drawHouseZoom(ctx, state.stones, state.countingIds);
  }
  if (shotMode === 'aim' || state.phase === 'aiAim') {
    drawSkipThought(ctx, currentRival(state.tour), 214, 'draw to the four-foot.');
  }
  drawCommentaryTicker(ctx, state.commentary);
  drawShotClock(ctx, view);
  drawScoreboard(ctx, view);
  drawControlBar(ctx, view);
  drawWeightMeter(ctx, view);
  if (state.banner && state.time < state.bannerUntil) {
    const teamColour = state.banner.text.startsWith('CRIMSON') ? '#ff8b99'
      : state.banner.text.startsWith('TEAL') ? '#5fe3ec' : '#ffffff';
    drawBanner(ctx, state.banner.text, state.banner.sub, teamColour);
  }
  if (state.showHelp) drawHelpOverlay(ctx);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}

function frame(now) {
  const dt = Math.min(0.033, (now - (frame.last || now)) / 1000 || 0.016);
  frame.last = now;
  if (!shotMode) update(dt);
  const scale = Math.min(canvas.width / STAGE.width, canvas.height / STAGE.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#081120';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - STAGE.width * scale) / 2,
    (canvas.height - STAGE.height * scale) / 2);
  draw();
  requestAnimationFrame(frame);
}

// ---- screenshot scenes ----------------------------------------------
// ?shot=cover|aim|takeout|score freezes a real mid-match position so
// screenshots are honest renders of the game's own code: sheet from
// above, house, both teams' stones, brush trail, end/hammer/score.

function placeStone(team, x, y, angle = 0) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  state.stones.push(s);
  return s;
}

function seedBrushTrail(x0, y0, x1, y1) {
  const steps = 44;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    state.trail.push({
      x: x0 + (x1 - x0) * t,
      y: y0 + (y1 - y0) * t + Math.sin(t * 9) * 5,
      dx: 0, dy: 1, born: state.time - (1 - t) * 2600,
    });
  }
}

function setupShotScene(name) {
  state.end = 4;
  state.hammer = 0;
  state.totals = [3, 2];
  state.scoreGrid = [
    [1, 0, 2, null, null, null],
    [0, 2, 0, null, null, null],
  ];
  state.time = 10000;
  state.ice = iceForEnd(4);
  state.tour = makeTourState();
  if (name === 'aim') {
    state.turn = 0;
    state.thrown = [3, 4];
    placeStone(1, 1018, 352, 0.4);          // teal lying shot
    placeStone(0, 968, 425, -0.7);          // crimson in the 8-foot
    placeStone(1, 884, 336, 1.1);           // teal centre guard
    placeStone(0, 1058, 417, 0.2);
    placeStone(1, 952, 295, -0.3);
    state.phase = 'aim';
    state.aimAngle = Math.atan2(-78, SHEET.teeX - SHEET.hackX);
    state.weight = 318;
    state.curl = 1;
    state.preset = 'draw';
    seedBrushTrail(560, 384, 838, 355);
    state.banner = null;
    state.commentary = 'Draw called to the button — Marta lying one, hammer in hand.';
  } else if (name === 'takeout') {
    state.turn = 0;
    state.thrown = [5, 6];
    placeStone(1, 1006, 355, 0.3);
    placeStone(0, 978, 360, -0.5);          // shooter making contact
    placeStone(0, 964, 436, 0.9);
    placeStone(1, 1064, 398, -1.2);
    placeStone(0, 890, 320, 0.6);           // crimson guard
    placeStone(1, 930, 460, 0.1);
    state.phase = 'sliding';
    state.slidingStone = state.stones[1];
    state.sweeping = true;
    seedBrushTrail(430, 371, 946, 363);
    burstIce(992, 357, 42);
    for (const p of state.particles) p.alpha = 0.95;
    state.commentary = 'BOOM — shot stone is gone and the shooter rolls safe!';
    state.banner = { text: 'TAKEOUT!', sub: 'Granite on granite — teal shot stone is on its way out.' };
    state.bannerUntil = Infinity;
  } else if (name === 'score') {
    state.turn = 0;
    state.thrown = [8, 8];
    const a = placeStone(0, 1004, 349, 0.4);
    const b = placeStone(0, 1032, 392, -0.8);
    placeStone(1, 962, 411, 1.0);
    placeStone(1, 1078, 320, -0.2);
    placeStone(0, 884, 344, 0.7);
    placeStone(1, 922, 284, 0.3);
    state.countingIds = new Map([[a.id, 1], [b.id, 2]]);
    state.phase = 'endBanner';
    seedBrushTrail(600, 379, 980, 360);
    state.commentary = 'Too close to call — bring out the measure!';
    state.banner = { text: 'CRIMSON SCORES 2', sub: 'End 4 done. Score 5–2 · hammer to Teal.' };
    state.bannerUntil = Infinity;
    state.totals = [5, 2];
    state.scoreGrid[0][3] = 2;
    state.scoreGrid[1][3] = 0;
    state.hammer = 1;
  } else {
    // cover: sweeping a draw into a crowded house, end 4, hammer Crimson.
    state.turn = 0;
    state.thrown = [4, 5];
    placeStone(1, 1022, 344, 0.5);          // teal shot stone
    placeStone(0, 972, 419, -0.6);
    placeStone(1, 888, 328, 1.2);           // teal guard
    placeStone(0, 1056, 422, 0.15);
    placeStone(1, 958, 287, -0.4);
    placeStone(0, 920, 457, 0.8);
    const sliding = placeStone(0, 842, 382, 0.9);
    state.phase = 'sliding';
    state.slidingStone = sliding;
    state.sweeping = true;
    seedBrushTrail(360, 392, 814, 384);
    state.commentary = 'SWEEP! HARD! The line is straightening past the guard!';
    state.replayPath = [{x:180,y:363},{x:360,y:384},{x:560,y:392},{x:720,y:387},{x:842,y:382}];
    state.banner = { text: 'SWEEP! HARD!', sub: 'End 4 · Crimson has the hammer · Teal lying 1' };
    state.bannerUntil = Infinity;
  }
}

window.addEventListener('resize', resize);
resize();
if (shotMode) {
  setupShotScene(shotMode);
} else {
  startMatch();
}
requestAnimationFrame(frame);
