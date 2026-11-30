/**
 * The four puzzles — 3D edition. Each one now needs thinking AND the world:
 *
 *  • Meeting Room A — a real logic grid (who / which room / which meeting).
 *    Three facts are on this whiteboard; three more are pinned as minutes
 *    outside other 5F meeting rooms. Wrong answers name the note they break.
 *  • Terminal — Mastermind: a 4-colour key, ● exact / ○ misplaced feedback,
 *    10 tries per session. Posters on 5F leak the first and last colour.
 *  • Fridge — a 4-digit code whose digits live in the 6F gym (treadmill,
 *    arcade, the one unlocked locker, the ping-pong score).
 *  • Elevator panel — dead until you bring the LIFT fuse from 6F; then a
 *    rotate-the-wires "net" puzzle: light every lamp, leave no loose ends.
 */

import { PUZZLES } from './data/content.js';
import { HINTS, FRAG, MEETING, MEETING_CHECK } from './data/story3d.js';
import { gameState, pieceCount, COLOR_NAMES, hasNote } from './state.js';
import { Audio1 } from './audio.js';
import { openModal, closeModal, btnStyle, showDialogue, updateHUD } from './ui.js';

const delay = (ms, fn) => setTimeout(fn, ms);
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/** Notebook lines of one category, as a small HTML panel. */
function notesPanel(cat, emptyText) {
  const lines = gameState.notes.filter(n => n.cat === cat);
  if (!lines.length) return `<div class="pz-notes empty">${emptyText}</div>`;
  return `<div class="pz-notes"><div class="pz-notes-h">YOUR NOTEBOOK</div>${lines.map(n => `<div>• <b>${esc(n.title)}:</b> ${esc(n.text)}</div>`).join('')}</div>`;
}

export function grantPiece(id) {
  if (gameState.pieces[id]) return;
  gameState.pieces[id] = true;
  Audio1.success();
  Audio1.setProgress(pieceCount());
  showDialogue('???', `A fragment crystallizes. A single word glows inside it: ${FRAG[id].word}. (${pieceCount()}/4)`, 4200);
  updateHUD();
  if (pieceCount() === 4) {
    delay(4400, () =>
      showDialogue('???', 'Four fragments. Four words. The magnetic whiteboard in the 5F town hall is hungry for them...', 5000));
  }
}

// ---- Puzzle 1: Meeting Room logic grid ------------------------------------

function puzzleMeeting(box) {
  const body = box.querySelector('#modal-body');
  const { people, meetings, clues } = MEETING;
  const pick = { room: [0, 0, 0, 0], mt: [-1, -1, -1, -1] };   // room 0 = unset
  const found = (c) => c.where === 'board' || hasNote('meet-' + c.id);

  const clueHTML = () => clues.map((c, i) => found(c)
    ? `<li>${esc(c.t)}${c.where === 'note' ? ' <span class="pz-tag">minutes</span>' : ''}</li>`
    : `<li class="pz-missing">??? — a page of minutes you haven't found</li>`).join('');

  body.innerHTML = `
    <p>Last sprint's meeting log has been wiped. Four people, four rooms in a row (1–4), four meetings.
    Reconstruct who was where, doing what. The room only accepts the truth.</p>
    <ol class="pz-clues" id="mt-clues">${clueHTML()}</ol>
    <table class="pz-grid" id="mt-grid"><tr><th></th><th>Room</th><th>Meeting</th></tr>
      ${people.map((p, i) => `<tr><td><b>${p}</b></td>
        <td><button class="pz-cyc" data-k="room" data-i="${i}">?</button></td>
        <td><button class="pz-cyc wide" data-k="mt" data-i="${i}">?</button></td></tr>`).join('')}
    </table>
    <div style="text-align:center"><button id="mt-go" style="${btnStyle()}">Submit the minutes</button></div>
    <p id="mt-fb" class="pz-fb"></p>`;

  const fb = box.querySelector('#mt-fb');
  box.querySelectorAll('.pz-cyc').forEach(b => {
    const step = (dir) => {
      const k = b.dataset.k, i = +b.dataset.i;
      if (k === 'room') { pick.room[i] = (pick.room[i] + dir + 5) % 5; b.textContent = pick.room[i] ? `Room ${pick.room[i]}` : '?'; }
      else { pick.mt[i] = ((pick.mt[i] + 1 + dir + 5) % 5) - 1; b.textContent = pick.mt[i] >= 0 ? meetings[pick.mt[i]] : '?'; }
      Audio1.beep(420 + i * 40, 0.04, 'square', 0.15);
      fb.textContent = '';
    };
    b.onclick = () => step(1);
    b.oncontextmenu = (e) => { e.preventDefault(); step(-1); };
  });

  box.querySelector('#mt-go').onclick = () => {
    if (pick.room.includes(0) || pick.mt.includes(-1)) { fb.textContent = 'Fill in every room and every meeting first.'; Audio1.deny(); return; }
    if (new Set(pick.room).size < 4) { fb.textContent = 'Two people in one room? One person per room.'; Audio1.deny(); return; }
    if (new Set(pick.mt).size < 4) { fb.textContent = 'Each meeting happened exactly once.'; Audio1.deny(); return; }
    const s = { room: pick.room, mt: pick.mt };
    const broken = clues.filter(c => !MEETING_CHECK[c.id](s));
    if (!broken.length) {
      fb.style.color = '#4aff9e';
      fb.textContent = 'The marker squeaks by itself and underlines every line. The room believes you.';
      box.querySelectorAll('button').forEach(x => x.disabled = true);
      grantPiece('meeting');
      delay(1800, () => closeModal());
      return;
    }
    Audio1.errorBuzz();
    fb.style.color = '#ff8866';
    const seen = broken.find(found);
    fb.textContent = seen
      ? `The whiteboard smears. That contradicts: "${seen.t}"`
      : 'Nothing you have read contradicts this — but the room does not believe you. Some minutes are still pinned somewhere on this floor.';
  };
}

// ---- Puzzle 2: Terminal Mastermind ----------------------------------------

const HEX = { red: '#e74c3c', green: '#2ecc71', blue: '#3498db', yellow: '#f1c40f', purple: '#9b59b6' };

function puzzleComputer(box) {
  const key = gameState.run.termKey;
  const TRIES = 10;
  let guess = [], history = [];
  const body = box.querySelector('#modal-body');
  body.innerHTML = `
    <p class="pz-mono">CENTERFIELD SSO v0.9 — enter your 4-colour pattern key.<br>
    <span style="color:#8fb8ff">● right colour, right slot · ○ right colour, wrong slot</span> · colours may repeat.</p>
    ${notesPanel('Terminal', 'You haven’t found anything about this login yet.')}
    <div id="mm-hist" class="mm-hist"></div>
    <div class="mm-row mm-cur" id="mm-cur"></div>
    <div class="mm-pal" id="mm-pal"></div>
    <div style="text-align:center"><button id="mm-go" style="${btnStyle()}">Authenticate ⏎</button></div>
    <p id="mm-fb" class="pz-fb" style="color:#8fb8ff"></p>`;
  const cur = box.querySelector('#mm-cur'), hist = box.querySelector('#mm-hist'), fb = box.querySelector('#mm-fb');

  const peg = (ci, extra = '') => `<span class="mm-peg" style="background:${ci >= 0 ? HEX[COLOR_NAMES[ci]] : 'transparent'};${extra}"></span>`;
  const drawCur = () => {
    cur.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const s = document.createElement('span');
      s.className = 'mm-peg slot';
      s.style.background = guess[i] !== undefined ? HEX[COLOR_NAMES[guess[i]]] : 'transparent';
      s.onclick = () => { guess = guess.slice(0, i); drawCur(); };
      cur.appendChild(s);
    }
    fb.textContent = `Attempt ${history.length + 1} of ${TRIES}`;
  };
  const drawHist = () => {
    hist.innerHTML = history.map(h => `<div class="mm-row">${h.g.map(c => peg(c)).join('')}
      <span class="mm-fbk">${'●'.repeat(h.ex)}${'○'.repeat(h.mis)}${h.ex + h.mis === 0 ? '—' : ''}</span></div>`).join('');
    hist.scrollTop = hist.scrollHeight;
  };
  const add = (ci) => { if (guess.length < 4) { guess.push(ci); Audio1.beep(300 + ci * 110, 0.08, 'sine', 0.3); drawCur(); } };
  const pal = box.querySelector('#mm-pal');
  COLOR_NAMES.forEach((n, ci) => {
    const b = document.createElement('button');
    b.className = 'mm-pal-b'; b.style.background = HEX[n]; b.title = `${n} (${ci + 1})`;
    b.textContent = ci + 1;
    b.onclick = () => add(ci);
    pal.appendChild(b);
  });

  const submit = () => {
    if (guess.length < 4) { Audio1.deny(); fb.textContent = 'Four colours, please.'; return; }
    let ex = 0; const kr = [], gr = [];
    for (let i = 0; i < 4; i++) { if (guess[i] === key[i]) ex++; else { kr.push(key[i]); gr.push(guess[i]); } }
    let mis = 0;
    for (const c of gr) { const j = kr.indexOf(c); if (j >= 0) { mis++; kr.splice(j, 1); } }
    history.push({ g: guess.slice(), ex, mis });
    guess = [];
    drawHist();
    if (ex === 4) {
      Audio1.assemble();
      fb.style.color = '#4aff9e';
      fb.textContent = 'AUTHENTICATED. Something slides out of the drive bay.';
      cleanup();
      grantPiece('computer');
      delay(1600, () => closeModal());
      return;
    }
    Audio1.errorBuzz();
    if (history.length >= TRIES) {
      fb.textContent = 'SESSION EXPIRED. The key is the same — the log isn’t.';
      history = [];
      delay(1400, () => { drawHist(); drawCur(); });
      return;
    }
    drawCur();
  };
  box.querySelector('#mm-go').onclick = submit;

  const onKey = (e) => {
    if (!document.getElementById('mm-cur')) { cleanup(); return; }
    if (/^[1-5]$/.test(e.key)) add(+e.key - 1);
    else if (e.key === 'Backspace') { e.preventDefault(); guess.pop(); drawCur(); }
    else if (e.key === 'Enter') { e.preventDefault(); submit(); }
  };
  function cleanup() { document.removeEventListener('keydown', onKey); }
  document.addEventListener('keydown', onKey);
  drawCur();
}

// ---- Puzzle 3: Fridge code (digits live on 6F) ----------------------------

function puzzleKitchen(box) {
  const want = gameState.run.fridge.join('');
  const body = box.querySelector('#modal-body');
  body.innerHTML = `
    <div class="pz-sticky">MY CODE LIVES UPSTAIRS,<br>WITH THE PEOPLE WHO NEVER WORK OUT:<br>
      1 · how fast the empty treadmill runs<br>
      2 · the lives the arcade has left<br>
      3 · the only locker that opens<br>
      4 · the score that isn't eleven</div>
    ${notesPanel('Fridge', 'You haven’t written down any numbers yet.')}
    <div id="code-display" class="pz-code">----</div>
    <div id="keypad" style="display:grid;grid-template-columns:repeat(3,56px);gap:8px;justify-content:center;"></div>
    <p id="code-feedback" class="pz-fb"></p>`;
  const display = box.querySelector('#code-display');
  const pad = box.querySelector('#keypad');
  let code = '', done = false;

  const pressKey = (k) => {
    if (done) return;
    Audio1.beep(500 + (+k || 0) * 30, 0.05, 'square', 0.2);
    if (k === 'C') code = '';
    else if (k === '✓') {
      if (code === want) {
        done = true;
        display.textContent = 'OPEN';
        display.style.color = '#4aff9e';
        box.querySelector('#code-feedback').textContent = 'The seal sighs. Inside: a glowing shard between the expired yogurt.';
        cleanup();
        grantPiece('kitchen');
        delay(1600, () => closeModal());
        return;
      }
      box.querySelector('#code-feedback').textContent = code.length < 4 ? 'Four digits.' : 'Wrong. The fridge hums a little louder, mocking you.';
      Audio1.errorBuzz();
      code = '';
    } else if (code.length < 4) code += k;
    display.textContent = code.padEnd(4, '-');
  };
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '✓'].forEach(k => {
    const b = document.createElement('button');
    b.style.cssText = btnStyle('width:56px;padding:12px 0;');
    b.textContent = k;
    b.onclick = () => pressKey(k);
    pad.appendChild(b);
  });
  const onKey = (e) => {
    if (!document.getElementById('keypad')) { cleanup(); return; }
    if (/^[0-9]$/.test(e.key)) pressKey(e.key);
    else if (e.key === 'Backspace') { e.preventDefault(); code = code.slice(0, -1); display.textContent = code.padEnd(4, '-'); }
    else if (e.key === 'Enter') { e.preventDefault(); pressKey('✓'); }
  };
  function cleanup() { document.removeEventListener('keydown', onKey); }
  document.addEventListener('keydown', onKey);
}

// ---- Puzzle 4: Elevator wiring (net / rotate-the-tiles) -------------------

const N = 1, E = 2, S = 4, Wd = 8;
const DIRS = [[N, 0, -1, S], [E, 1, 0, Wd], [S, 0, 1, N], [Wd, -1, 0, E]];
const rotCW = (m) => ((m << 1) | (m >> 3)) & 15;

function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/**
 * Random spanning tree on a GW×GH grid → tile masks, then scrambled.
 * To keep it friendly, about half the tiles are LOCKED in their correct
 * rotation (drawn with bolts, can't be turned) — the player only works the
 * rest, and every scrambled tile is guaranteed to start wrong.
 */
export function makeNet(seed, GW = 4, GH = 4, lockFrac = 0.5) {
  const rnd = mulberry(seed);
  const sx = Math.floor((GW - 1) / 2), sy = Math.floor((GH - 1) / 2);
  const mask = new Array(GW * GH).fill(0);
  const seen = new Array(GW * GH).fill(false);
  const stack = [[sx, sy]];
  seen[sy * GW + sx] = true;
  while (stack.length) {
    // grow from a random frontier cell (Prim-ish) → bushier trees, fewer long snakes
    const pi = Math.floor(rnd() * stack.length);
    const [x, y] = stack[pi];
    const opts = DIRS.filter(([, dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < GW && ny < GH && !seen[ny * GW + nx];
    }).filter(([bit]) => (mask[y * GW + x] | bit) !== 15);   // no 4-way crosses
    if (!opts.length) { stack.splice(pi, 1); continue; }
    const [bit, dx, dy, back] = opts[Math.floor(rnd() * opts.length)];
    const nx = x + dx, ny = y + dy;
    mask[y * GW + x] |= bit;
    mask[ny * GW + nx] |= back;
    seen[ny * GW + nx] = true;
    stack.push([nx, ny]);
  }
  const solved = mask.slice();
  const src = sy * GW + sx;
  const locked = mask.map((m, i) => i === src || rnd() < lockFrac);
  const cur = mask.map((m, i) => {
    if (locked[i]) return m;
    // straight pieces look identical rotated 180°, so only offer real changes
    const opts = [1, 2, 3].map(r => { let v = m; for (let k = 0; k < r; k++) v = rotCW(v); return v; }).filter(v => v !== m);
    if (!opts.length) { locked[i] = true; return m; }
    return opts[Math.floor(rnd() * opts.length)];
  });
  // keep it bite-sized: at most 7 loose tiles
  const loose = cur.map((m, i) => i).filter(i => !locked[i]);
  while (loose.length > 7) {
    const i = loose.splice(Math.floor(rnd() * loose.length), 1)[0];
    locked[i] = true; cur[i] = solved[i];
  }
  return { GW, GH, sx, sy, solved, cur, locked };
}

export function netPowered(net) {
  const { GW, GH, sx, sy, cur } = net;
  const on = new Array(GW * GH).fill(false);
  const q = [[sx, sy]]; on[sy * GW + sx] = true;
  while (q.length) {
    const [x, y] = q.shift();
    const m = cur[y * GW + x];
    for (const [bit, dx, dy, back] of DIRS) {
      if (!(m & bit)) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const j = ny * GW + nx;
      if (!on[j] && (cur[j] & back)) { on[j] = true; q.push([nx, ny]); }
    }
  }
  return on;
}

export function netSolved(net) {
  const { GW, GH, cur } = net;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const m = cur[y * GW + x];
    for (const [bit, dx, dy, back] of DIRS) {
      if (!(m & bit)) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) return false;
      if (!(cur[ny * GW + nx] & back)) return false;
    }
  }
  return netPowered(net).every(Boolean);
}

function puzzleElevator(box) {
  let net = makeNet(gameState.run.wireSeed);
  let guard = 0;
  while (netSolved(net) && guard++ < 10) net = makeNet(gameState.run.wireSeed + guard);
  const T = 84, { GW, GH } = net;
  const body = box.querySelector('#modal-body');
  body.innerHTML = `
    <p>You seat the LIFT fuse. The panel buzzes awake, but the wiring is scrambled.
    <b>Turn the loose tiles</b> until every lamp is lit and no wire dangles into nothing.
    Bolted tiles are already right.</p>
    <canvas id="net-cv" width="${GW * T}" height="${GH * T}" style="display:block;margin:10px auto;border-radius:10px;cursor:pointer;background:#0b1220;max-width:100%;"></canvas>
    <p id="net-msg" class="pz-fb" style="color:#8fb8ff">Click = rotate clockwise · right-click = counter-clockwise</p>`;
  const cv = box.querySelector('#net-cv'), g = cv.getContext('2d');
  let moves = 0, won = false;

  const draw = () => {
    const on = netPowered(net);
    g.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = y * GW + x, m = net.cur[i], cx = x * T + T / 2, cy = y * T + T / 2;
      g.fillStyle = net.locked[i] ? '#1b2234' : ((x + y) % 2 ? '#14223c' : '#112038');
      g.fillRect(x * T, y * T, T, T);
      if (net.locked[i]) {            // bolts in the corners
        g.fillStyle = '#3a4560';
        for (const [bx, by] of [[8, 8], [T - 8, 8], [8, T - 8], [T - 8, T - 8]]) { g.beginPath(); g.arc(x * T + bx, y * T + by, 3.5, 0, 7); g.fill(); }
      } else {
        g.strokeStyle = '#2a4a7a'; g.lineWidth = 2; g.strokeRect(x * T + 3, y * T + 3, T - 6, T - 6);
      }
      if (hintTile === i && (performance.now() / 250 | 0) % 2) {
        g.strokeStyle = '#ff8866'; g.lineWidth = 4; g.strokeRect(x * T + 4, y * T + 4, T - 8, T - 8);
      }
      const lit = on[i];
      g.strokeStyle = lit ? '#ffd84a' : '#4a5670';
      g.lineWidth = 9; g.lineCap = 'round';
      if (lit) { g.shadowColor = '#ffb800'; g.shadowBlur = 12; } else g.shadowBlur = 0;
      for (const [bit, dx, dy] of DIRS) {
        if (!(m & bit)) continue;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + dx * T / 2, cy + dy * T / 2); g.stroke();
      }
      g.shadowBlur = 0;
      const deg = [N, E, S, Wd].filter(b => m & b).length;
      if (x === net.sx && y === net.sy) {
        g.fillStyle = '#ff9a2a'; g.fillRect(cx - 15, cy - 15, 30, 30);
        g.fillStyle = '#2a1400'; g.font = 'bold 18px Courier New'; g.textAlign = 'center'; g.fillText('⚡', cx, cy + 6);
      } else if (deg === 1) {
        g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2);
        g.fillStyle = lit ? '#fff2a0' : '#26304a'; g.fill();
        g.strokeStyle = lit ? '#ffd84a' : '#5a6684'; g.lineWidth = 3; g.stroke();
        if (lit) { g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,216,74,0.35)'; g.lineWidth = 4; g.stroke(); }
      } else {
        g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fillStyle = lit ? '#ffd84a' : '#4a5670'; g.fill();
      }
    }
    const lamps = net.cur.filter((m, i) => [N, E, S, Wd].filter(b => m & b).length === 1);
    const litLamps = net.cur.filter((m, i) => on[i] && [N, E, S, Wd].filter(b => m & b).length === 1);
    if (!won) box.querySelector('#net-msg').textContent = `Lamps lit: ${litLamps.length}/${lamps.length} · moves: ${moves} · click = rotate, right-click = back`;
  };

  const turn = (e, dir) => {
    if (won) return;
    const r = cv.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / r.width * GW), y = Math.floor((e.clientY - r.top) / r.height * GH);
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const i = y * GW + x;
    if (net.locked[i]) { Audio1.deny(); return; }
    if (hintTile === i) hintTile = -1;
    net.cur[i] = dir > 0 ? rotCW(net.cur[i]) : rotCW(rotCW(rotCW(net.cur[i])));
    moves++;
    Audio1.beep(260 + Math.random() * 60, 0.03, 'square', 0.15);
    draw();
    if (netSolved(net)) {
      won = true;
      Audio1.assemble();
      box.querySelector('#net-msg').style.color = '#4aff9e';
      box.querySelector('#net-msg').textContent = `POWER RESTORED in ${moves} moves. The lift groans awake; a shard ejects from the panel.`;
      grantPiece('elevator');
      delay(1800, () => closeModal());
    }
  };
  // hint 3 flashes one tile that's still wrong
  let hintTile = -1;
  const onHint = (e) => {
    if (!cv.isConnected) { document.removeEventListener('pz-hint', onHint); return; }
    if (e.detail.id !== 'elevator' || e.detail.level < 3 || won) return;
    hintTile = net.cur.findIndex((m, i) => !net.locked[i] && m !== net.solved[i]);
    const pulse = setInterval(() => { draw(); if (!cv.isConnected || hintTile < 0) clearInterval(pulse); }, 250);
  };
  document.addEventListener('pz-hint', onHint);
  cv.addEventListener('click', (e) => turn(e, 1));
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); turn(e, -1); });
  draw();
  // exposed for automated tests
  window.__net = net;
}

const PUZZLE_OPENERS = {
  meeting: puzzleMeeting,
  computer: puzzleComputer,
  kitchen: puzzleKitchen,
  elevator: puzzleElevator,
};

export function openPuzzle(id) {
  if (gameState.pieces[id]) {
    showDialogue('???', `${PUZZLES[id].name} — already solved. Its word was ${FRAG[id].word}.`, 2500, { interrupt: true });
    return;
  }
  if (id === 'elevator' && !gameState.items.fuse) {
    gameState.known.elevator = true;
    Audio1.deny();
    showDialogue('???', 'The panel is dead. An empty fuse socket gapes, labelled LIFT. Somewhere in this building there is a spare.', 4500, { interrupt: true });
    return;
  }
  Audio1.ensure();
  Audio1.interact();
  openModal({
    title: PUZZLES[id].name,
    width: id === 'meeting' ? 640 : 560,
    html: '<p>Loading...</p>',
    onMount: (box) => PUZZLE_OPENERS[id](box),
  });
}

export function giveHint(id) {
  if (gameState.pieces[id]) return;
  if (id === 'elevator' && !gameState.items.fuse) {   // free nudge, doesn't spend a hint
    showDialogue('???', 'Fuses don’t appear from nowhere. Facilities leaves notes — try the sign-in sheet at the 5F reception.', 4500, { interrupt: true });
    return;
  }
  const hints = HINTS[id] || PUZZLES[id].hints;
  const used = gameState.hintsUsed[id] || 0;
  if (used >= 3) {
    showDialogue('???', 'The voice falls silent. You are on your own with this one.', 3000, { interrupt: true });
    return;
  }
  gameState.hintsUsed[id] = used + 1;
  document.dispatchEvent(new CustomEvent('pz-hint', { detail: { id, level: used + 1 } }));
  Audio1.beep(330, 0.3, 'sine', 0.25);
  showDialogue('???', `(hint ${used + 1}/3) ${hints[used]}`, 5200, { interrupt: true });
}
