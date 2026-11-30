/**
 * Centerfield baseball decor — the office's personality.
 *
 * 5F: pennants on the outer walls, a scoreboard in the Town Hall, a signed
 *     ball in a glass case at reception, a bat rack, a home-plate rug, and
 *     baseballs / nodding bobbleheads on desks.
 * 6F: a mini infield in the open bay (dirt diamond, bases, mound, home plate,
 *     ball bucket, bat & helmet) plus pennants.
 *
 * Everything is a physical prop, so the interactables here never get notice
 * boards. Returns a per-frame tick (bobbleheads nod when you're close).
 */

import { BABYLON } from './babylon-global.js';
import { put, solid, signTexture } from './props.js';

const cache = new WeakMap();
function mats(scene) {
  if (cache.has(scene)) return cache.get(scene);
  const mk = (n, d, e) => {
    const m = new BABYLON.StandardMaterial(n, scene);
    m.diffuseColor = new BABYLON.Color3(...d); m.specularColor = new BABYLON.Color3(0.08, 0.08, 0.08);
    if (e) m.emissiveColor = new BABYLON.Color3(...e);
    return m;
  };
  const glass = mk('bbGlass', [0.7, 0.85, 0.95], [0.1, 0.12, 0.15]); glass.alpha = 0.22;
  const M = {
    ball: mk('bbBall', [0.96, 0.95, 0.9], [0.25, 0.25, 0.24]),
    stitch: mk('bbStitch', [0.8, 0.1, 0.1], [0.35, 0.02, 0.02]),
    bat: mk('bbBat', [0.72, 0.52, 0.3]),
    grip: mk('bbGrip', [0.12, 0.12, 0.14]),
    leather: mk('bbLeather', [0.5, 0.28, 0.13]),
    navy: mk('bbNavy', [0.1, 0.16, 0.36]),
    red: mk('bbRed', [0.7, 0.1, 0.12]),
    dirt: mk('bbDirt', [0.55, 0.38, 0.24]),
    turf: mk('bbTurf', [0.18, 0.4, 0.2]),
    base: mk('bbBase', [0.95, 0.95, 0.95], [0.3, 0.3, 0.3]),
    skin: mk('bbSkin', [0.86, 0.68, 0.52]),
    glass,
  };
  cache.set(scene, M);
  return M;
}

/** A baseball: white sphere with a red stitch ring. */
function ball(W, B, x, y, z, s = 0.075) {
  put(W, 'sph', B.ball, x, y, z, s, s, s);
  const t = BABYLON.MeshBuilder.CreateTorus('stitch', { diameter: s * 0.82, thickness: s * 0.06, tessellation: 18 }, W.scene);
  t.material = B.stitch; t.position.set(x, y, z); t.rotation.set(0.6, 0.4, 0.9); t.isPickable = false;
  W.root.addChild(t);
}

/** A bat (tapered barrel + taped grip), leaning by `tilt` around z, yaw `ry`. */
function bat(W, B, x, z, tilt = 0.22, ry = 0, y = 0.42) {
  const n = new BABYLON.TransformNode('bat', W.scene); n.parent = W.root;
  n.position.set(x, y, z); n.rotation.set(0, ry, tilt);
  const barrel = BABYLON.MeshBuilder.CreateCylinder('barrel', { diameterTop: 0.068, diameterBottom: 0.03, height: 0.62, tessellation: 12 }, W.scene);
  barrel.material = B.bat; barrel.position.y = 0.12; barrel.parent = n; barrel.isPickable = false;
  const grip = BABYLON.MeshBuilder.CreateCylinder('grip', { diameter: 0.03, height: 0.24, tessellation: 8 }, W.scene);
  grip.material = B.grip; grip.position.y = -0.3; grip.parent = n; grip.isPickable = false;
  const knob = BABYLON.MeshBuilder.CreateCylinder('knob', { diameter: 0.045, height: 0.02, tessellation: 10 }, W.scene);
  knob.material = B.grip; knob.position.y = -0.42; knob.parent = n; knob.isPickable = false;
}

function pennant(W, x, z, ry, i) {
  const m = signTexture(W, 'pennant' + i, 256, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#1a2a5c'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h / 2); g.lineTo(0, h); g.closePath(); g.fill();
    g.fillStyle = '#c0242c'; g.fillRect(0, 0, 18, h);
    g.fillStyle = '#ffffff'; g.font = 'bold 22px Arial Black, Arial'; g.textBaseline = 'middle';
    g.fillText('CENTERFIELD', 26, h / 2 + 1);
  });
  m.diffuseTexture.hasAlpha = true; m.useAlphaFromDiffuseTexture = true;
  const p = BABYLON.MeshBuilder.CreatePlane('pennant' + i, { width: 1.05, height: 0.4 }, W.scene);
  p.material = m; p.position.set(x, 2.25, z); p.rotation.set(0, ry, (i % 2 ? 0.06 : -0.05)); p.isPickable = false;
  W.root.addChild(p);
}

function bobblehead(W, B, x, z, nods) {
  put(W, 'cyl', B.navy, x, 0.84, z, 0.07, 0.11, 0.07);              // jersey body
  put(W, 'cyl', B.grip, x, 0.785, z, 0.1, 0.02, 0.1);                // base
  const head = new BABYLON.TransformNode('bobble', W.scene); head.parent = W.root;
  head.position.set(x, 0.905, z);
  const h = BABYLON.MeshBuilder.CreateSphere('bobbleHead', { diameter: 0.09, segments: 10 }, W.scene);
  h.material = B.skin; h.parent = head; h.position.y = 0.045; h.isPickable = false;
  const cap = BABYLON.MeshBuilder.CreateSphere('bobbleCap', { diameter: 0.094, segments: 10, slice: 0.5 }, W.scene);
  cap.material = B.navy; cap.parent = head; cap.position.y = 0.055; cap.isPickable = false;
  const brim = BABYLON.MeshBuilder.CreateBox('brim', { width: 0.06, height: 0.006, depth: 0.05 }, W.scene);
  brim.material = B.navy; brim.parent = head; brim.position.set(0, 0.058, 0.05); brim.isPickable = false;
  nods.push({ head, x, z, t: Math.random() * 6 });
}

export function buildDecor(W, map, fk) {
  const B = mats(W.scene);
  const add = (it) => W.interactables.push({ ...it, key: fk + ':decor:' + it.label });
  const nods = [];

  // desks (same layout maths as world.js), skipping the intro hero desk
  const desks = [];
  map.desks.forEach(cl => {
    const sx = cl.sx || 2.5, sy = cl.sy || 2.7;
    for (let r = 0; r < cl.r; r++) for (let c = 0; c < cl.c; c++) desks.push([cl.x + c * sx + 0.5, cl.y + r * sy + 0.5]);
  });
  const usable = desks.filter(([x, z]) => !(Math.abs(x - 18.8) < 0.1 && Math.abs(z - 23) < 0.1));

  if (fk === 'f5') {
    // pennants: north wall (face +z) and south wall (face -z)
    [4, 7.5, 16.5, 20, 24.5].forEach((x, i) => pennant(W, x, 1.04, Math.PI, i));
    [6, 12, 18, 24].forEach((x, i) => pennant(W, x, 28.96, 0, 10 + i));

    // Town Hall scoreboard on the east wall (faces -x)
    const sb = BABYLON.MeshBuilder.CreatePlane('scoreboard', { width: 3.2, height: 1.3 }, W.scene);
    sb.material = signTexture(W, 'scoreboard', 640, 260, (g, w, h) => {
      g.fillStyle = '#0c2414'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e8e0c0'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#e8e0c0'; g.font = 'bold 30px Courier New'; g.textAlign = 'left';
      g.fillText('CENTERFIELD', 30, 58); g.fillText('PROMPTS', 30, 118); g.fillText('DEADLINE', 30, 178);
      g.fillStyle = '#ffd84a'; g.textAlign = 'right';
      g.fillText('4', w - 40, 58); g.fillText('9,000', w - 40, 118); g.fillText('0', w - 40, 178);
      g.fillStyle = '#ff8a4a'; g.font = 'bold 24px Courier New'; g.textAlign = 'center';
      g.fillText('BOTTOM 9TH · 2 OUTS · YOU’RE UP', w / 2, 232);
    });
    sb.material.emissiveColor = new BABYLON.Color3(0.8, 0.8, 0.8);
    sb.position.set(38.95, 1.95, 23.5); sb.rotation.y = Math.PI / 2; sb.isPickable = false;
    W.root.addChild(sb);
    add({ x: 37.6, z: 23.5, label: 'Scoreboard', onInteract: () =>
      'CENTERFIELD 4, PROMPTS 9,000. Bottom of the ninth, two outs, and somehow you’re up. Nobody remembers who wrote the score.' });

    // home-plate rug in front of the Town Hall whiteboard
    const plate = BABYLON.MeshBuilder.CreateDisc('plateRug', { radius: 0.9, tessellation: 5 }, W.scene);
    plate.material = B.base; plate.rotation.set(Math.PI / 2, 0, Math.PI / 2); plate.position.set(34, 0.012, 23.6); plate.isPickable = false;
    W.root.addChild(plate);

    // signed ball in a glass case on the reception counter
    ball(W, B, 31.4, 1.21, 6.5, 0.09);
    put(W, 'box', B.grip, 31.4, 1.17, 6.5, 0.18, 0.02, 0.18);
    put(W, 'box', B.glass, 31.4, 1.27, 6.5, 0.18, 0.2, 0.18);
    add({ x: 31.4, z: 7.3, label: 'Signed Baseball', onInteract: () =>
      'Under glass: a baseball signed "To the late shift — swing at your OWN pitches." The signature is just a cursor blinking.' });

    // bat rack against the north wall
    put(W, 'box', B.leather, 36, 0.45, 1.25, 0.9, 0.9, 0.3);
    bat(W, B, 35.7, 1.55, -0.18); bat(W, B, 36, 1.58, 0.05, 0.6); bat(W, B, 36.3, 1.55, 0.2, -0.4);
    solid(W, 36, 1.3, 0.5, 0.25);
    add({ x: 36, z: 2.3, label: 'Bat Rack', onInteract: () =>
      'Three bats, each engraved: DEADLINE. SCOPE CREEP. "ONE MORE PROMPT". You would swing all three at once.' });

    // baseballs + bobbleheads on desks
    usable.forEach(([x, z], i) => {
      if (i % 5 === 1) ball(W, B, x + 0.52, 0.815, z + 0.18);
      if (i % 9 === 4) bobblehead(W, B, x - 0.55, z + 0.1, nods);
    });
    const bob = nods[0];
    if (bob) add({ x: bob.x, z: bob.z + 1.15, label: 'Bobblehead', onInteract: () =>
      'A bobblehead in a Centerfield jersey. It nods at everything you say — just like your assistant.' });
  }

  if (fk === 'f6') {
    [4, 7.5, 16.5, 20].forEach((x, i) => pennant(W, x, 1.04, Math.PI, 20 + i));
    [8, 14, 20, 26].forEach((x, i) => pennant(W, x, 28.96, 0, 30 + i));

    // mini infield in the open bay
    const hx = 17, hz = 27.4, d = 3.2;                               // home plate, base spacing
    put(W, 'box', B.turf, hx, 0.004, hz - d, 9.5, 0.008, 7.6);
    put(W, 'box', B.dirt, hx, 0.008, hz - d, d * 1.42, 0.008, d * 1.42, Math.PI / 4);
    put(W, 'cyl', B.dirt, hx, 0.05, hz - d, 1.1, 0.09, 1.1);         // mound
    put(W, 'box', B.base, hx, 0.1, hz - d, 0.3, 0.02, 0.08);          // rubber
    for (const [bx, bz] of [[hx + d, hz - d], [hx, hz - 2 * d], [hx - d, hz - d]])
      put(W, 'box', B.base, bx, 0.035, bz, 0.36, 0.06, 0.36, Math.PI / 4);
    const hp = BABYLON.MeshBuilder.CreateDisc('homePlate', { radius: 0.26, tessellation: 5 }, W.scene);
    hp.material = B.base; hp.rotation.set(Math.PI / 2, 0, -Math.PI / 2); hp.position.set(hx, 0.02, hz); hp.isPickable = false;
    W.root.addChild(hp);
    // bat on the ground, helmet, ball bucket
    bat(W, B, hx + 0.9, hz + 0.5, Math.PI / 2, 0.5, 0.05);
    const helmet = BABYLON.MeshBuilder.CreateSphere('helmet', { diameter: 0.28, segments: 12, slice: 0.5 }, W.scene);
    helmet.material = B.navy; helmet.position.set(hx - 0.9, 0.0, hz + 0.4); helmet.isPickable = false; W.root.addChild(helmet);
    put(W, 'cyl', B.grip, hx + 1.6, 0.2, hz + 0.2, 0.36, 0.4, 0.36);
    for (let i = 0; i < 6; i++) ball(W, B, hx + 1.6 + Math.cos(i) * 0.1, 0.43 + (i % 2) * 0.03, hz + 0.2 + Math.sin(i) * 0.1);
    solid(W, hx + 1.6, hz + 0.2, 0.2, 0.2);
    add({ x: hx, z: hz + 0.2, label: 'Home Plate', onInteract: () =>
      'Bottom of the ninth. Nobody on the mound. You take a swing anyway — at your own pitch, for once. It feels good.' });
    add({ x: hx + 1.6, z: hz + 0.9, label: 'Ball Bucket', onInteract: () =>
      'A bucket of practice balls. Each one is stamped with a token count. Someone has been feeding the pitching machine prompts.' });
  }

  // bobbleheads nod while you're close (cheap: one sin per head)
  return (dt, px, pz) => {
    for (const n of nods) {
      n.t += dt;
      const near = Math.hypot(n.x - px, n.z - pz) < 3;
      n.head.rotation.x = near ? Math.sin(n.t * 7) * 0.25 : n.head.rotation.x * 0.9;
    }
  };
}
