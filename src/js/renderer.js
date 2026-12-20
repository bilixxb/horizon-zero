/* HORIZON ZERO — character-grid 3D renderer.
 * All pixels in the flight computer are glyphs from the printable ASCII set.
 * The scene buffer stores one ASCII code per cell; the canvas pass draws
 * colour-grouped text runs onto a transparent surface. */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U, W = HZN.World;
  const F = U.F, M = U.M;
  const { clamp, smoothstep, hash2, fbm, vnoise, mod } = U;
  const CELL = U.CELL, CHUNK = U.CHUNK, RENDER_DIST = U.RENDER_DIST;

  const SKY_RAMP = "   ...''':::---===";
  const CLOUD_RAMP = "   ..::--==++**##%%";
  const WAVE_RAMP = "  ..::--==~~**##";
  const WALL_RAMP = "  ..::;;++==**##%%&&@@";
  const ROOF_RAMP = "  ..::--==**##%%&&@@";
  const AURORA_RAMP = "  ..::;;||/\\++**";
  const ASCII = [];
  for (let i = 0; i < 128; i++) ASCII[i] = String.fromCharCode(i);
  const FIELD_CA = Math.cos(0.42), FIELD_SA = Math.sin(0.42);

  // Semantic surface glyphs. Instead of dithering every square metre with the
  // same luminance ramp, materials get their own alphabet: waves for water,
  // ^ and v for vegetation, stripes for crops, cracks for ice, strata for
  // sandstone. That is what makes the ASCII landscapes readable from the air.
  function surfaceGlyph(mat, flag, shade, x, z, gx, gz, seed, wall) {
    const t = clamp((shade - 0.22) / 1.08, 0, 0.999);
    const h = hash2(gx, gz, (seed + 611 + mat * 19) | 0);
    if (wall) {
      if (mat === M.SNOW) return shade > 0.9 ? 35 : shade > 0.55 ? 42 : 43;
      if (mat === M.ICE) return shade > 0.85 ? 61 : shade > 0.5 ? 43 : 45;
      if (mat === M.ROCK || mat >= M.CANYON_A && mat <= M.CANYON_D) return shade > 0.95 ? 35 : shade > 0.62 ? 37 : shade > 0.42 ? 42 : 58;
      if (mat === M.FOREST || (flag & F.TREE)) return shade > 0.8 ? 65 : shade > 0.5 ? 94 : 118;
      return shade > 0.95 ? 35 : shade > 0.65 ? 43 : shade > 0.45 ? 58 : 46;
    }
    if (flag & F.TREE || mat === M.FOREST) {
      const a = "  ..,,::^^vvAA**";
      return a.charCodeAt(Math.floor(clamp(t * 0.82 + h * 0.26, 0, 0.999) * (a.length - 1)));
    }
    if (mat === M.FIELD || mat === M.FIELD2) {
      const u = x * FIELD_CA - z * FIELD_SA, v = x * FIELD_SA + z * FIELD_CA;
      const fj = Math.floor(v / 114);
      const row = mod(Math.floor(v / 14) + fj, 4);
      const gp = t > 0.62 ? (mat === M.FIELD ? "=-~+" : "~=-+") : t > 0.38 ? (mat === M.FIELD ? "-~+:" : "=-+;") : (mat === M.FIELD ? "~:;." : "-:;,");
      return gp.charCodeAt(row);
    }
    switch (mat) {
      case M.GRASS: case M.PARK: {
        const a = '  ..,,::""^^vv**';
        return a.charCodeAt(Math.floor(clamp(t * 0.72 + h * 0.32, 0, 0.999) * (a.length - 1)));
      }
      case M.SAND: {
        const a = "  ..,,::;;~~--";
        const rip = 0.5 + 0.5 * Math.sin((x * 0.06 + z * 0.045) + h * 2);
        return a.charCodeAt(Math.floor(clamp(t * 0.62 + rip * 0.28 + h * 0.12, 0, 0.999) * (a.length - 1)));
      }
      case M.DUNE: {
        const a = "  ..,,::~~--==";
        const rip = 0.5 + 0.5 * Math.sin(x * 0.03 + z * 0.05 + Math.sin(z * 0.011) * 2);
        return a.charCodeAt(Math.floor(clamp(t * 0.55 + rip * 0.34 + h * 0.1, 0, 0.999) * (a.length - 1)));
      }
      case M.ROCK: {
        const a = "  ..,,::;;^^//##%%";
        return a.charCodeAt(Math.floor(clamp(t * 0.78 + h * 0.26, 0, 0.999) * (a.length - 1)));
      }
      case M.SNOW: {
        const a = "  ..''::;;**++##%%";
        const sparkle = h > 0.94 ? 4 : 0;
        return a.charCodeAt(Math.min(a.length - 1, Math.floor(clamp(t * 0.82 + h * 0.22, 0, 0.999) * (a.length - 1)) + sparkle));
      }
      case M.ICE: {
        if (h > 0.9) return 43; // + pressure ridge
        if (h > 0.62) return 61; // = plate
        if (h > 0.3) return 45;  // - crack
        return 126;              // ~ drift
      }
      case M.CANYON_A: { const a = "  ..::--==~~++"; return a.charCodeAt(Math.floor(clamp(t * 0.72 + h * 0.3, 0, 0.999) * (a.length - 1))); }
      case M.CANYON_B: { const a = "  ..::--~~==++"; return a.charCodeAt(Math.floor(clamp(t * 0.7 + h * 0.32, 0, 0.999) * (a.length - 1))); }
      case M.CANYON_C: { const a = "  ..::;;--==++"; return a.charCodeAt(Math.floor(clamp(t * 0.7 + h * 0.3, 0, 0.999) * (a.length - 1))); }
      case M.CANYON_D: { const a = "  ..::;;++==##"; return a.charCodeAt(Math.floor(clamp(t * 0.78 + h * 0.24, 0, 0.999) * (a.length - 1))); }
      case M.ROAD: case M.BRIDGE: {
        const a = "  ..--==++**##";
        return a.charCodeAt(Math.floor(clamp(t * 0.62 + h * 0.36, 0, 0.999) * (a.length - 1)));
      }
      case M.PLAZA: {
        const a = "  ..,,::;;++==";
        return a.charCodeAt(Math.floor(clamp(t * 0.6 + h * 0.38, 0, 0.999) * (a.length - 1)));
      }
      default: {
        const a = "  ..,,::;;++**##";
        return a.charCodeAt(Math.floor(clamp(t * 0.7 + h * 0.3, 0, 0.999) * (a.length - 1)));
      }
    }
  }

  function rampArr(s) { return s; }
  const MAT_RAMP = new Array(25).fill("  ..,,::;;++**##%%");
  MAT_RAMP[M.WATER] = WAVE_RAMP;
  MAT_RAMP[M.GRASS] = rampArr("  ..,,::;;~~^^++*#");
  MAT_RAMP[M.FOREST] = rampArr("  ..,,::;;^^**xx##");
  MAT_RAMP[M.SAND] = rampArr("  ..,,::;;--++**##");
  MAT_RAMP[M.ROCK] = rampArr("  ..,,::;;++xxX#%%");
  MAT_RAMP[M.SNOW] = rampArr("  ..''::;;++**##%%");
  MAT_RAMP[M.FIELD] = rampArr("  ..,,::;;++=+**##");
  MAT_RAMP[M.FIELD2] = rampArr("  ..,,::;;++**+**#");
  MAT_RAMP[M.ROAD] = rampArr("  ..--==++**##%%@");
  MAT_RAMP[M.PARK] = rampArr("  ..,,::;;^^++**#");
  MAT_RAMP[M.ICE] = rampArr("  ..''::--==++**##");
  MAT_RAMP[M.DUNE] = rampArr("  ..,,::;;++**##%");
  MAT_RAMP[M.CANYON_A] = rampArr("  ..,,::;;++xxX#%");
  MAT_RAMP[M.CANYON_B] = rampArr("  ..,,::;;++x#%%");
  MAT_RAMP[M.CANYON_C] = rampArr("  ..,,::;;+x*#%%");
  MAT_RAMP[M.CANYON_D] = rampArr("  ..,,::;;++X#%%");
  MAT_RAMP[M.BLD_GLASS] = WALL_RAMP;
  MAT_RAMP[M.BLD_STEEL] = WALL_RAMP;
  MAT_RAMP[M.BLD_CONC] = WALL_RAMP;
  MAT_RAMP[M.BLD_COPPER] = WALL_RAMP;
  MAT_RAMP[M.BLD_OBSID] = WALL_RAMP;
  MAT_RAMP[M.BLD_LIGHT] = WALL_RAMP;
  MAT_RAMP[M.BRIDGE] = rampArr("  ..--==++**##%%");
  MAT_RAMP[M.PLAZA] = rampArr("  ..,,::;;++**#%");
  MAT_RAMP[M.GRAVEL] = rampArr("  ..,,::;;++**##");

  const R = (HZN.Renderer = {
    canvas: null, ctx: null,
    cssW: 1, cssH: 1, dpr: 1, cols: 168, rows: 56, cellW: 8, cellH: 14, k: 0.57, fontPx: 14,
    font: '', baseline: 0,
    chars: null, colors: null, depth: null,
    hudChars: null, hudColors: null,
    scn: null, cam: null, time: 0,
    solidCache: new Map(),
    stats: { rays: 0, hits: 0, runs: 0, frameMs: 0 }
  });

  R.init = function (canvas) {
    R.canvas = canvas;
    R.ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  };

  R.resize = function (cssW, cssH) {
    cssW = Math.max(240, cssW | 0); cssH = Math.max(240, cssH | 0);
    // Deliberately coarse grid (≈110 columns): each ASCII glyph is large enough
    // to read as a stroke of the landscape, and the ray-caster stays fast.
    let cols = cssW >= 1200 ? 112 : cssW >= 940 ? 100 : cssW >= 640 ? 92 : 80;
    // Wide, short windows still need enough rows for the horizon.
    let rows = Math.round(cols * 0.58 / (cssW / cssH));
    rows = clamp(rows, 30, 66);
    R.cssW = cssW; R.cssH = cssH;
    R.dpr = Math.min(window.devicePixelRatio || 1, 2);
    R.cols = cols; R.rows = rows;
    R.cellW = cssW / cols; R.cellH = cssH / rows;
    R.k = R.cellW / R.cellH;
    R.fontPx = R.cellW / 0.6;
    R.font = '700 ' + R.fontPx.toFixed(2) + 'px "JetBrains Mono","Cascadia Mono",Consolas,monospace';
    // Baseline puts cap-height roughly in the vertical centre of each cell.
    R.baseline = R.cellH * 0.5 + R.fontPx * 0.365;
    R.canvas.width = Math.round(cssW * R.dpr);
    R.canvas.height = Math.round(cssH * R.dpr);
    R.ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    const n = cols * rows;
    R.chars = new Uint8Array(n).fill(32);
    R.colors = new Uint16Array(n);
    R.depth = new Float32Array(n).fill(1e9);
    R.hudChars = new Uint8Array(n).fill(32);
    R.hudColors = new Uint16Array(n);
    HZN.HUD && HZN.HUD.attach && HZN.HUD.attach(R);
  };

  R.clearScene = function (scn, cam) {
    R.chars.fill(32); R.colors.fill(0); R.depth.fill(1e9);
    R.scn = scn; R.cam = cam;
  };
  R.clearHud = function () {
    R.hudChars.fill(32); R.hudColors.fill(0);
  };

  R.cssColor = function (p) {
    let s = R.solidCache.get(p);
    if (s === undefined) {
      const r = ((p >> 10) & 31) * 255 / 31 | 0;
      const g = ((p >> 5) & 31) * 255 / 31 | 0;
      const b = (p & 31) * 255 / 31 | 0;
      s = 'rgb(' + r + ',' + g + ',' + b + ')';
      R.solidCache.set(p, s);
    }
    return s;
  };

  // ---------------------------------------------------------------------------
  // Camera basis
  // ---------------------------------------------------------------------------
  R.orientCamera = function (cam) {
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const fx = sy * cp, fy = sp, fz = cy * cp;
    const r0x = cy, r0y = 0, r0z = -sy;
    const u0x = -sy * sp, u0y = cp, u0z = -cy * sp;
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    cam.fx = fx; cam.fy = fy; cam.fz = fz;
    cam.rx = r0x * cr - u0x * sr; cam.ry = -u0y * sr; cam.rz = r0z * cr - u0z * sr;
    cam.ux = u0x * cr + r0x * sr; cam.uy = u0y * cr; cam.uz = u0z * cr + r0z * sr;
    cam.focal = (R.cols / 2) / Math.tan(cam.fov * Math.PI / 360);
    cam.k = R.k;
    return cam;
  };

  // ---------------------------------------------------------------------------
  // Sky painter — writes [charCode, r, g, b] into `out`.
  // ---------------------------------------------------------------------------
  function paintSky(cam, dx, dy, dz, c, r, time, out) {
    const scn = R.scn, sky = scn.skyRgb, fx = scn.fxRgb;
    const e = dy > 0 ? dy : 0;
    const t1 = smoothstep(0.0, 0.21, e), t2 = smoothstep(0.10, 0.72, e);
    const a1 = sky.horizon, a2 = sky.mid, a3 = sky.top;
    let cr = a1[0] + (a2[0] - a1[0]) * t1, cg = a1[1] + (a2[1] - a1[1]) * t1, cb = a1[2] + (a2[2] - a1[2]) * t1;
    cr += (a3[0] - cr) * t2; cg += (a3[1] - cg) * t2; cb += (a3[2] - cb) * t2;
    const sd = dx * scn.sunDir[0] + dy * scn.sunDir[1] + dz * scn.sunDir[2];
    const sdp = sd > 0 ? sd : 0;
    const glow = sky.glow;
    const gp = Math.pow(sdp, 18) * 0.5 + Math.pow(sdp, 4.5) * 0.13;
    cr += glow[0] * gp; cg += glow[1] * gp; cb += glow[2] * gp;
    if (cr > 255) cr = 255; if (cg > 255) cg = 255; if (cb > 255) cb = 255;
    const bayer = U.BAYER[(c & 3) + (r & 3) * 4] / 15 - 0.5;
    const lum = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) / 255;
    let idx = Math.floor(Math.pow(clamp(lum, 0, 1), 1.22) * 0.94 * (SKY_RAMP.length - 1) + bayer * 1.15);
    if (idx < 0) idx = 0; else if (idx >= SKY_RAMP.length) idx = SKY_RAMP.length - 1;
    let ch = SKY_RAMP.charCodeAt(idx);
    let r0 = cr, g0 = cg, b0 = cb;

    // Stars (only on the polar night sector).
    if (sky.stars && e > 0.035) {
      const az = Math.atan2(dx, dz), el = Math.asin(dy > 1 ? 1 : dy);
      const su = Math.floor(az * 125), sv = Math.floor(el * 185);
      const h = hash2(su, sv, scn.seed + 911);
      if (h > 0.9875) {
        const tw = 0.65 + 0.35 * Math.sin(time * 2.2 + h * 170);
        const br = (0.45 + (h - 0.9875) * 40) * tw;
        ch = h > 0.994 ? 42 : (h > 0.990 ? 43 : 46);
        r0 = 210 * br + 35; g0 = 226 * br + 38; b0 = 255 * br + 50;
      }
    }

    // Aurora curtains.
    if (sky.aurora && e > 0.045) {
      const az = Math.atan2(dx, dz), el = Math.asin(dy > 1 ? 1 : dy);
      for (let i = 0; i < 2; i++) {
        const baseH = 0.235 + i * 0.185 + 0.085 * Math.sin(az * (3.3 - i * 0.7) + time * 0.055 + i * 1.4)
          + 0.035 * Math.sin(az * 8.1 - time * 0.085 + i);
        const wd = 0.12 - i * 0.03;
        const q = (el - baseH) / wd;
        const band = Math.exp(-q * q);
        const rays = 0.55 + 0.45 * Math.sin(az * (54 + i * 17) + Math.sin(az * 13 + time * 0.09) * 2.2 + i * 2.1);
        let inten = band * (0.33 + 0.67 * (rays > 0 ? rays : 0)) * smoothstep(0.035, 0.12, el);
        inten *= (i === 0 ? 1.0 : 0.75) * 0.85;
        if (inten > 0.045) {
          const mixv = clamp((el - baseH + 0.13) / 0.26, 0, 1) * 0.72 + i * 0.16;
          const aur = i === 0 ? fx.auroraA : fx.auroraB;
          const w = clamp(inten * 1.25, 0, 0.82);
          r0 += (aur[0] - r0) * w; g0 += (aur[1] - g0) * w; b0 += (aur[2] - b0) * w;
          let ai = Math.floor(inten * 1.75 * (AURORA_RAMP.length - 1) + bayer * 1.6);
          if (ai < 0) ai = 0; else if (ai >= AURORA_RAMP.length) ai = AURORA_RAMP.length - 1;
          if (ai > 1) ch = AURORA_RAMP.charCodeAt(ai);
        }
      }
    }

    // Sun / moon disc and a ring of glints.
    const cosR = Math.cos(scn.sun.radius);
    if (sd > cosR) {
      ch = 64; r0 = sky.sun[0]; g0 = sky.sun[1]; b0 = sky.sun[2];
    } else if (sd > cosR - 0.00055 && sd < cosR + 0.012) {
      if (bayer > 0.12) {
        ch = 43;
        const w = 0.55;
        r0 += (sky.sun[0] - r0) * w; g0 += (sky.sun[1] - g0) * w; b0 += (sky.sun[2] - b0) * w;
      }
    }

    // Cloud deck: a drifting fbm sheet projected on a plane above the camera.
    if (e > 0.055) {
      const inv = (2450 - cam.y) / Math.max(e, 0.17);
      const wx = cam.x + dx * inv, wz = cam.z + dz * inv;
      const sc = sky.cloudScale * 0.74, drift = time * sky.cloudSpeed * sc;
      let n = fbm(wx * sc - drift * 0.42 + 13.7, wz * sc - drift * 0.18 - 7.3, 3, sky.cloudSeed, 2.04, 0.52);
      n += (sky.cloudAmt - 0.45) * 0.085;
      const th = sky.cloudThresh + 0.05;
      let dens = smoothstep(th, th + 0.13, n) * smoothstep(0.05, 0.2, e);
      if (dens > 0.03) {
        const n2 = vnoise(wx * 0.0022 - drift * 1.7, wz * 0.0022 - drift * 0.8, sky.cloudSeed + 19);
        const dd = clamp(Math.pow(dens, 1.28) * (0.84 + 0.32 * n2), 0, 1);
        if (dd > 0.035) {
          const ns = clamp((n - th) / 0.19, 0, 1);
          const lit = clamp(0.46 + ns * 0.46 + sdp * 0.5, 0, 1);
          const cl = sky.cloudLit, cs = sky.cloudShade;
          const rr = (cs[0] + (cl[0] - cs[0]) * lit) * 0.98;
          const gg = (cs[1] + (cl[1] - cs[1]) * lit) * 0.98;
          const bb = (cs[2] + (cl[2] - cs[2]) * lit) * 0.98;
          let ci = Math.floor(Math.pow(dd, 1.12) * 0.92 * (CLOUD_RAMP.length - 1) + bayer * 1.7);
          if (ci < 0) ci = 0; else if (ci >= CLOUD_RAMP.length) ci = CLOUD_RAMP.length - 1;
          if (ci >= 2) {
            ch = CLOUD_RAMP.charCodeAt(ci); r0 = rr; g0 = gg; b0 = bb;
          } else if (ci === 1 && bayer > 0.05) {
            ch = 46; r0 = rr; g0 = gg; b0 = bb;
          }
        }
      }
    }
    if (r0 > 255) r0 = 255; if (g0 > 255) g0 = 255; if (b0 > 255) b0 = 255;
    out[0] = ch; out[1] = r0; out[2] = g0; out[3] = b0;
    return U.packRGB(r0, g0, b0);
  }

  // ---------------------------------------------------------------------------
  // World pass
  // ---------------------------------------------------------------------------
  const skyOut = new Float64Array(4);
  R.renderWorld = function (cam, scn, time) {
    R.clearScene(scn, cam);
    R.orientCamera(cam);
    const cols = R.cols, rows = R.rows, k = R.k;
    const chars = R.chars, colors = R.colors, depth = R.depth;
    const ox = cam.x, oy = cam.y, oz = cam.z;
    const fx = cam.fx, fy = cam.fy, fz = cam.fz;
    const rx = cam.rx, ry = cam.ry, rz = cam.rz;
    const ux = cam.ux, uy = cam.uy, uz = cam.uz;
    const invF = 1 / cam.focal;
    const cx = cam.cx, cy = cam.cy;
    const sky = scn.skyRgb, fxcol = scn.fxRgb;
    const fog = sky.fog, sunD = scn.sunDir;
    const ambient = scn.light.ambient, diffuse = scn.light.diffuse;
    const chunks = W.chunks;
    const maxDist = RENDER_DIST;
    let hits = 0;

    for (let r = 0; r < rows; r++) {
      const yUnit = (cy - r - 0.5) / k;
      const rowBase = r * cols;
      for (let c = 0; c < cols; c++) {
        const idx = rowBase + c;
        const xUnit = c + 0.5 - cx;
        let dx = fx + rx * xUnit * invF + ux * yUnit * invF;
        let dy = fy + ry * xUnit * invF + uy * yUnit * invF;
        let dz = fz + rz * xUnit * invF + uz * yUnit * invF;
        const dl = 1 / Math.hypot(dx, dy, dz);
        dx *= dl; dy *= dl; dz *= dl;
        // Rising rays can still strike towers or mountains taller than the
        // camera. Only skip world traversal when they pass above every possible
        // column (760 m) before entering the grid.
        let skyCut = maxDist;
        if (dy >= 0) {
          if (oy > 760) {
            const p = paintSky(cam, dx, dy, dz, c, r, time, skyOut);
            chars[idx] = skyOut[0]; colors[idx] = p; depth[idx] = 1e9;
            continue;
          }
          skyCut = (760 - oy) / dy;
          if (skyCut < 42) {
            const p = paintSky(cam, dx, dy, dz, c, r, time, skyOut);
            chars[idx] = skyOut[0]; colors[idx] = p; depth[idx] = 1e9;
            continue;
          }
        }

        // DDA over height columns.
        let gx = Math.floor(ox / CELL), gz = Math.floor(oz / CELL);
        const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
        const tDeltaX = dx !== 0 ? Math.abs(CELL / dx) : 1e30;
        const tDeltaZ = dz !== 0 ? Math.abs(CELL / dz) : 1e30;
        let tMaxX = dx > 0 ? ((gx + 1) * CELL - ox) / dx : dx < 0 ? (gx * CELL - ox) / dx : 1e30;
        let tMaxZ = dz > 0 ? ((gz + 1) * CELL - oz) / dz : dz < 0 ? (gz * CELL - oz) / dz : 1e30;
        let tCur = 0, enteredAxis = 1;
        let hit = false, wall = false, axis = 1, tHit = 0;
        let hitTop = 0, hitBase = 0, hitMat = 0, hitFlag = 0, hitGx = gx, hitGz = gz;
        let iter = 0;
        while (iter++ < 280) {
          const ccx = Math.floor(gx / CHUNK), ccz = Math.floor(gz / CHUNK);
          const ch = chunks.get(ccx * 100000 + ccz);
          let h = 0, b = -6, m = 0, fl = F.WATER;
          if (ch) {
            const ii = (gx - ccx * CHUNK) + (gz - ccz * CHUNK) * CHUNK;
            h = ch.top[ii]; b = ch.base[ii]; m = ch.mat[ii]; fl = ch.flag[ii];
          }
          const tNext = tMaxX < tMaxZ ? tMaxX : tMaxZ;
          const yCur = oy + dy * tCur;
          if (tCur > 0.02 && yCur <= h) {
            // Entered a column whose roof is above the ray: vertical facade hit.
            // This also catches rising rays striking towers taller than the camera.
            hit = true; wall = true; tHit = tCur; axis = enteredAxis;
            hitTop = h; hitBase = b; hitMat = m; hitFlag = fl; hitGx = gx; hitGz = gz;
            break;
          } else if (dy < 0 && yCur + dy * tNext <= h) {
            hit = true; wall = false;
            tHit = (h - oy) / dy;
            if (tHit < tCur) tHit = tCur; else if (tHit > tNext) tHit = tNext;
            hitTop = h; hitBase = b; hitMat = m; hitFlag = fl; hitGx = gx; hitGz = gz;
            break;
          } else if (tCur <= 0.02 && oy <= h) {
            hit = true; wall = true; tHit = 0.05; axis = enteredAxis;
            hitTop = h; hitBase = b; hitMat = m; hitFlag = fl; hitGx = gx; hitGz = gz;
            break;
          }
          if (tNext >= skyCut) break;
          if (tMaxX < tMaxZ) {
            tCur = tMaxX; tMaxX += tDeltaX; gx += stepX; enteredAxis = 0;
          } else {
            tCur = tMaxZ; tMaxZ += tDeltaZ; gz += stepZ; enteredAxis = 1;
          }
        }

        if (!hit) {
          // Far horizon: slide into the haze colour.
          const p = paintSky(cam, dx, dy >= 0 ? dy : 0.014, dz, c, r, time, skyOut);
          chars[idx] = skyOut[0]; colors[idx] = p; depth[idx] = 1e9;
          continue;
        }
        hits++;
        const hx = ox + dx * tHit, hy = oy + dy * tHit, hz = oz + dz * tHit;
        const zDepth = tHit * (dx * fx + dy * fy + dz * fz);
        depth[idx] = zDepth > 0.04 ? zDepth : 0.04;
        const matRGB = scn.mats[hitMat] || scn.mats[M.WATER];
        let cr, cg, cb, code;

        if (wall && (hitFlag & F.BUILDING)) {
          // ---------------------------------------------------------------
          // Skyscraper facade with procedural window bays and floor bands.
          // ---------------------------------------------------------------
          const ndl = axis === 0 ? -stepX * sunD[0] : -stepZ * sunD[2];
          const shade = ambient + diffuse * (ndl > 0 ? ndl : 0);
          const lf = 0.42 + 0.68 * shade;
          cr = matRGB[0] * lf; cg = matRGB[1] * lf; cb = matRGB[2] * lf;
          const u = axis === 0 ? hz : hx;
          const rel = hy - hitBase;
          const floor = Math.floor((rel - 1.2) / 15.0);
          const vy = rel - 1.2 - floor * 15.0;
          const bayW = 11.5;
          let uoff = mod(u, bayW);
          const bay = Math.floor(u / bayW);
          const win = floor >= 1 && vy > 3.6 && vy < 9.6 && uoff > 2.1 && uoff < bayW - 2.1 && (hitTop - hy) > 2.2;
          let winHash = 0;
          if (win) {
            const faceSeed = (axis === 0 ? 37 : 83) + hitMat * 17;
            winHash = hash2(bay + (axis === 0 ? hitGz : hitGx) * 131, floor * 7 + hitMat * 3, scn.seed + faceSeed);
            if (winHash > 0.57) {
              if (winHash > 0.78) {
                const wc = fxcol.windowWarm;
                cr = wc[0] * 0.96; cg = wc[1] * 0.96; cb = wc[2] * 0.96;
                code = winHash > 0.93 ? 79 : winHash > 0.85 ? 111 : 42; // O / o / *
              } else {
                const wc = fxcol.windowCool;
                cr = wc[0] * 0.9; cg = wc[1] * 0.9; cb = wc[2] * 0.9;
                code = winHash > 0.66 ? 43 : 61; // + / =
              }
              // Haze still applies to lit windows, just less aggressively.
              const hazeW = 1 - Math.exp(-tHit * sky.haze);
              cr += (fog[0] - cr) * hazeW * 0.82; cg += (fog[1] - cg) * hazeW * 0.82; cb += (fog[2] - cb) * hazeW * 0.82;
              chars[idx] = code; colors[idx] = U.packRGB(cr, cg, cb);
              continue;
            } else {
              const dc = fxcol.windowDark;
              const w = 0.5;
              cr += (dc[0] - cr) * w; cg += (dc[1] - cg) * w; cb += (dc[2] - cb) * w;
            }
          }
          // Solid facade. Only three deliberate density steps per material keep
          // towers readable as blocks instead of dissolving into noise.
          // glass : = #   steel : + *   concrete . + #   copper : * %   obsidian . = #   stone : = #
          const tier = shade > 1.2 ? 2 : shade > 0.72 ? 1 : 0;
          if (hitMat === M.BLD_STEEL) code = tier === 2 ? 42 : tier === 1 ? 43 : 58;
          else if (hitMat === M.BLD_CONC) code = tier === 2 ? 35 : tier === 1 ? 43 : 46;
          else if (hitMat === M.BLD_COPPER) code = tier === 2 ? 37 : tier === 1 ? 42 : 58;
          else if (hitMat === M.BLD_OBSID) code = tier === 2 ? 35 : tier === 1 ? 61 : 46;
          else if (hitMat === M.BLD_LIGHT) code = tier === 2 ? 35 : tier === 1 ? 61 : 58;
          else code = tier === 2 ? 35 : tier === 1 ? 43 : 61;
        } else if (!wall && (hitFlag & F.BUILDING)) {
          // ---------------------------------------------------------------
          // Roof decks.
          // ---------------------------------------------------------------
          const shade = ambient + diffuse * (sunD[1] > 0 ? sunD[1] : 0);
          const lf = (0.42 + 0.68 * shade) * 0.78;
          cr = matRGB[0] * lf + 6; cg = matRGB[1] * lf + 6; cb = matRGB[2] * lf + 9;
          // Roofs use flat dashes and occasional vents so the tops read as
          // horizontal decks, clearly separated from vertical facades.
          const vent = hash2(hitGx * 3, hitGz * 5, 733 + scn.seed % 1009);
          code = vent > 0.9 ? 61 : vent > 0.5 ? 45 : 61;
          if (vent > 0.5) code = 61; else code = 45;
        } else if (!wall && hitMat === M.WATER) {
          // ---------------------------------------------------------------
          // Animated ocean / lake surface with sun glints and sky reflection.
          // ---------------------------------------------------------------
          const w1 = Math.sin(hx * 0.065 + time * 1.25 + Math.sin(hz * 0.029) * 1.8);
          const w2 = Math.sin(hz * 0.051 - time * 0.92 + hx * 0.016);
          const wv = w1 * 0.55 + w2 * 0.45;
          const shallow = clamp((hitBase + 15) / 15, 0, 1);
          const ws = fxcol.waterShallow;
          cr = matRGB[0] + (ws[0] - matRGB[0]) * shallow * 0.65;
          cg = matRGB[1] + (ws[1] - matRGB[1]) * shallow * 0.65;
          cb = matRGB[2] + (ws[2] - matRGB[2]) * shallow * 0.65;
          const lf = 0.55 + 0.5 * (ambient + diffuse * (sunD[1] > 0 ? sunD[1] : 0));
          cr *= lf; cg *= lf; cb *= lf;
          const cosI = -dy; // incidence angle vs flat water
          const fres = Math.pow(1 - clamp(cosI, 0, 1), 2.3);
          const wc = fxcol.waterCool;
          const mixf = clamp(fres * (0.55 + 0.25 * wv), 0, 0.8);
          cr += (wc[0] - cr) * mixf; cg += (wc[1] - cg) * mixf; cb += (wc[2] - cb) * mixf;
          const spec = Math.pow(clamp(dx * sunD[0] + dy * sunD[1] + dz * sunD[2], 0, 1), 22);
          if (spec > 0.08) {
            const ss = spec * (1.35 + 0.5 * wv);
            const wspec = fxcol.waterSpec;
            cr += wspec[0] * ss; cg += wspec[1] * ss; cb += wspec[2] * ss;
          }
          const jit = (hash2(hitGx, hitGz, 991 + scn.seed % 991) - 0.5) * 0.12;
          let ti = Math.floor(clamp(0.37 + wv * 0.23 + fres * 0.15 + spec * 0.36 + jit, 0, 0.999) * (WAVE_RAMP.length - 1));
          code = WAVE_RAMP.charCodeAt(ti);
        } else {
          // ---------------------------------------------------------------
          // Solid terrain, cliffs, road, ice, bridge deck.
          // ---------------------------------------------------------------
          let shade, nx = 0, ny = 1, nz = 0, matUse = hitMat, ramp = MAT_RAMP[hitMat];
          if (wall) {
            if (axis === 0) nx = -stepX; else nz = -stepZ;
            ny = 0;
            const ndl = nx * sunD[0] + nz * sunD[2];
            shade = ambient + diffuse * (ndl > 0 ? ndl : 0);
            const drop = hitTop - hy;
            if (!(hitFlag & F.TREE) && !(hitFlag & (F.BRIDGE | F.ROAD)) && drop > 10) {
              matUse = M.ROCK;
              ramp = MAT_RAMP[M.ROCK];
            }
            shade *= 0.86;
          } else {
            if (hitFlag & (F.BUILDING | F.BRIDGE | F.ROAD)) {
              // Flat top.
              shade = ambient + diffuse * (sunD[1] > 0 ? sunD[1] : 0);
            } else if (tHit < 900) {
              // Slope shading from neighbouring columns.
              const hL = W.topAt(hx - CELL, hz), hR = W.topAt(hx + CELL, hz);
              const hD = W.topAt(hx, hz - CELL), hU = W.topAt(hx, hz + CELL);
              nx = (hL - hR) / (2 * CELL); nz = (hD - hU) / (2 * CELL); ny = 1;
              const nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
              nx *= nl; ny *= nl; nz *= nl;
              const ndl = nx * sunD[0] + ny * sunD[1] + nz * sunD[2];
              shade = ambient + diffuse * (ndl > 0 ? ndl : 0);
              // Slight height-based warm/cool variation for relief.
              shade *= 0.94 + 0.12 * clamp((hitTop - 30) / 240, 0, 1);
            } else {
              // Distant relief is dominated by haze: skip four lookups per cell.
              shade = ambient + diffuse * (sunD[1] > 0 ? sunD[1] : 0);
              shade *= 0.94 + 0.12 * clamp((hitTop - 30) / 240, 0, 1);
            }
          }
          const lf = 0.42 + 0.68 * shade;
          cr = matRGB[0] * lf; cg = matRGB[1] * lf; cb = matRGB[2] * lf;
          if (!wall && (hitFlag & F.TREE)) { cr *= 0.85; cg *= 0.9; cb *= 0.85; }
          if (!wall && hitFlag & (F.BRIDGE | F.ROAD)) {
            // Lane dashes on bridge decks and boulevards.
            const lane = hash2(Math.floor(hx / 5), Math.floor(hz / 5), scn.seed + 307) > 0.9;
            const lane2 = (mod(hx, 18) < 4.5 || mod(hz, 18) < 4.5);
            if (lane && lane2) { cr = fxcol.accentA[0]; cg = fxcol.accentA[1]; cb = fxcol.accentA[2]; }
          }
          code = surfaceGlyph(matUse, hitFlag, shade, hx, hz, hitGx, hitGz, scn.seed, wall);
        }

        // Exponential distance haze toward the horizon glow.
        let hz2 = 1 - Math.exp(-tHit * sky.haze);
        if (hz2 > 0.92) hz2 = 0.92;
        if (hz2 > 0.002) {
          cr += (fog[0] - cr) * hz2; cg += (fog[1] - cg) * hz2; cb += (fog[2] - cb) * hz2;
        }
        if (cr > 255) cr = 255; else if (cr < 0) cr = 0;
        if (cg > 255) cg = 255; else if (cg < 0) cg = 0;
        if (cb > 255) cb = 255; else if (cb < 0) cb = 0;
        chars[idx] = code === 32 ? 32 : code; colors[idx] = code === 32 ? 0 : U.packRGB(cr, cg, cb);
      }
    }
    R.stats.rays = cols * rows; R.stats.hits = hits;
  };

  // Overlay helper used by gates / aircraft / particles. Depth-tested.
  R.plot = function (c, r, code, packed, z) {
    c |= 0; r |= 0;
    if (c < 0 || c >= R.cols || r < 0 || r >= R.rows) return;
    const i = c + r * R.cols;
    if (z !== undefined && z >= R.depth[i]) return;
    R.chars[i] = code; R.colors[i] = packed;
    if (z !== undefined) R.depth[i] = z;
  };
  R.plotHud = function (c, r, code, packed) {
    c |= 0; r |= 0;
    if (c < 0 || c >= R.cols || r < 0 || r >= R.rows) return;
    R.hudChars[c + r * R.cols] = code; R.hudColors[c + r * R.cols] = packed;
  };

  // ---------------------------------------------------------------------------
  // Canvas pass: colour-grouped text runs. Spaces never become their own runs.
  // ---------------------------------------------------------------------------
  function drawLayer(chars, colors, shadow) {
    const ctx = R.ctx, cols = R.cols, rows = R.rows, cellW = R.cellW, cellH = R.cellH;
    ctx.font = R.font;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    if (shadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 6, 12, 0.92)';
      ctx.shadowBlur = Math.max(2, R.fontPx * 0.24);
      ctx.shadowOffsetX = 1.2; ctx.shadowOffsetY = 1.4;
    }
    let runs = 0;
    for (let r = 0; r < rows; r++) {
      const base = r * cols;
      const y = r * cellH + R.baseline;
      let c = 0;
      while (c < cols) {
        const i0 = base + c;
        const col = colors[i0];
        if (col === 0) { c++; continue; }
        let j = c + 1;
        while (j < cols) {
          const i = base + j;
          if (colors[i] !== col && chars[i] !== 32) break;
          j++;
        }
        let e = j;
        while (e > c && chars[base + e - 1] === 32) e--;
        if (e > c) {
          let s = '';
          for (let m = c; m < e; m++) {
            const cc = chars[base + m];
            s += cc === 32 ? ' ' : ASCII[cc] || ' ';
          }
          ctx.fillStyle = R.cssColor(col);
          ctx.fillText(s, c * cellW, y);
          runs++;
        }
        c = j;
      }
    }
    if (shadow) ctx.restore();
    R.stats.runs = runs;
  }
  R.drawScene = function () {
    const ctx = R.ctx;
    ctx.clearRect(0, 0, R.cssW, R.cssH);
    drawLayer(R.chars, R.colors, false);
  };
  R.drawHud = function () {
    drawLayer(R.hudChars, R.hudColors, true);
  };

  HZN.Renderer.paintSky = paintSky;
})();
