// Procedural canvas textures — every pixel in this project is generated at runtime.
import * as THREE from 'three';
import { makeRng, fbm, clamp, lerp, hash2 } from '../core/utils.js';

export const FONT_COND = '"Barlow Condensed", "Arial Narrow", sans-serif';
export const FONT_DISP = '"Rajdhani", "Arial", sans-serif';
export const FONT_BODY = '"Inter Variable", "Inter", "Segoe UI", Arial, sans-serif';
export const FONT_MONO = '"JetBrains Mono", "Consolas", monospace';

function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function mkTex(c, { srgb = true, repeat = false, aniso = 8, mip = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = mip;
  t.needsUpdate = true;
  return t;
}
function hexToRgb(hex) { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(hex, amt) { const [r, g, b] = hexToRgb(hex); const f = (v) => Math.round(clamp(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt), 0, 255)); return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')'; }
function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
export function fontStr(size, { weight = 700, font = FONT_COND, italic = false } = {}) { return (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + font; }

// ---------------------------------------------------------------- containers
export const CONTAINER_BRANDS = [
  { name: 'PELAGIC', sub: 'LINE', color: '#1a4d7d', dark: '#0c2946', text: '#f4f8fb', accent: '#5fd0e0', code: 'PLGU 482 913 7', layout: 0 },
  { name: 'ORIENT', sub: 'STAR', color: '#c5581c', dark: '#73300e', text: '#fff7ea', accent: '#ffd27a', code: 'ORSU 731 204 5', layout: 1 },
  { name: 'NORDSEE', sub: 'LINIE', color: '#0e6c70', dark: '#073f42', text: '#f3fbfa', accent: '#f0c24b', code: 'NDSU 305 887 1', layout: 2 },
  { name: 'MERIDIAN', sub: 'CARGO', color: '#972a24', dark: '#581612', text: '#fff2ed', accent: '#f7b6a6', code: 'MRDU 918 442 0', layout: 0 },
  { name: 'HANSA', sub: 'EXPRESS', color: '#25593b', dark: '#12301f', text: '#f6f8ea', accent: '#e8c95a', code: 'HNSU 226 731 4', layout: 1 },
];

function ribStrip(ctx, x, y, w, h, base, dark, step = 16) {
  for (let px = x; px < x + w; px += step) {
    const ww = Math.min(step, x + w - px);
    ctx.fillStyle = base; ctx.fillRect(px, y, ww, h);
    const g = ctx.createLinearGradient(px, 0, px + ww, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.3, 'rgba(255,255,255,0.04)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.02)'); g.addColorStop(0.85, 'rgba(0,0,0,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g; ctx.fillRect(px, y, ww, h);
  }
  ctx.fillStyle = dark; ctx.fillRect(x, y, 2, h);
}

function drawSideTile(ctx, ox, oy, brand, seed) {
  const rng = makeRng(seed);
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, 512, 512); ctx.clip();
  ctx.translate(ox, oy);
  // steel frame
  ctx.fillStyle = brand.dark; ctx.fillRect(0, 0, 512, 512);
  ribStrip(ctx, 14, 16, 484, 480, brand.color, brand.dark, 16);
  // corrugation horizontal seams
  ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(14, 256, 484, 2);
  // top & bottom rails
  const rail = (y, h) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(brand.color, 0.18)); g.addColorStop(0.5, brand.color); g.addColorStop(1, shade(brand.color, -0.3)); ctx.fillStyle = g; ctx.fillRect(0, y, 512, h); };
  rail(0, 18); rail(494, 18); rail(0, 512);
  ctx.fillRect(0, 0, 14, 512); ctx.fillRect(498, 0, 14, 512);
  // corner castings
  ctx.fillStyle = '#1b1f24';
  for (const [cx, cy] of [[2, 2], [474, 2], [2, 474], [474, 474]]) { ctx.fillRect(cx, cy, 36, 36); ctx.fillStyle = '#0a0c0e'; ctx.fillRect(cx + 4, cy + 4, 28, 28); ctx.fillStyle = '#2b3138'; ctx.fillRect(cx + 12, cy + 12, 12, 8); ctx.fillStyle = '#1b1f24'; }
  // weathering: vertical rust streaks & grime
  for (let i = 0; i < 26; i++) {
    const x = 20 + rng() * 472, len = 30 + rng() * 220, w = 1 + rng() * 3.5;
    const g = ctx.createLinearGradient(0, 20, 0, 20 + len);
    const rust = rng() < 0.5 ? '120,62,28' : '30,26,24';
    g.addColorStop(0, 'rgba(' + rust + ',0.28)'); g.addColorStop(1, 'rgba(' + rust + ',0)');
    ctx.fillStyle = g; ctx.fillRect(x, rng() < 0.6 ? 20 : 512 - 20 - len, w, len);
  }
  // scuffs & scratches
  for (let i = 0; i < 30; i++) { ctx.strokeStyle = 'rgba(255,255,255,' + (0.03 + rng() * 0.07) + ')'; ctx.lineWidth = 1 + rng() * 1.5; ctx.beginPath(); const x = 20 + rng() * 470, y = 30 + rng() * 450; ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 60, y + (rng() - 0.5) * 20); ctx.stroke(); }
  ctx.fillStyle = 'rgba(30,24,18,0.20)'; ctx.fillRect(14, 430, 484, 66);

  // --- branding
  const text = brand.text;
  ctx.textBaseline = 'alphabetic';
  if (brand.layout === 0) {
    ctx.fillStyle = brand.accent; ctx.fillRect(40, 92, 10, 96);
    ctx.fillStyle = text; ctx.font = fontStr(128, { weight: 700 }); ctx.textAlign = 'left';
    ctx.fillText(brand.name, 64, 172);
    ctx.font = fontStr(44, { weight: 600 }); ctx.fillStyle = rgba(brand.text, 0.92);
    ctx.fillText(brand.sub, 330, 216);
    ctx.fillStyle = brand.accent; ctx.fillRect(66, 230, 150, 5);
  } else if (brand.layout === 1) {
    ctx.fillStyle = text; ctx.textAlign = 'center'; ctx.font = fontStr(140, { weight: 700 });
    ctx.fillText(brand.name, 256, 168);
    // italic swoosh
    ctx.strokeStyle = brand.accent; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(88, 196); ctx.quadraticCurveTo(256, 232, 424, 190); ctx.stroke();
    ctx.font = fontStr(46, { weight: 600 }); ctx.fillStyle = text; ctx.fillText('— ' + brand.sub + ' —', 256, 252);
  } else {
    ctx.fillStyle = brand.accent; ctx.beginPath(); ctx.moveTo(42, 100); ctx.lineTo(470, 100); ctx.lineTo(470, 134); ctx.lineTo(42, 134); ctx.closePath(); ctx.fill();
    ctx.fillStyle = brand.dark; ctx.font = fontStr(30, { weight: 700 }); ctx.textAlign = 'left'; ctx.fillText(brand.sub + '  ·  INTERMODAL', 58, 126);
    ctx.fillStyle = text; ctx.font = fontStr(136, { weight: 700 }); ctx.textAlign = 'center'; ctx.fillText(brand.name, 256, 262);
  }
  // ID code & specs
  ctx.textAlign = 'left'; ctx.fillStyle = rgba(brand.text, 0.92); ctx.font = fontStr(30, { weight: 600, font: FONT_MONO });
  ctx.fillText(brand.code, 40, 330);
  ctx.font = fontStr(20, { weight: 500, font: FONT_MONO }); ctx.fillStyle = rgba(brand.text, 0.7);
  ctx.fillText('45G1   MAX GROSS 30,480 KG   TARE 3,750 KG', 40, 358);
  ctx.fillText('NET 27,730 KG   CU CAP 67.7 CBM', 40, 382);
  // white data panel
  ctx.fillStyle = 'rgba(240,240,232,0.90)'; ctx.fillRect(352, 356, 126, 66);
  ctx.fillStyle = '#1c2126'; ctx.font = fontStr(22, { weight: 700, font: FONT_MONO }); ctx.fillText('CSC', 362, 382);
  ctx.font = fontStr(15, { weight: 500, font: FONT_MONO }); ctx.fillText('SAFETY APPROVAL', 362, 400); ctx.fillText('CN 2004/45', 362, 416);
  // hazard / handling badges
  ctx.fillStyle = brand.accent; ctx.fillRect(40, 430, 92, 34); ctx.fillStyle = brand.dark; ctx.font = fontStr(22, { weight: 700 }); ctx.textAlign = 'center'; ctx.fillText('40 FT · HC', 86, 455);
  ctx.textAlign = 'right'; ctx.fillStyle = rgba(brand.text, 0.86); ctx.font = fontStr(26, { weight: 600 }); ctx.fillText('www.' + brand.name.toLowerCase() + '-line.com', 476, 458);
  ctx.restore();
}

function drawDoorTile(ctx, ox, oy, brand, seed) {
  const rng = makeRng(seed + 99);
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, 512, 512); ctx.clip(); ctx.translate(ox, oy);
  ctx.fillStyle = brand.dark; ctx.fillRect(0, 0, 512, 512);
  ribStrip(ctx, 16, 18, 480, 476, brand.color, brand.dark, 14);
  // two doors
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(256, 18); ctx.lineTo(256, 494); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(250, 20); ctx.lineTo(250, 492); ctx.moveTo(262, 20); ctx.lineTo(262, 492); ctx.stroke();
  // frames
  const g = ctx.createLinearGradient(0, 0, 0, 18); g.addColorStop(0, shade(brand.color, 0.2)); g.addColorStop(1, brand.color); ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 18); ctx.fillRect(0, 494, 512, 18); ctx.fillRect(0, 0, 16, 512); ctx.fillRect(496, 0, 16, 512);
  // corner castings
  ctx.fillStyle = '#1b1f24'; for (const [cx, cy] of [[2, 2], [474, 2], [2, 474], [474, 474]]) { ctx.fillRect(cx, cy, 36, 36); ctx.fillStyle = '#0b0d10'; ctx.fillRect(cx + 4, cy + 4, 28, 28); ctx.fillStyle = '#2b3138'; ctx.fillRect(cx + 12, cy + 12, 12, 8); ctx.fillStyle = '#1b1f24'; }
  // locking bars
  for (const bx of [96, 162, 350, 416]) {
    const bg = ctx.createLinearGradient(bx - 5, 0, bx + 5, 0); bg.addColorStop(0, '#6f777d'); bg.addColorStop(0.45, '#d7dbdd'); bg.addColorStop(0.7, '#9aa1a6'); bg.addColorStop(1, '#4e555b');
    ctx.fillStyle = bg; ctx.fillRect(bx - 5, 26, 10, 460);
    ctx.fillStyle = '#40464b'; ctx.fillRect(bx - 14, 300, 28, 16); ctx.fillRect(bx - 10, 52, 20, 12); ctx.fillRect(bx - 10, 452, 20, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(bx + 5, 30, 3, 452);
  }
  // door seals & text
  ctx.fillStyle = rgba(brand.text, 0.9); ctx.textAlign = 'center'; ctx.font = fontStr(40, { weight: 700 }); ctx.fillText(brand.name, 256, 130);
  ctx.font = fontStr(26, { weight: 600, font: FONT_MONO }); ctx.fillText(brand.code, 256, 168);
  ctx.font = fontStr(20, { weight: 500, font: FONT_MONO }); ctx.fillStyle = rgba(brand.text, 0.7); ctx.fillText('MAX GROSS 30,480 KG', 130, 420); ctx.fillText('TARE 3,750 KG', 384, 420);
  // rust
  for (let i = 0; i < 16; i++) { const x = 20 + rng() * 470, len = 30 + rng() * 160; const rg = ctx.createLinearGradient(0, 30, 0, 30 + len); rg.addColorStop(0, 'rgba(110,58,26,0.3)'); rg.addColorStop(1, 'rgba(110,58,26,0)'); ctx.fillStyle = rg; ctx.fillRect(x, 30, 2 + rng() * 3, len); }
  ctx.restore();
}

export function makeContainerAtlas() {
  const c = mkCanvas(2560, 1024); const ctx = c.getContext('2d');
  CONTAINER_BRANDS.forEach((b, i) => { drawSideTile(ctx, i * 512, 0, b, 100 + i * 7); drawDoorTile(ctx, i * 512, 512, b, 100 + i * 7); });
  const map = mkTex(c, { aniso: 16 });
  return { map, canvas: c };
}

// ---------------------------------------------------------------- ground
function tileNoiseCanvas(size, fn) { const c = mkCanvas(size, size); const ctx = c.getContext('2d'); const img = ctx.createImageData(size, size); const d = img.data; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const [r, g, b, a] = fn(x / size, y / size, x, y); const i = (y * size + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; } ctx.putImageData(img, 0, 0); return c; }

export function makeConcreteTexture({ base = [128, 131, 126], varAmt = 26, joints = 4, seed = 7, size = 1024, stains = 1 } = {}) {
  const c = mkCanvas(size, size); const ctx = c.getContext('2d'); const rng = makeRng(seed);
  ctx.fillStyle = 'rgb(' + base.join(',') + ')'; ctx.fillRect(0, 0, size, size);
  // large tonal blotches
  for (let i = 0; i < 220; i++) {
    const x = rng() * size, y = rng() * size, r = 30 + rng() * 160;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); const l = rng() < 0.5;
    g.addColorStop(0, l ? 'rgba(255,255,255,' + (0.03 + rng() * 0.05) + ')' : 'rgba(0,0,0,' + (0.03 + rng() * 0.06) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // fine aggregate speckle
  for (let i = 0; i < size * 9; i++) { const v = rng(); ctx.fillStyle = v < 0.5 ? 'rgba(0,0,0,' + (0.04 + rng() * 0.1) + ')' : 'rgba(255,255,255,' + (0.03 + rng() * 0.08) + ')'; ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 2, 1 + rng() * 2); }
  // stains
  for (let i = 0; i < 26 * stains; i++) {
    const x = rng() * size, y = rng() * size, r = 12 + rng() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(20,18,14,' + (0.10 + rng() * 0.2) + ')'); g.addColorStop(0.7, 'rgba(20,18,14,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.4 + rng() * 0.6), rng() * 3, 0, 6.3); ctx.fill();
  }
  // tire marks
  for (let i = 0; i < 10 * stains; i++) { ctx.strokeStyle = 'rgba(15,15,15,' + (0.05 + rng() * 0.08) + ')'; ctx.lineWidth = 5 + rng() * 8; ctx.beginPath(); const x = rng() * size, y = rng() * size; ctx.moveTo(x, y); ctx.bezierCurveTo(x + 60, y + rng() * 100, x + 160, y + rng() * 160, x + 260, y + (rng() - 0.5) * 120); ctx.stroke(); }
  // expansion joints
  ctx.strokeStyle = 'rgba(18,18,16,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i <= joints; i++) { const p = (i / joints) * size; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p + 3, 0); ctx.lineTo(p + 3, size); ctx.moveTo(0, p + 3); ctx.lineTo(size, p + 3); ctx.stroke(); ctx.strokeStyle = 'rgba(18,18,16,0.55)'; ctx.lineWidth = 3; }
  return mkTex(c, { repeat: true, aniso: 16 });
}

export function makeGroundNoise(size = 256) {
  return mkTex(tileNoiseCanvas(size, (u, v) => { const n = fbm(u * 4, v * 4, 4, 3) * 255; return [n, n, n, 255]; }), { repeat: true, srgb: false });
}

export function makeRoadTexture() {
  const c = mkCanvas(256, 512); const ctx = c.getContext('2d'); const rng = makeRng(31);
  ctx.fillStyle = '#3e4245'; ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 4000; i++) { ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(rng() * 256, rng() * 512, 1.5, 1.5); }
  ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(52, 0, 40, 512); ctx.fillRect(164, 0, 40, 512);
  ctx.fillStyle = '#d9d6c8'; ctx.fillRect(12, 0, 7, 512); ctx.fillRect(237, 0, 7, 512);
  ctx.fillStyle = '#d7b54a'; for (let y = 0; y < 512; y += 128) ctx.fillRect(124, y, 8, 76);
  return mkTex(c, { repeat: true, aniso: 16 });
}

function pnoise2(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y); const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (n, p) => ((n % p) + p) % p;
  const a = hash2(w(xi, px), w(yi, py), seed), b = hash2(w(xi + 1, px), w(yi, py), seed), c = hash2(w(xi, px), w(yi + 1, py), seed), d = hash2(w(xi + 1, px), w(yi + 1, py), seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function pfbm(u, v, freq, oct, seed) { let amp = 0.5, f = freq, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += amp * pnoise2(u * f, v * f, f, f, seed + i * 17); n += amp; amp *= 0.5; f *= 2; } return s / n; }
export function makeWaveNoiseTexture() {
  const size = 256;
  const chans = [];
  for (let ch = 0; ch < 4; ch++) {
    const grid = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      let n = 0;
      if (ch < 3) { n = pfbm(u, v, 4 + ch * 3, 5, 11 + ch * 13); n = clamp((n - 0.5) * 2.35 + 0.5, 0, 1); }
      else { n = pfbm(u, v, 8, 4, 71); n = clamp((n - 0.36) * 2.5, 0, 1); }
      grid[y * size + x] = n;
    }
    chans.push(grid);
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { data[i * 4] = chans[0][i] * 255; data[i * 4 + 1] = chans[1][i] * 255; data[i * 4 + 2] = chans[2][i] * 255; data[i * 4 + 3] = chans[3][i] * 255; }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- sprites
export function makeSoftCircle(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const c = mkCanvas(size, size); const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.25, mid); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return mkTex(c, { aniso: 1 });
}

export function makeSmokeTexture() {
  const size = 128; const c = mkCanvas(size, size); const ctx = c.getContext('2d'); const img = ctx.createImageData(size, size); const d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size - 0.5, v = y / size - 0.5, r = Math.sqrt(u * u + v * v) * 2;
    const n = fbm(x / size * 5, y / size * 5, 4, 5);
    const a = clamp((1 - r) * 1.5, 0, 1) * clamp((n - 0.25) * 2.2, 0, 1) * clamp(1.2 - r, 0, 1);
    const i = (y * size + x) * 4; d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = clamp(a * 255 * 1.5, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
  return mkTex(c, { aniso: 1 });
}

export function makeRainStreak() {
  const c = mkCanvas(16, 128); const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(220,235,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(6, 0, 4, 128);
  return mkTex(c, { aniso: 1 });
}

// ---------------------------------------------------------------- text decals
export function makeTextTexture(opts) {
  const { w = 1024, h = 256, bg = null, border = null, lines = [], transparent = true, pad = 0 } = opts;
  const c = mkCanvas(w, h); const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  if (border) { ctx.strokeStyle = border.color; ctx.lineWidth = border.width || 6; ctx.strokeRect(3, 3, w - 6, h - 6); }
  ctx.textBaseline = 'middle';
  for (const ln of lines) {
    const { text = '', size = 100, weight = 700, font = FONT_COND, color = '#ffffff', x = w / 2, y = h / 2, align = 'center', spacing = 0, italic = false, stroke = null, baseline = 'middle', alpha = 1 } = ln;
    ctx.save(); ctx.globalAlpha = alpha; ctx.font = fontStr(size, { weight, font, italic }); ctx.textAlign = align; ctx.textBaseline = baseline;
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
    if (stroke) { ctx.strokeStyle = stroke.color; ctx.lineWidth = stroke.width || 4; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y); }
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
  }
  return mkTex(c, { aniso: 8 });
}

export function drawWrappedText(ctx, text, cx, y, maxWidth, size, opts = {}) {
  const { weight = 700, font = FONT_COND, color = '#fff', lineHeight = size * 1.05, align = 'center' } = opts;
  ctx.save(); ctx.font = fontStr(size, { weight, font }); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const words = text.includes(' ') ? text.split(' ') : text.split('');
  let line = '', lines = []; const sep = text.includes(' ') ? ' ' : '';
  for (const wd of words) { const test = line ? line + sep + wd : wd; if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = wd; } else line = test; }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + (i - (lines.length - 1) / 2) * lineHeight));
  ctx.restore();
}

// ---------------------------------------------------------------- ship textures
export function makeAccommodationTextures() {
  const W = 1024, H = 512; const c = mkCanvas(W, H); const ctx = c.getContext('2d');
  const e = mkCanvas(W, H); const ectx = e.getContext('2d'); const rng = makeRng(4242);
  ctx.fillStyle = '#e9e8e2'; ctx.fillRect(0, 0, W, H); ectx.fillStyle = '#000'; ectx.fillRect(0, 0, W, H);
  // subtle panel seams & vertical rain streaks
  for (let x = 0; x < W; x += 64) { ctx.fillStyle = 'rgba(0,0,0,0.045)'; ctx.fillRect(x, 0, 2, H); }
  for (let i = 0; i < 70; i++) { const x = rng() * W, len = 40 + rng() * 220; const g = ctx.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(70,72,70,0.10)'); g.addColorStop(1, 'rgba(70,72,70,0)'); ctx.fillStyle = g; ctx.fillRect(x, rng() < 0.7 ? 0 : H - len, 1 + rng() * 2.5, len); }
  // 5 decks: each deck band height ~ 92px with window row & deck division line
  const decks = 5; const dh = H / decks;
  for (let d = 0; d < decks; d++) {
    const y0 = d * dh;
    // deck shadow line at bottom of the band
    const g = ctx.createLinearGradient(0, y0 + dh - 18, 0, y0 + dh); g.addColorStop(0, 'rgba(40,45,50,0)'); g.addColorStop(1, 'rgba(40,45,50,0.35)');
    ctx.fillStyle = g; ctx.fillRect(0, y0 + dh - 18, W, 18);
    // walkway rail
    ctx.fillStyle = 'rgba(90,95,100,0.55)'; ctx.fillRect(0, y0 + dh - 24, W, 2.5);
    for (let x = 8; x < W; x += 32) { ctx.fillStyle = 'rgba(90,95,100,0.4)'; ctx.fillRect(x, y0 + dh - 24, 2, 24); }
    // windows
    const nWin = 15; const margin = 28, gap = 10; const ww = (W - margin * 2 - gap * (nWin - 1)) / nWin;
    for (let i = 0; i < nWin; i++) {
      const x = margin + i * (ww + gap); const wy = y0 + 20, wh = dh * 0.42;
      // frame
      ctx.fillStyle = '#b9bcbb'; ctx.fillRect(x - 3, wy - 3, ww + 6, wh + 6);
      // glass gradient
      const gg = ctx.createLinearGradient(x, wy, x + ww * 0.4, wy + wh); gg.addColorStop(0, '#1a2c3c'); gg.addColorStop(0.5, '#39546a'); gg.addColorStop(1, '#16222e');
      ctx.fillStyle = gg; ctx.fillRect(x, wy, ww, wh);
      if (rng() < 0.42) {
        const col = rng() < 0.75 ? ['#ffd58e', '#ffe3b6', '#ffc46f'][Math.floor(rng() * 3)] : '#cfe8ff';
        ectx.fillStyle = col; ectx.globalAlpha = 0.55 + rng() * 0.45; ectx.fillRect(x + 1, wy + 1, ww - 2, wh - 2); ectx.globalAlpha = 1;
        // curtain silhouette
        if (rng() < 0.5) { ectx.fillStyle = 'rgba(0,0,0,0.42)'; ectx.fillRect(x + ww * (rng() < 0.5 ? 0 : 0.7), wy, ww * 0.3, wh); }
      }
      // mullion
      ctx.fillStyle = '#c9cbca'; ctx.fillRect(x + ww * 0.5 - 1.5, wy, 3, wh);
    }
  }
  return { map: mkTex(c, { aniso: 8 }), emissiveMap: mkTex(e, { aniso: 8 }) };
}

export function makeBridgeWindowTexture() {
  const c = mkCanvas(512, 128); const ctx = c.getContext('2d');
  ctx.fillStyle = '#e6e5df'; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#0f1c26'; ctx.fillRect(10, 24, 492, 74);
  const g = ctx.createLinearGradient(0, 24, 0, 98); g.addColorStop(0, 'rgba(120,170,210,0.35)'); g.addColorStop(0.5, 'rgba(40,70,95,0.2)'); g.addColorStop(1, 'rgba(10,20,30,0)'); ctx.fillStyle = g; ctx.fillRect(10, 24, 492, 74);
  ctx.fillStyle = '#d8d7d0'; for (let x = 10; x <= 502; x += 82) ctx.fillRect(x - 3, 18, 6, 86);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(10, 20, 492, 4);
  return mkTex(c);
}

export function makeDraftMarksTexture() {
  const c = mkCanvas(128, 512); const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 512); ctx.fillStyle = '#f2f0e8'; ctx.strokeStyle = '#f2f0e8'; ctx.textAlign = 'center';
  ctx.font = fontStr(34, { weight: 700 }); ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const y = 36 + i * 84;
    ctx.beginPath(); ctx.moveTo(28, y); ctx.lineTo(100, y); ctx.stroke();
    ctx.fillText((9 - i) + 'M', 64, y - 12);
    ctx.beginPath(); ctx.moveTo(52, y + 34); ctx.lineTo(52, y + 46); ctx.moveTo(56, y + 34); ctx.lineTo(56, y + 46); ctx.stroke();
  }
  return mkTex(c);
}

export function makePlimsollTexture() {
  const c = mkCanvas(128, 128); const ctx = c.getContext('2d');
  ctx.strokeStyle = '#f2f0e8'; ctx.fillStyle = '#f2f0e8'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(64, 54, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, 54); ctx.lineTo(108, 54); ctx.moveTo(64, 28); ctx.lineTo(64, 84); ctx.stroke();
  ctx.fillRect(40, 84, 24, 5); ctx.fillRect(64, 92, 24, 5); ctx.fillRect(40, 100, 24, 5);
  return mkTex(c);
}

// ---------------------------------------------------------------- buildings
function makeWindowStyle({ name, cols, rows, wall, frame, glassTop, glassBot, litColors, litProb, seed, style = 'glass', roughWindow = true }) {
  const S = 512; const c = mkCanvas(S, S); const ctx = c.getContext('2d'); const e = mkCanvas(S, S); const ectx = e.getContext('2d'); const rng = makeRng(seed);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, S, S); ectx.fillStyle = '#000'; ectx.fillRect(0, 0, S, S);
  const cw = S / cols, rh = S / rows;
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    const x = col * cw, y = r * rh;
    if (style === 'glass') {
      const mx = cw * 0.06, my = rh * 0.08;
      const g = ctx.createLinearGradient(x, y, x + cw, y + rh); const v = rng();
      g.addColorStop(0, v < 0.25 ? glassBot : glassTop); g.addColorStop(0.55 + rng() * 0.2, glassBot); g.addColorStop(1, shade(glassTop, -0.25 + v * 0.3));
      ctx.fillStyle = g; ctx.fillRect(x + mx, y + my, cw - mx * 2, rh - my * 2);
      // reflections / interior
      if (rng() < 0.22) { ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + rng() * 0.12) + ')'; ctx.fillRect(x + mx, y + my, cw - mx * 2, (rh - my * 2) * (0.2 + rng() * 0.3)); }
      ctx.fillStyle = frame; ctx.fillRect(x, y + rh - 3.5, cw, 3.5); ctx.fillRect(x + cw - 2.5, y, 2.5, rh);
    } else if (style === 'office') {
      ctx.fillStyle = frame; ctx.fillRect(x + cw * 0.04, y + rh * 0.26, cw * 0.92, rh * 0.52);
      const g = ctx.createLinearGradient(x, y, x + cw, y + rh); g.addColorStop(0, glassTop); g.addColorStop(1, glassBot);
      ctx.fillStyle = g; ctx.fillRect(x + cw * 0.08, y + rh * 0.30, cw * 0.84, rh * 0.44);
      ctx.fillStyle = wall; ctx.fillRect(x + cw * 0.5 - 1.5, y + rh * 0.30, 3, rh * 0.44);
      // sill shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + cw * 0.04, y + rh * 0.80, cw * 0.92, 4);
    } else if (style === 'res') {
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x, y + rh - 3, cw, 3);
      const wx = x + cw * 0.22, wy = y + rh * 0.24, ww = cw * 0.56, wh = rh * 0.44;
      ctx.fillStyle = frame; ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh); g.addColorStop(0, glassTop); g.addColorStop(1, glassBot);
      ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
      // balcony
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x + cw * 0.08, wy + wh + 4, cw * 0.84, 3); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + cw * 0.08, wy + wh + 7, cw * 0.84, 3);
    } else {
      // industrial wall with small ribbon windows
      if (rng() < 0.5) { ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x, y, 2, rh); }
      ctx.fillStyle = frame; ctx.fillRect(x + cw * 0.1, y + rh * 0.3, cw * 0.8, rh * 0.3);
      ctx.fillStyle = glassTop; ctx.fillRect(x + cw * 0.14, y + rh * 0.34, cw * 0.72, rh * 0.22);
    }
    // lit windows
    if (rng() < litProb) {
      const col = litColors[Math.floor(rng() * litColors.length)];
      ectx.globalAlpha = 0.45 + rng() * 0.55; ectx.fillStyle = col;
      if (style === 'glass') ectx.fillRect(x + cw * 0.08, y + rh * 0.1, cw * 0.84, rh * 0.8);
      else if (style === 'industrial') ectx.fillRect(x + cw * 0.14, y + rh * 0.34, cw * 0.72, rh * 0.22);
      else ectx.fillRect(x + cw * 0.2, y + rh * 0.28, cw * 0.6, rh * 0.4);
      if (rng() < 0.3) { ectx.fillStyle = 'rgba(0,0,0,0.4)'; ectx.fillRect(x + cw * 0.2, y + rh * 0.28, cw * 0.15, rh * 0.4); }
      ectx.globalAlpha = 1;
    }
  }
  return { map: mkTex(c, { repeat: true, aniso: 8 }), emissiveMap: mkTex(e, { repeat: true, aniso: 8 }), name };
}

export function makeCityWindowStyles() {
  const warm = ['#ffd08a', '#ffe1b0', '#ffbf69', '#fff0d0'];
  const cool = ['#cfe6ff', '#bfe0ff', '#e8f4ff'];
  const mixed = warm.concat(cool);
  return {
    glassBlue: makeWindowStyle({ name: 'glassBlue', cols: 8, rows: 14, wall: '#26343f', frame: '#1a242c', glassTop: '#5d88a8', glassBot: '#1f3a52', litColors: mixed, litProb: 0.42, seed: 11, style: 'glass' }),
    glassTeal: makeWindowStyle({ name: 'glassTeal', cols: 7, rows: 16, wall: '#1f3038', frame: '#152228', glassTop: '#69a9a8', glassBot: '#1c4450', litColors: cool.concat(warm.slice(0, 2)), litProb: 0.36, seed: 23, style: 'glass' }),
    glassWarm: makeWindowStyle({ name: 'glassWarm', cols: 6, rows: 12, wall: '#3a332c', frame: '#26201a', glassTop: '#c9a565', glassBot: '#5a4526', litColors: warm, litProb: 0.5, seed: 37, style: 'glass' }),
    office: makeWindowStyle({ name: 'office', cols: 6, rows: 12, wall: '#9aa0a0', frame: '#6b7375', glassTop: '#3f5f78', glassBot: '#1b2e40', litColors: mixed, litProb: 0.38, seed: 51, style: 'office' }),
    officeDark: makeWindowStyle({ name: 'officeDark', cols: 6, rows: 12, wall: '#5a6166', frame: '#3f4549', glassTop: '#42627c', glassBot: '#162433', litColors: warm, litProb: 0.4, seed: 67, style: 'office' }),
    resWarm: makeWindowStyle({ name: 'resWarm', cols: 6, rows: 10, wall: '#c7b299', frame: '#8a7b6a', glassTop: '#4a5d6e', glassBot: '#1d2a36', litColors: warm, litProb: 0.5, seed: 73, style: 'res' }),
    resWhite: makeWindowStyle({ name: 'resWhite', cols: 6, rows: 10, wall: '#cfd2cf', frame: '#8e9494', glassTop: '#4e6a80', glassBot: '#1f3040', litColors: mixed, litProb: 0.46, seed: 89, style: 'res' }),
    industrial: makeWindowStyle({ name: 'industrial', cols: 4, rows: 5, wall: '#8b9192', frame: '#5a6062', glassTop: '#3d5568', glassBot: '#1a2630', litColors: cool, litProb: 0.25, seed: 97, style: 'industrial' }),
  };
}

export function makeCladdingTexture(hex = '#8f9698') {
  const S = 512; const c = mkCanvas(S, S); const ctx = c.getContext('2d'); const rng = makeRng(hex.length * 13 + 5);
  ctx.fillStyle = hex; ctx.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 16) {
    const g = ctx.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.35, 'rgba(255,255,255,0.03)'); g.addColorStop(0.7, 'rgba(0,0,0,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, 16, S);
  }
  for (let y = 0; y < S; y += 128) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, y, S, 3); }
  for (let i = 0; i < 26; i++) { const x = rng() * S, len = 40 + rng() * 220; const g = ctx.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(90,52,25,0.22)'); g.addColorStop(1, 'rgba(90,52,25,0)'); ctx.fillStyle = g; ctx.fillRect(x, 0, 1.5 + rng() * 2.5, len); }
  return mkTex(c, { repeat: true, aniso: 8 });
}

export function makeHazardTexture() {
  const c = mkCanvas(256, 64); const ctx = c.getContext('2d'); ctx.fillStyle = '#e2b320'; ctx.fillRect(0, 0, 256, 64); ctx.fillStyle = '#16181a';
  for (let x = -64; x < 300; x += 64) { ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + 32, 0); ctx.lineTo(x + 64, 0); ctx.lineTo(x + 32, 64); ctx.closePath(); ctx.fill(); }
  return mkTex(c, { repeat: true });
}

export function makeDeckTexture() {
  const S = 512; const c = mkCanvas(S, S); const ctx = c.getContext('2d'); const rng = makeRng(9173);
  ctx.fillStyle = '#4d6357'; ctx.fillRect(0, 0, S, S);
  // anti-slip paint speckle
  for (let i = 0; i < 28000; i++) { const v = rng(); ctx.fillStyle = v < 0.5 ? 'rgba(18,28,23,0.22)' : 'rgba(196,214,200,0.10)'; ctx.fillRect(rng() * S, rng() * S, 1.5, 1.5); }
  // welded deck plating (4 x 4 panels)
  for (let i = 0; i <= 4; i++) {
    const p = i * S / 4; ctx.fillStyle = 'rgba(10,16,13,0.6)'; ctx.fillRect(p - 1.6, 0, 3.2, S); ctx.fillRect(0, p - 1.6, S, 3.2);
    ctx.fillStyle = 'rgba(214,228,216,0.10)'; ctx.fillRect(p + 1.6, 0, 1.6, S); ctx.fillRect(0, p + 1.6, S, 1.6);
  }
  // rust, oil and scuff patches
  for (let i = 0; i < 34; i++) {
    const x = rng() * S, y = rng() * S, r = 14 + rng() * 48; const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng() < 0.45 ? 'rgba(112,66,34,0.22)' : 'rgba(8,14,12,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // faint longitudinal walkway towards the bow
  ctx.fillStyle = 'rgba(214,220,205,0.05)'; ctx.fillRect(S * 0.42, 0, S * 0.16, S);
  return mkTex(c, { repeat: true, aniso: 8 });
}

export function makeNoiseBump(size = 256) {
  return mkTex(tileNoiseCanvas(size, (u, v) => { const n = fbm(u * 24, v * 24, 3, 19) * 255; return [n, n, n, 255]; }), { repeat: true, srgb: false });
}

// ---------------------------------------------------------------- flags / logos
export function makeFlagTexture(kind) {
  const c = mkCanvas(96, 64); const ctx = c.getContext('2d');
  if (kind === 'cn') { ctx.fillStyle = '#de2910'; ctx.fillRect(0, 0, 96, 64); ctx.fillStyle = '#ffde00'; ctx.beginPath(); ctx.arc(20, 20, 8, 0, 7); ctx.fill(); for (const [x, y] of [[38, 8], [46, 18], [46, 30], [38, 40]]) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); } }
  else if (kind === 'sg') { ctx.fillStyle = '#ed2939'; ctx.fillRect(0, 0, 96, 32); ctx.fillStyle = '#fff'; ctx.fillRect(0, 32, 96, 32); ctx.beginPath(); ctx.arc(24, 20, 10, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.beginPath(); ctx.arc(29, 20, 9, 0, 7); ctx.fillStyle = '#ed2939'; ctx.fill(); }
  else if (kind === 'nl') { ctx.fillStyle = '#ae1c28'; ctx.fillRect(0, 0, 96, 22); ctx.fillStyle = '#fff'; ctx.fillRect(0, 22, 96, 21); ctx.fillStyle = '#21468b'; ctx.fillRect(0, 43, 96, 21); }
  else if (kind === 'us') { for (let i = 0; i < 13; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#b22234'; ctx.fillRect(0, i * 5, 96, 5); } ctx.fillStyle = '#3c3b6e'; ctx.fillRect(0, 0, 40, 35); ctx.fillStyle = '#fff'; for (let y = 4; y < 34; y += 8) for (let x = 4; x < 38; x += 8) ctx.fillRect(x, y, 3, 3); }
  else if (kind === 'ae') { ctx.fillStyle = '#00732f'; ctx.fillRect(0, 0, 96, 21); ctx.fillStyle = '#fff'; ctx.fillRect(0, 21, 96, 22); ctx.fillStyle = '#000'; ctx.fillRect(0, 43, 96, 21); ctx.fillStyle = '#ff0000'; ctx.fillRect(0, 0, 24, 64); }
  else if (kind === 'au') { ctx.fillStyle = '#012169'; ctx.fillRect(0, 0, 96, 64); ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(48, 32); ctx.moveTo(48, 0); ctx.lineTo(0, 32); ctx.stroke(); ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(48, 32); ctx.moveTo(48, 0); ctx.lineTo(0, 32); ctx.stroke(); ctx.fillStyle = '#fff'; for (const [x, y] of [[70, 16], [78, 38], [60, 44], [86, 48], [68, 54]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } }
  else if (kind === 'kr') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 96, 64); ctx.fillStyle = '#cd2e3a'; ctx.beginPath(); ctx.arc(48, 32, 13, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#0047a0'; ctx.beginPath(); ctx.arc(48, 32, 13, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#111'; for (const [x, y, r] of [[20, 16, 0.6], [76, 16, -0.6], [20, 48, -0.6], [76, 48, 0.6]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(r); for (let k = -1; k <= 1; k++) ctx.fillRect(-10, k * 5 - 1.5, 20, 3); ctx.restore(); } }
  else if (kind === 'de') { ctx.fillStyle = '#111'; ctx.fillRect(0, 0, 96, 22); ctx.fillStyle = '#dd0000'; ctx.fillRect(0, 22, 96, 21); ctx.fillStyle = '#ffce00'; ctx.fillRect(0, 43, 96, 21); }
  return mkTex(c, { aniso: 4 });
}

export function makeGlowTexture(color = 'rgba(255,255,255,1)') {
  const c = mkCanvas(64, 64); const ctx = c.getContext('2d');
  const base = color.replace(/[0-9.]+[)]$/, '');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, color); g.addColorStop(0.18, base + '0.75)'); g.addColorStop(0.45, base + '0.16)'); g.addColorStop(1, base + '0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return mkTex(c, { aniso: 1 });
}
