/**
 * Shared game state — mirrors the 2D original (src/the-office/js/main.js §1),
 * extended for the 3D-only puzzle chain: a notebook of everything you've read,
 * per-run randomized secrets (terminal key, fridge digits, wire grid seed) and
 * the items you carry (the LIFT fuse).
 */

const COLORS = ['red', 'green', 'blue', 'yellow', 'purple'];
const rnd = (n) => Math.floor(Math.random() * n);

function freshRun() {
  return {
    // terminal: 4-slot colour key, repeats allowed (Mastermind)
    termKey: [rnd(5), rnd(5), rnd(5), rnd(5)],
    // fridge: four digits hidden in the 6th-floor gym (1–9, never 0 so
    // "how fast the treadmill runs" always reads naturally)
    fridge: [1 + rnd(9), 1 + rnd(9), 1 + rnd(9), 1 + rnd(9)],
    // which of the three 6F lockers is the unlocked one (index 0..2) and the
    // stencilled numbers on all three (distinct)
    lockerOpen: rnd(3),
    lockerNums: null,
    wireSeed: 1 + rnd(1e9),
  };
}

export const gameState = {
  solved: {},            // puzzleId -> true
  pieces: {},            // puzzleId -> true (granted)
  hintsUsed: {},         // puzzleId -> count
  visited: {},           // story flag
  returnPoint: null,     // {x, z} where the player arrived from the other floor
  known: {},             // puzzleId -> area discovered (via clue or proximity)
  proxVoice: {},         // puzzleId#tier -> spoken
  clueRead: {},          // "floor:x,y" -> clue already examined
  seen: {},              // "floor:x,y" -> clue spotted (minimap reveal)
  notes: [],             // notebook: {key, cat, title, text}
  items: {},             // fuse: true …
  flags: {},             // misc story flags (phoneAnswered …)
  whiteboardAssembled: false,
  run: freshRun(),
};

// lockers: the open one's number IS the third fridge digit
function seedLockers() {
  const r = gameState.run;
  const nums = [];
  while (nums.length < 3) {
    const n = 1 + rnd(9);
    if (!nums.includes(n) && n !== r.fridge[2]) nums.push(n);
  }
  nums[r.lockerOpen] = r.fridge[2];
  r.lockerNums = nums;
}
seedLockers();

export const pieceCount = () => Object.keys(gameState.pieces).length;
export const COLOR_NAMES = COLORS;

/** Add a line to the notebook once (keyed). Returns true if it was new. */
export function addNote(key, cat, title, text) {
  if (gameState.notes.some(n => n.key === key)) return false;
  gameState.notes.push({ key, cat, title, text });
  return true;
}
export const hasNote = (key) => gameState.notes.some(n => n.key === key);

export function resetGameState() {
  Object.assign(gameState, {
    solved: {}, pieces: {}, hintsUsed: {}, visited: {},
    returnPoint: null, known: {}, proxVoice: {}, clueRead: {}, seen: {},
    notes: [], items: {}, flags: {},
    whiteboardAssembled: false,
    run: freshRun(),
  });
  seedLockers();
}
