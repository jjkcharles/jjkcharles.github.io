/**
 * Procedural texture engine — everything painted into DynamicTextures at
 * load, zero image files. Covers: wallpaper & drop-ceiling, wood grain &
 * brushed metal, living CRT screens, readable notices, zone-tinted carpets
 * and distinguishable appliance faces (fridge, elevator, counters).
 * All patterns are seeded so every playthrough looks identical.
 */

const BABYLON = window.BABYLON;

// deterministic RNG so the dream never changes carpet stains between visits
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tex(scene, name, w, h, draw, seed = 1) {
  const dt = new BABYLON.DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(dt.getContext(), w, h, mulberry(seed));
  dt.update();
  dt.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
  dt.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  return dt;
}

function mat(scene, name, t, { spec = 0.04, emiss = 0 } = {}) {
  const m = new BABYLON.StandardMaterial(name, scene);
  m.diffuseTexture = t;
  m.specularColor = new BABYLON.Color3(spec, spec, spec + 0.02);
  if (emiss) m.emissiveColor = new BABYLON.Color3(emiss, emiss, emiss);
  return m;
}

// ---------------------------------------------------------------- structure

function drawWallpaper(g, w, h, rnd) {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#74748a'); grd.addColorStop(0.5, '#66667a'); grd.addColorStop(1, '#5b5b6e');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  // faint vertical stripes
  g.fillStyle = 'rgba(255,255,255,0.03)';
  for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 8, h);
  // panel seams
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
  [0.25, 0.5, 0.75].forEach(f => { g.beginPath(); g.moveTo(w * f, 0); g.lineTo(w * f, h); g.stroke(); });
  // trim bands top & bottom (read as baseboard/crown whichever way the face flips)
  for (const y of [h * 0.06, h * 0.9]) {
    g.fillStyle = '#4b4b5c'; g.fillRect(0, y, w, h * 0.1);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, y, w, 3);
    g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(0, y + h * 0.1 - 3, w, 3);
  }
  // scuffs & marks
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.05 + rnd() * 0.10})`;
    g.lineWidth = 1 + rnd() * 2;
    const x = rnd() * w, y = rnd() * h, l = 4 + rnd() * 18;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + l * (rnd() - 0.5)); g.stroke();
  }
}

function drawCeiling(g, w, h, rnd) {
  g.fillStyle = '#dfe3ea'; g.fillRect(0, 0, w, h);
  const cell = w / 64;                       // ≈0.625 m drop tiles across 40 m
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    const r = rnd();
    if (r < 0.018) { g.fillStyle = '#20222c'; g.fillRect(x + 1, y + 1, cell - 2, cell - 2); }   // missing tile — the void peeks
    else if (r < 0.05) { g.fillStyle = '#c2c6cf'; g.fillRect(x, y, cell, cell); }               // stained tile
    else if (r < 0.075) { g.fillStyle = '#9aa0ae'; g.fillRect(x + cell * 0.2, y + cell * 0.2, cell * 0.6, cell * 0.6); } // vent
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.strokeRect(x, y, cell, cell);
  }
}

// ------------------------------------------------------------------ materials

function drawWood(g, w, h, rnd) {
  g.fillStyle = '#7a5c3a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    const warp = Math.sin(y * 0.12 + rnd() * 0.4) * 6;
    g.strokeStyle = `rgba(60,40,22,${0.10 + 0.12 * Math.abs(Math.sin(y * 0.05))})`;
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, y + warp * 0.1); g.bezierCurveTo(w * 0.3, y + warp, w * 0.6, y - warp, w, y + warp * 0.3); g.stroke();
  }
  for (let i = 0; i < 3; i++) {                       // knots
    const x = rnd() * w, y = rnd() * h;
    g.strokeStyle = 'rgba(45,28,12,0.5)';
    for (let r = 3; r < 14; r += 3) { g.beginPath(); g.ellipse(x, y, r, r * 0.6, 0.4, 0, Math.PI * 2); g.stroke(); }
  }
  g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, 0, w, 6);
}

function drawBrushed(g, w, h, rnd) {
  g.fillStyle = '#b9bec7'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const y = rnd() * h, x = rnd() * w, l = 10 + rnd() * 90;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(70,74,84,0.12)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke();
  }
}

function drawCarpet(g, w, h, rnd, floor) {
  g.fillStyle = '#383846'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {                    // dense fibre speckle
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
    g.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  // zones: warm town-hall / lounge, cool desks; rubber floor in the 6F gym
  const zones = floor === 6
    ? [[23, 15, 11, 13, '#3c3242'], [28.5, 14, 5.5, 4, '#4a3c30']]
    : [[30, 14.5, 9, 14, '#4a3c30'], [26, 14, 3, 4, '#463a2e'], [29, 9, 5, 4.5, '#463a2e']];
  for (const [zx, zz, zw, zh, col] of zones) {
    g.fillStyle = col; g.fillRect(zx * 32, zz * 32, zw * 32, zh * 32);
    for (let i = 0; i < zw * zh * 6; i++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.08})`;
      g.fillRect(zx * 32 + rnd() * zw * 32, zz * 32 + rnd() * zh * 32, 2, 2);
    }
  }
  // chair-roll wear paths down the main aisles
  g.fillStyle = 'rgba(255,255,255,0.045)';
  for (const [ax, aw] of [[20, 2.4], [28, 1.8], [13, 1.8]]) {
    g.fillRect(ax * 32 - aw * 16, 0, aw * 32, h);
  }
  // coffee rings
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = 'rgba(90,55,25,0.35)'; g.lineWidth = 3;
    g.beginPath(); g.arc(rnd() * w, rnd() * h, 6 + rnd() * 8, 0, Math.PI * 2); g.stroke();
  }
  // faint grid seams
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
  for (let x = 0; x <= 40; x++) { g.beginPath(); g.moveTo(x * 32, 0); g.lineTo(x * 32, h); g.stroke(); }
  for (let y = 0; y <= 30; y++) { g.beginPath(); g.moveTo(0, y * 32); g.lineTo(w, y * 32); g.stroke(); }
}

// ---------------------------------------------------------------- screens

const screenDrawers = {
  code: (g, w, h, rnd) => {
    g.fillStyle = '#0c1522'; g.fillRect(0, 0, w, h);
    g.font = '13px Courier New';
    const kw = ['const', 'async', 'await', 'function', 'return', 'if', 'else'];
    for (let i = 0; i < 13; i++) {
      let line = '  '.repeat(rnd() * 3 | 0);
      const words = 4 + rnd() * 8 | 0;
      for (let j = 0; j < words; j++) {
        line += (rnd() < 0.18 ? kw[rnd() * kw.length | 0] : Array.from({ length: 1 + (rnd() * 7 | 0) }, () => 'abcdefghijklmnopqrstuvwxyz'[rnd() * 26 | 0]).join('')) + ' ';
      }
      g.fillStyle = line.includes('await') ? '#7fd0ff' : '#3f9f5f';
      g.fillText(line.slice(0, 42), 8, 18 + i * 17);
    }
  },
  board: (g, w, h) => {
    g.fillStyle = '#141a26'; g.fillRect(0, 0, w, h);
    const cols = ['TODO', 'DOING', 'DONE', 'DEAD'];
    cols.forEach((c, i) => {
      const x = 14 + i * ((w - 28) / 4);
      g.fillStyle = '#8fb8ff'; g.font = 'bold 15px Courier New'; g.fillText(c, x, 26);
      const n = [4, 3, 5, 2][i];
      for (let j = 0; j < n; j++) {
        g.fillStyle = i === 3 ? '#5a2a35' : i === 1 ? '#2a4a6a' : '#22314a';
        g.fillRect(x - 4, 38 + j * 34, (w - 60) / 4, 26);
      }
    });
  },
  chat: (g, w, h) => {
    g.fillStyle = '#101019'; g.fillRect(0, 0, w, h);
    const bubbles = [[20, 30, 210, '#274a72'], [20, 66, 170, '#274a72'], [280, 30, 190, '#3a2a5a'], [240, 102, 230, '#274a72']];
    bubbles.forEach(([x, y, bw, c]) => {
      g.fillStyle = c; g.beginPath(); g.roundRect(x, y, bw, 26, 10); g.fill();
    });
    g.fillStyle = '#9aa3c0'; g.font = '12px Courier New';
    g.fillText('did you try restarting it', 28, 48);
    g.fillText('it IS the restart', 28, 84);
    g.fillText('no. it restarted ME', 288, 48);
    g.fillText('have you tried dreaming', 248, 120);
  },
  life: (g, w, h, rnd) => {
    g.fillStyle = '#0a120a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5aff5a';
    for (let y = 0; y < h; y += 12) for (let x = 0; x < w; x += 12) if (rnd() < 0.28) g.fillRect(x, y, 10, 10);
    g.fillStyle = '#10281a'; g.font = 'bold 12px Courier New'; g.fillText('conway.exe — generation 128,402', 8, h - 10);
  },
  loading: (g, w, h) => {
    g.fillStyle = '#181026'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9a0ff'; g.font = 'bold 16px Courier New';
    g.fillText('GENERATING...', 20, 40);
    g.fillText('meaning: 3%', 20, 66);
    g.fillStyle = '#2a1a3a'; g.fillRect(20, 84, w - 40, 16);
    g.fillStyle = '#9040c0'; g.fillRect(20, 84, (w - 40) * 0.03, 16);
  },
  hl3: (g, w, h) => {
    g.fillStyle = '#0a0a14'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff8c00'; g.font = 'bold 90px Courier New'; g.fillText('λ', w / 2 - 30, h / 2 + 30);
    g.fillStyle = '#667'; g.font = '14px Courier New'; g.fillText('three', w - 66, h - 14);
  },
};

/**
 * Screen materials for monitors. Returns { mats, live } — `live.spin` is the
 * animated terminal loader (repainted by tickAnims every ~0.4 s); the rest
 * are static content variants scattered onto desk monitors.
 */
export function makeScreenMats(scene, animsOut) {
  const mats = {};
  for (const [name, draw] of Object.entries(screenDrawers)) {
    const t = tex(scene, 'scr_' + name, 512, 256, draw, 7 + name.length * 13);
    const m = new BABYLON.StandardMaterial('scrmat_' + name, scene);
    m.diffuseColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    m.emissiveTexture = t;
    m.specularColor = new BABYLON.Color3(0, 0, 0);
    m.disableLighting = true;
    mats[name] = m;
  }

  // animated loader for the puzzle terminal: spinner sweep + creeping bar
  const spinTex = tex(scene, 'scr_spin', 512, 256, (g, w, h) => { g.fillStyle = '#0c1522'; g.fillRect(0, 0, w, h); }, 3);
  const spinMat = new BABYLON.StandardMaterial('scrmat_spin', scene);
  spinMat.emissiveTexture = spinTex; spinMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
  spinMat.disableLighting = true; spinMat.specularColor = new BABYLON.Color3(0, 0, 0);
  const paintSpin = (g, w, h, time) => {
    g.fillStyle = '#0c1522'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9a0ff'; g.font = 'bold 22px Courier New';
    g.fillText('AUTHENTICATING...', 24, 52);
    const cx = w / 2 - 120, cy = h * 0.6, r = 44;
    g.strokeStyle = '#2a1a3a'; g.lineWidth = 10;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#9040c0';
    g.beginPath(); g.arc(cx, cy, r, time * 3, time * 3 + Math.PI * 1.4); g.stroke();
    const p = 0.03 + 0.9 * (1 - Math.abs((time * 0.08) % 2 - 1));
    g.fillStyle = '#22314a'; g.fillRect(30, h - 44, w - 60, 16);
    g.fillStyle = '#4a9eff'; g.fillRect(30, h - 44, (w - 60) * p, 16);
    g.fillStyle = '#8fb8ff'; g.font = '16px Courier New';
    g.fillText(`fragment integrity: ${Math.round(p * 100)}%`, 30, h - 56);
  };
  animsOut.push({ __screen: { tex: spinTex, t: 0, time: 0, paint: paintSpin } });

  return { mats, live: { spin: spinMat } };
}

// ---------------------------------------------------------------- appliances

function drawFridge(g, w, h, rnd) {
  g.fillStyle = '#ccd0d6'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8b909a'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h * 0.38);      // freezer split
  g.strokeRect(2, h * 0.38, w - 4, h * 0.62 - 2);
  g.fillStyle = '#7d828c'; g.fillRect(w - 18, h * 0.12, 6, h * 0.16);                     // handles
  g.fillRect(w - 18, h * 0.5, 6, h * 0.22);
  // child magnet-drawing
  g.strokeStyle = '#e05030'; g.lineWidth = 5; g.beginPath(); g.arc(w * 0.35, h * 0.6, 40, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#3a7fd0'; g.beginPath(); g.moveTo(w * 0.2, h * 0.75); g.lineTo(w * 0.55, h * 0.72); g.stroke();
  // a sticky note + the scratched-out year
  g.fillStyle = '#e8d878'; g.fillRect(w * 0.55, h * 0.15, 90, 80);
  g.fillStyle = '#444'; g.font = 'bold 22px Courier New'; g.fillText('202', w * 0.58, h * 0.21);
  g.fillText('2026?', w * 0.58, h * 0.26); g.strokeStyle = '#a33'; g.beginPath(); g.moveTo(w * 0.56, h * 0.255); g.lineTo(w * 0.78, h * 0.255); g.stroke();
  // magnets
  for (let i = 0; i < 5; i++) { g.fillStyle = ['#d33', '#3a3', '#37d', '#da3', '#95e'][i]; g.beginPath(); g.arc(w * 0.15 + i * w * 0.16, h * 0.9, 9, 0, Math.PI * 2); g.fill(); }
  // speckle
  for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
}

function drawCounter(g, w, h, rnd) {   // laminate + splashback tiles
  g.fillStyle = '#8d8577'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},0.06)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
}

function drawElevatorDoor(g, w, h, rnd) {
  g.fillStyle = '#a7adb6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { g.strokeStyle = 'rgba(0,0,0,0.07)'; g.beginPath(); g.moveTo(rnd() * w, rnd() * h); g.lineTo(rnd() * w, rnd() * h + 30); g.stroke(); }
  g.fillStyle = '#2a2d34'; g.fillRect(w / 2 - 3, 0, 6, h);                 // center gap
  g.fillStyle = 'rgba(0,0,0,0.35)';                                          // kick scuffs
  for (let i = 0; i < 8; i++) g.fillRect(rnd() * w, h * 0.75 + rnd() * h * 0.2, 20 + rnd() * 40, 3);
  g.fillStyle = '#666c76'; g.font = 'bold 40px Courier New'; g.fillText('D', w * 0.12, h * 0.2);
}

function drawPantry(g, w, h, rnd) {    // shelf lines + stock
  g.fillStyle = '#6f5b40'; g.fillRect(0, 0, w, h);
  for (let y = h * 0.2; y < h; y += h * 0.2) { g.fillStyle = '#4a3a28'; g.fillRect(0, y, w, 8); }
  const tins = ['#c33', '#3a3', '#37d', '#da3', '#95e', '#e82'];
  for (let y = h * 0.06; y < h * 0.85; y += h * 0.2) {
    for (let x = 10; x < w - 20; x += 26 + rnd() * 20) {
      g.fillStyle = tins[rnd() * tins.length | 0]; g.fillRect(x, y, 18, h * 0.13);
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(x + 3, y + h * 0.04, 12, 6);
    }
  }
}

/**
 * Appliance + surface materials for a floor.
 * floor: 5|6 — changes the carpet zones.
 */
export function makeSurfaceMats(scene, floor) {
  return {
    wall: mat(scene, 'wallTex', tex(scene, 'wallTex', 256, 256, drawWallpaper, 42), { spec: 0.02 }),
    ceiling: mat(scene, 'ceilTex', tex(scene, 'ceilTex', 1024, 768, drawCeiling, 77), { spec: 0.01 }),
    deskTop: mat(scene, 'woodTex', tex(scene, 'woodTex', 256, 256, drawWood, 7), { spec: 0.08 }),
    metal: mat(scene, 'brushTex', tex(scene, 'brushTex', 256, 256, drawBrushed, 21), { spec: 0.2 }),
    carpet: mat(scene, 'carpet' + floor, tex(scene, 'carpet' + floor, 1280, 960, (g, w, h, r) => drawCarpet(g, w, h, r, floor), 300 + floor), { spec: 0.01 }),
    fridge: mat(scene, 'fridgeTex', tex(scene, 'fridgeTex', 512, 768, drawFridge, 55), { spec: 0.15 }),
    counter: mat(scene, 'counterTex', tex(scene, 'counterTex', 512, 256, drawCounter, 61), { spec: 0.06 }),
    elevatorDoor: mat(scene, 'liftTex', tex(scene, 'liftTex', 512, 768, drawElevatorDoor, 88), { spec: 0.25 }),
    pantry: mat(scene, 'pantryTex', tex(scene, 'pantryTex', 512, 512, drawPantry, 93), { spec: 0.03 }),
  };
}

// ---------------------------------------------------------------- notices

/** Pin-up board behind clue interactables — the label + flavor as readable paper. */
export function buildNotice(W, x, z, title, body, accent = '#ffd75e') {
  const g = (gg, w, h) => {
    gg.fillStyle = '#e8e4d8'; gg.fillRect(0, 0, w, h);
    gg.fillStyle = accent; gg.fillRect(0, 0, w, 10);
    gg.fillStyle = '#22262e'; gg.font = 'bold 30px Courier New';
    gg.fillText(title.toUpperCase().slice(0, 18), 18, 52);
    gg.strokeStyle = 'rgba(0,0,0,0.25)'; gg.beginPath(); gg.moveTo(16, 64); gg.lineTo(w - 16, 64); gg.stroke();
    gg.font = '17px Courier New'; gg.fillStyle = '#3a3f4c';
    const words = String(body).replace(/<[^>]*>/g, '').split(/\s+/);
    let line = '', y = 96;
    for (const wd of words) {
      if ((line + wd).length > 34) { gg.fillText(line, 18, y); y += 24; line = ''; if (y > h - 30) break; }
      line += wd + ' ';
    }
    gg.fillText(line, 18, y);
    gg.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 60; i++) gg.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  };
  const t = tex(W.scene, 'notice' + (x + '' + z).replace(/\W/g, '_'), 512, 320, g, 1234);
  const m = new BABYLON.StandardMaterial(t.name + '_mat', W.scene);
  m.diffuseTexture = t;
  m.specularColor = new BABYLON.Color3(0.02, 0.02, 0.02);
  const stand = BABYLON.MeshBuilder.CreateBox('notice_stand', { width: 0.9, height: 1.7, depth: 0.08 }, W.scene);
  stand.material = W.M.wallDark; stand.position.set(x, 0.85, z - 0.06);
  W.root.addChild(stand);
  const paper = BABYLON.MeshBuilder.CreatePlane('notice_paper', { width: 0.72, height: 0.5 }, W.scene);
  paper.material = m; paper.position.set(x, 1.35, z + 0.01);
  W.root.addChild(paper);
  // back-to-back so it reads from either side
  const back = paper.clone('notice_paper_b');
  back.rotation.y = Math.PI; back.position.set(x, 1.35, z - 0.13);
  m.backFaceCulling = true;
  W.root.addChild(back);
  return paper;
}
