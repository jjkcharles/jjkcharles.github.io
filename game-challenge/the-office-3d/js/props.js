/**
 * Procedural low-poly office props — zero external assets, everything from
 * Babylon primitives + DynamicTextures. Palette follows the 2D game's
 * procedural art (ART in src/the-office/js/main.js §4).
 *
 * Convention: 1 tile = 1 meter, floor plane XZ, +Y up, walls 2.8 m tall.
 * Geometry is built from instanced unit primitives (`put`) so a whole floor
 * costs a handful of draw calls.
 */

const BABYLON = window.BABYLON;

// ---------------------------------------------------------------- materials

export function makeMaterials(scene) {
  const M = {};
  const mat = (name, d, e = null, alpha = 1) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = new BABYLON.Color3(...d);
    m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.08);
    if (e) m.emissiveColor = new BABYLON.Color3(...e);
    if (alpha < 1) m.alpha = alpha;
    M[name] = m;
    return m;
  };

  mat('wallPaint',  [0.40, 0.40, 0.47]);
  mat('wallDark',   [0.24, 0.24, 0.30]);
  mat('ceiling',    [0.08, 0.08, 0.12]);
  mat('trim',       [0.55, 0.55, 0.62]);
  mat('deskTop',    [0.48, 0.36, 0.23]);
  mat('dark',       [0.17, 0.17, 0.22]);
  mat('darker',     [0.11, 0.11, 0.15]);
  mat('metal',      [0.60, 0.63, 0.68]);
  mat('metalDark',  [0.35, 0.37, 0.42]);
  mat('white',      [0.95, 0.96, 0.97]);
  mat('paper',      [0.91, 0.85, 0.47]);
  mat('plant',      [0.23, 0.54, 0.23]);
  mat('plantLite',  [0.34, 0.66, 0.34]);
  mat('pot',        [0.54, 0.35, 0.23]);
  mat('sofa',       [0.35, 0.29, 0.42]);
  mat('fridge',     [0.78, 0.80, 0.82]);
  mat('wood',       [0.55, 0.45, 0.33]);
  mat('glass',      [0.35, 0.70, 0.91], null, 0.4);
  mat('crt',        [0.78, 0.75, 0.66]);
  mat('tableGreen', [0.12, 0.43, 0.31]);

  mat('screenDim',  [0.10, 0.16, 0.24], [0.16, 0.34, 0.52]);
  mat('screenLit',  [0.20, 0.45, 0.60], [0.34, 0.68, 0.92]);
  mat('lamp',       [1, 1, 0.9],        [0.8, 0.77, 0.58]);
  mat('lampHalo',   [0.4, 0.38, 0.25],  [0.85, 0.80, 0.55], 0.16);
  mat('neonBlue',   [0.10, 0.20, 0.40], [0.29, 0.62, 1.00]);
  mat('neonGold',   [0.45, 0.35, 0.05], [1.00, 0.84, 0.37]);
  mat('neonGreen',  [0.05, 0.35, 0.12], [0.18, 0.80, 0.44]);
  mat('neonRed',    [0.40, 0.05, 0.05], [0.85, 0.20, 0.25]);
  mat('neonPurple', [0.30, 0.10, 0.45], [0.63, 0.28, 0.85]);
  mat('neonCyan',   [0.10, 0.40, 0.55], [0.50, 0.85, 1.00]);

  // carpet: draw the 40x30 tile grid once onto a DynamicTexture
  const carpet = new BABYLON.DynamicTexture('carpet', { width: 1280, height: 960 }, scene, true);
  const g = carpet.getContext();
  g.fillStyle = '#383846'; g.fillRect(0, 0, 1280, 960);
  for (let i = 0; i < 2600; i++) {                       // carpet speckle
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.10)';
    g.fillRect(Math.random() * 1280, Math.random() * 960, 2, 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 2;
  for (let x = 0; x <= 40; x++) { g.beginPath(); g.moveTo(x * 32, 0); g.lineTo(x * 32, 960); g.stroke(); }
  for (let y = 0; y <= 30; y++) { g.beginPath(); g.moveTo(0, y * 32); g.lineTo(1280, y * 32); g.stroke(); }
  carpet.update();
  carpet.hasAlpha = false;
  const carpetMat = new BABYLON.StandardMaterial('carpetMat', scene);
  carpetMat.diffuseTexture = carpet;
  carpetMat.specularColor = new BABYLON.Color3(0.02, 0.02, 0.03);
  M.carpet = carpetMat;

  return M;
}

// ------------------------------------------------------------- instancing

/** Hidden master per (primitive, material); instances via put(). */
export function unitMesh(W, geo, mat) { return unit(W, geo, mat); }
function unit(W, geo, mat) {
  const key = geo + ':' + mat.name;
  if (!W.MS[key]) {
    let m;
    if (geo === 'box') m = BABYLON.MeshBuilder.CreateBox(key, { size: 1 }, W.scene);
    else if (geo === 'cyl') m = BABYLON.MeshBuilder.CreateCylinder(key, { diameter: 1, height: 1, tessellation: 14 }, W.scene);
    else if (geo === 'sph') m = BABYLON.MeshBuilder.CreateSphere(key, { diameter: 1, segments: 10 }, W.scene);
    else if (geo === 'plane') m = BABYLON.MeshBuilder.CreatePlane(key, { size: 1 }, W.scene);
    m.material = mat;
    m.isVisible = false;
    m.isPickable = false;
    W.root.addChild(m);
    W.MS[key] = m;
  }
  return W.MS[key];
}

/** Place an instance of a unit primitive. Returns the instance. */
export function put(W, geo, mat, x, y, z, sx, sy = sx, sz = sx, ry = 0, rx = 0) {
  const m = unit(W, geo, mat);
  const i = m.createInstance(geo + '_' + Math.random().toString(36).slice(2, 7));
  i.position.set(x, y, z);
  i.scaling.set(sx, sy, sz);
  i.rotation.y = ry;
  i.rotation.x = rx;
  i.isPickable = false;
  i.freezeWorldMatrix();
  W.root.addChild(i);
  return i;
}

/** Canvas-drawn texture for signs/boards. */
export function signTexture(W, name, w, h, draw) {
  const dt = new BABYLON.DynamicTexture('sign_' + name, { width: w, height: h }, W.scene, true);
  const g = dt.getContext();
  g.clearRect(0, 0, w, h);
  draw(g, w, h);
  dt.update();
  const m = new BABYLON.StandardMaterial('signmat_' + name, W.scene);
  m.diffuseTexture = dt;
  m.emissiveColor = new BABYLON.Color3(0.55, 0.55, 0.6);
  m.specularColor = new BABYLON.Color3(0, 0, 0);
  m.backFaceCulling = false;
  return m;
}

/** Add an axis-aligned collider rect (used by the player controller). */
export function solid(W, cx, cz, hw, hd) {
  W.colliders.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
}

/**
 * Make a text plane readable from BOTH sides: the original keeps its face,
 * a twin rotated 180° sits 3 cm behind it, and both materials cull backfaces
 * — so from either side you see correct, un-mirrored text.
 */
export function twoSided(W, plane, gap = 0.03) {
  if (plane.material) plane.material.backFaceCulling = true;
  const twin = plane.clone(plane.name + '_b');
  twin.rotation.y = plane.rotation.y + Math.PI;
  const r = plane.rotation.y;
  twin.position.set(plane.position.x - Math.sin(r) * gap, plane.position.y, plane.position.z - Math.cos(r) * gap);
  twin.isPickable = false;
  W.root.addChild(twin);
  return twin;
}

// ------------------------------------------------------------------ desk

export function buildDesk(W, x, z) {
  const M = W.M;
  // top + side panels
  put(W, 'box', M.deskTop, x, 0.74, z, 1.5, 0.07, 0.75);
  put(W, 'box', M.dark, x - 0.66, 0.37, z, 0.07, 0.70, 0.66);
  put(W, 'box', M.dark, x + 0.66, 0.37, z, 0.07, 0.70, 0.66);
  // monitor (bezel + screen content + keyboard)
  put(W, 'box', M.darker, x, 1.02, z - 0.24, 0.52, 0.34, 0.05);
  const pool = W.screensPool;
  const screenMat = pool && Math.random() < 0.7
    ? pool[Math.floor(Math.random() * pool.length)]
    : (Math.random() < 0.22 ? M.screenLit : M.screenDim);
  put(W, 'plane', screenMat, x, 1.02, z - 0.205, 0.46, 0.28);
  put(W, 'box', M.darker, x, 0.83, z - 0.24, 0.10, 0.12, 0.05);   // stand
  put(W, 'box', M.metalDark, x, 0.78, z + 0.02, 0.40, 0.02, 0.14);
  // chair behind
  buildChair(W, x, z + 0.85, Math.PI);
  solid(W, x, z, 0.80, 0.45);
}

export function buildChair(W, x, z, ry = 0) {
  const M = W.M;
  put(W, 'cyl', M.dark, x, 0.46, z, 0.46, 0.09, 0.46, ry);
  put(W, 'box', M.dark, x - Math.sin(ry) * 0.21, 0.74, z - Math.cos(ry) * 0.21, 0.42, 0.50, 0.07, ry);
  put(W, 'cyl', M.metalDark, x, 0.24, z, 0.08, 0.42, 0.08);
  put(W, 'cyl', M.metalDark, x, 0.04, z, 0.40, 0.06, 0.40);
}

// ----------------------------------------------------------------- props

export function buildProp(W, key, x, z, opt = {}) {
  const M = W.M;
  switch (key) {
    case 'meeting': {      // big conference table + chairs
      put(W, 'box', M.wood, x, 0.76, z, 2.8, 0.10, 1.5);
      put(W, 'box', M.dark, x, 0.38, z, 1.6, 0.66, 0.5);
      for (const [ox, oz, ry] of [[-1.0, -1.15, 0], [0, -1.15, 0], [1.0, -1.15, 0],
                                  [-1.0, 1.15, Math.PI], [0, 1.15, Math.PI], [1.0, 1.15, Math.PI]])
        buildChair(W, x + ox, z + oz, ry);
      put(W, 'plane', M.screenLit, x, 0.82, z - 0.05, 0.42, 0.26, 1, 0, Math.PI / 2); // tablet on table
      solid(W, x, z, 1.5, 0.85);
      break;
    }
    case 'reception': {
      put(W, 'box', M.wood, x, 0.55, z, 2.4, 1.10, 0.8);
      put(W, 'box', M.metal, x, 1.13, z, 2.5, 0.06, 0.9);
      const sign = new BABYLON.MeshBuilder.CreatePlane('recep_sign', { width: 2.6, height: 0.7 }, W.scene);
      sign.material = signTexture(W, 'recep', 512, 128, (g, w, h) => {
        g.fillStyle = '#12224d'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c0242c'; g.fillRect(0, h - 14, w, 14);
        // a little baseball diamond as the logo
        g.save(); g.translate(64, h / 2 - 4); g.rotate(Math.PI / 4);
        g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.strokeRect(-26, -26, 52, 52); g.restore();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, h / 2 - 4, 9, 0, 7); g.fill();
        g.fillStyle = '#ffffff'; g.font = 'bold 54px Arial Black, Arial'; g.textAlign = 'left';
        g.fillText('CENTERFIELD', 118, h / 2 + 14);
      });
      sign.position.set(x, 2.1, z - 0.45);
      W.root.addChild(sign);
      twoSided(W, sign);
      solid(W, x, z, 1.3, 0.5);
      break;
    }
    case 'elevator': {
      put(W, 'box', M.metalDark, x, 1.4, z, 1.9, 2.8, 0.3);        // frame
      put(W, 'box', M.liftDoor || M.metal, x - 0.45, 1.15, z + 0.03, 0.82, 2.3, 0.08);
      put(W, 'box', M.liftDoor || M.metal, x + 0.45, 1.15, z + 0.03, 0.82, 2.3, 0.08);
      put(W, 'box', M.neonGold, x, 2.55, z + 0.06, 0.5, 0.16, 0.05); // floor indicator
      put(W, 'box', M.darker, x + 1.05, 1.2, z + 0.1, 0.25, 0.5, 0.08); // call panel
      solid(W, x, z, 1.05, 0.25);
      break;
    }
    case 'stairs': {
      // stairwell: steps climb up on 5F, descend down on 6F (you go down to 5)
      const up = opt.floor !== 6;
      if (up) {
        for (let i = 0; i < 8; i++)
          put(W, 'box', M.trim, x - 1.4 + i * 0.4, 0.10 + i * 0.16, z, 0.42, 0.14 + i * 0.30, 1.3);
      } else {
        // a stairwell sunk into the floor (see the hole cut in buildShell):
        // steps drop away toward +x and fade into the dark below
        const D = 2.2;                                     // well depth
        for (let i = 0; i < 8; i++) {
          const top = -0.17 * (i + 1);
          put(W, 'box', i < 4 ? M.trim : M.wallDark, x - 1.4 + i * 0.4, (top - D) / 2, z, 0.42, D + top, 1.3);
        }
        put(W, 'box', M.darker, x, -D - 0.05, z, 3.3, 0.1, 1.4);                 // bottom of the well
        put(W, 'box', M.wallDark, x, -D / 2, z - 0.7, 3.3, D, 0.06);            // well sides
        put(W, 'box', M.wallDark, x, -D / 2, z + 0.7, 3.3, D, 0.06);
        put(W, 'box', M.wallDark, x + 1.65, -D / 2, z, 0.06, D, 1.4);
        // guard rail along the open side, gap at the top step to walk in
        for (const px of [x - 0.6, x + 0.4, x + 1.4]) put(W, 'cyl', M.metal, px, 0.5, z + 0.72, 0.05, 1.0, 0.05);
        put(W, 'box', M.metal, x + 0.4, 1.0, z + 0.72, 2.1, 0.05, 0.05);
        // handrail that dives down with the steps
        const rail = BABYLON.MeshBuilder.CreateCylinder('downrail', { height: 3.6, diameter: 0.05 }, W.scene);
        rail.material = M.metal; rail.isPickable = false;
        rail.position.set(x, 0.05, z - 0.62);
        rail.rotation.z = Math.PI / 2 - Math.atan2(1.6, 3.2);
        W.root.addChild(rail);
      }
      put(W, 'box', M.wallDark, x - 1.8, 1.4, z, 0.35, 2.8, 1.5);   // side wall
      put(W, 'box', M.wallDark, x + 1.8, 1.4, z, 0.35, 2.8, 1.5);
      const sign = new BABYLON.MeshBuilder.CreatePlane('stair_sign', { width: 0.8, height: 0.5 }, W.scene);
      sign.material = signTexture(W, 'stair' + (opt.floor || ''), 128, 80, (g, w, h) => {
        g.fillStyle = '#22314a'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#9fc3ff'; g.font = 'bold 40px Courier New'; g.textAlign = 'center';
        g.fillText(up ? '▲ 6' : '▼ 5', w / 2, h / 2 + 14);
      });
      sign.position.set(x, 2.3, z + 0.8);
      W.root.addChild(sign);
      twoSided(W, sign);
      solid(W, x, z, 2.0, 0.75);
      break;
    }
    case 'computer': {      // puzzle terminal — animated loader screen
      put(W, 'box', M.deskTop, x, 0.74, z, 1.1, 0.06, 0.7);
      put(W, 'box', M.dark, x, 0.37, z, 1.06, 0.70, 0.6);
      put(W, 'box', M.crt, x, 1.05, z - 0.1, 0.58, 0.46, 0.42);     // beige CRT body
      put(W, 'plane', W.screensLive ? W.screensLive.spin : M.neonCyan, x, 1.05, z + 0.12, 0.46, 0.32);
      put(W, 'box', M.metalDark, x, 0.78, z + 0.18, 0.4, 0.02, 0.15);
      solid(W, x, z, 0.6, 0.4);
      break;
    }
    case 'whiteboard': {
      const board = new BABYLON.MeshBuilder.CreatePlane('board', { width: 1.8, height: 1.15 }, W.scene);
      board.material = signTexture(W, 'wb', 384, 240, (g, w, h) => {
        g.fillStyle = '#f2f4f6'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#7aa3d8'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(40, 70); g.lineTo(150, 110); g.lineTo(300, 60); g.stroke();
        g.strokeStyle = '#d87a7a'; g.strokeRect(90, 130, 150, 70);
        g.fillStyle = '#444'; g.font = 'bold 20px Courier New';
        g.fillText('SPRINT 47', 40, 34);
      });
      board.position.set(x, 1.45, z);
      board.rotation.y = opt.ry || 0;
      W.root.addChild(board);
      twoSided(W, board);
      put(W, 'cyl', M.metalDark, x - 0.7 * Math.cos(opt.ry || 0), 0.6, z + 0.7 * Math.sin(opt.ry || 0), 0.06, 1.2, 0.06);
      put(W, 'cyl', M.metalDark, x + 0.7 * Math.cos(opt.ry || 0), 0.6, z - 0.7 * Math.sin(opt.ry || 0), 0.06, 1.2, 0.06);
      break;
    }
    case 'fridge': {
      put(W, 'box', M.fridge, x, 0.95, z, 0.85, 1.9, 0.75);
      put(W, 'box', M.metalDark, x - 0.32, 1.45, z + 0.39, 0.06, 0.35, 0.05);
      put(W, 'box', M.neonBlue, x + 0.2, 1.2, z + 0.39, 0.30, 0.22, 0.04); // keypad glow
      put(W, 'box', M.neonRed, x - 0.1, 1.75, z + 0.39, 0.12, 0.12, 0.03); // magnet
      solid(W, x, z, 0.45, 0.4);
      break;
    }
    case 'kitchen': {
      put(W, 'box', M.counter || M.metal, x, 0.45, z, 1.6, 0.9, 0.7);  // laminate counter
      put(W, 'box', M.metalDark, x - 0.35, 0.93, z, 0.6, 0.06, 0.5);    // sink
      put(W, 'box', M.darker, x + 0.45, 0.93, z, 0.55, 0.05, 0.55);     // stove
      solid(W, x, z, 0.85, 0.4);
      break;
    }
    case 'snack': {
      put(W, 'box', M.pantry || M.wood, x, 0.85, z - 0.3, 1.1, 1.7, 0.3);  // stocked shelf
      put(W, 'cyl', M.wood, x, 0.71, z + 0.35, 0.55, 0.04, 0.55);          // small round table
      put(W, 'cyl', M.metalDark, x, 0.36, z + 0.35, 0.07, 0.66, 0.07);
      put(W, 'cyl', M.metalDark, x, 0.03, z + 0.35, 0.4, 0.05, 0.4);
      put(W, 'cyl', M.white, x, 0.82, z + 0.35, 0.13, 0.16, 0.13);         // mug
      solid(W, x, z, 0.6, 0.5);
      break;
    }
    case 'file': {
      put(W, 'box', M.metalDark, x, 0.36, z, 0.5, 0.72, 0.4);          // low filing pedestal
      put(W, 'box', M.metal, x, 0.74, z, 0.52, 0.04, 0.42);            // top
      for (let i = 0; i < 3; i++)
        put(W, 'box', M.paper, x, 0.79 + i * 0.06, z, 0.34, 0.05, 0.26, i * 0.25);
      solid(W, x, z, 0.28, 0.22);
      break;
    }
    case 'plant': {
      put(W, 'cyl', M.pot, x, 0.16, z, 0.34, 0.32, 0.34);
      put(W, 'sph', M.plant, x, 0.62, z, 0.5, 0.6, 0.5);
      put(W, 'sph', M.plantLite, x - 0.12, 0.78, z + 0.05, 0.3, 0.3, 0.3);
      put(W, 'sph', M.plantLite, x + 0.12, 0.72, z - 0.08, 0.24, 0.26, 0.24);
      solid(W, x, z, 0.22, 0.22);
      break;
    }
    case 'waterCooler': {
      put(W, 'box', M.white, x, 0.5, z, 0.36, 1.0, 0.36);
      put(W, 'cyl', M.glass, x, 1.25, z, 0.34, 0.5, 0.34);
      put(W, 'box', M.neonCyan, x, 0.75, z + 0.19, 0.16, 0.1, 0.02);
      solid(W, x, z, 0.24, 0.24);
      break;
    }
    case 'sofa': {
      put(W, 'box', M.sofa, x, 0.30, z, 1.8, 0.42, 0.85);
      put(W, 'box', M.sofa, x, 0.68, z - 0.35, 1.8, 0.75, 0.22);
      put(W, 'box', M.sofa, x - 0.85, 0.55, z, 0.22, 0.5, 0.85);
      put(W, 'box', M.sofa, x + 0.85, 0.55, z, 0.22, 0.5, 0.85);
      solid(W, x, z, 1.0, 0.5);
      break;
    }
    case 'phone': {         // phone booth
      put(W, 'box', M.metalDark, x, 1.4, z, 1.05, 2.8, 0.15);
      put(W, 'box', M.metalDark, x - 0.5, 1.4, z + 0.4, 0.12, 2.8, 0.9);
      put(W, 'box', M.metalDark, x + 0.5, 1.4, z + 0.4, 0.12, 2.8, 0.9);
      put(W, 'box', M.glass, x, 1.6, z + 0.75, 0.9, 1.5, 0.05);
      put(W, 'box', M.darker, x, 1.25, z + 0.12, 0.3, 0.3, 0.1);   // wall phone
      put(W, 'box', M.metal, x, 1.42, z + 0.2, 0.28, 0.07, 0.09);  // handset
      solid(W, x, z, 0.55, 0.5);
      break;
    }
    case 'switch': {        // desk lamp on a side table (the light switch of the dream)
      put(W, 'box', M.wood, x, 0.36, z, 0.5, 0.72, 0.4);
      put(W, 'box', M.metalDark, x, 0.74, z, 0.52, 0.04, 0.42);
      put(W, 'cyl', M.darker, x, 0.79, z, 0.16, 0.02, 0.16);
      put(W, 'box', M.metalDark, x, 0.95, z, 0.04, 0.34, 0.04);
      put(W, 'box', M.lamp, x + 0.06, 1.12, z, 0.2, 0.1, 0.14);
      solid(W, x, z, 0.28, 0.22);
      break;
    }
    case 'door': {          // open doorway: frame + swung panel
      put(W, 'box', M.wallDark, x - 0.55, 1.4, z, 0.12, 2.8, 0.24);
      put(W, 'box', M.wallDark, x + 0.55, 1.4, z, 0.12, 2.8, 0.24);
      put(W, 'box', M.wood, x - 0.35, 1.15, z - 0.45, 0.7, 2.3, 0.06, Math.PI / 3);
      break;
    }
    case 'locker': {
      put(W, 'box', M.metal, x, 0.9, z, 0.5, 1.8, 0.45);
      put(W, 'box', M.metalDark, x, 0.9, z + 0.24, 0.44, 1.7, 0.02);
      put(W, 'box', M.metalDark, x, 1.55, z + 0.26, 0.3, 0.05, 0.02);
      solid(W, x, z, 0.28, 0.26);
      break;
    }
    case 'treadmill': {
      put(W, 'box', M.darker, x, 0.12, z, 0.8, 0.12, 1.8);
      put(W, 'box', M.dark, x, 0.20, z, 0.66, 0.04, 1.6);          // belt
      put(W, 'box', M.metalDark, x, 0.7, z - 0.8, 0.7, 1.1, 0.08);
      put(W, 'box', M.neonGreen, x, 0.95, z - 0.78, 0.3, 0.16, 0.02);
      solid(W, x, z, 0.45, 0.95);
      break;
    }
    case 'bike': {
      put(W, 'cyl', M.darker, x, 0.25, z, 0.5, 0.06, 0.5);
      put(W, 'box', M.metalDark, x, 0.5, z, 0.1, 0.6, 0.1);
      put(W, 'box', M.dark, x, 0.82, z, 0.4, 0.08, 0.2);
      put(W, 'box', M.metalDark, x, 0.95, z - 0.35, 0.05, 0.45, 0.05);
      solid(W, x, z, 0.35, 0.55);
      break;
    }
    case 'weights': {
      put(W, 'cyl', M.metal, x, 0.35, z, 0.06, 0.9, 0.06, Math.PI / 2); // bar
      for (const s of [-1, 1]) {
        put(W, 'cyl', M.darker, x + s * 0.35, 0.35, z, 0.30, 0.09, 0.30, Math.PI / 2);
        put(W, 'cyl', M.darker, x + s * 0.47, 0.35, z, 0.22, 0.09, 0.22, Math.PI / 2);
      }
      break;
    }
    case 'pingpong': {
      put(W, 'box', M.tableGreen, x, 0.76, z, 2.4, 0.08, 1.35);
      put(W, 'box', M.dark, x, 0.4, z, 0.12, 0.7, 2.0);            // legs bar
      put(W, 'box', M.white, x, 0.94, z, 0.03, 0.28, 1.3);         // net
      const ball = put(W, 'sph', M.white, x - 0.7, 1.0, z - 0.3, 0.1);
      ball.unfreezeWorldMatrix();
      ball.metadata = { anim: 'pingball', t: 0, cx: x, cz: z };
      W.anims.push(ball);
      solid(W, x, z, 1.25, 0.7);
      break;
    }
    case 'arcade': {
      put(W, 'box', M.darker, x, 0.9, z, 0.75, 1.8, 0.7);
      put(W, 'plane', M.neonPurple, x, 1.42, z + 0.37, 0.55, 0.42);
      put(W, 'box', M.neonRed, x - 0.12, 1.05, z + 0.36, 0.08, 0.05, 0.05);
      put(W, 'box', M.neonGreen, x + 0.12, 1.05, z + 0.36, 0.08, 0.05, 0.05);
      solid(W, x, z, 0.42, 0.4);
      break;
    }
    default:
      break;
  }
}

/** Ceiling lamps grid + floor/ceiling slabs + walls. */
export function buildShell(W, map) {
  const M = W.M, scene = W.scene;
  // On 6F the stairs go DOWN, so the floor gets a real stairwell hole: the slab
  // is built from up to 4 pieces around it, with UVs remapped so the single
  // 40×30 carpet texture still lines up seamlessly.
  const st = W.fk === 'f6' && map.objects.find(o => o.key === 'stairs');
  const hole = st ? { x0: st.x + 0.5 - 1.625, x1: st.x + 0.5 + 1.625, z0: st.y + 0.5 - 0.65, z1: st.y + 0.5 + 0.65 } : null;
  W.floorHole = hole;
  const rects = hole
    ? [[0, hole.x0, 0, 30], [hole.x1, 40, 0, 30], [hole.x0, hole.x1, 0, hole.z0], [hole.x0, hole.x1, hole.z1, 30]]
    : [[0, 40, 0, 30]];
  rects.forEach(([x0, x1, z0, z1], i) => {
    if (x1 - x0 <= 0 || z1 - z0 <= 0) return;
    const f = BABYLON.MeshBuilder.CreateGround('floor' + i, { width: x1 - x0, height: z1 - z0 }, scene);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const pos = f.getVerticesData(BABYLON.VertexBuffer.PositionKind);
    const uv = [];
    for (let v = 0; v < pos.length; v += 3) uv.push((pos[v] + cx) / 40, (pos[v + 2] + cz) / 30);
    f.setVerticesData(BABYLON.VertexBuffer.UVKind, uv);
    f.position.set(cx, 0, cz);
    f.material = M.carpet;
    f.isPickable = false;
    W.root.addChild(f);
  });

  const ceil = BABYLON.MeshBuilder.CreateBox('ceil', { width: 40.2, height: 0.2, depth: 30.2 }, scene);
  ceil.position.set(20, 2.9, 15);
  ceil.material = M.ceiling;
  ceil.isPickable = false;
  W.root.addChild(ceil);

  for (let lx = 2.5; lx < 39; lx += 5)
    for (let lz = 2.5; lz < 29; lz += 6.5) {
      put(W, 'box', M.lamp, lx, 2.76, lz, 1.7, 0.05, 0.4);
      put(W, 'box', M.lampHalo, lx, 2.7, lz, 3.4, 0.18, 1.7);     // fake bloom halo
    }

  for (const w of map.walls) {
    const cx = w.x + w.w / 2, cz = w.y + w.h / 2;
    put(W, 'box', M.wallPaint, cx, 1.4, cz, w.w, 2.8, w.h);
    put(W, 'box', M.trim, cx, 2.72, cz, w.w + 0.04, 0.1, w.h + 0.04);   // crown line
    solid(W, cx, cz, w.w / 2, w.h / 2);
  }
}

export function buildLockedDoor(W, x, z, rot = false) {
  const M = W.M;
  // Doors in z-running walls are rotated 90° about the tile centre, so the
  // frame always lines up with the wall it is set in.
  const cx = x + 0.5, cz = z + 0.5;
  const P = (dx, y, dz, sx, sy, sz, mat) => rot
    ? put(W, 'box', mat, cx + dz, y, cz + dx, sz, sy, sx)
    : put(W, 'box', mat, cx + dx, y, cz + dz, sx, sy, sz);
  // frame: jambs + lintel, so a door on its own still reads as a doorway
  P(-0.45, 1.4, 0, 0.14, 2.8, 0.34, M.wallDark);
  P(0.45, 1.4, 0, 0.14, 2.8, 0.34, M.wallDark);
  P(0, 2.55, 0, 1.2, 0.5, 0.34, M.wallDark);
  P(0, 1.15, 0, 0.95, 2.3, 0.14, M.wood);
  P(0.35, 1.05, -0.08, 0.07, 0.07, 0.05, M.metal);   // knob
  const lock = P(0, 1.5, -0.08, 0.16, 0.2, 0.1, M.neonRed);
  lock.unfreezeWorldMatrix();
  lock.metadata = { anim: 'blink', t: Math.random() * 6 };
  W.anims.push(lock);
  if (rot) solid(W, cx, cz, 0.15, 0.5); else solid(W, cx, cz, 0.5, 0.15);
}

/**
 * A chair that is not instanced-and-frozen like the rest: it turns to face
 * you whenever you are not looking at it. The dream is watching.
 */
export function buildWatcherChair(W, x, z) {
  const M = W.M;
  const node = new BABYLON.TransformNode('watcher', W.scene);
  node.position.set(x, 0, z);
  W.root.addChild(node);
  const part = (geo, mat, px, py, pz, sx, sy, sz) => {
    const src = unitMesh(W, geo, mat);
    const i = src.createInstance('wch');
    i.position.set(px, py, pz); i.scaling.set(sx, sy, sz); i.isPickable = false;
    i.parent = node;
    return i;
  };
  part('cyl', M.dark, 0, 0.46, 0, 0.46, 0.09, 0.46);
  part('box', M.dark, 0, 0.74, -0.21, 0.42, 0.50, 0.07);
  part('cyl', M.metalDark, 0, 0.24, 0, 0.08, 0.42, 0.08);
  part('cyl', M.metalDark, 0, 0.04, 0, 0.40, 0.06, 0.40);
  return node;
}

/** Animate per-floor animated meshes (called each frame). */
export function tickAnims(W, dt) {
  for (const m of W.anims) {
    if (m.__screen) {                       // repaint living CRT content
      const sc = m.__screen;
      sc.t += dt; sc.time += dt;
      if (sc.t > 0.35) {
        sc.t = 0;
        const g = sc.tex.getContext();
        sc.paint(g, 512, 256, sc.time);
        sc.tex.update();
      }
      continue;
    }
    const md = m.metadata;
    if (!md) continue;
    md.t += dt;
    if (md.anim === 'pingball') {
      const t = md.t;
      m.position.x = md.cx + 1.05 * Math.sin(t * 1.7);
      m.position.z = md.cz + 0.55 * Math.sin(t * 1.1 + 1);
      m.position.y = 0.86 + Math.abs(Math.sin(t * 3.1)) * 0.30;
    } else if (md.anim === 'blink') {
      m.scaling.setAll(0.16 + Math.abs(Math.sin(md.t * 3)) * 0.05);
    }
  }
}
