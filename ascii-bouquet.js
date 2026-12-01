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
  const RAMP = ' .,:;=+*#%@';

  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true });

  let width = 1;
  let height = 1;
  let cols = 88;
  let rows = 68;
  let cellW = 6;
  let cellH = 8;
  let fontSize = 8;
  let offsetX = 0;
  let offsetY = 0;

  let time = reduced.matches ? 7.5 : 0;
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

  const palettes = {
    crimson: { throat: '#6e0d1d', mid: '#e0243c', outer: '#ff707c', tip: '#ffd6da', vein: '#ff9ca6', speck: '#4a0612' },
    gold:    { throat: '#8c4c05', mid: '#f2b705', outer: '#ffe36e', tip: '#fff7c2', vein: '#fff1a8', speck: '#6b3400' },
    magenta: { throat: '#6b0f4a', mid: '#e33b9c', outer: '#ff8ad2', tip: '#ffe0f4', vein: '#ffb5e2', speck: '#470632' },
    coral:   { throat: '#8a2314', mid: '#f26d44', outer: '#ffa97a', tip: '#ffe4cf', vein: '#ffc4a3', speck: '#5c1408' },
    pearl:   { throat: '#9e2b58', mid: '#f2b8cc', outer: '#fff0f5', tip: '#ffffff', vein: '#ffffff', speck: '#70183c' },
    orchid:  { throat: '#5a186e', mid: '#bf5ae0', outer: '#e8a6ff', tip: '#f9e6ff', vein: '#f0c7ff', speck: '#3b0c4d' }
  };

  const flowers = [
    { bx: 0.50, by: 0.94, cx: 0.43, cy: 0.55, tx: 0.34, ty: 0.28, growAt: 0.05, bloomAt: 1.8, size: 0.162, rot: -0.22, pal: 'coral',   phase: 0.3 },
    { bx: 0.50, by: 0.94, cx: 0.51, cy: 0.50, tx: 0.52, ty: 0.21, growAt: 0.00, bloomAt: 1.6, size: 0.175, rot:  0.08, pal: 'crimson', phase: 1.1 },
    { bx: 0.51, by: 0.94, cx: 0.61, cy: 0.56, tx: 0.71, ty: 0.34, growAt: 0.12, bloomAt: 2.0, size: 0.162, rot:  0.34, pal: 'gold',    phase: 2.0 },
    { bx: 0.49, by: 0.94, cx: 0.34, cy: 0.62, tx: 0.24, ty: 0.48, growAt: 0.16, bloomAt: 2.1, size: 0.158, rot: -0.45, pal: 'gold',    phase: 2.8 },
    { bx: 0.51, by: 0.94, cx: 0.66, cy: 0.66, tx: 0.74, ty: 0.54, growAt: 0.22, bloomAt: 2.3, size: 0.160, rot:  0.48, pal: 'crimson', phase: 3.6 },
    { bx: 0.49, by: 0.94, cx: 0.40, cy: 0.70, tx: 0.33, ty: 0.62, growAt: 0.20, bloomAt: 2.2, size: 0.172, rot: -0.26, pal: 'magenta', phase: 4.4 },
    { bx: 0.50, by: 0.94, cx: 0.53, cy: 0.68, tx: 0.54, ty: 0.57, growAt: 0.14, bloomAt: 1.9, size: 0.180, rot:  0.14, pal: 'pearl',   phase: 5.1 },
    { bx: 0.50, by: 0.94, cx: 0.47, cy: 0.58, tx: 0.46, ty: 0.40, growAt: 0.10, bloomAt: 1.85,size: 0.168, rot: -0.08, pal: 'orchid',  phase: 5.8 }
  ];

  const blades = Array.from({ length: 24 }, (_, i) => {
    const spread = ((i / 23) - 0.5) * 2;
    return {
      bx: 0.50 + spread * 0.04,
      by: 0.95,
      cx: 0.50 + spread * (0.15 + hash(i * 11) * 0.12),
      cy: 0.74 - hash(i * 17) * 0.16,
      tx: 0.50 + spread * (0.28 + hash(i * 23) * 0.16),
      ty: 0.52 + Math.abs(spread) * 0.22 - hash(i * 29) * 0.12,
      growAt: hash(i * 7) * 0.45,
      phase: hash(i * 41) * TAU,
      bright: hash(i * 53)
    };
  });

  // Rich starry night sky matching the video
  const stars = Array.from({ length: 95 }, (_, i) => ({
    x: hash(i * 13 + 1),
    y: hash(i * 29 + 3),
    phase: hash(i * 47 + 7) * TAU,
    speed: 0.9 + hash(i * 61 + 9) * 1.5,
    tint: i % 4
  }));

  function quadPt(bx, by, cx, cy, tx, ty, u, sway) {
    const inv = 1 - u;
    return {
      x: inv * inv * bx + 2 * inv * u * (cx + sway * 0.45) + u * u * (tx + sway),
      y: inv * inv * by + 2 * inv * u * cy + u * u * ty
    };
  }

  function drawCurve(bx, by, cx, cy, tx, ty, prog, sway, lineW, c0, c1, S) {
    if (prog <= 0.01) return;
    octx.beginPath();
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const p = quadPt(bx, by, cx, cy, tx, ty, (i / steps) * prog, sway);
      if (i === 0) octx.moveTo(p.x * S, p.y * S);
      else octx.lineTo(p.x * S, p.y * S);
    }
    const g = octx.createLinearGradient(bx * S, by * S, (tx + sway) * S, ty * S);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    octx.strokeStyle = g;
    octx.lineWidth = lineW;
    octx.lineCap = 'round';
    octx.stroke();
  }

  function drawLily(x, y, size, rot, palName, openAmt, S) {
    if (openAmt <= 0.01) return;
    const pal = palettes[palName];

    if (openAmt < 0.26) {
      const k = openAmt / 0.26;
      const r = size * 0.42 * k * S;
      octx.save();
      octx.translate(x, y);
      octx.rotate(rot * 0.5);
      const g = octx.createLinearGradient(0, r * 0.4, 0, -r * 1.2);
      g.addColorStop(0, '#5ea832');
      g.addColorStop(0.45, pal.throat);
      g.addColorStop(1, pal.mid);
      octx.fillStyle = g;
      octx.beginPath();
      octx.moveTo(0, r * 0.35);
      octx.bezierCurveTo(-r * 0.48, -r * 0.1, -r * 0.32, -r * 0.95, 0, -r * 1.25);
      octx.bezierCurveTo(r * 0.32, -r * 0.95, r * 0.48, -r * 0.1, 0, r * 0.35);
      octx.fill();
      octx.restore();
      return;
    }

    const bloom = smooth(0.18, 1.0, openAmt);
    const R = size * (0.38 + 0.62 * bloom) * S;

    octx.save();
    octx.translate(x, y);
    octx.rotate(rot);

    const glow = octx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.05);
    glow.addColorStop(0, pal.mid + '38');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = glow;
    octx.beginPath();
    octx.arc(0, 0, R * 1.05, 0, TAU);
    octx.fill();

    for (let layer = 0; layer < 2; layer++) {
      const offAng = layer === 0 ? 0 : Math.PI / 3;
      const sc = layer === 0 ? 0.95 : 1.04;
      for (let i = 0; i < 3; i++) {
        const ang = offAng + (i * TAU) / 3;
        const pLen = R * sc * (0.72 + 0.28 * bloom);
        const pWid = R * (0.30 + 0.10 * bloom);

        octx.save();
        octx.rotate(ang);

        const grad = octx.createLinearGradient(0, 0, pLen, 0);
        grad.addColorStop(0, pal.throat);
        grad.addColorStop(0.32, pal.mid);
        grad.addColorStop(0.74, pal.outer);
        grad.addColorStop(1, pal.tip);

        octx.fillStyle = grad;
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.bezierCurveTo(pLen * 0.30, -pWid, pLen * 0.78, -pWid * 0.56, pLen, 0);
        octx.bezierCurveTo(pLen * 0.78, pWid * 0.56, pLen * 0.30, pWid, 0, 0);
        octx.fill();

        octx.strokeStyle = pal.vein;
        octx.lineWidth = Math.max(0.75, R * 0.05);
        octx.beginPath();
        octx.moveTo(pLen * 0.14, 0);
        octx.lineTo(pLen * 0.86, 0);
        octx.stroke();

        if (bloom > 0.4) {
          octx.fillStyle = pal.speck;
          for (let d = 0; d < 4; d++) {
            const dx = pLen * (0.20 + d * 0.11);
            const dy = (d % 2 === 0 ? 1 : -1) * pWid * 0.16;
            octx.beginPath();
            octx.arc(dx, dy, Math.max(0.55, R * 0.045), 0, TAU);
            octx.fill();
          }
        }
        octx.restore();
      }
    }

    if (bloom > 0.35) {
      const st = smooth(0.35, 0.92, bloom);
      octx.fillStyle = '#e4f7a1';
      octx.beginPath();
      octx.arc(0, 0, Math.max(0.9, R * 0.1 * st), 0, TAU);
      octx.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        const sx = Math.cos(a) * R * 0.42 * st;
        const sy = Math.sin(a) * R * 0.42 * st;
        octx.strokeStyle = '#fff5d6';
        octx.lineWidth = Math.max(0.6, R * 0.04);
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.lineTo(sx, sy);
        octx.stroke();

        octx.fillStyle = '#e08924';
        octx.beginPath();
        octx.ellipse(sx, sy, Math.max(0.9, R * 0.085), Math.max(0.55, R * 0.045), a + 0.7, 0, TAU);
        octx.fill();
      }
    }
    octx.restore();
  }

  function render() {
    octx.clearRect(0, 0, cols, rows);

    // Aspect-true transform so flowers render perfectly round on monospace cells!
    const S = rows;
    const aspectX = cellH / cellW;
    const oxOff = (cols - S * aspectX) * 0.5;

    octx.save();
    octx.translate(oxOff, 0);
    octx.scale(aspectX, 1);

    const swayAmp = reduced.matches ? 0 : 0.014;

    for (const b of blades) {
      const grow = smooth(b.growAt, b.growAt + 1.35, time);
      const sway = Math.sin(time * 1.15 + b.phase) * swayAmp * grow;
      drawCurve(
        b.bx, b.by, b.cx, b.cy, b.tx, b.ty,
        grow, sway,
        Math.max(1.0, S * 0.013),
        '#1f5418',
        b.bright > 0.5 ? '#87db48' : '#5bb531',
        S
      );
    }

    for (const f of flowers) {
      const grow = smooth(f.growAt, f.growAt + 1.5, time);
      const sway = Math.sin(time * 0.95 + f.phase) * swayAmp * grow;
      drawCurve(
        f.bx, f.by, f.cx, f.cy, f.tx, f.ty,
        grow, sway,
        Math.max(1.3, S * 0.016),
        '#255e1c',
        '#7fd147',
        S
      );
    }

    for (const f of flowers) {
      const grow = smooth(f.growAt, f.growAt + 1.5, time);
      if (grow < 0.85) continue;
      const openAmt = smooth(f.bloomAt, f.bloomAt + 2.2, time);
      const sway = Math.sin(time * 0.95 + f.phase) * swayAmp * grow;
      const tip = quadPt(f.bx, f.by, f.cx, f.cy, f.tx, f.ty, 1, sway);
      drawLily(tip.x * S, tip.y * S, f.size, f.rot + sway * 2.4, f.pal, openAmt, S);
    }

    octx.restore();

    ctx.clearRect(0, 0, width, height);
    ctx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = (Math.sin(time * s.speed + s.phase) + 1) * 0.5;
      if (tw < 0.2) continue;
      const col = s.tint === 0 ? '255,222,238' : s.tint === 1 ? '255,244,205' : '225,230,255';
      ctx.fillStyle = `rgba(${col},${(0.18 + tw * 0.62).toFixed(2)})`;
      ctx.fillText(tw > 0.84 ? '+' : '·', s.x * width, s.y * height);
    }

    const data = octx.getImageData(0, 0, cols, rows).data;
    const rampMax = RAMP.length - 1;
    for (let y = 0; y < rows; y++) {
      const py = offsetY + y * cellH;
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        const a = data[idx + 3];
        if (a < 22) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = ((0.299 * r + 0.587 * g + 0.114 * b) / 255) * (a / 255);
        const jitter = (hash(x * 41 + y * 83) - 0.5) * 0.1;
        const ci = clamp(Math.round((lum + jitter) * rampMax), 1, rampMax);

        const br = Math.min(255, Math.round(r * 1.12 + 8));
        const bg = Math.min(255, Math.round(g * 1.12 + 8));
        const bb = Math.min(255, Math.round(b * 1.12 + 8));

        ctx.fillStyle = `rgb(${br},${bg},${bb})`;
        ctx.fillText(RAMP[ci], offsetX + x * cellW, py);
      }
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

    fontSize = clamp(Math.floor(Math.min(width / 74, height / 64)), 6, 11);
    ctx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    cellW = ctx.measureText('M').width || fontSize * 0.6;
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
      time = reduced.matches ? 7.5 : 0;
      paused = reduced.matches;
      render();
      sync();
    };
  }

  reduced.addEventListener('change', (e) => {
    paused = e.matches;
    if (e.matches && time < 5) time = 7.5;
    render();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(canvas);
  resize();
  sync();
})();
