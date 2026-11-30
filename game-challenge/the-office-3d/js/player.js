/**
 * First-person controller: pointer-lock mouse look, WASD relative to yaw,
 * sprint, head-bob, footsteps, and circle-vs-AABB collision resolved per axis
 * (the same trick the 2D game used, lifted into 3D).
 */

import { Audio1 } from './audio.js';
import { showDialogue, releasePointer } from './ui.js';
import { settings } from './settings.js';

const BABYLON = window.BABYLON;

const EYE = 1.62;
const RADIUS = 0.32;
const WALK = 3.0;
const RUN = 4.6;
const LOOK = 0.0022;

export class Player {
  constructor(camera, canvas) {
    this.cam = camera;
    this.canvas = canvas;
    this.colliders = [];
    this.x = 20; this.z = 15; this.yaw = 0; this.pitch = 0;
    this.bobT = 0; this.stepAcc = 0;
    this.enabled = false;
    this.keys = {};
    this.sprintGate = null;   // (dt, resting?) => may sprint this frame

    document.addEventListener('keydown', (e) => { this.keys[e.key.toLowerCase()] = true; });
    document.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });

    // Look controls, three tiers:
    //  1. click → request pointer lock (proper FPS feel where supported)
    //  2. if the lock is granted but delivers NO movement deltas (embedded
    //     webviews do this: cursor captured, movementX always 0) we detect
    //     the stale lock, exit it and stop ever requesting it again
    //  3. click-drag look — silent fallback for lock-poor environments
    this.locked = false;
    this.dragging = false;
    this.dragX = 0; this.dragY = 0;
    this.stallCount = 0;
    this.lockErrors = 0;
    this.lookHintShown = false;

    canvas.addEventListener('click', () => {
      if (!this.enabled || document.pointerLockElement === canvas) return;
      try {
        const p = canvas.requestPointerLock?.();
        if (p && p.catch) p.catch(() => this.noteLockFail());   // promise-style denial
      } catch (e) { this.noteLockFail(); }
    });
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) { this.dragging = false; this.stallCount = 0; this.lockErrors = 0; }
      else if (wasLocked && this.stallCount >= 4) {
        // locked-but-dead environment (deltas never arrive): released; the
        // user can click again to retry the lock, or just keep dragging.
        if (!this.lookHintShown) {
          this.lookHintShown = true;
          showDialogue('SYSTEM', 'Mouse lock flaky here — hold left button and drag to look, or click to retry.', 4000);
        }
      }
    });
    document.addEventListener('pointerlockerror', () => this.noteLockFail());

    // pointer events: Babylon cancels pointerdown, which suppresses the legacy
    // mousedown/mousemove/mouseup during a drag — so listen to pointer events
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.enabled || this.locked) return;
      this.dragging = true;
      this.dragX = e.clientX; this.dragY = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });

    window.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        if (e.movementX || e.movementY) {
          this.stallCount = 0;
          this.look(e.movementX, e.movementY);
        } else {
          this.stallCount++;
          if (this.stallCount >= 6) {
            // fake lock: cursor captured, deltas dead. Heal immediately and
            // do NOT depend on a pointerlockchange event that may never come.
            this.locked = false;
            if (!this.lookHintShown) {
              this.lookHintShown = true;
              showDialogue('SYSTEM', 'Mouse lock flaky here — hold left button and drag to look, or click to retry.', 4000);
            }
            try { releasePointer(); } catch (err) {}
          }
        }
        return;
      }
      if (this.dragging && document.pointerLockElement !== this.canvas) {
        const dx = e.clientX - this.dragX, dy = e.clientY - this.dragY;
        this.dragX = e.clientX; this.dragY = e.clientY;
        this.look(dx, dy);
      }
    });
  }

  /** Shared denial handler: hint once, never give up on future clicks. */
  noteLockFail() {
    this.locked = false;
    // A denial fires twice (promise rejection + pointerlockerror). Count it
    // once — Chrome also blocks quick re-locks right after ESC.
    const now = Date.now();
    if (now - (this._failStamp || 0) < 750) return;
    this._failStamp = now;
    this.lockErrors++;
    if (!this.lookHintShown && this.lockErrors >= 2) {
      this.lookHintShown = true;
      showDialogue('SYSTEM', 'Click once to lock the mouse for looking · drag also turns · Esc releases.', 4000);
    }
  }

  look(dx, dy) {
    const k = LOOK * settings.sensitivity;
    this.yaw += dx * k;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * k * (settings.invertY ? -1 : 1)));
  }

  clearKeys() { this.keys = {}; }

  setColliders(list) { this.colliders = list; }

  spawnAt(x, z, yaw = 0) {
    this.x = x; this.z = z; this.yaw = yaw; this.pitch = 0;
    this.cam.position.set(x, EYE, z);
  }

  forward() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }

  /** Direction from the player toward a world point, XZ-normalized. */
  dirTo(x, z) {
    const dx = x - this.x, dz = z - this.z;
    const l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }

  update(dt) {
    if (!this.enabled) return;

    const k = this.keys;
    let mx = 0, mz = 0;
    if (k['w'] || k['arrowup']) mz += 1;
    if (k['s'] || k['arrowdown']) mz -= 1;
    if (k['a'] || k['arrowleft']) mx -= 1;
    if (k['d'] || k['arrowright']) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }

    // optional stamina gate (the Server Floor uses it; the office doesn't)
    const sprinting = !!k['shift'] && len > 0 && (this.sprintGate ? this.sprintGate(dt) : true);
    if (this.sprintGate && !sprinting) this.sprintGate(dt, true);
    const speed = (sprinting ? RUN : WALK);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const vx = (s * mz + c * mx) * speed;
    const vz = (c * mz - s * mx) * speed;

    // axis-separated circle-vs-AABB resolution. If we somehow start inside a
    // box (door step, respawn), allow free movement until out — no lock-in.
    const stuck = this._hits(this.x, this.z);
    let nx = this.x + vx * dt;
    if (stuck || !this._hits(nx, this.z)) this.x = nx;
    let nz = this.z + vz * dt;
    if (stuck || !this._hits(this.x, nz)) this.z = nz;
    this.x = Math.max(RADIUS + 0.6, Math.min(39.4 - RADIUS, this.x));
    this.z = Math.max(RADIUS + 0.6, Math.min(29.4 - RADIUS, this.z));

    // head-bob + footsteps
    const moving = len > 0;
    this.bobT = moving ? this.bobT + dt * (sprinting ? 11 : 8) : this.bobT * 0.9;
    const bob = moving ? Math.sin(this.bobT) * 0.035 : 0;
    this.cam.position.set(this.x, EYE + bob, this.z);
    this.cam.rotation.set(this.pitch, this.yaw, 0);
    if (moving) {
      this.stepAcc += dt;
      const period = sprinting ? 0.34 : 0.48;
      if (this.stepAcc > period) { this.stepAcc = 0; Audio1.step(); }
    }
  }

  _hits(px, pz) {
    for (const b of this.colliders) {
      if (px + RADIUS > b.minX && px - RADIUS < b.maxX &&
          pz + RADIUS > b.minZ && pz - RADIUS < b.maxZ) return true;
    }
    return false;
  }

  /** True when the player is looking toward (x,z) within `cos` threshold. */
  facing(x, z, cos = 0.2) {
    const f = this.forward(), d = this.dirTo(x, z);
    return f.x * d.x + f.z * d.z > cos;
  }
}
