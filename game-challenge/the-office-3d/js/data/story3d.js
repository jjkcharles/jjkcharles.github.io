/**
 * 3D-only story layer, applied on top of the shared 2D content (content.js
 * stays a verbatim extract). This is where the puzzles get their world-bound
 * clues: meeting minutes pinned around 5F, the terminal password scrawled on
 * posters, the fridge code scattered across the 6F gym, the LIFT fuse in the
 * 6F reception drawer, and the phone booth that finally rings.
 *
 * Interactables listed here are merged into the floor's own list by
 * world.buildFloor; `onInteract` handlers are attached by label.
 */

import { gameState, addNote, pieceCount, COLOR_NAMES } from '../state.js';

// ---------------------------------------------------------------- fragments

/** Each solved puzzle crystallizes a word; the whiteboard wants them in order. */
export const FRAG = {
  computer: { word: 'THINK', color: '#9eff4a' },
  meeting: { word: 'YOUR', color: '#4a9eff' },
  elevator: { word: 'OWN', color: '#ffdd4a' },
  kitchen: { word: 'THOUGHTS', color: '#ff4a9e' },
};
export const FRAG_ORDER = ['computer', 'meeting', 'elevator', 'kitchen'];   // THINK YOUR OWN THOUGHTS

// ---------------------------------------------------------------- hints / whispers

export const HINTS = {
  meeting: [
    'Three facts are on this whiteboard. The other meeting rooms pinned their minutes outside their doors.',
    'Start with the rooms: the standup and the demo already have a room each. Who ran the demo?',
    'Gus and Dana sit side by side, Dana one higher. Gus can’t be in Room 1 — so where does that leave them?',
  ],
  computer: [
    '● means right colour in the right slot. ○ means right colour, wrong slot. Nothing tells you which.',
    'Try one colour in every slot first — the count of dots tells you how many of it hide in the key.',
    'Somebody wrote parts of the password on the walls of this floor. Posters. Project notes.',
  ],
  kitchen: [
    'The fridge’s riddle points upstairs. Take the stairs to the 6th floor — where nobody works out.',
    'Gym & Games, 6th floor: the treadmill, the arcade, the lockers, the ping-pong table. Each keeps a number.',
    'Only one of the three lockers opens. Its number is the third digit.',
  ],
  elevator: [
    'Every lamp must glow, and no wire may dangle into nothing. Only the loose tiles turn \u2014 bolted ones are already right.',
    'Follow the glow out from the \u26A1 source: fix the first dark tile touching the lit network, then the next.',
    'Look at the flashing tile \u2014 it is pointing the wrong way.',
  ],
};

export const PROX = {
  elevator: ['The lift is dead. Something inside it is breathing differently.', 'Open the panel. The wires want to be whole again.'],
  kitchen: ['Hunger is a kind of memory... food, and numbers, and years.', 'The fridge hums. Its numbers are upstairs, where nobody works out.'],
};

// ---------------------------------------------------------------- meeting logic

export const MEETING = {
  people: ['Dana', 'Eli', 'Fay', 'Gus'],
  meetings: ['Demo', 'Retro', 'Planning', 'Standup'],
  // solution: room[person] and meeting[person]
  solution: { room: [3, 1, 4, 2], mt: [2, 3, 0, 1] },
  clues: [
    { id: 'c', where: 'board', t: 'Fay ran the demo.' },
    { id: 'e', where: 'board', t: 'The standup is always held in Room 1.' },
    { id: 'h', where: 'board', t: 'The demo got the biggest room — the highest number.' },
    { id: 'b', where: 'note', t: 'Dana’s room number was exactly one higher than Gus’s.' },
    { id: 'f', where: 'note', t: 'Planning was right next door to the demo. (Rooms 1–4 sit in a row.)' },
    { id: 'g', where: 'note', t: 'Gus wasn’t in Room 1.' },
  ],
};
const roomOf = (s, m) => s.room[s.mt.indexOf(m)];
export const MEETING_CHECK = {
  c: s => s.mt[2] === 0,
  e: s => roomOf(s, 3) === 1,
  h: s => roomOf(s, 0) === 4,
  b: s => s.room[0] === s.room[3] + 1,
  f: s => Math.abs(roomOf(s, 2) - roomOf(s, 0)) === 1,
  g: s => s.room[3] !== 1,
};

// ---------------------------------------------------------------- helpers

const C = (i) => COLOR_NAMES[gameState.run.termKey[i]].toUpperCase();
const D = (i) => gameState.run.fridge[i];

// ---------------------------------------------------------------- 3D layout fixes

/**
 * Props whose 2D footprint doesn't survive the trip to 3D. The ping-pong
 * table sat against the 6F east wall (a 2.4 m table can't); it now stands in
 * the open bay south of the arcades with a metre of play space at each end.
 */
export const MOVE = {
  f6: [{ x: 33.5, y: 22.5, to: { x: 32, y: 26.7 } }],
};

// ---------------------------------------------------------------- extra interactables

export const EXTRA = {
  f5: [
    { x: 6, y: 15, label: 'Meeting Minutes', reveals: 'meeting', minutes: 'b',
      dialog: 'Minutes pinned outside the meeting room: "' + MEETING.clues[3].t + '"' },
    { x: 11, y: 20.8, label: 'Meeting Minutes', reveals: 'meeting', minutes: 'f',
      dialog: 'Minutes taped to the door: "' + MEETING.clues[4].t + '"' },
    { x: 20, y: 20.8, label: 'Meeting Minutes', reveals: 'meeting', minutes: 'g',
      dialog: 'Minutes, coffee-stained: "' + MEETING.clues[5].t + '"' },
    { x: 24, y: 20.8, label: 'Meeting Minutes', reveals: 'meeting', minutes: 'x',
      dialog: 'These minutes say only: "Someone keeps finishing my sentences. Nothing decided." A red herring — or a warning.' },
  ],
  f6: [
    { x: 34.2, y: 17, label: 'Locker', locker: 0 },
    { x: 34.2, y: 20, label: 'Locker', locker: 2 },
    { x: 33, y: 24, label: 'Arcade Cabinet', arcade2: true },
  ],
};

/**
 * Attach dynamic behaviour to an interactable. Called for every interactable
 * on a floor. Handlers return the text to show (or null to stay silent).
 */
export function decorate(it, floor) {
  const L = it.label;
  if (floor === 'f5') {
    if (L === 'Poster Wall') it.onInteract = () => {
      addNote('term-poster', 'Terminal', 'Poster Wall', `Marker scrawl on the poster: "my login always STARTS with ${C(0)}."`);
      return 'A career-services poster: "Still talking to machines all day? The terminals miss you." '
        + `Someone has scrawled across it in marker: "my login always starts with ${C(0)}."`;
    };
    if (L === 'Project Notes') it.onInteract = () => {
      addNote('term-notes', 'Terminal', 'Project Notes', `In the margin: "pw ENDS in ${C(3)}."`);
      return 'Project notes, mostly redacted. Visible: "...the token thief... feeds on prompts..." '
        + `In the margin: "pw ends in ${C(3)}."`;
    };
    if (L === 'Sign-in Sheet') it.onInteract = () => {
      addNote('lift-sheet', 'Elevator', 'Sign-in Sheet (5F)', 'Facilities: "LIFT panel fuse blown. Spare fuse in the reception drawer UPSTAIRS."');
      return 'The sign-in sheet is blank. Nobody came today. A sticky from Facilities: "LIFT panel fuse blown — spare is in the reception drawer UPSTAIRS."';
    };
    if (L === 'Corkboard') it.onInteract = () => {
      addNote('meet-cork', 'Meeting', 'Corkboard', 'Meeting Room A remembers. The other meeting rooms pinned their minutes outside their doors.');
      return 'A corkboard: "Meeting Room A — same time. NO AGENDAS. It remembers." Below, in pencil: "minutes are pinned outside every meeting room."';
    };
    if (L === 'Pantry Note') it.onInteract = () => {
      addNote('fridge-pantry', 'Fridge', 'Pantry Note', '"The fridge counts what you took. Return the favor." Its code is upstairs.');
      return 'A note folded into the snacks stock: "The fridge counts what you took. Return the favor. (It keeps its code upstairs, with the people who never work out.)"';
    };
    if (L === 'Fern') it.onInteract = () => 'A potted fern. Perfectly symmetrical. Nothing that grows is ever this symmetrical.';
    if (it.minutes) it.onInteract = () => {
      if (it.minutes !== 'x') addNote('meet-' + it.minutes, 'Meeting', 'Minutes', MEETING.clues.find(c => c.id === it.minutes).t);
      return it.dialog;
    };
  }
  if (floor === 'f6') {
    if (L === 'Treadmill') it.onInteract = () => {
      addNote('fr-0', 'Fridge', 'Treadmill', `Runs empty at ${D(0)} km/h.`);
      return `It runs at ${D(0)} km/h. Empty. The belt is sweating.`;
    };
    if (L === 'Arcade Cabinet' && !it.arcade2) it.onInteract = () => {
      addNote('fr-1', 'Fridge', 'Arcade', `LIVES LEFT: ${D(1)}`);
      return `INSERT COIN · LIVES LEFT: ${D(1)}. The high score is your name. You have never been here.`;
    };
    if (it.arcade2) it.onInteract = () => 'OUT OF ORDER. Someone scribbled on the tape: "the other one still has lives."';
    if (L === 'Ping Pong Table') it.onInteract = () => {
      addNote('fr-3', 'Fridge', 'Ping-pong', `Scoreboard reads 11 : ${D(3)}`);
      return `The ball is still bouncing. Impossibly. No one is at the table. The scoreboard reads 11 : ${D(3)}.`;
    };
    if (L === 'Locker') {
      if (it.locker === undefined) it.locker = 1;
      it.onInteract = () => {
        const r = gameState.run, n = r.lockerNums[it.locker];
        if (it.locker === r.lockerOpen) {
          addNote('fr-2', 'Fridge', 'Lockers', `Only locker #${n} opens.`);
          return `Locker #${n} swings open. Inside: a gym bag, and a photo of you asleep at your desk. The photo is moving slightly.`;
        }
        return `Locker #${n}. Locked tight. Something inside ticks.`;
      };
    }
    if (L === 'Sign-in Sheet') it.onInteract = () => {
      if (gameState.items.fuse) return 'Same blank sheet as downstairs. The drawer beneath it is empty now.';
      gameState.items.fuse = true;
      addNote('lift-fuse', 'Elevator', 'Fuse', 'Took the spare LIFT fuse from the 6F reception drawer.');
      return 'Same blank sheet as downstairs. In the drawer beneath it: a glass fuse labelled LIFT. You pocket it.';
    };
    if (L === 'Framed Diagram') it.onInteract = () => {
      addNote('wb-diagram', 'Whiteboard', 'Framed Diagram', 'Four fragments around a snarling shape: "DON\'T LET IT FINISH YOUR SENTENCES."');
      return it.dialog;
    };
    if (L === 'Phone Booth') it.onInteract = phoneBooth;
  }
}

const AREA = { meeting: 'Meeting Room A, 5th floor', computer: 'the terminal in the 5F workstation aisle',
  kitchen: 'the fridge by the 5F pantry', elevator: 'the torn elevator panel on 5F' };

function phoneBooth() {
  if (pieceCount() < 2 && !gameState.flags.phoneAnswered) {
    return 'This booth has a dial tone. You don’t answer it. Not yet. (It feels like it is waiting for you to make progress.)';
  }
  gameState.flags.phoneAnswered = true;
  const left = FRAG_ORDER.filter(id => !gameState.pieces[id]);
  const where = left.length
    ? `"${left.length} fragment${left.length > 1 ? 's' : ''} left. Try ${AREA[left[0]]}."`
    : '"That’s all four. The whiteboard in the 5F town hall. Then… you know what’s waiting."';
  addNote('phone', 'Story', 'Phone Booth', 'A muffled, oddly familiar voice: "Stop letting it finish your sentences."');
  return 'It rings the moment you touch it. You pick up. A muffled voice \u2014 tired, oddly familiar: '
    + '"Listen. Stop letting it finish your sentences." Then: ' + where;
}
