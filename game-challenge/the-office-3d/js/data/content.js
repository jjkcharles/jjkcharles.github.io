/**
 * Narrative content extracted from the 2D game: puzzle names/areas/whispers/
 * hints and the floor plans. The grid is 40x30 tiles @32px in 2D; in 3D,
 * 1 tile = 1 meter and interact centers are (x+0.5, z+0.5). Regenerate with
 * the extract script; do not hand-edit.
 */

const PUZZLES = {
  meeting: {
    name: 'The Meeting Room Mystery',
    area: 'the meeting room',
    prox: ['A thread pulls you west... toward where arguments used to happen.', 'The table remembers an argument. Four names, one liar.'],
    hints: [
      'The whiteboard remembers what the people forgot.',
      'Two meetings. One room. The times cannot be both.',
      'The project was approved after the demo. Which room held the demo?',
    ],
  },
  computer: {
    name: 'The Terminal Sequence',
    area: 'the terminal banks',
    prox: ['Somewhere ahead, a screen is still logged in. Waiting.', 'The terminal wants a pattern. Watch, then repeat.'],
    hints: [
      'The login pulses like a heartbeat. Watch it.',
      'Colors before numbers. Always colors.',
      'The last one is the color of the screen that woke you.',
    ],
  },
  kitchen: {
    name: 'The Kitchen Code',
    area: 'the pantry',
    prox: ['Hunger is a kind of memory... food, and numbers, and years.', 'The fridge hums a four-note code. You almost know it.'],
    hints: [
      'The promise was made in 1999.',
      'Twenty-seven years of waiting. Count them onto the year.',
      'The code is the year the promise is kept.',
    ],
  },
  elevator: {
    name: 'The Elevator Circuit',
    area: 'the elevator shaft',
    prox: ['The lift is dead. Something inside it is breathing differently.', 'Open the panel. Four nodes want to be held hands, in order.'],
    hints: [
      'Current follows the lowest number.',
      'The wires cross where the numbers rise.',
      'One, then two, then three, then four. Order is a kind of key.',
    ],
  },
};

const MAP5 = {
  spawn: { x: 24, y: 13.5 },
  label: '5th Floor',
  subtitle: 'Open offices · Pantry · Town Hall',
  walls: [
    { x: 0, y: 0, w: 40, h: 1 }, { x: 0, y: 29, w: 40, h: 1 },
    { x: 0, y: 0, w: 1, h: 30 }, { x: 39, y: 0, w: 1, h: 30 },
    // Meeting Room A (top-middle, door open to south)
    { x: 9, y: 2, w: 5, h: 1 }, { x: 9, y: 2, w: 1, h: 3 }, { x: 13, y: 2, w: 1, h: 3 },
    // Reception counter wall (top-right)
    { x: 27, y: 5, w: 6, h: 1 },
    // Rooms / blocked (right of elevator)
    { x: 27, y: 9, w: 3, h: 1 }, { x: 27, y: 9, w: 1, h: 4 }, { x: 29, y: 9, w: 1, h: 4 },
    // other rooms, no access (center-left)
    { x: 14, y: 10, w: 3, h: 1 }, { x: 14, y: 10, w: 1, h: 4 }, { x: 16, y: 10, w: 1, h: 4 },
    // other rooms, no access (center, wide)
    { x: 17, y: 9, w: 4, h: 1 }, { x: 17, y: 9, w: 1, h: 5 }, { x: 20, y: 9, w: 1, h: 5 },
    // two restrooms, opposite one another (doors face the corridor)
    { x: 11, y: 10, w: 3, h: 1 }, { x: 11, y: 10, w: 1, h: 2 }, { x: 13, y: 10, w: 1, h: 2 },
    { x: 11, y: 15, w: 3, h: 1 }, { x: 11, y: 13, w: 1, h: 2 }, { x: 13, y: 13, w: 1, h: 2 },
    // terrace partition (far right, access blocked)
    { x: 33, y: 9, w: 1, h: 5 },
    // meeting room, mid-left
    { x: 1, y: 14, w: 4, h: 1 }, { x: 1, y: 14, w: 1, h: 2 }, { x: 4, y: 14, w: 1, h: 2 },
    // bottom row of rooms: Meeting | Office | Office | Meeting | Meeting(big)
    { x: 10, y: 16, w: 3, h: 1 }, { x: 10, y: 16, w: 1, h: 4 }, { x: 12, y: 16, w: 1, h: 4 },
    { x: 13, y: 16, w: 3, h: 1 }, { x: 13, y: 16, w: 1, h: 4 }, { x: 15, y: 16, w: 1, h: 4 },
    { x: 16, y: 16, w: 3, h: 1 }, { x: 16, y: 16, w: 1, h: 4 }, { x: 18, y: 16, w: 1, h: 4 },
    { x: 19, y: 16, w: 3, h: 1 }, { x: 19, y: 16, w: 1, h: 4 }, { x: 21, y: 16, w: 1, h: 4 },
    { x: 22, y: 16, w: 4, h: 1 }, { x: 22, y: 16, w: 1, h: 4 }, { x: 25, y: 16, w: 1, h: 4 },
    // kitchen wall (separates kitchen strip from town hall)
    { x: 29, y: 15, w: 1, h: 11 },
  ],
  lockedDoors: [
    { x: 12, y: 12 },  // restroom A (north box, door to corridor)
    { x: 12, y: 13 },  // restroom B (south box, door to corridor)
    { x: 15, y: 13 },  // no-access rooms center-left
    { x: 18, y: 13 },  // no-access rooms center
    { x: 28, y: 12 },  // rooms / blocked
    { x: 33, y: 11 },  // terrace
    { x: 9, y: 12 },   // ground stairs — blocked in the dream
  ],
  desks: [
    { x: 1, y: 2.5, r: 3, c: 3, sx: 2.3, sy: 2.6 },    // 6 rows x 4 (top-left)
    { x: 14, y: 1.5, r: 4, c: 3, sx: 2.4, sy: 2.4 },   // 12 rows x 4 (top-middle; aisle at x21)
    { x: 1, y: 11, r: 1, c: 2, sx: 2.4, sy: 2.6 },     // 2 rows x 3
    { x: 1, y: 17, r: 1, c: 2, sx: 2.4, sy: 2.6 },     // 2 rows x 3
    { x: 1, y: 19.5, r: 4, c: 3, sx: 2.4, sy: 2.4 },   // 36 rows x 4 (bottom-left)
    { x: 13.5, y: 22.5, r: 2, c: 3, sx: 2.4, sy: 2.4 },// 12 rows x 4 (bottom-middle)
  ],
  objects: [
    { x: 11, y: 3, key: 'meeting' },                    // Meeting Room A table
    { x: 2.5, y: 15, key: 'meeting' },                  // mid-left meeting room
    { x: 11, y: 18, key: 'meeting' },                   // bottom Meeting Room 1
    { x: 14, y: 18, key: 'desk' },                      // Office 1
    { x: 17, y: 18, key: 'desk' },                      // Office 2
    { x: 20, y: 18, key: 'meeting' },                   // bottom Meeting Room 2
    { x: 23.5, y: 18, key: 'meeting' },                 // bottom big Meeting Room
    { x: 29, y: 2, key: 'stairs', big: true },          // stairs to 6F
    { x: 30, y: 6, key: 'reception' },
    { x: 24, y: 10, key: 'elevator' },
    { x: 23, y: 11, key: 'computer' },                  // torn elevator panel
    { x: 21.5, y: 3, key: 'computer' },                 // terminal in the aisle
    { x: 33, y: 20, key: 'whiteboard' },                // magnetic board, town hall
    { x: 26.5, y: 15, key: 'snack' },                   // snacks stock
    { x: 28, y: 15.5, key: 'fridge' },                  // refrigerator
    { x: 27.5, y: 21, key: 'kitchen' },
    { x: 6, y: 12, key: 'phone' }, { x: 7, y: 12, key: 'phone' }, { x: 8, y: 12, key: 'phone' },
    { x: 30.5, y: 11, key: 'waterCooler' },
    { x: 31, y: 10, key: 'sofa' }, { x: 31.5, y: 12, key: 'sofa' },
    { x: 16, y: 14, key: 'plant' }, { x: 2, y: 20.5, key: 'plant' }, { x: 30.5, y: 13.5, key: 'plant' },
    { x: 12, y: 8, key: 'switch' }, { x: 26, y: 8, key: 'switch' },
    { x: 24, y: 13, key: 'file' }, { x: 14, y: 17.5, key: 'file' },
    { x: 20, y: 17.5, key: 'file' }, { x: 26.5, y: 14.5, key: 'file' },
  ],
  interactables: [
    // four puzzle stations
    { x: 11, y: 3, puzzle: 'meeting', label: 'Whiteboard (Meeting Room A)' },
    { x: 21.5, y: 3, puzzle: 'computer', label: 'Terminal' },
    { x: 28, y: 16, puzzle: 'kitchen', label: 'Fridge Lock' },
    { x: 23, y: 11, puzzle: 'elevator', label: 'Elevator Panel (open)' },
    // clue notes (each reveals a puzzle area; rings until read)
    { x: 24, y: 13, label: 'Poster Wall', reveals: 'computer', dialog: 'A career-services poster: "Still talking to machines all day? The terminals miss you."' },
    { x: 30, y: 6, label: 'Sign-in Sheet', reveals: 'elevator', dialog: 'The sign-in sheet is blank. Nobody came today. Nobody at all.' },
    { x: 14, y: 17.5, label: 'Corkboard', reveals: 'meeting', dialog: 'A corkboard in the office corner: "Meeting Room A — same time. NO AGENDAS. It remembers."' },
    { x: 20, y: 17.5, label: 'Project Notes', reveals: 'computer', dialog: 'Project notes, mostly redacted. Visible: "...the token thief... feeds on prompts..."' },
    { x: 26.5, y: 14.5, label: 'Pantry Note', reveals: 'kitchen', dialog: 'A note folded into the snacks stock: "The fridge counts what you took. Return the favor."' },
    { x: 6, y: 12, label: 'Phone Booth', reveals: 'kitchen', dialog: 'The receiver is off the hook. No dial tone — just breathing.' },
    // flavor
    { x: 9, y: 12, label: 'Ground Stairs', dialog: 'The door screams "GROUND STAIRS". Beyond it: only white fog. Not today.' },
    { x: 31, y: 10, label: 'Sofa', dialog: 'The sofa is warm, as if someone just left it. No one is here.' },
    { x: 30.5, y: 11, label: 'Water Cooler', dialog: 'The cooler gurgles. Its bubble sounds like a word you almost know.' },
    { x: 2, y: 20.5, label: 'Fern', dialog: 'A potted fern. Perfectly symmetrical. Nothing in a dream is symmetrical.' },
    { x: 12, y: 8, label: 'Light Switch', dialog: 'Click. The lights flicker. For a moment the desks have too many legs.' },
  ],
  labels: [
    { x: 4, y: 2.2, t: 'Workstations' },
    { x: 17, y: 0.9, t: 'Workstations' },
    { x: 11.5, y: 1.9, t: 'Meeting Room A' },
    { x: 29, y: 1.4, t: 'Stairs to 6F' },
    { x: 30.5, y: 4.9, t: 'Reception' },
    { x: 24, y: 8.9, t: 'Elevator' },
    { x: 28, y: 8.6, t: 'Rooms / Blocked' },
    { x: 31.5, y: 10, t: 'Open Lounge' },
    { x: 36, y: 10, t: 'Terrace — Blocked' },
    { x: 12.5, y: 9.6, t: 'Restrooms' },
    { x: 15.5, y: 9.6, t: 'No Access' },
    { x: 19, y: 8.6, t: 'No Access' },
    { x: 7, y: 11.2, t: 'Phone Booths' },
    { x: 9.6, y: 13.6, t: 'Ground Stairs' },
    { x: 2.8, y: 13.6, t: 'Meeting Room' },
    { x: 11.5, y: 15.6, t: 'Meeting Room' },
    { x: 14.5, y: 15.6, t: 'Office' },
    { x: 17.5, y: 15.6, t: 'Office' },
    { x: 20.5, y: 15.6, t: 'Meeting Room' },
    { x: 24, y: 15.6, t: 'Meeting Room' },
    { x: 26.6, y: 14.1, t: 'Pantry' },
    { x: 27.5, y: 23.5, t: 'Kitchen' },
    { x: 34, y: 16.5, t: 'Town Hall' },
    { x: 4, y: 19.2, t: 'Workstations' },
    { x: 17, y: 22.1, t: 'Workstations' },
  ],
};

const MAP6 = {
  spawn: { x: 29, y: 3.6 },
  label: '6th Floor',
  subtitle: 'Top Floor · Gym & Games',
  walls: [
    { x: 0, y: 0, w: 40, h: 1 }, { x: 0, y: 29, w: 40, h: 1 },
    { x: 0, y: 0, w: 1, h: 30 }, { x: 39, y: 0, w: 1, h: 30 },
    { x: 9, y: 2, w: 5, h: 1 }, { x: 9, y: 2, w: 1, h: 3 }, { x: 13, y: 2, w: 1, h: 3 },
    { x: 27, y: 5, w: 6, h: 1 },
    { x: 27, y: 9, w: 3, h: 1 }, { x: 27, y: 9, w: 1, h: 4 }, { x: 29, y: 9, w: 1, h: 4 },
    { x: 14, y: 10, w: 3, h: 1 }, { x: 14, y: 10, w: 1, h: 4 }, { x: 16, y: 10, w: 1, h: 4 },
    { x: 17, y: 9, w: 4, h: 1 }, { x: 17, y: 9, w: 1, h: 5 }, { x: 20, y: 9, w: 1, h: 5 },
    { x: 11, y: 10, w: 3, h: 1 }, { x: 11, y: 10, w: 1, h: 2 }, { x: 13, y: 10, w: 1, h: 2 },
    { x: 11, y: 15, w: 3, h: 1 }, { x: 11, y: 13, w: 1, h: 2 }, { x: 13, y: 13, w: 1, h: 2 },
    // no terrace on 6F — that side of the building is simply wall
    { x: 35, y: 9, w: 1, h: 20 }, { x: 35, y: 9, w: 4, h: 1 },
    { x: 1, y: 14, w: 4, h: 1 }, { x: 1, y: 14, w: 1, h: 2 }, { x: 4, y: 14, w: 1, h: 2 },
    { x: 10, y: 16, w: 3, h: 1 }, { x: 10, y: 16, w: 1, h: 4 }, { x: 12, y: 16, w: 1, h: 4 },
    { x: 13, y: 16, w: 3, h: 1 }, { x: 13, y: 16, w: 1, h: 4 }, { x: 15, y: 16, w: 1, h: 4 },
    { x: 16, y: 16, w: 3, h: 1 }, { x: 16, y: 16, w: 1, h: 4 }, { x: 18, y: 16, w: 1, h: 4 },
    { x: 19, y: 16, w: 3, h: 1 }, { x: 19, y: 16, w: 1, h: 4 }, { x: 21, y: 16, w: 1, h: 4 },
    { x: 22, y: 16, w: 4, h: 1 }, { x: 22, y: 16, w: 1, h: 4 }, { x: 25, y: 16, w: 1, h: 4 },
    { x: 29, y: 15, w: 1, h: 11 },
  ],
  lockedDoors: [
    { x: 12, y: 12 }, { x: 12, y: 13 }, { x: 15, y: 13 }, { x: 18, y: 13 }, { x: 28, y: 12 },
    { x: 9, y: 12 },
  ],
  desks: [
    { x: 1, y: 2.5, r: 2, c: 2, sx: 2.3, sy: 2.6 },
    { x: 14, y: 1.5, r: 3, c: 2, sx: 2.4, sy: 2.4 },
    { x: 1, y: 19.5, r: 3, c: 2, sx: 2.4, sy: 2.4 },
  ],
  objects: [
    { x: 11, y: 3, key: 'meeting' },                    // framed diagram room
    { x: 11, y: 18, key: 'meeting' },
    { x: 20, y: 18, key: 'meeting' },
    { x: 29, y: 2, key: 'stairs', big: true },
    { x: 30, y: 6, key: 'reception' },
    { x: 24, y: 10, key: 'elevator' },
    { x: 21.5, y: 3, key: 'computer' },
    { x: 33, y: 20, key: 'whiteboard' },                // second magnetic board (gym side)
    { x: 26.5, y: 15, key: 'snack' },
    { x: 28, y: 15.5, key: 'fridge' },
    { x: 27.5, y: 21, key: 'kitchen' },
    { x: 6, y: 12, key: 'phone' },
    // gym & games zone (where the town hall was)
    { x: 31, y: 18, key: 'treadmill' }, { x: 32.8, y: 18, key: 'bike' }, { x: 31, y: 21.5, key: 'weights' },
    { x: 33.5, y: 22.5, key: 'pingpong' }, { x: 31.5, y: 24, key: 'arcade' }, { x: 33, y: 24, key: 'arcade' },
    { x: 34.2, y: 17, key: 'locker' }, { x: 34.2, y: 18.5, key: 'locker' }, { x: 34.2, y: 20, key: 'locker' },
    { x: 16, y: 14, key: 'plant' }, { x: 30.5, y: 13.5, key: 'plant' },
    { x: 12, y: 8, key: 'switch' },
  ],
  interactables: [
    { x: 11, y: 3, label: 'Framed Diagram', dialog: 'Four fragments around a snarling shape. In the margin: "DON\'T LET IT FINISH YOUR SENTENCES."' },
    { x: 33.5, y: 22.5, label: 'Ping Pong Table', dialog: 'The ball is still bouncing. Impossibly. No one is at the table.' },
    { x: 31.5, y: 24, label: 'Arcade Cabinet', dialog: 'The high score is your name. You have never been here.' },
    { x: 34.2, y: 18.5, label: 'Locker', dialog: 'Inside: a gym bag, and a photo of you asleep at your desk. The photo is moving slightly.' },
    { x: 31, y: 18, label: 'Treadmill', dialog: 'It runs at 5 km/h. Empty. The belt is sweating.' },
    { x: 30, y: 6, label: 'Sign-in Sheet', dialog: 'Same blank sheet as downstairs. Up here, even the paper gives up.' },
    { x: 6, y: 12, label: 'Phone Booth', dialog: 'This booth has a dial tone. You don\'t answer it. Not yet.' },
  ],
  labels: [
    { x: 4, y: 2.2, t: 'Quiet Desks' },
    { x: 11.5, y: 1.9, t: 'Meeting Room A' },
    { x: 29, y: 1.4, t: 'Stairs to 5F' },
    { x: 30.5, y: 4.9, t: 'Reception' },
    { x: 24, y: 8.9, t: 'Elevator' },
    { x: 28, y: 8.6, t: 'Rooms / Blocked' },
    { x: 12.5, y: 9.6, t: 'Restrooms' },
    { x: 7, y: 11.2, t: 'Phone Booth' },
    { x: 11.5, y: 15.6, t: 'Meeting Room' },
    { x: 20.5, y: 15.6, t: 'Meeting Room' },
    { x: 26.6, y: 14.1, t: 'Pantry' },
    { x: 27.3, y: 23.5, t: 'Kitchen' },
    { x: 32.5, y: 16.6, t: 'GYM & GAMES' },
    { x: 34.2, y: 16.2, t: 'Lockers' },
  ],
};

export { PUZZLES, MAP5, MAP6 };
