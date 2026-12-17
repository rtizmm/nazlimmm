(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const seed = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // --- 1. ACCESSIBLE TAB NAVIGATION (WAI-ARIA Tabs with Arrow/Home/End keys) ---
  const tabButtons = $$('[role="tab"]');
  const panels = $$('[role="tabpanel"]');

  function activateTab(name, opts = {}) {
    if (!document.getElementById('panel-' + name)) name = 'biz';
    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === name;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      if (active && opts.focus) btn.focus();
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== 'panel-' + name;
    });
    if (opts.updateHash) {
      history.replaceState(null, '', '#' + name);
      window.scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
    }
    if (name === 'biz') syncHeart();
  }

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab, { updateHash: true }));
    btn.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabButtons.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabButtons.length - 1;
      if (next !== null) {
        e.preventDefault();
        activateTab(tabButtons[next].dataset.tab, { updateHash: true, focus: true });
      }
    });
  });

  $$('[data-goto]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      activateTab(el.dataset.goto, { updateHash: true });
    });
  });

  // --- 2. LIVE RELATIONSHIP COUNTER (20 EYLÜL 2026) & MONTHLY PROGRESS ---
  const START_MS = new Date('2026-09-20T00:00:00+03:00').getTime();

  function updateTimers() {
    const now = new Date();
    const diff = Math.max(0, now.getTime() - START_MS);
    const totalSecs = Math.floor(diff / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    $('#cnt-days').textContent = String(days);
    $('#cnt-hours').textContent = String(hours).padStart(2, '0');
    $('#cnt-mins').textContent = String(mins).padStart(2, '0');
    $('#cnt-secs').textContent = String(secs).padStart(2, '0');

    let prev = new Date(now.getFullYear(), now.getMonth(), 20);
    if (now < prev) prev = new Date(now.getFullYear(), now.getMonth() - 1, 20);
    const next = new Date(prev.getFullYear(), prev.getMonth() + 1, 20);
    const pct = Math.max(0, Math.min(100, ((now - prev) / (next - prev)) * 100));
    const remMs = Math.max(0, next - now);
    const remDays = Math.floor(remMs / 86400000);
    const remHours = Math.floor((remMs % 86400000) / 3600000);

    const monthNumber = Math.max(1, (next.getFullYear() - 2026) * 12 + (next.getMonth() - 8));
    $('#monthly-countdown-title').textContent = `${monthNumber}. ay dönümümüz`;
    $('#monthly-countdown').textContent = remDays > 0 ? `${remDays} gün ${remHours} saat kaldı` : `${remHours} saat kaldı`;
    $('#monthly-progress').setAttribute('aria-valuenow', String(Math.round(pct)));
    $('#monthly-progress-fill').style.width = pct.toFixed(1) + '%';
  }
  updateTimers();
  setInterval(updateTimers, 1000);

  // Night note (00:00 - 05:00) & Birthday banner (12 Aralık)
  const nowCheck = new Date();
  if (nowCheck.getHours() >= 0 && nowCheck.getHours() < 5) {
    const nightEl = $('#night-note');
    if (nightEl) nightEl.hidden = false;
  }
  if (nowCheck.getMonth() === 11 && nowCheck.getDate() === 12) {
    const bd = $('#birthday-banner');
    if (bd) bd.hidden = false;
  }

  // --- 3. 2ND MONTH LETTER MODAL ---
  const letter = $('#month-letter');
  const openLetterBtn = $('#open-letter');
  if (letter && openLetterBtn) {
    openLetterBtn.addEventListener('click', () => { letter.showModal(); syncHeart(); });
    $('.close-letter').addEventListener('click', () => letter.close());
    letter.addEventListener('click', (e) => {
      const b = letter.getBoundingClientRect();
      if (e.target === letter && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) letter.close();
    });
    letter.addEventListener('close', () => { openLetterBtn.focus({ preventScroll: true }); syncHeart(); });
  }

  // --- 4. HERO PARTICLE HEART ---
  const heroCanvas = $('#hero-canvas');
  const hctx = heroCanvas && heroCanvas.getContext('2d');
  let hW = 1, hH = 1, hRaf = null, hLast = 0, hClock = 0, hVisible = true;

  function heartPt(t) {
    return {
      x: (16 * Math.sin(t) ** 3) / 18,
      y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 18 - 0.16
    };
  }
  const hCount = innerWidth < 700 ? 700 : 1150;
  const hPoints = Array.from({ length: hCount }, (_, i) => {
    const p = heartPt((i / hCount) * TAU * 9);
    const r = 0.35 + 0.65 * Math.pow(seed(i + 2), 0.25);
    return { x: p.x * r, y: p.y * r, z: (seed(i + 70) - 0.5) * 0.22, glow: seed(i + 700), phase: seed(i + 34) * TAU };
  });

  function renderHeart() {
    if (!hctx) return;
    hctx.clearRect(0, 0, hW, hH);
    const rgb = '235,176,194';
    const scale = Math.min(hW * 0.41, hH * 0.40);
    const cx = hW / 2, cy = hH * 0.50;
    const pulse = reduced.matches ? 1 : 1 + 0.018 * Math.sin(hClock * 1.7);
    const tilt = reduced.matches ? 0.1 : 0.13 * Math.sin(hClock * 0.32);

    const halo = hctx.createRadialGradient(cx, cy, 5, cx, cy, scale * 1.35);
    halo.addColorStop(0, `rgba(${rgb},.045)`);
    halo.addColorStop(1, `rgba(${rgb},0)`);
    hctx.fillStyle = halo;
    hctx.fillRect(0, 0, hW, hH);

    hctx.save();
    hctx.translate(cx, cy);
    hctx.rotate(-0.32);
    hctx.strokeStyle = `rgba(${rgb},.12)`;
    hctx.lineWidth = 0.6;
    hctx.beginPath();
    hctx.ellipse(0, 0, scale * 1.24, scale * 0.54, 0, 0, TAU);
    hctx.stroke();
    hctx.strokeStyle = `rgba(${rgb},.055)`;
    hctx.beginPath();
    hctx.ellipse(0, 0, scale * 1.35, scale * 0.72, 0.8, 0, TAU);
    hctx.stroke();
    hctx.restore();

    for (let i = 0; i < hPoints.length; i++) {
      const p = hPoints[i];
      const wave = reduced.matches ? 0 : Math.sin(hClock * 0.65 + p.phase) * 0.007;
      const x = cx + (p.x * Math.cos(tilt) + p.z * Math.sin(tilt) + wave) * scale * pulse;
      const y = cy + (p.y + wave) * scale * pulse;
      hctx.fillStyle = `rgba(${rgb},${0.24 + p.glow * 0.66})`;
      hctx.beginPath();
      hctx.arc(x, y, 0.45 + p.glow * 1.15, 0, TAU);
      hctx.fill();
      if (p.glow > 0.96) {
        hctx.fillStyle = 'rgba(255,235,240,.85)';
        hctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
      }
    }
  }

  function resizeHeart() {
    if (!heroCanvas || !hctx) return;
    const box = heroCanvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    hW = box.width;
    hH = box.height;
    heroCanvas.width = Math.round(hW * dpr);
    heroCanvas.height = Math.round(hH * dpr);
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderHeart();
  }

  function canAnimHeart() {
    const bizOpen = !$('#panel-biz').hidden;
    return !reduced.matches && !document.hidden && !(letter && letter.open) && bizOpen && hVisible && Boolean(hctx);
  }

  function tickHeart(now) {
    hRaf = null;
    if (!canAnimHeart()) { hLast = 0; return; }
    if (hLast && now - hLast < 32) { hRaf = requestAnimationFrame(tickHeart); return; }
    const dt = hLast ? Math.min((now - hLast) / 1000, 0.08) : 0.032;
    hLast = now;
    hClock += dt;
    renderHeart();
    hRaf = requestAnimationFrame(tickHeart);
  }

  function syncHeart() {
    if (hRaf !== null) cancelAnimationFrame(hRaf);
    hRaf = null;
    hLast = 0;
    resizeHeart();
    if (canAnimHeart()) hRaf = requestAnimationFrame(tickHeart);
  }

  if (heroCanvas) {
    new ResizeObserver(resizeHeart).observe(heroCanvas);
    new IntersectionObserver((entries) => {
      hVisible = entries[0].isIntersecting;
      syncHeart();
    }).observe(heroCanvas);
    document.addEventListener('visibilitychange', syncHeart);
    syncHeart();
  }

  // --- 5. STATIC SVG PREVIEWS FOR SURPRISE CARDS ---
  const ns = 'http://www.w3.org/2000/svg';
  const svgNode = (tag, attrs, text) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    if (text) node.textContent = text;
    return node;
  };
  const previewPath = (svg, pts, color, w = 0.65) => {
    svg.append(svgNode('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(2) + ',' + p.y.toFixed(2)).join(' '), fill: 'none', stroke: color, 'stroke-width': w }));
  };

  $$('[data-preview]').forEach((svg) => {
    const type = svg.dataset.preview;
    if (type === 'words') {
      const defs = svgNode('defs', {}), clip = svgNode('clipPath', { id: 'preview-word-heart' });
      const pts = Array.from({ length: 160 }, (_, i) => { const p = heartPt((i / 160) * TAU); return (160 + p.x * 80).toFixed(2) + ',' + (91 + p.y * 80).toFixed(2); });
      clip.append(svgNode('polygon', { points: pts.join(' ') }));
      defs.append(clip);
      svg.append(defs);
      const group = svgNode('g', { 'clip-path': 'url(#preview-word-heart)' });
      for (let row = 0; row < 30; row++) group.append(svgNode('text', { x: 76, y: 22 + row * 5.2, fill: ['#da788f', '#dba1ac', '#d75072'][row % 3], 'font-size': 4.1, 'font-family': 'Arial' }, 'seni seviyorum · I love you · te amo · je t’aime · seni seviyorum'));
      svg.append(group);
    } else if (type === 'beads' || type === 'stars') {
      for (let ring = 0; ring < 5; ring++) for (let i = 0; i < 65; i++) {
        const p = heartPt((i / 65) * TAU), r = 78 - ring * 5;
        svg.append(svgNode('circle', { cx: 160 + p.x * r, cy: 90 + p.y * r, r: type === 'beads' ? 1.2 : 0.8, fill: type === 'beads' ? ['#e493a6', '#9f455b', '#f7ced3'][i % 3] : ['#e7c9ff', '#a78ab7', '#d3bcdf'][i % 3], opacity: 0.3 + seed(i + ring) * 0.6 }));
      }
      if (type === 'stars') for (let i = 0; i < 28; i++) svg.append(svgNode('circle', { cx: seed(i + 50) * 310 + 5, cy: seed(i + 200) * 170 + 10, r: seed(i + 72) + 0.3, fill: '#e7d8fc', opacity: 0.5 }));
    } else if (type === 'flower' || type === 'rose') {
      if (type === 'rose') previewPath(svg, [{ x: 160, y: 80 }, { x: 166, y: 130 }, { x: 163, y: 170 }], '#749f7b', 1);
      for (let j = 0; j < 16; j++) {
        const pts = Array.from({ length: 181 }, (_, i) => { const t = (i / 180) * TAU, r = (type === 'flower' ? 50 + 22 * Math.cos(8 * t) : 40 + 14 * Math.cos(5 * t)) * (0.42 + j * 0.035); return { x: 160 + Math.cos(t + j * 0.035) * r, y: (type === 'rose' ? 77 : 97) + Math.sin(t + j * 0.035) * r }; });
        previewPath(svg, pts, type === 'flower' ? `rgba(232,195,110,${0.15 + j * 0.025})` : `rgba(232,139,172,${0.18 + j * 0.025})`);
      }
    } else if (type === 'spiral') {
      for (let j = 0; j < 12; j++) {
        const pts = Array.from({ length: 100 }, (_, i) => { const t = (i / 99) * TAU * 2.3, r = 4 + i * 0.72; return { x: 160 + Math.cos(t + j * 0.25) * r, y: 95 + Math.sin(t + j * 0.25) * r }; });
        previewPath(svg, pts, `rgba(225,117,146,${0.14 + j * 0.025})`, 0.7);
      }
    } else if (type === 'rings') {
      for (let i = 0; i < 13; i++) svg.append(svgNode('ellipse', { cx: 160, cy: 95, rx: 20 + i * 4.1, ry: 20 + i * 4.1, transform: `translate(${Math.cos(i * 0.55) * 12} ${Math.sin(i * 0.55) * 9})`, fill: 'none', stroke: `rgba(229,154,181,${0.18 + i * 0.025})`, 'stroke-width': 0.7 }));
    } else if (type === 'lilies') {
      [[160, 174, 132, 126, 118, 86], [160, 174, 148, 118, 142, 56], [160, 174, 164, 116, 166, 46], [160, 174, 180, 122, 196, 68], [160, 174, 192, 136, 210, 104]].forEach(([x0, y0, cx, cy, x1, y1]) => {
        svg.append(svgNode('path', { d: `M${x0},${y0} Q${cx},${cy} ${x1},${y1}`, fill: 'none', stroke: '#69ab3a', 'stroke-width': 1.5, 'stroke-dasharray': '2 2' }));
      });
      [[118, 86, 18, -0.3], [142, 56, 21, -0.1], [166, 46, 20, 0.1], [196, 68, 21, 0.35], [210, 104, 17, 0.5], [158, 92, 22, 0.05]].forEach(([fx, fy, r, rot]) => {
        for (let p = 0; p < 6; p++) {
          const a = rot + (p * TAU) / 6, px = fx + Math.cos(a) * r, py = fy + Math.sin(a) * r, nx = -Math.sin(a) * r * 0.34, ny = Math.cos(a) * r * 0.34;
          svg.append(svgNode('path', { d: `M${fx},${fy} Q${(fx + px) / 2 + nx},${(fy + py) / 2 + ny} ${px},${py} Q${(fx + px) / 2 - nx},${(fy + py) / 2 - ny} ${fx},${fy}`, fill: 'rgba(242,115,168,.24)', stroke: '#f89ac2', 'stroke-width': 0.75, 'stroke-dasharray': '2 1.4' }));
        }
        svg.append(svgNode('circle', { cx: fx, cy: fy, r: 2.3, fill: '#f5d07a' }));
      });
      svg.append(svgNode('text', { x: 102, y: 62, fill: '#ffd65c', 'font-size': 8, 'font-family': 'monospace' }, '=%'));
    } else if (type === 'ring') {
      svg.append(svgNode('polygon', { points: '106,102 214,102 204,158 116,158', fill: 'rgba(140,34,76,.35)', stroke: '#d49580', 'stroke-width': 1, 'stroke-dasharray': '3 2' }));
      svg.append(svgNode('polygon', { points: '114,40 206,40 214,102 106,102', fill: 'rgba(98,20,52,.25)', stroke: '#c78772', 'stroke-width': 0.9, 'stroke-dasharray': '2 2' }));
      svg.append(svgNode('circle', { cx: 160, cy: 103, r: 24, fill: 'none', stroke: '#f0b999', 'stroke-width': 3.4 }));
      svg.append(svgNode('polygon', { points: '160,60 176,72 169,84 151,84 144,72', fill: 'rgba(210,242,255,.38)', stroke: '#f7e8ff', 'stroke-width': 1.1 }));
      svg.append(svgNode('text', { x: 156, y: 54, fill: '#ffdbf2', 'font-size': 11, 'font-family': 'monospace' }, '✦'));
    } else if (type === 'bouquet') {
      for (let i = 0; i < 18; i++) svg.append(svgNode('circle', { cx: seed(i + 40) * 300 + 10, cy: seed(i + 180) * 165 + 10, r: 0.7, fill: '#ece6ff', opacity: 0.55 }));
      [[160, 174, 132, 126, 118, 86, '#f26d44'], [160, 174, 148, 118, 142, 56, '#e0243c'], [160, 174, 164, 116, 166, 46, '#f2b705'], [160, 174, 180, 122, 196, 68, '#bf5ae0'], [160, 174, 192, 136, 210, 104, '#e33b9c'], [160, 174, 158, 128, 158, 92, '#f7d0df']].forEach(([x0, y0, cx, cy, x1, y1, col]) => {
        svg.append(svgNode('path', { d: `M${x0},${y0} Q${cx},${cy} ${x1},${y1}`, fill: 'none', stroke: '#62aa36', 'stroke-width': 1.4, 'stroke-dasharray': '2 2' }));
        for (let p = 0; p < 6; p++) {
          const a = (p * TAU) / 6, px = x1 + Math.cos(a) * 18, py = y1 + Math.sin(a) * 18, nx = -Math.sin(a) * 6, ny = Math.cos(a) * 6;
          svg.append(svgNode('path', { d: `M${x1},${y1} Q${(x1 + px) / 2 + nx},${(y1 + py) / 2 + ny} ${px},${py} Q${(x1 + px) / 2 - nx},${(y1 + py) / 2 - ny} ${x1},${y1}`, fill: col + '40', stroke: col, 'stroke-width': 0.8, 'stroke-dasharray': '2 1.4' }));
        }
        svg.append(svgNode('circle', { cx: x1, cy: y1, r: 2.1, fill: '#ffdf78' }));
      });
    } else if (type === 'lilium') {
      svg.append(svgNode('path', { d: 'M160,174 L160,44', fill: 'none', stroke: '#4ea654', 'stroke-width': 2 }));
      for (let i = 0; i < 5; i++) {
        const y = 154 - i * 18, s = i % 2 ? 1 : -1;
        svg.append(svgNode('path', { d: `M160,${y} Q${160 + s * 22},${y - 9} ${160 + s * 36},${y + 3}`, fill: 'none', stroke: '#62bf68', 'stroke-width': 1.3 }));
      }
      [[138, 76, 22, -0.25], [180, 92, 26, 0.18], [144, 120, 21, -0.12]].forEach(([fx, fy, r, rot]) => {
        for (let p = 0; p < 6; p++) {
          const a = rot + (p * TAU) / 6, px = fx + Math.cos(a) * r, py = fy + Math.sin(a) * r, nx = -Math.sin(a) * r * 0.36, ny = Math.cos(a) * r * 0.36;
          svg.append(svgNode('path', { d: `M${fx},${fy} Q${(fx + px) / 2 + nx},${(fy + py) / 2 + ny} ${px},${py} Q${(fx + px) / 2 - nx},${(fy + py) / 2 - ny} ${fx},${fy}`, fill: 'rgba(255,235,244,.32)', stroke: '#f7a6ca', 'stroke-width': 0.85 }));
        }
        svg.append(svgNode('circle', { cx: fx, cy: fy, r: 4.5, fill: '#df3f84', opacity: 0.75 }));
        svg.append(svgNode('circle', { cx: fx, cy: fy, r: 1.8, fill: '#e8964e' }));
      });
      svg.append(svgNode('ellipse', { cx: 160, cy: 38, rx: 4.5, ry: 9, fill: 'rgba(235,112,164,.55)', stroke: '#a4de88', 'stroke-width': 0.8 }));
    } else if (type === 'advent') {
      // Twinkling background stars
      [[64, 38], [86, 138], [254, 42], [238, 146], [52, 92], [268, 96]].forEach(([sx, sy], i) => {
        svg.append(svgNode('text', { x: sx, y: sy, fill: i % 2 ? 'rgba(255,255,255,.55)' : 'rgba(255,220,232,.4)', 'font-size': i % 2 ? 9 : 7, 'font-family': 'monospace', 'text-anchor': 'middle' }, i % 2 ? '+' : '.'));
      });
      // Outer crimson heart box
      const heartPts = Array.from({ length: 120 }, (_, i) => {
        const p = heartPt((i / 120) * TAU);
        return (160 + p.x * 62).toFixed(2) + ',' + (94 + p.y * 56).toFixed(2);
      });
      svg.append(svgNode('polygon', { points: heartPts.join(' '), fill: 'rgba(180,32,28,.22)', stroke: '#f8422c', 'stroke-width': 2.2 }));
      // Open 3D wing hints on left & right
      svg.append(svgNode('path', { d: 'M102,68 L76,56 L76,126 L102,116', fill: 'rgba(168,34,26,.28)', stroke: 'rgba(244,218,178,.55)', 'stroke-width': 1.1 }));
      svg.append(svgNode('path', { d: 'M218,68 L244,56 L244,126 L218,116', fill: 'rgba(168,34,26,.28)', stroke: 'rgba(244,218,178,.55)', 'stroke-width': 1.1 }));
      // 3 colored compartments (1: Cobalt, 2: Indigo, 3: Mint Emerald)
      svg.append(svgNode('path', { d: 'M116,66 Q134,54 156,74 L156,95 L114,95 Z', fill: 'rgba(54,134,255,.42)', stroke: '#62c4ff', 'stroke-width': 1 }));
      svg.append(svgNode('path', { d: 'M164,74 Q186,54 204,66 L206,95 L164,95 Z', fill: 'rgba(78,86,238,.42)', stroke: '#868cff', 'stroke-width': 1 }));
      svg.append(svgNode('path', { d: 'M118,101 L202,101 Q192,130 160,148 Q128,130 118,101 Z', fill: 'rgba(46,204,136,.38)', stroke: '#72ffc2', 'stroke-width': 1 }));
      // Compartment numbers
      svg.append(svgNode('text', { x: 136, y: 88, fill: '#ffe252', 'font-size': 15, 'font-weight': 'bold', 'font-family': 'monospace', 'text-anchor': 'middle' }, '1'));
      svg.append(svgNode('text', { x: 184, y: 88, fill: '#ff4e38', 'font-size': 15, 'font-weight': 'bold', 'font-family': 'monospace', 'text-anchor': 'middle' }, '2'));
      svg.append(svgNode('text', { x: 160, y: 127, fill: '#ffe252', 'font-size': 16, 'font-weight': 'bold', 'font-family': 'monospace', 'text-anchor': 'middle' }, '3'));
    } else if (type === 'loveflower') {
      // Glossy mirror line & soft reflection glow
      svg.append(svgNode('ellipse', { cx: 160, cy: 158, rx: 66, ry: 9, fill: 'rgba(255,90,130,.12)' }));
      svg.append(svgNode('line', { x1: 68, y1: 158, x2: 252, y2: 158, stroke: 'rgba(255,160,190,.16)', 'stroke-width': 0.8 }));
      // Stem & leaves
      svg.append(svgNode('path', { d: 'M160,104 Q157,130 160,156', fill: 'none', stroke: '#6bbf8a', 'stroke-width': 1.8, 'stroke-dasharray': '3 1.5' }));
      svg.append(svgNode('path', { d: 'M159,134 Q138,125 128,136 Q142,143 159,138', fill: 'rgba(92,190,130,.22)', stroke: '#7cd49c', 'stroke-width': 0.9 }));
      svg.append(svgNode('path', { d: 'M160,126 Q182,116 193,128 Q178,136 160,131', fill: 'rgba(92,190,130,.22)', stroke: '#7cd49c', 'stroke-width': 0.9 }));
      // Layered peony-rose typographic petals
      for (let layer = 3; layer >= 0; layer--) {
        const count = 6 + layer * 2;
        const r = 14 + layer * 10.5;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * TAU + layer * 0.42;
          const px = 160 + Math.cos(a) * r * 1.08;
          const py = 74 + Math.sin(a) * r * 0.82;
          const rx = 11 + layer * 2.5;
          const ry = 7.5 + layer * 1.8;
          const deg = ((a * 180) / Math.PI + 90).toFixed(1);
          svg.append(svgNode('ellipse', {
            cx: px.toFixed(1),
            cy: py.toFixed(1),
            rx: rx.toFixed(1),
            ry: ry.toFixed(1),
            transform: `rotate(${deg} ${px.toFixed(1)} ${py.toFixed(1)})`,
            fill: `rgba(${220 + layer * 8},${62 + layer * 14},${104 + layer * 12},${0.26 - layer * 0.03})`,
            stroke: layer === 0 ? '#ffd0dc' : `rgba(255,${128 + layer * 18},${166 + layer * 14},${0.68 - layer * 0.1})`,
            'stroke-width': 0.8,
            'stroke-dasharray': layer > 0 ? '2.5 1.4' : 'none',
          }));
        }
      }
      // Subtle floating light motes
      [[102, 46], [220, 52], [94, 108], [228, 104], [126, 30], [198, 34]].forEach(([mx, my], i) => {
        svg.append(svgNode('circle', { cx: mx, cy: my, r: i % 2 ? 1.4 : 1, fill: i % 2 ? '#ffd2df' : '#ff8fb0', opacity: 0.7 }));
      });
    } else {
      for (let i = 0; i < 42; i++) {
        const pts = Array.from({ length: 6 }, (_, j) => { const t = (j * 4 * Math.PI) / 5 + i * 0.03, r = 18 + i * 1.4; return { x: 160 + Math.cos(t) * r, y: 95 + Math.sin(t) * r }; });
        previewPath(svg, pts, `hsla(${i * 7 + 10},65%,70%,.5)`, 0.55);
      }
    }
  });

  // --- 6. 30-NOTE LOVE JAR ---
  const jarNotes = [
    'senı cok cok cok ama cok sevıyorum askimmm, bunu bı kere daha soylıyım dedım ♡',
    'mesajını gorunce yuzum guluyo bebegim haberın olsun',
    'keske sımdı yanımda olsan da sana uzun uzun sarılsam',
    'sesını duymayı cok sevıyorum ben ya, ne anlatsan dınlerım senı',
    'iyiki benım sevgılım olmussun nazlimmm',
    'sen gulunce ben de ekrana bakıp guluyorum mal gıbı, cok guzelsın askim',
    'senınle konusurken zaman nasıl gecıyo anlamıyorum valla',
    'su an burayı okuyosun ya, alnından optum say bebegimmm ♡',
    'bugunun nasıl gectı askim, en sacma detayına kadar anlat bana dınlerım',
    'bı gun aynı sarkıyı yan yana dınleyelım, kulaklıgın tekı sende olsun',
    'sana bakıp bakıp iyiki dıyorum hayatim',
    'senınle hıc bısey yapmadan oturmak bıle guzel olur bence',
    '2 ayı doldurmusuz bebegimmm daha nıce aylarımız olsun',
    'sana sarılmayı ıstedıgım kadar bıseyi bu kadar cok ıstemedım galıba',
    'bugun kendını guzel hıssetmıyosan bı de benım gozumden baksan keske',
    'uyumadan once sana ıyı geceler demek bıle ayrı guzel gelıyo bana',
    'sana bısey anlatmak ıcın bazen durduk yere konu arıyorum askim',
    'en sacma seye beraber gulelım yeter, ben ona da razıyım bebegim',
    'yanında olamasam da senı dusunuyorum hayatim, hem de baya',
    'her gun aynı seyı soyluyorum ama sıkılmadım, senı cok sevıyorum ♡',
    'bı gun elını tutup oyle yuruyelım, nereye gıttıgımız onemlı degıl',
    'sen benım cok degerlımsın bebegim, bunu hıc unutma',
    'bu notu okurken azıcık gulumsedıysen tamamdır askim benım ıstedıgım oydu',
    'sana yazarken kelımeler bı yetmıyo ya, sarılsam daha ıyı anlatırım',
    'nazlimmm bebegimmm askimmm, sana seslenmeyı bıle sevıyorum ben',
    'bı gun yan yana oturup bu sıteye beraber bakalım, yazdıklarıma gulerız',
    'senınle daha cok gunaydınlarımız olsun ıstıyorum',
    'buraya kac kere gelsen yıne soylerım, iyiki varsın hayatim ♡',
    'bı not daha acmak ıcın bahaneye gerek yok askimmm, hepsı senın zaten',
    'kavanoza 30 not sıgdı da sana soylemek ıstedıklerım sıgmadı bebegimmm ♡'
  ];

  const JAR_KEY = 'nazli-first-month-jar-v1';
  let jarSeen = [];
  try {
    const raw = JSON.parse(localStorage.getItem(JAR_KEY) || '[]');
    if (Array.isArray(raw)) jarSeen = raw.filter((v, i, a) => Number.isInteger(v) && v >= 0 && v < jarNotes.length && a.indexOf(v) === i);
  } catch (_) {}

  const jarBtn = $('#draw-jar-note');
  const jarVisual = $('#jar-visual');
  const jarMsg = $('#jar-message');
  const jarNum = $('#jar-note-number');
  const jarProg = $('#jar-progress');
  const jarEmpty = $('#jar-empty');
  const jarCol = $('#jar-collection');

  function renderJar() {
    const count = jarSeen.length;
    const last = jarSeen[count - 1];
    jarNum.textContent = count ? `Not ${last + 1} / 30` : 'Sana yazdım bebegim';
    jarMsg.textContent = count ? jarNotes[last] : 'Burda sana 30 tane not bıraktım askim, bi tanesini aç bakalım ♡';
    jarProg.textContent = `${count} / ${jarNotes.length} notu açtın`;
    jarBtn.textContent = count === jarNotes.length ? 'Baştan karıştır' : count ? 'Bi tane daha çek' : 'Bi not çek';
    jarEmpty.hidden = count > 0;
    jarCol.replaceChildren();
    jarSeen.forEach((idx) => {
      const li = document.createElement('li');
      li.textContent = jarNotes[idx];
      jarCol.append(li);
    });
  }

  if (jarBtn) {
    renderJar();
    jarBtn.addEventListener('click', () => {
      if (jarSeen.length === jarNotes.length) jarSeen = [];
      const unseen = jarNotes.map((_, i) => i).filter((i) => !jarSeen.includes(i));
      const pick = unseen[Math.floor(Math.random() * unseen.length)];
      jarSeen.push(pick);
      try { localStorage.setItem(JAR_KEY, JSON.stringify(jarSeen)); } catch (_) {}
      jarVisual.classList.remove('shake');
      void jarVisual.offsetWidth;
      jarVisual.classList.add('shake');
      renderJar();
    });
  }

  // --- 7. MESSAGE CAPSULES (including 12 Aralık 2026 unlock) ---
  $$('.capsule').forEach((card) => {
    const unlockStr = card.dataset.unlock;
    const btn = card.querySelector('.capsule-btn');
    const body = card.querySelector('.capsule-body');
    const status = card.querySelector('.capsule-status');
    const lockIcon = card.querySelector('[data-icon-locked]');
    const unlockIcon = card.querySelector('[data-icon-unlocked]');

    if (unlockStr) {
      const unlockAt = new Date(unlockStr + 'T00:00:00+03:00').getTime();
      const now = Date.now();
      if (now >= unlockAt) {
        btn.disabled = false;
        btn.textContent = 'Kapsülü aç';
        if (lockIcon) lockIcon.hidden = true;
        if (unlockIcon) unlockIcon.hidden = false;
        status.textContent = 'Bugün senin günün, artık açabilirsin bebegimmm ♡';
      } else {
        const remDays = Math.ceil((unlockAt - now) / 86400000);
        status.textContent = `12 Aralık 2026'ya ${remDays} gün kaldı.`;
      }
    }

    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const open = body.hidden;
      body.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? 'Kapsülü kapat' : 'Kapsülü aç';
    });
  });

  // --- 8. CATCH THE HEART MINI-GAME ---
  const arena = $('#game-arena');
  const heartBtn = $('#game-heart');
  const startBtn = $('#start-game');
  const placeholder = $('#game-placeholder');
  const scoreEl = $('#game-score');
  const timeEl = $('#game-time');
  const bestEl = $('#game-best');
  const resultEl = $('#game-result');

  const BEST_KEY = 'nazli-heart-game-best-v1';
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (_) {}
  if (bestEl) bestEl.textContent = String(best);

  let score = 0, timeLeft = 20, gameTimer = null, moveTimer = null, playing = false;

  function placeHeart() {
    if (!arena || !heartBtn) return;
    const maxX = Math.max(8, arena.clientWidth - 58);
    const maxY = Math.max(8, arena.clientHeight - 58);
    heartBtn.style.left = Math.round(6 + Math.random() * (maxX - 6)) + 'px';
    heartBtn.style.top = Math.round(6 + Math.random() * (maxY - 6)) + 'px';
  }

  function stopGame() {
    playing = false;
    clearInterval(gameTimer);
    clearInterval(moveTimer);
    heartBtn.hidden = true;
    placeholder.hidden = false;
    startBtn.textContent = 'Tekrar oyna';
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (_) {}
      resultEl.textContent = `Yeni rekor: ${score} kalp ♡`;
    } else {
      resultEl.textContent = score >= 15 ? `${score} kalp yakaladın, çok iyisin askim ♡` : `${score} kalp yakaladın, bi daha dene bakalım.`;
    }
  }

  if (startBtn && heartBtn) {
    startBtn.addEventListener('click', () => {
      clearInterval(gameTimer);
      clearInterval(moveTimer);
      score = 0;
      timeLeft = 20;
      playing = true;
      scoreEl.textContent = '0';
      timeEl.textContent = '20';
      resultEl.textContent = '';
      placeholder.hidden = true;
      heartBtn.hidden = false;
      startBtn.textContent = 'Oynanıyor...';
      placeHeart();
      moveTimer = setInterval(placeHeart, 1100);
      gameTimer = setInterval(() => {
        timeLeft--;
        timeEl.textContent = String(timeLeft);
        if (timeLeft <= 0) stopGame();
      }, 1000);
    });

    heartBtn.addEventListener('pointerdown', (e) => {
      if (!playing) return;
      e.preventDefault();
      score++;
      scoreEl.textContent = String(score);
      placeHeart();
    });
  }

  // --- 9. END SURPRISE ---
  const revealEnd = $('#reveal-end');
  const endMsg = $('#end-message');
  if (revealEnd && endMsg) {
    revealEnd.addEventListener('click', () => {
      const show = endMsg.hidden;
      endMsg.hidden = !show;
      revealEnd.setAttribute('aria-expanded', String(show));
      revealEnd.textContent = show ? 'Gizle' : 'Son bi şey var';
    });
  }

  // Apply initial hash route after all state & canvas variables are initialized
  const initialHash = location.hash.replace('#', '');
  if (['biz', 'surprizler', 'kavanoz', 'oyun'].includes(initialHash)) {
    activateTab(initialHash);
  }
})();
