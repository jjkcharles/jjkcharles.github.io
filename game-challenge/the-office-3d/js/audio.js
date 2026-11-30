/**
 * Audio engine — procedural Web Audio (no files) + Web Speech narrator.
 *
 *  • A generated-impulse reverb bus makes the empty office sound big.
 *  • Positional emitters (fridge hum, buzzing fluorescents, gurgling water
 *    cooler, arcade chiptune, lift hum) are panned/attenuated every frame
 *    from the player's position and heading.
 *  • The dream score grows a layer with every fragment you carry.
 *  • Whisper sweeps pan toward where the voice lives (3D-exclusive).
 */

import { settings } from './settings.js';

const BASE_MASTER = 0.22;

export const Audio1 = {
  ctx: null,
  master: null,
  fx: null,          // SFX bus: dry + reverb send
  wet: null,
  ambienceNodes: [],
  ambienceTimers: [],
  emitters: [],
  mode: 'none',
  progress: 0,

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = c.createGain();
      this.master.gain.value = BASE_MASTER * settings.volume;
      this.master.connect(c.destination);
      // reverb: exponentially decaying stereo noise impulse
      const len = Math.floor(c.sampleRate * 2.6);
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      const conv = c.createConvolver(); conv.buffer = ir;
      this.wet = c.createGain(); this.wet.gain.value = 0.32;
      this.wet.connect(conv); conv.connect(this.master);
      this.fx = c.createGain(); this.fx.gain.value = 1;
      this.fx.connect(this.master); this.fx.connect(this.wet);
      this.voiceOn = settings.voice;
      this.ambience('dream');
    } catch (e) { /* audio unavailable */ }
  },

  setVolume(v) {
    if (this.master) this.master.gain.setTargetAtTime(BASE_MASTER * v, this.ctx.currentTime, 0.05);
  },

  // ---------------------------------------------------------- ambience / score

  ambience(mode) {
    if (!this.ctx) return;
    this.stopAmbience();
    this.mode = mode;
    const c = this.ctx;

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 2;
    const g = c.createGain(); g.gain.value = 0.35;
    lp.connect(g); g.connect(this.master);

    const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mode === 'boss' ? 116.5 : 110;
    const o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.value = mode === 'boss' ? 82.4 : 82;
    [o1, o2, o3].forEach(o => { o.connect(lp); o.start(); });

    const lfo = c.createOscillator(); lfo.frequency.value = mode === 'boss' ? 0.7 : 0.11;
    const lfoGain = c.createGain(); lfoGain.gain.value = 0.18;
    lfo.connect(lfoGain); lfoGain.connect(g.gain); lfo.start();
    this.ambienceNodes = [o1, o2, o3, lfo, g, lp];

    if (mode === 'boss') { this._pulse(); return; }
    if (mode !== 'dream') return;

    // ---- progress layers: the dream remembers every fragment you carry
    const n = this.progress;
    if (n >= 1) {                       // warm fifth pad
      const pad = c.createOscillator(); pad.type = 'sine'; pad.frequency.value = 164.8;
      const pg = c.createGain(); pg.gain.value = 0.05;
      const plfo = c.createOscillator(); plfo.frequency.value = 0.07;
      const plg = c.createGain(); plg.gain.value = 0.03;
      plfo.connect(plg); plg.connect(pg.gain);
      pad.connect(pg); pg.connect(this.master); pg.connect(this.wet);
      pad.start(); plfo.start();
      this.ambienceNodes.push(pad, plfo, pg);
    }
    if (n >= 2) {                       // sparse music-box notes (A minor pentatonic)
      const notes = [440, 523.3, 587.3, 659.3, 784, 880];
      const tick = () => {
        if (this.mode !== 'dream') return;
        const f = notes[Math.floor(Math.random() * notes.length)];
        this.tone(f, 1.6, 'sine', 0.045, true);
        if (Math.random() < 0.4) setTimeout(() => this.tone(f * 1.5, 1.2, 'sine', 0.025, true), 380);
      };
      this.ambienceTimers.push(setInterval(tick, 2600));
    }
    if (n >= 3) {                       // high shimmer
      const sh = c.createOscillator(); sh.type = 'sine'; sh.frequency.value = 1318.5;
      const vib = c.createOscillator(); vib.frequency.value = 5.2;
      const vg = c.createGain(); vg.gain.value = 6;
      vib.connect(vg); vg.connect(sh.frequency);
      const sg = c.createGain(); sg.gain.value = 0.008;
      sh.connect(sg); sg.connect(this.wet);
      sh.start(); vib.start();
      this.ambienceNodes.push(sh, vib, sg);
    }
    if (n >= 4) {                       // slow heartbeat: something is waiting
      this.ambienceTimers.push(setInterval(() => {
        if (this.mode !== 'dream') return;
        this.beep(46, 0.16, 'sine', 0.35);
        setTimeout(() => this.beep(40, 0.2, 'sine', 0.28), 190);
      }, 1900));
    }
  },

  setProgress(n) {
    this.progress = n;
    if (this.mode === 'dream') this.ambience('dream');
  },

  _pulse() {
    if (!this.ctx || this.mode !== 'boss') return;
    this.beep(38, 0.12, 'sine', 0.6);
    setTimeout(() => { if (this.ctx && this.mode === 'boss') this.beep(32, 0.15, 'sine', 0.5); }, 160);
    this._pulseTimer = setTimeout(() => this._pulse(), this._pulseMs || 1300);
  },

  stopAmbience() {
    clearTimeout(this._pulseTimer);
    this.ambienceTimers.forEach(clearInterval);
    this.ambienceTimers = [];
    this.ambienceNodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) {} });
    this.ambienceNodes = [];
    this.mode = 'none';
  },

  // ---------------------------------------------------------- positional emitters

  /** kind: hum | buzz | gurgle | chip | lift */
  addEmitter(kind, x, z) {
    if (!this.ctx) return;
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) { out.connect(pan); pan.connect(this.master); pan.connect(this.wet); }
    else { out.connect(this.master); }
    const e = { kind, x, z, out, pan, nodes: [], timers: [], base: 0.2, ref: 3 };
    const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); e.nodes.push(o); return o; };
    const filt = (type, f, q = 1) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

    if (kind === 'hum') {                     // fridge compressor
      const f = filt('lowpass', 190);
      osc('sawtooth', 58).connect(f); osc('sine', 117).connect(f);
      f.connect(out); e.base = 0.32; e.ref = 2.6;
    } else if (kind === 'buzz') {             // failing fluorescent tube
      const f = filt('bandpass', 1900, 3);
      osc('sawtooth', 120).connect(f);
      const trem = osc('sine', 0.4); const tg = c.createGain(); tg.gain.value = 0.5;
      const amp = c.createGain(); amp.gain.value = 0.6;
      trem.connect(tg); tg.connect(amp.gain);
      f.connect(amp); amp.connect(out); e.base = 0.07; e.ref = 2.2;
    } else if (kind === 'lift') {             // dead elevator, still breathing
      const f = filt('lowpass', 120);
      osc('sine', 41).connect(f); osc('triangle', 61.7).connect(f);
      f.connect(out); e.base = 0.3; e.ref = 2.5;
    } else if (kind === 'gurgle') {
      e.base = 0.5; e.ref = 2.5;
      e.timers.push(setInterval(() => {
        if (Math.random() < 0.55) return;
        for (let i = 0; i < 4; i++) setTimeout(() => this._blip(out, 300 + Math.random() * 500), i * (90 + Math.random() * 80));
      }, 3200));
    } else if (kind === 'chip') {             // 6F arcade attract-mode loop
      e.base = 0.16; e.ref = 3.2;
      const seq = [523, 659, 784, 1046, 784, 659, 587, 698, 880, 698, 587, 494];
      let i = 0;
      e.timers.push(setInterval(() => {
        const t = c.currentTime;
        const o = c.createOscillator(); o.type = 'square'; o.frequency.value = seq[i++ % seq.length];
        const g = c.createGain(); g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.14);
      }, 150));
    }
    this.emitters.push(e);
    return e;
  },

  _blip(dest, f) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.8, t + 0.09);
    const g = c.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.14);
  },

  clearEmitters() {
    for (const e of this.emitters) {
      e.timers.forEach(clearInterval);
      e.nodes.forEach(n => { try { n.stop(); } catch (er) {} });
      try { e.out.disconnect(); } catch (er) {}
    }
    this.emitters = [];
  },

  /** Per-frame: attenuate + pan every emitter relative to the listener. */
  updateListener(px, pz, yaw) {
    if (!this.ctx || !this.emitters.length) return;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const t = this.ctx.currentTime;
    for (const e of this.emitters) {
      const dx = e.x - px, dz = e.z - pz;
      const d = Math.hypot(dx, dz) || 0.01;
      const g = e.base / (1 + (d / e.ref) * (d / e.ref));
      e.out.gain.setTargetAtTime(g, t, 0.08);
      if (e.pan) {
        const cross = fx * (dz / d) - fz * (dx / d);   // + = left of view in XZ
        e.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, -cross * 0.9)), t, 0.08);
      }
    }
  },

  // ---------------------------------------------------------- narrator

  voiceOn: true,
  speak(text, opts = {}) {
    if (!this.voiceOn || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text).replace(/\n/g, ' ').replace(/\(hint \d\/3\)\s*/, ''));
      u.rate = opts.rate || 0.86; u.pitch = opts.pitch || 0.62; u.volume = Math.min(1, 0.4 + settings.volume * 0.6);
      const voices = window.speechSynthesis.getVoices();
      const pref = voices.find(v => /uk|gb|daniel|male/i.test(v.lang + ' ' + v.name))
        || voices.find(v => /^en/i.test(v.lang));
      if (pref) u.voice = pref;
      window.speechSynthesis.speak(u);
      this.noise(0.6, 2200, 0.05);            // a breath before the voice
    } catch (e) { /* not supported */ }
  },

  toggleVoice() {
    this.voiceOn = !this.voiceOn;
    settings.voice = this.voiceOn;
    if (!this.voiceOn && window.speechSynthesis) window.speechSynthesis.cancel();
    return this.voiceOn;
  },

  // ---------------------------------------------------------- primitives

  beep(freq, dur = 0.12, type = 'square', gain = 0.5) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.fx || this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },

  /** Soft-attack tone (music box / pads), optionally reverb-only. */
  tone(freq, dur, type = 'sine', gain = 0.1, wet = false) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(wet ? this.wet : this.fx);
    if (wet) g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },

  noise(dur = 0.1, filterFreq = 800, gain = 0.4, pan = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); p.connect(this.fx);
    } else {
      g.connect(this.fx || this.master);
    }
    src.start();
  },

  /**
   * Spatialized whisper: pans by the signed angle between the look direction
   * and the direction toward the puzzle area, so you physically turn to it.
   */
  whisperPanned(dir, fwd) {
    if (!this.ctx) return;
    const cross = fwd.x * dir.z - fwd.z * dir.x;
    const dot = fwd.x * dir.x + fwd.z * dir.z;
    // Babylon is left-handed: with forward (sin yaw, cos yaw), +cross means the
    // target is to the LEFT, so the pan is the negated cross product.
    const pan = Math.max(-1, Math.min(1, -cross));
    this.noise(0.5, 900, 0.16, pan);
    setTimeout(() => this.noise(0.4, 1400, 0.10, pan * 0.6), 260);
    if (dot < -0.2) this.beep(210, 0.25, 'sine', 0.10);
  },

  // Named sound effects
  interact() { this.beep(660, 0.07, 'square', 0.25); this.beep(880, 0.05, 'square', 0.15); },
  deny()     { this.beep(180, 0.12, 'sawtooth', 0.3); },
  pickup()   { this.beep(523, 0.09, 'square', 0.3); setTimeout(() => this.beep(784, 0.12, 'square', 0.3), 90); },
  step()     { this.noise(0.05, 350, 0.12); },
  creak()    { this.beep(95 + Math.random() * 30, 0.35, 'sawtooth', 0.06); this.noise(0.3, 500, 0.06); },
  hit()      { this.noise(0.18, 900, 0.5); this.beep(120, 0.15, 'square', 0.4); },
  hurt()     { this.beep(98, 0.25, 'sawtooth', 0.4); },
  success()  { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.14, 'square', 0.3), i * 110)); },
  errorBuzz(){ this.beep(140, 0.3, 'sawtooth', 0.35); },
  glitch()   { for (let i = 0; i < 5; i++) setTimeout(() => this.beep(200 + Math.random() * 1400, 0.05, 'sawtooth', 0.2), i * 35); },
  bossRoar() { this.beep(60, 0.7, 'sawtooth', 0.5); this.noise(0.7, 300, 0.5); },
  assemble() { [220, 330, 440, 550, 660].forEach((f, i) => setTimeout(() => this.beep(f, 0.2, 'triangle', 0.3), i * 140)); },
  whoosh()   { this.noise(0.25, 2600, 0.12); },
};
