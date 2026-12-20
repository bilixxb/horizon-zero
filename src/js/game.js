/* HORIZON ZERO — flight model, HORIZON RUN rules, UI shell and main loop. */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U, R = HZN.Renderer, W = HZN.World, A = HZN.Aircraft;
  const clamp = U.clamp, wrapDeg = U.wrapDeg, smoothstep = U.smoothstep;
  const DEG = 180 / Math.PI, RAD = Math.PI / 180;

  // --- Tuning constants (change these to retune the flight envelope) ---------
  const START_KMH = 60.0;                       // guaranteed initial airspeed
  const BASE_MPS = START_KMH / 3.6;
  const LN_BASE = Math.log(BASE_MPS);
  const LN_MACH1 = Math.log(343);
  const THRUST_DRIFT = 0.012;                   // 1.2 %/s exponential thrust growth
  const THRUST_BASE = 28.0;                     // m/s² base afterburner
  const DRAG_RATE = 0.22;                       // coasting drag toward 60 km/h, never below
  const PITCH_RATE = 0.82;                      // rad/s
  const PITCH_MAX = 0.93;                       // ±53°
  const PITCH_LEVEL = 0.62;                     // gentle attitude hold when no input
  const ROLL_MAX = 0.98;                        // ±56° bank
  const ROLL_RATE = 2.35;
  const ROLL_LEVEL_RATE = 1.55;
  const TURN_BASE = 1.16;                       // yaw rate at full bank, low speed
  const HORIZON_ZONE = 1700;                    // generate gates this far ahead
  const CRASH_CLEARANCE = 5.0;                  // metres between hull and column top
  const CRASH_RECOVERY_TIME = 2.25;

  // Scenic flight values beyond Mach ~1.2 use a smoothly compressed travel speed.
  // The displayed speed and Mach counters are NEVER capped: lnV grows without bound.
  function travelSpeed(lnV) {
    if (lnV <= Math.log(390)) return Math.exp(lnV);
    if (lnV <= 8) return 390 + 125 * Math.log1p((Math.exp(lnV) - 390) / 125);
    const t8 = 390 + 125 * Math.log1p((Math.exp(8) - 390) / 125);
    return t8 + 40 * Math.log1p((lnV - 8) / 10);
  }

  // --- Canvas grid and state ------------------------------------------------
  const G = {
    mode: 'title', scn: HZN.scenarios[0], worldSeed: 0,
    plane: null, cam: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 74, cx: 0, cy: 0, focal: 1, k: 0.57, fx: 0, fy: 0, fz: 1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0 },
    camS: { yaw: 0, pitch: 0, roll: 0 }, camSnap: true,
    cameraMode: 'chase', hudMode: 'full', muted: false,
    keys: new Set(), touchThrust: false,
    time: 0, visTime: 0, runTime: 0, titleTimer: 0,
    gates: [], nextGateNum: 1, nextGateS: 0, courseS: 0, activeGate: null,
    score: 0, chain: 1, bestChain: 1, gatesPassed: 0, hull: 100,
    crashed: false, crashAge: 0, crashSeed: 0, explosion: null, shakeBurst: 0, crashShake: 0,
    warnLevel: 0, shock: null, toast: null, thrustVis: 0, supersonic: false, milestone: 0,
    peakLnV: LN_BASE, peakTxt: '60.0', speedMps: BASE_MPS, mach: BASE_MPS / 343, agl: 100,
    towardStart: 0, _paletteCache: {}, fps: 60, frameMs: 0,
    tel: {
      speedTxt: '60.0', machTxt: '0.049', machVal: 0.0486, speedVal: 60, stateTxt: 'SUBSONIC', driveTxt: 'COASTING',
      peakTxt: '60.0', gTxt: '1.0G', hdg: '000', card: 'N', heading: 0, bearing: 0, altTxt: '120', aglTxt: '100',
      altVal: 120, aglVal: 100, vsTxt: '+0', scoreTxt: '0', warn: false,
      target: { id: 'G-01', dist: '0560M', brg: '000', distVal: 560, brgVal: 0 }
    }
  };

  const progress = U.store.load();
  let app, viewport, canvas, landing, pauseEl, sectorListEl, clockEl;
  let lastTs = 0, clockTick = 0;
  let booted = false;
  const milestones = [2, 5, 10, 25, 50, 100, 250, 1000];
  const _fr = {};
  const _prev = { x: 0, y: 0, z: 0 };

  // --- Small helpers ---------------------------------------------------------
  function titleBestText(scn) {
    const rec = progress[scn.id] || {};
    const score = rec.score || 0;
    return String(score).padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function isButton(target) {
    return target && target.closest && !!target.closest('button');
  }
  function setMode(mode) {
    G.mode = mode;
    app.classList.toggle('is-title', mode === 'title');
    app.classList.toggle('is-playing', mode === 'playing' || mode === 'paused');
    app.classList.toggle('is-paused', mode === 'paused');
    app.dataset.mode = mode;
    if (landing) {
      landing.setAttribute('aria-hidden', mode === 'title' ? 'false' : 'true');
      if ('inert' in landing) landing.inert = mode !== 'title';
    }
    if (pauseEl) pauseEl.hidden = mode !== 'paused';
  }

  // --- Scenario / progress UI ------------------------------------------------
  function buildSectorList() {
    sectorListEl.innerHTML = '';
    HZN.scenarios.forEach((s, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sector';
      btn.dataset.id = s.id;
      btn.dataset.index = String(i + 1);
      btn.setAttribute('aria-label', '选择扇区 ' + s.code + ' ' + s.cn);
      btn.innerHTML =
        '<span class="sector__num">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="sector__name">' + s.code + '</span>' +
        '<span class="sector__cn">' + s.cn + '</span>' +
        '<span class="sector__go" aria-hidden="true">&gt;</span>';
      btn.addEventListener('click', () => {
        HZN.Audio.init();
        HZN.Audio.click();
        selectScenario(s.id);
        btn.blur();
      });
      sectorListEl.appendChild(btn);
    });
  }
  function updateSectorUI() {
    const s = G.scn;
    if (!sectorListEl) return;
    for (const b of sectorListEl.children) {
      const on = b.dataset.id === s.id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText('metaIndex', s.index);
    setText('metaCode', s.code);
    setText('metaCn', s.cn + ' · ' + s.sub);
    setText('metaDesc', s.desc);
    setText('metaTag1', s.tags[0]);
    setText('metaTag2', s.tags[1]);
    setText('metaTag3', s.tags[2]);
    setText('metaWeather', s.stats.weather);
    setText('metaTemp', s.stats.temp);
    setText('metaWind', s.stats.wind);
    setText('metaBest', titleBestText(s));
    setText('ctaSector', s.index + ' / ' + s.code);
    setText('titleBest', titleBestText(s));
    setText('titleBestLabel', s.code + ' // LOCAL RECORD');
  }
  function selectScenario(id) {
    if (G.mode !== 'title') return;
    const scn = HZN.scenarioById(id);
    if (G.scn === scn && G.plane) { updateSectorUI(); return; }
    resetFlight(scn);
    updateSectorUI();
  }

  // --- HORIZON RUN gates ------------------------------------------------------
  function createGate(scn, s, num) {
    const p = scn.path(s);
    const p1 = scn.path(s - 15), p2 = scn.path(s + 15);
    let dx = p2.x - p1.x, dz = p2.z - p1.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    let y = scn.gateAltAt(s, p.x, p.z);
    const top = W.maxTop(p.x, p.z, scn.gateRadius * 0.98);
    y = Math.max(y, top + scn.gateRadius + 12);
    return { num, x: p.x, y, z: p.z, nx: dx, nz: dz, R: scn.gateRadius, s };
  }
  function fillGates() {
    const scn = G.scn;
    let guard = 0;
    while (G.nextGateS - G.courseS < HORIZON_ZONE && G.gates.length < 6 && guard++ < 6) {
      G.gates.push(createGate(scn, G.nextGateS, G.nextGateNum++));
      G.nextGateS += scn.gateSpacing;
    }
    G.activeGate = G.gates[0] || null;
  }
  function commitBest(updateToast) {
    const scn = G.scn;
    const rec = progress[scn.id] || {};
    let changed = false;
    if (G.score > (rec.score || 0)) { rec.score = G.score; changed = true; }
    if (G.bestChain > (rec.bestChain || 0)) { rec.bestChain = G.bestChain; changed = true; }
    if (G.peakLnV > (rec.peakLnV || 0)) { rec.peakLnV = G.peakLnV; changed = true; }
    rec.peakKmh = rec.peakLnV > 0 ? Math.exp(Math.min(rec.peakLnV, 700)) * 3.6 : 0;
    if (changed) { progress[scn.id] = rec; U.store.save(progress); if (updateToast) updateSectorUI(); }
  }
  function passGate(gate, offset) {
    const scn = G.scn;
    const acc = clamp(1 - offset / gate.R, 0, 1);
    const perfect = offset < gate.R * 0.34;
    const mult = G.chain;
    const gain = Math.round((420 + acc * 760 + Math.min(1400, G.tel.machVal * 210)) * mult);
    G.score += gain;
    G.gatesPassed++;
    G.chain = Math.min(99, G.chain + 1);
    G.bestChain = Math.max(G.bestChain, G.chain);
    // remove the passed ring (it is always the active one)
    const idx = G.gates.indexOf(gate);
    if (idx >= 0) G.gates.splice(idx, 1);
    G.activeGate = G.gates[0] || null;
    fillGates();
    HZN.Audio.gate(perfect);
    G.toast = {
      title: (perfect ? 'PERFECT PASS  //  GATE ' + String(gate.num).padStart(2, '0') : 'GATE ' + String(gate.num).padStart(2, '0') + ' CLEAR') + '   +' + U.fmtInt(gain),
      sub: (perfect ? 'DEAD CENTRE // ' : 'OFFSET ' + Math.round(offset) + 'M // ') + 'STREAK x' + G.chain + '   SCORE ' + U.fmtInt(G.score),
      color: perfect ? 'accent' : 'main', until: G.visTime + 2.1
    };
    commitBest(false);
  }
  function missGate(gate) {
    const idx = G.gates.indexOf(gate);
    if (idx >= 0) G.gates.splice(idx, 1);
    G.activeGate = G.gates[0] || null;
    G.chain = 1;
    fillGates();
    G.toast = { title: 'GATE ' + String(gate.num).padStart(2, '0') + ' MISSED  //  STREAK LOST', sub: 'REALIGN WITH NEXT RING // HOLD [F] TO THRUST', color: 'warn', until: G.visTime + 2.2 };
  }
  function checkGates(prev, cur) {
    const gate = G.gates[0];
    if (!gate) return;
    const relPrev = (prev.x - gate.x) * gate.nx + (prev.z - gate.z) * gate.nz;
    const relCur = (cur.x - gate.x) * gate.nx + (cur.z - gate.z) * gate.nz;
    if (relPrev < 0 && relCur >= 0) {
      const t = relPrev / (relPrev - relCur);
      const ix = prev.x + (cur.x - prev.x) * t, iy = prev.y + (cur.y - prev.y) * t, iz = prev.z + (cur.z - prev.z) * t;
      const sideX = gate.nz, sideZ = -gate.nx;
      const ox = (ix - gate.x) * sideX + (iz - gate.z) * sideZ, oy = iy - gate.y;
      const off = Math.hypot(ox, oy);
      if (off <= gate.R * 0.97) passGate(gate, off); else missGate(gate);
      return;
    }
    const dx = cur.x - gate.x, dy = cur.y - gate.y, dz = cur.z - gate.z;
    const d3 = Math.hypot(dx, dy, dz);
    if (d3 < gate.R * 0.9 && relCur <= 0.45 * gate.R) { passGate(gate, d3); return; }
    if (relCur > gate.R * 1.45) missGate(gate);
  }

  // --- Flight reset / recovery ----------------------------------------------
  function resetFlight(scn) {
    G.scn = scn;
    const p0 = scn.path(scn.startS);
    const pA = scn.path(scn.startS + 10);
    const zPerS = (pA.z - p0.z) / 10 || 0.985;
    const yaw0 = Math.atan2(pA.x - p0.x, pA.z - p0.z);
    W.scn = scn; W.chunks.clear(); W.centerCX = 1e9;
    W.ensure(scn, p0.x, p0.z);
    G.plane = { x: p0.x, y: 200, z: p0.z, yaw: 0, pitch: 0, roll: 0, lnV: LN_BASE };
    G.zPerS = zPerS; G.startZ = p0.z; G.startX = p0.x;
    G.courseS = scn.startS; G.nextGateS = scn.startS + scn.gateSpacing; G.nextGateNum = 1; G.gates = []; G.activeGate = null;
    fillGates();
    const g0 = G.gates[0];
    // Face the first checkpoint dead-on so a hands-off launch flies the first ring.
    const aimYaw = g0 ? Math.atan2(g0.x - p0.x, g0.z - p0.z) : yaw0;
    G.plane.yaw = aimYaw;
    const topSpawn = W.maxTop(p0.x, p0.z, 70);
    const gY = g0 ? g0.y : topSpawn + 100;
    G.plane.y = Math.max(gY + 2, topSpawn + (g0 ? g0.R + 18 : 80));
    if (scn.kind === 'city') G.plane.y = Math.max(G.plane.y, gY + 2);
    G.activeGate = G.gates[0] || null;
    G.crashed = false; G.crashAge = 0; G.explosion = null; G.shock = null;
    G.runTime = 0; G.score = 0; G.chain = 1; G.bestChain = 1; G.gatesPassed = 0; G.hull = 100;
    G.warnLevel = 0; G.thrustVis = 0; G.supersonic = false; G.milestone = 0;
    G.peakLnV = LN_BASE; G.peakTxt = '60.0'; G.speedMps = BASE_MPS; G.mach = BASE_MPS / 343; G.agl = 100;
    G.shakeBurst = 0; G.crashShake = 0; G.toast = null; G.titleTimer = 0;
    G.plane.lnV = LN_BASE;
    G.camS.yaw = aimYaw; G.camS.pitch = 0.025; G.camS.roll = 0; G.camSnap = true;
    const rec = progress[scn.id] || {};
    G.pbScore = rec.score || 0; G.pbChain = rec.bestChain || 0;
    updateCamera(0, true);
    buildTelemetry();
    R.clearHud && R.clearHud();
  }

  function recoverFlight() {
    const scn = G.scn, gate = G.gates[0];
    if (!gate) { resetFlight(scn); return; }
    let sR = gate.s - Math.max(290, scn.gateSpacing * 0.58);
    if (G.courseS > gate.s - 90) sR = gate.s - Math.max(290, scn.gateSpacing * 0.58);
    const pt = scn.path(sR);
    W.ensure(scn, pt.x, pt.z);
    const yaw0 = Math.atan2(gate.x - pt.x, gate.z - pt.z);
    const clear = W.maxTop(pt.x, pt.z, 75) + gate.R + 25;
    const y = Math.max(gate.y + 2, clear);
    const p = G.plane;
    p.x = pt.x; p.z = pt.z; p.y = y; p.yaw = yaw0; p.pitch = 0; p.roll = 0; p.lnV = LN_BASE;
    G.crashed = false; G.crashAge = 0; G.explosion = null; G.hull = 100; G.chain = 1; G.warnLevel = 0;
    G.thrustVis = 0; G.shakeBurst = 0; G.crashShake = 0; G.supersonic = false; G.milestone = 0;
    G.courseS = Math.max(scn.startS, Math.min(G.courseS, sR));
    G.camS.yaw = yaw0; G.camS.pitch = 0.025; G.camS.roll = 0; G.camSnap = true;
    G.toast = { title: 'AUTO RECOVERY  //  LINK RESTORED', sub: 'HULL 100%  //  SPEED RESET TO 60.0 KM/H  //  HOLD [F] TO THRUST', color: 'accent', until: G.visTime + 3.0 };
    fillGates();
    buildTelemetry();
  }
  function crashFlight() {
    if (G.crashed) return;
    const p = G.plane;
    const top = W.topAt(p.x, p.z);
    if (p.y < top + CRASH_CLEARANCE + 1.5) p.y = top + CRASH_CLEARANCE + 1.5;
    G.crashed = true; G.crashAge = 0; G.hull = 0; G.chain = 1; G.warnLevel = 0; G.shock = null;
    G.explosion = { age: 0, seed: ++G.crashSeed };
    G.crashShake = 1.0; G.thrustVis = 0; G.toast = null;
    HZN.Audio.crash();
    commitBest(false);
  }

  // --- Physics step ----------------------------------------------------------
  function announce(title, sub, color, ttl) {
    G.toast = { title, sub, color: color || 'accent', until: G.visTime + (ttl || 3.2) };
  }
  function announceMilestones() {
    if (G.crashed) return;
    while (G.milestone < milestones.length && G.mach >= milestones[G.milestone]) {
      const m = milestones[G.milestone++];
      if (m === 2) announce('FLIGHT ENVELOPE  //  MACH ' + m.toFixed(1), 'SUPERSONIC CRUISE  //  THE SKY HAS NO SPEED LIMIT', 'accent', 2.8);
      else if (m === 5) announce('HYPERSONIC  //  MACH ' + m.toFixed(1), 'THERMAL SHIELD NOMINAL  //  KEEP [F] HELD', 'accent', 2.8);
      else if (m === 10) announce('DOUBLE-DIGIT MACH  //  MACH ' + m.toFixed(1), 'YOU ARE FLYING FASTER THAN ANYTHING WITH WINGS', 'accent', 2.8);
      else announce('ULTRA-HYPER  //  MACH ' + m.toLocaleString('en-US'), 'NO SPEED CAP  //  HORIZON RUN CONTINUES', 'accent', 2.8);
    }
  }
  function updateCrash(dt) {
    G.crashAge += dt;
    if (G.explosion) G.explosion.age += dt;
    G.crashShake *= Math.exp(-dt * 2.1);
    G.thrustVis += (0 - G.thrustVis) * (1 - Math.exp(-dt * 3));
    const p = G.plane;
    p.roll += (0.35 - p.roll) * (1 - Math.exp(-dt * 2.2));
    p.pitch += (-0.12 - p.pitch) * (1 - Math.exp(-dt * 2.0));
    if (G.crashAge >= CRASH_RECOVERY_TIME) recoverFlight();
  }
  function updateFlight(dt) {
    const p = G.plane, scn = G.scn, k = G.keys;
    if (G.crashed) { updateCrash(dt); return; }
    G.runTime += dt;
    // ArrowUp is deliberately pitch, never throttle. Throttle is F (+ optional touch thrust).
    const useThrust = k.has('KeyF') || G.touchThrust;
    if (useThrust) {
      if (p.lnV < 700) p.lnV += (THRUST_DRIFT + THRUST_BASE * Math.exp(-Math.max(-2, Math.min(700, p.lnV)))) * dt;
      else p.lnV += THRUST_DRIFT * dt;
      G.thrustVis += (1 - G.thrustVis) * (1 - Math.exp(-dt * 11));
    } else {
      G.thrustVis += (0 - G.thrustVis) * (1 - Math.exp(-dt * 5.0));
      if (p.lnV > LN_BASE) {
        const f = DRAG_RATE * (1 - Math.exp(LN_BASE - Math.min(p.lnV, 700)));
        p.lnV = Math.max(LN_BASE, p.lnV - f * dt);
      }
    }
    if (p.lnV < LN_BASE) p.lnV = LN_BASE;
    const vReal = p.lnV < 690 ? Math.exp(p.lnV) : 1e300;
    G.speedMps = Math.min(vReal, 1e12);
    G.mach = Math.min(vReal / 343, 1e12);

    // Attitude controls.
    const pitchIn = ((k.has('KeyW') || k.has('ArrowUp')) ? 1 : 0) - ((k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0);
    if (pitchIn !== 0) p.pitch = clamp(p.pitch + pitchIn * PITCH_RATE * dt, -PITCH_MAX, PITCH_MAX);
    else p.pitch += (0 - p.pitch) * (1 - Math.exp(-PITCH_LEVEL * dt));
    const rollIn = ((k.has('KeyD') || k.has('ArrowRight')) ? 1 : 0) - ((k.has('KeyA') || k.has('ArrowLeft')) ? 1 : 0);
    const targetRoll = rollIn * ROLL_MAX;
    const rate = rollIn !== 0 ? ROLL_RATE : ROLL_LEVEL_RATE;
    p.roll += clamp(targetRoll - p.roll, -rate * dt, rate * dt);
    if (Math.abs(p.roll) < 0.0008 && rollIn === 0) p.roll = 0;
    const travel = travelSpeed(p.lnV);
    const turnFactor = 1 / (1 + travel / 520);
    let yawRate = Math.sin(p.roll) * TURN_BASE * turnFactor * Math.cos(p.pitch);
    const rud = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    yawRate += rud * 0.55 * turnFactor;
    p.yaw += yawRate * dt;
    // Keep yaw in a sane cyclic range.
    if (p.yaw > Math.PI * 2) p.yaw -= Math.PI * 2; else if (p.yaw < -Math.PI * 2) p.yaw += Math.PI * 2;

    // Integrate along the airframe forward axis with substeps for collisions/gates.
    const fr = A.getFrame(p, _fr);
    const dist = travel * dt;
    const steps = Math.max(1, Math.min(16, Math.ceil(dist / 7.5)));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      _prev.x = p.x; _prev.y = p.y; _prev.z = p.z;
      p.x += fr.fx * travel * sdt;
      p.y += fr.fy * travel * sdt;
      p.z += fr.fz * travel * sdt;
      const colTop = W.topAt(p.x, p.z);
      if (p.y <= colTop + CRASH_CLEARANCE) { G.agl = colTop - p.y; crashFlight(); break; }
      checkGates(_prev, p);
    }

    // Course progress and autopilot-free gate streaming.
    const estS = scn.startS + (p.z - G.startZ) / G.zPerS;
    if (estS > G.courseS) G.courseS = estS;
    fillGates();

    // Low altitude warning with a look-ahead probe.
    G.agl = p.y - W.topAt(p.x, p.z);
    if (!G.crashed) {
      const look = clamp(travel * 1.15, 80, 620);
      const ax = p.x + fr.fx * look, az = p.z + fr.fz * look;
      const aheadTop = W.maxTop(ax, az, 34);
      const aheadAlt = p.y + fr.fy * look;
      const aheadAgl = aheadAlt - aheadTop;
      const descending = fr.fy < -0.03;
      const low = G.agl < 46 + Math.min(32, travel * 0.045);
      const projected = aheadAgl < 26 + Math.min(16, travel * 0.015) && (fr.fy < 0.06 || descending);
      G.warnLevel = (low || projected) ? 1 : 0;
    } else G.warnLevel = 0;

    // Sonic barrier state machine.
    if (!G.crashed) {
      if (!G.supersonic && G.mach >= 1.0) {
        G.supersonic = true;
        G.shock = { age: 0 };
        G.shakeBurst = 1.0;
        announce('MACH 1.000  //  SONIC BARRIER CLEARED', 'SUPERSONIC FLIGHT ACHIEVED  //  NO SPEED LIMIT', 'accent', 3.4);
        HZN.Audio.boom();
        commitBest(false);
      } else if (G.supersonic && G.mach < 0.955) {
        G.supersonic = false;
      }
      announceMilestones();
    }
    if (G.shock) { G.shock.age += dt; if (G.shock.age > 1.35) G.shock = null; }
    G.shakeBurst *= Math.exp(-dt * 2.4);
  }

  function updateTitle(dt) {
    const p = G.plane, scn = G.scn;
    G.visTime += dt; G.titleTimer += dt;
    W.ensure(scn, p.x, p.z);
    const t = G.visTime;
    // Slow scenic glide at exactly 60 km/h. No input, no collision simulation.
    const travel = BASE_MPS;
    p.x += Math.sin(p.yaw) * travel * dt;
    p.z += Math.cos(p.yaw) * travel * dt;
    p.pitch = Math.sin(t * 0.23 + G.scn.seed * 0.001) * 0.012;
    p.roll = Math.sin(t * 0.29 + G.scn.seed * 0.013) * 0.055 + scn.titleRoll * 0.15;
    G.thrustVis = 0.11;
    G.speedMps = BASE_MPS; G.mach = BASE_MPS / 343;
    G.agl = p.y - W.topAt(p.x, p.z);
    G.plane.lnV = LN_BASE;
    if (G.titleTimer > 24 || (p.z - G.startZ) > 320) {
      const keepVis = G.visTime;
      resetFlight(scn);
      G.visTime = keepVis;
    }
  }

  // --- Camera ----------------------------------------------------------------
  function updateCamera(dt, snap) {
    const cols = R.cols, rows = R.rows, cam = G.cam, p = G.plane, scn = G.scn;
    if (G.mode === 'title') {
      const yaw = p.yaw + scn.titleYawOffset;
      const pitch = 0.035 + Math.sin(G.visTime * 0.17) * 0.008;
      const roll = p.roll * 0.28 + scn.titleRoll + Math.sin(G.visTime * 0.21) * 0.012;
      cam.yaw = yaw; cam.pitch = pitch; cam.roll = roll;
      cam.fov = 73; cam.cx = cols >= 100 ? cols * 0.685 : cols * 0.5; cam.cy = rows * 0.5;
      R.orientCamera(cam);
      const back = 29.2, upH = 8.0;
      cam.x = p.x - cam.fx * back + cam.ux * upH;
      cam.y = p.y - cam.fy * back + cam.uy * upH;
      cam.z = p.z - cam.fz * back + cam.uz * upH;
      return;
    }
    const mach = G.crashed ? 0.2 : Math.min(G.mach || 0, 100000);
    const fovAdd = 11 * clamp(Math.log10(1 + Math.max(0, mach - 0.15) * 2) / 1.65, 0, 1);
    // Input / target orientation.
    let tYaw, tPitch, tRoll, fov, back = 0, upH = 0;
    if (G.cameraMode === 'cockpit' && !G.crashed) {
      tYaw = p.yaw; tPitch = p.pitch; tRoll = p.roll; fov = 85 + fovAdd;
    } else {
      tYaw = p.yaw; tPitch = p.pitch * 0.84 + 0.025; tRoll = p.roll * 0.34; fov = 75 + fovAdd;
      // Keep the jet in the upper-middle of the screen so the two data panels
      // can live together at the lower centre without covering the airframe.
      const lg = clamp(Math.log1p(mach) * 1.55, 0, 9);
      back = 32.0 + lg; upH = 3.35 + lg * 0.12;
    }
    if (snap || G.camSnap) {
      G.camS.yaw = tYaw; G.camS.pitch = tPitch; G.camS.roll = tRoll; G.camSnap = false;
    } else {
      const kf = 1 - Math.exp(-dt * 9.0);
      G.camS.yaw += wrapDeg((tYaw - G.camS.yaw) * DEG) * RAD * kf;
      G.camS.pitch += (tPitch - G.camS.pitch) * kf;
      G.camS.roll += (tRoll - G.camS.roll) * (1 - Math.exp(-dt * 8.0));
    }
    const t = G.visTime;
    const speedShake = G.mode === 'playing' && !G.crashed ? smoothstep(0.8, 5.0, mach) * 0.0016 + G.thrustVis * 0.00055 * smoothstep(0.25, 2.0, mach) : 0;
    const shake = G.crashShake * 0.048 + G.shakeBurst * 0.020 + speedShake;
    const ny = Math.sin(t * 49.1) * 0.6 + Math.sin(t * 73.7 + 1.7) * 0.4;
    const np = Math.sin(t * 53.3 + 0.8) * 0.6 + Math.sin(t * 81.9 + 2.4) * 0.4;
    cam.yaw = G.camS.yaw + ny * shake;
    cam.pitch = G.camS.pitch + np * shake * 0.8;
    cam.roll = G.camS.roll + np * shake * 1.2;
    cam.fov = fov; cam.cx = cols * 0.5; cam.cy = rows * 0.5;
    R.orientCamera(cam);
    const fr = A.getFrame(p, _fr);
    if (G.cameraMode === 'cockpit' && !G.crashed) {
      cam.x = p.x + fr.fx * 3.05 + fr.ux * 0.92;
      cam.y = p.y + fr.fy * 3.05 + fr.uy * 0.92;
      cam.z = p.z + fr.fz * 3.05 + fr.uz * 0.92;
    } else {
      cam.x = p.x - cam.fx * back + cam.ux * upH;
      cam.y = p.y - cam.fy * back + cam.uy * upH;
      cam.z = p.z - cam.fz * back + cam.uz * upH;
    }
  }

  // --- Telemetry -------------------------------------------------------------
  function fmtAlt(v) {
    if (v >= 1e6) return v.toExponential(1).toUpperCase().replace('+', '');
    if (v >= 100000) return Math.round(v / 1000) + 'K';
    return String(Math.max(0, Math.round(v)));
  }
  function fmtVS(v) {
    const sign = v >= 0 ? '+' : '-';
    const a = Math.abs(v);
    if (a >= 1e6) return (v < 0 ? '-' : '+') + a.toExponential(1).toUpperCase();
    return sign + Math.round(a);
  }
  function speedState(m) {
    if (m < 0.8) return 'SUBSONIC';
    if (m < 1.0) return 'TRANSONIC';
    if (m < 5.0) return 'SUPERSONIC';
    if (m < 25.0) return 'HYPERSONIC';
    return 'ULTRA-HYPER';
  }
  function buildTelemetry() {
    const p = G.plane, scn = G.scn, crashed = G.crashed;
    let speedTxt, machTxt, machVal = 0, speedVal = 0;
    if (!crashed) {
      const speedLnKmh = p.lnV + Math.log(3.6);
      if (speedLnKmh < Math.log(999999)) {
        speedVal = Math.exp(p.lnV) * 3.6;
        speedTxt = U.fmtSpeedKmh(speedVal, true);
      } else {
        speedVal = 1e300;
        speedTxt = U.fmtExpFromLn(speedLnKmh, 2);
      }
      const lm = p.lnV - LN_MACH1;
      if (lm < 690) {
        machVal = Math.exp(lm);
        machTxt = U.fmtMach(machVal);
      } else {
        machVal = 1e300;
        machTxt = U.fmtExpFromLn(lm, 2);
      }
      if (p.lnV > G.peakLnV + 1e-10) { G.peakLnV = p.lnV; G.peakTxt = speedTxt; }
    } else {
      speedTxt = '0.0'; machTxt = '0.000'; speedVal = 0; machVal = 0;
    }
    const fr = A.getFrame(p, _fr);
    const altVal = Math.max(0, p.y), aglVal = Math.max(0, G.agl);
    const vs = crashed ? 0 : travelSpeed(p.lnV) * fr.fy;
    let headingDeg = ((p.yaw * DEG) % 360 + 360) % 360;
    const hdgNum = Math.round(headingDeg) % 360;
    const gate = G.gates[0];
    let tg = { id: '---', dist: '----', brg: '---', distVal: 0, brgVal: 0 };
    if (gate) {
      const dx = gate.x - p.x, dy = gate.y - p.y, dz = gate.z - p.z;
      const dist3 = Math.hypot(dx, dy, dz);
      const brg = ((Math.atan2(dx, dz) * DEG) % 360 + 360) % 360;
      tg = { id: 'G-' + String(gate.num).padStart(2, '0'), dist: U.fmtDist(dist3), brg: String(Math.round(brg) % 360).padStart(3, '0'), distVal: dist3, brgVal: brg };
    }
    const load = crashed ? 0 : clamp(1 / Math.cos(p.roll), 1, 9.9);
    G.tel = {
      speedTxt, machTxt, machVal, speedVal: speedVal,
      stateTxt: crashed ? 'NO SIGNAL' : speedState(machVal),
      driveTxt: crashed ? 'IMPACT' : (useThrustDisplay() ? 'THRUST' : 'COASTING'),
      peakTxt: G.peakTxt, gTxt: load.toFixed(1) + 'G',
      hdg: String(hdgNum).padStart(3, '0'), card: HZN.HUD.cardinal(headingDeg), heading: headingDeg,
      bearing: tg.brgVal,
      altTxt: fmtAlt(altVal), aglTxt: fmtAlt(aglVal), altVal, aglVal, vsTxt: fmtVS(vs),
      scoreTxt: U.fmtInt(G.score).padStart(7, ' '), warn: G.warnLevel > 0 && !crashed, target: tg
    };
  }
  function useThrustDisplay() {
    return G.keys.has('KeyF') || G.touchThrust;
  }

  // --- Frame loop -------------------------------------------------------------
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    const t0 = performance.now();
    if (G.mode === 'title') {
      updateTitle(dt);
    } else if (G.mode === 'playing') {
      G.visTime += dt;
      W.ensure(G.scn, G.plane.x, G.plane.z);
      updateFlight(dt);
    }
    updateCamera(dt, false);
    buildTelemetry();

    R.renderWorld(G.cam, G.scn, G.visTime);
    HZN.Gates.draw(G);
    A.draw(G);
    A.drawPlume(G);
    A.drawSpeedLines(G);
    A.drawShock(G);
    A.drawExplosion(G);
    HZN.HUD.render(G);
    R.drawScene();
    R.drawHud();
    HZN.Audio.update(G);
    G.frameMs = performance.now() - t0;
    G.fps = G.fps * 0.94 + (1 / Math.max(dt, 0.001)) * 0.06;
    // Header clock (title screen only, cheap to update once per second).
    if (clockEl && ts - clockTick > 1000) {
      clockTick = ts;
      try {
        const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' });
        clockEl.textContent = fmt.format(new Date()) + ' CST';
      } catch (e) { clockEl.textContent = new Date().toTimeString().slice(0, 8); }
    }
  }

  // --- Game actions & keyboard -----------------------------------------------
  function launch() {
    if (G.mode !== 'title') return;
    HZN.Audio.init(); HZN.Audio.resume(); HZN.Audio.click();
    resetFlight(G.scn);
    G.keys.clear();
    setMode('playing');
    G.visTime += 0.001;
    G.camSnap = true;
    announce('HORIZON RUN INITIATED  //  SECTOR ' + G.scn.index, '60.0 KM/H  //  HOLD [F] TO THRUST  //  FLY THE RINGS', 'accent', 4.0);
    updateCamera(0, true);
    buildTelemetry();
  }
  function pauseGame() {
    if (G.mode !== 'playing') return;
    G.keys.clear();
    setMode('paused');
    HZN.Audio.click();
    const first = pauseEl && pauseEl.querySelector('[data-action="resume"]');
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }
  function resumeGame() {
    if (G.mode !== 'paused') return;
    setMode('playing');
    G.keys.clear(); lastTs = 0;
    HZN.Audio.resume(); HZN.Audio.click();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function restartFlight(msg) {
    const wasPaused = G.mode === 'paused';
    resetFlight(G.scn);
    G.keys.clear();
    if (wasPaused) setMode('playing');
    lastTs = 0;
    announce(msg || 'FLIGHT RESET  //  SPEED 60.0 KM/H', 'HOLD [F] TO THRUST  //  W/S PITCH  //  A/D BANK', 'accent', 3.0);
    HZN.Audio.click();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function toTitle() {
    HZN.Audio.click();
    resetFlight(G.scn);
    setMode('title');
    G.keys.clear();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    updateSectorUI();
    lastTs = 0;
  }
  function switchScenario(n) {
    const scn = HZN.scenarios[n - 1];
    if (!scn) return;
    if (G.mode === 'title') { HZN.Audio.click(); selectScenario(scn.id); return; }
    if (G.mode === 'paused') return;
    HZN.Audio.click();
    resetFlight(scn);
    updateCamera(0, true);
    G.keys.clear();
    if (G.mode === 'playing') announce('SECTOR LINK  //  ' + scn.index + ' ' + scn.code, scn.cn + '  //  SPEED RESET TO 60.0 KM/H  //  HOLD [F] TO THRUST', 'accent', 3.4);
    updateSectorUI();
  }
  function cycleView() {
    G.cameraMode = G.cameraMode === 'chase' ? 'cockpit' : 'chase';
    G.camSnap = true;
    HZN.Audio.click();
    announce('CAMERA  //  ' + (G.cameraMode === 'cockpit' ? 'COCKPIT' : 'CHASE'), G.cameraMode === 'cockpit' ? 'FIRST-PERSON PERSPECTIVE  //  HUD LADDER ACTIVE' : 'HZN-7 EXTERNAL VIEW  //  VAPOUR TRAILS VISIBLE', 'main', 1.8);
  }
  function cycleHud() {
    G.hudMode = G.hudMode === 'full' ? 'clean' : 'full';
    HZN.Audio.click();
    announce('HUD  //  ' + (G.hudMode === 'clean' ? 'CLEAN MODE' : 'FULL TELEMETRY'), G.hudMode === 'clean' ? 'ONLY SPEED, MACH AND THE RETICLE REMAIN  //  [H] TO RESTORE' : 'ALL SYSTEMS VISIBLE  //  [H] FOR CLEAN MODE', 'main', 1.8);
  }
  function toggleMute() {
    HZN.Audio.init();
    G.muted = HZN.Audio.toggleMute();
    if (G.mode === 'playing' || G.mode === 'paused') announce('AUDIO  //  ' + (G.muted ? 'MUTED' : 'ONLINE'), G.muted ? 'FLIGHT COMPUTER SILENCED  //  [M] TO UNMUTE' : 'PROCEDURAL ENGINE AUDIO RESTORED', 'main', 1.4);
  }
  function onKeyDown(e) {
    const code = e.code;
    // Don't hijack typing inside inputs (none in the game, but future-proof).
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (G.mode === 'title') {
      if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4' || code === 'Digit5') {
        e.preventDefault(); switchScenario(Number(code.slice(-1))); return;
      }
      if ((code === 'Enter' || code === 'NumpadEnter') && !isButton(e.target)) {
        e.preventDefault(); launch(); return;
      }
      if (code === 'KeyM') { e.preventDefault(); toggleMute(); return; }
      return;
    }
    if (G.mode === 'paused') {
      if (code === 'KeyP' || code === 'Escape') { e.preventDefault(); if (!e.repeat) resumeGame(); return; }
      if (code === 'KeyR') { e.preventDefault(); if (!e.repeat) restartFlight(); return; }
      return;
    }
    // playing
    switch (code) {
      case 'KeyP': case 'Escape':
        e.preventDefault(); if (!e.repeat) pauseGame(); return;
      case 'KeyC': e.preventDefault(); if (!e.repeat) cycleView(); return;
      case 'KeyH': e.preventDefault(); if (!e.repeat) cycleHud(); return;
      case 'KeyM': e.preventDefault(); if (!e.repeat) toggleMute(); return;
      case 'KeyR': e.preventDefault(); if (!e.repeat) restartFlight(); return;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5':
        e.preventDefault(); if (!e.repeat) switchScenario(Number(code.slice(-1))); return;
      case 'KeyF': case 'KeyW': case 'KeyA': case 'KeyS': case 'KeyD': case 'KeyQ': case 'KeyE':
      case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': case 'Space':
        e.preventDefault(); G.keys.add(code);
        if (code === 'KeyF' && !e.repeat) HZN.Audio.resume();
        return;
      default: return;
    }
  }
  function onKeyUp(e) {
    G.keys.delete(e.code);
  }

  // --- Boot / resize ----------------------------------------------------------
  function resize() {
    const w = viewport.clientWidth || window.innerWidth, h = viewport.clientHeight || window.innerHeight;
    R.resize(w, h);
    G.camSnap = true;
    if (G.plane) { updateCamera(0, true); }
  }
  async function boot() {
    if (booted) return;
    booted = true;
    app = document.getElementById('app');
    viewport = document.getElementById('viewport');
    canvas = document.getElementById('screen');
    landing = document.getElementById('landing');
    pauseEl = document.getElementById('pause');
    sectorListEl = document.getElementById('sectorList');
    clockEl = document.getElementById('clock');
    // Wait for our bundled display + mono faces so glyph columns line up perfectly.
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.all([
          document.fonts.load('700 16px "JetBrains Mono"'),
          document.fonts.load('800 32px "Barlow Condensed"')
        ]);
        await document.fonts.ready;
      }
    } catch (e) {}
    R.init(canvas);
    resize();
    buildSectorList();
    G.scn = HZN.scenarios[0];
    setMode('title');
    resetFlight(G.scn);
    updateSectorUI();
    // Hide the loading veil if present.
    document.documentElement.classList.add('is-ready');

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', () => {
      clearTimeout(resize._t); resize._t = setTimeout(resize, 80);
    });
    window.addEventListener('blur', () => {
      G.keys.clear();
      if (G.mode === 'playing') pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && G.mode === 'playing') pauseGame();
    });
    document.getElementById('btnLaunch').addEventListener('click', (e) => { launch(); e.currentTarget.blur(); });
    if (pauseEl) {
      pauseEl.addEventListener('click', (e) => {
        if (e.target === pauseEl) { resumeGame(); return; }
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        if (action === 'resume') resumeGame();
        else if (action === 'restart') restartFlight();
        else if (action === 'title') toTitle();
      });
    }
    viewport.addEventListener('pointerdown', () => { HZN.Audio.init(); HZN.Audio.resume(); });
    if (landing) landing.inert = false;
    lastTs = 0;
    requestAnimationFrame(frame);
  }

  // Public QA / embedding hook (used by automated flight tests).
  window.HorizonZero = {
    version: U.VERSION,
    _debug: () => G,
    getState() {
      return {
        mode: G.mode, scenario: G.scn.id, sector: G.scn.code, speedKmh: G.crashed ? 0 : G.tel.speedVal,
        speedTxt: G.tel.speedTxt, mach: G.tel.machVal, machTxt: G.tel.machTxt, state: G.tel.stateTxt,
        alt: G.plane.y, agl: G.agl, heading: G.tel.hdg, score: G.score, chain: G.chain, hull: G.hull,
        crashed: G.crashed, camera: G.cameraMode, hud: G.hudMode, muted: G.muted,
        fps: +G.fps.toFixed(1), frameMs: +G.frameMs.toFixed(2), grid: [R.cols, R.rows], chunks: W.chunks.size,
        gate: G.gates[0] ? { num: G.gates[0].num, dist: Math.round(Math.hypot(G.gates[0].x - G.plane.x, G.gates[0].y - G.plane.y, G.gates[0].z - G.plane.z)) } : null,
        toast: G.toast ? G.toast.title : null
      };
    },
    // Engineering read-out used by the automated QA scripts.
    _inspect() {
      const topAt = (x, z) => W.topAt(x, z);
      return {
        cam: JSON.parse(JSON.stringify(G.cam)), plane: JSON.parse(JSON.stringify(G.plane)),
        topHere: topAt(G.plane.x, G.plane.z), topCam: topAt(G.cam.x, G.cam.z),
        cols: R.cols, rows: R.rows, k: R.k, fontPx: R.fontPx, cellW: R.cellW, cellH: R.cellH,
        grid: Array.from(R.chars.slice(0, R.cols * 3)).map(c => String.fromCharCode(c)).join(''),
        stats: Object.assign({}, R.stats), sunDir: G.scn.sunDir
      };
    },
    // Headless-friendly physics advance: deterministic fixed steps, no rendering.
    // opts: {thrust:boolean, keys:[codes], seconds, dt}
    simulate(seconds, opts) {
      opts = opts || {};
      if (G.mode !== 'playing') return null;
      const step = opts.dt || 0.016;
      let left = seconds;
      if (opts.keys) for (const k of opts.keys) G.keys.add(k);
      if (opts.thrust) G.keys.add('KeyF');
      while (left > 1e-9) {
        const dt = Math.min(step, left);
        G.visTime += dt;
        W.ensure(G.scn, G.plane.x, G.plane.z);
        updateFlight(dt);
        left -= dt;
      }
      if (opts.thrust) G.keys.delete('KeyF');
      if (opts.keys) for (const k of opts.keys) G.keys.delete(k);
      updateCamera(0.016, false);
      buildTelemetry();
      return window.HorizonZero.getState();
    },
    launch, pause: pauseGame, resume: resumeGame, restart: restartFlight, toTitle, selectScenario: switchScenario
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
