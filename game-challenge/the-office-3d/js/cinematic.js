/**
 * Cinematic bookends.
 *
 * OPENING: filmed on the real 5th floor — the camera finds you asleep at your
 * desk, your eyes open, and control is handed over in the same shot.
 * ENDING: wake in the bedroom; sunlight pours through the window bloom; the
 * note unfolds. Same script as the 2D game, half-life 3 intact.
 */

import { BABYLON } from './babylon-global.js';
import { Audio1 } from './audio.js';
import { overlay, showCaption, flashScreen, removeCaptionChrome, btnStyle } from './ui.js';
import { put } from './props.js';

const LINES = [
  { t: '11:47 PM. Deadline at nine.' },
  { t: 'Your assistant wrote most of this sprint. You mostly press Enter.' },
  { t: 'Enter. Accept. Enter. Accept.' },
  { t: 'You close your eyes. Just for a second.' },
  { t: '...still asking it questions?', voice: true },
  { t: 'There is something here mankind has been seeking for years.', voice: true },
  { t: "Look for what doesn't belong.", voice: true },
];

/** The desk you fall asleep at — real 5th floor, bottom-middle cluster, east end. */
export const HERO = { x: 18.8, z: 23.0 };
/** Where control is handed over: standing behind your chair, turned east to the open floor. */
export const WAKE_POSE = { x: 18.8, z: 24.45, yaw: Math.PI / 2 };
const EYE = 1.62;

/** Build a throwaway mini-world context for cinematic props. */
function cineW(world, root) {
  return { scene: world.scene, M: world.M, MS: {}, root, colliders: [], anims: [] };
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * A seated figure asleep at a desk (desk centred at hx, hz; chair at hz+0.85,
 * desk top y≈0.78). Capsule limbs, hoodie, closed eyes, head turned toward +x
 * (the camera side) resting on folded forearms. Returns { breathe(t) }.
 */
function buildSleeper(scene, root, hx, hz) {
  const mk = (n, d) => { const m = new BABYLON.StandardMaterial(n, scene); m.diffuseColor = new BABYLON.Color3(...d); m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05); return m; };
  const skin = mk('slSkin', [0.86, 0.67, 0.53]), hoodie = mk('slHoodie', [0.22, 0.32, 0.5]);
  const pants = mk('slPants', [0.16, 0.17, 0.22]), hair = mk('slHair', [0.16, 0.11, 0.08]), shoe = mk('slShoe', [0.08, 0.08, 0.09]);
  const V = (x, y, z) => new BABYLON.Vector3(hx + x, y, hz + z);
  const up = new BABYLON.Vector3(0, 1, 0);
  const body = new BABYLON.TransformNode('sleeper', scene); root.addChild(body);
  const upper = new BABYLON.TransformNode('sleeperUpper', scene); upper.parent = body;
  upper.position = V(0, 0.56, 0.82);                                // pivot at the hips
  const limb = (a, b, r, m, parent = body, sx = 1) => {
    const d = b.subtract(a), len = d.length();
    const c = BABYLON.MeshBuilder.CreateCapsule('limb', { radius: r, height: len + 2 * r, tessellation: 10, subdivisions: 1 }, scene);
    c.material = m; c.isPickable = false;
    c.position = a.add(b).scale(0.5);
    const dn = d.normalize(), axis = BABYLON.Vector3.Cross(up, dn);
    const ang = Math.acos(Math.max(-1, Math.min(1, BABYLON.Vector3.Dot(up, dn))));
    c.rotationQuaternion = axis.length() < 1e-4 ? BABYLON.Quaternion.Identity() : BABYLON.Quaternion.RotationAxis(axis.normalize(), ang);
    c.scaling.x = sx;
    c.setParent(parent);
    return c;
  };
  const ball = (p, d, m, parent, scl) => {
    const s = BABYLON.MeshBuilder.CreateSphere('slb', { diameter: d, segments: 12 }, scene);
    s.material = m; s.position = p; s.isPickable = false; if (scl) s.scaling.set(...scl); s.setParent(parent); return s;
  };
  // legs (under the desk)
  for (const sx of [-0.1, 0.1]) {
    limb(V(sx, 0.53, 0.84), V(sx * 1.1, 0.52, 0.44), 0.075, pants);
    limb(V(sx * 1.1, 0.52, 0.44), V(sx * 1.1, 0.1, 0.47), 0.06, pants);
    const sh = BABYLON.MeshBuilder.CreateBox('shoe', { width: 0.1, height: 0.08, depth: 0.25 }, scene);
    sh.material = shoe; sh.position = V(sx * 1.1, 0.045, 0.4); sh.isPickable = false; sh.setParent(body);
  }
  // torso slumped forward over the desk edge (wide hoodie)
  limb(V(0, 0.6, 0.82), V(0, 0.95, 0.42), 0.135, hoodie, upper, 1.35);
  limb(V(0, 0.98, 0.38), V(-0.02, 0.97, 0.2), 0.05, skin, upper);                         // neck
  // arms: shoulders → elbows on the desk → forearms folded under the head
  limb(V(-0.21, 0.95, 0.42), V(-0.27, 0.82, 0.18), 0.05, hoodie, upper);
  limb(V(0.21, 0.95, 0.42), V(0.27, 0.82, 0.18), 0.05, hoodie, upper);
  limb(V(-0.27, 0.82, 0.18), V(0.08, 0.83, 0.06), 0.048, hoodie, upper);
  limb(V(0.27, 0.82, 0.18), V(-0.08, 0.84, 0.13), 0.048, hoodie, upper);
  ball(V(0.1, 0.83, 0.05), 0.08, skin, upper, [1, 0.7, 1.2]);
  ball(V(-0.1, 0.845, 0.13), 0.08, skin, upper, [1, 0.7, 1.2]);
  // head, cheek on the arms, face turned to +x
  const head = new BABYLON.TransformNode('slHead', scene); head.parent = upper;
  head.position = upper.position.negate().add(V(0, 0.97, 0.12)); head.rotation.set(0, 0, 0.35);
  const H = (x, y, z) => new BABYLON.Vector3(x, y, z);
  const skull = BABYLON.MeshBuilder.CreateSphere('skull', { diameter: 0.22, segments: 14 }, scene);
  skull.material = skin; skull.scaling.set(0.92, 1, 1.05); skull.parent = head; skull.isPickable = false;
  const hairCap = BABYLON.MeshBuilder.CreateSphere('hair', { diameter: 0.235, segments: 14, slice: 0.62 }, scene);
  hairCap.material = hair; hairCap.parent = head; hairCap.position = H(-0.012, 0.012, 0.005); hairCap.rotation.z = 0.9; hairCap.isPickable = false;
  for (const ez of [-0.045, 0.045]) {                               // closed eyes
    const e = BABYLON.MeshBuilder.CreateBox('eye', { width: 0.004, height: 0.006, depth: 0.035 }, scene);
    e.material = hair; e.parent = head; e.position = H(0.1, 0.015, ez); e.isPickable = false;
  }
  const nose = BABYLON.MeshBuilder.CreateSphere('nose', { diameter: 0.035, segments: 8 }, scene);
  nose.material = skin; nose.parent = head; nose.position = H(0.108, -0.02, 0); nose.isPickable = false;
  const ear = BABYLON.MeshBuilder.CreateSphere('ear', { diameter: 0.05, segments: 8 }, scene);
  ear.material = skin; ear.parent = head; ear.position = H(0.0, 0.0, 0.11); ear.scaling.set(0.5, 1, 0.4); ear.isPickable = false;
  return { breathe: (t) => { upper.rotation.x = Math.sin(t * 0.8) * 0.012; } };
}
const ease = (u) => u * u * (3 - 2 * u);

/** Eyelids: two black bars that close/open over the canvas. */
function eyelids() {
  const mk = (top) => {
    const d = document.createElement('div');
    d.className = 'eyelid ' + (top ? 'top' : 'bottom');
    overlay().appendChild(d);
    return d;
  };
  const t = mk(true), b = mk(false);
  return {
    set(closed, ms) {
      [t, b].forEach(el => { el.style.transition = `height ${ms}ms ease-in-out`; el.style.height = closed ? '51%' : '0%'; });
      return sleep(ms);
    },
    remove() { t.remove(); b.remove(); },
  };
}

/**
 * OPENING — filmed on the real 5th floor at night. The camera drifts over the
 * dark desks, finds you slumped at your desk, closes on your face; eyelids
 * close... and open in first person. The camera rises from the desk to
 * standing height and turns to the room — the exact pose the player
 * controller takes over. Resolves when the player should get control.
 */
export async function playIntro(world, W) {
  const { scene, cam } = world;
  const root = new BABYLON.TransformNode('introRoot', scene);
  const CW = cineW(world, root);
  const prevFog = scene.fogDensity;
  scene.fogDensity = 0.03;
  const hx = HERO.x, hz = HERO.z;

  // you, asleep at the desk: seated, slumped forward, head on folded arms
  const sleeper = buildSleeper(scene, root, hx, hz);
  // the floating clue gems would spoil the shot (and the surprise) — hidden until you wake
  const markers = (W ? W.interactables : []).flatMap(it => [it.marker, it.ring]).filter(Boolean);
  markers.forEach(m => m.setEnabled(false));

  // the voice: a tall silhouette that breathes into existence behind you
  const silMat = new BABYLON.StandardMaterial('silMat', scene);
  silMat.diffuseColor = new BABYLON.Color3(0.02, 0.01, 0.05);
  silMat.emissiveColor = new BABYLON.Color3(0.03, 0.02, 0.08);
  silMat.alpha = 0;
  const sil = BABYLON.MeshBuilder.CreateCylinder('voice', { diameterTop: 0.45, diameterBottom: 1.4, height: 2.6 }, scene);
  sil.material = silMat; sil.position.set(hx + 2.2, 1.3, hz + 2.4); sil.isPickable = false;
  root.addChild(sil);

  // drifting code glyphs around your desk
  const glyphs = [];
  const glyphChars = ['{', '}', ';', '()', 'λ', '#', '01', '</>', '=>'];
  for (let i = 0; i < 14; i++) {
    const dt = new BABYLON.DynamicTexture('ig' + i, { width: 64, height: 64 }, scene, true);
    const g = dt.getContext();
    g.clearRect(0, 0, 64, 64);
    g.fillStyle = '#4a9eff'; g.font = 'bold 42px Courier New'; g.textAlign = 'center';
    g.fillText(glyphChars[i % glyphChars.length], 32, 46);
    dt.update();
    const m = new BABYLON.StandardMaterial('igm' + i, scene);
    m.diffuseTexture = dt; m.emissiveColor = new BABYLON.Color3(0.29, 0.62, 1);
    m.opacityTexture = dt; m.specularColor = new BABYLON.Color3(0, 0, 0);
    const p = BABYLON.MeshBuilder.CreatePlane('igp' + i, { size: 0.3 }, scene);
    p.material = m; p.isPickable = false;
    p.position.set(hx - 2.5 + Math.random() * 5, Math.random() * 2, hz - 1.5 + Math.random() * 4);
    p.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
    root.addChild(p);
    glyphs.push(p);
  }

  // camera: wide drift across the night floor → down the aisle → your face
  const yawTo = (px, pz, tx, tz) => Math.atan2(tx - px, tz - pz);
  const KEYS = [
    { t: 0.0, p: [37.5, 2.45, 27.6], r: [0.1, yawTo(37.5, 27.6, 20, 22)] },
    { t: 0.4, p: [27.5, 2.2, 27.2], r: [0.12, yawTo(27.5, 27.2, hx, hz)] },
    { t: 0.72, p: [21.4, 1.75, 21.2], r: [0.22, yawTo(21.4, 21.2, hx, hz + 0.4)] },
    { t: 1.0, p: [hx + 0.8, 1.32, hz + 0.42], r: [0.45, yawTo(hx + 0.8, hz + 0.42, hx + 0.05, hz + 0.2)] },
  ];
  const DURATION = 30000;
  const t0 = performance.now();
  let skipped = false, skipResolve;
  const skipP = new Promise(r => { skipResolve = r; });

  const skip = document.createElement('button');
  skip.id = 'skip-btn';
  skip.textContent = 'Skip (S) →';
  skip.style.cssText = 'position:absolute;top:14px;right:14px;padding:8px 16px;background:#22314a;color:#9fc3ff;border:2px solid #4a9eff;border-radius:8px;cursor:pointer;font-family:Courier New;z-index:500;';
  overlay().appendChild(skip);
  const doSkip = () => { if (skipped) return; skipped = true; skipResolve(); if (window.speechSynthesis) window.speechSynthesis.cancel(); };
  skip.onclick = doSkip;
  const keySkip = (e) => { if ((e.key || '').toLowerCase() === 's') doSkip(); };
  document.addEventListener('keydown', keySkip);

  let flying = true, raf = null;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = performance.now() / 1000;
    if (flying) {
      const t = Math.min(1, (performance.now() - t0) / DURATION);
      let a = KEYS[0], b = KEYS[KEYS.length - 1];
      for (let i = 0; i < KEYS.length - 1; i++) if (t >= KEYS[i].t && t <= KEYS[i + 1].t) { a = KEYS[i]; b = KEYS[i + 1]; break; }
      const u = ease(Math.min(1, (t - a.t) / (b.t - a.t)));
      cam.position.set(a.p[0] + (b.p[0] - a.p[0]) * u, a.p[1] + (b.p[1] - a.p[1]) * u, a.p[2] + (b.p[2] - a.p[2]) * u);
      cam.rotation.set(a.r[0] + (b.r[0] - a.r[0]) * u, a.r[1] + (b.r[1] - a.r[1]) * u, 0);
    }
    sleeper.breathe(now);
    silMat.alpha = (performance.now() - t0) > DURATION * 0.5 ? 0.5 + Math.sin(now * 1.2) * 0.2 : 0;
    glyphs.forEach((p, i) => {
      p.position.y += 0.005 + (i % 4) * 0.001;
      if (p.position.y > 2.6) p.position.y = 0.2;
      p.scaling.setAll(0.6 + 0.4 * Math.sin(now + i));
    });
  };
  frame();

  // captions, paced with the flight
  const per = DURATION / LINES.length;
  for (const L of LINES) {
    if (skipped) break;
    const p = showCaption(L.t, { ms: per - 300, cancel: skipP, voice: !!L.voice });
    // every line is voiced: narration in a plain voice, the mysterious voice low
    if (L.voice) { Audio1.beep(196, 0.5, 'sine', 0.15); Audio1.speak(L.t); }
    else Audio1.speak(L.t, { pitch: 0.95, rate: 0.95 });
    await p;
  }
  document.removeEventListener('keydown', keySkip);
  skip.remove();
  removeCaptionChrome();

  // ---- eyes close... the slumped you is gone... eyes open, first person
  const lids = eyelids();
  await lids.set(true, skipped ? 250 : 900);
  flying = false;
  root.dispose(false, false);
  const deskPose = { x: hx + 0.02, y: 1.02, z: hz + 0.42, pitch: 0.75, yaw: Math.PI };
  cam.position.set(deskPose.x, deskPose.y, deskPose.z);
  cam.rotation.set(deskPose.pitch, deskPose.yaw, 0);
  scene.fogDensity = prevFog;
  const canvas = document.getElementById('renderCanvas');
  canvas.style.transition = 'filter 1.8s ease-out';
  canvas.style.filter = 'blur(6px)';
  await sleep(500);
  Audio1.noise(0.8, 600, 0.12);                 // a breath in
  // blink: half open, close, open
  await lids.set(false, 700);
  await lids.set(true, 260);
  canvas.style.filter = 'blur(2px)';
  await lids.set(false, 520);
  canvas.style.filter = '';

  // stand up and turn to face the room — ends exactly on the player's pose
  const from = { ...deskPose }, to = { x: WAKE_POSE.x, y: EYE, z: WAKE_POSE.z, pitch: 0, yaw: WAKE_POSE.yaw };
  // shortest turn toward the room
  while (to.yaw - from.yaw > Math.PI) to.yaw -= Math.PI * 2;
  while (to.yaw - from.yaw < -Math.PI) to.yaw += Math.PI * 2;
  const T = 2200, s0 = performance.now();
  await new Promise((resolve) => {
    const step = () => {
      const u = Math.min(1, (performance.now() - s0) / T);
      const e = ease(u), lift = ease(Math.min(1, u * 1.6));
      cam.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * lift, from.z + (to.z - from.z) * e);
      cam.rotation.set(from.pitch + (to.pitch - from.pitch) * lift, from.yaw + (to.yaw - from.yaw) * e, Math.sin(u * Math.PI) * 0.03);
      if (u < 1) requestAnimationFrame(step); else resolve();
    };
    step();
  });
  cancelAnimationFrame(raf);
  markers.forEach(m => { if (!m.isDisposed()) m.setEnabled(true); });
  lids.remove();
  canvas.style.transition = '';
  return { ...WAKE_POSE };
}

// ----------------------------------------------------------------- ending

/** Animate the camera through keyframes {t 0..1, p:[x,y,z], r:[pitch,yaw,roll?]}. */
function fly(cam, keys, ms, onFrame) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / ms);
      let a = keys[0], b = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
      const u = ease(Math.min(1, (t - a.t) / Math.max(1e-6, b.t - a.t)));
      cam.position.set(a.p[0] + (b.p[0] - a.p[0]) * u, a.p[1] + (b.p[1] - a.p[1]) * u, a.p[2] + (b.p[2] - a.p[2]) * u);
      cam.rotation.set(a.r[0] + (b.r[0] - a.r[0]) * u, a.r[1] + (b.r[1] - a.r[1]) * u, (a.r[2] || 0) + ((b.r[2] || 0) - (a.r[2] || 0)) * u);
      if (onFrame) onFrame(t);
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    step();
  });
}

const HAND_FONT = "'Segoe Print','Bradley Hand','Comic Sans MS','Chalkboard SE',cursive";

/**
 * ENDING — mirrors the opening.
 *  1. Out of your eyes, backwards through the 5th floor, as the office
 *     bleaches to white.
 *  2. A bedroom ceiling. 7:00 AM alarm. You sit up into sunlight — home.
 *     You never went to the office last night.
 *  3. Your clenched hand opens: a letter in your handwriting (the reveal).
 *  4. The laptop on the nightstand boots by itself: HL3_WIP.exe.
 *  5. Out through the window over the morning city as the credits roll.
 */
export async function playEnding(world, W) {
  const { scene, cam } = world;
  const hemi = scene.lights.find(l => l instanceof BABYLON.HemisphericLight);
  const saved = { fog: scene.fogDensity, fogColor: scene.fogColor.clone(), clear: scene.clearColor.clone(), hemi: hemi ? hemi.intensity : 1, hdiff: hemi ? hemi.diffuse.clone() : null };
  removeCaptionChrome();

  // ---- 1. rush back out of the office --------------------------------------
  if (W) {
    W.root.setEnabled(true);
    W.lights && W.lights.forEach(l => l.setEnabled(true));
    const hx = HERO.x, hz = HERO.z;
    const yawTo = (px, pz, tx, tz) => Math.atan2(tx - px, tz - pz);
    scene.fogColor = new BABYLON.Color3(0.05, 0.05, 0.1);
    await flashScreen(700);
    Audio1.whoosh();
    await fly(cam, [
      { t: 0, p: [hx + 0.8, 1.32, hz + 0.42], r: [0.45, yawTo(hx + 0.8, hz + 0.42, hx, hz)] },
      { t: 0.35, p: [21.4, 1.9, 21.2], r: [0.2, yawTo(21.4, 21.2, hx, hz)] },
      { t: 1, p: [36, 2.6, 27.6], r: [0.05, yawTo(36, 27.6, 18, 22)] },
    ], 5200, (t) => {
      // the office bleaches out: fog thickens toward a warm white
      const u = Math.max(0, (t - 0.3) / 0.7);
      scene.fogColor = BABYLON.Color3.Lerp(new BABYLON.Color3(0.05, 0.05, 0.1), new BABYLON.Color3(1, 0.97, 0.9), u);
      scene.fogDensity = 0.017 + u * 0.12;
      if (hemi) hemi.intensity = saved.hemi * (1 + u * 2);
    });
    W.dispose();
  }

  // ---- 2. the bedroom -------------------------------------------------------
  const root = new BABYLON.TransformNode('endRoot', scene);
  const CW = cineW(world, root);
  const M = world.M;
  const mk = (n, d, e) => {
    const m = new BABYLON.StandardMaterial(n, scene);
    m.diffuseColor = new BABYLON.Color3(...d); m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    if (e) m.emissiveColor = new BABYLON.Color3(...e);
    return m;
  };
  const wallM = mk('bedWall', [0.86, 0.8, 0.72], [0.16, 0.13, 0.1]);
  const woodM = mk('bedWood', [0.45, 0.3, 0.2]);
  const sheetM = mk('bedSheet', [0.92, 0.92, 0.95]);
  const blanketM = mk('bedBlanket', [0.25, 0.38, 0.6]);
  const skinM = mk('skin', [0.85, 0.66, 0.52]);
  const sunM = mk('sunGlass', [1, 0.95, 0.8], [1, 0.93, 0.75]);
  sunM.alpha = 0.35;
  const B = (w, h, d, m, x, y, z, ry = 0) => {
    const b = BABYLON.MeshBuilder.CreateBox('bd', { width: w, height: h, depth: d }, scene);
    b.material = m; b.position.set(x, y, z); b.rotation.y = ry; b.isPickable = false; root.addChild(b); return b;
  };
  // room: x 100..104, z 100..105, h 2.6 — window in the z=105 wall
  const X0 = 100, X1 = 104, Z0 = 100, Z1 = 105, H = 2.6;
  B(X1 - X0, 0.1, Z1 - Z0, woodM, 102, -0.05, 102.5);
  B(X1 - X0, 0.1, Z1 - Z0, wallM, 102, H + 0.05, 102.5);
  B(0.1, H, Z1 - Z0, wallM, X0 - 0.05, H / 2, 102.5);
  B(0.1, H, Z1 - Z0, wallM, X1 + 0.05, H / 2, 102.5);
  B(X1 - X0, H, 0.1, wallM, 102, H / 2, Z0 - 0.05);
  // window wall with a 2.0 × 1.3 opening centred at x 102, y 1.45
  B(1.0, H, 0.1, wallM, 100.5, H / 2, Z1 + 0.05);
  B(1.0, H, 0.1, wallM, 103.5, H / 2, Z1 + 0.05);
  B(2.0, 0.8, 0.1, wallM, 102, 0.4, Z1 + 0.05);
  B(2.0, 0.5, 0.1, wallM, 102, 2.35, Z1 + 0.05);
  const glass = BABYLON.MeshBuilder.CreatePlane('glass', { width: 2.0, height: 1.3, sideOrientation: BABYLON.Mesh.DOUBLESIDE }, scene);
  glass.material = sunM; glass.position.set(102, 1.45, Z1 + 0.04); glass.isPickable = false; root.addChild(glass);
  B(0.06, 1.3, 0.12, woodM, 102, 1.45, Z1 + 0.02);                   // mullion
  // bed along the west wall, head at the south end
  B(1.5, 0.35, 2.1, woodM, 100.85, 0.18, 101.15);
  B(1.45, 0.14, 2.0, sheetM, 100.85, 0.42, 101.15);
  B(1.48, 0.1, 1.25, blanketM, 100.85, 0.52, 101.6);
  B(0.7, 0.14, 0.4, sheetM, 100.85, 0.55, 100.35);                  // pillow
  B(1.5, 0.9, 0.08, woodM, 100.85, 0.45, Z0 + 0.04);                // headboard
  // nightstand + alarm clock + laptop
  B(0.5, 0.55, 0.45, woodM, 100.4, 0.28, 102.55);
  const clockTex = new BABYLON.DynamicTexture('clockTex', { width: 128, height: 64 }, scene, true);
  const drawClock = (on) => { const g = clockTex.getContext(); g.fillStyle = '#100'; g.fillRect(0, 0, 128, 64); if (on) { g.fillStyle = '#ff3030'; g.font = 'bold 40px Courier New'; g.textAlign = 'center'; g.fillText('7:00', 64, 46); } clockTex.update(); };
  drawClock(true);
  const clockM = mk('clockM', [0, 0, 0], [1, 1, 1]); clockM.diffuseTexture = clockTex; clockM.emissiveTexture = clockTex;
  B(0.22, 0.11, 0.08, woodM, 100.28, 0.61, 102.4);
  const clockFace = BABYLON.MeshBuilder.CreatePlane('clockFace', { width: 0.18, height: 0.08 }, scene);
  clockFace.material = clockM; clockFace.position.set(100.28, 0.61, 102.355); clockFace.isPickable = false; root.addChild(clockFace);
  B(0.42, 0.025, 0.3, mk('lapBase', [0.2, 0.2, 0.22]), 100.5, 0.57, 102.6);
  const lapTex = new BABYLON.DynamicTexture('lapTex', { width: 512, height: 320 }, scene, true);
  const lapM = mk('lapM', [0, 0, 0], [1, 1, 1]); lapM.diffuseTexture = lapTex; lapM.emissiveTexture = lapTex;
  const lapScreen = BABYLON.MeshBuilder.CreatePlane('lapScreen', { width: 0.4, height: 0.25, sideOrientation: BABYLON.Mesh.DOUBLESIDE }, scene);
  lapScreen.material = lapM; lapScreen.position.set(100.5, 0.71, 102.74); lapScreen.rotation.x = -0.25; lapScreen.isPickable = false; root.addChild(lapScreen);
  const lap = (lines, opts = {}) => {
    const g = lapTex.getContext();
    g.fillStyle = opts.bg || '#05070a'; g.fillRect(0, 0, 512, 320);
    lines.forEach((L, i) => { g.fillStyle = L.c || '#7dff9a'; g.font = L.f || '22px Courier New'; g.textAlign = L.a || 'left'; g.fillText(L.t, L.a === 'center' ? 256 : 24, L.y || 44 + i * 30); });
    if (opts.bar !== undefined) { g.fillStyle = '#223'; g.fillRect(24, 250, 464, 16); g.fillStyle = '#ff9a2a'; g.fillRect(24, 250, 464 * opts.bar, 16); }
    lapTex.update();
  };
  lap([]);
  // the hand (fingers curl around a folded note)
  const hand = new BABYLON.TransformNode('hand', scene); root.addChild(hand);
  hand.position.set(100.95, 0.97, 101.58); hand.rotation.set(-0.35, -0.1, 0); hand.scaling.setAll(1.5);
  const palm = BABYLON.MeshBuilder.CreateBox('palm', { width: 0.1, height: 0.028, depth: 0.1 }, scene); palm.material = skinM; palm.parent = hand; palm.isPickable = false;
  const note = BABYLON.MeshBuilder.CreateBox('note', { width: 0.06, height: 0.012, depth: 0.045 }, scene); note.material = sheetM; note.parent = hand; note.position.set(0, 0.022, 0.005); note.isPickable = false;
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const piv = new BABYLON.TransformNode('fp' + i, scene); piv.parent = hand; piv.position.set(-0.036 + i * 0.024, 0.0, 0.05);
    const f = BABYLON.MeshBuilder.CreateBox('f' + i, { width: 0.019, height: 0.019, depth: 0.075 }, scene); f.material = skinM; f.parent = piv; f.position.z = 0.037; f.isPickable = false;
    piv.rotation.x = -1.9; fingers.push(piv);
  }
  const thumbP = new BABYLON.TransformNode('tp', scene); thumbP.parent = hand; thumbP.position.set(0.055, 0, 0.0);
  const thumb = BABYLON.MeshBuilder.CreateBox('th', { width: 0.022, height: 0.022, depth: 0.06 }, scene); thumb.material = skinM; thumb.parent = thumbP; thumb.position.z = 0.03; thumb.isPickable = false;
  thumbP.rotation.set(-1.2, -0.6, 0);
  // the city outside (seen through the window, flown over at the end)
  const skyMats = [mk('bl0', [0.42, 0.48, 0.6], [0.32, 0.3, 0.36]), mk('bl1', [0.5, 0.52, 0.62], [0.4, 0.36, 0.4]), mk('bl2', [0.36, 0.4, 0.52], [0.26, 0.26, 0.34])];
  for (let i = 0, placed = 0; placed < 46 && i < 400; i++) {
    const w = 3 + Math.random() * 6, h = 6 + Math.random() * 26;
    const dx = (Math.random() - 0.5) * 100, z = 118 + Math.random() * 80;
    if (Math.abs(dx) < 9 + w / 2 && z < 200) continue;          // the camera's flight corridor stays open
    B(w, h, w, skyMats[placed++ % 3], 102 + dx, h / 2 - 8, z);
  }
  B(300, 0.2, 300, mk('ground', [0.32, 0.36, 0.3]), 102, -8, 180);
  const sun = BABYLON.MeshBuilder.CreateDisc('sun', { radius: 9, tessellation: 32 }, scene);
  sun.material = mk('sunM', [1, 0.9, 0.6], [1, 0.88, 0.6]); sun.material.disableLighting = true;
  sun.position.set(110, 18, 230); sun.isPickable = false; root.addChild(sun);
  // light
  const sunLight = new BABYLON.DirectionalLight('sunL', new BABYLON.Vector3(-0.3, -0.5, -1), scene);
  sunLight.diffuse = new BABYLON.Color3(1, 0.88, 0.7); sunLight.intensity = 0.9;
  // warm bounce light inside the room, by the window
  const roomLight = new BABYLON.PointLight('roomL', new BABYLON.Vector3(102, 1.9, 104.2), scene);
  roomLight.diffuse = new BABYLON.Color3(1, 0.86, 0.66); roomLight.intensity = 0.9; roomLight.range = 7;
  // light shafts through the window
  for (let i = 0; i < 3; i++) {
    const sh = BABYLON.MeshBuilder.CreatePlane('shaft' + i, { width: 0.5 + i * 0.3, height: 3.2 }, scene);
    const sm = mk('shaftm' + i, [0, 0, 0], [1, 0.93, 0.72]); sm.alpha = 0.07; sm.disableLighting = true;
    sh.material = sm; sh.position.set(101.6 + i * 0.35, 1.0, 103.6); sh.rotation.set(0.9, 0.15, 0);
    sh.isPickable = false; root.addChild(sh);
  }
  if (hemi) { hemi.intensity = 0.9; hemi.diffuse = new BABYLON.Color3(1, 0.95, 0.88); }
  scene.fogDensity = 0.004;
  scene.fogColor = new BABYLON.Color3(0.98, 0.9, 0.8);
  scene.clearColor = new BABYLON.Color4(0.98, 0.86, 0.72, 1);

  // ---- 2a. ceiling, alarm ----------------------------------------------------
  const lids = eyelids();
  await lids.set(true, 10);
  cam.position.set(100.85, 0.78, 100.5);
  cam.rotation.set(-1.45, 0, 0);
  Audio1.stopAmbience();
  let alarmOn = true;
  const alarm = setInterval(() => {
    if (!alarmOn) return;
    for (let i = 0; i < 4; i++) setTimeout(() => Audio1.beep(1240, 0.07, 'square', 0.2), i * 120);
    drawClock(true); setTimeout(() => { if (alarmOn) drawClock(false); }, 500);
  }, 1000);
  await sleep(900);
  await lids.set(false, 900);
  await showCaption('7:00 AM.', { ms: 2000, top: true });

  // ---- 2b. sit up into sunlight ----------------------------------------------
  alarmOn = false; clearInterval(alarm); drawClock(true);
  Audio1.noise(0.4, 500, 0.1);
  morningMusic(true);
  const sitYaw = Math.atan2(102 - 100.95, 105 - 101.1);
  await fly(cam, [
    { t: 0, p: [100.85, 0.78, 100.5], r: [-1.45, 0] },
    { t: 1, p: [100.95, 1.25, 101.1], r: [0.02, sitYaw] },
  ], 2600);
  await showCaption('Sunlight. Your own bed. Home.', { ms: 2800, top: true });

  // ---- 3. the hand opens ---------------------------------------------------------
  await fly(cam, [
    { t: 0, p: [100.95, 1.25, 101.1], r: [0.02, sitYaw] },
    { t: 1, p: [100.97, 1.22, 101.25], r: [0.72, -0.1] },
  ], 1600);
  const capP = showCaption('Your right hand is clenched around something.', { ms: 2600, top: true });
  await sleep(1200);
  await new Promise((resolve) => {
    const t0 = performance.now();
    const step = () => {
      const u = ease(Math.min(1, (performance.now() - t0) / 1400));
      fingers.forEach((f, i) => { f.rotation.x = -1.9 + u * (1.75 - i * 0.04); });
      thumbP.rotation.x = -1.2 + u * 1.0;
      if (u < 1) requestAnimationFrame(step); else resolve();
    };
    step();
  });
  await capP;
  await showLetter();

  // ---- 4. the laptop wakes ----------------------------------------------------------
  showCaption('The laptop on the nightstand wakes up by itself.', { ms: 2600, top: true });
  await fly(cam, [
    { t: 0, p: [100.97, 1.22, 101.25], r: [0.72, -0.1] },
    { t: 1, p: [100.62, 0.92, 102.05], r: [0.42, Math.atan2(100.5 - 100.62, 102.74 - 102.05)] },
  ], 2200);
  const typeLines = [];
  const typeOut = async (t, c) => { typeLines.push({ t: '', c }); for (let i = 1; i <= t.length; i++) { typeLines[typeLines.length - 1].t = t.slice(0, i); lap(typeLines); if (i % 3 === 0) Audio1.beep(1400, 0.015, 'square', 0.05); await sleep(28); } };
  typeLines.push({ t: '', c: '#7dff9a', f: '17px Courier New' });
  await typeOut('> HL3_WIP.exe');
  await typeOut('  key: ' + KEY, '#7dff9a');
  await sleep(300);
  await typeOut('  ACCESS KEY ACCEPTED', '#ffd84a');
  await typeOut('  mounting /valve/secret/wip ...');
  for (let b = 0; b <= 1.001; b += 0.04) { lap(typeLines, { bar: b }); await sleep(70); }
  Audio1.success();
  morningMusic(false, true);
  lap([
    { t: 'HALF-LIFE 3', c: '#ff9a2a', f: 'bold 52px Courier New', a: 'center', y: 100 },
    { t: 'work in progress', c: '#d8d8d8', f: '22px Courier New', a: 'center', y: 140 },
    { t: '0% AI-generated.', c: '#ffffff', f: 'bold 24px Courier New', a: 'center', y: 200 },
    { t: 'Hand-written, line by line.', c: '#ffffff', f: '22px Courier New', a: 'center', y: 232 },
    { t: 'Release date: when it’s done.', c: '#ffd84a', f: 'italic 22px Courier New', a: 'center', y: 284 },
  ], { bg: '#0b0806' });
  await sleep(3800);

  // ---- 4b. it clicks: the player's own voice ---------------------------------------
  const MONO = [
    '"Wait. Yesterday was Saturday."',
    '"I didn\u2019t fall asleep at the office, vibe-coding all day."',
    '"I was here. At home. Hacking away at my own computer,\ntrying to sneak a peek at the future of gaming."',
    '"Somewhere around 3 AM... I actually got in."',
    '"And the whole thing was written by hand."',
    '"...Okay. No prompts today. Let\u2019s write something."',
  ];
  await fly(cam, [
    { t: 0, p: [100.62, 0.92, 102.05], r: [0.42, Math.atan2(100.5 - 100.62, 102.74 - 102.05)] },
    { t: 1, p: [100.95, 1.25, 101.6], r: [0.05, Math.atan2(102 - 100.95, 105 - 101.6)] },
  ], 2400);
  for (const line of MONO) {
    Audio1.speak(line.replace(/["\n]/g, ' '), { pitch: 1.0, rate: 0.98 });
    await showCaption(line, { ms: 1800 + line.length * 45, top: true, style: 'color:#fff3d6;font-style:italic;border-left-color:#ffb84a;' });
  }

  // ---- 5. out of the window over the city, credits ------------------------------------
  const credits = rollCredits();
  sunM.alpha = 0.08;
  const yWin = Math.atan2(102 - 101.4, 105 - 102.2);
  await fly(cam, [
    { t: 0, p: [100.95, 1.25, 101.6], r: [0.05, Math.atan2(102 - 100.95, 105 - 101.6)] },
    { t: 0.18, p: [101.4, 1.4, 102.2], r: [0.0, yWin] },
    { t: 0.36, p: [102, 1.45, 104.6], r: [0.0, 0] },
    { t: 0.62, p: [102, 6, 118], r: [0.12, 0.02] },
    { t: 1, p: [104, 16, 150], r: [0.05, 0.06] },
  ], 22000);
  await credits;

  // ---- restore + replay card ---------------------------------------------------------
  await new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'credits';
    el.innerHTML = `
      <div style="font-size:30px;color:#4a9eff;margin-bottom:8px;">THE OFFICE 3D</div>
      <p style="margin-bottom:14px;">Think your own thoughts.</p>
      <button id="again-btn" style="${btnStyle('margin-top:6px;')}">Play Again (SPACE)</button>`;
    overlay().appendChild(el);
    const go = () => { document.removeEventListener('keydown', sp); el.remove(); resolve(); };
    el.querySelector('#again-btn').onclick = go;
    const sp = (e) => { if (e.code === 'Space') go(); };
    document.addEventListener('keydown', sp);
  });
  morningMusic(false);
  lids.remove();
  sunLight.dispose(); roomLight.dispose();
  root.dispose(false, true);
  removeCaptionChrome();
  scene.fogDensity = saved.fog; scene.fogColor = saved.fogColor; scene.clearColor = saved.clear;
  if (hemi) { hemi.intensity = saved.hemi; if (saved.hdiff) hemi.diffuse = saved.hdiff; }
}

// a fresh, obviously-fictional key every playthrough
const KEY = 'HL3-WIP-' + Array.from({ length: 2 }, () => Math.random().toString(16).slice(2, 6).toUpperCase()).join('-');

/** The letter, in your handwriting. Click / Space to continue (auto after a while). */
function showLetter() {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'letter';
    el.innerHTML = `<div class="letter-paper" style="font-family:${HAND_FONT}"><div id="letter-text"></div><div class="letter-hint">click to continue</div></div>`;
    overlay().appendChild(el);
    requestAnimationFrame(() => el.classList.add('open'));
    const lines = [
      'Hey —',
      'I hacked into the systems for you while you were busy prompting.',
      'Here’s your access key to the secret work-in-progress build of Half-Life 3:',
      `<b class="letter-key">${KEY}</b>`,
      'Write your own code this time.',
      '— you',
    ];
    const box = el.querySelector('#letter-text');
    let i = 0, finished = false, autoT = null;
    const next = () => {
      if (i >= lines.length) { finished = true; el.querySelector('.letter-hint').style.opacity = 1; autoT = setTimeout(close, 9000); return; }
      const p = document.createElement('p'); p.innerHTML = lines[i++]; p.className = 'letter-line';
      box.appendChild(p);
      Audio1.noise(0.12, 3000, 0.04);
      setTimeout(next, i === 4 ? 1500 : 1100);
    };
    const close = () => {
      clearTimeout(autoT);
      document.removeEventListener('keydown', key);
      el.classList.remove('open');
      setTimeout(() => { el.remove(); resolve(); }, 600);
    };
    const key = (e) => { if (finished && (e.code === 'Space' || e.key === 'Enter')) close(); };
    el.addEventListener('click', () => { if (finished) close(); });
    document.addEventListener('keydown', key);
    setTimeout(next, 700);
  });
}

function rollCredits() {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'credits-roll';
    const R = (role, who) => `<h3>${role}</h3><p>${who}</p>`;
    el.innerHTML = `<div class="cr-inner">
      <h1>THE OFFICE 3D</h1>
      <p>a Centerfield late-shift production</p>
      ${R('Directed by', 'whoever typed \u201Cmake it better\u201D 400 times')}
      ${R('Written by', 'autocomplete')}
      ${R('Lead programmer', 'the Tab key')}
      ${R('Thinking', 'fully offloaded to AI \u2014 nobody had to think, at any point')}
      ${R('Quality assurance', '\u201Clooks good to me\u201D')}
      ${R('Physics', 'vibes')}
      ${R('Art direction', 'rectangles, mostly \u00B7 zero downloaded assets')}
      ${R('Music &amp; sound', 'procedural Web Audio \u00B7 no musicians were prompted')}
      ${R('Narrator', 'your browser\u2019s text-to-speech, doing its best')}
      ${R('Catering', 'the 5F fridge (code required)')}
      ${R('Engine', 'Babylon.js 9 \u2014 written by actual humans, thankfully')}
      ${R('Special thanks', 'everyone still waiting for Half-Life 3')}
      <p class="cr-disclaimer">No original thoughts were harmed in the making of this game.<br>None were used, either.</p>
      <p class="cr-last">Thanks for playing.<br><small>Now go write something yourself.</small></p></div>`;
    overlay().appendChild(el);
    setTimeout(() => { el.remove(); resolve(); }, 21500);
  });
}

/** Warm morning pad (C major) — or a short swell for the HL3 splash. */
let morningTimer = null;
function morningMusic(on, swell = false) {
  if (swell) { [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => setTimeout(() => Audio1.tone(f, 2.6, 'triangle', 0.09, true), i * 90)); return; }
  clearInterval(morningTimer); morningTimer = null;
  if (!on) return;
  const chords = [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7]];
  let k = 0;
  const play = () => { chords[k++ % 4].forEach((f, i) => setTimeout(() => Audio1.tone(f, 3.2, 'sine', 0.05, true), i * 160)); };
  play();
  morningTimer = setInterval(play, 3200);
}
