/* HORIZON ZERO — infinite streaming voxel/heightfield world. */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U;
  const CHUNK = U.CHUNK, CELL = U.CELL, RADIUS = U.CHUNK_RADIUS;

  const W = (HZN.World = {
    scn: null,
    chunks: new Map(),
    centerCX: 0,
    centerCZ: 0,
    generated: 0,
    // Cached result of sample() — valid until the next call.
    top: 0, base: 0, mat: 0, flag: 0
  });

  W.key = (cx, cz) => cx * 100000 + cz;
  W.ensure = function (scn, px, pz) {
    if (W.scn !== scn) {
      W.scn = scn;
      W.chunks.clear();
      W.centerCX = 1e9;
    }
    const pcx = Math.floor(px / U.CHUNK_M), pcz = Math.floor(pz / U.CHUNK_M);
    // A large jump (teleport / reset) invalidates the streamed set.
    if (Math.abs(pcx - W.centerCX) > 4 || Math.abs(pcz - W.centerCZ) > 4) {
      W.chunks.clear();
    }
    W.centerCX = pcx; W.centerCZ = pcz;
    let added = 0;
    for (let dz = -RADIUS; dz <= RADIUS; dz++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const cx = pcx + dx, cz = pcz + dz;
        const k = cx * 100000 + cz;
        if (!W.chunks.has(k)) {
          const c = HZN.emptyChunk();
          scn.genChunk(scn, cx, cz, c);
          W.chunks.set(k, c);
          added++;
        }
      }
    }
    W.generated += added;
    return added;
  };

  W.unloadFar = function (px, pz) {
    const pcx = Math.floor(px / U.CHUNK_M), pcz = Math.floor(pz / U.CHUNK_M);
    if (W.chunks.size < 220) return;
    for (const [k, c] of W.chunks) {
      const cx = Math.floor(k / 100000);
      const cz = k - cx * 100000;
      if (Math.abs(cx - pcx) > RADIUS + 3 || Math.abs(cz - pcz) > RADIUS + 3) W.chunks.delete(k);
    }
  };

  W.chunkAtCell = function (gx, gz) {
    const cx = Math.floor(gx / CHUNK), cz = Math.floor(gz / CHUNK);
    return W.chunks.get(cx * 100000 + cz);
  };

  // Reads the column under a world point into W.top/base/mat/flag.
  W.sample = function (x, z) {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
    const cx = Math.floor(gx / CHUNK), cz = Math.floor(gz / CHUNK);
    const ch = W.chunks.get(cx * 100000 + cz);
    if (!ch) {
      W.top = 0; W.base = -6; W.mat = U.M.WATER; W.flag = U.F.WATER;
      return W;
    }
    const i = (gx - cx * CHUNK) + (gz - cz * CHUNK) * CHUNK;
    W.top = ch.top[i]; W.base = ch.base[i]; W.mat = ch.mat[i]; W.flag = ch.flag[i];
    return W;
  };
  W.topAt = (x, z) => W.sample(x, z).top;
  W.baseAt = (x, z) => W.sample(x, z).base;
  W.matAt = (x, z) => W.sample(x, z).mat;
  W.flagAt = (x, z) => W.sample(x, z).flag;

  W.maxTop = function (x, z, r) {
    let m = W.topAt(x, z);
    if (!r) return m;
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI * 0.25;
      const t = W.topAt(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
      if (t > m) m = t;
    }
    return m;
  };
  W.minTop = function (x, z, r) {
    let m = W.topAt(x, z);
    if (!r) return m;
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI * 0.25;
      const t = W.topAt(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
      if (t < m) m = t;
    }
    return m;
  };
  // Used for the HUD radar: a handful of range rings / cardinal altitudes.
  W.neighborhood = function (x, z, radius) {
    let hi = -1e9, lo = 1e9;
    for (let a = 0; a < 16; a++) {
      const ang = a * Math.PI / 8;
      for (let k = 1; k <= 3; k++) {
        const r = radius * k / 3;
        const t = W.topAt(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
        if (t > hi) hi = t;
        if (t < lo) lo = t;
      }
    }
    return { hi, lo };
  };
})();
