/* HORIZON ZERO — sectors, palettes and procedural chunk generators. */
(function () {
  'use strict';
  const HZN = window.HZN;
  const U = HZN.U, M = U.M, F = U.F;
  const { fbm, vnoise, ridged, hash2, clamp, smoothstep, mod } = U;

  const BASE_MAT = {
    WATER: '#3f7f96', GRASS: '#658b53', FOREST: '#365a3e', SAND: '#c4aa79',
    ROCK: '#817a70', SNOW: '#d8dcd5', FIELD: '#b9a05e', FIELD2: '#7f9e58',
    ROAD: '#6c6a64', PARK: '#8ba061', ICE: '#8fbfcc', DUNE: '#c69969',
    CANYON_A: '#a45e4e', CANYON_B: '#c17a52', CANYON_C: '#d2a16d', CANYON_D: '#744c4c',
    BLD_GLASS: '#547c90', BLD_STEEL: '#7d8794', BLD_CONC: '#a19382',
    BLD_COPPER: '#a2634b', BLD_OBSID: '#3f475e', BLD_LIGHT: '#c1b49f',
    BRIDGE: '#827671', PLAZA: '#9b9589', GRAVEL: '#8c8478'
  };
  function mats(overrides) {
    const arr = new Array(25);
    for (let i = 0; i < arr.length; i++) arr[i] = [128, 128, 128];
    for (const k in BASE_MAT) arr[M[k]] = U.hex(BASE_MAT[k]);
    if (overrides) for (const k in overrides) arr[M[k]] = U.hex(overrides[k]);
    return arr;
  }
  function emptyChunk() {
    const n = U.CHUNK * U.CHUNK;
    return { top: new Int16Array(n), base: new Int16Array(n), mat: new Uint8Array(n), flag: new Uint8Array(n) };
  }
  function put(out, i, top, base, mat, flag) {
    out.top[i] = Math.round(top);
    out.base[i] = Math.round(base);
    out.mat[i] = mat;
    out.flag[i] = flag;
  }

  // ===========================================================================
  // 01 — AURELIA / AURELIA CITY (river megacity at dusk)
  // ===========================================================================
  const riverX = (z) => 260 * Math.sin(z * 0.00105) + 85 * Math.sin(z * 0.0027 + 1.1) + 20 * Math.sin(z * 0.0063);
  const RIVER_HALF = 48;
  const cityRawBase = (x, z, seed) => 11 + (fbm(x * 0.00082 + 3, z * 0.00082 - 7, 3, seed + 11) - 0.34) * 15;

  function genCity(scn, cx, cz, out) {
    const seed = scn.seed;
    const lots = new Array(9);
    const lotInfo = (li, lj, gx) => {
      const k = li * 3 + lj;
      if (lots[k]) return lots[k];
      const lx = cx * 3 + li, lz = cz * 3 + lj;
      const sx = lx * 8, sz = lz * 8;
      const centerX = sx * U.CELL + 90, centerZ = sz * U.CELL + 90;
      const h = hash2(lx, lz, seed + 71);
      const h2 = hash2(lx, lz, seed + 83);
      const h3 = hash2(lx, lz, seed + 97);
      // River corridor stays clean; skyscrapers rise on both embankments.
      let wet = false;
      for (let a = -1; a <= 1; a++) {
        for (let b = -1; b <= 1; b++) {
          const px = centerX + a * 48, pz = centerZ + b * 48;
          if (Math.abs(px - riverX(pz)) < RIVER_HALF + 34) { wet = true; }
        }
      }
      const dd = Math.hypot(centerX - 20, (centerZ - 300) * 0.78);
      let dens = clamp(1 - dd / 3700, 0.02, 1);
      dens += (vnoise(centerX * 0.00135 + 9, centerZ * 0.00135 - 4, seed + 37) - 0.5) * 0.26;
      dens = clamp(dens, 0, 1);
      const prox = clamp(1 - Math.hypot(centerX - 730, centerZ - 1050) / 520, 0, 1);
      const riverProx = clamp(1 - (Math.abs(centerX - riverX(centerZ)) - RIVER_HALF) / 300, 0, 1);
      let H = 23 + Math.pow(h, 1.8) * (98 + 525 * Math.pow(dens, 1.7)) + Math.pow(h2, 4) * 170 * dens + prox * 150 * h + riverProx * (42 + 165 * h);
      let size = 5;
      if (dens < 0.14 && h2 < 0.46) size = 0;
      else if (dens > 0.4 && h2 > 0.62) size = 3;
      else if (dens > 0.7 && h2 > 0.86) size = 7;
      // The landmark: AURELIA SPIRE at lot (4, 6).
      let spire = false;
      if (lx === 4 && lz === 6) { spire = true; size = 3; H = 594; dens = 1; }
      if (lx === 4 && lz === 7 && h > 0.35) H = Math.max(H, 320 + h * 90);
      // Material palette shifts from pale masonry at the edge to glass + obsidian downtown.
      let mat;
      const mr = hash2(lx, lz, seed + 131);
      if (spire) mat = M.BLD_GLASS;
      else if (dens > 0.5) {
        mat = mr < 0.34 ? M.BLD_GLASS : mr < 0.58 ? M.BLD_OBSID : mr < 0.78 ? M.BLD_STEEL : mr < 0.91 ? M.BLD_COPPER : M.BLD_LIGHT;
      } else {
        mat = mr < 0.3 ? M.BLD_CONC : mr < 0.55 ? M.BLD_LIGHT : mr < 0.72 ? M.BLD_COPPER : mr < 0.88 ? M.BLD_STEEL : M.BLD_GLASS;
      }
      const info = {
        size, H, mat, dens, spire, wet, h, h2, h3,
        park: !spire && (h2 > 0.84 || (dens < 0.12 && h2 > 0.35)),
        tiered: dens > 0.36 || spire,
        cut: size === 5 ? h3 > 0.54 : size === 3 ? h3 > 0.6 : false
      };
      lots[k] = info;
      return info;
    };

    for (let iz = 0; iz < U.CHUNK; iz++) {
      for (let ix = 0; ix < U.CHUNK; ix++) {
        const i = ix + iz * U.CHUNK;
        const gx = cx * U.CHUNK + ix, gz = cz * U.CHUNK + iz;
        const x = (gx + 0.5) * U.CELL, z = (gz + 0.5) * U.CELL;
        const rx = riverX(z);
        const rawBase = cityRawBase(x, z, seed);
        const rd = Math.abs(x - rx);
        const lower = smoothstep(RIVER_HALF + 48, RIVER_HALF - 8, rd);
        const ground = rawBase - lower * (rawBase + 7.5);
        const lx = Math.floor(gx / 8), lz = Math.floor(gz / 8);
        const gx8 = mod(gx, 8), gz8 = mod(gz, 8);
        const road = gx8 === 0 || gz8 === 0;
        if (road) {
          if (ground < 1.4) {
            // Elevated bridge deck over the river.
            const deck = Math.max(rawBase + 3.8, 8.5);
            put(out, i, deck, rawBase, M.BRIDGE, F.BRIDGE | F.ROAD);
          } else {
            put(out, i, ground + 0.8, ground, M.ROAD, F.ROAD);
          }
          continue;
        }
        if (ground < 0.25) {
          put(out, i, 0, ground, M.WATER, F.WATER);
          continue;
        }
        const li = ix >> 3, lj = iz >> 3;
        const lot = lotInfo(li, lj, gx);
        const lix = gx8, liz = gz8;
        let cellMat = lot.mat, isB = false, hCell = ground;
        if (!lot.wet && lot.size > 0) {
          const hi = 4 + (lot.size >> 1), lo = 4 - (lot.size >> 1);
          if (lix >= lo && lix <= hi && liz >= lo && liz <= hi) {
            isB = true;
            const cut = (lix === lo || lix === hi) && (liz === lo || liz === hi) && lot.cut;
            if (cut) isB = false;
            else {
              const outer = lix === lo || lix === hi || liz === lo || liz === hi;
              const core = lix === 4 && liz === 4;
              const inner = lix >= lo + 1 && lix <= hi - 1 && liz >= lo + 1 && liz <= hi - 1;
              let k = 1;
              if (lot.spire) {
                k = core ? 1.0 : outer ? 0.68 : inner ? 0.84 : 0.76;
              } else if (lot.tiered) {
                k = core ? 1.09 : outer ? 0.76 : inner ? 0.94 : 0.86;
              } else {
                k = outer ? 0.93 : core ? 1.04 : 1.0;
              }
              // A roof-top crown / parapet variation on ordinary blocks.
              if (!lot.spire && !lot.tiered && hash2(gx, gz, seed + 177) > 0.86) k += 0.06;
              hCell = rawBase + lot.H * k + (lot.spire && core ? 34 : 0);
            }
          }
        }
        if (isB) {
          put(out, i, hCell, rawBase, cellMat, F.BUILDING);
        } else if (ground < 2.7 && rd < RIVER_HALF + 27) {
          put(out, i, ground, ground, M.PLAZA, 0);
        } else if (lot.park) {
          const th = hash2(gx, gz, seed + 193);
          if (th > 0.42) put(out, i, ground + 6 + th * 11, ground, M.FOREST, F.TREE);
          else put(out, i, ground, ground, M.PARK, 0);
        } else {
          // Courtyards around the footprints: plazas with planted trees.
          if ((lix === 2 || lix === 6 || liz === 2 || liz === 6) && hash2(gx, gz, seed + 211) > 0.7) {
            put(out, i, ground + 4 + hash2(gx, gz, seed + 213) * 5, ground, M.FOREST, F.TREE);
          } else {
            put(out, i, ground, ground, (lix + liz) & 1 ? M.PLAZA : M.PARK, 0);
          }
        }
      }
    }
  }

  // ===========================================================================
  // 02 — VERDANT DRIFT / PLAINS (patchwork farmland, forests, lakes, foothills)
  // ===========================================================================
  function genPlains(scn, cx, cz, out) {
    const seed = scn.seed;
    const CA = Math.cos(0.42), SA = Math.sin(0.42);
    for (let iz = 0; iz < U.CHUNK; iz++) {
      for (let ix = 0; ix < U.CHUNK; ix++) {
        const i = ix + iz * U.CHUNK;
        const gx = cx * U.CHUNK + ix, gz = cz * U.CHUNK + iz;
        const x = (gx + 0.5) * U.CELL, z = (gz + 0.5) * U.CELL;
        const large = fbm(x * 0.00062 + 3, z * 0.00062, 4, seed + 11);
        const det = fbm(x * 0.0022, z * 0.0022, 3, seed + 23);
        let h = (large - 0.48) * 190 + (det - 0.5) * 22 + 9;
        const lakeN = fbm(x * 0.00086 + 71, z * 0.00086 - 13, 3, seed + 37);
        const lowH = smoothstep(0.57, 0.68, lakeN);
        h -= lowH * 86;
        const mountN = fbm(x * 0.00033 + 3, z * 0.00033 + 9, 4, seed + 51);
        const ridge = ridged(x * 0.00046, z * 0.00046, 4, seed + 61);
        const mountain = smoothstep(0.52, 0.73, mountN) * (0.5 + 0.5 * ridge);
        h += mountain * 365;
        if (h < 0) {
          put(out, i, 0, Math.min(-1, h), M.WATER, F.WATER);
          continue;
        }
        if (h < 7) {
          put(out, i, h, h, M.SAND, 0);
          continue;
        }
        if (h > 188) {
          put(out, i, h, h, M.SNOW, 0);
          continue;
        }
        if (mountain > 0.32 || h > 128) {
          put(out, i, h, h, h > 95 && det > 0.56 ? M.SNOW : M.ROCK, 0);
          continue;
        }
        // Patchwork fields, rotated 24° against the world grid.
        const u = x * CA - z * SA, v = x * SA + z * CA;
        const fi = Math.floor(u / 72), fj = Math.floor(v / 114);
        const region = vnoise(x * 0.00055 + 31, z * 0.00055 - 17, seed + 91);
        const fh = hash2(fi, fj, seed + 97);
        const flatEnough = h < 86 && lowH < 0.1;
        if (flatEnough && region > 0.33 && fh < 0.83) {
          let m = fh < 0.34 ? M.FIELD : fh < 0.65 ? M.FIELD2 : M.PARK;
          const terrace = (fj & 1) * 1.1 + (fi & 1) * 0.5;
          put(out, i, h + terrace, h, m, F.FIELD);
          continue;
        }
        const treeN = fbm(x * 0.0026 + 5, z * 0.0026, 3, seed + 73);
        if (treeN > 0.56 && lowH < 0.35) {
          const th = 8 + hash2(gx, gz, seed + 113) * 10;
          put(out, i, h + th, h, M.FOREST, F.TREE);
        } else {
          put(out, i, h, h, treeN > 0.5 ? M.PARK : M.GRASS, 0);
        }
      }
    }
  }

  // ===========================================================================
  // 03 — CRIMSON MESA / DESERT (terraced sandstone, dry washes)
  // ===========================================================================
  function genDesert(scn, cx, cz, out) {
    const seed = scn.seed;
    for (let iz = 0; iz < U.CHUNK; iz++) {
      for (let ix = 0; ix < U.CHUNK; ix++) {
        const i = ix + iz * U.CHUNK;
        const gx = cx * U.CHUNK + ix, gz = cz * U.CHUNK + iz;
        const x = (gx + 0.5) * U.CELL, z = (gz + 0.5) * U.CELL;
        const big = fbm(x * 0.00047 + 3, z * 0.00047 - 8, 4, seed + 5);
        const ridge = ridged(x * 0.00074 + 13, z * 0.00074, 4, seed + 21);
        let raw = (big - 0.44) * 300 + (ridge - 0.38) * 92 + 34;
        // A sinuous dry wash cuts through the mesas.
        const wash = Math.abs(x - (230 * Math.sin(z * 0.0009) + 65 * Math.sin(z * 0.0023 + 1)));
        const washW = 125 + 35 * Math.sin(z * 0.0037);
        raw -= (1 - smoothstep(washW * 0.35, washW, wash)) * 82;
        // Strata terraces: broad flat tops separated by steep banded cliffs.
        const step = 36;
        const q = Math.floor(raw / step);
        const f = raw - q * step;
        let h = q * step + step * smoothstep(0.6, 1, f);
        h += (fbm(x * 0.0032, z * 0.0032, 3, seed + 29) - 0.5) * 7;
        if (h < 4) {
          const dune = 4 + 6 * fbm(x * 0.0055 + 2, z * 0.002 + 7, 2, seed + 41);
          put(out, i, dune, dune, M.DUNE, 0);
          continue;
        }
        const band = mod(Math.floor(h / 26), 5);
        let m = band === 0 ? M.CANYON_A : band === 1 ? M.CANYON_B : band === 2 ? M.CANYON_C : band === 3 ? M.CANYON_A : M.CANYON_D;
        const grain = hash2(gx, gz, seed + 57);
        if (h < 36 && grain > 0.55) m = M.DUNE;
        else if (h > 190 && band === 2) m = M.CANYON_C;
        else if (grain > 0.955) m = M.CANYON_D;
        else if (grain < 0.035 && peakTall(x, z, seed)) m = M.CANYON_B;
        put(out, i, h, h, m, 0);
      }
    }
  }
  function peakTall(x, z, seed) { return fbm(x * 0.003, z * 0.003, 2, seed + 91) > 0.55; }

  // ===========================================================================
  // 04 — PELAGIC BLUE / ARCHIPELAGO (bright ocean, sandbanks, islands, palms)
  // ===========================================================================
  function genCoast(scn, cx, cz, out) {
    const seed = scn.seed;
    for (let iz = 0; iz < U.CHUNK; iz++) {
      for (let ix = 0; ix < U.CHUNK; ix++) {
        const i = ix + iz * U.CHUNK;
        const gx = cx * U.CHUNK + ix, gz = cz * U.CHUNK + iz;
        const x = (gx + 0.5) * U.CELL, z = (gz + 0.5) * U.CELL;
        const isl = fbm(x * 0.00048 + 17, z * 0.00048 - 6, 4, seed + 7);
        const warp = fbm(x * 0.0014 - 3, z * 0.0014 + 11, 3, seed + 23) - 0.5;
        const detail = fbm(x * 0.003, z * 0.003, 3, seed + 31);
        let raw = (isl - 0.615 + warp * 0.11) * 1250 + (detail - 0.5) * 38 + 10;
        if (raw < 0) {
          put(out, i, 0, Math.min(-1, raw), M.WATER, F.WATER);
          continue;
        }
        if (raw < 9) {
          put(out, i, raw, raw, M.SAND, 0);
          continue;
        }
        if (raw > 160) {
          put(out, i, raw, raw, raw > 215 ? M.ROCK : M.GRASS, 0);
          continue;
        }
        const palm = fbm(x * 0.003, z * 0.003, 3, seed + 53);
        if (raw > 24 && palm > 0.55) {
          const th = 7 + hash2(gx, gz, seed + 71) * 9;
          put(out, i, raw + th, raw, palm > 0.64 ? M.FOREST : M.GRASS, F.TREE);
        } else {
          put(out, i, raw, raw, raw < 21 ? M.SAND : (palm > 0.47 ? M.PARK : M.GRASS), 0);
        }
      }
    }
  }

  // ===========================================================================
  // 05 — FROSTSPINE / ICE (jagged alpine ridges, glaciers, frozen sea, aurora)
  // ===========================================================================
  function genIce(scn, cx, cz, out) {
    const seed = scn.seed;
    for (let iz = 0; iz < U.CHUNK; iz++) {
      for (let ix = 0; ix < U.CHUNK; ix++) {
        const i = ix + iz * U.CHUNK;
        const gx = cx * U.CHUNK + ix, gz = cz * U.CHUNK + iz;
        const x = (gx + 0.5) * U.CELL, z = (gz + 0.5) * U.CELL;
        const big = fbm(x * 0.00048 + 6, z * 0.00048 - 3, 4, seed + 11);
        const ridge = ridged(x * 0.00105 + 4, z * 0.00105 + 8, 4, seed + 19);
        const glacier = fbm(x * 0.00078 + 21, z * 0.00078, 3, seed + 29);
        let h = (big - 0.43) * 205 + Math.pow(ridge, 1.55) * 245 - 18;
        // Broad U-shaped glacial valleys.
        const valley = smoothstep(0.5, 0.72, glacier);
        h = h * (0.48 + 0.52 * (1 - valley)) - valley * 22 + 22;
        const detail = fbm(x * 0.004, z * 0.004, 2, seed + 37);
        h += (detail - 0.5) * 17;
        if (h < 0) {
          const depth = Math.min(-1, h);
          // Pressure ridges in the frozen sea.
          const fissure = hash2(gx, gz, seed + 47) > 0.93 ? 2.4 : 0;
          put(out, i, fissure, depth, M.ICE, F.WATER | F.ICE);
          continue;
        }
        if (h > 190) {
          const bare = ridge > 0.62 && detail > 0.5;
          put(out, i, h, h, bare ? M.ROCK : M.SNOW, 0);
          continue;
        }
        if (h < 16) {
          put(out, i, h, h, h < 8 ? M.ICE : M.SNOW, h < 8 ? F.ICE : 0);
          continue;
        }
        if (glacier > 0.56 && h < 96 && ridge < 0.48) {
          put(out, i, h, h, M.ICE, F.ICE);
        } else {
          put(out, i, h, h, detail > 0.6 && h > 118 ? M.ROCK : (ridge > 0.64 && h > 72 ? M.ROCK : M.SNOW), 0);
        }
      }
    }
  }

  // ===========================================================================
  // SECTOR DEFINITIONS
  // ===========================================================================
  const scenarios = [
    {
      id: 'city', index: '01', code: 'AURELIA', cn: '奥蕾莉亚', sub: '暮光都会',
      desc: '在赤霞与钢铁之间穿行。沿奥蕾莉亚河飞向中枢尖塔，楼群与灯火在两舷依次拉开。',
      tags: ['MEGACITY', 'RIVER RUN', 'DUSK'],
      stats: { weather: 'DUSK / CLEAR', temp: '24°C', wind: 'SW 14 KT', ceiling: '650 M' },
      seed: 2087, kind: 'city', genChunk: genCity,
      startS: -1240, gateSpacing: 580, gateRadius: 42, gateAlt: 252,
      titleYawOffset: -0.16, titleRoll: 0.055,
      path(s) { return { x: riverX(s), z: s }; },
      gateAltAt(s) { return 286 + 30 * Math.sin(s * 0.0021) + 12 * Math.sin(s * 0.0053 + 2.0); },
      mats: mats({
        WATER: '#2e617d', GRASS: '#4f775c', FOREST: '#315344', SAND: '#88756a',
        ROCK: '#696579', ROAD: '#303542', PARK: '#54765b', PLAZA: '#6f6c70',
        BLD_GLASS: '#326b86', BLD_STEEL: '#5e6878', BLD_CONC: '#8e786a',
        BLD_COPPER: '#aa6447', BLD_OBSID: '#2b3048', BLD_LIGHT: '#ad9d8e', BRIDGE: '#75605a'
      }),
      sky: {
        top: '#070b20', mid: '#38285f', horizon: '#ff744a', fog: '#b96f6f', glow: '#ffbc72',
        sun: '#fff0c4', cloudLit: '#ffac7a', cloudShade: '#534682',
        cloudAmt: 0.50, cloudThresh: 0.535, cloudScale: 0.00052, cloudSpeed: 13, cloudSeed: 311,
        stars: false, aurora: false, haze: 0.00047, ambient: 0.47, diffuse: 1.12
      },
      sun: { az: -4, el: 6.5, radius: 0.019 },
      light: { ambient: 0.46, diffuse: 1.12 },
      fx: {
        windowWarm: '#ffbd78', windowCool: '#8ee7ef', windowDark: '#10192d',
        waterSpec: '#ffd7a4', waterCool: '#8dcfe2', waterShallow: '#52a0aa',
        accentA: '#ffb15c', accentB: '#73e8e0'
      },
      hud: { main: '#8ee9e0', accent: '#ffac63', dim: '#7c8a9e', bone: '#f2eadb', warn: '#ff6252', ok: '#9ce879' }
    },
    {
      id: 'plains', index: '02', code: 'VERDANT DRIFT', cn: '翠野平原', sub: '金色农田与湖泊',
      desc: '麦浪、林带与镜面湖泊在晨光中铺展。贴着地平线飞行，把方格田野拉成一条流线。',
      tags: ['FARMLAND', 'LOW ALTITUDE', 'DAWN'],
      stats: { weather: 'DAWN / CLEAR', temp: '18°C', wind: 'NW 06 KT', ceiling: 'UNLIMITED' },
      seed: 137, kind: 'plains', genChunk: genPlains,
      startS: -1320, gateSpacing: 680, gateRadius: 54,
      titleYawOffset: 0.17, titleRoll: 0.04,
      path(s) { return { x: 175 * Math.sin(s * 0.0011) + 70 * Math.sin(s * 0.0029 + 0.7), z: s * 0.985 }; },
      gateAltAt(s) { return 64 + 16 * Math.sin(s * 0.0019) + 7 * Math.sin(s * 0.0047); },
      mats: mats({
        WATER: '#4c8ba3', GRASS: '#598345', FOREST: '#2f523c', SAND: '#c9b58b',
        ROCK: '#918777', SNOW: '#e6e3d9', FIELD: '#c39d4e', FIELD2: '#7e9f53',
        PARK: '#91a45a', ROAD: '#837c6f', PLAZA: '#a59a82'
      }),
      sky: {
        top: '#162449', mid: '#6a74a6', horizon: '#ffb578', fog: '#f0aa82', glow: '#ffcb80',
        sun: '#fff1ca', cloudLit: '#ffd8c0', cloudShade: '#736c92',
        cloudAmt: 0.60, cloudThresh: 0.52, cloudScale: 0.00044, cloudSpeed: 10, cloudSeed: 161,
        stars: false, aurora: false, haze: 0.00045, ambient: 0.42, diffuse: 1.18
      },
      sun: { az: -15, el: 12.5, radius: 0.019 },
      light: { ambient: 0.42, diffuse: 1.18 },
      fx: {
        windowWarm: '#ffe7ad', windowCool: '#d4eff1', windowDark: '#2a3032',
        waterSpec: '#ffd2a4', waterCool: '#b3e2e8', waterShallow: '#6fb1aa',
        accentA: '#ffc36c', accentB: '#9ee3c2'
      },
      hud: { main: '#a9e8c3', accent: '#ffbd6d', dim: '#8b95a0', bone: '#f4ecdc', warn: '#ff6b58', ok: '#b9e87a' }
    },
    {
      id: 'desert', index: '03', code: 'CRIMSON MESA', cn: '赤岩台地', sub: '风蚀峡谷与石林',
      desc: '越过层层抬升的砂岩台地，沿着干涸河床切出的峡谷低飞。热浪让远山像被刀刻过。',
      tags: ['SANDSTONE', 'CANYON', 'HIGH NOON'],
      stats: { weather: 'CLEAR / DRY', temp: '39°C', wind: 'E 11 KT', ceiling: '8 KM' },
      seed: 412, kind: 'desert', genChunk: genDesert,
      startS: -1240, gateSpacing: 640, gateRadius: 52,
      titleYawOffset: -0.18, titleRoll: 0.045,
      path(s) { return { x: 215 * Math.sin(s * 0.00086) + 70 * Math.sin(s * 0.0022 + 1.1), z: s }; },
      gateAltAt(s) { return 98 + 22 * Math.sin(s * 0.0021) + 9 * Math.sin(s * 0.0053 + 1); },
      mats: mats({
        CANYON_A: '#a45040', CANYON_B: '#c87a45', CANYON_C: '#dea469', CANYON_D: '#754345',
        DUNE: '#dc9f65', ROCK: '#985f50', GRASS: '#8b8b56', SAND: '#d8ac78', GRAVEL: '#a37563'
      }),
      sky: {
        top: '#145572', mid: '#5b99a9', horizon: '#f6cf9e', fog: '#edb486', glow: '#ffe0a3',
        sun: '#fff7dd', cloudLit: '#ffe8ca', cloudShade: '#b1919d',
        cloudAmt: 0.30, cloudThresh: 0.57, cloudScale: 0.00034, cloudSpeed: 8, cloudSeed: 433,
        stars: false, aurora: false, haze: 0.00058, ambient: 0.47, diffuse: 1.08
      },
      sun: { az: 25, el: 37, radius: 0.016 },
      light: { ambient: 0.46, diffuse: 1.08 },
      fx: {
        windowWarm: '#ffe2ac', windowCool: '#c9eef0', windowDark: '#35282c',
        waterSpec: '#ffe6ba', waterCool: '#9fd3d8', waterShallow: '#7bb0a9',
        accentA: '#ffbc6e', accentB: '#ffe6c1'
      },
      hud: { main: '#ffe0b5', accent: '#ff9e5d', dim: '#b59a94', bone: '#fff3e3', warn: '#ff5c4a', ok: '#e4d77d' }
    },
    {
      id: 'coast', index: '04', code: 'PELAGIC BLUE', cn: '翡翠群岛', sub: '碧海、浅滩与棕榈岛',
      desc: '翡翠色的浅滩环绕着火山岛链。海面在 ASCII 波光中起伏，穿过水色最透明的群岛走廊。',
      tags: ['ARCHIPELAGO', 'LAGOON', 'SEA BREEZE'],
      stats: { weather: 'SUNNY / HAZE', temp: '31°C', wind: 'NE 12 KT', ceiling: 'UNLIMITED' },
      seed: 843, kind: 'coast', genChunk: genCoast,
      startS: -1260, gateSpacing: 690, gateRadius: 56,
      titleYawOffset: 0.15, titleRoll: -0.035,
      path(s) { return { x: 240 * Math.sin(s * 0.00095) + 90 * Math.sin(s * 0.0026 + 0.5), z: s }; },
      gateAltAt(s) { return 86 + 15 * Math.sin(s * 0.002) + 8 * Math.sin(s * 0.0055 + 1.7); },
      mats: mats({
        WATER: '#2587a4', GRASS: '#65a467', FOREST: '#2e744f', SAND: '#f0dfb5',
        ROCK: '#8d8d80', PARK: '#8bb66c'
      }),
      sky: {
        top: '#1d5f91', mid: '#63afd0', horizon: '#c9ebdf', fog: '#a6dcd8', glow: '#fff3c7',
        sun: '#fffbe8', cloudLit: '#fff9ed', cloudShade: '#78a5c0',
        cloudAmt: 0.58, cloudThresh: 0.54, cloudScale: 0.00043, cloudSpeed: 12, cloudSeed: 877,
        stars: false, aurora: false, haze: 0.00038, ambient: 0.52, diffuse: 0.95
      },
      sun: { az: 31, el: 43, radius: 0.016 },
      light: { ambient: 0.5, diffuse: 0.98 },
      fx: {
        windowWarm: '#ffe9b5', windowCool: '#e4f7fa', windowDark: '#223841',
        waterSpec: '#fff9d9', waterCool: '#a8edf3', waterShallow: '#71dfcb',
        accentA: '#fff0b5', accentB: '#8debe3'
      },
      hud: { main: '#9ff5e4', accent: '#ffe6a3', dim: '#85aab5', bone: '#f7f8ee', warn: '#ff6e5e', ok: '#b7ef81' }
    },
    {
      id: 'ice', index: '05', code: 'FROSTSPINE', cn: '霜脊极境', sub: '极光、冰川与雪峰',
      desc: '在极夜中穿过冰川谷。月光勾出雪峰冷冽的骨线，极光像一条缓慢呼吸的绿色河流。',
      tags: ['ALPINE', 'GLACIER', 'AURORA'],
      stats: { weather: 'NIGHT / AURORA', temp: '-28°C', wind: 'N 07 KT', ceiling: 'UNLIMITED' },
      seed: 1201, kind: 'ice', genChunk: genIce,
      startS: -1300, gateSpacing: 650, gateRadius: 51,
      titleYawOffset: 0.12, titleRoll: -0.045,
      path(s) { return { x: 180 * Math.sin(s * 0.00088) + 68 * Math.sin(s * 0.0024 + 0.5), z: s }; },
      gateAltAt(s) { return 155 + 22 * Math.sin(s * 0.0023) + 9 * Math.sin(s * 0.005); },
      mats: mats({
        WATER: '#4d8ba0', ICE: '#78b7cd', SNOW: '#d9e8f1', ROCK: '#485a70',
        GRASS: '#466575', PARK: '#6a92a3', SAND: '#7e9eaa'
      }),
      sky: {
        top: '#030817', mid: '#112543', horizon: '#456f80', fog: '#507b8e', glow: '#b7dfe8',
        sun: '#e1f0ff', cloudLit: '#a4bad3', cloudShade: '#2b425e',
        cloudAmt: 0.44, cloudThresh: 0.56, cloudScale: 0.00046, cloudSpeed: 9, cloudSeed: 1223,
        stars: true, aurora: true, haze: 0.00052, ambient: 0.40, diffuse: 0.86
      },
      sun: { az: -20, el: 25, radius: 0.012 },
      light: { ambient: 0.38, diffuse: 0.9 },
      fx: {
        windowWarm: '#ffe2a5', windowCool: '#adefff', windowDark: '#101d2e',
        waterSpec: '#e0f1ff', waterCool: '#91d5ea', waterShallow: '#6ab0c8',
        accentA: '#c1edff', accentB: '#8dffd9', auroraA: '#63ffc3', auroraB: '#8c7bff'
      },
      hud: { main: '#b5ecff', accent: '#8dffdc', dim: '#7c99ad', bone: '#f1f5f8', warn: '#ff6b68', ok: '#8dffdb' }
    }
  ];

  // Resolve hex colours once so the renderer never parses strings in its hot loop.
  for (const s of scenarios) {
    const sky = {};
    for (const k in s.sky) {
      sky[k] = typeof s.sky[k] === 'string' ? U.hex(s.sky[k]) : s.sky[k];
    }
    s.skyRgb = sky;
    s.fxRgb = {};
    for (const k in s.fx) s.fxRgb[k] = U.hex(s.fx[k]);
    s.hudRgb = {};
    for (const k in s.hud) s.hudRgb[k] = U.hex(s.hud[k]);
    s.hudPacked = {};
    for (const k in s.hudRgb) s.hudPacked[k] = U.pack(s.hudRgb[k]);
    const az = s.sun.az * Math.PI / 180, el = s.sun.el * Math.PI / 180;
    s.sunDir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  }

  HZN.scenarios = scenarios;
  HZN.scenarioById = (id) => scenarios.find((s) => s.id === id) || scenarios[0];
  HZN.emptyChunk = emptyChunk;
  HZN.put = put;
})();
