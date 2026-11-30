/**
 * DOM chrome: modals, HUD, dialogue queue, interact prompt, captions, the
 * journal (Tab/J) and the pause/settings menu. Engine-agnostic.
 */

import { Audio1 } from './audio.js';
import { gameState, pieceCount } from './state.js';
import { settings, saveSettings } from './settings.js';
import { PUZZLES } from './data/content.js';
import { FRAG, FRAG_ORDER } from './data/story3d.js';

export const overlay = () => document.getElementById('ui-overlay');
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

let modalEsc = null;
let wasLockedBeforeModal = false;

/** Set while the game itself releases the mouse, so that isn't read as "pause". */
export const lockGuard = { until: 0 };
export function releasePointer() {
  lockGuard.until = performance.now() + 400;
  document.exitPointerLock?.();
}

export function openModal({ title, width = 560, html, onMount }) {
  wasLockedBeforeModal = !!document.pointerLockElement;
  closeModal({ relock: false });
  releasePointer();
  const wrap = document.createElement('div');
  wrap.id = 'modal';
  wrap.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);z-index:400;display:flex;align-items:center;justify-content:center;';
  const box = document.createElement('div');
  box.className = 'modal-box';
  box.style.cssText = `width:${width}px;`;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <h2 style="color:#4a9eff;font-size:18px;margin:0;">${title}</h2>
      <div><span style="color:#667;font-size:12px;margin-right:10px;">H = hint</span>
      <button id="modal-close" style="background:none;border:1px solid #666;color:#aaa;border-radius:6px;padding:4px 10px;cursor:pointer;">✕ ESC</button></div>
    </div>
    <div id="modal-body" style="color:#d8d8e8;font-size:14px;line-height:1.5;">${html}</div>`;
  wrap.appendChild(box);
  overlay().appendChild(wrap);
  overlay().classList.add('has-modal');   // dialogue moves to the top while a puzzle is open
  modalEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', modalEsc);
  box.querySelector('#modal-close').addEventListener('click', () => closeModal());
  if (onMount) onMount(box);
  return box;
}

export function closeModal(opts = {}) {
  const relock = opts.relock !== false;
  const m = document.getElementById('modal');
  if (m) {
    if (modalEsc) document.removeEventListener('keydown', modalEsc);
    modalEsc = null;
    m.remove();
    overlay().classList.remove('has-modal');
    if (relock && wasLockedBeforeModal) {
      wasLockedBeforeModal = false;
      const c = document.getElementById('renderCanvas');
      try {
        const p = c?.requestPointerLock?.();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* no gesture at this moment — click re-locks as usual */ }
    }
  }
}

export const modalOpen = () => !!document.getElementById('modal');

export function btnStyle(extra = '') {
  return `padding:10px 18px;margin:4px;background:#22314a;border:2px solid #4a9eff;color:#dfeaff;border-radius:8px;cursor:pointer;font-family:'Courier New',monospace;font-size:15px;${extra}`;
}

// ---- dialogue queue ---------------------------------------------------
// Lines wait their turn instead of cutting each other off; on-screen time
// scales with length so long lines are readable. `interrupt` jumps the queue
// (system toggles, hints, direct responses to the player's action).

const dq = [];
let dCur = null, dTimer = null;

export function showDialogue(speaker, text, duration = 4000, opts = {}) {
  const ms = Math.max(duration, 1800 + String(text).length * 45);
  if (opts.interrupt) { dq.length = 0; endCurrent(); }
  if (dq.some(q => q.text === text) || (dCur && dCur.text === text)) return;
  dq.push({ speaker, text, ms });
  if (dq.length > 4) dq.shift();
  if (!dCur) nextDialogue();
}

function endCurrent() {
  clearTimeout(dTimer);
  const old = document.getElementById('dialogue-box');
  if (old) old.remove();
  dCur = null;
}

function nextDialogue() {
  endCurrent();
  const it = dq.shift();
  if (!it) return;
  dCur = it;
  const d = document.createElement('div');
  d.id = 'dialogue-box'; d.classList.add('visible');
  d.innerHTML = `<div class="speaker">${esc(it.speaker)}</div><div class="text">${esc(it.text)}</div>`;
  overlay().appendChild(d);
  Audio1.beep(240, 0.08, 'sine', 0.12);
  if (it.speaker === '???') Audio1.speak(it.text);
  dTimer = setTimeout(nextDialogue, it.ms);
}

export const dialogueBusy = () => !!dCur || dq.length > 0;
export function clearDialogue() { dq.length = 0; endCurrent(); }

// ---- captions (cutscene / ending) --------------------------------------

export function showCaption(text, { ms = 4200, top = false, style = '', cancel = null, voice = false } = {}) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'scene-caption' + (top ? ' top' : '') + (voice ? ' voice' : '');
    if (style) el.style.cssText = style;
    el.textContent = text;
    overlay().appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    let finished = false;
    const finish = () => { if (finished) return; finished = true; el.remove(); resolve(); };
    const t = setTimeout(() => {
      el.classList.remove('show');
      setTimeout(finish, 480);
    }, ms);
    if (cancel) cancel.then(() => { clearTimeout(t); finish(); });
  });
}

// ---- "click to look" nudge -------------------------------------------------

export function showLookHint() {
  if (document.getElementById('look-hint')) return;
  const el = document.createElement('div');
  el.id = 'look-hint';
  el.innerHTML = '\uD83D\uDDB1\uFE0F <b>Click the game screen</b> to look around with the mouse<small>Esc gives the mouse back \u00B7 or hold the left button and drag</small>';
  overlay().appendChild(el);
}
export function hideLookHint() {
  const el = document.getElementById('look-hint');
  if (!el || el.classList.contains('out')) return;
  el.classList.add('out');
  setTimeout(() => el.remove(), 500);
}

export function removeCaptionChrome() {
  clearDialogue();
  overlay().querySelectorAll('.scene-caption, #dialogue-box, #title-screen, #skip-btn, #look-hint').forEach((el) => el.remove());
}

// ---- HUD + interact prompt ---------------------------------------------

export function createHUD(label) {
  removeHUD();
  const hud = document.createElement('div');
  hud.id = 'hud'; hud.classList.add('visible');
  hud.innerHTML = `
    <div class="floor-label">${label}</div>
    <div class="puzzle-pieces" id="hud-pieces"></div>
    <div id="hud-words" class="hud-words"></div>
    <div style="margin-top:8px;font-size:11px;color:#999;">E interact · H hint · Tab journal · Esc pause</div>`;
  overlay().appendChild(hud);
  const prompt = document.createElement('div');
  prompt.id = 'interact-prompt';
  overlay().appendChild(prompt);
  updateHUD();
}

export function updateHUD() {
  const p = document.getElementById('hud-pieces');
  if (p) p.textContent = `Fragments: ${pieceCount()}/4${gameState.items.fuse && !gameState.pieces.elevator ? '  ·  🔌 LIFT fuse' : ''}`;
  const w = document.getElementById('hud-words');
  if (w) w.innerHTML = FRAG_ORDER.map(id => gameState.pieces[id]
    ? `<span style="color:${FRAG[id].color}">${FRAG[id].word}</span>` : '<span class="dim">•••</span>').join(' ');
}

export function removeHUD() {
  document.querySelectorAll('#hud, #interact-prompt').forEach((x) => x.remove());
}

export function setPrompt(text) {
  const el = document.getElementById('interact-prompt');
  if (!el) return;
  if (text) { if (el.textContent !== text) el.textContent = text; el.classList.add('visible'); }
  else el.classList.remove('visible');
}

// ---- field guide (how to play) ---------------------------------------------

export const GUIDE = [
  ['\u2726', '<b>Read everything.</b> Gold sparkles mark notes and clues; clues point you to puzzles.'],
  ['\u25C6', '<b>Four puzzles</b> hide across the <b>5th and 6th floors</b>. Each one you solve gives a <b>fragment</b> \u2014 a single word.'],
  ['\u25B2', '<b>Stairs</b> connect the floors. The elevator won\u2019t move until you carry all four fragments.'],
  ['\u270E', 'Everything you read lands in your <b>notebook (Tab)</b>. Stuck at a puzzle? <b>H</b> for a hint.'],
  ['\u25A3', 'Bring all four words to the <b>magnetic whiteboard</b> in the 5F Town Hall. Then\u2026 see what\u2019s behind it.'],
];

/** Non-blocking how-to-play card under the HUD. Fades by itself; G dismisses. */
export function showFieldGuide(ms = 24000) {
  document.getElementById('field-guide')?.remove();
  const el = document.createElement('div');
  el.id = 'field-guide';
  el.innerHTML = `<div class="fg-h">CENTERFIELD \u00B7 LATE SHIFT \u2014 FIELD GUIDE <span>G to dismiss \u00B7 Tab to reread</span></div>
    ${GUIDE.map(([i, t]) => `<div class="fg-row"><span class="fg-i">${i}</span><span>${t}</span></div>`).join('')}
    <div class="fg-keys">WASD move \u00B7 Shift sprint \u00B7 click to look \u00B7 E interact \u00B7 Esc pause</div>`;
  overlay().appendChild(el);
  const close = () => { document.removeEventListener('keydown', key); el.classList.add('out'); setTimeout(() => el.remove(), 700); };
  const key = (e) => { if ((e.key || '').toLowerCase() === 'g') close(); };
  document.addEventListener('keydown', key);
  setTimeout(close, ms);
}

// ---- journal (Tab / J) ---------------------------------------------------

const AREAS = { meeting: 'Meeting Room A (5F)', computer: 'Terminal, workstation aisle (5F)', kitchen: 'Fridge by the pantry (5F)', elevator: 'Elevator panel (5F)' };

export const journalOpen = () => !!document.getElementById('journal');

export function toggleJournal() {
  const old = document.getElementById('journal');
  if (old) { old.remove(); overlay().classList.remove('has-modal'); return false; }
  overlay().classList.add('has-modal');
  const leads = Object.keys(PUZZLES).filter(id => gameState.known[id] && !gameState.pieces[id]);
  const cats = {};
  gameState.notes.forEach(n => (cats[n.cat] = cats[n.cat] || []).push(n));
  const el = document.createElement('div');
  el.id = 'journal';
  el.innerHTML = `
    <div class="j-page">
      <div class="j-h">NOTEBOOK <span>Tab / J to close</span></div>
      <details class="j-guide"><summary>How to play</summary>${GUIDE.map(([i, t]) => `<div class="j-line">${i} ${t}</div>`).join('')}</details>
      <div class="j-sec">Fragments ${pieceCount()}/4</div>
      <div class="j-words">${FRAG_ORDER.map(id => gameState.pieces[id]
        ? `<span style="border-color:${FRAG[id].color};color:${FRAG[id].color}">${FRAG[id].word}</span>`
        : '<span class="dim">?</span>').join('')}</div>
      <div class="j-sec">Leads</div>
      ${leads.length ? leads.map(id => `<div class="j-line">▸ ${PUZZLES[id].name} — ${AREAS[id]}</div>`).join('')
        : `<div class="j-line dim">${pieceCount() === 4 ? '▸ Bring the four words to the magnetic whiteboard, 5F town hall.' : 'Nothing yet. Look for what doesn’t belong — gold sparkles mark things worth reading.'}</div>`}
      ${gameState.items.fuse && !gameState.pieces.elevator ? '<div class="j-line">🔌 Carrying: spare LIFT fuse</div>' : ''}
      ${Object.keys(cats).map(c => `<div class="j-sec">${esc(c)}</div>${cats[c].map(n => `<div class="j-line"><b>${esc(n.title)}</b> — ${esc(n.text)}</div>`).join('')}`).join('')}
    </div>`;
  overlay().appendChild(el);
  Audio1.beep(520, 0.05, 'sine', 0.15);
  return true;
}

// ---- pause / settings ------------------------------------------------------

export const pauseOpen = () => !!document.getElementById('pause-menu');

export function showPause({ onResume, onQuality }) {
  if (pauseOpen()) return;
  const el = document.createElement('div');
  el.id = 'pause-menu';
  el.innerHTML = `
    <div class="p-box">
      <div class="p-title">PAUSED</div>
      <label>Mouse sensitivity <input type="range" id="s-sens" min="0.3" max="2.5" step="0.1" value="${settings.sensitivity}"></label>
      <label><input type="checkbox" id="s-inv" ${settings.invertY ? 'checked' : ''}> Invert look Y</label>
      <label>Volume <input type="range" id="s-vol" min="0" max="1" step="0.05" value="${settings.volume}"></label>
      <label><input type="checkbox" id="s-voice" ${settings.voice ? 'checked' : ''}> Narrator voice</label>
      <label>Graphics <select id="s-q">
        <option value="auto">Auto</option><option value="high">High (bloom, grain)</option><option value="low">Low</option></select></label>
      <button id="p-resume" style="${btnStyle('margin-top:14px;width:100%;')}">Resume ▸</button>
      <div class="p-keys">WASD move · Shift sprint · E interact · H hint · Tab journal · V voice</div>
    </div>`;
  overlay().appendChild(el);
  el.querySelector('#s-q').value = settings.quality;
  const upd = () => {
    settings.sensitivity = +el.querySelector('#s-sens').value;
    settings.invertY = el.querySelector('#s-inv').checked;
    settings.volume = +el.querySelector('#s-vol').value;
    settings.voice = el.querySelector('#s-voice').checked;
    const q = el.querySelector('#s-q').value;
    const qChanged = q !== settings.quality;
    settings.quality = q;
    Audio1.setVolume(settings.volume);
    Audio1.voiceOn = settings.voice;
    if (qChanged && onQuality) onQuality();
    saveSettings();
  };
  el.querySelectorAll('input,select').forEach(i => { i.oninput = upd; i.onchange = upd; });
  el.querySelector('#p-resume').onclick = () => {
    el.remove();
    const c = document.getElementById('renderCanvas');
    try { const p = c.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    onResume && onResume();
  };
}

export function hidePause() { document.getElementById('pause-menu')?.remove(); }

// ---- screen effects ------------------------------------------------------

export function flashScreen(ms = 600, color = 'rgba(255,255,255,0.95)') {
  return new Promise((resolve) => {
    const f = document.createElement('div');
    f.style.cssText = `position:absolute;top:0;left:0;width:100%;height:100%;background:${color};z-index:600;opacity:1;transition:opacity ${ms}ms ease-out;pointer-events:none;`;
    overlay().appendChild(f);
    requestAnimationFrame(() => { f.style.opacity = 0; });
    setTimeout(() => { f.remove(); resolve(); }, ms + 60);
  });
}

export function glitchScreen(ms = 320) {
  const c = document.getElementById('renderCanvas');
  if (!c) return;
  c.style.transition = 'none';
  c.style.filter = `hue-rotate(${Math.random() * 90 - 45}deg) saturate(2) contrast(1.3)`;
  c.style.transform = `translate(${Math.random() * 8 - 4}px, ${Math.random() * 6 - 3}px) skewX(${Math.random() * 3 - 1.5}deg)`;
  setTimeout(() => {
    c.style.filter = '';
    c.style.transform = '';
  }, ms);
}
