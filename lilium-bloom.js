(() => {
  'use strict';

  const canvas = document.getElementById('art');
  const out = canvas && canvas.getContext('2d');
  const off = document.createElement('canvas');
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const RAMP = ' .,:;=+*#%@';
  let cols = 80, rows = 70, cellW = 6, cellH = 8, fontSize = 8, offsetX = 0, offsetY = 0;
  const motionBtn = document.getElementById('motion');
  const replayBtn = document.getElementById('replay');
  if (!canvas || !out) {
    if (motionBtn) motionBtn.disabled = true;
    return;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;

  let width = 1;
  let height = 1;
  let time = reduced.matches ? 9.5 : 0;
  let paused = reduced.matches;
  let last = 0;
  let frame = null;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const hash = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // Ambient sparkling stardust particles (like 00:04 in the video)
  const sparks = Array.from({ length: 42 }, (_, i) => ({
    x: 0.24 + hash(i * 19 + 1) * 0.52,
    y: 0.14 + hash(i * 31 + 3) * 0.72,
    r: 0.7 + hash(i * 43 + 5) * 1.4,
    phase: hash(i * 59 + 7) * TAU,
    speed: 1.2 + hash(i * 71 + 9) * 1.6,
    driftX: (hash(i * 83 + 11) - 0.5) * 0.015,
    driftY: (hash(i * 97 + 13) - 0.5) * 0.015
  }));

  // Botanical architecture matching Lilium Orientalis from the video:
  // Main central stalk + 3 graceful branches + apical unopened bud
  const stalks = [
    // Main central stalk up to the apical bud
    { bx: 0.50, by: 0.90, cx: 0.505, cy: 0.54, tx: 0.495, ty: 0.21, growAt: 0.35, w: 4.4 },
    // Left upper branch -> top-left bloom
    { bx: 0.50, by: 0.52, cx: 0.44, cy: 0.44, tx: 0.39, ty: 0.36, growAt: 1.15, w: 2.6 },
    // Right mid branch -> center-right hero bloom
    { bx: 0.50, by: 0.58, cx: 0.56, cy: 0.50, tx: 0.59, ty: 0.45, growAt: 1.05, w: 3.0 },
    // Lower left branch -> lower-left bloom
    { bx: 0.50, by: 0.68, cx: 0.45, cy: 0.62, tx: 0.415, ty: 0.585, growAt: 1.25, w: 2.6 }
  ];

  // Alternating narrow lance-shaped lily leaves fanning out from the main stalk
  const leaves = [
    { u: 0.18, side: -1, len: 0.16, arch: -0.05, wid: 0.017, growAt: 0.85 },
    { u: 0.22, side:  1, len: 0.17, arch: -0.04, wid: 0.018, growAt: 0.92 },
    { u: 0.30, side: -1, len: 0.18, arch: -0.04, wid: 0.018, growAt: 1.02 },
    { u: 0.34, side:  1, len: 0.17, arch: -0.03, wid: 0.017, growAt: 1.08 },
    { u: 0.42, side: -1, len: 0.16, arch: -0.02, wid: 0.016, growAt: 1.18 },
    { u: 0.46, side:  1, len: 0.16, arch: -0.03, wid: 0.016, growAt: 1.24 },
    { u: 0.54, side: -1, len: 0.14, arch: -0.02, wid: 0.015, growAt: 1.32 },
    { u: 0.59, side:  1, len: 0.14, arch: -0.02, wid: 0.015, growAt: 1.38 },
    { u: 0.67, side: -1, len: 0.12, arch: -0.01, wid: 0.014, growAt: 1.48 },
    { u: 0.72, side:  1, len: 0.12, arch: -0.01, wid: 0.014, growAt: 1.54 }
  ];

  // Three stargazer lily blooms (positioned just like the video)
  const blooms = [
    // Top-left lily
    { stalkIdx: 1, size: 0.122, rot: -0.26, tiltX: 0.94, tiltY: 0.88, wireAt: 2.35, solidAt: 4.55, phase: 0.5 },
    // Lower-left lily
    { stalkIdx: 3, size: 0.118, rot: -0.14, tiltX: 0.92, tiltY: 0.92, wireAt: 2.55, solidAt: 4.85, phase: 2.1 },
    // Hero right-center lily (slightly larger, facing viewer)
    { stalkIdx: 2, size: 0.142, rot:  0.18, tiltX: 0.97, tiltY: 0.93, wireAt: 2.15, solidAt: 4.30, phase: 3.7 }
  ];

  function quadPt(s, u, sway) {
    const inv = 1 - u;
    const bx = s.bx + (s.by < 0.85 ? sway * 0.45 : 0);
    return {
      x: inv * inv * bx + 2 * inv * u * (s.cx + sway * 0.55) + u * u * (s.tx + sway),
      y: inv * inv * s.by + 2 * inv * u * s.cy + u * u * s.ty
    };
  }

  function drawStalk(s, grow, wireAmt, solidAmt, sway, S, ox, oy) {
    if (grow <= 0.01) return;
    const steps = 22;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const p = quadPt(s, (i / steps) * grow, sway);
      pts.push({ x: ox + p.x * S, y: oy + p.y * S });
    }

    // Solid shaded botanical stem
    if (solidAmt > 0.01) {
      ctx.save();
      ctx.lineCap = 'round';
      const grad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
      grad.addColorStop(0, `rgba(24, 92, 34, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(48, 152, 54, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(1, `rgba(98, 198, 76, ${solidAmt.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = s.w * (S / 520);
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();

      // Subtle sunlit highlight ridge along stem
      ctx.strokeStyle = `rgba(175, 240, 128, ${(solidAmt * 0.42).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, s.w * 0.28 * (S / 520));
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x - 1, p.y) : ctx.moveTo(p.x - 1, p.y)));
      ctx.stroke();
      ctx.restore();
    }

    // Crisp technical wireframe overlay during assembly phase
    if (wireAmt > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(148, 255, 168, ${(wireAmt * 0.65).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      const halfW = s.w * 0.55 * (S / 520);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x + side * halfW, p.y) : ctx.moveTo(p.x + side * halfW, p.y)));
        ctx.stroke();
      }
      // Cross ticks on stem mesh
      for (let i = 2; i < pts.length; i += 3) {
        const p = pts[i];
        ctx.beginPath();
        ctx.moveTo(p.x - halfW, p.y);
        ctx.lineTo(p.x + halfW, p.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawLeaf(lf, grow, wireAmt, solidAmt, sway, S, ox, oy) {
    if (grow <= 0.02) return;
    const base = quadPt(stalks[0], lf.u, sway * lf.u);
    const bx = ox + base.x * S;
    const by = oy + base.y * S;
    const L = lf.len * grow * S;
    const W = lf.wid * grow * S;
    const dir = lf.side;

    // Curved lance leaf control points
    const midX = bx + dir * L * 0.52;
    const midY = by - L * 0.22 + lf.arch * S;
    const tipX = bx + dir * L;
    const tipY = by + L * 0.14;

    const upperPts = [];
    const lowerPts = [];
    const spinePts = [];
    const segs = 12;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const inv = 1 - t;
      const cx = inv * inv * bx + 2 * inv * t * midX + t * t * tipX;
      const cy = inv * inv * by + 2 * inv * t * midY + t * t * tipY;
      // Tangent
      const tx = 2 * inv * (midX - bx) + 2 * t * (tipX - midX);
      const ty = 2 * inv * (midY - by) + 2 * t * (tipY - midY);
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl;
      const ny = tx / tl;
      const profile = Math.sin(t * Math.PI) * Math.pow(1 - t * 0.25, 0.7) * W;
      spinePts.push({ x: cx, y: cy });
      upperPts.push({ x: cx + nx * profile, y: cy + ny * profile });
      lowerPts.push({ x: cx - nx * profile, y: cy - ny * profile });
    }

    if (solidAmt > 0.01) {
      ctx.save();
      const grad = ctx.createLinearGradient(bx, by, tipX, tipY);
      grad.addColorStop(0, `rgba(22, 82, 30, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(54, 154, 58, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(1, `rgba(116, 206, 84, ${solidAmt.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      upperPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      for (let i = segs; i >= 0; i--) ctx.lineTo(lowerPts[i].x, lowerPts[i].y);
      ctx.closePath();
      ctx.fill();

      // Leaf central vein
      ctx.strokeStyle = `rgba(165, 232, 120, ${(solidAmt * 0.5).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      spinePts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();
    }

    if (wireAmt > 0.01) {
      ctx.save();
      ctx.strokeStyle = `rgba(144, 255, 168, ${(wireAmt * 0.55).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      upperPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      for (let i = segs; i >= 0; i--) ctx.lineTo(lowerPts[i].x, lowerPts[i].y);
      ctx.closePath();
      ctx.stroke();
      for (let i = 2; i < segs; i += 2) {
        ctx.beginPath();
        ctx.moveTo(upperPts[i].x, upperPts[i].y);
        ctx.lineTo(lowerPts[i].x, lowerPts[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawApexBud(x, y, S, wireAmt, solidAmt, grow) {
    if (grow <= 0.02) return;
    const h = 0.072 * S * grow;
    const w = 0.024 * S * grow;

    ctx.save();
    ctx.translate(x, y);

    if (solidAmt > 0.01) {
      const grad = ctx.createLinearGradient(0, h * 0.15, 0, -h);
      grad.addColorStop(0, `rgba(68, 158, 62, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(0.52, `rgba(190, 218, 128, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(0.78, `rgba(245, 154, 190, ${solidAmt.toFixed(3)})`);
      grad.addColorStop(1, `rgba(222, 68, 134, ${solidAmt.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.12);
      ctx.bezierCurveTo(-w * 1.15, -h * 0.25, -w * 0.85, -h * 0.78, 0, -h);
      ctx.bezierCurveTo(w * 0.85, -h * 0.78, w * 1.15, -h * 0.25, 0, h * 0.12);
      ctx.fill();
    }

    if (wireAmt > 0.01) {
      ctx.strokeStyle = `rgba(255, 224, 240, ${(wireAmt * 0.72).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.12);
      ctx.bezierCurveTo(-w * 1.15, -h * 0.25, -w * 0.85, -h * 0.78, 0, -h);
      ctx.bezierCurveTo(w * 0.85, -h * 0.78, w * 1.15, -h * 0.25, 0, h * 0.12);
      ctx.stroke();
      for (let r = 1; r <= 4; r++) {
        const t = r / 5;
        const rw = Math.sin(t * Math.PI) * w * 0.92;
        const ry = -h * t;
        ctx.beginPath();
        ctx.moveTo(-rw, ry);
        ctx.lineTo(rw, ry);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, h * 0.12);
      ctx.lineTo(0, -h);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawWireframePetal(len, wid, alpha) {
    if (alpha <= 0.01) return;
    const rings = 7;
    const cols = 4;

    function petalPt(u, v) {
      // Pointed recurved lily petal profile
      const profile = Math.sin(u * Math.PI) * Math.pow(1 - u * 0.35, 0.45);
      const x = u * len;
      const y = (v * 2 - 1) * wid * profile;
      return { x, y };
    }

    ctx.save();
    ctx.strokeStyle = `rgba(255, 226, 242, ${(alpha * 0.72).toFixed(3)})`;
    ctx.lineWidth = 0.75;

    // Longitudinal mesh lines
    for (let c = 0; c <= cols; c++) {
      const v = c / cols;
      ctx.beginPath();
      for (let r = 0; r <= rings; r++) {
        const p = petalPt(r / rings, v);
        if (r === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Transverse mesh rings + triangulated diagonals for authentic 3D mesh look
    for (let r = 1; r < rings; r++) {
      const u = r / rings;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const p = petalPt(u, c / cols);
        if (c === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Glowing pink vertex dots along the wireframe
    ctx.fillStyle = `rgba(255, 165, 212, ${(alpha * 0.85).toFixed(3)})`;
    for (let r = 1; r < rings; r++) {
      for (let c = 0; c <= cols; c++) {
        const p = petalPt(r / rings, c / cols);
        ctx.fillRect(p.x - 0.8, p.y - 0.8, 1.6, 1.6);
      }
    }
    ctx.restore();
  }

  function drawSolidPetal(len, wid, alpha, isBack) {
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Stargazer lily coloration: vivid magenta-pink center fading into crisp pearl-white edges
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0.0, isBack ? '#8a1448' : '#b81a62');
    grad.addColorStop(0.24, isBack ? '#d63e82' : '#f2579c');
    grad.addColorStop(0.56, isBack ? '#f2a4c8' : '#ffc2de');
    grad.addColorStop(0.84, isBack ? '#f7e1ec' : '#fff2f8');
    grad.addColorStop(1.0, '#ffffff');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.28, -wid * 1.05, len * 0.72, -wid * 0.62, len, 0);
    ctx.bezierCurveTo(len * 0.72, wid * 0.62, len * 0.28, wid * 1.05, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle crisp edge shadow so overlapping petals separate clearly
    ctx.strokeStyle = isBack ? 'rgba(130, 30, 72, 0.35)' : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Vivid rose-magenta central stripe along midrib
    const ribGrad = ctx.createLinearGradient(0, 0, len * 0.88, 0);
    ribGrad.addColorStop(0, 'rgba(194, 24, 96, 0.82)');
    ribGrad.addColorStop(0.55, 'rgba(240, 88, 152, 0.45)');
    ribGrad.addColorStop(1, 'rgba(255, 220, 236, 0)');
    ctx.strokeStyle = ribGrad;
    ctx.lineWidth = Math.max(1.2, wid * 0.14);
    ctx.beginPath();
    ctx.moveTo(len * 0.05, 0);
    ctx.lineTo(len * 0.86, 0);
    ctx.stroke();

    // Deep crimson-burgundy stargazer papillae speckles near the throat
    ctx.fillStyle = '#730a38';
    for (let i = 0; i < 11; i++) {
      const u = 0.14 + hash(i * 17 + 3) * 0.44;
      const spread = (hash(i * 29 + 7) - 0.5) * 0.62 * Math.sin(u * Math.PI);
      const sx = u * len;
      const sy = spread * wid;
      const sr = (0.7 + hash(i * 41 + 11) * 0.85) * (len / 72);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawStargazerLily(x, y, b, S, t) {
    const wireProg = smooth(b.wireAt, b.wireAt + 1.5, t);
    if (wireProg <= 0.01) return;

    const solidProg = smooth(b.solidAt, b.solidAt + 1.75, t);
    // Wireframe fades out smoothly as solid bloom materializes (just like 00:08 -> 00:10!)
    const wireAlpha = wireProg * (1 - smooth(b.solidAt + 0.35, b.solidAt + 1.85, t) * 0.92);
    const openScale = 0.52 + 0.48 * smooth(b.wireAt, b.solidAt + 1.3, t);
    const breathe = reduced.matches ? 1 : 1 + Math.sin(t * 1.45 + b.phase) * 0.018;
    const R = b.size * S * openScale * breathe;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(b.rot + (reduced.matches ? 0 : Math.sin(t * 0.9 + b.phase) * 0.04));
    ctx.scale(b.tiltX, b.tiltY);

    // Soft pink radial aura behind the lily
    if (solidProg > 0.05) {
      const aura = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.25);
      aura.addColorStop(0, `rgba(255, 130, 190, ${(solidProg * 0.22).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(255, 130, 190, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.25, 0, TAU);
      ctx.fill();
    }

    // Two layers of 3 pointed petals (6 petals total)
    for (let layer = 0; layer < 2; layer++) {
      const isBack = layer === 0;
      const baseAng = isBack ? -Math.PI / 2 + Math.PI / 3 : -Math.PI / 2;
      const pLen = R * (isBack ? 0.95 : 1.03);
      const pWid = R * (isBack ? 0.34 : 0.37);

      for (let i = 0; i < 3; i++) {
        const ang = baseAng + (i * TAU) / 3;
        ctx.save();
        ctx.rotate(ang);
        drawSolidPetal(pLen, pWid, solidProg, isBack);
        drawWireframePetal(pLen, pWid, wireAlpha);
        ctx.restore();
      }
    }

    // Luminous lime-green center throat + 6 curved stamens with rust-amber anthers
    const stProg = smooth(b.wireAt + 0.5, b.solidAt + 0.8, t);
    if (stProg > 0.01) {
      ctx.save();
      ctx.globalAlpha = stProg;

      // Pale green heart throat
      const throat = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.16);
      throat.addColorStop(0, '#c8f084');
      throat.addColorStop(1, 'rgba(200, 240, 132, 0)');
      ctx.fillStyle = throat;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.16, 0, TAU);
      ctx.fill();

      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.32;
        const sl = R * 0.44 * stProg;
        const ctrlX = Math.cos(a + 0.18) * sl * 0.55;
        const ctrlY = Math.sin(a + 0.18) * sl * 0.55;
        const ex = Math.cos(a) * sl;
        const ey = Math.sin(a) * sl;

        // Curved filament
        ctx.strokeStyle = solidProg > 0.3 ? '#f4f8d8' : 'rgba(255, 224, 242, 0.8)';
        ctx.lineWidth = Math.max(0.85, R * 0.022);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(ctrlX, ctrlY, ex, ey);
        ctx.stroke();

        // Oval rust-brown/amber pollen anther
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(a + 0.65);
        ctx.fillStyle = solidProg > 0.2 ? '#a64322' : '#ff9fd0';
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(2.2, R * 0.068), Math.max(1.1, R * 0.03), 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#e8964e';
        ctx.beginPath();
        ctx.ellipse(-R * 0.012, -R * 0.008, Math.max(1.1, R * 0.036), Math.max(0.55, R * 0.014), 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // Central stigma tip
      ctx.fillStyle = '#9dd462';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.5, R * 0.045), 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  function drawHud(t) {
    const padX = Math.max(14, width * 0.045);
    const padY = Math.max(14, height * 0.045);
    const hudAlpha = smooth(0.4, 1.3, t) * 0.78;
    if (hudAlpha <= 0.01) return;
    out.save();
    out.globalAlpha = hudAlpha;
    out.font = '600 9.5px Menlo, Consolas, monospace';
    out.fillStyle = 'rgba(242, 224, 234, 0.82)';
    out.textAlign = 'left';
    out.textBaseline = 'top';
    out.fillText('LILIUM ORIENTALIS', padX, padY);
    const prog = clamp(t / 6.8, 0, 1);
    const stageText =
      t < 2.1 ? 'AŞAMA 1 · GÖVDE VE YAPRAKLAR' :
      t < 4.4 ? 'AŞAMA 2 · ÇİZGİ KAFES' :
      t < 6.6 ? 'AŞAMA 3 · ÇİÇEKLER AÇIYOR' :
                'LILIUM ORIENTALIS · TAM AÇILIŞ ♡';
    out.font = '500 8.5px Menlo, Consolas, monospace';
    out.fillStyle = 'rgba(222, 198, 212, 0.72)';
    out.textBaseline = 'bottom';
    out.fillText(stageText, padX, height - padY - 7);
    const barW = Math.min(180, width * 0.36);
    out.fillStyle = 'rgba(255, 255, 255, 0.14)';
    out.fillRect(padX, height - padY - 2, barW, 2);
    out.fillStyle = '#ff88bc';
    out.fillRect(padX, height - padY - 2, barW * prog, 2);
    out.restore();
  }

  function render() {
    // Draw the botanical scene in CSS-pixel coordinates, squashed into one pixel per ASCII cell.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cols, rows);
    ctx.setTransform(cols / width, 0, 0, rows / height, 0, 0);

    const S = Math.min(width, height);
    const ox = (width - S) * 0.5;
    const oy = (height - S) * 0.5;

    const sway = reduced.matches ? 0 : Math.sin(time * 0.95) * 0.012;
    const stemWire = smooth(0.3, 1.0, time) * (1 - smooth(3.6, 5.2, time) * 0.92);
    const stemSolid = smooth(0.9, 2.5, time);

    for (const st of stalks) {
      drawStalk(st, smooth(st.growAt, st.growAt + 1.55, time), stemWire, stemSolid, sway, S, ox, oy);
    }
    for (const lf of leaves) {
      drawLeaf(lf, smooth(lf.growAt, lf.growAt + 1.15, time), stemWire, stemSolid, sway, S, ox, oy);
    }
    const budGrow = smooth(1.9, 3.1, time);
    const budWire = smooth(1.9, 2.8, time) * (1 - smooth(4.5, 5.8, time) * 0.92);
    const budSolid = smooth(4.0, 5.5, time);
    const apex = quadPt(stalks[0], 1, sway);
    drawApexBud(ox + apex.x * S, oy + apex.y * S, S, budWire, budSolid, budGrow);
    for (const bl of blooms) {
      const tip = quadPt(stalks[bl.stalkIdx], 1, sway);
      drawStargazerLily(ox + tip.x * S, oy + tip.y * S, bl, S, time);
    }

    // ASCII conversion onto the visible canvas
    const data = ctx.getImageData(0, 0, cols, rows).data;
    out.clearRect(0, 0, width, height);
    out.font = 'bold ' + fontSize + 'px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    out.textBaseline = 'top';
    out.textAlign = 'left';

    // twinkling stardust as characters
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const tw = (Math.sin(time * sp.speed + sp.phase) + 1) * 0.5;
      if (tw < 0.3) continue;
      const sx = ox + (sp.x + Math.sin(time * 0.45 + sp.phase) * sp.driftX) * S;
      const sy = oy + (sp.y + Math.cos(time * 0.38 + sp.phase) * sp.driftY) * S;
      out.fillStyle = i % 3 === 0
        ? 'rgba(255, 200, 228, ' + (0.2 + tw * 0.6).toFixed(2) + ')'
        : 'rgba(255, 248, 240, ' + (0.15 + tw * 0.5).toFixed(2) + ')';
      out.fillText(tw > 0.85 ? '*' : '·', sx, sy);
    }

    const rampMax = RAMP.length - 1;
    for (let y = 0; y < rows; y++) {
      const py = offsetY + y * cellH;
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        const al = data[idx + 3];
        if (al < 26) continue;
        const r = data[idx], g = data[idx + 1], bb = data[idx + 2];
        const lum = ((0.299 * r + 0.587 * g + 0.114 * bb) / 255) * (al / 255);
        const jitter = (hash(x * 37 + y * 91 + Math.floor(time * 6) * 0.13) - 0.5) * 0.14;
        const ci = clamp(Math.round((lum + jitter) * rampMax), 1, rampMax);
        const k = 255 / Math.max(al, 1);
        out.fillStyle = 'rgb(' + Math.min(255, Math.round(r * k * 1.08 + 8)) + ',' +
          Math.min(255, Math.round(g * k * 1.08 + 8)) + ',' +
          Math.min(255, Math.round(bb * k * 1.08 + 8)) + ')';
        out.fillText(RAMP[ci], offsetX + x * cellW, py);
      }
    }

    drawHud(time);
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
    out.setTransform(dpr, 0, 0, dpr, 0, 0);

    fontSize = clamp(Math.floor(Math.min(width / 80, height / 70)), 6, 11);
    out.font = 'bold ' + fontSize + 'px Menlo, Consolas, "DejaVu Sans Mono", monospace';
    cellW = out.measureText('M').width || fontSize * 0.6;
    cellH = fontSize;
    cols = Math.max(48, Math.floor(width / cellW));
    rows = Math.max(44, Math.floor(height / cellH));
    offsetX = (width - cols * cellW) * 0.5;
    offsetY = (height - rows * cellH) * 0.5;
    off.width = cols;
    off.height = rows;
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
      time = reduced.matches ? 9.5 : 0;
      paused = reduced.matches;
      render();
      sync();
    };
  }

  reduced.addEventListener('change', (e) => {
    paused = e.matches;
    if (e.matches && time < 6.5) time = 9.5;
    render();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(canvas);
  resize();
  sync();
})();
