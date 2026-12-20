/* HORIZON ZERO — HORIZON RUN checkpoint rings, drawn in ASCII with z-buffering. */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U, A = HZN.Aircraft;
  const { clamp, wrapDeg, hash2 } = U;
  const G = (HZN.Gates = {});
  const out = [0, 0, 0], out2 = [0, 0, 0];
  const _font = 0;

  G.draw = function (game) {
    const R = HZN.Renderer, cam = game.cam, scn = game.scn, t = game.visTime || 0;
    const gates = game.gates;
    if (!gates) return;
    const accent = U.pack(scn.hudRgb.accent), main = U.pack(scn.hudRgb.main), bone = U.pack(scn.hudRgb.bone), warn = U.pack(scn.hudRgb.warn);
    const cols = R.cols, rows = R.rows;
    for (let gi = 0; gi < Math.min(3, gates.length); gi++) {
      const g = gates[gi];
      const active = gi === 0;
      if (!A.project(cam, g.x, g.y, g.z, out)) continue;
      const cz = out[2];
      if (cz > 2800 || cz < 0.4) continue;
      const radProj = cam.focal * g.R / cz;
      if (out[0] < -radProj - 6 || out[0] > cols + radProj + 6 || out[1] < -radProj - 6 || out[1] > rows + radProj + 6) {
        continue;
      }
      const sideX = g.nz, sideZ = -g.nx;
      const pulse = active ? 0.5 + 0.5 * Math.sin(t * 3.2) : 0;
      // Project ring samples.
      const N = clamp(Math.round(radProj * 1.45 + 42), 56, 170);
      const layers = active ? 2 : 1;
      for (let layer = 0; layer < layers; layer++) {
        const rr = layer === 0 ? g.R : g.R * 0.905;
        for (let k = 0; k < N; k++) {
          const a = (k + (layer ? 0.5 : 0)) / N * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const wx = g.x + sideX * ca * rr, wy = g.y + sa * rr, wz = g.z + sideZ * ca * rr;
          if (!A.project(cam, wx, wy, wz, out2)) continue;
          const c = Math.floor(out2[0] - 0.5), r = Math.floor(out2[1] - 0.5);
          if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
          if (out2[2] > 3000) continue;
          const idx = c + r * cols;
          if (out2[2] >= R.depth[idx]) continue;
          let ch, col;
          if (active) {
            if (layer === 0) {
              if (k % 9 === 0) { ch = 64; col = bone; }                    // @ — cardinal beacon
              else if (k % 9 === 4) { ch = 79; col = bone; }               // O
              else { ch = (k & 1) ? 111 : 42; col = accent; }              // o *
            } else {
              if (k % 2 !== 0) continue;
              ch = k % 8 === 0 ? 43 : 61;                                  // + or =
              col = U.packRGB(255, 199, 132);
            }
          } else {
            if (k % 3 !== 0) continue;
            ch = k % 9 === 0 ? 111 : 46;                                   // o or .
            col = main;
          }
          R.chars[idx] = ch; R.colors[idx] = col; R.depth[idx] = out2[2] - 0.002;
        }
      }
      // Four external beacon ticks (active ring only).
      for (let q = 0; active && q < 4; q++) {
        const a = q * Math.PI / 2 + (active ? pulse * 0.25 : 0);
        const wx = g.x + sideX * Math.cos(a) * g.R * 1.085, wy = g.y + Math.sin(a) * g.R * 1.085, wz = g.z + sideZ * Math.cos(a) * g.R * 1.085;
        if (!A.project(cam, wx, wy, wz, out2)) continue;
        const c = Math.floor(out2[0] - 0.5), r = Math.floor(out2[1] - 0.5);
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const idx = c + r * cols;
        if (out2[2] >= R.depth[idx]) continue;
        R.chars[idx] = active ? 35 : 58;
        R.colors[idx] = active ? (q % 2 ? accent : bone) : main;
        R.depth[idx] = out2[2] - 0.003;
      }
      // Label floats just above the ring; non-active gates appear as faint tags.
      if (active) {
        // A floating route tag above the active ring.
        const ly = g.y + g.R + 12;
        if (A.project(cam, g.x, ly, g.z, out2)) {
          const label = '[ G-' + String(g.num).padStart(2, '0') + ' ]';
          const c0 = Math.floor(out2[0] - label.length * 0.5), r0 = Math.floor(out2[1] - 0.5);
          if (c0 >= 1 && c0 + label.length < cols - 1 && r0 >= 2 && r0 < rows - 2) {
            for (let l = 0; l < label.length; l++) {
              const i = c0 + l + r0 * cols;
              R.chars[i] = label.charCodeAt(l);
              R.colors[i] = l === 0 || l === label.length - 1 ? accent : bone;
            }
          }
        }
      }
    }
  };
})();
