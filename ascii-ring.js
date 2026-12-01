(() => {
  'use strict';

  const canvas = document.getElementById('art');
  const ctx = canvas && canvas.getContext('2d');
  const motionBtn = document.getElementById('motion');
  const replayBtn = document.getElementById('replay');
  if (!canvas || !ctx) {
    if (motionBtn) motionBtn.disabled = true;
    return;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const RAMP = ' .,:;-=+*#%@';
  const SPARK = '✦+*·';

  let width = 1;
  let height = 1;
  let cols = 90;
  let rows = 58;
  let cellW = 7;
  let cellH = 10;
  let fontSize = 10;
  let offsetX = 0;
  let offsetY = 0;

  let time = reduced.matches ? 6.5 : 0;
  let paused = reduced.matches;
  let last = 0;
  let frame = null;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  };
  const hash = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // Materials:
  // 0 = Velvet box exterior (royal burgundy-rose)
  // 1 = Rose-gold trim along box seams
  // 2 = Plush velvet interior cushion (crimson-plum)
  // 3 = Rose-gold ring band & 4 prongs
  // 4 = Brilliant-cut solitaire diamond (icy crystal + rainbow fire)
  // 5 = Glowing rose heart inside the open lid

  const basePoints = [];
  const lidPoints = [];

  function pushFace(target, ox, oy, oz, ux, uy, uz, vx, vy, vz, nx, ny, nz, step, mat, trimEdge) {
    const uLen = Math.hypot(ux, uy, uz);
    const vLen = Math.hypot(vx, vy, vz);
    const nu = Math.max(2, Math.round(uLen / step));
    const nv = Math.max(2, Math.round(vLen / step));
    for (let i = 0; i <= nu; i++) {
      const a = i / nu;
      for (let j = 0; j <= nv; j++) {
        const b = j / nv;
        const isEdge = trimEdge && (i === 0 || i === nu || j === 0 || j === nv);
        target.push({
          x: ox + ux * a + vx * b,
          y: oy + uy * a + vy * b,
          z: oz + uz * a + vz * b,
          nx, ny, nz,
          mat: isEdge ? 1 : mat,
          phase: hash(target.length * 13.7 + i * 3 + j * 7) * TAU
        });
      }
    }
  }

  function addBox(target, x0, y0, z0, x1, y1, z1, step, mat, skipTop, skipBottom) {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    pushFace(target, x0, y0, z1, sx, 0, 0, 0, sy, 0, 0, 0, 1, step, mat, true);
    pushFace(target, x0, y0, z0, sx, 0, 0, 0, sy, 0, 0, 0, -1, step, mat, true);
    pushFace(target, x0, y0, z0, 0, 0, sz, 0, sy, 0, -1, 0, 0, step, mat, true);
    pushFace(target, x1, y0, z0, 0, 0, sz, 0, sy, 0, 1, 0, 0, step, mat, true);
    if (!skipTop) pushFace(target, x0, y1, z0, sx, 0, 0, 0, 0, sz, 0, 1, 0, step, mat, true);
    if (!skipBottom) pushFace(target, x0, y0, z0, sx, 0, 0, 0, 0, sz, 0, -1, 0, step, mat, true);
  }

  function buildGeometry() {
    // 1. Lower velvet ring box
    addBox(basePoints, -0.78, -0.50, -0.70, 0.78, 0.02, 0.70, 0.058, 0, true, false);

    // 2. Plush curved velvet cushion inside the base
    for (let i = 0; i <= 24; i++) {
      const x = -0.68 + (1.36 * i) / 24;
      for (let j = 0; j <= 20; j++) {
        const z = -0.60 + (1.20 * j) / 20;
        const y = -0.02 + 0.08 * Math.sin((Math.PI * Math.abs(z)) / 0.60);
        const ny = 1;
        const nz = ((0.08 * Math.PI) / 0.60) * Math.cos((Math.PI * Math.abs(z)) / 0.60) * (z >= 0 ? -1 : 1);
        const nl = Math.hypot(ny, nz);
        basePoints.push({
          x, y, z,
          nx: 0, ny: ny / nl, nz: nz / nl,
          mat: 2,
          phase: hash(i * 19 + j * 37) * TAU
        });
      }
    }

    // 3. Hinged upper velvet lid (hinge along y = 0.02, z = -0.70)
    addBox(lidPoints, -0.78, 0.02, -0.70, 0.78, 0.42, 0.70, 0.06, 0, false, true);

    // Glowing heart motif on the inner lid lining (faces viewer when lid swings up & back!)
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * TAU;
      const hx = (16 * Math.sin(t) ** 3) / 56;
      const hz = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 56;
      lidPoints.push({
        x: hx,
        y: 0.36,
        z: hz,
        nx: 0, ny: -1, nz: 0,
        mat: 5,
        phase: i * 0.25
      });
    }

    // 4. Prominent Rose-Gold Ring Band (facing viewer cleanly in the XY plane!)
    const R = 0.37;
    const r = 0.068;
    const cy = 0.27;
    const nu = 96;
    const nv = 18;
    for (let i = 0; i < nu; i++) {
      const u = (i / nu) * TAU;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < nv; j++) {
        const v = (j / nv) * TAU;
        const cv = Math.cos(v), sv = Math.sin(v);
        basePoints.push({
          x: (R + r * cv) * cu,
          y: cy + (R + r * cv) * su,
          z: r * sv,
          nx: cv * cu,
          ny: cv * su,
          nz: sv,
          mat: 3,
          phase: hash(i * 29 + j * 11) * TAU
        });
      }
    }

    // 5. Four delicate rose-gold prongs cradling the diamond
    const girdleY = cy + R + 0.16;
    const girdleR = 0.23;
    for (let k = 0; k < 4; k++) {
      const ang = ((k + 0.5) * TAU) / 4;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let s = 0; s <= 14; s++) {
        const f = s / 14;
        const pr = 0.09 + f * (girdleR + 0.025 - 0.09);
        const py = cy + R - 0.02 + f * (girdleY + 0.085 - (cy + R - 0.02));
        for (let a = 0; a < 5; a++) {
          const oa = (a / 5) * TAU;
          basePoints.push({
            x: pr * ca + Math.cos(oa) * 0.02,
            y: py,
            z: pr * sa + Math.sin(oa) * 0.02,
            nx: ca, ny: 0.25, nz: sa,
            mat: 3,
            phase: k * 1.5 + s * 0.3
          });
        }
      }
    }

    // 6. Brilliant-cut Solitaire Diamond (pavilion + crown + table)
    const tableY = girdleY + 0.095;
    const tableR = 0.14;
    const culetY = cy + R + 0.01;
    const facets = 16;

    function sampleTri(p0, p1, p2, steps, facetId) {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const mx = (p0[0] + p1[0] + p2[0]) / 3;
      const my = (p0[1] + p1[1] + p2[1]) / 3 - girdleY;
      const mz = (p0[2] + p1[2] + p2[2]) / 3;
      if (nx * mx + ny * my + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }

      for (let i = 0; i <= steps; i++) {
        for (let j = 0; j <= steps - i; j++) {
          const a = i / steps;
          const b = j / steps;
          const c = 1 - a - b;
          basePoints.push({
            x: p0[0] * c + p1[0] * a + p2[0] * b,
            y: p0[1] * c + p1[1] * a + p2[1] * b,
            z: p0[2] * c + p1[2] * a + p2[2] * b,
            nx, ny, nz,
            mat: 4,
            phase: facetId * 0.91 + (i + j) * 0.18
          });
        }
      }
    }

    const culet = [0, culetY, 0];
    const tableCenter = [0, tableY, 0];
    for (let i = 0; i < facets; i++) {
      const a0 = (i * TAU) / facets;
      const a1 = ((i + 1) * TAU) / facets;
      const g0 = [girdleR * Math.cos(a0), girdleY, girdleR * Math.sin(a0)];
      const g1 = [girdleR * Math.cos(a1), girdleY, girdleR * Math.sin(a1)];
      const t0 = [tableR * Math.cos(a0), tableY, tableR * Math.sin(a0)];
      const t1 = [tableR * Math.cos(a1), tableY, tableR * Math.sin(a1)];
      sampleTri(g0, g1, culet, 5, i * 3);
      sampleTri(g0, g1, t0, 4, i * 3 + 1);
      sampleTri(g1, t1, t0, 4, i * 3 + 2);
      sampleTri(t0, t1, tableCenter, 4, i * 3 + 3);
    }

    [basePoints, lidPoints].forEach((arr) => {
      arr.forEach((p, idx) => {
        p.sx = (hash(idx * 17.3 + p.mat * 5) - 0.5) * 3.6;
        p.sy = (hash(idx * 31.1 + p.mat * 9) - 0.5) * 3.2;
        p.sz = (hash(idx * 47.9 + p.mat * 13) - 0.5) * 3.6;
      });
    });
  }

  buildGeometry();

  const stars = Array.from({ length: 55 }, (_, i) => ({
    x: hash(i * 19 + 1),
    y: hash(i * 37 + 3),
    phase: hash(i * 53 + 7) * TAU,
    speed: 1.0 + hash(i * 71 + 9) * 1.4
  }));

  function shadeColor(mat, diff, spec, phase, t) {
    if (mat === 0) {
      // Rich luminous burgundy-rose velvet box (clearly readable against dark bg)
      const b = 0.28 + 0.58 * diff + 0.28 * spec;
      return {
        r: clamp(Math.round(112 + b * 138), 72, 248),
        g: clamp(Math.round(30 + b * 66), 20, 125),
        b: clamp(Math.round(68 + b * 102), 45, 185),
        lum: clamp(b * 0.9, 0.22, 0.96)
      };
    }
    if (mat === 1) {
      // Bright rose-gold seam trim
      const b = 0.45 + 0.48 * diff + 0.48 * spec;
      return {
        r: clamp(Math.round(215 + b * 40), 175, 255),
        g: clamp(Math.round(158 + b * 78), 120, 240),
        b: clamp(Math.round(135 + b * 75), 98, 222),
        lum: clamp(b * 0.95, 0.48, 1)
      };
    }
    if (mat === 2) {
      // Plush crimson-rose velvet cushion
      const b = 0.24 + 0.56 * diff + 0.24 * spec;
      return {
        r: clamp(Math.round(118 + b * 128), 70, 246),
        g: clamp(Math.round(34 + b * 64), 22, 122),
        b: clamp(Math.round(72 + b * 96), 46, 182),
        lum: clamp(b * 0.88, 0.24, 0.94)
      };
    }
    if (mat === 3) {
      // Gleaming champagne / rose-gold ring band & prongs
      const shine = Math.pow(spec, 1.3);
      const b = 0.48 + 0.48 * diff + 0.72 * shine;
      return {
        r: clamp(Math.round(225 + b * 30), 195, 255),
        g: clamp(Math.round(172 + b * 75), 140, 248),
        b: clamp(Math.round(138 + b * 90), 108, 236),
        lum: clamp(b, 0.55, 1)
      };
    }
    if (mat === 5) {
      // Soft glowing pink heart inside the lid
      const pulse = 0.78 + 0.22 * Math.sin(t * 2.8 + phase);
      return {
        r: 255,
        g: Math.round(155 * pulse + 55),
        b: Math.round(200 * pulse + 40),
        lum: 0.98
      };
    }
    // mat === 4: Brilliant-cut Diamond with prismatic fire
    const glint = Math.pow(Math.max(0, Math.sin(t * 3.8 + phase * 2.1)), 6);
    const fire = Math.sin(t * 2.4 + phase * 3.0);
    const b = clamp(0.55 + 0.42 * diff + 0.85 * spec + 0.65 * glint, 0.5, 1.38);
    let r = 222 + b * 33;
    let g = 238 + b * 22;
    let bl = 255;
    if (glint > 0.32) {
      if (fire > 0.33) { r = 255; g = 185; bl = 238; }
      else if (fire < -0.33) { r = 158; g = 245; bl = 255; }
      else { r = 255; g = 246; bl = 198; }
    }
    return {
      r: clamp(Math.round(r), 175, 255),
      g: clamp(Math.round(g), 192, 255),
      b: clamp(Math.round(bl), 210, 255),
      lum: clamp(b, 0.55, 1),
      glint
    };
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    ctx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = (Math.sin(time * s.speed + s.phase) + 1) * 0.5;
      if (tw < 0.3) continue;
      ctx.fillStyle = `rgba(244, 204, 228, ${(tw * 0.42).toFixed(2)})`;
      ctx.fillText(tw > 0.82 ? '+' : '·', s.x * width, s.y * height);
    }

    const assemble = ease(time / 1.8);
    const wiggle = time > 1.9 && time < 2.45 ? 4 * Math.sin(((time - 1.9) / 0.55) * Math.PI) : 0;
    const swing = 102 * ease((time - 2.35) / 1.95);
    const settle = time > 4.3 ? -4.5 * Math.sin(clamp((time - 4.3) / 0.65, 0, 1) * Math.PI) : 0;
    // POSITIVE hinge angle swings front (+z) UPWARD (+y) and BACKWARD (-z) cleanly behind the ring!
    const lidAngle = ((wiggle + swing + settle) * Math.PI) / 180;
    const lidCos = Math.cos(lidAngle);
    const lidSin = Math.sin(lidAngle);
    // Ring starts rising once the lid is ~60% open (≈3.3s) and is fully up by ≈4.6s
    const ringRise = ease((time - 3.3) / 1.3);

    // Keep camera smoothly showcasing the front 3/4 view so the circular ring & open lid always shine!
    const yawDeg = reduced.matches ? 24 : (28 * Math.sin(time * 0.58 + 0.55) + 6 * Math.sin(time * 0.25));
    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = ((22 - 7 * ease((time - 3.4) / 2.8)) * Math.PI) / 180;
    const zoom = 1.02 + 0.26 * ease((time - 3.5) / 3.0);

    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cpitch = Math.cos(pitch), spitch = Math.sin(pitch);

    const l1x = -0.35, l1y = 0.68, l1z = 0.64;
    const l2x = Math.cos(time * 0.9) * 0.62, l2y = 0.52, l2z = 0.58;

    const zBuf = new Float32Array(cols * rows);
    zBuf.fill(-1e9);
    const chBuf = new Array(cols * rows);
    const colBuf = new Array(cols * rows);
    const glints = [];

    const camDist = 3.55;
    // Aspect-true projection: scaleX in cells, scaleY in cells scaled by (cellW / cellH) so spheres/rings are perfectly round!
    const unitPx = Math.min(width, height) * 0.82 * zoom;
    const scaleX = unitPx / cellW;
    const scaleY = unitPx / cellH;
    const rampMax = RAMP.length - 1;

    function projectSet(arr, isLid) {
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        let x = p.x;
        let y = p.y;
        let z = p.z;
        let nx = p.nx;
        let ny = p.ny;
        let nz = p.nz;

        // Hinge lid UPWARD around (y = 0.02, z = -0.70):
        // At lidAngle = +90deg, front point (hy=0, hz=+1.4) moves to (hy=+1.4, hz=0) -> UP!
        if (isLid && lidAngle > 0.0001) {
          const hy = y - 0.02;
          const hz = z + 0.70;
          y = 0.02 + hy * lidCos + hz * lidSin;
          z = -0.70 - hy * lidSin + hz * lidCos;
          const nny = ny * lidCos + nz * lidSin;
          const nnz = -ny * lidSin + nz * lidCos;
          ny = nny;
          nz = nnz;
        }

        // Ring + diamond stay hidden inside the closed box, then rise up only after the lid opens
        if (p.mat === 3 || p.mat === 4) {
          if (ringRise <= 0.001) continue;
          y -= (1 - ringRise) * 1.0;
          if (y < -0.01) continue;
        } else if (assemble < 0.999) {
          const k = 1 - assemble;
          x += p.sx * k;
          y += p.sy * k;
          z += p.sz * k;
        }

        // Smoothly recenter slightly downward as the lid opens tall above the box
        y -= 0.24 * ease((time - 2.35) / 2.0);

        // Rotate by yaw (around Y) then pitch (around X)
        const rx = x * cyaw + z * syaw;
        const rz1 = -x * syaw + z * cyaw;
        const ry = y * cpitch - rz1 * spitch;
        const rz = y * spitch + rz1 * cpitch;

        const rnx = nx * cyaw + nz * syaw;
        const rnz1 = -nx * syaw + nz * cyaw;
        const rny = ny * cpitch - rnz1 * spitch;
        const rnz = ny * spitch + rnz1 * cpitch;

        const depth = camDist - rz;
        if (depth < 0.4) continue;
        const inv = 1 / depth;

        const sx = Math.round(cols * 0.5 + rx * scaleX * inv);
        const sy = Math.round(rows * 0.58 - ry * scaleY * inv);
        if (sx < 0 || sx >= cols || sy < 0 || sy >= rows) continue;

        const idx = sy * cols + sx;
        if (rz <= zBuf[idx]) continue;
        zBuf[idx] = rz;

        const d1 = Math.max(0, rnx * l1x + rny * l1y + rnz * l1z);
        const d2 = Math.max(0, rnx * l2x + rny * l2y + rnz * l2z);
        const diff = clamp(d1 * 0.78 + d2 * 0.45, 0, 1);

        const hx = l1x, hy = l1y, hz = l1z + 1;
        const hl = Math.hypot(hx, hy, hz) || 1;
        const spec = Math.pow(Math.max(0, (rnx * hx + rny * hy + rnz * hz) / hl), p.mat === 4 ? 14 : 6);

        const c = shadeColor(p.mat, diff, spec, p.phase, time);
        const ci = clamp(Math.round(c.lum * rampMax), 1, rampMax);
        chBuf[idx] = p.mat === 5 ? '♡' : (p.mat === 4 && c.glint > 0.7 ? SPARK[i % SPARK.length] : RAMP[ci]);
        colBuf[idx] = `rgb(${c.r},${c.g},${c.b})`;

        if (p.mat === 4 && c.glint > 0.84 && glints.length < 7 && assemble > 0.95 && lidAngle > 0.4) {
          glints.push({ sx, sy, r: c.r, g: c.g, b: c.b });
        }
      }
    }

    projectSet(basePoints, false);
    projectSet(lidPoints, true);

    for (let y = 0; y < rows; y++) {
      const py = offsetY + y * cellH;
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const ch = chBuf[idx];
        if (!ch) continue;
        ctx.fillStyle = colBuf[idx];
        ctx.fillText(ch, offsetX + x * cellW, py);
      }
    }

    for (let i = 0; i < glints.length; i++) {
      const g = glints[i];
      const gx = offsetX + g.sx * cellW;
      const gy = offsetY + g.sy * cellH;
      ctx.fillStyle = `rgba(${g.r},${g.g},${g.b},0.9)`;
      ctx.fillText('✦', gx, gy);
      ctx.fillStyle = `rgba(${g.r},${g.g},${g.b},0.48)`;
      ctx.fillText('─', gx - cellW, gy);
      ctx.fillText('─', gx + cellW, gy);
      ctx.fillText('│', gx, gy - cellH);
      ctx.fillText('│', gx, gy + cellH);
    }
  }

  function tick(now) {
    frame = null;
    if (paused || document.hidden) {
      last = 0;
      return;
    }
    if (last) {
      time += Math.min((now - last) / 1000, 0.05);
    }
    last = now;
    render();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    last = 0;
    if (motionBtn) {
      motionBtn.textContent = paused ? '♡ Devam et' : '♡ Durdur';
      motionBtn.setAttribute('aria-pressed', String(paused));
    }
    if (!paused && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fontSize = clamp(Math.floor(Math.min(width / 56, height / 48)), 7, 11);
    ctx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    cellW = ctx.measureText('M').width || fontSize * 0.6;
    cellH = fontSize * 1.02;

    cols = Math.max(54, Math.floor(width / cellW));
    rows = Math.max(38, Math.floor(height / cellH));
    offsetX = (width - cols * cellW) * 0.5;
    offsetY = (height - rows * cellH) * 0.5;
    render();
  }

  if (motionBtn) {
    motionBtn.onclick = () => {
      paused = !paused;
      sync();
    };
  }
  if (replayBtn) {
    replayBtn.onclick = () => {
      time = reduced.matches ? 6.5 : 0;
      paused = reduced.matches;
      render();
      sync();
    };
  }

  reduced.addEventListener('change', (e) => {
    paused = e.matches;
    if (e.matches && time < 5.5) time = 6.5;
    render();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(canvas);
  resize();
  sync();
})();
