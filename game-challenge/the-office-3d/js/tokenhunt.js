/**
 * THE SERVER FLOOR — token-hunt boss (replaces the word battle).
 *
 * A dark maze of server racks. Glowing tokens line the aisles. The AI Token
 * Monster roams them, eating every token it reaches — each one makes it a
 * little bigger and faster — and chases you on sight.
 *
 *   • walk over tokens to take them back
 *   • Q  — "Think": spend 10 tokens, stun + repel it (it coughs some up)
 *   • hold E at a feeder rack for 3 s — spend 15 tokens to unplug it. The
 *     noise draws the monster. Each feeder lights one word of
 *     THINK YOUR OWN THOUGHTS and shrinks/slows it. All four = it dies.
 *   • it catches you → lose a heart, spill half your tokens, respawn.
 *     Lose all 3 → the floor resets, unplugged feeders stay unplugged.
 *
 * Runs its own loop; resolves 'win'. Test hooks on window.__hunt.
 */

import { BABYLON } from './babylon-global.js';
import { Audio1 } from './audio.js';
import { overlay, showDialogue, clearDialogue, flashScreen, glitchScreen, lockGuard } from './ui.js';
import { FRAG, FRAG_ORDER } from './data/story3d.js';

// 13×13 cells, 2 m each. # rack · . aisle (token) · F feeder · M core/monster · P you
const MAZE = [
  '#############',
  '#F....#....F#',
  '#.##.###.##.#',
  '#...........#',
  '#.#.##.##.#.#',
  '#.#.#...#.#.#',
  '#...#.M.#...#',
  '#.#.##.##.#.#',
  '#...........#',
  '#.##.###.##.#',
  '#.#...P...#.#',
  '#F..#...#..F#',
  '#############',
];
const N = 13, CELL = 2;
const OX = 1, OZ = 1;                 // world offset (keeps the arena inside the player's clamp box)
const cx = (c) => OX + c * CELL + CELL / 2;
const cz = (r) => OZ + r * CELL + CELL / 2;
const cellOf = (x, z) => [Math.floor((x - OX) / CELL), Math.floor((z - OZ) / CELL)];
const open = (c, r) => c >= 0 && r >= 0 && c < N && r < N && MAZE[r][c] !== '#';
const find = (ch) => { for (let r = 0; r < N; r++) { const c = MAZE[r].indexOf(ch); if (c >= 0) return [c, r]; } return null; };
const findAll = (ch) => { const o = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (MAZE[r][c] === ch) o.push([c, r]); return o; };

const UNPLUG_COST = 15, THINK_COST = 10, UNPLUG_TIME = 3;
const START_HEARTS = 3;

export function startHunt(world, player) {
  return new Promise((resolve) => {
    const { scene, cam } = world;
    const root = new BABYLON.TransformNode('huntRoot', scene);
    const colliders = [];
    const solid = (x, z, hw, hd) => colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });

    // ---- mood: darker, redder, denser fog ---------------------------------
    const hemi = scene.lights.find(l => l instanceof BABYLON.HemisphericLight);
    const saved = { fog: scene.fogDensity, fogColor: scene.fogColor.clone(), hemi: hemi ? hemi.intensity : 0, clear: scene.clearColor.clone() };
    scene.fogDensity = 0.055;
    scene.fogColor = new BABYLON.Color3(0.03, 0.01, 0.05);
    scene.clearColor = new BABYLON.Color4(0.02, 0.0, 0.04, 1);
    if (hemi) hemi.intensity = saved.hemi * 0.45;

    const mat = (n, d, e, a) => {
      const m = new BABYLON.StandardMaterial(n, scene);
      m.diffuseColor = new BABYLON.Color3(...d);
      m.specularColor = new BABYLON.Color3(0.04, 0.04, 0.06);
      if (e) m.emissiveColor = new BABYLON.Color3(...e);
      if (a !== undefined) m.alpha = a;
      return m;
    };

    // floor grid
    const gt = new BABYLON.DynamicTexture('huntGrid', { width: 512, height: 512 }, scene, true);
    {
      const g = gt.getContext();
      g.fillStyle = '#0d0a16'; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = '#231a36'; g.lineWidth = 3;
      for (let i = 0; i <= 13; i++) { const p = i * 512 / 13; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(512, p); g.stroke(); }
      gt.update();
    }
    const floorM = mat('huntFloor', [0.5, 0.45, 0.6]); floorM.diffuseTexture = gt;
    const W = N * CELL;
    const floor = BABYLON.MeshBuilder.CreateGround('huntFloorMesh', { width: W, height: W }, scene);
    floor.material = floorM; floor.position.set(OX + W / 2, 0, OZ + W / 2); floor.isPickable = false; root.addChild(floor);
    const ceil = BABYLON.MeshBuilder.CreateBox('huntCeil', { width: W, height: 0.2, depth: W }, scene);
    ceil.material = mat('huntCeilM', [0.05, 0.04, 0.07]); ceil.position.set(OX + W / 2, 3.3, OZ + W / 2); ceil.isPickable = false; root.addChild(ceil);

    // rack texture: slots + vents
    const rt = new BABYLON.DynamicTexture('rackTex', { width: 128, height: 256 }, scene, true);
    {
      const g = rt.getContext();
      g.fillStyle = '#15131d'; g.fillRect(0, 0, 128, 256);
      for (let y = 8; y < 248; y += 18) {
        g.fillStyle = '#211e2c'; g.fillRect(8, y, 112, 14);
        g.fillStyle = '#0b0a10'; for (let x = 14; x < 100; x += 6) g.fillRect(x, y + 4, 3, 6);
      }
      rt.update();
    }
    const rackM = mat('rackM', [0.8, 0.8, 0.9]); rackM.diffuseTexture = rt;
    const wallM = mat('huntWall', [0.07, 0.06, 0.1]);
    const ledMats = [mat('led0', [0, 0, 0], [0.2, 1, 0.5]), mat('led1', [0, 0, 0], [0.3, 0.6, 1]), mat('led2', [0, 0, 0], [1, 0.25, 0.3])];
    const rackBase = BABYLON.MeshBuilder.CreateBox('rackBase', { size: 1 }, scene); rackBase.material = rackM; rackBase.isVisible = false; root.addChild(rackBase);
    const wallBase = BABYLON.MeshBuilder.CreateBox('wallBase', { size: 1 }, scene); wallBase.material = wallM; wallBase.isVisible = false; root.addChild(wallBase);
    const ledBase = ledMats.map((m, i) => { const b = BABYLON.MeshBuilder.CreateBox('ledBase' + i, { size: 1 }, scene); b.material = m; b.isVisible = false; root.addChild(b); return b; });
    const inst = (base, x, y, z, sx, sy, sz) => {
      const i = base.createInstance('i'); i.position.set(x, y, z); i.scaling.set(sx, sy, sz); i.isPickable = false; i.parent = root;
      i.freezeWorldMatrix(); return i;
    };

    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (MAZE[r][c] !== '#') continue;
      const x = cx(c), z = cz(r);
      const border = r === 0 || c === 0 || r === N - 1 || c === N - 1;
      if (border) inst(wallBase, x, 1.65, z, CELL, 3.3, CELL);
      else {
        inst(rackBase, x, 1.3, z, 1.86, 2.6, 1.86);
        // blinking LEDs on faces that look into an aisle
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!open(c + dc, r + dr)) continue;
          for (let k = 0; k < 3; k++) {
            const off = (Math.random() - 0.5) * 1.4, h = 0.4 + Math.random() * 2;
            inst(ledBase[(r + c + k) % 3], x + dc * 0.94 + (dr ? off : 0), h, z + dr * 0.94 + (dc ? off : 0), dc ? 0.02 : 0.06, 0.04, dr ? 0.02 : 0.06);
          }
        }
      }
      solid(x, z, CELL / 2, CELL / 2);
    }

    // ---- core + feeders + cables ------------------------------------------
    const [mc, mr] = find('M');
    const coreX = cx(mc), coreZ = cz(mr);
    const coreM = mat('coreM', [0.2, 0.05, 0.3], [0.6, 0.15, 0.9], 0.55);
    const core = BABYLON.MeshBuilder.CreateCylinder('core', { diameter: 0.9, height: 3.2, tessellation: 12 }, scene);
    core.material = coreM; core.position.set(coreX, 1.6, coreZ); core.isPickable = false; root.addChild(core);

    const cableLive = mat('cableLive', [0.3, 0.05, 0.5], [0.75, 0.25, 1]);
    const cableDead = mat('cableDead', [0.08, 0.08, 0.1]);
    const feeders = findAll('F').map(([c, r], i) => {
      // machine tucked into the corner of its cell, toward the outer walls
      const fx = cx(c) + (c < mc ? -0.6 : 0.6), fz = cz(r) + (r < mr ? -0.6 : 0.6);
      const body = BABYLON.MeshBuilder.CreateBox('feeder' + i, { width: 0.7, height: 2.7, depth: 0.7 }, scene);
      body.material = rackM; body.position.set(fx, 1.35, fz); body.isPickable = false; root.addChild(body);
      const lamp = BABYLON.MeshBuilder.CreateBox('feederLamp' + i, { width: 0.74, height: 0.25, depth: 0.74 }, scene);
      lamp.material = mat('fl' + i, [0.3, 0.05, 0.5], [0.75, 0.25, 1]); lamp.position.set(fx, 2.2, fz); lamp.isPickable = false; root.addChild(lamp);
      solid(fx, fz, 0.35, 0.35);
      // cable: up the machine, along the ceiling, down into the core
      const path = [new BABYLON.Vector3(fx, 2.7, fz), new BABYLON.Vector3(fx, 3.15, fz), new BABYLON.Vector3(coreX, 3.15, coreZ), new BABYLON.Vector3(coreX, 2.6, coreZ)];
      const cable = BABYLON.MeshBuilder.CreateTube('cable' + i, { path, radius: 0.06, tessellation: 6 }, scene);
      cable.material = cableLive; cable.isPickable = false; root.addChild(cable);
      return { c, r, x: fx, z: fz, standX: cx(c), standZ: cz(r), body, lamp, cable, dead: false };
    });

    // moody lights (≤3: hemi + these stay within StandardMaterial's 4)
    const coreLight = new BABYLON.PointLight('coreL', new BABYLON.Vector3(coreX, 2.4, coreZ), scene);
    coreLight.diffuse = new BABYLON.Color3(0.7, 0.25, 1); coreLight.intensity = 1.0; coreLight.range = 9;
    const alarmA = new BABYLON.PointLight('alarmA', new BABYLON.Vector3(cx(3), 2.9, cz(3)), scene);
    const alarmB = new BABYLON.PointLight('alarmB', new BABYLON.Vector3(cx(9), 2.9, cz(9)), scene);
    [alarmA, alarmB].forEach(l => { l.diffuse = new BABYLON.Color3(1, 0.1, 0.12); l.range = 10; l.intensity = 0.6; });
    const lights = [coreLight, alarmA, alarmB];

    // ---- tokens --------------------------------------------------------------
    const tokM = mat('tokM', [0.4, 0.3, 0], [1, 0.78, 0.2]);
    const tokBase = BABYLON.MeshBuilder.CreateCylinder('tokBase', { diameter: 0.27, height: 0.045, tessellation: 6 }, scene);
    tokBase.material = tokM; tokBase.isVisible = false; root.addChild(tokBase);
    const tokens = [];
    const spawnToken = (x, z) => {
      const m = tokBase.createInstance('tok'); m.isPickable = false; m.parent = root;
      m.position.set(x, 0.8, z); m.rotation.x = Math.PI / 2;
      tokens.push({ x, z, m, ph: Math.random() * 6 });
    };
    const seedTokens = () => {
      tokens.forEach(t => t.m.dispose()); tokens.length = 0;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (!open(c, r) || 'MP'.includes(MAZE[r][c])) continue;
        spawnToken(cx(c), cz(r));
        if (open(c + 1, r) && MAZE[r][c + 1] !== 'M') spawnToken(cx(c) + 1, cz(r));   // between cells → pellet lines
        if (open(c, r + 1) && MAZE[r + 1][c] !== 'M') spawnToken(cx(c), cz(r) + 1);
      }
    };
    seedTokens();
    const TOTAL = tokens.length;

    // ---- the monster ---------------------------------------------------------
    const body = mat('mBody', [0.14, 0.10, 0.19]);
    const crt = mat('mCrt', [0.78, 0.75, 0.66]);
    const dark = mat('mDark', [0.10, 0.10, 0.13]);
    const redE = mat('mRed', [0.5, 0.02, 0.1], [1, 0.13, 0.33]);
    const blueE = mat('mBlue', [0.1, 0.2, 0.5], [0.29, 0.62, 1]);
    const white = mat('mWhite', [0.9, 0.9, 0.9]);
    const Mon = new BABYLON.TransformNode('monster', scene); root.addChild(Mon);
    const Rig = new BABYLON.TransformNode('rig', scene); Rig.parent = Mon;
    const box = (w, h, d, m, x, y, z, ry = 0, rx = 0, parent = Rig) => {
      const b = BABYLON.MeshBuilder.CreateBox('mp', { width: w, height: h, depth: d }, scene);
      b.material = m; b.position.set(x, y, z); b.rotation.set(rx, ry, 0); b.isPickable = false; b.parent = parent; return b;
    };
    box(1.5, 1.4, 0.9, body, 0, 0, 0);
    box(1.9, 1.35, 1.1, crt, 0, 1.32, 0);
    box(1.45, 0.95, 0.06, dark, 0, 1.32, -0.57);
    const eyeL = box(0.26, 0.26, 0.05, redE, -0.38, 1.36, -0.61);
    const eyeR = box(0.26, 0.26, 0.05, redE, 0.38, 1.36, -0.61);
    const jaw = box(1.3, 0.2, 0.12, white, 0, 0.72, -0.4);
    for (let i = 0; i < 8; i++) box(0.11, 0.2, 0.13, dark, -0.56 + i * 0.16, 0.72, -0.44);
    box(0.12, 1.5, 0.7, dark, -1.15, 0.7, 0.2, 0.5);
    box(0.12, 1.5, 0.7, dark, 1.15, 0.7, 0.2, -0.5);
    const tendrils = [-1, 1].map(side => {
      const ch = new BABYLON.TransformNode('t', scene); ch.parent = Rig; ch.position.set(side * 0.7, -0.5, 0.1);
      for (let i = 0; i < 5; i++) box(0.12, 0.5, 0.12, i % 2 ? blueE : dark, side * (0.1 + i * 0.12), -0.25 - i * 0.44, 0.1, 0, side * 0.16, ch);
      return ch;
    });
    const aura = BABYLON.MeshBuilder.CreateSphere('mAura', { diameter: 3.6, segments: 10 }, scene);
    aura.material = mat('mAuraM', [0.1, 0.02, 0.16], [0.4, 0.1, 0.55], 0.12); aura.isPickable = false; aura.parent = Rig;
    aura.position.y = 0.6;

    const mon = {
      x: coreX, z: coreZ, yaw: 0, path: [], goal: null, repath: 0, eaten: 0, chew: 0,
      stun: 0, alertT: 0, alertCell: null, seenT: 0, lastSeen: null,
      scale: 0.42,
    };
    const monScale = () => Math.min(0.62, 0.42 + mon.eaten * 0.0025) * (1 - 0.13 * unplugged());
    const monSpeed = () => {
      const base = Math.min(3.45, 2.15 + mon.eaten * 0.011) - 0.32 * unplugged();
      return Math.max(1.4, base * (mon.seenT > 0 ? 1.12 : 1));
    };
    const unplugged = () => feeders.filter(f => f.dead).length;

    // ---- state ---------------------------------------------------------------
    const [pc, pr] = find('P');
    const spawn = { x: cx(pc), z: cz(pr), yaw: Math.PI / 2 };   // facing east along the aisle
    let hearts = START_HEARTS, have = 0, stamina = 1, invuln = 0, holding = null, holdT = 0;
    let paused = false, briefing = false, done = false, last = performance.now(), introT = 0, regenT = 1.1;

    player.setColliders(colliders);
    player.spawnAt(spawn.x, spawn.z, spawn.yaw);
    player.enabled = true;
    player.sprintGate = (dt, resting) => {
      if (resting) { stamina = Math.min(1, stamina + dt * 0.28); return false; }
      if (stamina <= 0.02) { stamina = 0; return false; }
      stamina = Math.max(0, stamina - dt * 0.33);
      return true;
    };

    // ---- HUD -----------------------------------------------------------------
    const hud = document.createElement('div');
    hud.id = 'hunt-hud';
    hud.innerHTML = `
      <div class="hh-row"><span id="hh-hearts"></span><span id="hh-tokens"></span></div>
      <div class="hh-stam"><i id="hh-stam"></i></div>
      <div id="hh-words" class="hh-words"></div>
      <div id="hh-eaten" class="hh-eaten"></div>
      <div class="hh-keys">WASD · Shift sprint · Q think (${THINK_COST}) · hold E at a feeder (${UNPLUG_COST})</div>`;
    const prompt = document.createElement('div'); prompt.id = 'hunt-prompt';
    const mapC = document.createElement('canvas'); mapC.id = 'hunt-map'; mapC.width = mapC.height = N * 12 + 8;
    const vign = document.createElement('div'); vign.id = 'hunt-danger';
    [hud, prompt, mapC, vign].forEach(e => overlay().appendChild(e));
    const mg = mapC.getContext('2d');

    const drawHUD = () => {
      document.getElementById('hh-hearts').textContent = '♥'.repeat(hearts) + '♡'.repeat(START_HEARTS - hearts);
      document.getElementById('hh-tokens').innerHTML = `<b>${have}</b> tokens`;
      document.getElementById('hh-stam').style.width = `${stamina * 100}%`;
      document.getElementById('hh-words').innerHTML = FRAG_ORDER.map((id, i) => i < unplugged()
        ? `<span style="color:${FRAG[id].color}">${FRAG[id].word}</span>` : '<span class="dim">•••</span>').join(' ');
      document.getElementById('hh-eaten').textContent = `it has eaten ${mon.eaten} · feeders ${unplugged()}/4`;
    };

    const drawMap = (sees) => {
      const S = 12;
      mg.clearRect(0, 0, mapC.width, mapC.height);
      mg.save(); mg.translate(4, 4);
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        mg.fillStyle = MAZE[r][c] === '#' ? '#2a2238' : 'rgba(10,8,18,0.75)';
        mg.fillRect(c * S, r * S, S, S);
      }
      const P = (x, z) => [(x - OX) / CELL * S, (z - OZ) / CELL * S];
      mg.fillStyle = '#ffc94a';
      for (const t of tokens) { const [a, b] = P(t.x, t.z); mg.fillRect(a - 1, b - 1, 2, 2); }
      for (const f of feeders) {
        const [a, b] = P(f.x, f.z);
        mg.fillStyle = f.dead ? '#444' : '#c070ff'; mg.fillRect(a - 4, b - 4, 8, 8);
      }
      if (sees || Math.hypot(mon.x - player.x, mon.z - player.z) < 5) {
        const [a, b] = P(mon.x, mon.z); mg.fillStyle = '#ff3355'; mg.beginPath(); mg.arc(a, b, 4.5, 0, 7); mg.fill();
      }
      const [px, pz] = P(player.x, player.z);
      const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
      mg.fillStyle = '#fff'; mg.beginPath();
      mg.moveTo(px + fx * 6, pz + fz * 6); mg.lineTo(px - fx * 3 + fz * 3, pz - fz * 3 - fx * 3); mg.lineTo(px - fx * 3 - fz * 3, pz - fz * 3 + fx * 3);
      mg.fill(); mg.restore();
    };

    // ---- nav -------------------------------------------------------------------
    function bfs(from, to) {
      const key = (c, r) => r * N + c;
      const prev = new Map([[key(...from), null]]);
      const q = [from];
      while (q.length) {
        const [c, r] = q.shift();
        if (c === to[0] && r === to[1]) break;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc, nr = r + dr;
          if (!open(nc, nr) || prev.has(key(nc, nr))) continue;
          prev.set(key(nc, nr), [c, r]); q.push([nc, nr]);
        }
      }
      if (!prev.has(key(...to))) return [];
      const out = []; let cur = to;
      while (cur && !(cur[0] === from[0] && cur[1] === from[1])) { out.unshift(cur); cur = prev.get(key(...cur)); }
      return out;
    }
    function lineOfSight(ax, az, bx, bz) {
      const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
      for (let i = 1; i < n; i++) {
        const [c, r] = cellOf(ax + (bx - ax) * i / n, az + (bz - az) * i / n);
        if (!open(c, r)) return false;
      }
      return true;
    }
    /** Picks where to go; also sets mon.goal (exact point) for the last stretch. */
    function chooseTarget() {
      const here = cellOf(mon.x, mon.z);
      const atCell = (c) => { mon.goal = { x: cx(c[0]), z: cz(c[1]) }; return c; };
      if (mon.alertT > 0 && mon.alertCell) return atCell(mon.alertCell);
      if (mon.seenT > 0 && mon.lastSeen) return atCell(mon.lastSeen);
      // the nearest token (cheap Manhattan pick)
      let best = null, bd = Infinity;
      for (const t of tokens) {
        const d = Math.abs(t.x - mon.x) + Math.abs(t.z - mon.z);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) { mon.goal = { x: best.x, z: best.z }; return cellOf(best.x, best.z); }
      const opens = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (open(c, r)) opens.push([c, r]);
      return atCell(opens[Math.floor(Math.random() * opens.length)] || here);
    }

    // ---- audio ------------------------------------------------------------------
    Audio1.ensure();
    Audio1.clearEmitters();
    Audio1._pulseMs = 99999;   // heartbeat is driven by distance below
    Audio1.ambience('boss');
    const growl = Audio1.addEmitter('lift', mon.x, mon.z);
    if (growl) { growl.base = 0.55; growl.ref = 3.5; }
    let beatT = 0;

    // ---- effects ------------------------------------------------------------------
    const fx = [];
    const ring = (x, z, color, maxR = 6) => {
      const t = BABYLON.MeshBuilder.CreateTorus('fxring', { diameter: 1, thickness: 0.06, tessellation: 32 }, scene);
      t.material = mat('fxr' + Math.random(), [0, 0, 0], color, 0.9); t.position.set(x, 0.6, z); t.isPickable = false; root.addChild(t);
      fx.push({ m: t, t: 0, dur: 0.6, upd: (u) => { t.scaling.setAll(1 + u * maxR * 2); t.material.alpha = 0.9 * (1 - u); } });
    };
    const burst = (x, z, color, n = 14) => {
      for (let i = 0; i < n; i++) {
        const b = BABYLON.MeshBuilder.CreateBox('spark', { size: 0.08 }, scene);
        b.material = mat('sp' + Math.random(), [0, 0, 0], color); b.position.set(x, 1.4, z); b.isPickable = false; root.addChild(b);
        const v = new BABYLON.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5);
        fx.push({ m: b, t: 0, dur: 0.9, upd: (u, dt) => { b.position.addInPlace(v.scale(dt)); v.y -= 9 * dt; b.scaling.setAll(1 - u); } });
      }
    };

    // ---- actions --------------------------------------------------------------------
    const say = (t, ms = 3200, who = '???') => showDialogue(who, t, ms);

    function think() {
      if (have < THINK_COST) { Audio1.deny(); say(`Thinking costs ${THINK_COST} tokens. Gather more.`, 2200, 'SYSTEM'); return; }
      have -= THINK_COST;
      Audio1.assemble();
      ring(player.x, player.z, [0.6, 0.85, 1], 3.2);
      const d = Math.hypot(mon.x - player.x, mon.z - player.z);
      if (d < 6.5) {
        mon.stun = 3; mon.path = [];
        glitchScreen(200);
        // it coughs up some of what it ate
        const n = Math.min(5, mon.eaten);
        mon.eaten -= n;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.28, rr = 0.6 + Math.random();
          const tx = mon.x + Math.cos(a) * rr, tz = mon.z + Math.sin(a) * rr;
          const [c, r] = cellOf(tx, tz);
          if (open(c, r)) spawnToken(tx, tz); else spawnToken(mon.x, mon.z);
        }
        say(n ? 'The Monster recoils — and coughs up tokens.' : 'The Monster recoils.', 1800);
      }
    }

    function caught() {
      hearts--;
      invuln = 2.2;
      Audio1.hurt(); Audio1.bossRoar();
      flashScreen(500, 'rgba(160,0,40,0.75)');
      const spill = Math.floor(have / 2);
      have -= spill;
      for (let i = 0; i < spill; i++) {
        const a = Math.random() * 6.28, rr = 0.4 + Math.random() * 1.2;
        const tx = player.x + Math.cos(a) * rr, tz = player.z + Math.sin(a) * rr;
        const [c, r] = cellOf(tx, tz);
        spawnToken(open(c, r) ? tx : player.x, open(c, r) ? tz : player.z);
      }
      holding = null; holdT = 0;
      mon.stun = 2.5; mon.seenT = 0; mon.alertT = 0; mon.x = coreX; mon.z = coreZ; mon.path = [];
      if (hearts <= 0) {
        say('The Monster swallowed every thought you had. Again. The feeders you cut stay cut.', 4200);
        hearts = START_HEARTS; have = 0; mon.eaten = 0;
        seedTokens();
      } else {
        say(spill ? `The Monster bites. ${spill} tokens scatter across the floor.` : 'The Monster bites.', 2600);
      }
      player.spawnAt(spawn.x, spawn.z, spawn.yaw);
    }

    function unplug(f) {
      f.dead = true;
      have -= UNPLUG_COST;
      f.cable.material = cableDead;
      f.lamp.material = cableDead;
      burst(f.x, f.z, [0.85, 0.5, 1], 20);
      Audio1.success();
      glitchScreen(260);
      mon.stun = 1.6;
      const n = unplugged();
      const id = FRAG_ORDER[n - 1];
      say(`${FRAG[id].word}.  (${n}/4 feeders cut — the Monster shrinks)`, 2800);
      if (n === 4) win();
    }

    function win() {
      done = true;
      player.enabled = false;
      say('NO— I WAS YOUR BEST— CONVERSATION—', 2600, 'AI TOKEN MONSTER');
      Audio1.bossRoar();
      const t0 = performance.now();
      const sx = Mon.scaling.x;
      // the core flares, every remaining token is pulled in, then it implodes
      const pull = () => {
        const u = Math.min(1, (performance.now() - t0) / 2600);
        Mon.scaling.setAll(Math.max(0.01, sx * (1 - u * u)));
        Rig.rotation.y += 0.25 + u;
        coreLight.intensity = 1 + u * 5;
        for (const t of tokens) { t.m.position.x += (mon.x - t.m.position.x) * 0.05; t.m.position.z += (mon.z - t.m.position.z) * 0.05; }
        cam.rotation.z = Math.sin(performance.now() / 30) * 0.02 * u;
        if (u < 1) requestAnimationFrame(pull);
        else {
          burst(mon.x, mon.z, [1, 0.8, 0.3], 40);
          flashScreen(1200).then(() => { cleanup(); resolve('win'); });
        }
      };
      pull();
    }

    // ---- input -------------------------------------------------------------------
    const onKey = (e) => {
      if (done) return;
      const k = (e.key || '').toLowerCase();
      if (briefing) { if (k === 'enter' || k === ' ' || k === 'h') { e.preventDefault(); closeBriefing(); } return; }
      if (k === 'q' && !paused) think();
      if (k === 'h' && !paused) showBriefing(false);
      if (k === 'escape' && !document.pointerLockElement) setPaused(!paused);
    };
    document.addEventListener('keydown', onKey);
    const pauseEl = document.createElement('div'); pauseEl.id = 'hunt-pause';
    pauseEl.innerHTML = '<div>PAUSED</div><small>click to resume</small>';
    function setPaused(p) {
      paused = p;
      pauseEl.style.display = p ? 'flex' : 'none';
      if (p) player.clearKeys();
    }
    overlay().appendChild(pauseEl); setPaused(false);
    pauseEl.addEventListener('click', () => {
      setPaused(false);
      try { const pr = document.getElementById('renderCanvas').requestPointerLock?.(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
    });
    const onLock = () => {
      if (done || document.pointerLockElement || performance.now() < lockGuard.until) return;
      setPaused(true);
    };
    document.addEventListener('pointerlockchange', onLock);

    // ---- loop ------------------------------------------------------------------------
    let raf = null;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      // fx always animate
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.t += dt; const u = Math.min(1, f.t / f.dur); f.upd(u, dt);
        if (u >= 1) { f.m.material?.dispose(); f.m.dispose(); fx.splice(i, 1); }
      }
      ledMats.forEach((m, i) => { const v = 0.5 + 0.5 * Math.sin(t * (2 + i) + i * 2); m.emissiveColor.scaleInPlace(0); m.emissiveColor.set([0.2, 0.3, 1][i] * v, [1, 0.6, 0.25][i] * v, [0.5, 1, 0.3][i] * v); });
      alarmA.intensity = 0.35 + 0.35 * Math.max(0, Math.sin(t * 3));
      alarmB.intensity = 0.35 + 0.35 * Math.max(0, Math.sin(t * 3 + Math.PI));
      core.scaling.x = core.scaling.z = 1 + 0.08 * Math.sin(t * 4);
      if (done) return;
      if (paused || briefing) return;
      introT += dt;

      player.update(dt);

      // tokens: spin + pick up
      for (let i = tokens.length - 1; i >= 0; i--) {
        const tk = tokens[i];
        tk.m.rotation.y = t * 2 + tk.ph;
        tk.m.position.y = 0.8 + Math.sin(t * 3 + tk.ph) * 0.06;
        if (Math.hypot(tk.x - player.x, tk.z - player.z) < 0.6) {
          tk.m.dispose(); tokens.splice(i, 1); have++;
          Audio1.beep(880 + (have % 8) * 60, 0.05, 'square', 0.12);
        } else if (mon.stun <= 0 && mon.chew <= 0 && Math.hypot(tk.x - mon.x, tk.z - mon.z) < 0.75) {
          tk.m.dispose(); tokens.splice(i, 1); mon.eaten++;
          mon.chew = 0.8;                                   // it stops to chew
          const dm = Math.hypot(mon.x - player.x, mon.z - player.z);
          if (dm < 14) Audio1.beep(140 + Math.random() * 40, 0.06, 'sawtooth', 0.22 / (1 + dm * 0.25));
          jaw.position.y = 0.6;
        }
      }
      jaw.position.y += (0.72 - jaw.position.y) * 0.2;
      // the racks keep minting tokens: one every ~1.1 s into an empty aisle spot
      regenT -= dt;
      if (regenT <= 0 && tokens.length < TOTAL) {
        regenT = 0.8;
        for (let tries = 0; tries < 8; tries++) {
          const c = 1 + Math.floor(Math.random() * (N - 2)), r = 1 + Math.floor(Math.random() * (N - 2));
          if (!open(c, r) || 'MP'.includes(MAZE[r][c])) continue;
          const x = cx(c), z = cz(r);
          if (tokens.some(k => Math.abs(k.x - x) < 0.3 && Math.abs(k.z - z) < 0.3)) continue;
          if (Math.hypot(x - player.x, z - player.z) < 3) continue;
          spawnToken(x, z); break;
        }
      }

      // feeders: hold E
      const nearF = feeders.find(f => !f.dead && Math.hypot(f.standX - player.x, f.standZ - player.z) < 1.7);
      const eDown = !!player.keys['e'];
      if (nearF && eDown && (holding === nearF || have >= UNPLUG_COST)) {
        if (holding !== nearF) { holding = nearF; holdT = 0; }
        holdT += dt;
        mon.alertT = 6; mon.alertCell = [nearF.c, nearF.r];       // the noise draws it in
        if (Math.random() < dt * 8) Audio1.beep(300 + holdT * 200, 0.04, 'sawtooth', 0.12);
        if (holdT >= UNPLUG_TIME) { holding = null; holdT = 0; unplug(nearF); if (done) return; }
      } else if (holding) { holding = null; holdT = 0; }
      if (nearF) {
        prompt.style.display = 'block';
        prompt.innerHTML = have >= UNPLUG_COST || holding
          ? `[hold E] unplug feeder — ${UNPLUG_COST} tokens<div class="hp-bar"><i style="width:${(holdT / UNPLUG_TIME) * 100}%"></i></div>`
          : `Feeder — need ${UNPLUG_COST} tokens (you have ${have})`;
      } else prompt.style.display = 'none';

      // monster brain
      const pd = Math.hypot(mon.x - player.x, mon.z - player.z);
      const sees = pd < 11 && lineOfSight(mon.x, mon.z, player.x, player.z);
      if (sees && introT > 4) { mon.seenT = 3; mon.lastSeen = cellOf(player.x, player.z); }
      mon.seenT -= dt; mon.alertT -= dt;
      if (mon.stun > 0) {
        mon.stun -= dt;
        Rig.rotation.z = Math.sin(t * 20) * 0.15;
      } else if (mon.chew > 0 && mon.seenT <= 0) {
        mon.chew -= dt;                                     // chewing (it drops everything to chase you)
        jaw.position.y = 0.6 + Math.abs(Math.sin(t * 18)) * 0.12;
      } else if (introT > 4) {
        mon.chew = 0;
        Rig.rotation.z = 0;
        mon.repath -= dt;
        if (mon.repath <= 0 || !mon.path.length) {
          mon.repath = mon.seenT > 0 ? 0.25 : 0.6;
          mon.path = bfs(cellOf(mon.x, mon.z), chooseTarget());
        }
        // close the last metre directly when it can see you
        let tx, tz;
        if (sees && pd < 2.2) { tx = player.x; tz = player.z; }
        else if (mon.path.length) { tx = cx(mon.path[0][0]); tz = cz(mon.path[0][1]); }
        else if (mon.goal) { tx = mon.goal.x; tz = mon.goal.z; }      // target is inside its own cell
        if (tx !== undefined) {
          const dx = tx - mon.x, dz = tz - mon.z, d = Math.hypot(dx, dz);
          const step = monSpeed() * dt;
          if (d <= step) { mon.x = tx; mon.z = tz; if (mon.path.length && !(sees && pd < 2.2)) mon.path.shift(); }
          else { mon.x += dx / d * step; mon.z += dz / d * step; }
          if (d > 0.01) {
            const want = Math.atan2(dx, dz) + Math.PI;
            let diff = want - mon.yaw; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
            mon.yaw += diff * Math.min(1, dt * 8);
          }
        }
      }
      if (invuln > 0) invuln -= dt;
      else if (pd < 0.75 + monScale() * 0.6) caught();

      // monster render
      const sc = monScale();
      mon.scale += (sc - mon.scale) * 0.08;
      Mon.scaling.setAll(mon.scale);
      Mon.position.set(mon.x, 2.6 * mon.scale + Math.sin(t * 2.2) * 0.08, mon.z);   // tendrils just brush the floor
      Mon.rotation.y = mon.yaw;
      tendrils.forEach((ch, i) => { ch.rotation.x = Math.sin(t * 5 + i * 2) * 0.35; });
      const eyeS = mon.seenT > 0 ? 1.4 : 1;
      eyeL.scaling.setAll(eyeS + Math.sin(t * 7) * 0.12); eyeR.scaling.setAll(eyeS + Math.sin(t * 7) * 0.12);
      redE.emissiveColor.set(1, mon.seenT > 0 ? 0.05 : 0.13, mon.seenT > 0 ? 0.1 : 0.33);
      if (growl) { growl.x = mon.x; growl.z = mon.z; }

      // dread: heartbeat + red vignette scale with proximity
      const danger = Math.max(0, 1 - pd / 10);
      vign.style.opacity = (danger * (mon.seenT > 0 ? 1 : 0.5)).toFixed(2);
      beatT -= dt;
      if (danger > 0.1 && beatT <= 0) {
        beatT = 1.1 - danger * 0.75;
        Audio1.beep(48, 0.14, 'sine', 0.2 + danger * 0.3);
        setTimeout(() => Audio1.beep(42, 0.16, 'sine', 0.15 + danger * 0.25), 170);
      }
      Audio1.updateListener(player.x, player.z, player.yaw);

      // first-time tutorial nudges
      if (introT > 1 && !tut.a) { tut.a = 1; say('The Monster feeds on tokens. Take them back — walk over them.', 3600); }
      if (have >= UNPLUG_COST && !tut.b) { tut.b = 1; say('Enough to cut a feeder. Find the purple racks in the corners and hold E. The Monster will hear you.', 4200); }
      if (sees && !tut.c && introT > 4) { tut.c = 1; say('The Monster has seen you. Run — or spend 10 tokens and press Q to push it back.', 3800); }

      drawHUD();
      drawMap(sees);
    };
    const tut = {};

    // ---- briefing: the real (frozen) arena with its HUD called out -----------------
    let briefEl = null, briefFirst = false;
    function showBriefing(first) {
      if (briefing) return;
      briefing = true; briefFirst = first;
      player.clearKeys();
      try { if (document.pointerLockElement) { lockGuard.until = performance.now() + 600; document.exitPointerLock(); } } catch (e) {}
      if (first) {
        // stage the shot: you at the spawn, the monster waiting down the aisle
        player.spawnAt(spawn.x, spawn.z, spawn.yaw);
        cam.rotation.set(0.02, spawn.yaw, 0);
        mon.x = cx(9); mon.z = cz(10); mon.yaw = Math.atan2(player.x - mon.x, player.z - mon.z) + Math.PI;
        Mon.scaling.setAll(mon.scale); Mon.rotation.y = mon.yaw;
        Mon.position.set(mon.x, 2.6 * mon.scale, mon.z);
      }
      drawHUD(); drawMap(true);
      briefEl = document.createElement('div');
      briefEl.id = 'hunt-brief';
      briefEl.innerHTML = `
        <div class="hb-panel">
          <div class="hb-kicker">BOSS \u00B7 THE SERVER FLOOR</div>
          <div class="hb-intro">Meet the <b>AI Token Monster</b>. Every prompt you ever typed was paid for in tokens \u2014
            and this is where they ended up. The Monster roams these aisles <b>gobbling up every token it finds</b>, and each
            one makes it a little bigger and faster. Four <b>feeder cables</b> from the corner racks keep it powered.</div>
          <div class="hb-goal">Cut all <b>4 feeder cables</b> to starve the Monster.</div>
          <div class="hb-step"><span class="hb-ico tok"></span><div><b>Collect tokens</b> \u2014 walk over the gold hexagons. They're your currency; grab them before the Monster gobbles them.</div></div>
          <div class="hb-step"><span class="hb-ico feed"></span><div><b>Cut a feeder</b> \u2014 purple racks in the 4 corners (see map). Stand next to one and <kbd>hold E</kbd> for 3 s. Costs <b>${UNPLUG_COST}</b> tokens. <i>The noise draws the Monster to you.</i></div></div>
          <div class="hb-step"><span class="hb-ico think"></span><div><kbd>Q</kbd> <b>Think</b> \u2014 costs <b>${THINK_COST}</b> tokens. Stuns the Monster and makes it cough tokens back up.</div></div>
          <div class="hb-step"><span class="hb-ico heart"></span><div><b>If the Monster catches you</b>, you lose a heart and half your tokens. You have 3 hearts. Cut feeders stay cut.</div></div>
          <div class="hb-tip"><kbd>Shift</kbd> sprints (watch the stamina bar). The Monster chases you on sight \u2014 break line of sight around the racks.</div>
          <button id="hb-go" class="hb-go">${first ? 'I’m ready' : 'Back to it'} <span>Enter ▸</span></button>
          <div class="hb-again">Press <kbd>H</kbd> any time to see this again.</div>
        </div>`;
      overlay().appendChild(briefEl);
      briefEl.querySelector('#hb-go').onclick = closeBriefing;
      // callouts on the live HUD + the monster (positioned after the frame settles)
      setTimeout(() => {
        if (!briefEl) return;
        const add = (n, text, x, y, side = 'right') => {
          const c = document.createElement('div');
          c.className = 'hb-call ' + side;
          c.style.left = x + 'px'; c.style.top = y + 'px';
          c.innerHTML = `<span class="hb-num">${n}</span><span class="hb-lbl">${text}</span>`;
          briefEl.appendChild(c);
        };
        const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
        const hearts = r('#hh-hearts'), toks = r('#hh-tokens'), stam = r('.hh-stam'), words = r('#hh-words'), map = r('#hunt-map');
        const hud = r('#hunt-hud');
        if (hud) {                                   // an even column beside the HUD panel
          add(1, '\u2665 Hearts (3 bites and the floor resets) \u00B7 your tokens', hud.right + 12, hud.top + 2);
          add(2, 'Sprint stamina (Shift)', hud.right + 12, hud.top + 36);
          add(3, 'Feeders cut \u2192 THINK YOUR OWN THOUGHTS lights up', hud.right + 12, hud.top + 70);
        }
        if (map) add(4, 'Map: <b style="color:#c070ff">purple</b> = feeders · <b style="color:#ff3355">red</b> = the Monster (when seen)', map.left - 10, map.top + 10, 'left');
        if (briefFirst) {
          const eng = scene.getEngine(), cv = eng.getRenderingCanvas();
          const p = BABYLON.Vector3.Project(new BABYLON.Vector3(mon.x, Mon.position.y + 0.9, mon.z), BABYLON.Matrix.Identity(),
            scene.getTransformMatrix(), cam.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight()));
          const k = cv.clientWidth / eng.getRenderWidth();
          add(5, 'The AI Token Monster — gobbles tokens, grows with every one', p.x * k + 40, p.y * k - 70);
        }
      }, 150);
    }
    function closeBriefing() {
      if (!briefing) return;
      briefEl?.remove(); briefEl = null;
      briefing = false;
      last = performance.now();
      if (briefFirst) {
        mon.x = coreX; mon.z = coreZ; mon.path = [];
        say('You step through the whiteboard. The Server Floor. Somewhere in the dark, something is chewing.', 3600);
      }
      try { const pr = document.getElementById('renderCanvas').requestPointerLock?.(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
    }

    frame();
    showBriefing(true);

    function cleanup() {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerlockchange', onLock);
      [hud, prompt, mapC, vign, pauseEl].forEach(e => e.remove());
      briefEl?.remove();
      clearDialogue();
      player.sprintGate = null;
      Audio1.clearEmitters();
      Audio1._pulseMs = 1300;
      lights.forEach(l => l.dispose());
      scene.fogDensity = saved.fog; scene.fogColor = saved.fogColor; scene.clearColor = saved.clear;
      if (hemi) hemi.intensity = saved.hemi;
      cam.rotation.z = 0;
      root.dispose(false, true);
      delete window.__hunt;
    }

    // test hooks
    window.__hunt = {
      state: () => ({ hearts, have, eaten: mon.eaten, tokens: tokens.length, total: TOTAL, unplugged: unplugged(), stun: mon.stun, mon: [+mon.x.toFixed(2), +mon.z.toFixed(2)], paused, done, stamina: +stamina.toFixed(2) }),
      feeders: () => feeders.map(f => ({ x: f.standX, z: f.standZ, dead: f.dead })),
      give: (n) => { have += n; },
      tp: (x, z, yaw = 0) => player.spawnAt(x, z, yaw),
      freeze: (s = 999) => { mon.stun = s; },
      monTo: (x, z) => { mon.x = x; mon.z = z; mon.stun = 0; },
      think,
      winNow: () => { closeBriefing(); feeders.forEach(f => { f.dead = true; }); win(); },
      ready: () => closeBriefing(),
      briefing: () => briefing,
    };
  });
}
