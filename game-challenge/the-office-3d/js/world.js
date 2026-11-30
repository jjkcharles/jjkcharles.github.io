/**
 * Babylon world: engine/scene bootstrap, mood (fog, glow, lights) and the
 * floor builder that turns the 2D game's tile maps (data/content.js) into a
 * walkable 3D office. 1 tile = 1 m; interact centers are (x+0.5, z+0.5).
 */

import { PUZZLES, MAP5, MAP6 } from './data/content.js';
import { gameState } from './state.js';
import { settings } from './settings.js';
import { EXTRA, decorate, PROX, MOVE } from './data/story3d.js';
import { buildDecor } from './decor.js';
import {
  makeMaterials, buildProp, buildShell, buildDesk, buildLockedDoor, buildWatcherChair, solid, signTexture, put, twoSided,
} from './props.js';
import { makeSurfaceMats, makeScreenMats, buildNotice } from './textures.js';

const BABYLON = window.BABYLON;

// surfaces & screens are per-floor but identical across replays → build once
const surfaceCache = {}, screenCache = {};

export function createWorld(canvas) {
  const engine = new BABYLON.Engine(canvas, true, { stencil: true, doNotHandleContextLost: true });
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(0.04, 0.04, 0.08, 1);

  // dream atmosphere
  scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.017;
  scene.fogColor = new BABYLON.Color3(0.07, 0.08, 0.14);
  scene.imageProcessingConfiguration.contrast = 1.15;
  scene.imageProcessingConfiguration.exposure = 0.95;

  const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0.2, 1, 0.1), scene);
  hemi.intensity = 0.85;
  hemi.diffuse = new BABYLON.Color3(0.78, 0.82, 1.0);
  hemi.groundColor = new BABYLON.Color3(0.2, 0.2, 0.3);

  const cam = new BABYLON.FreeCamera('cam', new BABYLON.Vector3(20, 1.6, 15), scene);
  cam.minZ = 0.06;
  cam.fov = 1.22;
  cam.rotation.z = 0;

  // NB: deliberately NO GlowLayer — v9's per-material glow render targets stall
  // scene readiness under software GL with our many procedural sign materials.
  // The dreamy bloom is faked with additive halo planes (see props.buildShell).

  // cheap, always-on vignette: the edges of a dream are always darker
  const ip = scene.imageProcessingConfiguration;
  ip.vignetteEnabled = true;
  ip.vignetteWeight = 2.4;
  ip.vignetteStretch = 0.4;
  ip.vignetteColor = new BABYLON.Color4(0.02, 0.0, 0.06, 0);

  const M = makeMaterials(scene);
  const world = { engine, scene, cam, M, pipeline: null };
  world.applyQuality = () => applyQuality(world);
  applyQuality(world);
  return world;
}

/** Software GL (CI, VMs) can't afford full-screen post FX; real GPUs can. */
export function isSoftwareGL(engine) {
  try {
    const r = (engine.getGlInfo().renderer || '') + ' ' + (engine.getGlInfo().vendor || '');
    return /swiftshader|llvmpipe|software|basic render/i.test(r);
  } catch (e) { return false; }
}

/**
 * High quality = DefaultRenderingPipeline (bloom on screens/lamps, film grain,
 * a touch of chromatic aberration). It's a post-process chain, not the
 * per-material GlowLayer that used to stall readiness, so it is safe to
 * toggle at runtime from the pause menu.
 */
function applyQuality(world) {
  const { scene, cam, engine } = world;
  const high = settings.quality === 'high' || (settings.quality === 'auto' && !isSoftwareGL(engine));
  if (world.pipeline) { world.pipeline.dispose(); world.pipeline = null; }
  world.quality = high ? 'high' : 'low';
  if (!high) return;
  try {
    const pl = new BABYLON.DefaultRenderingPipeline('dream', true, scene, [cam]);
    pl.samples = 2;
    pl.bloomEnabled = true;
    pl.bloomThreshold = 0.55;
    pl.bloomWeight = 0.55;
    pl.bloomKernel = 48;
    pl.bloomScale = 0.5;
    pl.grainEnabled = true;
    pl.grain.intensity = 9;
    pl.grain.animated = true;
    pl.chromaticAberrationEnabled = true;
    pl.chromaticAberration.aberrationAmount = 14;
    pl.chromaticAberration.radialIntensity = 0.8;
    pl.imageProcessingEnabled = true;
    world.pipeline = pl;
  } catch (e) { world.pipeline = null; world.quality = 'low'; }
}

// per-floor mood lights (≤3 so StandardMaterial's 4-light budget holds with the hemi)
const LIGHTS = {
  f5: [
    { x: 11.5, z: 6.5, c: [0.75, 0.85, 1.0], i: 0.75, flicker: true },    // failing tube by Meeting Room A
    { x: 27.5, z: 18, c: [1.0, 0.85, 0.6], i: 0.7, flicker: false },      // warm pantry
    { x: 29.5, z: 4.2, c: [1.0, 0.15, 0.12], i: 0.7, flicker: 'pulse' },   // EXIT glow at the stairs
  ],
  f6: [
    { x: 32.5, z: 21, c: [0.75, 0.45, 1.0], i: 0.9, flicker: 'pulse' },   // arcade-purple gym
    { x: 18, z: 6.5, c: [0.75, 0.85, 1.0], i: 0.7, flicker: true },
    { x: 29.5, z: 4.2, c: [1.0, 0.15, 0.12], i: 0.7, flicker: 'pulse' },
  ],
};
const SOUNDS = {
  f5: [
    { kind: 'hum', x: 28.5, z: 16 }, { kind: 'gurgle', x: 31, z: 11.5 },
    { kind: 'lift', x: 24.5, z: 10.5 }, { kind: 'buzz', x: 11.5, z: 6.5 },
  ],
  f6: [
    { kind: 'hum', x: 28.5, z: 16 }, { kind: 'chip', x: 32.2, z: 24.5 },
    { kind: 'lift', x: 24.5, z: 10.5 }, { kind: 'buzz', x: 18, z: 6.5 },
  ],
};
const WATCHERS = { f5: [[25.5, 7], [8.6, 9.2]], f6: [[8, 9], [24, 6.5]] };

/**
 * Build a floor from a 2D map definition.
 * Returns a world context W with colliders, interactables and a dispose().
 */
export function buildFloor(world, map) {
  const { scene, M } = world;
  const root = new BABYLON.TransformNode('floorRoot', scene);
  const W = {
    scene, M, root, map,
    MS: {},                 // instancing masters
    colliders: [],          // axis-aligned blocks for the player controller
    anims: [],              // per-frame animated meshes
    markers: [],            // floating interact gems
    interactables: [],      // {x, z, ...map fields}
    label: 'Centerfield \u00B7 ' + map.label,
    floorName: map.label,
    subtitle: map.subtitle,
  };

  // ---- floor surfaces & living screens (cached, deterministic) ----------
  const floorNum = map === MAP6 ? 6 : 5;
  const fk = 'f' + floorNum;
  W.fk = fk;
  if (!surfaceCache[floorNum]) surfaceCache[floorNum] = makeSurfaceMats(scene, floorNum);
  const S = surfaceCache[floorNum];
  Object.assign(M, {
    wallPaint: S.wall, ceiling: S.ceiling, deskTop: S.deskTop, metal: S.metal,
    carpet: S.carpet, fridge: S.fridge, counter: S.counter,
    liftDoor: S.elevatorDoor, pantry: S.pantry,
  });
  if (!screenCache[floorNum]) {
    const anims = [];
    const sm = makeScreenMats(scene, anims);
    screenCache[floorNum] = { ...sm, anims };
  }
  W.screensPool = Object.values(screenCache[floorNum].mats);
  W.screensLive = screenCache[floorNum].live;
  W.anims.push(...screenCache[floorNum].anims);

  buildShell(W, map);
  // doors set in a z-running wall get rotated so their frame matches the wall
  const inZWall = (d) => map.walls.some(w => w.w === 1 && w.x === d.x && d.y >= w.y && d.y < w.y + w.h);
  map.lockedDoors.forEach(d => buildLockedDoor(W, d.x, d.y, inZWall(d)));

  // desk clusters (same airy pitch as the 2D plan)
  map.desks.forEach(cl => {
    const sx = cl.sx || 2.5, sy = cl.sy || 2.7;
    for (let r = 0; r < cl.r; r++)
      for (let c = 0; c < cl.c; c++)
        buildDesk(W, cl.x + c * sx + 0.5, cl.y + r * sy + 0.5);
  });

  // props (walls of solid furniture reuse the 2D footprint keys)
  const moved = (o) => {
    const mv = (MOVE[fk] || []).find(m => m.x === o.x && m.y === o.y);
    return mv ? { ...o, x: mv.to.x, y: mv.to.y } : o;
  };
  map.objects.map(moved).forEach(o => {
    const x = o.x + 0.5, z = o.y + 0.5;
    if (o.key === 'desk') { buildDesk(W, x, z); return; }
    buildProp(W, o.key, x, z, { floor: map === MAP6 ? 6 : 5 });
  });

  // room-name signs — the floor plan's labels, hovering above head height.
  // They billboard (turn to face you), so each one is nudged to the most open
  // spot nearby and sized so that, at any angle, it never swings into a wall.
  // The canvas matches the board's aspect, so text is never stretched.
  if (map.labels) {
    const blockers = map.walls.map(w => ({ x0: w.x, x1: w.x + w.w, z0: w.y, z1: w.y + w.h }))
      .concat(map.lockedDoors.map(d => ({ x0: d.x, x1: d.x + 1, z0: d.y, z1: d.y + 1 })));
    const clearance = (px, pz) => {
      let m = Infinity;
      for (const r of blockers) {
        const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1);
        m = Math.min(m, Math.hypot(dx, dz));
      }
      return m;
    };
    const SH = 0.42, PPM = 228;              // board height (m), canvas px per metre
    const measure = document.createElement('canvas').getContext('2d');
    const stairObj = map.objects.find(o => o.key === 'stairs');
    map.labels.forEach((lb, i) => {
      const ox = lb.x + 0.5, oz = lb.y + 0.5;
      // the stairwell carries its own ▲/▼ sign; a second board would collide with it
      if (stairObj && Math.hypot(lb.x - stairObj.x, lb.y - stairObj.y) < 1.6) return;
      let best = { x: ox, z: oz, score: -Infinity, c: 0 };
      for (let dz = -1.25; dz <= 1.25; dz += 0.25) for (let dx = -1.25; dx <= 1.25; dx += 0.25) {
        const c = clearance(ox + dx, oz + dz);
        if (c <= 0) continue;
        const score = Math.min(c, 1.3) - 0.35 * Math.hypot(dx, dz);
        if (score > best.score) best = { x: ox + dx, z: oz + dz, score, c };
      }
      measure.font = 'bold 40px Courier New';
      const want = (measure.measureText(lb.t).width + 44) / PPM;
      const width = Math.max(0.7, Math.min(want, 2.4, 2 * (best.c - 0.08)));
      const fontPx = Math.floor(40 * Math.min(1, (width * PPM - 30) / (want * PPM - 44)));
      const cw = Math.round(width * PPM), ch = Math.round(SH * PPM);
      const m = signTexture(W, 'label' + i + (map === MAP6 ? '6' : '5'), cw, ch, (g, w, h) => {
        g.fillStyle = 'rgba(10,14,26,0.82)';
        g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 18); g.fill();
        g.strokeStyle = 'rgba(143,184,255,0.45)'; g.lineWidth = 3; g.stroke();
        g.fillStyle = '#8fb8ff'; g.font = `bold ${fontPx}px Courier New`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(lb.t, w / 2, h / 2 + 2);
      });
      m.diffuseTexture.hasAlpha = true;
      m.useAlphaFromDiffuseTexture = true;
      const plane = BABYLON.MeshBuilder.CreatePlane('label' + i, { width, height: SH }, scene);
      plane.material = m;
      plane.position.set(best.x, 2.3, best.z);
      plane.isPickable = false;
      plane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_Y;
      root.addChild(plane);
      // stanchion so the sign is grounded, not a floating hologram
      put(W, 'cyl', W.M.metalDark, best.x, 1.04, best.z, 0.05, 2.08, 0.05);
      put(W, 'cyl', W.M.metalDark, best.x, 0.03, best.z, 0.34, 0.06, 0.34);
    });
  }

  // interactables + floating markers -------------------------------
  const addMarker = (ix, iz, matName, big = false) => {
    const gem = BABYLON.MeshBuilder.CreatePolyhedron('gem', { type: 1, size: big ? 0.16 : 0.11 }, scene);
    gem.material = W.M[matName];
    gem.position.set(ix, 1.55, iz);
    gem.isPickable = false;
    root.addChild(gem);
    W.markers.push(gem);
    return gem;
  };

  map.interactables.map(moved).concat(EXTRA[fk] || []).forEach(i => {
    const it = { ...i, x: i.x + 0.5, z: i.y + 0.5, gx: i.x, gz: i.y, key: fk + ':' + i.x + ',' + i.y };
    decorate(it, fk);
    if (i.puzzle) {
      it.marker = addMarker(it.x, it.z, gameState.pieces[i.puzzle] ? 'neonGreen' : 'neonBlue', true);
    } else if (i.reveals && !gameState.clueRead[it.key]) {
      it.marker = addMarker(it.x, it.z, 'neonGold');
      // pulsing ring like the 2D clue sparkles
      const ring = BABYLON.MeshBuilder.CreateTorus('ring', { diameter: 0.7, thickness: 0.035, tessellation: 24 }, scene);
      ring.material = W.M.neonBlue;
      ring.position.set(it.x, 0.05, it.z);
      ring.isPickable = false;
      root.addChild(ring);
      ring.metadata = { anim: 'ring', t: Math.random() * 3 };
      W.anims.push(ring);
      it.ring = ring;
    }
    W.interactables.push(it);

    // label-only notes get a readable pin-up board. Clues (reveals:*) always
    // get one — they ARE the paper the gem hovers over; plain flavor notes
    // only if no physical prop already stands there ('file' stacks don't
    // count as coverage: the board stands beside them as the readable layer).
    if (i.label && i.dialog && !i.puzzle) {
      const isClue = !!i.reveals;
      const near = map.objects.map(moved).filter(o => o.key !== 'file').concat(map.lockedDoors)
        .some(o => Math.hypot(o.x - i.x, o.y - i.y) < (isClue ? 0.35 : 1.4));
      if (!near) {
        buildNotice(W, it.x + 0.5, it.z, i.label, i.dialog, isClue ? '#ffd75e' : '#8fb8ff');
        solid(W, it.x + 0.5, it.z, 0.45, 0.12);
      }
    }
  });

  // transports derived from props (stairs / elevator / whiteboard)
  W.transports = [];
  const st = map.objects.find(o => o.key === 'stairs');
  if (st) W.transports.push({ x: st.x + 0.5, z: st.y + 1.5, gx: st.x, gz: st.y + 1, label: 'Stairs', transport: 'stairs' });
  const el = map.objects.find(o => o.key === 'elevator');
  if (el) W.transports.push({ x: el.x + 0.5, z: el.y + 1.5, gx: el.x, gz: el.y + 1, label: 'Elevator', transport: 'elevator' });
  if (map === MAP5) {
    const wb = map.objects.find(o => o.key === 'whiteboard');
    if (wb) W.transports.push({ x: wb.x + 0.5, z: wb.y + 1.4, gx: wb.x, gz: wb.y + 1, label: 'Magnetic Whiteboard', whiteboard: true });
  }
  W.interactables.push(...W.transports);

  // Centerfield baseball decor (+ its interactables)
  W.decorTick = buildDecor(W, map, fk);

  // gentle ring pulse animator
  const ringT = (dt) => {
    for (const m of W.anims) {
      if (m.metadata && m.metadata.anim === 'ring') {
        m.metadata.t += dt;
        const s = 1 + (m.metadata.t % 1.7) / 1.7;
        m.scaling.set(s, 1, s);
        m.material.alpha = Math.max(0, 1 - (m.metadata.t % 1.7) / 1.7) * 0.9;
        if (m.metadata.t > 1000) m.metadata.t = 0;
      }
    }
  };
  // ---- mood lights (flicker / pulse) -----------------------------------
  W.lights = (LIGHTS[fk] || []).map((L, idx) => {
    const pl = new BABYLON.PointLight('mood' + idx, new BABYLON.Vector3(L.x, 2.5, L.z), scene);
    pl.diffuse = new BABYLON.Color3(...L.c);
    pl.specular = new BABYLON.Color3(0.1, 0.1, 0.1);
    pl.intensity = L.i;
    pl.range = 8;
    pl.metadata = { base: L.i, mode: L.flicker, t: Math.random() * 10, off: 0 };
    return pl;
  });
  const lightT = (dt) => {
    for (const pl of W.lights) {
      const md = pl.metadata; md.t += dt;
      if (md.mode === true) {
        if (md.off > 0) { md.off -= dt; pl.intensity = md.base * 0.08; continue; }
        if (Math.random() < dt * 0.6) md.off = 0.05 + Math.random() * 0.18;   // tube stutters
        pl.intensity = md.base * (0.9 + Math.random() * 0.1);
      } else if (md.mode === 'pulse') {
        pl.intensity = md.base * (0.55 + 0.45 * Math.sin(md.t * 2.1) ** 2);
      }
    }
  };

  // ---- watcher chairs ---------------------------------------------------
  W.watchers = (WATCHERS[fk] || []).map(([x, z]) => ({ x, z, node: buildWatcherChair(W, x, z) }));

  W.sounds = SOUNDS[fk] || [];
  W.tickExtras = (dt) => { ringT(dt); lightT(dt); };

  W.dispose = () => {
    W.lights.forEach(l => l.dispose());
    root.dispose(false, false);
    Object.values(W.MS).forEach(m => m.dispose(false, false));
  };

  return W;
}

/** Reveal helper — mirrors the 2D BotW-style clue chain text. */
export function clueRevealText(it) {
  return `  \u2014 the voice will guide you toward ${PUZZLES[it.reveals].area}.`;
}

/** Proximity whisper lines (3D overrides where the puzzle changed). */
export const proxLines = (id) => PROX[id] || PUZZLES[id].prox;

export { MAP5, MAP6 };
