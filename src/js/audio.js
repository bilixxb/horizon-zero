/* HORIZON ZERO — procedural flight audio. No audio files: the engine, wind,
 * afterburner, gate chimes, sonic boom and impact are synthesised live. */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U;
  const A = (HZN.Audio = { ctx: null, muted: false, started: false });
  let master, engineGain, eng1, eng2, engFilter, whine, whineGain;
  let windGain, windFilter, rumbleGain, noiseBuf;

  A.init = function () {
    if (A.ctx) { A.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      A.ctx = ctx;
      master = ctx.createGain();
      master.gain.value = A.muted ? 0 : 0.5;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.22;
      master.connect(comp); comp.connect(ctx.destination);

      // White noise buffer used for wind / rumble / bursts.
      const len = ctx.sampleRate * 2.2 | 0;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.03 * w) / 1.03;
        d[i] = w * 0.7 + last * 3.2;
      }
      // Engine core: two detuned saws + a faint high turbine whine.
      engineGain = ctx.createGain(); engineGain.gain.value = 0.0001;
      engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 520; engFilter.Q.value = 0.8;
      eng1 = ctx.createOscillator(); eng1.type = 'sawtooth'; eng1.frequency.value = 54;
      eng2 = ctx.createOscillator(); eng2.type = 'sawtooth'; eng2.frequency.value = 81.5;
      const g2 = ctx.createGain(); g2.gain.value = 0.4;
      eng1.connect(engFilter); eng2.connect(g2); g2.connect(engFilter); engFilter.connect(engineGain); engineGain.connect(master);
      eng1.start(); eng2.start();
      whine = ctx.createOscillator(); whine.type = 'sine'; whine.frequency.value = 420;
      whineGain = ctx.createGain(); whineGain.gain.value = 0.0001;
      whine.connect(whineGain); whineGain.connect(master); whine.start();
      // Wind: looping filtered noise.
      const wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
      windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.65;
      windGain = ctx.createGain(); windGain.gain.value = 0.0001;
      wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(master); wind.start();
      // Low rumble: separate low-passed noise loop.
      const rum = ctx.createBufferSource(); rum.buffer = noiseBuf; rum.loop = true; rum.playbackRate.value = 0.6;
      const rumLp = ctx.createBiquadFilter(); rumLp.type = 'lowpass'; rumLp.frequency.value = 95;
      rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0.0001;
      rum.connect(rumLp); rumLp.connect(rumbleGain); rumbleGain.connect(master); rum.start();
      A.started = true;
    } catch (e) {
      A.ctx = null;
    }
  };
  A.resume = function () {
    if (A.ctx && A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) {} }
  };
  A.toggleMute = function () {
    A.muted = !A.muted;
    if (A.ctx) master.gain.setTargetAtTime(A.muted ? 0 : 0.5, A.ctx.currentTime, 0.04);
    return A.muted;
  };
  A.update = function (G) {
    const ctx = A.ctx;
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    const playing = G.mode === 'playing' && !G.paused && !G.crashed;
    const mach = G.tel ? G.tel.machVal : 0;
    const mcl = U.clamp(mach, 0, 14);
    const thrust = playing ? (G.thrustVis || 0) : 0;
    const speedN = playing ? U.clamp(mach, 0, 9) : 0;
    const base = 44 + mcl * 7.2 + thrust * 13;
    eng1.frequency.setTargetAtTime(base, t, 0.08);
    eng2.frequency.setTargetAtTime(base * 1.51, t, 0.08);
    engFilter.frequency.setTargetAtTime(330 + mcl * 125 + thrust * 440, t, 0.09);
    engineGain.gain.setTargetAtTime(playing ? 0.050 + thrust * 0.040 + mcl * 0.004 : 0.0001, t, 0.12);
    whine.frequency.setTargetAtTime(360 + mcl * 190 + speedN * 80, t, 0.14);
    whineGain.gain.setTargetAtTime(playing ? Math.max(0, 0.0025 + (speedN - 0.5) * 0.004 + thrust * 0.007) : 0.0001, t, 0.16);
    windFilter.frequency.setTargetAtTime(520 + mcl * 225 + thrust * 140, t, 0.12);
    windGain.gain.setTargetAtTime(playing ? 0.012 + Math.pow(speedN / 9, 0.8) * 0.12 + thrust * 0.018 : 0.0001, t, 0.16);
    rumbleGain.gain.setTargetAtTime(playing ? 0.028 + mcl * 0.006 + thrust * 0.025 : 0.0001, t, 0.14);
    // A subtle continuous pressure wave once supersonic.
    if (playing && mach >= 1 && !G._rumbleBoomDone) {
      // nothing extra: the boom one-shot handles the transition
    }
  };
  A._noiseBurst = function (dur, type, f0, f1, gain, q) {
    const ctx = A.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); flt.Q.value = q || 0.8;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(gain, t + 0.018);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    src.connect(flt); flt.connect(gn); gn.connect(master);
    src.start(t); src.stop(t + dur + 0.2);
  };
  A.click = function () {
    const ctx = A.ctx; if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(760, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.12);
  };
  A.gate = function (perfect) {
    const ctx = A.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const notes = perfect ? [783.99, 1046.5, 1318.5, 1568] : [659.25, 880, 1174.7];
    notes.forEach((fq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = fq;
      const st = t + i * 0.055;
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.07, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.28 + i * 0.04);
      o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.45);
    });
    A.click();
  };
  A.boom = function () {
    if (!A.ctx) return;
    A._noiseBurst(0.75, 'lowpass', 2400, 110, 0.58, 0.6);
    A._noiseBurst(0.24, 'highpass', 120, 3200, 0.16, 0.5);
    const ctx = A.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.55);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.75);
  };
  A.crash = function () {
    if (!A.ctx) return;
    A._noiseBurst(0.9, 'lowpass', 1300, 65, 0.52, 0.8);
    const ctx = A.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(24, t + 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.05);
  };
})();
