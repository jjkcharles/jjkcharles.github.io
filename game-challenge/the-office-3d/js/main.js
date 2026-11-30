/**
 * THE OFFICE 3D — orchestrator.
 *
 * Flow: title → intro flythrough → first-person exploration of floors 5 & 6
 * → four puzzles (clues live in the world) → magnetic whiteboard word order
 * → AI Token Monster → ending → replay. All paths are relative; the whole
 * folder is the deliverable (see repo AGENTS.md).
 */

import { BABYLON } from './babylon-global.js';
import { createWorld, buildFloor, MAP5, MAP6, clueRevealText, proxLines } from './world.js';
import { Player } from './player.js';
import { gameState, resetGameState, pieceCount } from './state.js';
import { settings } from './settings.js';
import { FRAG, FRAG_ORDER } from './data/story3d.js';
import { Audio1 } from './audio.js';
import {
  overlay, modalOpen, btnStyle, showDialogue, dialogueBusy, clearDialogue,
  createHUD, updateHUD, removeHUD, setPrompt, flashScreen,
  showCaption, toggleJournal, journalOpen, showPause, hidePause, pauseOpen,
  lockGuard, releasePointer, showFieldGuide, showLookHint, hideLookHint,
} from './ui.js';
import { openPuzzle, giveHint } from './puzzles.js';
import { createMinimap, drawMinimap, removeMinimap, resetMinimap } from './minimap.js';
import { tickAnims } from './props.js';
import { startHunt } from './tokenhunt.js';
import { playIntro, playEnding } from './cinematic.js';

const DEBUG = new URLSearchParams(location.search).has('debug');

const canvas = document.getElementById('renderCanvas');
const world = createWorld(canvas);
const { engine, scene, cam } = world;
const player = new Player(cam, canvas);

let W = null;            // current floor context
let currentFloor = 'f5';
let inCinematic = false;
let inBoss = false;
let paused = true;
let lastPuzzle = null;
let __lastTick = performance.now();

// ---------------------------------------------------------------- boot / title

const BUILD = 'v0.5';
let titleRaf = null;

function showTitle() {
  // live backdrop: the night office, from the spot the intro's first shot starts
  if (!W) enterFloor('f5', { intro: true });
  W.interactables.forEach(it => { it.marker?.setEnabled(false); it.ring?.setEnabled(false); });
  const t0 = performance.now();
  const baseYaw = Math.atan2(20 - 37.5, 22 - 27.6);
  const drift = () => {
    titleRaf = requestAnimationFrame(drift);
    const t = (performance.now() - t0) / 1000;
    cam.position.set(37.5, 2.45, 27.6);
    cam.rotation.set(0.1 + Math.sin(t * 0.21) * 0.02, baseYaw + Math.sin(t * 0.11) * 0.22, 0);
  };
  drift();

  const k = (x) => `<kbd>${x}</kbd>`;
  const el = document.createElement('div');
  el.id = 'title-screen';
  el.innerHTML = `
    <div class="t-panel">
      <div class="t-kicker">CENTERFIELD · THE LATE SHIFT</div>
      <div class="t-logo">THE OFFICE<span class="t-3d">3D</span></div>
      <p class="t-blurb">
        11:47 PM. Deadline at nine. Your AI assistant wrote most of this sprint;
        you mostly pressed Enter. One more prompt, then home.
      </p>
      <p class="t-hook">Something mankind has sought for decades is hidden on these floors.</p>
      <button id="start-btn" class="t-start">Clock In ▸</button>
      <div class="t-pills">
        <span>🎧 Headphones recommended</span>
        <span>⏱ About 25 minutes</span>
        <span>🖱 Click the game screen to look around</span>
      </div>
      <div class="t-keys">
        <div>${k('W')}${k('A')}${k('S')}${k('D')} move</div>
        <div>${k('Shift')} sprint</div>
        <div>${k('E')} interact</div>
        <div>${k('H')} hint</div>
        <div>${k('Tab')} notebook</div>
        <div>${k('Esc')} pause</div>
      </div>
    </div>
    <div class="t-build">build ${BUILD}</div>`;
  overlay().appendChild(el);
  el.querySelector('#start-btn').onclick = async () => {
    Audio1.ensure();
    cancelAnimationFrame(titleRaf); titleRaf = null;
    el.remove();
    await runIntro();
  };
}

async function runIntro() {
  inCinematic = true;
  paused = true;
  // the intro is filmed on the real floor (already built behind the title)
  if (!W) enterFloor('f5', { intro: true });
  const pose = await playIntro(world, W);
  player.spawnAt(pose.x, pose.z, pose.yaw);
  inCinematic = false;
  revealChrome();
  paused = false;
  player.enabled = true;
  gameState.visited.f5 = true;
  showDialogue('???', 'Begin.', 1800);
  setTimeout(() => showDialogue('???', 'The doors are locked. Only you are here. Read everything.', 3600), 2600);
  setTimeout(() => { if (!inBoss) showFieldGuide(); }, 1400);
  showLookHint();
}

function revealChrome() {
  createHUD(W.label);
  createMinimap();
  ['hud', 'minimap'].forEach(id => document.getElementById(id)?.classList.add('fade-in'));
}

// ---------------------------------------------------------------- floor entry

function enterFloor(key, opts = {}) {
  currentFloor = key;
  const map = key === 'f5' ? MAP5 : MAP6;
  if (W) W.dispose();
  W = buildFloor(world, map);

  map.lockedDoors.forEach(d => W.interactables.push({
    x: d.x + 0.5, z: d.y + 0.5, gx: d.x, gz: d.y,
    label: 'Locked Door', locked: true,
    dialog: 'Locked from the inside. This room isn’t on any floor plan anymore.',
  }));

  player.setColliders(W.colliders);
  const sp = gameState.returnPoint;
  gameState.returnPoint = null;
  const px = sp ? sp.x : map.spawn.x + 0.5;
  const pz = sp ? sp.z : map.spawn.y + 0.5;
  const yaw = Math.atan2(20 - px, 15 - pz);
  player.spawnAt(px, pz, yaw);

  if (!opts.intro) { createHUD(W.label); createMinimap(); }
  Audio1.ensure();
  Audio1.progress = pieceCount();
  Audio1.ambience('dream');
  Audio1.clearEmitters();
  W.sounds.forEach(s => Audio1.addEmitter(s.kind, s.x, s.z));
  inBoss = false;
  scene.fogDensity = 0.017;
  if (opts.intro) { paused = true; player.enabled = false; return; }
  paused = false;
  player.enabled = true;

  if (!gameState.visited.f5 && map === MAP5) {
    gameState.visited.f5 = true;
    setTimeout(() => showDialogue('???', 'The doors are locked. Only you are here. Read everything.', 4500), 900);
  } else if (!gameState.visited.f6 && map === MAP6) {
    gameState.visited.f6 = true;
    setTimeout(() => showDialogue('???', 'The top floor. It plays while no one watches. It moves while no one runs. Numbers live here.', 4000), 900);
  }
}

// ---------------------------------------------------------------- interaction

function nearest() {
  let best = null, bestD = Infinity;
  for (const it of W.interactables) {
    const d = Math.hypot(it.x - player.x, it.z - player.z);
    // within reach, and a slight preference for what you're looking at
    const score = d - (player.facing(it.x, it.z, 0.7) ? 0.6 : 0);
    if (d < 2.1 && score < bestD) { bestD = score; best = it; }
  }
  return best;
}

function interact() {
  const near = nearest();
  if (!near) return;

  if (near.puzzle) { lastPuzzle = near.puzzle; openPuzzle(near.puzzle); updateHUD(); return; }
  if (near.whiteboard) { handleWhiteboard(); return; }

  if (near.transport) {
    if (near.transport === 'elevator' && currentFloor === 'f5' && pieceCount() < 4) {
      Audio1.deny();
      showDialogue('???', 'The elevator demands a badge you do not have. Something below this building counts what you carry... The stairs, however, are honest.', 5000, { interrupt: true });
      return;
    }
    Audio1.interact();
    gameState.returnPoint = { x: player.x, z: player.z };
    travel(currentFloor === 'f5' ? 'f6' : 'f5');
    return;
  }

  Audio1.ensure();
  if (near.locked) { Audio1.deny(); showDialogue('SYSTEM', near.dialog, 3000, { interrupt: true }); return; }

  let line = near.onInteract ? near.onInteract() : near.dialog;
  if (!line) return;
  Audio1.interact();
  if (near.reveals) {
    gameState.clueRead[near.key] = true;
    if (near.marker) { near.marker.dispose(); near.marker = null; }
    if (near.ring) { near.ring.dispose(); near.ring = null; }
    if (!gameState.pieces[near.reveals] && !gameState.known[near.reveals]) {
      gameState.known[near.reveals] = true;
      line += clueRevealText(near);
    }
  }
  updateHUD();
  showDialogue('???', line, 4500, { interrupt: true });
}

async function travel(key) {
  paused = true;
  player.enabled = false;
  await flashScreen(500, 'rgba(10,10,25,0.95)');
  inBoss = false;
  enterFloor(key);
  paused = false;
  showCaption(`\u2014 ${W.floorName} \u2014\n${W.subtitle || ''}`, { ms: 2600, top: true });
}

// BotW-style proximity voice: close tier always nudges once; the far tier only
// for areas a clue already pointed you to. Whispers pan toward the station.
let proxLock = 0;
function proximityGuide() {
  if (dialogueBusy() || performance.now() < proxLock) return;
  let best = null;
  const stations = W.interactables.filter(i => i.puzzle && !gameState.pieces[i.puzzle]);
  for (const st of stations) {
    const dist = Math.hypot(st.x - player.x, st.z - player.z);
    const lines = proxLines(st.puzzle);
    if (dist <= 5 && !gameState.proxVoice[st.puzzle + '#1']) {
      gameState.known[st.puzzle] = true;
      best = { id: st.puzzle, i: 1, line: lines[1], st };
    } else if (dist <= 13 && gameState.known[st.puzzle] && !gameState.proxVoice[st.puzzle + '#0'] && !best) {
      best = { id: st.puzzle, i: 0, line: lines[0], st };
    }
  }
  if (best) {
    gameState.proxVoice[best.id + '#' + best.i] = true;
    if (best.i === 1) gameState.proxVoice[best.id + '#0'] = true;
    proxLock = performance.now() + 6500;
    Audio1.ensure();
    Audio1.whisperPanned(player.dirTo(best.st.x, best.st.z), player.forward());
    showDialogue('???', best.line, 4500);
  }
}

// ---------------------------------------------------------------- whiteboard

function handleWhiteboard() {
  if (pieceCount() < 4) {
    showDialogue('???', `The magnetic whiteboard is hungry. ${pieceCount()}/4 fragments fed to it so far.`, 3200, { interrupt: true });
    Audio1.deny();
    return;
  }
  if (document.getElementById('puzzle-assembly')) return;
  paused = true;
  releasePointer();
  Audio1.ensure();

  const ui = document.createElement('div');
  ui.id = 'puzzle-assembly';
  ui.innerHTML = `
    <div class="wb-box">
      <h2>Magnetic Whiteboard</h2>
      <div class="wb-sub">Four words, one sentence. Snap the fragments into the order they want to be read.</div>
      <div id="wb-tray" class="wb-tray"></div>
      <div id="wb-slots" class="wb-slots"></div>
      <div id="board-result" style="min-height:96px;"></div>
      <button id="board-btn" style="${btnStyle('margin-top:10px;')}" disabled>Read the board</button>
    </div>`;
  overlay().appendChild(ui);

  const tray = ui.querySelector('#wb-tray'), slots = ui.querySelector('#wb-slots');
  const placed = [null, null, null, null];
  const ids = FRAG_ORDER.slice().sort(() => Math.random() - 0.5);
  const res = ui.querySelector('#board-result'), btn = ui.querySelector('#board-btn');
  let solved = false;

  const draw = () => {
    tray.innerHTML = ''; slots.innerHTML = '';
    ids.forEach(id => {
      if (placed.includes(id)) return;
      const b = document.createElement('div');
      b.className = 'wb-frag'; b.style.borderColor = FRAG[id].color; b.style.color = FRAG[id].color;
      b.textContent = FRAG[id].word;
      b.onclick = () => {
        if (solved) return;
        const i = placed.indexOf(null); if (i < 0) return;
        placed[i] = id;
        Audio1.beep(400 + i * 90, 0.1, 'sine', 0.4);
        draw(); check();
      };
      tray.appendChild(b);
    });
    placed.forEach((id, i) => {
      const s = document.createElement('div');
      s.className = 'wb-slot' + (id ? ' full' : '');
      if (id) { s.textContent = FRAG[id].word; s.style.background = FRAG[id].color; }
      else s.textContent = i + 1;
      s.onclick = () => { if (!solved && id) { placed[i] = null; Audio1.beep(300, 0.05, 'square', 0.2); draw(); } };
      slots.appendChild(s);
    });
  };
  const check = () => {
    if (placed.includes(null)) { res.innerHTML = ''; return; }
    if (placed.every((id, i) => id === FRAG_ORDER[i])) {
      solved = true;
      Audio1.assemble();
      res.innerHTML = `
        <div class="wb-reveal">
          <div class="wb-sentence">THINK YOUR OWN THOUGHTS</div>
          <div>The handwriting on the board looks oddly familiar.<br>
          Every prompt you typed instead of thinking was paid for in tokens \u2014 and something has been eating them.
          The board shivers. Behind it: a cold draft, the hum of servers, and chewing.<br><b>Go take them back.</b></div>
        </div>`;
      btn.disabled = false; btn.textContent = 'Step Through \u25B8';
    } else {
      Audio1.errorBuzz();
      res.innerHTML = '<div style="color:#ff8866;margin-top:10px;">The magnets repel each other and clatter to the tray. That isn’t a sentence anyone would write.</div>';
      slots.classList.add('shake');
      setTimeout(() => { slots.classList.remove('shake'); placed.fill(null); draw(); }, 700);
    }
  };
  draw();
  btn.onclick = () => {
    if (!solved) return;
    ui.remove();
    gameState.whiteboardAssembled = true;
    startFight();
  };
  // escape backs out without losing anything
  const escKey = (e) => {
    if (e.key !== 'Escape' || !document.getElementById('puzzle-assembly')) return;
    document.removeEventListener('keydown', escKey);
    if (!solved) { ui.remove(); paused = false; }
  };
  document.addEventListener('keydown', escKey);
}

async function startFight() {
  inBoss = true;
  paused = true;
  player.enabled = false;
  clearDialogue();
  hideLookHint();
  document.getElementById('field-guide')?.remove();
  removeHUD();
  removeMinimap();
  setPrompt(null);
  Audio1.clearEmitters();
  if (W) W.root.setEnabled(false);
  W.lights.forEach(l => l.setEnabled(false));
  await flashScreen(700, 'rgba(10,0,20,0.95)');
  await startHunt(world, player);      // loses reset the floor internally; it only ever resolves on a win
  await finishGame();
}

async function finishGame() {
  inBoss = false;
  removeHUD();
  paused = true;
  player.enabled = false;
  const w = W; W = null;           // the ending films its rush-out on this floor, then disposes it
  await playEnding(world, w);
  resetGameState();
  resetMinimap();
  Audio1.progress = 0;
  showTitle();
}

// ---------------------------------------------------------------- pause / journal

function playing() { return !paused && !inBoss && !inCinematic && !!W; }

let pauseAt = 0;
function relock() {
  try { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* click re-locks */ }
}
function openPause() {
  if (!playing() || modalOpen() || pauseOpen()) return;
  pauseAt = performance.now();
  player.clearKeys();
  showPause({ onResume: () => {}, onQuality: () => world.applyQuality() });
}

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) return;
  if (performance.now() < lockGuard.until) return;   // the game released it on purpose
  if (journalOpen()) return;
  openPause();
});

// ---------------------------------------------------------------- input

document.addEventListener('keydown', (e) => {
  if (inCinematic || inBoss) return;
  const k = (e.key || '').toLowerCase();
  if (k === 'tab' || k === 'j') {
    if (!W || paused || modalOpen() || pauseOpen()) { if (k === 'tab') e.preventDefault(); return; }
    e.preventDefault();
    if (toggleJournal()) { player.clearKeys(); releasePointer(); } else relock();
    return;
  }
  if (journalOpen()) { if (k === 'escape') { toggleJournal(); relock(); } return; }
  if (pauseOpen()) { if ((k === 'escape' || k === 'p') && performance.now() - pauseAt > 350) { hidePause(); relock(); } return; }
  if (modalOpen()) {
    if (k === 'h' && lastPuzzle) giveHint(lastPuzzle);
    return;
  }
  if (paused) return;
  if (k === 'e') interact();
  else if (k === 'p' || k === 'escape') { releasePointer(); openPause(); }
  else if (k === 'h') {
    const near = nearest();
    if (near && near.puzzle) giveHint(near.puzzle);
    else showDialogue('SYSTEM', 'Hints work at puzzle stations (or inside a puzzle). Tab opens your notebook.', 2600, { interrupt: true });
  } else if (k === 'v') {
    const on = Audio1.toggleVoice();
    showDialogue('SYSTEM', on ? 'Narrator voice: ON' : 'Narrator voice: OFF', 1800, { interrupt: true });
  } else if (k === 'b' && DEBUG) {
    FRAG_ORDER.forEach(id => gameState.pieces[id] = true);
    updateHUD();
    startFight();
  }
  Audio1.ensure();
});

canvas.addEventListener('pointerdown', () => { if (!paused && !inCinematic) hideLookHint(); });
canvas.addEventListener('click', () => {
  if (!paused && !modalOpen()) Audio1.ensure();
});

// ---------------------------------------------------------------- main loop

let creakLock = 0;
function gameTick(dt) {
  const pausedNow = paused || modalOpen() || pauseOpen() || journalOpen();
  if (!pausedNow && W) {
    player.update(dt);
    if (player.locked || player.dragging) hideLookHint();

    const t = performance.now() / 1000;
    W.markers.forEach((m, i) => {
      m.rotation.y += dt * 2;
      m.position.y = 1.55 + Math.sin(t * 2 + i * 1.3) * 0.07;
    });
    for (const it of W.interactables) {
      if (it.puzzle && it.marker && gameState.pieces[it.puzzle] && it.marker.material.name !== 'neonGreen') {
        it.marker.material = W.M.neonGreen;
      }
      // clues you walk near show up on the minimap
      if (it.reveals && !gameState.seen[it.key] && Math.hypot(it.x - player.x, it.z - player.z) < 8) gameState.seen[it.key] = true;
    }
    // the chairs that turn when you aren't looking
    for (const w of W.watchers) {
      const d = Math.hypot(w.x - player.x, w.z - player.z);
      if (d < 2.5 || player.facing(w.x, w.z, 0.25)) continue;
      const want = Math.atan2(player.x - w.x, player.z - w.z);
      let diff = Math.abs(want - w.node.rotation.y) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 0.5) {
        w.node.rotation.y = want;
        if (d < 10 && performance.now() > creakLock) { Audio1.creak(); creakLock = performance.now() + 9000; }
      }
    }
    tickAnims(W, dt);
    if (W.tickExtras) W.tickExtras(dt);
    if (W.decorTick) W.decorTick(dt, player.x, player.z);
    proximityGuide();
    drawMinimap(W, player);
    Audio1.updateListener(player.x, player.z, player.yaw);

    const near = nearest();
    if (near) {
      let label = near.label || 'Investigate';
      if (near.puzzle && gameState.pieces[near.puzzle]) label += ` (solved — ${FRAG[near.puzzle].word})`;
      else if (near.transport) {
        const gated = near.transport === 'elevator' && currentFloor === 'f5' && pieceCount() < 4;
        label += ` — ${gated ? '🔒 needs 4 fragments' : 'go?'}`;
      }
      else if (near.whiteboard) label += ` — ${pieceCount() < 4 ? `${pieceCount()}/4 fragments` : 'assemble?'}`;
      setPrompt(near.puzzle && !gameState.pieces[near.puzzle] ? `[E] ${label}   [H] hint` : `[E] ${label}`);
    } else {
      setPrompt(null);
    }
  } else if (W && !inBoss) {
    if (inCinematic) { tickAnims(W, dt); if (W.tickExtras) W.tickExtras(dt); }
    Audio1.updateListener(cam.position.x, cam.position.z, cam.rotation.y);
  }
}

(function gameLoop() {
  requestAnimationFrame(gameLoop);
  const now = performance.now();
  const dt = Math.min(0.05, (now - __lastTick) / 1000);
  __lastTick = now;
  gameTick(dt);
})();

engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());

document.getElementById('loading')?.remove();
showTitle();

// Debug handle (used by automated smoke tests too)
window.TO3D = { world, player, gameState,
  stats: () => ({
    fps: Math.round(engine.getFps()),
    meshes: scene.meshes.length,
    active: scene.getActiveMeshes().length,
    floor: currentFloor,
    paused, inBoss, inCine: inCinematic,
    hasW: !!W, modal: modalOpen(), pauseMenu: pauseOpen(), journal: journalOpen(),
    pos: { x: +player.x.toFixed(2), z: +player.z.toFixed(2) },
    pieces: pieceCount(),
    quality: world.quality,
  }),
  test: {
    teleport: (x, z, yaw = 0) => { player.spawnAt(x, z, yaw); },
    press: (key) => document.dispatchEvent(new KeyboardEvent('keydown', { key })),
    release: (key) => document.dispatchEvent(new KeyboardEvent('keyup', { key })),
    grantAll: () => { FRAG_ORDER.forEach(id => gameState.pieces[id] = true); updateHUD(); },
    enterFloor,
    hits: (x, z) => player._hits(x, z),
    interactables: () => (W ? W.interactables.map(i => ({ label: i.label, x: i.x, z: i.z, puzzle: i.puzzle, key: i.key })) : []),
    transports: () => (W ? W.transports.map(t => ({ label: t.label, x: t.x, z: t.z, whiteboard: !!t.whiteboard })) : []),
    nearest: () => { const n = nearest(); return n ? { label: n.label, x: n.x, z: n.z } : null; },
    interact,
  },
};
