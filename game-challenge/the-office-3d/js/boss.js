/**
 * The AI Token Monster — word-attack battle. Core rules come from the 2D game
 * (15-letter pool, timed rounds, letter theft, streak heal, meaning-based
 * damage); the 3D edition adds three phases, a penalty for repeating words
 * (it learns them), the monster autocompleting your words in phase 3, and
 * your letters physically flying into it. The monster is a procedural idol of stolen office
 * gear: CRT head, keyboard jaw, chair-back wings, cable tendrils, eaten glyphs.
 */

import { WORD_SET, wordDamage } from './data/words.js';
import { Audio1 } from './audio.js';
import { overlay, showDialogue, clearDialogue, flashScreen, glitchScreen } from './ui.js';

const BABYLON = window.BABYLON;

const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export function startBoss(scene, cam) {
  return new Promise((resolve) => {
    const root = new BABYLON.TransformNode('bossRoot', scene);
    let active = false, done = false;
    let bossHP = 100, playerHP = 100, streak = 0, phase = 1;
    const learned = {};                 // word -> times used (it learns them)
    const letterTex = {};               // letter -> material (projectiles)
    const shots = [];                   // flying letters
    let hitFlash = 0;
    let timerId = null, stealId = null, roundGap = null;
    let pool = [], used = new Set(), usedSeq = [], slots = [], formed = '';
    let timeLeft = 15;
    let shake = 0;

    // ---------- arena: a dark dream-platform around the monster ----------
    const floorM = new BABYLON.StandardMaterial('bossFloor', scene);
    floorM.diffuseColor = new BABYLON.Color3(0.09, 0.04, 0.16);
    floorM.specularColor = new BABYLON.Color3(0.02, 0, 0.04);
    const gt = new BABYLON.DynamicTexture('bossGrid', { width: 512, height: 512 }, scene, true);
    {
      const g = gt.getContext();
      g.fillStyle = '#180a28'; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = '#2a1a3a'; g.lineWidth = 2;
      for (let i = 0; i <= 16; i++) {
        g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 512); g.stroke();
        g.beginPath(); g.moveTo(0, i * 32); g.lineTo(512, i * 32); g.stroke();
      }
      gt.update();
    }
    floorM.diffuseTexture = gt;
    const arena = BABYLON.MeshBuilder.CreateGround('bossArena', { width: 26, height: 20 }, scene);
    arena.material = floorM;
    arena.isPickable = false;
    root.addChild(arena);

    const mat = (n, d, e) => {
      const m = new BABYLON.StandardMaterial(n, scene);
      m.diffuseColor = new BABYLON.Color3(...d);
      m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.08);
      if (e) m.emissiveColor = new BABYLON.Color3(...e);
      return m;
    };
    const body = mat('bBody', [0.14, 0.10, 0.19]);
    body.emissiveColor = new BABYLON.Color3(0, 0, 0);
    const crt = mat('bCrt', [0.78, 0.75, 0.66]);
    const dark = mat('bDark', [0.10, 0.10, 0.13]);
    const redE = mat('bRed', [0.5, 0.02, 0.1], [1, 0.13, 0.33]);
    const blueE = mat('bBlue', [0.1, 0.2, 0.5], [0.29, 0.62, 1]);
    const white = mat('bWhite', [0.9, 0.9, 0.9]);

    const B = new BABYLON.TransformNode('boss', scene);
    B.position.set(0, 1.9, 0);
    root.addChild(B);
    const box = (w, h, d, m, x, y, z, ry = 0, rx = 0, parent = B) => {
      const b = BABYLON.MeshBuilder.CreateBox('bp', { width: w, height: h, depth: d }, scene);
      b.material = m; b.position.set(x, y, z); b.rotation.set(rx, ry, 0);
      b.isPickable = false; parent.addChild(b); return b;
    };

    // body: crumpled server/briefcase
    box(1.5, 1.4, 0.9, body, 0, 0, 0);
    box(1.1, 0.16, 0.06, dark, 0, 0.25, -0.48);
    box(1.1, 0.16, 0.06, dark, 0, -0.2, -0.48);
    // head: beige office CRT
    box(1.9, 1.35, 1.1, crt, 0, 1.32, 0);
    box(1.45, 0.95, 0.06, dark, 0, 1.32, -0.57);
    const eyeL = box(0.26, 0.26, 0.05, redE, -0.38, 1.36, -0.61);
    const eyeR = box(0.26, 0.26, 0.05, redE, 0.38, 1.36, -0.61);
    // keyboard-teeth jaw
    box(1.3, 0.2, 0.12, white, 0, 0.72, -0.4);
    for (let i = 0; i < 8; i++) box(0.11, 0.2, 0.13, dark, -0.56 + i * 0.16, 0.72, -0.44);
    // chair-back wings
    box(0.12, 1.5, 0.7, dark, -1.15, 0.7, 0.2, 0.5);
    box(0.12, 1.5, 0.7, dark, 1.15, 0.7, 0.2, -0.5);
    // cable tendrils (segmented chains that sway)
    const tendrils = [];
    for (const side of [-1, 1]) {
      const chain = new BABYLON.TransformNode('t', scene);
      chain.position.set(side * 0.7, -0.5, 0.1);
      root.addChild(chain);
      for (let i = 0; i < 5; i++) {
        box(0.12, 0.5, 0.12, i % 2 ? blueE : dark, side * (0.1 + i * 0.12), -0.25 - i * 0.44, 0.1, 0, side * 0.16, chain);
      }
      tendrils.push(chain);
    }
    // stolen tokens + eaten glyphs
    box(0.3, 0.14, 0.04, blueE, -0.35, -0.3, -0.5);
    box(0.24, 0.14, 0.04, blueE, 0.4, -0.5, -0.5);
    const glyphMat = mat('bGlyph', [0.6, 0.3, 0.9], [0.79, 0.63, 1]);
    const glyphs = [];
    ['$', '#', 'λ', '01', '()', '</>'].forEach((ch, i) => {
      const dt = new BABYLON.DynamicTexture('glyph' + i, { width: 128, height: 128 }, scene, true);
      const g = dt.getContext();
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = '#c9a0ff'; g.font = 'bold 84px Courier New'; g.textAlign = 'center';
      g.fillText(ch, 64, 96);
      dt.update();
      const m = new BABYLON.StandardMaterial('glyphm' + i, scene);
      m.diffuseTexture = dt; m.emissiveColor = new BABYLON.Color3(0.8, 0.6, 1);
      m.opacityTexture = dt; m.specularColor = new BABYLON.Color3(0, 0, 0);
      const p = BABYLON.MeshBuilder.CreatePlane('g' + i, { size: 0.6 }, scene);
      p.material = m; p.isPickable = false;
      const a = (i / 6) * Math.PI * 2;
      p.position.set(Math.cos(a) * 2.2, 0.8 + (i % 3) * 0.9, Math.sin(a) * 1.4 - 0.6);
      root.addChild(p);
      glyphs.push({ p, a });
    });
    // aura
    const aura = BABYLON.MeshBuilder.CreateSphere('aura', { diameter: 6.4, segments: 12 }, scene);
    aura.material = mat('bAura', [0.1, 0.02, 0.16], [0.35, 0.12, 0.5]);
    aura.material.alpha = 0.12;
    aura.isPickable = false;
    root.addChild(aura);

    // ---------- camera pose (dream void; no pointer lock) ----------
    const camStart = { x: 0, y: 2.1, z: -7.2 };
    cam.position.set(camStart.x, camStart.y, camStart.z);
    let lookX = 0, lookY = 0;
    const onMouse = (e) => {
      lookX = (e.clientX / innerWidth - 0.5) * 0.5;
      lookY = (e.clientY / innerHeight - 0.5) * 0.35;
    };
    window.addEventListener('mousemove', onMouse);

    // ---------- letter projectiles ----------
    function letterMat(ch) {
      if (letterTex[ch]) return letterTex[ch];
      const dt = new BABYLON.DynamicTexture('lt' + ch, { width: 128, height: 128 }, scene, true);
      const g = dt.getContext();
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = '#bfe6ff'; g.font = 'bold 100px Courier New'; g.textAlign = 'center';
      g.fillText(ch.toUpperCase(), 64, 98);
      dt.update(); dt.hasAlpha = true;
      const m = new BABYLON.StandardMaterial('ltm' + ch, scene);
      m.diffuseTexture = dt; m.opacityTexture = dt; m.disableLighting = true;
      m.emissiveColor = new BABYLON.Color3(0.6, 0.85, 1);
      m.backFaceCulling = false;
      return (letterTex[ch] = m);
    }
    function fire(word, onImpact) {
      const n = word.length;
      [...word].forEach((ch, i) => {
        const p = BABYLON.MeshBuilder.CreatePlane('shot', { size: 0.42 }, scene);
        p.material = letterMat(ch);
        p.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
        p.isPickable = false;
        const sx = (i - (n - 1) / 2) * 0.36;
        const from = new BABYLON.Vector3(cam.position.x + sx, cam.position.y - 0.55, cam.position.z + 1.2);
        p.position.copyFrom(from);
        root.addChild(p);
        shots.push({ p, from, t: -i * 0.06, dur: 0.42, arc: 0.6 + Math.random() * 0.5, last: i === n - 1, onImpact });
      });
      Audio1.whoosh();
    }

    let rafId = null, lastF = performance.now();
    const frame = () => {
      rafId = requestAnimationFrame(frame);
      const t = performance.now() / 1000;
      const jitter = phase === 3 ? (Math.random() - 0.5) * 0.06 : 0;
      B.position.y = 1.9 + Math.sin(t * (phase === 3 ? 2.2 : 1.1)) * 0.14;
      B.rotation.y = Math.sin(t * 0.35) * 0.14 + jitter;
      eyeL.scaling.setAll(1 + Math.sin(t * 7) * 0.15);
      eyeR.scaling.setAll(1 + Math.sin(t * 7) * 0.15);
      tendrils.forEach((c, i) => { c.rotation.x = Math.sin(t * (1.6 + phase * 0.6) + i * 2) * (0.2 + phase * 0.08); });
      glyphs.forEach((g, i) => {
        g.p.rotation.y = t * 0.6 * phase + g.a;
        g.p.position.y = 0.8 + (i % 3) * 0.9 + Math.sin(t * 0.9 + i) * 0.2;
      });
      aura.scaling.setAll(1 + 0.04 * Math.sin(t * 2 * phase) + (phase - 1) * 0.12);
      // hit flash decays
      if (hitFlash > 0) {
        hitFlash = Math.max(0, hitFlash - 0.06);
        body.emissiveColor.set(0.9 * hitFlash, 0.15 * hitFlash, 0.3 * hitFlash);
        crt.emissiveColor = new BABYLON.Color3(0.6 * hitFlash, 0.1 * hitFlash, 0.15 * hitFlash);
      }
      // projectiles
      const nowF = performance.now();
      const dt = Math.min(0.1, (nowF - lastF) / 1000);   // real time, so slow GPUs don't slow the letters
      lastF = nowF;
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.t += dt;
        if (s.t < 0) continue;
        const u = Math.min(1, s.t / s.dur);
        const to = new BABYLON.Vector3(B.position.x, B.position.y + 1.1, B.position.z - 0.5);
        const pos = BABYLON.Vector3.Lerp(s.from, to, u * u);
        pos.y += Math.sin(u * Math.PI) * s.arc;
        s.p.position.copyFrom(pos);
        s.p.scaling.setAll(1 - u * 0.5);
        if (u >= 1) {
          s.p.dispose();
          shots.splice(i, 1);
          Audio1.beep(900 - Math.random() * 300, 0.04, 'square', 0.15);
          if (s.last && s.onImpact) s.onImpact();
        }
      }
      if (done) return;
      cam.rotation.x = 0.05 + lookY + (shake > 0 ? Math.sin(t * 60) * 0.012 * shake : 0);
      cam.rotation.y = 0 + lookX + (shake > 0 ? Math.sin(t * 47) * 0.02 * shake : 0);
      if (shake > 0) shake -= 0.05;
    };
    frame();

    // ---------- fight UI (DOM) ----------
    const bh = document.createElement('div');
    bh.id = 'boss-health'; bh.classList.add('visible');
    bh.innerHTML = '<div class="label">AI TOKEN MONSTER <span id="boss-phase"></span></div><div class="bar-bg"><div class="bar-fill" id="boss-hp" style="width:100%"></div><div class="bar-tick" style="left:33%"></div><div class="bar-tick" style="left:66%"></div></div>';
    const ph = document.createElement('div');
    ph.id = 'player-health'; ph.classList.add('visible');
    ph.innerHTML = '<div class="label">YOU</div><div class="bar-bg"><div class="bar-fill" id="player-hp" style="width:100%;background:#4a9eff;"></div></div><div class="streak" id="streak-label"></div>';
    const ui = document.createElement('div');
    ui.id = 'boss-ui'; ui.classList.add('visible');
    ui.innerHTML = `
      <div id="boss-timer"><div class="bar" id="timer-bar" style="width:100%"></div></div>
      <div id="boss-formed-word">—</div>
      <div id="boss-word-input"></div>
      <div class="boss-help">Type letters · Enter = attack · Backspace = undo · repeated words are weaker · your OWN words hit hardest</div>`;
    [bh, ph, ui].forEach(el => overlay().appendChild(el));

    const setWord = (txt, color = '#fff') => {
      const d = document.getElementById('boss-formed-word');
      if (d) { d.textContent = txt; d.style.color = color; }
    };
    const popDamage = (txt, color) => {
      const el = document.createElement('div');
      el.className = 'dmg-pop'; el.textContent = txt; el.style.color = color;
      overlay().appendChild(el);
      setTimeout(() => el.remove(), 1200);
    };

    function genPool() {
      const vowels = 'aeiou';
      const consonants = 'stcnrldmwbgopyfhk';
      const p = [vowels[randInt(0, 4)], vowels[randInt(0, 4)], vowels[randInt(0, 4)]];
      for (let i = 0; i < 8; i++) p.push(consonants[randInt(0, consonants.length - 1)]);
      for (let i = 0; i < 4; i++) p.push((vowels + consonants)[randInt(0, vowels.length + consonants.length - 1)]);
      return p;
    }

    function renderPool() {
      const c = document.getElementById('boss-word-input');
      if (!c) return;
      c.innerHTML = '';
      slots = pool.map((letter) => {
        const s = document.createElement('div');
        s.className = 'letter-slot';
        s.textContent = letter.toUpperCase();
        s.onclick = () => tryPick(letter);
        c.appendChild(s);
        return s;
      });
    }

    function useSlot(i, byAI = false) {
      used.add(i); usedSeq.push(i); formed += pool[i];
      const s = slots[i];
      if (s) {
        s.classList.add('used', 'pressed');
        if (byAI) s.classList.add('ai');
        setTimeout(() => s && s.classList.remove('pressed'), 220);
      }
      Audio1.beep(byAI ? 220 : 500 + formed.length * 40, 0.05, byAI ? 'sawtooth' : 'square', 0.25);
      setWord(formed.toUpperCase(), byAI ? '#c9a0ff' : '#fff');
    }

    function tryPick(letter) {
      if (!active) return;
      for (let i = 0; i < pool.length; i++) {
        if (pool[i] === letter && !used.has(i)) { useSlot(i); return; }
      }
      Audio1.deny();
    }

    function undo() {
      if (!formed || !usedSeq.length) return;
      const last = usedSeq.pop();
      used.delete(last);
      formed = formed.slice(0, -1);
      if (slots[last]) slots[last].classList.remove('used', 'ai');
      Audio1.beep(300, 0.05, 'square', 0.2);
      setWord(formed.toUpperCase() || '—');
    }

    function setPhase(p) {
      if (p <= phase) return;
      phase = p;
      const lbl = document.getElementById('boss-phase');
      if (lbl) lbl.textContent = p === 2 ? '· LEARNING' : '· AUTOCOMPLETE';
      Audio1.bossRoar();
      Audio1._pulseMs = p === 2 ? 950 : 650;
      flashScreen(400, 'rgba(90,0,60,0.6)');
      shake = 2.5;
      if (p === 2) {
        redE.emissiveColor = new BABYLON.Color3(0.8, 0.2, 1);
        aura.material.emissiveColor = new BABYLON.Color3(0.5, 0.1, 0.6);
        showDialogue('AI TOKEN MONSTER', 'I AM LEARNING YOUR WORDS. SAY ONE TWICE AND IT IS MINE.', 4200, { interrupt: true });
      } else {
        redE.emissiveColor = new BABYLON.Color3(1, 0.05, 0.1);
        aura.material.emissiveColor = new BABYLON.Color3(0.7, 0.05, 0.12);
        aura.material.alpha = 0.13;
        showDialogue('AI TOKEN MONSTER', 'LET ME FINISH THAT FOR YOU. LET ME FINISH EVERYTHING FOR YOU.', 4200, { interrupt: true });
      }
    }

    function attack() {
      if (!active) return;
      const word = formed.toLowerCase();
      if (word.length < 3) { Audio1.deny(); return; }
      if (!WORD_SET.has(word)) {
        Audio1.errorBuzz();
        setWord(`${word.toUpperCase()} — the monster shrugs off nonsense`, '#ff8866');
        formed = ''; used = new Set([...used].filter(i => slots[i] && slots[i].classList.contains('stolen'))); usedSeq = [];
        slots.forEach(s => { if (!s.classList.contains('stolen')) s.classList.remove('used', 'ai'); });
        return;
      }
      let dmg = wordDamage(word);
      const own = OWN_WORDS.has(word);
      if (own) dmg = Math.round(dmg * 1.6);
      const reps = learned[word] || 0;
      learned[word] = reps + 1;
      if (reps) dmg = Math.max(2, Math.round(dmg / (2 ** reps)));
      streak++;
      let healed = 0;
      if (streak >= 2 && playerHP < 100) { healed = 20; playerHP = Math.min(100, playerHP + 20); }
      const note = own ? ' — YOUR OWN WORDS' : reps ? ' — it learned that one' : '';
      setWord(`${word.toUpperCase()} → ${dmg} DMG${note}${healed ? ` (+${healed}% HP)` : ''}`, own ? '#ffd84a' : reps ? '#c9a0ff' : '#4aff4a');
      const sl = document.getElementById('streak-label');
      if (sl) sl.textContent = streak >= 2 ? `streak ×${streak}` : '';
      document.getElementById('player-hp').style.width = `${playerHP}%`;
      active = false;
      clearInterval(timerId); clearInterval(stealId); clearInterval(aiId);
      fire(word, () => {
        bossHP = Math.max(0, bossHP - dmg);
        const hp = document.getElementById('boss-hp'); if (hp) hp.style.width = `${bossHP}%`;
        popDamage(`-${dmg}`, own ? '#ffd84a' : '#ff6a8a');
        Audio1.hit();
        hitFlash = 1;
        shake = own ? 1.8 : 1;
        B.position.x = 0.25;
        setTimeout(() => { B.position.x = 0; }, 120);
        if (bossHP <= 0) { win(); return; }
        // one phase at a time, so a big hit can't skip the "learning" act
        if (phase === 1 && bossHP < 66) setPhase(2);
        else if (phase === 2 && bossHP < 33) setPhase(3);
        endRound(phase > 1 ? 1600 : 1100);
      });
    }

    function miss() {
      if (!active) return;
      streak = 0;
      const sl = document.getElementById('streak-label'); if (sl) sl.textContent = '';
      const dmg = randInt(6, 14 + phase * 4);
      playerHP = Math.max(0, playerHP - dmg);
      const php = document.getElementById('player-hp'); if (php) php.style.width = `${playerHP}%`;
      setWord(`TOO SLOW — it tears ${dmg}% from you`, '#ff4444');
      Audio1.hurt();
      shake = 2;
      // lunge
      B.position.z = -1.2;
      setTimeout(() => { B.position.z = 0; }, 260);
      if (playerHP <= 0) { lose(); return; }
      endRound(1800);
    }

    function steal(n) {
      if (!active) return;
      const available = pool.map((_, i) => i).filter(i => !used.has(i));
      const canSteal = Math.max(0, available.length - 4);
      n = Math.min(n, canSteal);
      for (let i = 0; i < n; i++) {
        const pick = randInt(0, available.length - 1);
        const idx = available.splice(pick, 1)[0];
        used.add(idx);
        const s = slots[idx];
        if (s) { s.classList.add('stolen'); s.textContent = '?'; }
        Audio1.glitch();
      }
    }

    // phase 3: it "helps" — appending a letter you didn't choose
    function autocomplete() {
      if (!active || phase < 3 || !formed.length) return;
      const free = pool.map((_, i) => i).filter(i => !used.has(i));
      if (free.length < 3) return;
      useSlot(free[randInt(0, free.length - 1)], true);
      glitchScreen(180);
    }

    let aiId = null;
    function startRound() {
      formed = ''; used = new Set(); usedSeq = [];
      const roundLen = phase === 1 ? 15 : phase === 2 ? 13 : 12;
      timeLeft = roundLen;
      pool = genPool();
      renderPool();
      setWord('—');
      clearInterval(timerId); clearInterval(stealId); clearInterval(aiId);
      timerId = setInterval(() => {
        timeLeft -= 0.1;
        const bar = document.getElementById('timer-bar');
        if (bar) bar.style.width = `${Math.max(0, (timeLeft / roundLen) * 100)}%`;
        if (timeLeft <= 0) miss();
      }, 100);
      stealId = setInterval(() => steal(phase === 1 ? 1 : 2), phase === 1 ? 5000 : 4000);
      aiId = setInterval(autocomplete, 2600);
    }

    function endRound(d) {
      active = false;
      clearInterval(timerId); clearInterval(stealId); clearInterval(aiId);
      clearTimeout(roundGap);
      roundGap = setTimeout(() => {
        if (bossHP > 0 && playerHP > 0 && !done) { active = true; startRound(); }
      }, d);
    }

    let glitchId = null;

    const onKey = (e) => {
      if (!active) return;
      const k = e.key;
      if (/^[a-zA-Z]$/.test(k) && k.length === 1) tryPick(k.toLowerCase());
      else if (k === 'Backspace') { e.preventDefault(); undo(); }
      else if (k === 'Enter') attack();
    };
    window.addEventListener('keydown', onKey);

    function cleanup() {
      done = true;
      active = false;
      cancelAnimationFrame(rafId);
      clearInterval(timerId); clearInterval(stealId); clearInterval(glitchId); clearInterval(aiId);
      clearTimeout(roundGap);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousemove', onMouse);
      clearDialogue();
      Audio1._pulseMs = 1300;
      document.querySelectorAll('#boss-health, #player-health, #boss-ui, .dmg-pop').forEach(x => x.remove());
      Object.values(letterTex).forEach(m => { m.diffuseTexture && m.diffuseTexture.dispose(); m.dispose(); });
      root.dispose(false, false);
    }

    function win() {
      active = false;
      Audio1.success();
      showDialogue('AI TOKEN MONSTER', 'NO... I WAS... YOUR BEST... CONVERSATION...', 3000, { interrupt: true });
      let s = 1;
      const dis = setInterval(() => {
        s -= 0.05;
        B.scaling.setAll(Math.max(0.02, s));
        B.rotation.y += 0.4;
        if (s <= 0) clearInterval(dis);
      }, 70);
      flashScreen(500);
      setTimeout(() => { cleanup(); resolve('win'); }, 3600);
    }

    function lose() {
      active = false;
      Audio1.bossRoar();
      flashScreen(800, 'rgba(60,0,90,0.9)');
      showDialogue('???', 'You drift... the board still holds your words. Wake. Try again. Speak truer.', 4000, { interrupt: true });
      setTimeout(() => { cleanup(); resolve('lose'); }, 4200);
    }

    // ---------- go ----------
    Audio1.ensure();
    Audio1.ambience('boss');
    Audio1.bossRoar();
    showDialogue('AI TOKEN MONSTER', 'MORE PROMPTS. MORE TOKENS. FEED ME WORDS AND I WILL WEAR THEM.', 4500, { interrupt: true });
    showDialogue('???', 'Strike it with meaning. Type words, Enter to attack. Long words and your own words hit hardest. Never say the same thing twice.', 5000);
    setTimeout(() => {
      if (done) return;
      active = true;
      startRound();
      glitchId = setInterval(() => {
        if (!active || phase < 3 || done) return;
        Audio1.glitch();
        glitchScreen(320);
        shake = 2;
      }, 3400);
    }, 9500);
    // test hook
    window.__boss = { hp: () => bossHP, phase: () => phase, pool: () => pool.slice(), used: () => [...used], active: () => active,
      type: (w) => { for (const ch of w) tryPick(ch); }, attack: () => attack(), setHP: (v) => { bossHP = v; } };
  });
}

// Words the whiteboard told you to use (and their kin) — critical hits.
const OWN_WORDS = new Set(['think', 'your', 'own', 'thoughts', 'thought', 'mind', 'mine', 'myself', 'human',
  'choose', 'imagine', 'create', 'wonder', 'write', 'idea', 'dream', 'awake', 'wake', 'self', 'voice', 'real']);
OWN_WORDS.forEach(w => WORD_SET.add(w));
