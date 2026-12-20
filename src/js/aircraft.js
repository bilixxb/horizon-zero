/* HORIZON ZERO — the HZN-7 "Horizon" hypersonic delta jet.
 * A tiny faceted 3-D model rasterised directly into ASCII cells: no sprites,
 * no images. Also draws exhaust plumes, wingtip vapour, speed streaks,
 * the sonic-boom shock ring and crash fireballs. */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U;
  const { clamp, hash2, smoothstep } = U;

  const A = (HZN.Aircraft = {});

  // ---------------------------------------------------------------------------
  // Mesh builder
  // ---------------------------------------------------------------------------
  const STYLES = {
    hull: { color: [211, 211, 201], ramp: "  ..::;;++==**##%%&&@@", edge: [255, 249, 232], weight: 1.2 },
    hullDark: { color: [88, 104, 126], ramp: "  ..::;;++==**##%%&&@@", edge: [196, 216, 232], weight: 1.12 },
    hullLow: { color: [50, 60, 80], ramp: "  ..::;;++==**##%%&&@@", edge: [154, 172, 190], weight: 0.95 },
    wing: { color: [120, 153, 186], ramp: "  ..::;;++==**##%%&&@@", edge: [255, 187, 108], weight: 1.18 },
    wingDark: { color: [51, 65, 88], ramp: "  ..::;;++==**##%%&&@@", edge: [234, 151, 89], weight: 1.0 },
    accent: { color: [255, 142, 67], ramp: "  ..::;;++==**##%%&&@@", edge: [255, 223, 167], weight: 1.16, emissive: 0.1 },
    fin: { color: [242, 101, 57], ramp: "  ..::;;++==**##%%&&@@", edge: [255, 211, 148], weight: 1.18 },
    finIn: { color: [139, 92, 83], ramp: "  ..::;;++==**##%%&&@@", edge: [255, 180, 111], weight: 1.02 },
    glass: { color: [139, 246, 248], ramp: "  ..::;;++==**##%%&&@@", edge: [240, 255, 255], weight: 1.12, emissive: 0.26 },
    engine: { color: [255, 137, 62], ramp: "  ..::;;++==**##%%&&@@", edge: [255, 230, 170], weight: 1.05, emissive: 0.5 }
  };

  const mesh = (A.mesh = (function buildMesh() {
    const verts = [];
    const faces = [];
    const v = (x, y, z) => { verts.push([x, y, z]); return verts.length - 1; };
    const pair = (x, y, z) => [v(x, y, z), v(-x, y, z)];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    function tri(a, b, c, style, orient) {
      let A0 = verts[a], B0 = verts[b], C0 = verts[c];
      let n = cross(sub(B0, A0), sub(C0, A0));
      if (orient && dot(n, orient) < 0) {
        const t = b; b = c; c = t;
        n = cross(sub(verts[b], A0), sub(verts[c], A0));
      }
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l];
      faces.push({ a, b, c, style, nx: n[0], ny: n[1], nz: n[2] });
    }
    function quad(a, b, c, d, style, orient) {
      tri(a, b, c, style, orient);
      tri(a, c, d, style, orient);
    }
    function hullQuad(a, b, c, d, style) {
      const ca = verts[a], cb = verts[b], cc = verts[c], cd = verts[d];
      const orient = [(ca[0] + cb[0] + cc[0] + cd[0]) * 0.25, (ca[1] + cb[1] + cc[1] + cd[1]) * 0.25 - 0.1, (ca[2] + cb[2] + cc[2] + cd[2]) * 0.25 + 0.6];
      quad(a, b, c, d, style, orient);
    }

    // Stations along the fuselage, from nose to tail.
    const N = v(0, 0.03, 11.7);
    function station(z, tw, ty, sw, sy, bw, by) {
      return {
        tR: v(tw, ty, z), tL: v(-tw, ty, z), sR: v(sw, sy, z), sL: v(-sw, sy, z),
        bR: v(bw, by, z), bL: v(-bw, by, z), z
      };
    }
    const SA = station(7.4, 0.34, 0.40, 0.72, 0.14, 0.38, -0.34);
    const SB = station(3.1, 0.62, 0.94, 1.02, 0.24, 0.66, -0.66);
    const SC = station(-1.7, 0.78, 0.98, 1.16, 0.18, 0.74, -0.82);
    const SD = station(-6.8, 0.62, 0.86, 0.92, 0.12, 0.62, -0.68);
    const SE = station(-8.7, 0.43, 0.56, 0.68, 0.06, 0.42, -0.42);

    // Nose cap.
    tri(N, SA.tR, SA.tL, 'hull', [0, 1, 0]);
    tri(N, SA.sR, SA.tR, 'hull', [1, 0, 0.3]);
    tri(N, SA.tL, SA.sL, 'hull', [-1, 0, 0.3]);
    tri(N, SA.bR, SA.sR, 'hullDark', [1, -0.4, 0.3]);
    tri(N, SA.sL, SA.bL, 'hullDark', [-1, -0.4, 0.3]);
    tri(N, SA.bL, SA.bR, 'hullDark', [0, -1, 0]);

    // Fuselage skin between stations.
    const st = [SA, SB, SC, SD, SE];
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      hullQuad(a.tR, a.tL, b.tL, b.tR, 'hull');
      hullQuad(a.tR, a.sR, b.sR, b.tR, 'hull');
      hullQuad(a.tL, b.tL, b.sL, a.sL, 'hullDark');
      hullQuad(a.sR, a.bR, b.bR, b.sR, 'hullDark');
      hullQuad(a.sL, b.sL, b.bL, a.bL, 'hullLow');
      hullQuad(a.bR, b.bR, b.bL, a.bL, 'hullLow');
    }
    // Tail closure with twin engine bay panels (emissive orange when thrusting,
    // the plume pass draws the glow on top).
    const tailC = v(0, 0.02, -8.75);
    tri(tailC, SE.tR, SE.tL, 'hullDark', [0, 0.4, -1]);
    tri(tailC, SE.sR, SE.tR, 'engine', [0.4, 0, -1]);
    tri(tailC, SE.tL, SE.sL, 'engine', [-0.4, 0, -1]);
    tri(tailC, SE.bR, SE.sR, 'hullLow', [0.3, -0.2, -1]);
    tri(tailC, SE.sL, SE.bL, 'hullLow', [-0.3, -0.2, -1]);
    tri(tailC, SE.bL, SE.bR, 'hullLow', [0, -0.5, -1]);

    // Wide delta wings.
    const WRf = v(1.02, 0.235, 4.2), WRb = v(1.08, 0.26, -6.72);
    const WTf = v(11.25, -0.04, -4.86), WTb = v(11.25, -0.04, -6.5);
    quad(WRf, WTf, WTb, WRb, 'wing', [0, 1, 0]);
    quad(WRf, WTf, WTb, WRb, 'wingDark', [0, -1, 0]);
    const WLf = v(-1.02, 0.235, 4.2), WLb = v(-1.08, 0.26, -6.72);
    const WTLf = v(-11.25, -0.04, -4.86), WTLb = v(-11.25, -0.04, -6.5);
    quad(WLf, WTLf, WTLb, WLb, 'wing', [0, 1, 0]);
    quad(WLf, WTLf, WTLb, WLb, 'wingDark', [0, -1, 0]);
    // Leading-edge accent strips, laid just above the wing skin.
    const LE1R = v(1.15, 0.30, 4.0), LE2R = v(11.05, 0.02, -4.82), LE3R = v(10.45, 0.0, -5.54), LE4R = v(1.3, 0.31, 3.35);
    quad(LE1R, LE2R, LE3R, LE4R, 'accent', [0, 1, 0]);
    const LE1L = v(-1.15, 0.30, 4.0), LE2L = v(-11.05, 0.02, -4.82), LE3L = v(-10.45, 0.0, -5.54), LE4L = v(-1.3, 0.31, 3.35);
    quad(LE1L, LE2L, LE3L, LE4L, 'accent', [0, 1, 0]);
    // Wingtip caps.
    quad(WTf, WTb, WTLb, WTLf, 'hull', [0, 0.3, 0.2]);

    // Swept horizontal stabilisers.
    const HSrF = v(1.05, 0.36, -6.15), HSt = v(5.0, 0.48, -8.65), HSrB = v(1.05, 0.4, -7.1);
    tri(HSrF, HSt, HSrB, 'wing', [0, 1, 0]);
    tri(HSrF, HSt, HSrB, 'wingDark', [0, -1, 0]);
    const HSrFL = v(-1.05, 0.36, -6.15), HStL = v(-5.0, 0.48, -8.65), HSrBL = v(-1.05, 0.4, -7.1);
    tri(HSrFL, HStL, HSrBL, 'wing', [0, 1, 0]);
    tri(HSrFL, HStL, HSrBL, 'wingDark', [0, -1, 0]);

    // Canted twin fins, rust-orange like the accent strips.
    const finBF_R = v(1.28, 0.84, -4.45), finBR_R = v(1.28, 0.84, -7.15), finTip_R = v(2.55, 4.35, -8.15);
    tri(finBF_R, finTip_R, finBR_R, 'fin', [1, 0, 0.2]);
    tri(finBF_R, finTip_R, finBR_R, 'finIn', [-0.2, 0.2, -1]);
    const finBF_L = v(-1.28, 0.84, -4.45), finBR_L = v(-1.28, 0.84, -7.15), finTip_L = v(-2.55, 4.35, -8.15);
    tri(finBF_L, finTip_L, finBR_L, 'fin', [-1, 0, 0.2]);
    tri(finBF_L, finTip_L, finBR_L, 'finIn', [0.2, 0.2, -1]);
    // Small ventral strakes for a more aggressive tail silhouette.
    const ventR = v(1.12, -0.34, -6.7), ventTipR = v(2.35, -1.65, -8.15), ventBackR = v(1.1, -0.35, -7.9);
    tri(ventR, ventTipR, ventBackR, 'hullDark', [1, -0.4, 0.2]);
    const ventL = v(-1.12, -0.34, -6.7), ventTipL = v(-2.35, -1.65, -8.15), ventBackL = v(-1.1, -0.35, -7.9);
    tri(ventL, ventTipL, ventBackL, 'hullDark', [-1, -0.4, 0.2]);

    // Faceted bubble canopy.
    const G0 = v(0, 0.60, 6.2), Gt = v(0, 1.16, 4.55), G2 = v(0, 0.98, 3.05);
    const GfR = v(0.42, 0.72, 5.25), GrR = v(0.48, 0.7, 3.95);
    const GfL = v(-0.42, 0.72, 5.25), GrL = v(-0.48, 0.7, 3.95);
    tri(G0, Gt, GfR, 'glass', [0.4, 1, 0.2]); tri(G0, Gt, GfL, 'glass', [-0.4, 1, 0.2]);
    tri(Gt, GfR, GrR, 'glass', [0.7, 0.7, 0]); tri(Gt, GfR, GrR, 'glass', [0, 0.8, 0.5]);
    tri(Gt, GfL, GrL, 'glass', [-0.7, 0.7, 0]); tri(Gt, GfL, GrL, 'glass', [0, 0.8, 0.5]);
    tri(Gt, GrR, G2, 'glass', [0.4, 0.6, -0.7]); tri(Gt, GrL, G2, 'glass', [-0.4, 0.6, -0.7]);
    quad(GfR, G0, G2, GrR, 'hull', [1, 0.15, 0]);
    quad(GfL, GrL, G2, G0, 'hull', [-1, 0.15, 0]);

    // Dorsal orange band along the spine.
    const D1 = v(0.24, 0.985, 3.1), D2 = v(0.24, 1.02, -1.7), D3 = v(0.22, 0.9, -6.8);
    const D1L = v(-0.24, 0.985, 3.1), D2L = v(-0.24, 1.02, -1.7), D3L = v(-0.22, 0.9, -6.8);
    quad(D1, D1L, D2L, D2, 'accent', [0, 1, 0]);
    quad(D2, D2L, D3L, D3, 'accent', [0, 1, 0]);

    return { verts, faces };
  })());

  // ---------------------------------------------------------------------------
  // Transform helpers
  // ---------------------------------------------------------------------------
  A.getFrame = function (p, out) {
    out = out || { fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0, ux: 0, uy: 0, uz: 0 };
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
    const fx = sy * cp, fy = sp, fz = cy * cp;
    const r0x = cy, r0z = -sy;
    const u0x = -sy * sp, u0y = cp, u0z = -cy * sp;
    out.fx = fx; out.fy = fy; out.fz = fz;
    out.rx = r0x * cr - u0x * sr; out.ry = -u0y * sr; out.rz = r0z * cr - u0z * sr;
    out.ux = u0x * cr + r0x * sr; out.uy = u0y * cr; out.uz = u0z * cr + r0z * sr;
    return out;
  };

  const _fr = {};
  const proj = [0, 0, 0]; // U, V, Z
  function project(cam, wx, wy, wz, out) {
    const vx = wx - cam.x, vy = wy - cam.y, vz = wz - cam.z;
    const X = vx * cam.rx + vy * cam.ry + vz * cam.rz;
    const Y = vx * cam.ux + vy * cam.uy + vz * cam.uz;
    const Z = vx * cam.fx + vy * cam.fy + vz * cam.fz;
    if (Z < 0.22) { out[2] = -1; return false; }
    const inv = cam.focal / Z;
    out[0] = cam.cx + X * inv;
    out[1] = cam.cy - Y * inv * cam.k;
    out[2] = Z;
    return true;
  }
  A.project = project;
  // Convert a local aircraft point to world coordinates.
  function planeToWorld(p, fr, lx, ly, lz, out) {
    out[0] = p.x + fr.rx * lx + fr.ux * ly + fr.fx * lz;
    out[1] = p.y + fr.ry * lx + fr.uy * ly + fr.fy * lz;
    out[2] = p.z + fr.rz * lx + fr.uz * ly + fr.fz * lz;
    return out;
  }

  // ---------------------------------------------------------------------------
  // Aircraft rasteriser
  // ---------------------------------------------------------------------------
  const wv = new Float64Array(9); // three world verts
  const cv = new Float64Array(9); // camera-space vertices
  const _axes = {};
  A.draw = function (G) {
    const R = HZN.Renderer, cam = G.cam, p = G.plane, scn = G.scn;
    if (G.cameraMode === 'cockpit' || G.crashed) return;
    if (G.mode === 'title' && G.scn.kind === 'coast' && G.plane.y < -1000) return;
    const fr = A.getFrame(p, _fr);
    const sun = scn.sunDir, ambient = scn.light.ambient, diffuse = scn.light.diffuse;
    const faces = mesh.faces, verts = mesh.verts;
    const cols = R.cols, rows = R.rows;
    const chars = R.chars, colors = R.colors, depth = R.depth;
    const paletteCache = G._paletteCache || (G._paletteCache = {});

    for (let fi = 0; fi < faces.length; fi++) {
      const face = faces[fi];
      const st = STYLES[face.style];
      // World-space normal.
      const nx = fr.rx * face.nx + fr.ux * face.ny + fr.fx * face.nz;
      const ny = fr.ry * face.nx + fr.uy * face.ny + fr.fy * face.nz;
      const nz = fr.rz * face.nx + fr.uz * face.ny + fr.fz * face.nz;
      const ndl = nx * sun[0] + ny * sun[1] + nz * sun[2];
      const light = clamp(ambient + diffuse * (ndl > 0 ? ndl : 0), 0, 1.65);
      let lf = 0.48 + 0.72 * light + (st.emissive || 0);
      if (st.emissive) {
        const th = G.thrustVis === undefined ? 0 : G.thrustVis;
        lf *= 0.72 + 0.28 * th + 0.16 * (G.mach || 0);
      }
      const br = clamp(st.color[0] * lf, 0, 255) | 0;
      const bg = clamp(st.color[1] * lf, 0, 255) | 0;
      const bb = clamp(st.color[2] * lf, 0, 255) | 0;
      // Ramp choice is based on how the face meets the light and its intrinsic weight.
      const rampT = clamp(0.38 + light * 0.36 + 0.09 * (st.weight || 1) + (st.emissive || 0) * 0.3, 0, 0.999);
      const fillCode = st.ramp.charCodeAt(Math.floor(rampT * (st.ramp.length - 1)));
      const fillCol = U.packRGB(br, bg, bb);
      const edgeTotal = rampT * 0.75 + 0.32;
      const edgeCode = st.ramp.charCodeAt(Math.min(st.ramp.length - 1, Math.floor(edgeTotal * (st.ramp.length - 1))));
      const edgeCol = U.packRGB(
        clamp(st.edge[0] * (0.72 + 0.28 * light), 0, 255),
        clamp(st.edge[1] * (0.72 + 0.28 * light), 0, 255),
        clamp(st.edge[2] * (0.72 + 0.28 * light), 0, 255)
      );

      const ids = [face.a, face.b, face.c];
      let ok = true;
      for (let k = 0; k < 3; k++) {
        const lv = verts[ids[k]];
        wv[k * 3] = p.x + fr.rx * lv[0] + fr.ux * lv[1] + fr.fx * lv[2];
        wv[k * 3 + 1] = p.y + fr.ry * lv[0] + fr.uy * lv[1] + fr.fy * lv[2];
        wv[k * 3 + 2] = p.z + fr.rz * lv[0] + fr.uz * lv[1] + fr.fz * lv[2];
        const out = [0, 0, 0];
        if (!project(cam, wv[k * 3], wv[k * 3 + 1], wv[k * 3 + 2], out)) { ok = false; break; }
        cv[k * 3] = out[0]; cv[k * 3 + 1] = out[1]; cv[k * 3 + 2] = out[2];
      }
      if (!ok) continue;
      const u0 = cv[0], v0 = cv[1], z0 = cv[2];
      const u1 = cv[3], v1 = cv[4], z1 = cv[5];
      const u2 = cv[6], v2 = cv[7], z2 = cv[8];
      const area = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
      if (Math.abs(area) < 0.03) continue;
      const invArea = 1 / area;
      const minU = Math.min(u0, u1, u2), maxU = Math.max(u0, u1, u2);
      const minV = Math.min(v0, v1, v2), maxV = Math.max(v0, v1, v2);
      let c0 = Math.floor(minU - 0.5), c1 = Math.ceil(maxU - 0.5);
      let r0 = Math.floor(minV - 0.5), r1 = Math.ceil(maxV - 0.5);
      if (c0 < 0) c0 = 0; else if (c0 >= cols) continue;
      if (c1 < 0) continue; else if (c1 >= cols) c1 = cols - 1;
      if (r0 < 0) r0 = 0; else if (r0 >= rows) continue;
      if (r1 < 0) continue; else if (r1 >= rows) r1 = rows - 1;
      if (c1 - c0 > cols || r1 - r0 > rows) continue;
      const spanMin = Math.min(Math.abs(u1 - u0), Math.abs(u2 - u1), Math.abs(u0 - u2), Math.abs(v1 - v0), Math.abs(v2 - v1), Math.abs(v0 - v2));
      const edgePx = 0.045 + Math.min(0.18, 0.85 / (spanMin + 1.25));
      // Small triangles (sub-cell features) go solid so they don't vanish into edges.
      const useEdge = st.style === 'engine' ? false : spanMin > 1.4;
      for (let rr = r0; rr <= r1; rr++) {
        const py = rr + 0.5;
        for (let cc = c0; cc <= c1; cc++) {
          const px = cc + 0.5;
          let w0 = ((u1 - px) * (v2 - py) - (u2 - px) * (v1 - py)) * invArea;
          let w1 = ((u2 - px) * (v0 - py) - (u0 - px) * (v2 - py)) * invArea;
          let w2 = 1 - w0 - w1;
          w0 = w0 < -0.001 ? -1 : w0; w1 = w1 < -0.001 ? -1 : w1; w2 = w2 < -0.001 ? -1 : w2;
          // Reject back-facing projections when winding flipped (negative area).
          if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
          const z = 1 / (w0 / z0 + w1 / z1 + w2 / z2);
          const idx = cc + rr * cols;
          if (z >= depth[idx]) continue;
          let ch = fillCode, col = fillCol;
          if (useEdge) {
            const mw = w0 < w1 ? (w0 < w2 ? w0 : w2) : (w1 < w2 ? w1 : w2);
            if (mw < edgePx) {
              ch = edgeCode; col = edgeCol;
            }
          }
          if (ch === 32) continue;
          chars[idx] = ch; colors[idx] = col; depth[idx] = z;
        }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Engine plumes, wingtip vapour and afterburner sparks
  // ---------------------------------------------------------------------------
  const _w = [0, 0, 0], _o = [0, 0, 0];
  const FIRE_RAMP = "  ..::++**##%%@@";

  function putWorldPoint(R, cam, x, y, z, code, pcol, bias) {
    if (!project(cam, x, y, z, _o)) return;
    if (_o[2] > 360) return;
    const c = _o[0] - 0.5 | 0, r = _o[1] - 0.5 | 0;
    if (c < 0 || c >= R.cols || r < 0 || r >= R.rows) return;
    const idx = c + r * R.cols;
    if (_o[2] + (bias || 0) >= R.depth[idx]) return;
    R.chars[idx] = code; R.colors[idx] = pcol; if (bias === undefined) R.depth[idx] = _o[2];
  }

  A.drawPlume = function (G) {
    const R = HZN.Renderer, cam = G.cam, p = G.plane, scn = G.scn;
    if (G.cameraMode === 'cockpit' || G.crashed) return;
    const fr = A.getFrame(p, _fr);
    const t = G.visTime || G.time || 0;
    const thrust = G.thrustVis === undefined ? (G.mode === 'title' ? 0.35 : 0) : G.thrustVis;
    const speed = G.speedMps || 60 / 3.6;
    const mach = speed / 343;
    const power = clamp(0.25 + thrust * 0.75, 0, 1.15);
    const plumeLen = Math.round((5 + power * 16) * (1 + clamp(mach, 0, 2) * 0.3));
    const fx = scn.fxRgb;
    // Hot colour gradient: bone-white core -> amber -> burnt red.
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j < plumeLen; j++) {
        const d = j / plumeLen;
        const lz = -8.55 - j * 0.62;
        const jx = Math.sin(t * 41 + j * 1.9 + side * 2.1) * (0.12 + d * 0.35);
        const jy = Math.cos(t * 37 + j * 2.3 + side) * (0.1 + d * 0.28) + 0.04;
        planeToWorld(p, fr, side * (0.6 - d * 0.1) + jx, jy, lz, _w);
        let r = 255, g = 244, b = 190;
        if (d > 0.2) { const q = clamp((d - 0.2) / 0.5, 0, 1); r = 255; g = 244 - 140 * q; b = 190 - 150 * q; }
        if (d > 0.7) { const q = clamp((d - 0.7) / 0.3, 0, 1); r = 255 - 80 * q; g = 104 - 66 * q; b = 40 - 14 * q; }
        const fade = 1 - clamp((d - 0.72) / 0.28, 0, 1);
        const pcol = U.packRGB(r * (0.7 + 0.3 * fade), g * (0.7 + 0.3 * fade), b * (0.7 + 0.3 * fade));
        let ch = d < 0.15 ? 64 : d < 0.33 ? 35 : d < 0.53 ? 42 : d < 0.76 ? 61 : 46;
        if (j === 0) ch = 42;
        putWorldPoint(R, cam, _w[0], _w[1], _w[2], ch, pcol);
      }
      // Small shock-diamonds near the nozzle when on afterburner.
      if (thrust > 0.55) {
        for (let j = 1; j <= 4; j++) {
          planeToWorld(p, fr, side * 0.6, 0.04, -8.2 - j * 1.1, _w);
          putWorldPoint(R, cam, _w[0], _w[1], _w[2], j % 2 ? 42 : 61, U.packRGB(255, 244, 214 - j * 20));
        }
      }
    }
    // Wingtip vapour trails.
    if (G.mode !== 'title' || true) {
      const bank = Math.abs(p.roll);
      const str = clamp((mach - 0.16) * 0.9 + bank * 0.5 + thrust * 0.18, 0, 1);
      if (str > 0.10 && speed > 45) {
        const count = Math.round(14 + str * 30);
        for (let side = -1; side <= 1; side += 2) {
          for (let j = 0; j < count; j++) {
            const d = j / count;
            const lz = -6.45 - j * (0.34 + str * 0.75);
            const wob = Math.sin(j * 0.43 + t * 3.2 + side * 1.7) * (0.12 + d * 0.7);
            planeToWorld(p, fr, side * 11.22 + side * d * 0.6 + wob, -0.03 + d * (0.2 + str * 0.9), lz, _w);
            const w = (1 - d) * str * 1.3;
            if (hash2(j, side + 2, 733) > 0.25 + 0.55 * (1 - w)) continue;
            const cr = 196 + 59 * w, cg = 243, cb = 252;
            const code = d < 0.25 ? 126 : d < 0.52 ? 45 : d < 0.8 ? 61 : 46;
            putWorldPoint(R, cam, _w[0] + d * 0.8 * side, _w[1], _w[2], code, U.packRGB(cr, cg, cb), 0.06);
          }
        }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Radial speed streaks (series of 1-cell ASCII dashes that accelerate outward)
  // ---------------------------------------------------------------------------
  A.drawSpeedLines = function (G) {
    const R = HZN.Renderer, cam = G.cam;
    if (G.mode !== 'playing' || G.crashed) return;
    const mach = (G.speedMps || 0) / 343;
    const intensity = clamp((mach - 0.16) / 2.8 + (G.thrustVis || 0) * 0.10, 0, 1);
    if (intensity < 0.025) return;
    const cols = R.cols, rows = R.rows, cx = cols * 0.5, cy = rows * 0.47;
    const count = Math.round(28 + intensity * 100);
    const t = G.visTime || 0;
    const main = U.pack(G.scn.hudRgb.main), bone = U.pack([244, 240, 226]);
    const warm = U.pack(G.scn.hudRgb.accent);
    for (let k = 0; k < count; k++) {
      const sd = hash2(k, 3, 4711);
      const ang = sd * Math.PI * 2 + Math.sin(k * 2.31) * 0.14;
      const rate = 0.34 + hash2(k, 11, 4711) * 0.5 + Math.min(0.45, mach * 0.035);
      const phase = (t * rate + hash2(k, 17, 4711)) % 1;
      const rad = 0.13 + phase * 0.82;
      const stretch = 1.0 + (rows / cols) * 0.52;
      const len = (1 + Math.floor(intensity * 2 + phase * 3.5 + (hash2(k, 23, 4711) > 0.8 ? 2 : 0))) * (0.6 + phase * 0.7);
      for (let s = 0; s < len; s++) {
        const rr2 = rad + s * 0.009 * (1 + intensity * 1.4);
        const x = cx + Math.cos(ang) * rr2 * cols * 0.62;
        const y = cy + Math.sin(ang) * rr2 * rows * stretch * 0.58;
        if (y < 2 || y > rows - 3) continue;
        const c = x | 0, r = y | 0;
        if (c < 1 || c >= cols - 1 || r < 1 || r >= rows - 1) continue;
        if (s === 0 && phase < 0.16) continue;
        const idx = c + r * cols;
        let code;
        const slope = Math.sin(ang) / (Math.cos(ang) * (rows / cols) * 0.9 + 0.0001);
        if (Math.abs(slope) > 2.0) code = 124;
        else if (Math.abs(slope) < 0.45) code = phase > 0.55 ? 61 : 45;
        else code = slope * Math.sign(Math.cos(ang) * Math.sin(ang) || 1) > 0 ? 92 : 47;
        // Outer streaks are shorter/fainter; tail breaks into dots.
        if (s > 0 && hash2(k + s * 17, 29, 4711) > 0.88) continue;
        const pcol = s === 0 ? (hash2(k, 31, 4711) > 0.78 ? bone : (k & 3 ? main : warm)) : (s === 1 ? main : 0);
        if (!pcol) continue;
        R.chars[idx] = code; R.colors[idx] = pcol;
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Sonic-boom shock ring
  // ---------------------------------------------------------------------------
  A.drawShock = function (G) {
    if (!G.shock || G.shock.age < 0 || G.shock.age > 1.35) return;
    const R = HZN.Renderer, cols = R.cols, rows = R.rows, age = G.shock.age / 1.35;
    const cx = cols * 0.5, cy = rows * 0.50;
    const rx = cols * (0.07 + age * 0.56), ry = rx * (rows / cols) * 0.62;
    const fade = 1 - age;
    const colsArr = [U.pack([250, 245, 227]), U.pack([255, 173, 94]), U.pack([128, 234, 238]), U.pack([255, 94, 74])];
    const N = 86;
    for (let i = 0; i < N; i++) {
      if (hash2(i, 4, 911) > 0.55 + fade * 0.45) continue;
      const a = i / N * Math.PI * 2;
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      const c = x | 0, r = y | 0;
      if (c < 1 || c >= cols - 1 || r < 1 || r >= rows - 1) continue;
      const idx = c + r * cols;
      const sec = (i + Math.floor(G.visTime * 18)) % 4;
      const ch = sec === 0 ? 126 : sec === 1 ? 61 : sec === 2 ? 42 : 45;
      R.chars[idx] = ch; R.colors[idx] = colsArr[Math.floor(age * 2 + (i % 3 === 0 ? 1 : 0)) % colsArr.length];
    }
  };

  // ---------------------------------------------------------------------------
  // Crash fireball
  // ---------------------------------------------------------------------------
  A.drawExplosion = function (G) {
    if (!G.crashed && !(G.explosion && G.explosion.age < 1.8)) return;
    const R = HZN.Renderer, cols = R.cols, rows = R.rows;
    const ex = G.explosion || (G.explosion = { age: 0, seed: 1 });
    const age = clamp(ex.age / 1.7, 0, 1);
    const cx = cols * 0.5, cy = rows * 0.54;
    const n = 150;
    for (let i = 0; i < n; i++) {
      const a = hash2(i, 1, 777 + ex.seed) * Math.PI * 2;
      const sp = 0.25 + hash2(i, 2, 777 + ex.seed) * 0.95;
      const rad = (age * (1.6 - age * 0.5)) * sp;
      const x = cx + Math.cos(a) * rad * cols * 0.30 + Math.sin(i * 1.9 + age * 6) * (1 + age * 4) * 0.12;
      const y = cy + Math.sin(a) * rad * rows * 0.36 + age * age * 10;
      const c = x | 0, r = y | 0;
      if (c < 1 || c >= cols - 1 || r < 1 || r >= rows - 1) continue;
      if (hash2(i, 3, 777 + ex.seed) < age * 0.8) continue;
      const idx = c + r * cols;
      const hot = 1 - clamp((rad - 0.1) / 1.2, 0, 1);
      let rr = 255, gg = 236 - 135 * (1 - hot), bb = 166 - 136 * (1 - hot);
      if (age > 0.55) { const q = clamp((age - 0.55) / 0.3, 0, 1); gg *= 1 - q * 0.55; rr *= 1 - q * 0.22; bb *= 1 - q * 0.4; }
      const chars = [64, 35, 37, 42, 120, 43, 61, 126, 47, 92];
      const code = chars[Math.floor(hash2(i, 4, 777 + ex.seed) * chars.length)];
      R.chars[idx] = code; R.colors[idx] = U.packRGB(rr, gg, bb);
    }
  };
})();
