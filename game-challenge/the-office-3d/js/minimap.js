/**
 * Pocket minimap (bottom-right): the floor plan seen from above, revealed as
 * you explore (fog-of-war, ~5 m around you). Puzzle stations only appear once
 * a clue or a whisper told you about them; gold clue sparkles appear once
 * you've been near them and fade when read. Heading-aware player arrow.
 */

import { gameState } from './state.js';

let cvs = null;
let ctx = null;
const S = 5;              // px per meter (40x30 floor -> 200x150)
const explored = {};      // floorKey -> Uint8Array(40*30)
const REVEAL = 5;

export function resetMinimap() { for (const k in explored) delete explored[k]; }

export function createMinimap() {
  removeMinimap();
  cvs = document.createElement('canvas');
  cvs.id = 'minimap';
  cvs.width = 40 * S + 10;
  cvs.height = 30 * S + 10;
  document.getElementById('ui-overlay').appendChild(cvs);
  ctx = cvs.getContext('2d');
}

export function removeMinimap() {
  const el = document.getElementById('minimap');
  if (el) el.remove();
  cvs = null; ctx = null;
}

function markExplored(fk, px, pz) {
  const ex = explored[fk] || (explored[fk] = new Uint8Array(40 * 30));
  const cx = Math.floor(px), cz = Math.floor(pz);
  for (let z = cz - REVEAL; z <= cz + REVEAL; z++)
    for (let x = cx - REVEAL; x <= cx + REVEAL; x++) {
      if (x < 0 || z < 0 || x >= 40 || z >= 30) continue;
      if ((x - cx) ** 2 + (z - cz) ** 2 <= REVEAL * REVEAL) ex[z * 40 + x] = 1;
    }
  return ex;
}

export function drawMinimap(W, player) {
  if (!cvs || !W) return;
  const map = W.map;
  const ex = markExplored(W.fk, player.x, player.z);
  const t = performance.now() / 1000;
  ctx.clearRect(0, 0, cvs.width, cvs.height);
  ctx.save();
  ctx.translate(5, 5);

  ctx.fillStyle = 'rgba(20,24,40,0.55)';
  ctx.fillRect(0, 0, 40 * S, 30 * S);
  ctx.fillStyle = '#41415c';
  for (const w of map.walls) ctx.fillRect(w.x * S, w.y * S, w.w * S, w.h * S);

  ctx.fillStyle = '#a84a4a';
  for (const d of map.lockedDoors) ctx.fillRect(d.x * S, d.y * S, S, S);

  ctx.fillStyle = 'rgba(120,110,140,0.35)';
  for (const cl of map.desks) {
    const sx = cl.sx || 2.5, sy = cl.sy || 2.7;
    for (let r = 0; r < cl.r; r++)
      for (let c = 0; c < cl.c; c++)
        ctx.fillRect((cl.x + c * sx) * S, (cl.y + r * sy) * S, S * 1.4, S * 0.7);
  }

  // fog over unexplored cells
  ctx.fillStyle = 'rgba(6,7,14,0.92)';
  for (let z = 0; z < 30; z++) for (let x = 0; x < 40; x++)
    if (!ex[z * 40 + x]) ctx.fillRect(x * S, z * S, S, S);

  const isEx = (x, z) => ex[Math.floor(z) * 40 + Math.floor(x)];

  ctx.fillStyle = '#7fd0ff';
  for (const tr of W.transports) if (isEx(tr.x, tr.z)) dot(tr.x, tr.z, 2.4);

  // puzzle stations — only once you know of them
  for (const it of W.interactables) {
    if (!it.puzzle) continue;
    const solved = !!gameState.pieces[it.puzzle];
    if (!solved && !gameState.known[it.puzzle]) continue;
    ctx.fillStyle = solved ? '#2ecc71' : '#4a9eff';
    dot(it.x, it.z, 3.2);
    if (!solved) {
      ctx.strokeStyle = 'rgba(74,158,255,0.5)';
      ctx.beginPath(); ctx.arc(it.x * S, it.z * S, 5 + Math.sin(t * 3) * 1.5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // unread clues you've walked past: pulsing gold sparkles
  for (const it of W.interactables) {
    if (!it.reveals || gameState.clueRead[it.key] || !gameState.seen[it.key]) continue;
    const r = 2.6 + Math.abs(Math.sin(t * 2.4)) * 2;
    ctx.fillStyle = '#ffd75e';
    dot(it.x, it.z, r);
    ctx.strokeStyle = 'rgba(255,215,94,0.55)';
    ctx.beginPath(); ctx.arc(it.x * S, it.z * S, r + 2.5, 0, Math.PI * 2); ctx.stroke();
  }

  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const px = player.x * S, pz = player.z * S;
  const perpx = fz, perpz = -fx;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(px + fx * 5, pz + fz * 5);
  ctx.lineTo(px - fx * 3 + perpx * 3, pz - fz * 3 + perpz * 3);
  ctx.lineTo(px - fx * 3 - perpx * 3, pz - fz * 3 - perpz * 3);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  function dot(mx, mz, r) {
    ctx.beginPath(); ctx.arc(mx * S, mz * S, r, 0, Math.PI * 2); ctx.fill();
  }
}
