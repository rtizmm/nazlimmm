(() => {
  'use strict';

  const canvas = document.getElementById('art');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  // =========================================================================
  // GLOBAL DISPLAY & GRID CONFIGURATION (Exact match to AdventCalendar.py)
  // =========================================================================
  const COLS = 100;
  const ROWS = 52;
  const CW = 8;
  const CH = 14;
  const W = COLS * CW; // 800
  const H = ROWS * CH; // 728
  const D2R = Math.PI / 180.0;

  const FRAME_CX = W * 0.5;
  const FRAME_BOTTOM = 516.0;
  const FRAME_SIZE = 468.0;
  const FRAME_LEFT = FRAME_CX - FRAME_SIZE * 0.5;
  const FRAME_RIGHT = FRAME_CX + FRAME_SIZE * 0.5;
  const FRAME_TOP = FRAME_BOTTOM - FRAME_SIZE;
  const FRAME_CY = (FRAME_TOP + FRAME_BOTTOM) * 0.5;

  const INNER_C0 = Math.floor((FRAME_LEFT + 12) / CW);
  const INNER_C1 = Math.floor((FRAME_RIGHT - 12) / CW);
  const INNER_R0 = Math.floor((FRAME_TOP + 12) / CH);
  const INNER_R1 = Math.floor((FRAME_BOTTOM - 12) / CH);

  const GLYPH_CHARS = " .,:;-=+*#%@08&$o~/\\|()[]<>^'\"`_!?";
  const CHAR_TO_IDX = new Map();
  for (let i = 0; i < GLYPH_CHARS.length; i++) {
    CHAR_TO_IDX.set(GLYPH_CHARS[i], i);
  }
  const idxOf = (ch) => CHAR_TO_IDX.get(ch) ?? 0;

  // Seeded PRNG (Mulberry32) so layouts match Python's deterministic RNG
  function createRng(seed) {
    let a = seed >>> 0;
    return {
      random() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      uniform(lo, hi) {
        return lo + (hi - lo) * this.random();
      },
      randint(lo, hi) {
        return lo + Math.floor(this.random() * (hi - lo + 1));
      },
      randrange(n) {
        return Math.floor(this.random() * n);
      },
      choice(seq) {
        return seq[Math.floor(this.random() * seq.length)];
      },
      shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(this.random() * (i + 1));
          const tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
        }
      },
    };
  }

  const clamp = (v, lo = 0.0, hi = 1.0) => (v < lo ? lo : v > hi ? hi : v);
  const easeOutCubic = (t) => {
    const u = clamp(t);
    return 1.0 - (1.0 - u) ** 3;
  };
  const easeInCubic = (t) => {
    const u = clamp(t);
    return u * u * u;
  };
  const easeInOutCubic = (t) => {
    const u = clamp(t);
    return u < 0.5 ? 4 * u * u * u : 1.0 - ((-2 * u + 2) ** 3) / 2.0;
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpRgb = (c1, c2, t) => {
    const u = clamp(t);
    return [
      (c1[0] + (c2[0] - c1[0]) * u) | 0,
      (c1[1] + (c2[1] - c1[1]) * u) | 0,
      (c1[2] + (c2[2] - c1[2]) * u) | 0,
    ];
  };
  const scaleRgb = (c, f) => {
    const s = clamp(f, 0.0, 1.5);
    return [
      Math.min(255, (c[0] * s) | 0),
      Math.min(255, (c[1] * s) | 0),
      Math.min(255, (c[2] * s) | 0),
    ];
  };

  function buildLut(stops) {
    const lut = new Array(64);
    for (let i = 0; i < 64; i++) {
      const t = i / 63.0;
      for (let j = 0; j < stops.length - 1; j++) {
        const [t0, c0] = stops[j];
        const [t1, c1] = stops[j + 1];
        if (t0 <= t && t <= t1) {
          const u = (t - t0) / Math.max(1e-6, t1 - t0);
          lut[i] = lerpRgb(c0, c1, u);
          break;
        }
      }
    }
    return lut;
  }

  const FIRE_LUT = buildLut([
    [0.0, [24, 6, 4]],
    [0.16, [145, 20, 10]],
    [0.36, [226, 56, 16]],
    [0.58, [255, 134, 28]],
    [0.78, [255, 208, 76]],
    [0.92, [255, 242, 175]],
    [1.0, [255, 255, 240]],
  ]);

  // =========================================================================
  // BITMAP CONSOLAS GLYPH ATLAS FOR 60 FPS CANVAS RENDERING
  // =========================================================================
  function buildGlyphAtlas() {
    const atlas = new Array(GLYPH_CHARS.length);
    const off = document.createElement('canvas');
    off.width = CW;
    off.height = CH;
    const octx = off.getContext('2d', { willReadFrequently: true });
    octx.font = 'bold 13px Consolas, "Courier New", monospace';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';

    for (let idx = 0; idx < GLYPH_CHARS.length; idx++) {
      const ch = GLYPH_CHARS[idx];
      const alpha = new Uint16Array(CW * CH);
      if (ch !== ' ') {
        octx.clearRect(0, 0, CW, CH);
        octx.fillStyle = '#ffffff';
        octx.fillText(ch, CW * 0.5, CH * 0.52);
        const data = octx.getImageData(0, 0, CW, CH).data;
        for (let p = 0; p < CW * CH; p++) {
          const a = data[p * 4 + 3];
          alpha[p] = Math.min(255, (a * 305) >> 8);
        }
      }
      atlas[idx] = alpha;
    }
    return atlas;
  }

  // =========================================================================
  // PLUMP CLASSIC VALENTINE HEART GEOMETRY
  // =========================================================================
  function buildHeartPolygon(n = 360) {
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2.0;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let lo = 0.0;
      let hi = 2.2;
      for (let it = 0; it < 24; it++) {
        const mid = 0.5 * (lo + hi);
        const px = mid * dx;
        const pyUp = -(mid * dy - 0.12);
        const val = px * px + (pyUp * 1.12 - 0.64 * Math.abs(px) ** 0.78) ** 2;
        if (val <= 1.0) lo = mid;
        else hi = mid;
      }
      xs[i] = lo * dx;
      ys[i] = lo * dy - 0.12;
    }
    let maxX = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      if (Math.abs(xs[i]) > maxX) maxX = Math.abs(xs[i]);
      if (ys[i] < minY) minY = ys[i];
      if (ys[i] > maxY) maxY = ys[i];
    }
    const ymid = 0.5 * (minY + maxY);
    const yscale = (0.5 * (maxY - minY)) / 0.96;
    for (let i = 0; i < n; i++) {
      xs[i] /= maxX;
      ys[i] = (ys[i] - ymid) / yscale;
    }
    return { xs, ys, n };
  }

  const HEART_POLY = buildHeartPolygon(360);

  function heartSdfAt(fx, fy) {
    const { xs, ys, n } = HEART_POLY;
    let minD2 = Infinity;
    let inside = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = xs[i];
      const y1 = ys[i];
      const x2 = xs[j];
      const y2 = ys[j];
      const dx = fx - x1;
      const dy = fy - y1;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) minD2 = d2;

      if ((y1 > fy) !== (y2 > fy)) {
        const denom = Math.abs(y2 - y1) < 1e-12 ? 1e-12 : y2 - y1;
        const xInt = x1 + ((fy - y1) * (x2 - x1)) / denom;
        if (fx < xInt) inside = !inside;
      }
    }
    const d = Math.sqrt(minD2);
    return inside ? -d : d;
  }

  function heartSpansAtY(ny) {
    const { xs, ys, n } = HEART_POLY;
    const cuts = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const y1 = ys[i];
      const y2 = ys[j];
      if ((y1 <= ny && y2 > ny) || (y2 <= ny && y1 > ny)) {
        cuts.push(xs[i] + ((ny - y1) * (xs[j] - xs[i])) / (y2 - y1));
      }
    }
    cuts.sort((a, b) => a - b);
    const spans = [];
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      spans.push([cuts[i], cuts[i + 1]]);
    }
    return spans;
  }

  // 5x7 Bold Pixel Font for Drawer Digits 1, 2, 3
  const DIGITS_5X7 = {
    1: ['00100', '01100', '10100', '00100', '00100', '00100', '11111'],
    2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
    3: ['01110', '10001', '00001', '00110', '00001', '10001', '01110'],
  };

  // =========================================================================
  // PRECOMPUTED HEART CALENDAR BOX MODEL
  // =========================================================================
  class HeartCalendarModel {
    constructor() {
      this.cx = 49.5;
      this.cy = 25.5;
      this.rx = 26.5;
      this.ry = 16.8;

      this.boxRimCells = [];
      this.compCells = { 1: [], 2: [], 3: [] };
      this.compBounds = {};
      this.leftDoorPts = [];
      this.rightDoorPts = [];

      this._buildBoxAndCompartments();
      this._buildDoors();
    }

    _buildBoxAndCompartments() {
      const yDiv = 0.04;
      const gapX = 0.038;
      const gapY = 0.055;
      const rimThick = 0.09;

      const digitPos = {
        1: [this.cx - 16.5, this.cy - 8.2],
        2: [this.cx + 9.5, this.cy - 8.2],
        3: [this.cx - 3.2, this.cy + 4.4],
      };

      const digitHit = (compId, c, r) => {
        const [dx0, dy0] = digitPos[compId];
        const sx = 1.38;
        const sy = 0.96;
        const gx = Math.floor((c - dx0) / sx);
        const gy = Math.floor((r - dy0) / sy);
        if (gy >= 0 && gy < 7 && gx >= 0 && gx < 5 && DIGITS_5X7[compId][gy][gx] === '1') {
          return 2;
        }
        if (compId === 2) {
          for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
              const nxg = Math.floor((c + ox - dx0) / sx);
              const nyg = Math.floor((r + oy - dy0) / sy);
              if (nyg >= 0 && nyg < 7 && nxg >= 0 && nxg < 5 && DIGITS_5X7[2][nyg][nxg] === '1') {
                return 1;
              }
            }
          }
        }
        return 0;
      };

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = (c - this.cx) / this.rx;
          const y = (r - this.cy) / this.ry;
          const d = heartSdfAt(x, y);
          if (d > 0.015) continue;

          if (d > -rimThick) {
            const edgeT = clamp(-d / rimThick);
            let ch;
            let col;
            if (edgeT < 0.55) {
              ch = (c + r) % 2 === 0 ? '@' : '#';
              col = [248, 66, 44];
            } else {
              ch = r % 2 === 0 ? '=' : '%';
              col = [212, 46, 32];
            }
            if (y < -0.5 && edgeT < 0.55) {
              col = lerpRgb(col, [255, 138, 86], 0.32);
            }
            this.boxRimCells.push([c, r, idxOf(ch), col]);
            continue;
          }

          const innerD = -d - rimThick;
          let compId = 0;
          if (y < yDiv - gapY && x < -gapX) compId = 1;
          else if (y < yDiv - gapY && x > gapX) compId = 2;
          else if (y > yDiv + gapY) compId = 3;
          else continue;

          const dhit = digitHit(compId, c, r);
          let ch;
          let col;

          if (compId === 1) {
            const topRim = y < -0.6 || innerD < 0.085;
            const botRim = Math.abs(y - (yDiv - gapY)) < 0.085;
            if (dhit === 2) {
              ch = (c + r) % 2 === 0 ? '0' : '@';
              col = [255, 226, 82];
            } else if (topRim) {
              ch = y < -0.7 ? '0' : '%';
              col = [98, 196, 255];
            } else if (botRim) {
              ch = '=';
              col = [74, 162, 255];
            } else {
              const band = 0.5 + 0.5 * Math.sin(r * 1.3 + x * 1.8);
              if (x < -0.58) {
                ch = r % 2 === 0 ? '%' : '0';
                col = [68, 164, 255];
              } else {
                ch = r % 2 === 0 ? '=' : '+';
                col = lerpRgb([54, 134, 255], [96, 186, 255], 0.35 + band * 0.65);
              }
            }
          } else if (compId === 2) {
            const topRim = y < -0.6 || innerD < 0.085;
            const botRim = Math.abs(y - (yDiv - gapY)) < 0.085;
            if (dhit === 2) {
              ch = (c + r) % 2 === 0 ? '0' : '@';
              col = [255, 78, 56];
            } else if (dhit === 1) {
              ch = '-';
              col = [48, 52, 148];
            } else if (topRim) {
              ch = y < -0.7 ? '%' : '=';
              col = [134, 140, 255];
            } else if (botRim) {
              ch = '=';
              col = [108, 114, 255];
            } else {
              const band = 0.5 + 0.5 * Math.sin(r * 1.3 - x * 1.8);
              if (x > 0.58) {
                ch = r % 2 === 0 ? '%' : '=';
                col = [114, 122, 255];
              } else {
                ch = r % 2 === 0 ? '=' : '+';
                col = lerpRgb([78, 86, 238], [128, 134, 255], 0.35 + band * 0.65);
              }
            }
          } else {
            const topRim = Math.abs(y - (yDiv + gapY)) < 0.145;
            if (dhit === 2) {
              ch = (c + r) % 2 === 0 ? '0' : '@';
              col = [255, 226, 82];
            } else if (topRim) {
              ch = Math.abs(y - (yDiv + gapY)) < 0.075 ? '%' : '=';
              col = [114, 255, 194];
            } else {
              const band = 0.5 + 0.5 * Math.sin(r * 1.25 + Math.abs(x) * 2.2);
              ch = r % 2 === 0 ? '=' : '+';
              const depthT = clamp(1.0 - (y - yDiv) * 0.65);
              col = lerpRgb([46, 204, 136], [104, 250, 184], depthT * 0.55 + band * 0.45);
            }
          }

          this.compCells[compId].push([c, r, idxOf(ch), col]);
        }
      }

      for (const cid of [1, 2, 3]) {
        let minC = Infinity,
          minR = Infinity,
          maxC = -Infinity,
          maxR = -Infinity;
        for (const [c, r] of this.compCells[cid]) {
          if (c < minC) minC = c;
          if (r < minR) minR = r;
          if (c > maxC) maxC = c;
          if (r > maxR) maxR = r;
        }
        this.compBounds[cid] = [minC, minR, maxC, maxR];
      }
    }

    _buildDoors() {
      const nxCount = 148;
      const nyCount = 70;
      for (let ir = 0; ir < nyCount; ir++) {
        const y = -0.98 + ((1.0 - -0.98) * ir) / (nyCount - 1);
        for (let ic = 0; ic < nxCount; ic++) {
          const x = -1.02 + ((1.02 - -1.02) * ic) / (nxCount - 1);
          const d = heartSdfAt(x, y);
          if (d > 0.01) continue;

          const distSeam = Math.abs(x);
          const hr = Math.hypot(x * 1.02, (y + 0.16) * 1.04);
          const isRing = hr >= 0.2 && hr <= 0.34 && distSeam > 0.055;
          const isSeam = distSeam <= 0.06 && d <= -0.04;

          let fCh, fCol, bCh, bCol;
          if (isSeam) {
            fCh = '|';
            fCol = ir % 2 === 0 ? [244, 218, 178] : [208, 174, 136];
            bCh = ':';
            bCol = [158, 108, 96];
          } else if (isRing) {
            fCh = '0';
            fCol = [252, 232, 192];
            bCh = '=';
            bCol = [182, 152, 128];
          } else if (d > -0.095) {
            fCh = (ic + ir) % 2 === 0 ? '@' : '#';
            fCol = [252, 68, 46];
            bCh = ir % 2 === 0 ? '%' : '=';
            bCol = [224, 62, 46];
          } else {
            const dome = clamp(1.0 - 0.36 * (x * x + (y + 0.08) ** 2));
            const stripe = 0.78 + 0.22 * Math.sin(ir * 1.45);
            const lum = clamp(0.55 + 0.45 * dome * stripe);
            if (ir % 2 === 0) fCh = lum > 0.62 ? '=' : '-';
            else fCh = lum > 0.72 ? '+' : lum > 0.5 ? '-' : ':';
            fCol = lerpRgb([168, 34, 26], [252, 74, 52], lum);
            bCh = ir % 3 === 0 ? '=' : ir % 3 === 1 ? ':' : '-';
            bCol = lerpRgb([92, 74, 74], [195, 168, 158], lum);
          }

          const entry = [x, y, idxOf(fCh), fCol, idxOf(bCh), bCol];
          if (x < 0.0) this.leftDoorPts.push(entry);
          else this.rightDoorPts.push(entry);
        }
      }
    }

    renderBox(gridCh, gridCol, doorAngle = 0.0, bodyDyRows = 0.0, detachedComp = 0, detachT = 0.0) {
      const dyI = Math.round(bodyDyRows);

      for (const [c, r, chI, col] of this.boxRimCells) {
        const rr = r + dyI;
        if (rr >= 0 && rr < ROWS) {
          const idx = rr * COLS + c;
          gridCh[idx] = chI;
          setGridCol(gridCol, idx, col);
        }
      }

      for (const cid of [1, 2, 3]) {
        if (cid === detachedComp && detachT > 0.001) continue;
        for (const [c, r, chI, col] of this.compCells[cid]) {
          const rr = r + dyI;
          if (rr >= 0 && rr < ROWS) {
            const idx = rr * COLS + c;
            gridCh[idx] = chI;
            setGridCol(gridCol, idx, col);
          }
        }
      }

      this._renderDoors(gridCh, gridCol, doorAngle, bodyDyRows);

      if (detachedComp >= 1 && detachedComp <= 3 && detachT > 0.001) {
        const e = easeInOutCubic(detachT);
        const [c0, r0, c1] = this.compBounds[detachedComp];
        const curCx = 0.5 * (c0 + c1);
        const curTop = r0;
        const targetCx = 49.5;
        const targetTop = detachedComp !== 3 ? 37.8 : 38.0;
        const offC = Math.round(lerp(0.0, targetCx - curCx, e));
        const offR = Math.round(lerp(0.0, targetTop - curTop, e));

        for (const [c, r, chI, col] of this.compCells[detachedComp]) {
          const cc = c + offC;
          const rr = r + offR;
          if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
            const idx = rr * COLS + cc;
            gridCh[idx] = chI;
            setGridCol(gridCol, idx, col);
          }
        }
      }
    }

    _renderDoors(gridCh, gridCol, doorAngleDeg, bodyDyRows) {
      if (bodyDyRows > ROWS) return;
      const ang = doorAngleDeg * D2R;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const showingBack = doorAngleDeg > 90.0;
      let light = Math.abs(ca) * 0.55 + 0.45;
      if (showingBack) light *= 0.92;

      const zCam = 4.8;
      const wings = [
        [-1, this.leftDoorPts, -1.03],
        [1, this.rightDoorPts, 1.03],
      ];

      for (const [side, pts, xHinge] of wings) {
        for (const [x, y, fCh, fCol, bCh, bCol] of pts) {
          const u = side < 0 ? x - xHinge : xHinge - x;
          const rxOff = u * ca;
          const rz = u * sa;
          const wx = side < 0 ? xHinge + rxOff : xHinge - rxOff;

          const persp = zCam / Math.max(1.0, zCam - rz * 0.42);
          const px = wx * persp;
          const py = y * persp;

          const cc = Math.round(this.cx + px * this.rx);
          const rr = Math.round(this.cy + bodyDyRows + py * this.ry);
          if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
            const idx = rr * COLS + cc;
            if (showingBack) {
              gridCh[idx] = bCh;
              setGridCol(gridCol, idx, scaleRgb(bCol, light));
            } else {
              gridCh[idx] = fCh;
              setGridCol(gridCol, idx, scaleRgb(fCol, light));
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // BOX 1 SCENE: 19-LANGUAGE "I LOVE YOU" GLOWING HEART
  // =========================================================================
  const LOVE_PHRASES = [
    'Ich liebe dich',
    "Je t'aime",
    'Seni seviyorum',
    'I love you',
    'Ti amo',
    'Te amo',
    'Eu te amo',
    "Σ' αγαπώ",
    'Я тебя люблю',
    'Я тебе кохаю',
    '사랑해',
    '愛してる',
    '我爱你',
    'ฉันรักเธอ',
    'Jag älskar dig',
    'Ik hou van jou',
    'Kocham cię',
    'Aku cinta kamu',
    'Anh yêu em',
  ];

  class MultilingualHeartScene {
    constructor() {
      this.items = [];
      this._buildLayout();
    }

    _buildLayout() {
      const rng = createRng(42);
      const fonts = [
        'bold 13px "Segoe UI", Arial, sans-serif',
        'bold 15px "Segoe UI", Arial, sans-serif',
        'bold 12px "Segoe UI", Arial, sans-serif',
      ];
      const measure = (text, font) => {
        ctx.font = font;
        return ctx.measureText(text).width;
      };

      const cx = FRAME_CX;
      const cy = FRAME_CY + 4.0;
      const halfW = FRAME_SIZE * 0.452;
      const halfH = FRAME_SIZE * 0.405;

      const nRows = 17;
      const phraseBag = [...LOVE_PHRASES];
      let bagIdx = 0;
      const placed = [];

      for (let rIdx = 0; rIdx < nRows; rIdx++) {
        const ny = -0.86 + ((0.9 - -0.86) * rIdx) / (nRows - 1);
        const spans = heartSpansAtY(ny);
        const screenY = cy + ny * halfH;

        for (const [sx0, sx1] of spans) {
          const px0 = cx + sx0 * halfW;
          const px1 = cx + sx1 * halfW;
          const spanW = px1 - px0;
          if (spanW < 44) continue;

          const minGap = 10.0;
          let usedW = 0.0;
          const rowWords = [];
          let attempts = 0;

          while (attempts < 40) {
            attempts++;
            const phrase = phraseBag[bagIdx % phraseBag.length];
            bagIdx++;
            if (bagIdx % phraseBag.length === 0) rng.shuffle(phraseBag);

            let fnt = spanW > 115 ? fonts[0] : fonts[2];
            if ((rIdx === 0 || rIdx === 1 || rIdx === 5 || rIdx === 6) && rng.random() < 0.42) {
              fnt = fonts[1];
            }

            const wPx = measure(phrase, fnt);
            const needed = rowWords.length === 0 ? wPx : minGap + wPx;
            if (usedW + needed <= spanW) {
              rowWords.push([phrase, fnt, wPx]);
              usedW += needed;
            } else if (rowWords.length === 0) {
              const short = rIdx === nRows - 1 ? "Σ' αγαπώ" : 'Ti amo';
              const sw = measure(short, fonts[2]);
              rowWords.push([short, fonts[2], sw]);
              usedW = sw;
              break;
            } else {
              const rem = spanW - usedW - minGap;
              if (rem >= 26) {
                const shorter = ['Ti amo', 'Te amo', '사랑해', '我爱你', '愛してる', "Σ' αγαπώ"].filter(
                  (p) => measure(p, fonts[2]) <= rem
                );
                if (shorter.length) {
                  const pick = rng.choice(shorter);
                  const sw = measure(pick, fonts[2]);
                  rowWords.push([pick, fonts[2], sw]);
                  usedW += minGap + sw;
                }
              }
              break;
            }
          }

          if (!rowWords.length) continue;

          const totalW = rowWords.reduce((s, w) => s + w[2], 0);
          let startX;
          let spacing;
          if (rowWords.length === 1) {
            startX = 0.5 * (px0 + px1) - totalW * 0.5;
            spacing = 0.0;
          } else {
            startX = px0;
            spacing = Math.max(minGap, (spanW - totalW) / (rowWords.length - 1));
          }

          let xCursor = startX;
          for (let idxW = 0; idxW < rowWords.length; idxW++) {
            const [phrase, fnt, wPx] = rowWords[idxW];
            const wx = xCursor + wPx * 0.5;
            xCursor += wPx + spacing;
            const wnx = (wx - cx) / halfW;
            const wny = (screenY - cy) / halfH;
            const isOuter =
              rIdx <= 1 || rIdx >= nRows - 2 || idxW === 0 || idxW === rowWords.length - 1;
            placed.push([wx, screenY, phrase, fnt, wnx, wny, isOuter]);
          }
        }
      }

      for (const [wx, wy, phrase, fnt, wnx, wny, isOuter] of placed) {
        let appearT;
        if (isOuter) {
          const ang = Math.atan2(wny, wnx);
          const cw = (ang - -Math.PI * 0.42 + Math.PI * 2) % (Math.PI * 2);
          appearT = 0.02 + (cw / (Math.PI * 2)) * 0.48;
        } else {
          const rad = Math.hypot(wnx, wny + 0.05);
          appearT = 0.48 + clamp(1.0 - rad / 0.85) * 0.36 + rng.uniform(0.0, 0.08);
        }
        this.items.push([wx, wy, phrase, fnt, appearT, rng.uniform(0.0, 6.28), rng.uniform(0.88, 1.0)]);
      }
    }

    draw(progress, tAbs) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [wx, wy, phrase, fnt, appearT, phase, baseLum] of this.items) {
        const local = (progress - appearT * 0.66) / 0.1;
        if (local <= 0.0) continue;
        const a = easeOutCubic(Math.min(1.0, local));
        const pulse = 0.93 + 0.07 * Math.sin(tAbs * 4.5 + phase);
        const lum = a * baseLum * pulse;
        const r = Math.min(255, (255 * lum) | 0);
        const g = (58 * lum ** 1.25) | 0;
        const b = (42 * lum ** 1.4) | 0;
        ctx.font = fnt;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillText(phrase, wx, wy);
      }
      ctx.restore();
    }
  }

  // =========================================================================
  // BOX 2 SCENE: BURNING AIRMAIL ENVELOPE -> RED ROSE
  // =========================================================================
  class BurningEnvelopeRoseScene {
    constructor() {
      this.rng = createRng(2026);
      this.c0 = INNER_C0;
      this.c1 = INNER_C1;
      this.r0 = INNER_R0;
      this.r1 = INNER_R1;
      this.cx = 0.5 * (this.c0 + this.c1);
      this.cy = 0.5 * (this.r0 + this.r1);

      this.ec0 = Math.trunc(this.cx - 22);
      this.ec1 = Math.trunc(this.cx + 22);
      this.er0 = Math.trunc(this.cy - 10);
      this.er1 = Math.trunc(this.cy + 10);
      this.igx = this.cx * CW;
      this.igy = (this.cy - 0.5) * CH;

      this.envCells = [];
      this._buildEnvelope();

      this.roseCells = [];
      this.haloCells = [];
      this._buildRose();

      this.sparks = [];
      this.smoke = [];
      this.burstDone = false;
    }

    reset() {
      this.sparks = [];
      this.smoke = [];
      this.burstDone = false;
      this.rng = createRng(2026);
    }

    _buildEnvelope() {
      const ew = this.ec1 - this.ec0;
      const eh = this.er1 - this.er0;
      const cx = 0.5 * (this.ec0 + this.ec1);
      const cy = 0.5 * (this.er0 + this.er1);
      const rng = createRng(77);

      for (let r = this.er0; r <= this.er1; r++) {
        for (let c = this.ec0; c <= this.ec1; c++) {
          const u = (c - this.ec0) / Math.max(1, ew);
          const v = (r - this.er0) / Math.max(1, eh);

          let isSeal = false;
          let ch = ' ';
          let col = [0, 0, 0];

          if (r === this.er0 || r === this.er1) {
            ch = '/';
            const stripeIdx = Math.floor(c / 2) % 3;
            col = stripeIdx === 0 ? [232, 68, 62] : stripeIdx === 1 ? [238, 242, 250] : [74, 138, 255];
          } else if (c === this.ec0 || c === this.ec1) {
            ch = r % 2 === 0 ? '/' : '\\';
            col = [224, 198, 166];
          } else {
            const vFlapY = 0.52 * (1.0 - Math.abs(2.0 * u - 1.0));
            const bFoldY = 1.0 - 0.44 * (1.0 - Math.abs(2.0 * u - 1.0));
            const sx = (u - 0.5) * 9.5;
            const sy = (v - 0.5) * 6.5;
            const sd = Math.hypot(sx, sy + 0.25 * Math.sqrt(Math.abs(sx) + 0.01) - 0.15);

            if (sd < 1.05) {
              isSeal = true;
              ch = sd < 0.62 ? '@' : '#';
              col = sd < 0.68 ? [242, 92, 196] : [196, 72, 174];
            } else if (Math.abs(v - vFlapY) < 0.048 && v <= 0.54) {
              ch = ' ';
            } else if (v > 0.6 && Math.abs(v - bFoldY) < 0.042) {
              ch = u < 0.5 ? '/' : '\\';
              col = [128, 102, 78];
            } else if (v < vFlapY) {
              ch = rng.choice('@#%80&=');
              const shade = 0.88 + 0.12 * (1.0 - v);
              col = scaleRgb([238, 208, 172], shade);
            } else if (v > 0.66) {
              if ((c + r) % 3 === 0) {
                ch = rng.choice('\\/%#=');
                col = [182, 146, 112];
              } else {
                ch = rng.choice(':-.');
                col = [118, 92, 70];
              }
            } else {
              ch = rng.choice('#%&80=$');
              const shade = 0.8 + 0.2 * (1.0 - Math.abs(u - 0.5));
              col = scaleRgb([218, 184, 148], shade);
            }
          }

          if (ch === ' ') continue;
          const appearT = rng.uniform(0.0, 1.0);
          const distCenter = Math.hypot((c - cx) / 19.0, (r - cy) / 9.0);
          const distBottom = (this.er1 - r) / eh;
          const noise =
            0.12 * Math.sin(c * 0.42 + r * 0.35) +
            0.08 * Math.cos(c * 0.71 - r * 0.58) +
            rng.uniform(-0.06, 0.06);
          const burnDelay = clamp(Math.min(distCenter * 0.7, distBottom * 0.88 + 0.1) + noise, 0.0, 1.15);
          this.envCells.push([c, r, idxOf(ch), col, appearT, burnDelay, isSeal]);
        }
      }
    }

    _buildRose() {
      const cx = this.cx;
      const cy = this.cy - 2.8;
      const rng = createRng(999);

      for (let r = this.r0 + 1; r < this.r1 - 1; r++) {
        for (let c = this.c0 + 2; c < this.c1 - 2; c++) {
          const dx = (c - cx) / 11.4;
          const dy = (r - cy) / 6.6;

          const cupX = dx / (0.86 + 0.26 * clamp(1.0 - (dy + 0.35) * 0.55));
          const rad = Math.hypot(cupX, dy * 1.02);
          const ang = Math.atan2(dy, cupX);

          const lobe = 0.11 * Math.sin(ang * 5.0 + 0.35) + 0.07 * Math.cos(ang * 3.0 - 0.7);
          const inBloom = rad < 1.0 + lobe && dy > -1.04 && dy < 0.92;

          if (inBloom) {
            const spiral = Math.sin(rad * 11.2 - ang * 2.2);
            const petalEdge = 0.5 + 0.5 * spiral;
            const domeLight = clamp(1.0 - 0.42 * Math.hypot(cupX + 0.18, dy + 0.28));
            const lum = clamp(0.32 + 0.5 * petalEdge + 0.28 * domeLight);

            let ch, col;
            if (petalEdge < 0.17 && rad < 0.82) {
              ch = rng.random() < 0.5 ? ':' : '.';
              col = [122, 20, 26];
            } else if (lum > 0.78) {
              ch = (c + r) % 2 === 0 ? '@' : '8';
              col = [255, 88, 76];
            } else if (lum > 0.6) {
              ch = (c + r) % 2 === 0 ? '#' : '%';
              col = [242, 46, 52];
            } else if (lum > 0.42) {
              ch = r % 2 === 0 ? '&' : '=';
              col = [198, 28, 38];
            } else {
              ch = r % 2 === 0 ? '+' : '-';
              col = [142, 20, 28];
            }

            const revealOrder = rad * 0.58 + rng.uniform(0.0, 0.24);
            this.roseCells.push([c, r, idxOf(ch), col, revealOrder]);
            continue;
          }

          const calyxDy = r - (cy + 6.1);
          const calyxDx = c - cx;
          if (calyxDy >= -0.8 && calyxDy <= 2.3) {
            const sepW = 6.2 - calyxDy * 1.5;
            if (Math.abs(calyxDx) <= sepW) {
              const ch = Math.abs(calyxDx) > sepW * 0.48 ? '%' : '=';
              const col = calyxDy < 0.7 ? [72, 242, 168] : [42, 198, 132];
              this.roseCells.push([c, r, idxOf(ch), col, 0.45 + rng.uniform(0, 0.2)]);
              continue;
            }
          }

          const stemTop = cy + 6.8;
          const stemBot = this.r1 - 3.0;
          if (r >= stemTop && r <= stemBot) {
            const stemX = cx + 0.75 * Math.sin((r - stemTop) * 0.28);
            if (Math.abs(c - stemX) < 0.7) {
              const ch = '|';
              const col = r % 2 === 0 ? [84, 242, 174] : [48, 196, 134];
              this.roseCells.push([c, r, idxOf(ch), col, 0.52 + (r - stemTop) * 0.03]);
              continue;
            }
            const stepR = Math.trunc(r - stemTop);
            if (
              (stepR === 4 || stepR === 8) &&
              Math.abs(c - (stemX + (stepR === 4 ? 1.2 : -1.2))) < 0.7
            ) {
              const ch = stepR === 4 ? '>' : '<';
              this.roseCells.push([c, r, idxOf(ch), [98, 248, 182], 0.62]);
              continue;
            }
          }

          const leaves = [
            [cx - 1.5, cy + 7.4, -1.0, 10.2, 2.4, -0.18],
            [cx + 1.5, cy + 7.8, 1.0, 10.2, 2.4, -0.15],
            [cx - 1.2, cy + 11.4, -1.0, 8.2, 2.1, 0.2],
            [cx + 1.2, cy + 11.8, 1.0, 8.2, 2.1, 0.18],
          ];
          let hitLeaf = false;
          for (const [lx0, ly0, ldir, llen, lwid, ltilt] of leaves) {
            const vx = (c - lx0) * ldir;
            const vy = r - ly0 - vx * ltilt;
            if (vx >= 0.5 && vx <= llen) {
              const tl = vx / llen;
              const profile = Math.sin(tl * Math.PI) * lwid;
              if (Math.abs(vy) <= profile) {
                const vein = Math.abs(vy) < 0.45;
                let ch = vein ? '=' : ldir < 0 ? '/' : '\\';
                if (tl > 0.65) ch = (c + r) % 2 === 0 ? '%' : '+';
                const col = vein
                  ? [102, 250, 188]
                  : lerpRgb([34, 168, 122], [76, 236, 182], tl);
                this.roseCells.push([c, r, idxOf(ch), col, 0.48 + tl * 0.34]);
                hitLeaf = true;
                break;
              }
            }
          }
          if (hitLeaf) continue;

          const hDist = Math.hypot((c - cx) / 25.0, (r - (cy + 0.5)) / 13.5);
          if (hDist > 0.25 && hDist < 1.15) {
            const ray = Math.sin(r * 2.15 + c * 0.08) * Math.cos(r * 0.65);
            const horizBoost = clamp(1.0 - Math.abs(r - (cy - 0.5)) / 10.5);
            if (ray > 0.18 && rng.random() < 0.48 + 0.35 * horizBoost) {
              const ch = ray > 0.58 && horizBoost > 0.42 ? '=' : ray > 0.36 ? '-' : ':';
              const intensity = clamp((1.15 - hDist) * 1.45) * (0.65 + 0.45 * horizBoost);
              const col = scaleRgb([78, 168, 255], clamp(intensity * (0.85 + 0.45 * ray), 0.0, 1.25));
              this.haloCells.push([c, r, idxOf(ch), col, rng.uniform(0.0, 6.28)]);
            }
          }
        }
      }
    }

    render(gridCh, gridCol, t, dt) {
      const T_BURN = 0.82;
      const T_FIRE_END = 2.08;
      const T_ROSE_START = 1.65;
      const T_ROSE_FULL = 2.3;
      const rng = this.rng;
      const S = 0.55;

      const frontPts = [];
      if (t < T_FIRE_END + 0.25) {
        const dissolve = clamp(t / 0.34);
        const burnElapsed = Math.max(0.0, t - T_BURN);

        for (const [c, r, chI, col, appearT, burnDelay, isSeal] of this.envCells) {
          if (appearT > dissolve) continue;
          const idx = r * COLS + c;

          if (t < T_BURN) {
            if (isSeal && t > 0.62) {
              const glowT = clamp((t - 0.62) / (T_BURN - 0.62));
              gridCh[idx] = glowT > 0.5 ? idxOf('@') : chI;
              setGridCol(gridCol, idx, lerpRgb(col, [118, 134, 255], glowT));
            } else {
              gridCh[idx] = chI;
              setGridCol(gridCol, idx, col);
            }
          } else {
            const bt = burnElapsed - burnDelay * 0.76;
            if (bt < -0.08) {
              gridCh[idx] = chI;
              setGridCol(gridCol, idx, col);
            } else if (bt < 0.0) {
              const u = (bt + 0.08) / 0.08;
              gridCh[idx] = chI;
              setGridCol(gridCol, idx, lerpRgb(col, [180, 42, 14], u));
            } else if (bt < 0.42) {
              frontPts.push([c * CW + CW * 0.5, r * CH + CH * 0.5]);
              const temp = clamp(1.0 - Math.abs(bt - 0.14) / 0.3);
              const fCh = temp > 0.48 ? rng.choice('()*+%@~') : rng.choice('+=:-.');
              gridCh[idx] = idxOf(fCh);
              setGridCol(gridCol, idx, FIRE_LUT[(temp * 63) | 0]);
            } else if (bt < 0.68) {
              const u = 1.0 - (bt - 0.42) / 0.26;
              if (rng.random() < u * 0.72) {
                gridCh[idx] = idxOf(rng.choice(':.-+'));
                setGridCol(gridCol, idx, FIRE_LUT[(u * 28) | 0]);
              }
            }
          }
        }

        if (t > 0.88 && t < 2.15) {
          const domeEnv = Math.sin(clamp((t - 0.88) / 1.27) * Math.PI);
          if (t < 1.95) {
            for (let c = this.ec0; c <= this.ec1; c++) {
              const flick = 0.65 + 0.35 * Math.sin(c * 0.7 + t * 18.0);
              const idx = this.er1 * COLS + c;
              gridCh[idx] = idxOf(rng.choice('()=%*'));
              setGridCol(gridCol, idx, FIRE_LUT[(clamp(0.45 + 0.45 * flick * domeEnv) * 63) | 0]);
            }
          }

          const flameRTop = Math.trunc(this.er0 - 6 * domeEnv);
          for (let r = Math.max(this.r0 + 1, flameRTop); r < this.er1; r++) {
            const vy = (this.er1 - r) / Math.max(1.0, this.er1 - flameRTop);
            const halfSpan = Math.trunc(23 * (1.0 - 0.36 * vy ** 1.5));
            const cStart = Math.trunc(this.cx - halfSpan);
            const cEnd = Math.trunc(this.cx + halfSpan);
            for (let c = cStart; c <= cEnd; c++) {
              if (!(c > this.c0 && c < this.c1 && r > this.r0 && r < this.r1)) continue;
              const idx = r * COLS + c;
              if (gridCh[idx] !== 0) continue;
              const nval =
                (Math.sin(c * 0.36 + t * 12.0 + r * 0.28) +
                  Math.cos(c * 0.22 - t * 9.0 + r * 0.48) +
                  0.45 * Math.sin(c * 0.62 - t * 15.0)) *
                0.45;
              const thresh = -0.1 + 0.44 * vy - 0.38 * domeEnv;
              if (nval > thresh) {
                const temp = clamp((nval - thresh) * 1.35 * domeEnv * (1.18 - 0.38 * vy));
                if (temp > 0.16) {
                  const fCh = nval > 0.42 ? '(' : nval > 0.22 ? ')' : rng.choice('*+=~:');
                  gridCh[idx] = idxOf(fCh);
                  setGridCol(gridCol, idx, FIRE_LUT[(clamp(temp * 1.15) * 63) | 0]);
                }
              }
            }
          }
        }
      }

      if (t >= T_BURN && !this.burstDone) {
        this.burstDone = true;
        for (let i = 0; i < 150; i++) {
          const a = rng.uniform(-170, -10) * D2R;
          const sp = rng.uniform(100, 560) * S;
          this.sparks.push([
            this.igx,
            this.igy,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.0,
            rng.uniform(0.55, 1.45),
            -rng.uniform(25, 130) * S,
          ]);
        }
      }

      if (frontPts.length && t < T_FIRE_END) {
        const nSp = Math.trunc(380 * dt * Math.min(1.0, frontPts.length / 50.0) + rng.random());
        for (let i = 0; i < nSp; i++) {
          const [x, y] = frontPts[rng.randrange(frontPts.length)];
          const a = rng.uniform(-125, -55) * D2R;
          const sp = rng.uniform(60, 340) * S;
          this.sparks.push([
            x,
            y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            0.0,
            rng.uniform(0.6, 1.5),
            -rng.uniform(25, 130) * S,
          ]);
        }
        if (rng.random() < 26 * dt) {
          const [x, y] = frontPts[rng.randrange(frontPts.length)];
          this.smoke.push([
            x,
            y - 8.0,
            rng.uniform(-10, 10) * S,
            -rng.uniform(35, 70) * S,
            0.0,
            rng.uniform(1.0, 1.9),
            rng.uniform(0.0, 6.28),
          ]);
        }
      }

      if (t > T_ROSE_START + 0.15) {
        const nEmbers = Math.trunc(36 * dt + rng.random());
        for (let i = 0; i < nEmbers; i++) {
          const rxPx = this.cx * CW + rng.uniform(-190, 190);
          const ryPx = (this.cy + 3.0) * CH + rng.uniform(-140, 160);
          this.sparks.push([
            rxPx,
            ryPx,
            rng.uniform(-14, 14) * S,
            -rng.uniform(20, 56) * S,
            0.0,
            rng.uniform(1.0, 2.0),
            -8.0 * S,
          ]);
        }
      }

      if (this.sparks.length > 1600) {
        this.sparks.splice(0, this.sparks.length - 1600);
      }

      if (t >= T_ROSE_START) {
        const roseP = clamp((t - T_ROSE_START) / (T_ROSE_FULL - T_ROSE_START));
        const haloP = easeOutCubic(clamp((t - (T_ROSE_START + 0.22)) / 0.58));

        if (haloP > 0.01) {
          for (const [c, r, chI, col, ph] of this.haloCells) {
            const idx = r * COLS + c;
            if (gridCh[idx] === 0) {
              const shimmer = 0.72 + 0.28 * Math.sin(t * 4.5 + ph);
              gridCh[idx] = chI;
              setGridCol(gridCol, idx, scaleRgb(col, haloP * shimmer));
            }
          }
        }

        for (const [c, r, chI, col, revOrd] of this.roseCells) {
          const local = clamp((roseP * 1.25 - revOrd * 0.55) / 0.45);
          if (local > 0.02) {
            const a = easeOutCubic(local);
            const drawCol = local < 0.52 ? lerpRgb([255, 165, 58], col, local / 0.52) : col;
            const idx = r * COLS + c;
            gridCh[idx] = chI;
            setGridCol(gridCol, idx, scaleRgb(drawCol, a));
          }
        }
      }

      const aliveSmoke = [];
      for (const p of this.smoke) {
        p[4] += dt;
        if (p[4] >= p[5]) continue;
        p[0] += (p[2] + Math.sin(p[4] * 3.5 + p[6]) * 14.0) * dt;
        p[1] += p[3] * dt;
        aliveSmoke.push(p);
        const cc = Math.floor(p[0] / CW);
        const rr = Math.floor(p[1] / CH);
        if (cc > this.c0 && cc < this.c1 && rr > this.r0 && rr < this.r1) {
          const idx = rr * COLS + cc;
          if (gridCh[idx] === 0) {
            const fade = 1.0 - p[4] / p[5];
            const shade = (105 * fade) | 0;
            gridCh[idx] = idxOf(fade > 0.5 ? '~' : '.');
            setGridCol(gridCol, idx, [shade, shade, (shade * 1.1) | 0]);
          }
        }
      }
      this.smoke = aliveSmoke;

      const aliveSparks = [];
      for (const p of this.sparks) {
        p[4] += dt;
        if (p[4] >= p[5]) continue;
        p[3] += p[6] * dt;
        p[2] *= 1.0 - 0.85 * dt;
        p[0] += p[2] * dt;
        p[1] += p[3] * dt;
        aliveSparks.push(p);
        const cc = Math.floor(p[0] / CW);
        const rr = Math.floor(p[1] / CH);
        if (cc > this.c0 && cc < this.c1 && rr > this.r0 && rr < this.r1) {
          const lifeLeft = 1.0 - p[4] / p[5];
          const chS = lifeLeft > 0.55 ? '*' : lifeLeft > 0.28 ? '+' : '.';
          const idx = rr * COLS + cc;
          gridCh[idx] = idxOf(chS);
          setGridCol(gridCol, idx, FIRE_LUT[(clamp(0.35 + lifeLeft * 0.65) * 63) | 0]);
        }
      }
      this.sparks = aliveSparks;
    }
  }

  // =========================================================================
  // BOX 3 SCENE: HEART LOCKET (SILVER PENDANT -> RED HEART + GOLDEN INFINITY)
  // =========================================================================
  const INFINITY_ART = [
    '  0000     0000  ',
    ' 00  00   00  00 ',
    '00    00 00    00',
    '00     000     00',
    '00    00 00    00',
    ' 00  00   00  00 ',
    '  0000     0000  ',
  ];

  class HeartLocketScene {
    constructor() {
      this.rng = createRng(3030);
      this.c0 = INNER_C0;
      this.c1 = INNER_C1;
      this.r0 = INNER_R0;
      this.r1 = INNER_R1;

      this.closedCx = Math.round(0.5 * (this.c0 + this.c1));
      this.cy = this.r0 + 21;
      this.rx = 12.2;
      this.ry = 8.4;

      this.chainCells = [];
      this.frontLidPts = [];
      this.innerLeftPts = [];
      this.rightChamberPts = [];

      this._buildLocketGeometry();
      this.sparks = [];
    }

    reset() {
      this.sparks = [];
      this.rng = createRng(3030);
    }

    _buildLocketGeometry() {
      const bailR = Math.round(this.cy - this.ry * 0.88);
      for (let r = this.r0 + 1; r <= bailR; r++) {
        const tUp = (bailR - r) / Math.max(1.0, bailR - (this.r0 + 1));
        const spread = 0.8 + tUp * 10.8;
        for (const sgn of [-1.0, 1.0]) {
          const dc = sgn * spread;
          const col = r % 2 === 0 ? [238, 244, 255] : [196, 210, 232];
          this.chainCells.push([dc, r, idxOf(r % 2 === 0 ? '0' : 'o'), col]);
          this.chainCells.push([dc + sgn * 0.9, r, idxOf(r % 2 === 0 ? 'o' : '0'), scaleRgb(col, 0.85)]);
        }
      }
      this.chainCells.push([-0.5, bailR + 1, idxOf('0'), [248, 252, 255]]);
      this.chainCells.push([0.5, bailR + 1, idxOf('0'), [248, 252, 255]]);

      const infH = INFINITY_ART.length;
      const infW = INFINITY_ART[0].length;

      for (let dr = -8; dr <= 8; dr++) {
        const ir = dr + 8;
        for (let dc = -12; dc <= 12; dc++) {
          const ic = dc + 12;
          const x = dc / this.rx;
          const y = dr / this.ry;
          const d = heartSdfAt(x, y);
          if (d > 0.03) continue;

          const dm = heartSdfAt(x * 2.25, (y - 0.05) * 2.25);
          const drRed = heartSdfAt(x * 1.48, (y - 0.04) * 1.52);

          // A) Closed Front Lid
          let fCh, fCol;
          if (d > -0.125) {
            fCh = (ic + ir) % 2 === 0 ? '0' : '%';
            fCol = y < 0.25 ? [242, 248, 255] : [206, 220, 240];
          } else if (dm <= 0.03) {
            if (dm > -0.2) {
              fCh = '0';
              fCol = [252, 255, 255];
            } else {
              fCh = ir % 2 === 0 ? '%' : '=';
              fCol = [205, 220, 242];
            }
          } else if (dr === -5 && Math.abs(dc) <= 2) {
            fCh = '0';
            fCol = [242, 248, 255];
          } else if (ir % 2 === 0) {
            fCh = Math.abs(x) > 0.5 ? '-' : ':';
            fCol = [128, 144, 170];
          } else {
            fCh = Math.abs(x) > 0.55 ? ':' : '.';
            fCol = [84, 98, 122];
          }
          this.frontLidPts.push([x, y, idxOf(fCh), fCol]);

          // B) Inner Left Lid
          let lCh = ' ';
          let lCol = [0, 0, 0];
          if (d > -0.125) {
            if (y < -0.15) lCh = ')_('[ic % 3];
            else if (y > 0.35) lCh = x < 0 ? '\\' : '/';
            else lCh = ir % 2 === 0 ? '0' : '#';
            lCol = [236, 244, 255];
          } else if (drRed <= 0.03) {
            lCh = ir % 2 === 0 ? '%' : '@';
            const glow = clamp(1.0 - 0.32 * Math.hypot(x, y));
            lCol = lerpRgb([212, 34, 34], [255, 74, 58], glow);
          } else if (dr <= -5) {
            lCh = ')_('[ic % 3];
            lCol = [176, 188, 208];
          }
          if (lCh !== ' ') this.innerLeftPts.push([x, y, idxOf(lCh), lCol]);

          // C) Stationary Right Chamber (Infinity)
          const infR = dr + 4;
          const infC = dc + 8;
          const inInfCore =
            infR >= 0 && infR < infH && infC >= 0 && infC < infW && INFINITY_ART[infR][infC] === '0';
          let inInfHalo = false;
          if (!inInfCore && dr >= -5 && dr <= 3 && dc >= -9 && dc <= 9) {
            for (const [orr, occ] of [
              [-1, 0],
              [1, 0],
              [0, -1],
              [0, 1],
            ]) {
              const rr2 = infR + orr;
              const cc2 = infC + occ;
              if (rr2 >= 0 && rr2 < infH && cc2 >= 0 && cc2 < infW && INFINITY_ART[rr2][cc2] === '0') {
                inInfHalo = true;
                break;
              }
            }
          }

          let rCh = ' ';
          let rCol = [0, 0, 0];
          if (d > -0.125) {
            if (y < -0.15) rCh = ')_('[ic % 3];
            else if (y > 0.35) rCh = x < 0 ? '\\' : '/';
            else rCh = ir % 2 === 0 ? '0' : '#';
            rCol = [236, 244, 255];
          } else if (inInfCore) {
            rCh = '0';
            const shine = 1.0 - (0.18 * Math.abs(dr + 1.0)) / 3.5;
            rCol = lerpRgb([242, 182, 46], [255, 238, 122], shine);
          } else if (inInfHalo) {
            rCh = ':';
            rCol = [165, 118, 28];
          } else if (dr <= -5 || dr >= 4) {
            rCh = ')_('[ic % 3];
            rCol = [176, 188, 208];
          }
          if (rCh !== ' ') this.rightChamberPts.push([x, y, idxOf(rCh), rCol]);
        }
      }
    }

    render(gridCh, gridCol, t, dt) {
      const T_FORGE_END = 1.15;
      const T_OPEN_START = 1.65;
      const T_OPEN_END = 2.22;
      const rng = this.rng;

      const openP = easeInOutCubic(clamp((t - T_OPEN_START) / (T_OPEN_END - T_OPEN_START)));
      const curCx = lerp(this.closedCx, this.closedCx + 12.2, openP);
      const hingeX = curCx - this.rx * 1.01;

      const forgeP = clamp(t / T_FORGE_END);
      const yBot = this.cy + this.ry + 1.0;
      const yTop = this.r0 + 0.5;
      const scanR = lerp(yBot, yTop, forgeP);

      if (t < T_FORGE_END + 0.08) {
        if (scanR > this.cy - this.ry) {
          const nyW = clamp((scanR - this.cy) / this.ry, -0.92, 0.92);
          const spans = heartSpansAtY(nyW);
          const count = Math.trunc(260 * dt + 4);
          for (const [sx0, sx1] of spans) {
            for (let i = 0; i < count; i++) {
              const sc = curCx + rng.uniform(sx0, sx1) * this.rx;
              this.sparks.push([
                sc * CW,
                scanR * CH,
                rng.uniform(-38, 38),
                -rng.uniform(35, 130),
                0.0,
                rng.uniform(0.28, 0.65),
              ]);
            }
          }
        } else {
          const bailR = this.cy - this.ry * 0.88;
          const tUp = clamp((bailR - scanR) / Math.max(1.0, bailR - (this.r0 + 1)));
          const spread = 0.8 + tUp * 10.8;
          const count = Math.trunc(75 * dt + 2);
          for (const sgn of [-1.0, 1.0]) {
            for (let i = 0; i < count; i++) {
              const sc = curCx + sgn * (spread + rng.uniform(-1.8, 1.8));
              this.sparks.push([
                sc * CW,
                scanR * CH,
                rng.uniform(-28, 28),
                -rng.uniform(28, 95),
                0.0,
                rng.uniform(0.25, 0.56),
              ]);
            }
          }
        }
      }

      const forgeShade = (rVal, baseCol) => {
        if (t >= T_FORGE_END + 0.25) return baseCol;
        if (rVal < scanR - 0.5) return null;
        const distBelow = rVal - scanR;
        if (distBelow < 4.5) {
          const cool = clamp(distBelow / 4.5);
          const hotCol = FIRE_LUT[(clamp(0.45 + (1.0 - cool) * 0.52) * 63) | 0];
          return lerpRgb(hotCol, baseCol, easeOutCubic(cool));
        }
        return baseCol;
      };

      for (const [dc, r, chI, col] of this.chainCells) {
        const cc = Math.round(curCx + dc);
        if (cc > this.c0 && cc < this.c1 && r > this.r0 && r < this.r1) {
          const fcol = forgeShade(r, col);
          if (fcol !== null) {
            const glint = 0.9 + 0.16 * Math.sin(t * 5.0 - r * 0.5);
            const idx = r * COLS + cc;
            gridCh[idx] = chI;
            setGridCol(gridCol, idx, scaleRgb(fcol, glint));
          }
        }
      }

      const lidAngle = openP * Math.PI;
      const ca = Math.cos(lidAngle);

      if (openP > 0.01) {
        for (const [x, y, chI, col] of this.rightChamberPts) {
          const cc = Math.floor(curCx + x * this.rx + 0.5);
          const rr = Math.floor(this.cy + y * this.ry + 0.5);
          if (cc > this.c0 && cc < this.c1 && rr > this.r0 && rr < this.r1) {
            const shimmer = col[0] > col[2] + 40 ? 1.0 + 0.1 * Math.sin(t * 5.5 + x * 3.0) : 1.0;
            const idx = rr * COLS + cc;
            gridCh[idx] = chI;
            setGridCol(gridCol, idx, scaleRgb(col, shimmer));
          }
        }
      }

      const showingInner = lidAngle > Math.PI * 0.5;
      const pts = showingInner ? this.innerLeftPts : this.frontLidPts;
      const light = 0.35 + 0.65 * Math.abs(ca);

      for (const [x, y, chI, col] of pts) {
        const u = (x + 1.01) * this.rx;
        const cc = Math.floor(hingeX + u * ca + 0.5);
        const rr = Math.floor(this.cy + y * this.ry + 0.5);
        if (cc > this.c0 && cc < this.c1 && rr > this.r0 && rr < this.r1) {
          let drawCol;
          if (!showingInner) {
            let fcol = forgeShade(rr, col);
            if (fcol === null) continue;
            if (t >= T_FORGE_END && t <= T_OPEN_START) {
              const sweep = (t - T_FORGE_END) / (T_OPEN_START - T_FORGE_END);
              const band = Math.abs(x + y * 0.6 - lerp(-1.6, 1.6, sweep));
              if (band < 0.28) {
                fcol = lerpRgb(fcol, [255, 255, 255], (1.0 - band / 0.28) * 0.65);
              }
            }
            drawCol = scaleRgb(fcol, light);
          } else {
            const pulse = col[0] > 180 && col[1] < 100 ? 1.0 + 0.12 * Math.sin(t * 6.0) : 1.0;
            drawCol = scaleRgb(col, light * pulse);
          }
          const idx = rr * COLS + cc;
          gridCh[idx] = chI;
          setGridCol(gridCol, idx, drawCol);
        }
      }

      if (openP > 0.65) {
        const hc = Math.round(hingeX);
        for (const dr of [-1, 0, 1]) {
          const rr = Math.round(this.cy + dr);
          if (hc > this.c0 && hc < this.c1 && rr > this.r0 && rr < this.r1) {
            const idx = rr * COLS + hc;
            gridCh[idx] = idxOf('0');
            setGridCol(gridCol, idx, [242, 248, 255]);
          }
        }
      }

      const alive = [];
      for (const p of this.sparks) {
        p[4] += dt;
        if (p[4] >= p[5]) continue;
        p[0] += p[2] * dt;
        p[1] += p[3] * dt;
        p[3] *= 1.0 - 1.4 * dt;
        alive.push(p);
        const cc = Math.floor(p[0] / CW);
        const rr = Math.floor(p[1] / CH);
        if (cc > this.c0 && cc < this.c1 && rr > this.r0 && rr < this.r1) {
          const lifeLeft = 1.0 - p[4] / p[5];
          const chS = lifeLeft > 0.58 ? '*' : lifeLeft > 0.28 ? '+' : '.';
          const idx = rr * COLS + cc;
          gridCh[idx] = idxOf(chS);
          setGridCol(gridCol, idx, FIRE_LUT[(clamp(0.28 + lifeLeft * 0.72) * 63) | 0]);
        }
      }
      this.sparks = alive;
    }
  }

  // =========================================================================
  // GRID BUFFER HELPERS
  // =========================================================================
  function setGridCol(gridCol, idx, col) {
    const o = idx * 3;
    gridCol[o] = col[0];
    gridCol[o + 1] = col[1];
    gridCol[o + 2] = col[2];
  }

  // =========================================================================
  // TIMELINE & MAIN ENGINE
  // =========================================================================
  const TIMELINE = [
    ['closed_hold', 0.65],
    ['doors_open', 0.95],
    ['open_hold_1', 0.45],
    ['d1_detach', 0.62],
    ['d1_frame_open', 0.34],
    ['d1_play', 2.45],
    ['d1_frame_close', 0.3],
    ['d1_attach', 0.62],
    ['open_hold_2', 0.4],
    ['d2_detach', 0.62],
    ['d2_frame_open', 0.34],
    ['d2_play', 3.6],
    ['d2_frame_close', 0.3],
    ['d2_attach', 0.62],
    ['open_hold_3', 0.4],
    ['d3_detach', 0.62],
    ['d3_frame_open', 0.34],
    ['d3_play', 3.4],
    ['d3_frame_close', 0.3],
    ['d3_attach', 0.62],
    ['open_hold_end', 0.42],
    ['doors_close', 0.95],
    ['closed_end', 0.65],
  ];

  const DOOR_OPEN_MAX_DEG = 115.0;

  const atlas = buildGlyphAtlas();
  const gridCh = new Uint8Array(ROWS * COLS);
  const gridCol = new Uint8Array(ROWS * COLS * 3);
  const imgData = ctx.createImageData(W, H);
  const fb = imgData.data;

  const heartModel = new HeartCalendarModel();
  const day1Scene = new MultilingualHeartScene();
  const day2Scene = new BurningEnvelopeRoseScene();
  const day3Scene = new HeartLocketScene();

  const stars = [];
  const srng = createRng(1234);
  for (let i = 0; i < 36; i++) {
    const sc = srng.randint(1, COLS - 2);
    const sr = srng.randint(1, ROWS - 2);
    if (Math.abs(sc - 50) < 20 && Math.abs(sr - 25) < 12) continue;
    const ch = srng.random() < 0.72 ? '.' : '+';
    stars.push([sc, sr, srng.uniform(0.0, 6.28), srng.uniform(1.6, 3.8), idxOf(ch)]);
  }

  let phaseIdx = 0;
  let phaseT = 0.0;
  let totalT = 0.0;
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frameScale = 0.0;
  let showDay1 = false;
  let day1Progress = 0.0;

  function drawStars() {
    for (const [sc, sr, ph, freq, chI] of stars) {
      const b = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(totalT * freq + ph));
      const v = (242 * b) | 0;
      const idx = sr * COLS + sc;
      gridCh[idx] = chI;
      setGridCol(gridCol, idx, [v, v, Math.min(255, (v * 1.05) | 0)]);
    }
  }

  function flushGrid() {
    // Clear RGB to black, keep alpha = 255
    for (let i = 0; i < fb.length; i += 4) {
      fb[i] = 0;
      fb[i + 1] = 0;
      fb[i + 2] = 0;
      fb[i + 3] = 255;
    }

    for (let r = 0; r < ROWS; r++) {
      const rowBaseY = r * CH;
      for (let c = 0; c < COLS; c++) {
        const gIdx = r * COLS + c;
        const chI = gridCh[gIdx];
        if (chI === 0) continue;

        const glyph = atlas[chI];
        const cr = gridCol[gIdx * 3];
        const cg = gridCol[gIdx * 3 + 1];
        const cb = gridCol[gIdx * 3 + 2];
        const colBaseX = c * CW;

        for (let gy = 0; gy < CH; gy++) {
          const py = rowBaseY + gy;
          const rowOffset = py * W + colBaseX;
          const gRow = gy * CW;
          for (let gx = 0; gx < CW; gx++) {
            const a = glyph[gRow + gx];
            if (a === 0) continue;
            const p = (rowOffset + gx) * 4;
            fb[p] = (a * cr) >> 8;
            fb[p + 1] = (a * cg) >> 8;
            fb[p + 2] = (a * cb) >> 8;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    if (showDay1) {
      day1Scene.draw(day1Progress, totalT);
    }

    if (frameScale > 0.01) {
      const sz = Math.max(14.0, FRAME_SIZE * frameScale);
      const x0 = FRAME_CX - sz * 0.5;
      const y1 = FRAME_BOTTOM;
      const y0 = FRAME_BOTTOM - sz;
      const inset = Math.max(3.0, 6.0 * frameScale);

      ctx.save();
      ctx.strokeStyle = '#2C6EFF';
      ctx.lineWidth = 3;
      ctx.strokeRect(x0, y0, sz, sz);
      ctx.strokeStyle = '#DCE8FF';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + inset, y0 + inset, sz - inset * 2, sz - inset * 2);
      ctx.restore();
    }
  }

  function renderCurrentState(dt) {
    const [phaseName, phaseDur] = TIMELINE[phaseIdx];
    const p = clamp(phaseT / Math.max(1e-6, phaseDur));

    gridCh.fill(0);
    frameScale = 0.0;
    showDay1 = false;

    if (phaseName === 'closed_hold' || phaseName === 'closed_end') {
      drawStars();
      heartModel.renderBox(gridCh, gridCol, 0.0);
    } else if (phaseName === 'doors_open') {
      drawStars();
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG * easeInOutCubic(p));
    } else if (phaseName === 'doors_close') {
      drawStars();
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG * (1.0 - easeInOutCubic(p)));
    } else if (phaseName.startsWith('open_hold')) {
      drawStars();
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG);
    } else if (phaseName.endsWith('_detach')) {
      const cid = Number(phaseName[1]);
      drawStars();
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 48.0 * easeInOutCubic(p), cid, p);
    } else if (phaseName.endsWith('_frame_open')) {
      const cid = Number(phaseName[1]);
      frameScale = easeOutCubic(p);
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 60.0, cid, 1.0);
    } else if (phaseName.endsWith('_frame_close')) {
      const cid = Number(phaseName[1]);
      frameScale = 1.0 - easeInCubic(p);
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 60.0, cid, 1.0);
    } else if (phaseName.endsWith('_attach')) {
      const cid = Number(phaseName[1]);
      drawStars();
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 48.0 * (1.0 - easeInOutCubic(p)), cid, 1.0 - p);
    } else if (phaseName === 'd1_play') {
      frameScale = 1.0;
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 60.0, 1, 1.0);
      showDay1 = true;
      day1Progress = p;
    } else if (phaseName === 'd2_play') {
      frameScale = 1.0;
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 60.0, 2, 1.0);
      day2Scene.render(gridCh, gridCol, phaseT, dt);
    } else if (phaseName === 'd3_play') {
      frameScale = 1.0;
      heartModel.renderBox(gridCh, gridCol, DOOR_OPEN_MAX_DEG, 60.0, 3, 1.0);
      day3Scene.render(gridCh, gridCol, phaseT, dt);
    }

    flushGrid();
  }

  function advance(dt) {
    totalT += dt;
    phaseT += dt;
    const [, phaseDur] = TIMELINE[phaseIdx];
    if (phaseT >= phaseDur) {
      phaseT -= phaseDur;
      phaseIdx += 1;
      if (phaseIdx >= TIMELINE.length) phaseIdx = 1; // seamless loop back to doors_open
      const nextName = TIMELINE[phaseIdx][0];
      if (nextName === 'd2_play') day2Scene.reset();
      else if (nextName === 'd3_play') day3Scene.reset();
    }
  }

  function jumpToPhase(phaseName) {
    const idx = TIMELINE.findIndex(([name]) => name === phaseName);
    if (idx < 0) return;
    day2Scene.reset();
    day3Scene.reset();
    phaseIdx = idx;
    phaseT = 0.0;
    if (paused) renderCurrentState(0.016);
  }

  function restart() {
    day2Scene.reset();
    day3Scene.reset();
    phaseIdx = 0;
    phaseT = 0.0;
    renderCurrentState(0.016);
  }

  // Controls
  const replayBtn = document.getElementById('replay');
  const motionBtn = document.getElementById('motion');

  function syncMotionBtn() {
    if (!motionBtn) return;
    motionBtn.setAttribute('aria-pressed', String(paused));
    motionBtn.textContent = paused ? '♡ Devam et' : '♡ Durdur';
  }
  syncMotionBtn();

  if (replayBtn) replayBtn.addEventListener('click', restart);
  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      paused = !paused;
      syncMotionBtn();
    });
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const name = TIMELINE[phaseIdx][0];
    if (name === 'closed_hold' || name === 'closed_end') {
      jumpToPhase('doors_open');
      return;
    }
    if (name.startsWith('open_hold')) {
      const col = x / CW;
      const row = y / CH;
      if (col >= 18 && col <= 49 && row >= 9 && row <= 26) jumpToPhase('d1_detach');
      else if (col >= 50 && col <= 81 && row >= 9 && row <= 26) jumpToPhase('d2_detach');
      else if (col >= 26 && col <= 73 && row >= 27 && row <= 43) jumpToPhase('d3_detach');
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      paused = !paused;
      syncMotionBtn();
    } else if (e.key === 'r' || e.key === 'R') {
      restart();
    } else if (e.key === '1') {
      jumpToPhase('d1_detach');
    } else if (e.key === '2') {
      jumpToPhase('d2_detach');
    } else if (e.key === '3') {
      jumpToPhase('d3_detach');
    }
  });

  let lastTick = performance.now();
  renderCurrentState(0.016);

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTick) / 1000.0);
    lastTick = now;
    if (!paused) {
      renderCurrentState(dt);
      advance(dt);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
