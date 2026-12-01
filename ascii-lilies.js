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
  const RAMP = ' .,:;+*?%#&@';

  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true });

  let width = 1;
  let height = 1;
  let cols = 80;
  let rows = 60;
  let cellW = 6;
  let cellH = 8;
  let fontSize = 8;
  let offsetX = 0;
  let offsetY = 0;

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

  // Bouquet architecture (normalized square 0..1 space, rendered aspect-true!)
  const stems = [
    { bx: 0.49, by: 0.94, cx: 0.34, cy: 0.66, tx: 0.25, ty: 0.44, growAt: 0.0, bloom: 'lily', bloomAt: 2.5, size: 0.145, rot: -0.35, tilt: 0.88, hue: 0, phase: 0.4 },
    { bx: 0.50, by: 0.94, cx: 0.43, cy: 0.58, tx: 0.38, ty: 0.27, growAt: 0.15, bloom: 'lily', bloomAt: 2.7, size: 0.155, rot: -0.15, tilt: 0.92, hue: 1, phase: 1.2 },
    { bx: 0.50, by: 0.94, cx: 0.51, cy: 0.52, tx: 0.51, ty: 0.20, growAt: 0.1, bloom: 'lily', bloomAt: 2.85, size: 0.152, rot: 0.1, tilt: 0.92, hue: 2, phase: 2.0 },
    { bx: 0.51, by: 0.94, cx: 0.61, cy: 0.56, tx: 0.68, ty: 0.32, growAt: 0.2, bloom: 'lily', bloomAt: 3.0, size: 0.155, rot: 0.38, tilt: 0.90, hue: 0, phase: 2.9 },
    { bx: 0.52, by: 0.94, cx: 0.66, cy: 0.68, tx: 0.76, ty: 0.50, growAt: 0.25, bloom: 'lily', bloomAt: 3.2, size: 0.148, rot: 0.55, tilt: 0.88, hue: 1, phase: 3.7 },
    { bx: 0.49, by: 0.94, cx: 0.47, cy: 0.68, tx: 0.47, ty: 0.47, growAt: 0.18, bloom: 'lily', bloomAt: 3.1, size: 0.165, rot: 0.05, tilt: 0.96, hue: 2, phase: 4.5 },
    { bx: 0.51, by: 0.94, cx: 0.58, cy: 0.72, tx: 0.61, ty: 0.56, growAt: 0.3, bloom: 'lily', bloomAt: 3.4, size: 0.145, rot: 0.28, tilt: 0.92, hue: 0, phase: 5.2 },
    { bx: 0.48, by: 0.94, cx: 0.38, cy: 0.75, tx: 0.34, ty: 0.60, growAt: 0.32, bloom: 'lily', bloomAt: 3.55, size: 0.138, rot: -0.42, tilt: 0.90, hue: 1, phase: 0.9 },

    { bx: 0.50, by: 0.94, cx: 0.45, cy: 0.48, tx: 0.43, ty: 0.14, growAt: 0.35, bloom: 'bud', bloomAt: 2.3, size: 0.055, rot: -0.25, tilt: 1, hue: 0, phase: 1.7 },
    { bx: 0.51, by: 0.94, cx: 0.57, cy: 0.48, tx: 0.61, ty: 0.17, growAt: 0.4, bloom: 'bud', bloomAt: 2.4, size: 0.058, rot: 0.32, tilt: 1, hue: 1, phase: 2.5 },
    { bx: 0.48, by: 0.94, cx: 0.32, cy: 0.60, tx: 0.22, ty: 0.33, growAt: 0.42, bloom: 'bud', bloomAt: 2.6, size: 0.052, rot: -0.58, tilt: 1, hue: 2, phase: 3.3 },
    { bx: 0.52, by: 0.94, cx: 0.70, cy: 0.60, tx: 0.80, ty: 0.39, growAt: 0.45, bloom: 'bud', bloomAt: 2.7, size: 0.054, rot: 0.62, tilt: 1, hue: 0, phase: 4.1 },
    { bx: 0.50, by: 0.94, cx: 0.54, cy: 0.62, tx: 0.56, ty: 0.36, growAt: 0.28, bloom: 'bud', bloomAt: 2.5, size: 0.05, rot: 0.18, tilt: 1, hue: 1, phase: 5.0 }
  ];

  const leaves = [];
  stems.forEach((s, si) => {
    const count = s.bloom === 'lily' ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const u = 0.22 + (i / count) * 0.55 + hash(si * 13 + i) * 0.08;
      const side = (si + i) % 2 === 0 ? 1 : -1;
      leaves.push({
        stem: s,
        u: clamp(u, 0.18, 0.82),
        side,
        len: 0.12 + hash(si * 31 + i * 7) * 0.09,
        wid: 0.022 + hash(si * 19 + i * 5) * 0.014,
        angleOff: side * (0.45 + hash(si * 23 + i * 11) * 0.55),
        growAt: s.growAt + u * 1.15,
        shade: hash(si * 7 + i * 3)
      });
    }
  });

  const motes = Array.from({ length: 28 }, (_, i) => ({
    x: 0.12 + hash(i * 17 + 1) * 0.76,
    y: 0.10 + hash(i * 29 + 3) * 0.74,
    phase: hash(i * 41 + 7) * TAU,
    speed: 0.6 + hash(i * 53 + 9) * 0.9
  }));

  function quadPoint(s, u, sway) {
    const inv = 1 - u;
    return {
      x: inv * inv * s.bx + 2 * inv * u * (s.cx + sway * 0.4) + u * u * (s.tx + sway),
      y: inv * inv * s.by + 2 * inv * u * s.cy + u * u * (s.ty + Math.abs(sway) * 0.15)
    };
  }

  function quadTangent(s, u, sway) {
    const dx = 2 * (1 - u) * ((s.cx + sway * 0.4) - s.bx) + 2 * u * ((s.tx + sway) - (s.cx + sway * 0.4));
    const dy = 2 * (1 - u) * (s.cy - s.by) + 2 * u * ((s.ty + Math.abs(sway) * 0.15) - s.cy);
    return Math.atan2(dy, dx);
  }

  function drawStem(s, progress, sway, S) {
    if (progress <= 0.01) return;
    const steps = 18;
    octx.lineCap = 'round';
    octx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = quadPoint(s, (i / steps) * progress, sway);
      if (i === 0) octx.moveTo(p.x * S, p.y * S);
      else octx.lineTo(p.x * S, p.y * S);
    }
    const grad = octx.createLinearGradient(s.bx * S, s.by * S, (s.tx + sway) * S, s.ty * S);
    grad.addColorStop(0, '#2e5d1e');
    grad.addColorStop(0.55, '#599b2e');
    grad.addColorStop(1, '#8fd149');
    octx.strokeStyle = grad;
    octx.lineWidth = Math.max(1.2, S * 0.015);
    octx.stroke();
  }

  function drawLeaf(lf, grow, sway, S) {
    if (grow <= 0.02) return;
    const p = quadPoint(lf.stem, lf.u, sway);
    const tang = quadTangent(lf.stem, lf.u, sway);
    const ang = tang + lf.angleOff;
    const len = lf.len * grow * S;
    const wid = lf.wid * grow * S;

    octx.save();
    octx.translate(p.x * S, p.y * S);
    octx.rotate(ang);

    const g = octx.createLinearGradient(0, 0, len, 0);
    if (lf.shade > 0.5) {
      g.addColorStop(0, '#3a6e22');
      g.addColorStop(0.5, '#6eb634');
      g.addColorStop(1, '#a7e457');
    } else {
      g.addColorStop(0, '#2a5519');
      g.addColorStop(0.5, '#55962a');
      g.addColorStop(1, '#87cc42');
    }

    octx.fillStyle = g;
    octx.beginPath();
    octx.moveTo(0, 0);
    octx.quadraticCurveTo(len * 0.45, -wid, len, 0);
    octx.quadraticCurveTo(len * 0.45, wid, 0, 0);
    octx.fill();
    octx.restore();
  }

  function drawBud(x, y, size, rot, openAmt, S) {
    if (openAmt <= 0.02) return;
    const r = size * openAmt * S;
    octx.save();
    octx.translate(x, y);
    octx.rotate(rot);

    const g = octx.createLinearGradient(0, r * 0.4, 0, -r * 1.1);
    g.addColorStop(0, '#88c448');
    g.addColorStop(0.45, '#f2d9da');
    g.addColorStop(1, '#f489b4');

    octx.fillStyle = g;
    octx.beginPath();
    octx.moveTo(0, r * 0.3);
    octx.bezierCurveTo(-r * 0.52, -r * 0.1, -r * 0.35, -r * 0.9, 0, -r * 1.15);
    octx.bezierCurveTo(r * 0.35, -r * 0.9, r * 0.52, -r * 0.1, 0, r * 0.3);
    octx.fill();
    octx.restore();
  }

  function drawLily(x, y, size, rot, tilt, hueShift, openAmt, S) {
    if (openAmt <= 0.01) return;

    if (openAmt < 0.25) {
      drawBud(x, y, size * 0.6, rot, openAmt / 0.25, S);
      return;
    }

    const bloom = smooth(0.18, 1.0, openAmt);
    const R = size * (0.4 + 0.6 * bloom) * S;

    octx.save();
    octx.translate(x, y);
    octx.rotate(rot);
    octx.scale(1, tilt);

    const glow = octx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.15);
    glow.addColorStop(0, 'rgba(255, 130, 180, 0.28)');
    glow.addColorStop(1, 'rgba(255, 130, 180, 0)');
    octx.fillStyle = glow;
    octx.beginPath();
    octx.arc(0, 0, R * 1.15, 0, TAU);
    octx.fill();

    const palettes = [
      { deep: '#b81f62', mid: '#f265a0', edge: '#ffe6f0' },
      { deep: '#c72a6e', mid: '#ff7fb5', edge: '#fff0f6' },
      { deep: '#a81c58', mid: '#ea5996', edge: '#ffdbe9' }
    ];
    const pal = palettes[hueShift % palettes.length];

    for (let layer = 0; layer < 2; layer++) {
      const layerScale = layer === 0 ? 0.96 : 1.02;
      const offset = layer === 0 ? Math.PI / 6 : Math.PI / 6 + Math.PI / 3;

      for (let i = 0; i < 3; i++) {
        const ang = offset + (i * TAU) / 3;
        const pLen = R * layerScale * (0.72 + 0.28 * bloom);
        const pWid = R * (0.30 + 0.12 * bloom);

        octx.save();
        octx.rotate(ang);

        const grad = octx.createLinearGradient(0, 0, pLen, 0);
        grad.addColorStop(0, layer === 0 ? '#8c174a' : pal.deep);
        grad.addColorStop(0.28, pal.mid);
        grad.addColorStop(0.75, '#ffa6ca');
        grad.addColorStop(1, pal.edge);

        octx.fillStyle = grad;
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.bezierCurveTo(pLen * 0.32, -pWid, pLen * 0.78, -pWid * 0.55, pLen, 0);
        octx.bezierCurveTo(pLen * 0.78, pWid * 0.55, pLen * 0.32, pWid, 0, 0);
        octx.fill();

        octx.strokeStyle = 'rgba(255, 225, 240, 0.58)';
        octx.lineWidth = Math.max(0.7, R * 0.055);
        octx.beginPath();
        octx.moveTo(pLen * 0.12, 0);
        octx.lineTo(pLen * 0.85, 0);
        octx.stroke();

        if (bloom > 0.45) {
          octx.fillStyle = '#750d39';
          for (let d = 0; d < 4; d++) {
            const dx = pLen * (0.22 + d * 0.11);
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
      const stScale = smooth(0.35, 0.9, bloom);
      octx.fillStyle = '#d5f296';
      octx.beginPath();
      octx.arc(0, 0, Math.max(0.9, R * 0.11 * stScale), 0, TAU);
      octx.fill();

      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.25;
        const sl = R * 0.42 * stScale;
        const sx = Math.cos(a) * sl;
        const sy = Math.sin(a) * sl;

        octx.strokeStyle = '#f5f0c8';
        octx.lineWidth = Math.max(0.6, R * 0.04);
        octx.beginPath();
        octx.moveTo(0, 0);
        octx.lineTo(sx, sy);
        octx.stroke();

        octx.fillStyle = '#d97b29';
        octx.beginPath();
        octx.ellipse(sx, sy, Math.max(0.9, R * 0.085), Math.max(0.6, R * 0.045), a + 0.8, 0, TAU);
        octx.fill();
      }
    }

    octx.restore();
  }

  function drawBee(t, S) {
    // Appears right after blooms open (~4.6s) and orbits clearly around the upper perimeter
    const appear = smooth(4.5, 5.4, t);
    if (appear <= 0.01) return;

    const bt = t - 4.5;
    const bx = (0.50 + Math.cos(bt * 0.72) * 0.36 + Math.sin(bt * 1.45) * 0.05) * S;
    const by = (0.28 + Math.sin(bt * 0.72) * 0.16 - Math.cos(bt * 1.3) * 0.05) * S;
    const vx = -Math.sin(bt * 0.72) * 0.36 * 0.72 + Math.cos(bt * 1.45) * 0.05 * 1.45;
    const facing = vx >= 0 ? 1 : -1;

    const r = Math.max(2.6, S * 0.046) * appear;
    const flap = Math.sin(t * 36) * 0.38;

    octx.save();
    octx.translate(bx, by);
    octx.scale(facing, 1);

    // Bright translucent fluttering wings
    octx.fillStyle = 'rgba(245, 250, 255, 0.94)';
    octx.save();
    octx.translate(-r * 0.12, -r * 0.72);
    octx.rotate(-0.45 + flap);
    octx.beginPath();
    octx.ellipse(0, 0, r * 0.82, r * 0.40, 0, 0, TAU);
    octx.fill();
    octx.restore();

    octx.save();
    octx.translate(r * 0.25, -r * 0.62);
    octx.rotate(0.25 - flap);
    octx.beginPath();
    octx.ellipse(0, 0, r * 0.68, r * 0.34, 0, 0, TAU);
    octx.fill();
    octx.restore();

    // Vivid golden-yellow striped body
    octx.fillStyle = '#ffe047';
    octx.beginPath();
    octx.ellipse(0, 0, r * 1.05, r * 0.62, 0, 0, TAU);
    octx.fill();

    octx.fillStyle = '#1e140f';
    octx.fillRect(-r * 0.48, -r * 0.56, r * 0.28, r * 1.12);
    octx.fillRect(r * 0.06, -r * 0.56, r * 0.28, r * 1.12);

    octx.fillStyle = '#241811';
    octx.beginPath();
    octx.arc(r * 0.92, -r * 0.04, r * 0.38, 0, TAU);
    octx.fill();

    octx.restore();
  }

  function render() {
    octx.clearRect(0, 0, cols, rows);

    // Aspect-compensated transform so normalized 0..1 square renders perfectly round on monospace cells!
    const S = rows;
    const aspectX = cellH / cellW; // >1 since chars are taller than wide
    const oxOff = (cols - S * aspectX) * 0.5;

    octx.save();
    octx.translate(oxOff, 0);
    octx.scale(aspectX, 1);

    const swayAmp = reduced.matches ? 0 : 0.015;

    for (const s of stems) {
      const grow = smooth(s.growAt, s.growAt + 1.8, time);
      const sway = Math.sin(time * 1.05 + s.phase) * swayAmp * grow;
      drawStem(s, grow, sway, S);
    }

    for (const lf of leaves) {
      const stemGrow = smooth(lf.stem.growAt, lf.stem.growAt + 1.8, time);
      if (stemGrow < lf.u) continue;
      const leafGrow = smooth(lf.growAt, lf.growAt + 1.1, time);
      const sway = Math.sin(time * 1.05 + lf.stem.phase) * swayAmp * stemGrow;
      drawLeaf(lf, leafGrow, sway, S);
    }

    for (const s of stems) {
      if (s.bloom !== 'bud') continue;
      const stemGrow = smooth(s.growAt, s.growAt + 1.8, time);
      if (stemGrow < 0.85) continue;
      const openAmt = smooth(s.bloomAt, s.bloomAt + 1.2, time);
      const sway = Math.sin(time * 1.05 + s.phase) * swayAmp * stemGrow;
      const tip = quadPoint(s, 1, sway);
      drawBud(tip.x * S, tip.y * S, s.size, s.rot + sway * 3, openAmt, S);
    }

    for (const s of stems) {
      if (s.bloom !== 'lily') continue;
      const stemGrow = smooth(s.growAt, s.growAt + 1.8, time);
      if (stemGrow < 0.82) continue;
      const openAmt = smooth(s.bloomAt, s.bloomAt + 2.0, time);
      const sway = Math.sin(time * 1.05 + s.phase) * swayAmp * stemGrow;
      const tip = quadPoint(s, 1, sway);
      drawLily(tip.x * S, tip.y * S, s.size, s.rot + sway * 2.5, s.tilt, s.hue, openAmt, S);
    }

    drawBee(time, S);
    octx.restore();

    const data = octx.getImageData(0, 0, cols, rows).data;
    ctx.clearRect(0, 0, width, height);
    ctx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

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
        const jitter = (hash(x * 37 + y * 91) - 0.5) * 0.12;
        const ci = clamp(Math.round((lum + jitter) * rampMax), 1, rampMax);

        const br = Math.min(255, Math.round(r * 1.12 + 10));
        const bg = Math.min(255, Math.round(g * 1.12 + 10));
        const bb = Math.min(255, Math.round(b * 1.12 + 10));

        ctx.fillStyle = `rgb(${br},${bg},${bb})`;
        ctx.fillText(RAMP[ci], offsetX + x * cellW, py);
      }
    }

    if (time > 2.0) {
      const moteAlpha = smooth(2.0, 3.8, time);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const tw = (Math.sin(time * m.speed * 2 + m.phase) + 1) * 0.5;
        if (tw < 0.32) continue;
        const mx = offsetX + (m.x + Math.sin(time * 0.4 + m.phase) * 0.02) * cols * cellW;
        const my = offsetY + (m.y + Math.cos(time * 0.35 + m.phase) * 0.02) * rows * cellH;
        ctx.fillStyle = i % 3 === 0
          ? `rgba(255, 210, 232, ${(tw * 0.68 * moteAlpha).toFixed(2)})`
          : `rgba(218, 245, 162, ${(tw * 0.52 * moteAlpha).toFixed(2)})`;
        ctx.fillText(tw > 0.78 ? '*' : '·', mx, my);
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
      time = reduced.matches ? 9.5 : 0;
      paused = reduced.matches;
      render();
      sync();
    };
  }

  reduced.addEventListener('change', (e) => {
    paused = e.matches;
    if (e.matches && time < 6) time = 9.5;
    render();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(canvas);
  resize();
  sync();
})();
