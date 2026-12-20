/* HORIZON ZERO — all-ASCII flight HUD. Every label, gauge, tape, ladder and
 * warning is written directly into the character buffer (no DOM, no SVG). */
(function () {
  'use strict';
  const HZN = window.HZN, U = HZN.U;
  const { clamp, wrapDeg, mod } = U;
  const H = (HZN.HUD = {});
  let R = null;

  H.attach = function (renderer) { R = renderer; };

  // Basic glyph writer. Characters are written into the HUD layer only.
  H.put = function (c, r, text, color) {
    c |= 0; r |= 0;
    if (r < 0 || r >= R.rows) return;
    for (let i = 0; i < text.length; i++) {
      const cc = c + i;
      if (cc < 0 || cc >= R.cols) continue;
      const code = text.charCodeAt(i);
      if (code === 32) continue;
      R.hudChars[cc + r * R.cols] = code & 127;
      R.hudColors[cc + r * R.cols] = color;
    }
  };
  H.putRight = function (rightC, r, text, color) {
    H.put(rightC - text.length + 1, r, text, color);
  };
  H.putCenter = function (row, text, color, centerC) {
    const c0 = Math.floor((centerC === undefined ? R.cols / 2 : centerC) - text.length / 2);
    H.put(c0, row, text, color);
  };
  H.fill = function (c, r, n, ch, color) {
    if (n > 0) H.put(c, r, ch.repeat(n), color);
  };
  // Removes scene glyphs behind an HUD instrument region so the instrument is
  // legible over any terrain. The instrument itself is still drawn as ASCII.
  H.blank = function (c, r, w, h) {
    const x0 = Math.max(0, c | 0), y0 = Math.max(0, r | 0);
    const x1 = Math.min(R.cols, (c + w) | 0), y1 = Math.min(R.rows, (r + h) | 0);
    for (let yy = y0; yy < y1; yy++) {
      const base = yy * R.cols;
      for (let xx = x0; xx < x1; xx++) { R.chars[base + xx] = 32; R.colors[base + xx] = 0; }
    }
  };
  H.rule = function (c, r, n, color, ch) {
    H.fill(c, r, n, ch || '-', color);
  };
  H.box = function (x, y, w, h, title, edge, titleCol) {
    let top = '+';
    if (title) {
      const fill = Math.max(0, w - title.length - 6);
      top += '-- ' + title + ' ' + '-'.repeat(fill) + '+';
    } else {
      top += '-'.repeat(w - 2) + '+';
    }
    H.put(x, y, top.slice(0, w), edge);
    if (title && titleCol !== undefined) H.put(x + 4, y, title, titleCol);
    const bottom = '+' + '-'.repeat(w - 2) + '+';
    H.put(x, y + h - 1, bottom, edge);
    for (let r = y + 1; r <= y + h - 2; r++) {
      H.put(x, r, '|', edge);
      H.put(x + w - 1, r, '|', edge);
    }
  };

  // ---------------------------------------------------------------------------
  // Compass tape
  // ---------------------------------------------------------------------------
  const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  function cardinal(deg) {
    return CARD[Math.round(wrapDeg(deg + 360) / 45) % 8];
  }
  function drawCompass(G, cx, labelRow, tickRow, width, main, accent, dim, bone) {
    width = width || 47;
    if (width % 2 === 0) width--;
    const half = Math.floor(width / 2);
    const degPerCol = 2.7;
    const heading = G.tel.heading;
    const labels = new Array(width).fill(' ');
    const ticks = new Array(width).fill(' ');
    const start = Math.floor(heading / 5) * 5;
    for (let a = start - 70; a <= start + 70; a += 5) {
      const rel = wrapDeg(a - heading);
      const col = half + Math.round(rel / degPerCol);
      if (col < 0 || col >= width) continue;
      const ad = mod(a, 360);
      const major = ad % 15 === 0;
      ticks[col] = major ? '+' : '|';
      // Tick characters are written below with a dim/light palette.
      ticks['_major' + col] = major;
    }
    // Draw ticks first.
    for (let i = 0; i < width; i++) {
      if (ticks[i] === ' ') continue;
      H.put(cx - half + i, tickRow, ticks[i], ticks['_major' + i] ? main : dim);
    }
    // Labels: cardinal points and every 30°, centred where space allows.
    for (let a = start - 70; a <= start + 70; a += 5) {
      const ad = mod(a, 360);
      if (ad % 15 !== 0) continue;
      const rel = wrapDeg(a - heading);
      const c0 = half + Math.round(rel / degPerCol);
      if (c0 < 0 || c0 >= width) continue;
      const isCard = ad % 90 === 0;
      const text = isCard ? cardinal(ad) : (ad === 0 ? '' : String(ad).padStart(3, '0'));
      if (!text) continue;
      const l = c0 - Math.floor(text.length / 2);
      for (let k = 0; k < text.length; k++) {
        if (l + k < 0 || l + k >= width) continue;
        labels[l + k] = text[k];
        labels['_b' + (l + k)] = isCard;
      }
    }
    for (let i = 0; i < width; i++) {
      if (labels[i] === ' ') continue;
      H.put(cx - half + i, labelRow, labels[i], labels['_b' + i] ? bone : main);
    }
    // Center caret and a small heading readout.
    H.put(cx - half, tickRow, '[', accent);
    H.put(cx + half, tickRow, ']', accent);
    const tRel = wrapDeg(G.tel.bearing - heading);
    const tCol = half + Math.round(tRel / degPerCol);
    if (tCol >= 0 && tCol < width) {
      const tc = cx - half + tCol;
      if (Math.abs(tRel) > 1.5) H.put(tc, tickRow + 1, '^', accent);
    }
    H.put(cx - 2, labelRow - 1, 'v', accent);
  }

  // ---------------------------------------------------------------------------
  // Pitch ladder + reticle
  // ---------------------------------------------------------------------------
  const _dir = [0, 0, 0];
  function projectDir(cam, vx, vy, vz, cx, cy, out) {
    const X = vx * cam.rx + vy * cam.ry + vz * cam.rz;
    const Y = vx * cam.ux + vy * cam.uy + vz * cam.uz;
    const Z = vx * cam.fx + vy * cam.fy + vz * cam.fz;
    if (Z <= 0.6) { out[2] = -1; return false; }
    out[0] = cx + X / Z * cam.focal;
    out[1] = cy - Y / Z * cam.focal * cam.k;
    out[2] = Z;
    return true;
  }
  function drawLadder(G, main, accent, dim, bone) {
    const cols = R.cols, rows = R.rows, cam = G.cam;
    const cx = cols / 2, cy = rows / 2;
    const yaw = G.plane.yaw;
    const sy = Math.sin(yaw), cyw = Math.cos(yaw);
    const rvx = cyw, rvz = -sy;
    const degs = [-30, -20, -10, 0, 10, 20, 30];
    const p1 = [0, 0, 0];
    for (let di = 0; di < degs.length; di++) {
      const deg = degs[di];
      const p = deg * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
      const dx = sy * cp, dy = sp, dz = cyw * cp;
      const halfSpan = deg === 0 ? 42 : 30;
      const dist = 200;
      let lastC = -1, lastR = -1;
      for (let s = -18; s <= 18; s++) {
        const q = s / 18;
        const vx = dx * dist + rvx * q * halfSpan;
        const vy = dy * dist;
        const vz = dz * dist + rvz * q * halfSpan;
        if (!projectDir(cam, vx, vy, vz, cx, cy, _dir)) continue;
        const cc = Math.floor(_dir[0] - 0.5), rr = Math.floor(_dir[1] - 0.5);
        if (rr < 2 || rr >= rows - 2 || cc < 1 || cc >= cols - 1) continue;
        // Dashed line: leave gaps and stay clear of the two data panels which
        // now sit below the aircraft at the lower centre.
        const pTop = rows - 9;
        const pW = cols >= 108 ? 85 : 76, pX = Math.floor((cols - pW) / 2);
        const hitBox = G.hudMode !== 'clean' && rr >= pTop - 1 && rr <= rows - 3 && cc >= pX - 2 && cc <= pX + pW + 1;
        if (hitBox) continue;
        if (deg === 0) {
          if ((s + 20) % 4 === 0 || s === -18 || s === 18) {
            R.hudChars[cc + rr * cols] = (s === -18 || s === 18) ? 43 : 45;
            R.hudColors[cc + rr * cols] = dim;
          }
        } else if ((s + 18) % 3 === 0) {
          // Avoid overdrawing the reticle core.
          R.hudChars[cc + rr * cols] = 45;
          R.hudColors[cc + rr * cols] = deg === 10 || deg === -10 ? main : dim;
        }
        if (s === 18) { lastC = cc; lastR = rr; }
      }
      if (deg !== 0 && lastC >= 0) {
        const label = (deg > 0 ? '+' : '') + String(deg);
        H.put(lastC + 2, lastR, label, main);
      }
    }
  }
  function drawReticle(G, main, accent, dim, bone) {
    const cx = Math.floor(R.cols / 2), cy = Math.floor(R.rows / 2);
    // Thin arms, a small centre plus and outer bracket ticks: pure ASCII.
    H.put(cx - 8, cy, '----', main);
    H.put(cx - 6, cy, '--', main);
    H.put(cx - 5, cy, '--', main);
    H.put(cx - 4, cy, '-+', main);
    H.put(cx + 2, cy, '+----', main);
    H.put(cx - 1, cy - 1, '\\', dim);
    H.put(cx + 1, cy - 1, '/', dim);
    H.put(cx - 1, cy + 1, '/', dim);
    H.put(cx + 1, cy + 1, '\\', dim);
    H.put(cx, cy - 0, '+', accent);
    H.put(cx, cy - 2, '|', dim);
    H.put(cx, cy + 2, '|', dim);
    H.put(cx - 12, cy - 2, '.', dim);
    H.put(cx + 12, cy - 2, '.', dim);
    H.put(cx - 12, cy + 2, "'", dim);
    H.put(cx + 12, cy + 2, "'", dim);
  }

  // ---------------------------------------------------------------------------
  // Widgets shared by responsive layouts
  // ---------------------------------------------------------------------------
  function drawThrottleBar(c, r, n, G, hud) {
    const thrust = G.thrustVis || 0;
    const t = G.visTime || 0;
    let fill = 0;
    if (thrust > 0.02) {
      fill = Math.round(8 + Math.log1p(Math.max(0, G.tel.machVal)) * 4.2 + Math.sin(t * 17) * 1.3 + thrust * 2);
    }
    fill = clamp(fill, 0, n - 1);
    if (fill > 0) H.put(c, r, '='.repeat(fill), hud.accent);
    if (fill < n) H.put(c + fill, r, '.'.repeat(n - fill), hud.dim);
    if (thrust > 0.02 && fill < n) H.put(c + fill, r, '>', hud.bone);
  }
  function hullBar(n, pct) {
    const fill = clamp(Math.round(pct / 100 * n), 0, n);
    return { fill: '#'.repeat(fill), rest: '.'.repeat(n - fill) };
  }
  function gateData(G) {
    const tg = G.activeGate;
    if (!tg) return { id: '---', dist: '----', brg: '---', distVal: 0, brgVal: 0 };
    return G.tel.target;
  }
  function stateColor(G, hud) {
    const m = G.tel.machVal;
    return m >= 1 ? hud.accent : hud.main;
  }

  // ---------------------------------------------------------------------------
  // Desktop layout: three HUD zones floating over the live view
  // ---------------------------------------------------------------------------
  function drawFull(G, hud) {
    const cols = R.cols, rows = R.rows, tel = G.tel, scn = G.scn;
    const main = hud.main, accent = hud.accent, dim = hud.dim, bone = hud.bone, warn = hud.warn, ok = hud.ok;
    const t = G.visTime || 0;
    // Brand bar.
    H.put(2, 0, 'HORIZON//ZERO', accent);
    H.put(16, 0, '/', dim);
    H.put(18, 0, 'SECTOR ' + scn.index, dim);
    H.put(26, 0, scn.code, bone);
    const rightTop = 'RUN ' + U.fmtTime(G.runTime) + '   AUDIO ' + (G.muted ? 'OFF' : 'ON');
    H.putRight(cols - 3, 0, rightTop, dim);
    H.rule(2, 1, cols - 4, dim, '-');

    if (cols >= 108) {
      drawCompass(G, Math.floor(cols / 2), 2, 3, 47, main, accent, dim, bone);
      // The two data panels sit together at the lower centre of the display
      // (the area around the aircraft's exhaust), leaving the upper sky clear.
      // The centre reticle and the heading tape above are intentionally unchanged.
      const panelW = 42 + 43, ly = rows - 9;
      // Left — propulsion.
      const lx = Math.floor((cols - panelW) / 2), lw = 42, lh = 7;
      H.box(lx, ly, lw, lh, 'PROPULSION / ENVELOPE', main, accent);
      const ly1 = ly + 1, ly2 = ly + 2, ly3 = ly + 3, ly4 = ly + 4, ly5 = ly + 5;
      H.put(lx + 2, ly1, 'SPD', dim);
      H.putRight(lx + 15, ly1, tel.speedTxt, G.thrustVis > 0.04 ? accent : bone);
      H.put(lx + 17, ly1, 'KM/H', dim);
      H.put(lx + 24, ly1, 'MACH', dim);
      H.put(lx + 29, ly1, tel.machTxt, tel.machVal >= 1 ? accent : main);
      H.put(lx + 2, ly2, 'THR', dim);
      H.put(lx + 6, ly2, '[F]', accent);
      drawThrottleBar(lx + 11, ly2, 26, G, hud);
      H.put(lx + 2, ly3, 'DRIVE', dim);
      H.put(lx + 9, ly3, tel.driveTxt, tel.driveTxt === 'COASTING' ? dim : accent);
      H.put(lx + 25, ly3, 'PEAK', dim);
      H.putRight(lx + 38, ly3, tel.peakTxt, main);
      H.put(lx + 2, ly4, 'STATE', dim);
      H.put(lx + 9, ly4, tel.stateTxt, stateColor(G, hud));
      H.put(lx + 25, ly4, 'LOAD', dim);
      H.put(lx + 31, ly4, tel.gTxt, main);
      H.put(lx + 2, ly5, 'HULL', dim);
      const hb = hullBar(21, G.hull);
      H.put(lx + 9, ly5, hb.fill, G.hull > 50 ? ok : warn);
      H.put(lx + 9 + hb.fill.length, ly5, hb.rest, dim);
      H.putRight(lx + 38, ly5, String(Math.round(G.hull)).padStart(3, ' ') + '%', G.hull > 50 ? ok : warn);

      // Right — navigation.
      const rw = 43, rx = lx + 42, ry = ly, rh = 7;
      H.box(rx, ry, rw, rh, 'NAVIGATION / HORIZON RUN', main, accent);
      const ry1 = ry + 1, ry2 = ry + 2, ry3 = ry + 3, ry4 = ry + 4, ry5 = ry + 5;
      H.put(rx + 2, ry1, 'HDG', dim);
      H.put(rx + 6, ry1, tel.hdg, bone);
      H.put(rx + 10, ry1, '[' + tel.card + ']', main);
      H.put(rx + 25, ry1, 'GS', dim);
      H.putRight(rx + 40, ry1, tel.speedTxt + ' KM/H', main);
      H.put(rx + 2, ry2, 'ALT', dim);
      H.put(rx + 6, ry2, tel.altTxt, bone);
      H.put(rx + 6 + tel.altTxt.length + 1, ry2, 'M', dim);
      H.put(rx + 24, ry2, 'AGL', dim);
      H.put(rx + 28, ry2, tel.aglTxt, tel.warn ? warn : bone);
      H.put(rx + 28 + tel.aglTxt.length + 1, ry2, 'M', dim);
      H.put(rx + 2, ry3, 'V/S', dim);
      H.put(rx + 6, ry3, tel.vsTxt, tel.vsTxt.charAt(0) === '-' ? accent : main);
      H.put(rx + 6 + tel.vsTxt.length + 1, ry3, 'M/S', dim);
      H.put(rx + 25, ry3, 'LOAD', dim);
      H.put(rx + 30, ry3, tel.gTxt, main);
      H.put(rx + 2, ry4, 'TGT', dim);
      H.put(rx + 6, ry4, tel.target.id, accent);
      H.put(rx + 11, ry4, tel.target.dist, bone);
      H.put(rx + 26, ry4, 'BRG', dim);
      H.put(rx + 30, ry4, tel.target.brg, tel.target.brg === '---' ? dim : main);
      H.put(rx + 2, ry5, 'SCORE', dim);
      H.putRight(rx + 22, ry5, tel.scoreTxt, bone);
      H.put(rx + 26, ry5, 'CHAIN', dim);
      H.put(rx + 32, ry5, 'x' + G.chain, accent);
    } else {
      drawCompact(G, hud, main, accent, dim, bone, warn, ok);
    }

    drawLadder(G, main, accent, dim, bone);
    drawReticle(G, main, accent, dim, bone);

    // Bottom key hints.
    const hint = cols >= 132
      ? '[F] THRUST   [W/S] PITCH   [A/D] BANK   [Q/E] RUDDER   [C] CAMERA   [H] CLEAN HUD   [P] PAUSE'
      : '[F] THRUST  [W/S] PITCH  [A/D] BANK  [C] VIEW  [H] HUD  [P] PAUSE';
    H.putCenter(rows - 1, hint, dim);
  }

  function drawCompact(G, hud, main, accent, dim, bone, warn, ok) {
    const cols = R.cols, rows = R.rows, tel = G.tel;
    // Heading tape stays in its old position; only the two data panels live low.
    drawCompass(G, Math.floor(cols / 2), 2, 3, 27, main, accent, dim, bone);
    const lw = 38, ly = rows - 9, lh = 7;
    const rw = 38, lx = Math.floor((cols - 76) / 2), rx = lx + 38, ry = ly, rh = 7;
    const ih = lh;
    // Left panel.
    H.box(lx, ly, lw, lh, 'PROPULSION', main, accent);
    H.put(lx + 2, ly + 1, 'SPD', dim); H.putRight(lx + 13, ly + 1, tel.speedTxt, G.thrustVis > 0.04 ? accent : bone);
    H.put(lx + 15, ly + 1, 'KM/H', dim); H.put(lx + 21, ly + 1, 'MACH', dim); H.put(lx + 26, ly + 1, tel.machTxt, tel.machVal >= 1 ? accent : main);
    H.put(lx + 2, ly + 2, 'THR', dim); H.put(lx + 6, ly + 2, '[F]', accent); drawThrottleBar(lx + 10, ly + 2, 24, G, hud);
    H.put(lx + 2, ly + 3, 'STATE', dim); H.put(lx + 9, ly + 3, tel.stateTxt, stateColor(G, hud));
    H.put(lx + 2, ly + 4, 'DRIVE', dim); H.put(lx + 9, ly + 4, tel.driveTxt, tel.driveTxt === 'COASTING' ? dim : accent);
    H.put(lx + 23, ly + 4, 'PEAK', dim); H.putRight(lx + 35, ly + 4, tel.peakTxt, main);
    H.put(lx + 2, ly + 5, 'HULL', dim); const hb = hullBar(18, G.hull); H.put(lx + 8, ly + 5, hb.fill, G.hull > 50 ? ok : warn); H.put(lx + 8 + hb.fill.length, ly + 5, hb.rest, dim); H.putRight(lx + 35, ly + 5, Math.round(G.hull) + '%', G.hull > 50 ? ok : warn);
    // Right panel.
    H.box(rx, ry, rw, rh, 'NAVIGATION', main, accent);
    H.put(rx + 2, ry + 1, 'HDG', dim); H.put(rx + 6, ry + 1, tel.hdg, bone); H.put(rx + 10, ry + 1, '[' + tel.card + ']', main);
    H.put(rx + 21, ry + 1, 'GS', dim); H.putRight(rx + 35, ry + 1, tel.speedTxt, main);
    H.put(rx + 2, ry + 2, 'ALT', dim); H.put(rx + 6, ry + 2, tel.altTxt, bone); H.put(rx + 6 + tel.altTxt.length + 1, ry + 2, 'M', dim);
    H.put(rx + 21, ry + 2, 'AGL', dim); H.putRight(rx + 35, ry + 2, tel.aglTxt + ' M', tel.warn ? warn : bone);
    H.put(rx + 2, ry + 3, 'V/S', dim); H.put(rx + 6, ry + 3, tel.vsTxt, main); H.put(rx + 21, ry + 3, 'LOAD', dim); H.put(rx + 26, ry + 3, tel.gTxt, main);
    H.put(rx + 2, ry + 4, 'TGT', dim); H.put(rx + 6, ry + 4, tel.target.id + ' ' + tel.target.dist, accent);
    H.put(rx + 21, ry + 4, 'BRG', dim); H.putRight(rx + 35, ry + 4, tel.target.brg, main);
    H.put(rx + 2, ry + 5, 'SCORE', dim); H.putRight(rx + 20, ry + 5, tel.scoreTxt, bone); H.put(rx + 23, ry + 5, 'CHAIN', dim); H.putRight(rx + 35, ry + 5, 'x' + G.chain, accent);
  }

  // ---------------------------------------------------------------------------
  // Clean mode — just enough data to stay in the sky.
  // ---------------------------------------------------------------------------
  function drawClean(G, hud) {
    const cols = R.cols, rows = R.rows, tel = G.tel, scn = G.scn;
    const main = hud.main, accent = hud.accent, dim = hud.dim, bone = hud.bone;
    H.put(2, 0, 'HORIZON//ZERO', accent);
    H.put(16, 0, '/', dim);
    H.put(18, 0, scn.code, bone);
    H.putRight(cols - 3, 0, 'CLEAN HUD  [H]', dim);
    drawReticle(G, main, accent, dim, bone);
    H.put(2, rows - 1, 'SPD ' + tel.speedTxt + ' KM/H  MACH ' + tel.machTxt + '  ' + tel.stateTxt, tel.machVal >= 1 ? accent : bone);
    H.putRight(cols - 3, rows - 1, '[F] THRUST   [P] PAUSE', dim);
  }

  // ---------------------------------------------------------------------------
  // Alerts, toasts and crash UI
  // ---------------------------------------------------------------------------
  function drawMessages(G, hud) {
    const cols = R.cols, rows = R.rows, cx = cols / 2;
    const main = hud.main, accent = hud.accent, dim = hud.dim, bone = hud.bone, warn = hud.warn;
    const t = G.visTime || 0;
    if (G.toast && t < G.toast.until) {
      const a = G.toast.until - t;
      const flash = a < 0.35 && (Math.floor(t * 22) & 1) === 0;
      if (!flash) {
        const row = 5;
        const title = '>> ' + G.toast.title + ' <<';
        if (cols < 100) {
          H.putCenter(row, G.toast.title.slice(0, cols - 4), G.toast.color === 'warn' ? warn : accent);
          if (G.toast.sub) H.putCenter(row + 1, G.toast.sub.slice(0, cols - 4), bone);
        } else {
          H.putCenter(row, title, G.toast.color === 'warn' ? warn : accent);
          if (G.toast.sub) H.putCenter(row + 1, G.toast.sub, bone);
          H.putCenter(row + 2, '................................', dim);
        }
      }
    }
    if (G.warnLevel && !G.crashed) {
      const blink = (Math.floor(t * 5.2) & 1) === 0;
      const row = Math.floor(rows * 0.5) - 8;
      if (blink) {
        H.putCenter(row, '!!  TERRAIN  //  PULL UP  !!', warn);
        H.putCenter(row + 1, 'CLIMB NOW - PROXIMITY ALERT', bone);
      } else {
        H.putCenter(row, '    TERRAIN WARNING    ', warn);
      }
    }
    if (G.crashed) {
      const row = Math.floor(rows * 0.5) - 9;
      const age = G.crashAge || 0;
      const blink = (Math.floor(t * 8) & 1) === 0;
      H.putCenter(row, '!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!', warn);
      H.putCenter(row + 1, '!!       TERRAIN IMPACT       !!', blink ? bone : warn);
      H.putCenter(row + 2, '!!   HULL BREACH / NO SIGNAL  !!', warn);
      H.putCenter(row + 4, 'AUTO RECOVERY IN ' + Math.max(0, 2.2 - age).toFixed(1) + ' S', bone);
      H.putCenter(row + 5, 'HOLD F TO RESTART AT 60.0 KM/H AFTER RECOVERY', dim);
    }
  }

  // ---------------------------------------------------------------------------
  // Public entry
  // ---------------------------------------------------------------------------
  H.render = function (G) {
    R.clearHud();
    if (G.mode === 'title') return;
    const hud = G.scn.hudPacked;
    const cols = R.cols, rows = R.rows, cx = cols / 2, mid = Math.floor(cols / 2);
    // Clean letterbox for the top strip and the reticle read-outs.
    H.blank(0, 0, cols, 2);
    if (G.hudMode === 'clean') {
      H.blank(0, rows - 1, cols, 1);
    } else {
      const pW = cols >= 108 ? 85 : 76, pX = Math.floor((cols - pW) / 2);
      H.blank(pX, rows - 9, pW, 7);
      H.blank(0, rows - 1, cols, 1);
      if (cols >= 108) H.blank(mid - 24, 2, 49, 3); else H.blank(mid - 14, 2, 29, 3);
    }
    if (G.toast && (G.visTime || 0) < G.toast.until) H.blank(cx - 36, 5, 72, 3);
    if (G.crashed) H.blank(cx - 31, Math.floor(rows * 0.5) - 9, 62, 8);
    else if (G.warnLevel) H.blank(cx - 28, Math.floor(rows * 0.5) - 8, 56, 2);
    if (G.hudMode === 'clean') drawClean(G, hud);
    else drawFull(G, hud);
    drawMessages(G, hud);
  };
  H.cardinal = cardinal;
})();
