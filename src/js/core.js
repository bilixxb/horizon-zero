/* HORIZON ZERO — core constants, math, noise and formatting.
 * Everything rendered by the flight computer is pure printable ASCII (0x20–0x7E). */
(function () {
  'use strict';
  const HZN = (window.HZN = window.HZN || {});
  const U = (HZN.U = {});

  U.CELL = 20;          // world column size in metres
  U.CHUNK = 24;         // cells per chunk edge (24 × 20 = 480 m)
  U.CHUNK_M = U.CELL * U.CHUNK;
  U.RENDER_DIST = 2360;
  U.CHUNK_RADIUS = 5;   // 11 × 11 chunks around the aircraft
  U.VERSION = '1.0.0';

  // Material ids shared by every sector generator and the rasteriser.
  U.M = {
    WATER: 0, GRASS: 1, FOREST: 2, SAND: 3, ROCK: 4, SNOW: 5, FIELD: 6,
    FIELD2: 7, ROAD: 8, PARK: 9, ICE: 10, DUNE: 11, CANYON_A: 12,
    CANYON_B: 13, CANYON_C: 14, CANYON_D: 15, BLD_GLASS: 16,
    BLD_STEEL: 17, BLD_CONC: 18, BLD_COPPER: 19, BLD_OBSID: 20,
    BLD_LIGHT: 21, BRIDGE: 22, PLAZA: 23, GRAVEL: 24
  };
  U.F = {
    BUILDING: 1, BRIDGE: 2, TREE: 4, WATER: 8, ROAD: 16, FIELD: 32, ICE: 64
  };

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.saturate = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  U.smoothstep = (a, b, x) => {
    const t = U.saturate((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  U.mix = (a, b, t) => a + (b - a) * t;
  U.mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  U.mod = (a, n) => ((a % n) + n) % n;
  U.damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
  U.wrapAngle = (a) => {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  };
  U.wrapDeg = (d) => {
    d = ((d + 180) % 360 + 360) % 360 - 180;
    return d;
  };

  U.hex = (h) => {
    if (Array.isArray(h)) return h;
    const s = h.replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  };

  // 15-bit colour for the character buffer (5 bits per channel).
  U.packRGB = (r, g, b) => {
    r = r < 0 ? 0 : r > 255 ? 255 : r | 0;
    g = g < 0 ? 0 : g > 255 ? 255 : g | 0;
    b = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    return ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  };
  U.pack = (c) => U.packRGB(c[0], c[1], c[2]);

  // ---------------------------------------------------------------------------
  // Deterministic hashing + value noise (no allocations in the hot paths).
  // ---------------------------------------------------------------------------
  U.hash2 = (x, y, seed) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 144665);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  U.hash3 = (x, y, z) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  U.vnoise = (x, z, seed) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = U.hash2(ix, iz, seed), b = U.hash2(ix + 1, iz, seed);
    const c = U.hash2(ix, iz + 1, seed), d = U.hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };

  U.fbm = (x, z, oct, seed, lac, gain) => {
    lac = lac || 2.02; gain = gain || 0.5;
    let sum = 0, amp = 1, norm = 0, px = x, pz = z;
    for (let i = 0; i < oct; i++) {
      sum += amp * U.vnoise(px, pz, seed + i * 101);
      norm += amp;
      px = px * lac + 17.31; pz = pz * lac - 9.73;
      amp *= gain;
    }
    return sum / norm;
  };

  U.ridged = (x, z, oct, seed) => {
    let sum = 0, amp = 1, norm = 0, px = x, pz = z;
    for (let i = 0; i < oct; i++) {
      let n = U.vnoise(px, pz, seed + i * 73);
      n = 1 - Math.abs(n * 2 - 1);
      sum += amp * n * n; norm += amp;
      px = px * 2.07 + 11.3; pz = pz * 2.07 + 3.1;
      amp *= 0.52;
    }
    return sum / norm;
  };

  // 4×4 ordered dither, values 0..15.
  U.BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // ---------------------------------------------------------------------------
  // Number formatting for the flight computer. Speed is stored as ln(v / 1 m/s)
  // so even absurd acceleration keeps producing valid numbers.
  // ---------------------------------------------------------------------------
  U.fmtInt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  U.fmtFixed = (n, digits) => {
    if (!isFinite(n)) return '---';
    return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  };
  U.fmtSpeedKmh = (kmh, wide) => {
    if (!isFinite(kmh)) return '---';
    if (kmh >= 1e6) return kmh.toExponential(2).toUpperCase();
    if (kmh >= 100000) return U.fmtInt(kmh);
    return wide ? U.fmtFixed(kmh, 1) : kmh.toFixed(1);
  };
  U.fmtMach = (m) => {
    if (!isFinite(m)) return '---';
    if (m >= 10000) return m.toExponential(2).toUpperCase();
    if (m >= 100) return m.toFixed(1);
    if (m >= 10) return m.toFixed(2);
    return m.toFixed(3);
  };
  // Scientific notation from a natural log value, without evaluating exp().
  U.fmtExpFromLn = (lnVal, digits) => {
    const log10 = lnVal / Math.LN10;
    let exp = Math.floor(log10);
    const mant = Math.pow(10, log10 - exp);
    return mant.toFixed(digits === undefined ? 2 : digits) + 'E+' + String(exp).padStart(2, '0');
  };
  U.fmtTime = (sec) => {
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  };
  U.fmtDist = (m) => {
    if (m >= 10000) return (m / 1000).toFixed(1) + 'KM';
    if (m >= 1000) return (m / 1000).toFixed(2) + 'KM';
    return String(Math.max(0, Math.round(m))).padStart(4, '0') + 'M';
  };
  U.pad = (s, n, right) => {
    s = String(s);
    if (s.length >= n) return s.slice(0, n);
    return right ? s.padEnd(n, ' ') : s.padStart(n, ' ');
  };
  U.padCenter = (s, n) => {
    s = String(s);
    if (s.length >= n) return s.slice(0, n);
    const left = Math.floor((n - s.length) / 2);
    return ' '.repeat(left) + s + ' '.repeat(n - s.length - left);
  };
  U.chr = (code) => String.fromCharCode(code);

  // localStorage can throw in private / file contexts: always guard it.
  U.store = {
    load() {
      try { return JSON.parse(localStorage.getItem('horizon-zero.progress.v1') || '{}') || {}; }
      catch (e) { return {}; }
    },
    save(data) {
      try { localStorage.setItem('horizon-zero.progress.v1', JSON.stringify(data)); } catch (e) {}
    }
  };

  U.rgbCss = (rgb) => 'rgb(' + (rgb[0] | 0) + ',' + (rgb[1] | 0) + ',' + (rgb[2] | 0) + ')';
})();
