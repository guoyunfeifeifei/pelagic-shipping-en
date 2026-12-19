// Procedural hinterland: district skyline, iconic landmarks for eight world ports, hills and city lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep, makeRng, fbm, hash2, TAU, DEG } from '../core/utils.js';
import { makeTextTexture, FONT_COND, FONT_DISP } from '../textures/textures.js';

export function buildCity(ctx) {
  const { group, portDef, winMats, glowTex } = ctx;
  // City skyline lives in its own scaled group: closer to the terminal and taller for dramatic backdrop silhouettes.
  const root = new THREE.Group(); root.position.set(-150, 0, 430); root.scale.set(1.22, 1.34, 1.0); group.add(root);
  const CSX = 1.22, CSY = 1.34, CSZ = 430, CSOFFX = -150;
  const addGlow = (x, y, z, color, size, base, blink) => ctx.addGlow(x * CSX + CSOFFX, y * CSY, z + CSZ, color, size * 1.28, base, blink);
  const rng = makeRng(portDef.skyline.length * 7717 + 31);
  const batches = new Map();
  const signMats = [];
  const customEmissive = [];
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mats = {
    ...winMats,
    steel: std({ color: 0xc9ced2, roughness: 0.38, metalness: 0.7 }),
    white: std({ color: 0xece9e2, roughness: 0.6, metalness: 0.05 }),
    concreteL: std({ color: 0xb7b3a8, roughness: 0.85, metalness: 0.02 }),
    dark: std({ color: 0x24292e, roughness: 0.5, metalness: 0.5 }),
    stone: std({ color: 0x8f8778, roughness: 0.88, metalness: 0.02 }),
    pink: std({ color: 0xc2457f, roughness: 0.32, metalness: 0.55, emissive: 0xff3f9a, emissiveIntensity: 0 }),
    gold: std({ color: 0xc9a450, roughness: 0.35, metalness: 0.8 }),
    bridge: std({ color: 0x4a5a5e, roughness: 0.6, metalness: 0.45 }),
    copper: std({ color: 0x4e8f7c, roughness: 0.65, metalness: 0.2 }),
    brick: std({ color: 0x7e4334, roughness: 0.9, metalness: 0.02 }),
    red: std({ color: 0xb2342a, roughness: 0.6, metalness: 0.1 }),
    glassDark: std({ color: 0x102131, roughness: 0.12, metalness: 0.75, emissive: 0xffcf8a, emissiveIntensity: 0 }),
    palmTrunk: std({ color: 0x6a5138, roughness: 0.95 }),
    palmLeaf: std({ color: 0x2d5a30, roughness: 0.85, side: THREE.DoubleSide }),
    archWhite: std({ color: 0xf2f1ec, roughness: 0.42, metalness: 0.15 }),
  };
  customEmissive.push(mats.pink, mats.glassDark);

  const add = (key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const e = new THREE.Euler(rx, ry, rz, 'YXZ');
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(sx, sy, sz));
    geo.applyMatrix4(m);
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(g);
  };
  const addStrut = (key, a, b, w = 0.6, d = 0.6) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b); const dir = vb.clone().sub(va); const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const m = new THREE.Matrix4().compose(va.clone().add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    const geo = new THREE.BoxGeometry(w, len, d); geo.applyMatrix4(m); batches.get(key) ? batches.get(key).push(geo.toNonIndexed()) : batches.set(key, [geo.toNonIndexed()]);
  };

  // ---------- helpers
  function uvBox(geo, w, h, d, tileW = 26, tileH = 46) {
    const uv = geo.attributes.uv; const ru = Math.max(1, Math.round(w / tileW)), rd = Math.max(1, Math.round(d / tileW)), rv = Math.max(1, Math.round(h / tileH));
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i, u = uv.getX(k), v = uv.getY(k);
      if (f === 0 || f === 1) uv.setXY(k, u * rd, v * rv); else if (f === 4 || f === 5) uv.setXY(k, u * ru, v * rv); else uv.setXY(k, 0.004, 0.004);
    }
  }
  function uvCyl(geo, around = 4, along = 8) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * along); }
  const weightedStyle = () => { const w = portDef.city.weights; let tot = 0; for (const k in w) tot += w[k]; let r = rng() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'office'; };

  const SIGN_DEFS = [
    { t: 'PELAGIC', c: '#5fd0e0' }, { t: 'NOVA BANK', c: '#ff6b9a' }, { t: 'ORBIT', c: '#ffd166' }, { t: 'AURORA', c: '#8ecbff' },
    { t: 'ZEPHYR AIR', c: '#9ef0c0' }, { t: 'KAIROS', c: '#ff9d5c' }, { t: 'LUMEN', c: '#e0b3ff' }, { t: 'SOLARIS', c: '#ffe07a' },
  ];
  const signPalette = portDef.skyline === 'shanghai' ? [0, 1, 2, 4, 7] : portDef.skyline === 'dubai' ? [1, 2, 5, 6, 0] : portDef.skyline === 'busan' ? [0, 1, 3, 5, 6] : portDef.skyline === 'losangeles' ? [1, 3, 6, 4, 2] : [0, 2, 3, 5, 7];
  function addSign(x, y, z, width, defIdx) {
    const def = SIGN_DEFS[defIdx % SIGN_DEFS.length];
    const tex = makeTextTexture({ w: 512, h: 160, transparent: true, lines: [{ text: def.t, size: 108, weight: 700, font: FONT_COND, color: def.c, x: 256, y: 82, spacing: 6 }] });
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, transparent: true, depthWrite: false, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    signMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.31), mat); m.position.set(x, y, z); root.add(m);
    // frame
    add('dark', new THREE.BoxGeometry(width * 1.04, width * 0.34, 0.8), x, y, z - 0.6);
  }

  function tower(o) {
    const { x, z, w, d, h, style, ry = 0, crown = 'flat', y0 = 2.2, tileW = 26, tileH = 46, sign = -1 } = o;
    const g = new THREE.BoxGeometry(w, h, d); uvBox(g, w, h, d, tileW, tileH); add(style, g, x, y0 + h / 2, z, 0, ry, 0);
    const topY = y0 + h;
    if (crown === 'step') {
      const w2 = w * 0.72, d2 = d * 0.72, h2 = h * 0.07; const g2 = new THREE.BoxGeometry(w2, h2, d2); uvBox(g2, w2, h2, d2, tileW, tileH); add(style, g2, x, topY + h2 / 2, z, 0, ry);
      const w3 = w * 0.42, d3 = d * 0.42, h3 = h * 0.06; const g3 = new THREE.BoxGeometry(w3, h3, d3); uvBox(g3, w3, h3, d3, tileW, tileH); add(style, g3, x, topY + h2 + h3 / 2, z, 0, ry);
    } else if (crown === 'crown') {
      const ch = h * 0.035; add('steel', new THREE.BoxGeometry(w * 1.04, ch, d * 1.04), x, topY + ch / 2, z, 0, ry);
      add('glassDark', new THREE.BoxGeometry(w * 0.66, h * 0.05, d * 0.66), x, topY + ch + h * 0.025, z, 0, ry);
    }
    if (crown === 'spire' || crown === 'step') {
      const sh = h * (0.1 + rng() * 0.12);
      add('steel', new THREE.CylinderGeometry(0.25, Math.min(w, d) * 0.045, sh, 6), x, topY + sh / 2 + (crown === 'step' ? h * 0.13 : 0), z);
      if (h > 130) addGlow(x, topY + sh + (crown === 'step' ? h * 0.13 : 0), z, 0xff3a24, 7.5, 0.9, { speed: 1.7 });
    }
    if (sign >= 0) addSign(x, topY + w * 0.2, z + d / 2 + 0.5, w * 0.92, sign);
    return { x, z, w, d, h, topY };
  }

  function lowRise(x, z, w, d, h, style, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d); uvBox(g, w, h, d, 22, 30); add(style, g, x, 2.2 + h / 2, z, 0, ry, 0);
    add('dark', new THREE.BoxGeometry(w * 1.02, 0.7, d * 1.02), x, 2.2 + h + 0.35, z, 0, ry);
  }

  // ---------- generic skyline
  const exclusions = [];
  const landmarkBuilders = { shanghai, singapore, rotterdam, losangeles, dubai, sydney, busan, hamburg };
  const cityInfo = portDef.city;
  function genericSkyline() {
    const n = cityInfo.count;
    for (let i = 0; i < n; i++) {
      const ang = rng() * TAU, rr = Math.pow(rng(), 0.62);
      const x = cityInfo.cx + Math.cos(ang) * rr * cityInfo.spread * 1.15;
      const z = cityInfo.cz + Math.sin(ang) * rr * 420 - 60;
      let skip = false; for (const ex of exclusions) if (Math.hypot(x - ex.x, z - ex.z) < ex.r) { skip = true; break; }
      if (skip) continue;
      const centerBias = 1 - clamp(rr, 0, 1) * 0.72;
      const h = 34 + Math.pow(rng(), 1.7) * cityInfo.maxH * centerBias + (rng() < 0.08 ? 40 : 0);
      const w = 20 + rng() * 18, d = 20 + rng() * 18;
      const style = weightedStyle();
      const crowns = ['flat', 'flat', 'step', 'crown', 'crown', 'spire'];
      const crown = h > 90 ? crowns[Math.floor(rng() * crowns.length)] : (rng() < 0.5 ? 'flat' : 'crown');
      tower({ x, z, w, d, h, style, ry: (rng() - 0.5) * 0.25, crown, sign: rng() < 0.11 ? signPalette[Math.floor(rng() * signPalette.length)] : -1 });
      if (rng() < 0.55) lowRise(x + (rng() - 0.5) * 44, z + d / 2 + 16 + rng() * 12, w * 2.1, 17 + rng() * 14, 9 + rng() * 12, rng() < 0.6 ? 'industrial' : 'office', (rng() - 0.5) * 0.2);
    }
    // foreground low-rise belt between terminal and city
    for (let i = 0; i < 64; i++) {
      const x = -760 + rng() * 1680, z = -720 - rng() * 560;
      if (Math.abs(x - 190) < 30) continue;
      lowRise(x, z, 26 + rng() * 44, 20 + rng() * 26, 8 + rng() * 16, rng() < 0.65 ? 'industrial' : (rng() < 0.5 ? 'office' : 'resWarm'), (rng() - 0.5) * 0.25);
    }
  }

  // ---------- landmarks
  function shanghai() {
    exclusions.push({ x: 300, z: -1880, r: 230 });
    // Oriental Pearl Tower
    const px = 235, pz = -1770;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5; const bx = px + Math.cos(a) * 34, bz = pz + Math.sin(a) * 34;
      addStrut('concreteL', [bx, 2, bz], [px + Math.cos(a) * 5, 98, pz + Math.sin(a) * 5], 7.5, 7.5);
      add('pink', new THREE.SphereGeometry(5.5, 12, 8), px + Math.cos(a) * 22, 36, pz + Math.sin(a) * 22);
    }
    add('concreteL', new THREE.CylinderGeometry(6, 8, 24, 16), px, 12, pz);
    add('pink', new THREE.SphereGeometry(17, 24, 16), px, 106, pz, 0, 0, 0, 1, 0.92, 1);
    add('concreteL', new THREE.CylinderGeometry(4.2, 5.5, 108, 14), px, 170, pz);
    for (let i = 0; i < 5; i++) add('pink', new THREE.SphereGeometry(2.6, 10, 8), px, 130 + i * 22, pz);
    add('pink', new THREE.SphereGeometry(12.5, 20, 14), px, 232, pz, 0, 0, 0, 1, 0.9, 1);
    add('concreteL', new THREE.CylinderGeometry(2.6, 3.6, 22, 12), px, 252, pz);
    add('pink', new THREE.SphereGeometry(5, 14, 10), px, 268, pz);
    add('steel', new THREE.CylinderGeometry(0.6, 2.4, 138, 8), px, 340, pz);
    add('steel', new THREE.CylinderGeometry(0.12, 0.6, 34, 6), px, 426, pz);
    addGlow(px, 106, pz + 8, 0xff4fa0, 52, 0.5, null); addGlow(px, 232, pz + 6, 0xff4fa0, 38, 0.5, null); addGlow(px, 268, pz + 3, 0xffb0d8, 20, 0.75, null);
    addGlow(px, 428, pz, 0xff3020, 10, 0.95, { speed: 1.8 });
    // Shanghai Tower (twisting glass tower)
    const tx = 355, tz = -1875;
    for (let i = 0; i < 15; i++) {
      const t = i / 14; const r0 = lerp(25, 14.5, t), r1 = lerp(25, 14.5, t + 1 / 14);
      const g = new THREE.CylinderGeometry(r1 * 1.02, r0, 37.5, 9, 1, false); uvCyl(g, 5, 1.6);
      add('glassTeal', g, tx + Math.sin(t * 3.2) * 2, 2.2 + 18.75 + i * 36.6, tz, 0, i * 0.13, 0, 1, 1, 0.86);
    }
    add('steel', new THREE.CylinderGeometry(3, 14, 6, 12), tx, 568, tz);
    addGlow(tx, 572, tz, 0x9fe8ff, 24, 0.4, null);
    // SWFC (bottle opener)
    const sx = 452, sz = -1830;
    add('glassBlue', boxUv(52, 352, 32), sx, 2.2 + 176, sz);
    add('glassBlue', boxUv(19, 92, 30), sx - 17, 2.2 + 352 + 46, sz); add('glassBlue', boxUv(19, 92, 30), sx + 17, 2.2 + 352 + 46, sz);
    add('glassBlue', boxUv(54, 26, 32), sx, 2.2 + 352 + 92 + 13, sz);
    add('steel', new THREE.BoxGeometry(56, 1.6, 34), sx, 2.2 + 354, sz);
    // Jin Mao
    const jx = 300, jz = -1815; let yb = 2.2;
    for (let i = 0; i < 9; i++) { const w = 46 - i * 3.3, h = 32; add('glassWarm', boxUv(w, h, w), jx, yb + h / 2, jz); yb += h; }
    add('steel', new THREE.CylinderGeometry(0.3, 2.4, 38, 8), jx, yb + 19, jz); addGlow(jx, yb + 38, jz, 0xff3a24, 7, 0.9, { speed: 1.7 });
    function boxUv(w, h, d) { const g = new THREE.BoxGeometry(w, h, d); uvBox(g, w, h, d, 26, 46); return g; }
  }

  function singapore() {
    exclusions.push({ x: 360, z: -1880, r: 200 }); exclusions.push({ x: 560, z: -1800, r: 100 });
    // Marina Bay Sands
    const mx = 350, mz = -1885;
    for (let i = -1; i <= 1; i++) {
      const tx = mx + i * 44; let yb = 2.2;
      for (let s = 0; s < 5; s++) {
        const lean = (s - 2) * 1.6; const g = new THREE.BoxGeometry(33 - Math.abs(s - 2) * 1.6, 39, 54); uvBox(g, 33, 39, 54, 26, 46);
        add('glassTeal', g, tx + lean * (i === 0 ? 0.4 : 0.9), yb + 19.5, mz + lean * 0.6, 0, 0, (s - 2) * 0.018); yb += 39;
      }
    }
    add('white', new THREE.BoxGeometry(178, 9, 62), mx, 202, mz, 0, 0, 0);
    add('white', new THREE.BoxGeometry(46, 7, 50), mx + 106, 201.5, mz, 0, 0, -0.04);
    add('palmLeaf', new THREE.BoxGeometry(140, 1.4, 30), mx, 207, mz);
    add('glassDark', new THREE.BoxGeometry(150, 2.6, 8), mx, 197.5, mz + 30);
    for (let i = -3; i <= 3; i++) addGlow(mx + i * 26, 206.5, mz + 24, 0xfff0cf, 16, 0.45, null);
    // ArtScience museum (lotus)
    const ax = 250, az = -1765;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const g = new THREE.BoxGeometry(9, 30, 26); add('white', g, ax + Math.cos(a) * 15, 2.2 + 15 + rng() * 4, az + Math.sin(a) * 15, 0.42, a + Math.PI / 2, 0); }
    add('concreteL', new THREE.CylinderGeometry(20, 25, 7, 16), ax, 5.5, az);
    // Singapore Flyer
    const fx = 590, fz = -1790, fy = 82, fr = 62;
    add('steel', new THREE.TorusGeometry(fr, 1.7, 8, 56), fx, fy, fz);
    add('steel', new THREE.TorusGeometry(fr - 4, 0.7, 6, 48), fx, fy, fz);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; add('steel', new THREE.BoxGeometry(0.45, 0.45, 2.2), fx + Math.cos(a) * (fr + 2), fy + Math.sin(a) * (fr + 2), fz, 0, 0, a); }
    for (let i = 0; i < 20; i += 1) { const a = (i / 20) * TAU; const outer = [fx + Math.cos(a) * (fr - 3.6), fy + Math.sin(a) * (fr - 3.6), fz]; if (i % 2 === 0) addStrut('steel', [fx, fy, fz], outer, 0.5, 0.5);
      const g = new THREE.CylinderGeometry(1.5, 1.5, 3.4, 8); add('white', g, fx + Math.cos(a) * (fr + 1.2), fy + Math.sin(a) * (fr + 1.2), fz, Math.PI / 2, 0, a); }
    add('white', new THREE.CylinderGeometry(4.2, 4.2, 3, 16), fx, fy, fz, Math.PI / 2, 0, 0);
    addStrut('white', [fx - 24, 2, fz], [fx, fy, fz], 3.4, 3.4); addStrut('white', [fx + 24, 2, fz], [fx, fy, fz], 3.4, 3.4);
    add('concreteL', new THREE.BoxGeometry(64, 4, 26), fx, 4, fz);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; addGlow(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr, fz + 2, 0x9ef2ff, 16, 0.55, null); }
    addGlow(fx, fy, fz + 3, 0xc4b5ff, 34, 0.32, null);
  }

  function rotterdam() {
    exclusions.push({ x: 180, z: -1700, r: 190 }); exclusions.push({ x: 560, z: -1760, r: 80 });
    // Erasmusbrug
    const bx = 150, bz = -1710, by = 32;
    add('archWhite', new THREE.BoxGeometry(320, 3.6, 20), bx, by, bz);
    add('steel', new THREE.BoxGeometry(320, 0.8, 22), bx, by - 2.2, bz);
    // inclined pylon
    const py = 168; const tilt = 0.16;
    add('archWhite', new THREE.BoxGeometry(6.5, py, 9), bx - 92, by + Math.cos(tilt) * py / 2 - 4, bz, 0, 0, -tilt);
    for (let i = 0; i < 9; i++) {
      const t = i / 8; const pty = by + Math.cos(tilt) * (py * 0.94 - t * 52) - 4, ptx = bx - 92 + Math.sin(tilt) * (py * 0.94 - t * 52) * -1;
      addStrut('archWhite', [ptx, pty, bz + 3], [bx - 60 + t * 190, by + 1.5, bz + 6], 0.55, 0.55);
      addStrut('archWhite', [ptx, pty, bz - 3], [bx - 20 + t * 120, by + 1.5, bz - 6], 0.55, 0.55);
    }
    for (let i = 0; i < 10; i++) { add('concreteL', new THREE.BoxGeometry(4, 15, 14), bx - 150 + i * 33, by - 9, bz); }
    for (let i = 0; i < 8; i++) addGlow(bx - 60 + i * 28, by + 8 + i * 12, bz + 4, 0xa8e4ff, 13, 0.45, null);
    addGlow(bx - 92 - 10, by + 160, bz, 0xff4040, 10, 0.8, { speed: 1.6 });
    // Euromast
    const ex = 610, ez = -1770;
    add('concreteL', new THREE.CylinderGeometry(6.5, 9, 108, 18), ex, 2.2 + 54, ez);
    add('glassDark', new THREE.CylinderGeometry(16, 11, 14, 20), ex, 118, ez);
    add('white', new THREE.CylinderGeometry(9, 9, 11, 16), ex, 133, ez);
    add('steel', new THREE.CylinderGeometry(0.4, 1.6, 46, 8), ex, 160, ez, 0, 0, 0);
    addGlow(ex, 120, ez + 15, 0xffd9a0, 30, 0.5, null); addGlow(ex, 165, ez, 0xff3020, 9, 0.9, { speed: 1.8 });
    // cube houses
    for (let i = 0; i < 3; i++) { add('gold', new THREE.BoxGeometry(16, 16, 16), 500 + i * 19, 28, -1650 + i * 3, 0, 0.5, 0.68); add('concreteL', new THREE.CylinderGeometry(2, 2, 15, 6), 500 + i * 19, 8, -1650 + i * 3); }
  }

  function losangeles() {
    exclusions.push({ x: 470, z: -2060, r: 170 });
    // downtown towers
    const ux = 470, uz = -2060;
    const g = new THREE.CylinderGeometry(16, 19, 235, 24, 1, false); uvCyl(g, 5, 8); add('glassWarm', g, ux - 60, 2.2 + 117.5, uz);
    add('glassWarm', new THREE.CylinderGeometry(11, 15, 26, 20), ux - 60, 2.2 + 248, uz); add('glassWarm', new THREE.CylinderGeometry(6.5, 10, 18, 16), ux - 60, 2.2 + 270, uz);
    add('steel', new THREE.CylinderGeometry(0.3, 1.2, 44, 6), ux - 60, 2.2 + 300, uz); addGlow(ux - 60, 2.2 + 322, uz, 0xff3a24, 7.5, 0.9, { speed: 1.7 });
    add('glassBlue', boxU(42, 278, 40), ux + 22, 2.2 + 139, uz + 10);
    add('steel', new THREE.BoxGeometry(30, 5, 30), ux + 22, 2.2 + 280, uz + 10); add('steel', new THREE.CylinderGeometry(0.3, 1.2, 46, 6), ux + 22, 2.2 + 304, uz + 10); addGlow(ux + 22, 2.2 + 328, uz + 10, 0xff3a24, 7.5, 0.9, { speed: 1.7 });
    tower({ x: ux + 95, z: uz - 30, w: 34, d: 32, h: 210, style: 'officeDark', crown: 'step' });
    tower({ x: ux + 140, z: uz + 20, w: 30, d: 30, h: 168, style: 'glassBlue', crown: 'crown' });
    tower({ x: ux - 5, z: uz - 70, w: 30, d: 28, h: 150, style: 'office', crown: 'crown' });
    tower({ x: ux + 60, z: uz - 80, w: 32, d: 30, h: 188, style: 'glassTeal', crown: 'spire' });
    // palms
    const frondGeo = makeFrond();
    const palmSpots = [];
    for (let i = 0; i < 16; i++) palmSpots.push([-620 + i * 78 + rng() * 14, -655 - rng() * 55, 11 + rng() * 5]);
    for (let i = 0; i < 9; i++) palmSpots.push([148 + (i % 2) * 84 + (rng() - 0.5) * 6, -600 - i * 62, 13 + rng() * 6]);
    for (const [px, pz, ph] of palmSpots) addPalm(px, pz, ph, frondGeo);
    function boxU(w, h, d) { const g = new THREE.BoxGeometry(w, h, d); uvBox(g, w, h, d, 26, 46); return g; }
  }

  function makeFrond() {
    const segs = 7, pos = [], idx = [], uv = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs; const w = Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.95 + 0.12; const y = -Math.pow(t, 2.0) * 3.4 + t * 0.7; pos.push(0, y, t * 8.2, w, y - 0.35, t * 8.2, -w, y - 0.35, t * 8.2); }
    for (let i = 0; i < segs; i++) { const a = i * 3, b = (i + 1) * 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 2, a + 1, b + 2, a + 1, b + 1, b + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function addPalm(x, z, h, frondGeo) {
    // curved trunk
    const segs = 5; let px = x, py = 2.2, pz = z, lean = (rng() - 0.5) * 0.3, ang = rng() * TAU;
    for (let i = 0; i < segs; i++) {
      const sh = h / segs; const w = 0.55 - i * 0.06; const dx = Math.cos(ang) * lean * (i + 0.5) * 0.6;
      const g = new THREE.CylinderGeometry(w * 0.88, w, sh, 7); add('palmTrunk', g, px + dx * 0.4, py + sh / 2, pz + dx * 0.2, 0, 0, -lean * 0.22); px += dx; pz += dx * 0.5; py += sh * 0.98;
    }
    const nf = 10;
    for (let i = 0; i < nf; i++) { const a = (i / nf) * TAU + rng() * 0.4; const g = frondGeo.clone(); const droop = 0.32 + rng() * 0.4; add('palmLeaf', g, px, py, pz, 0, a, 0, 1, 1, 1); }
    const crown = new THREE.SphereGeometry(0.85, 8, 6); add('palmTrunk', crown, px, py + 0.1, pz);
  }

  function dubai() {
    exclusions.push({ x: 430, z: -2150, r: 170 }); exclusions.push({ x: 190, z: -1760, r: 120 });
    // Burj Khalifa
    const bx = 430, bz = -2150; let yb = 2.2; const segs = [[72, 78], [64, 66], [56, 58], [48, 54], [40, 50], [33, 46], [26, 42], [20, 38], [15, 34], [10, 30], [6, 22]];
    for (let i = 0; i < segs.length; i++) {
      const [w, h] = segs[i]; const hh = h * 1.62; const shrink = 1 - i * 0.015;
      for (let k = 0; k < 3; k++) { const g = new THREE.BoxGeometry(w * shrink, hh, w * 0.42); uvBox(g, w, hh, 12, 22, 42); add('glassTeal', g, bx, yb + hh / 2, bz + (i < 4 ? (k - 1) * 6 : 0), 0, k * (Math.PI / 3) + 0.52, 0); }
      yb += hh * 0.86;
    }
    add('steel', new THREE.CylinderGeometry(0.5, 2.6, 92, 8), bx, yb + 46, bz); addGlow(bx, yb + 94, bz, 0xfff0d0, 12, 0.85, { speed: 1.5 });
    addGlow(bx, 300, bz + 16, 0xbfe8ff, 44, 0.25, null); addGlow(bx, 520, bz + 8, 0xbfe8ff, 30, 0.28, null);
    // Burj Al Arab (sail)
    const sx = 175, sz = -1770; const baseY = 2.2;
    add('concreteL', new THREE.CylinderGeometry(34, 38, 4, 24), sx, 4.2, sz);
    add('white', new THREE.BoxGeometry(16, 172, 24), sx - 14, baseY + 86, sz, 0, 0, 0.085);
    const sail = new THREE.SphereGeometry(64, 28, 18, Math.PI * 0.52, Math.PI * 0.62, 0, Math.PI * 0.62);
    add('glassBlue', sail, sx - 2, baseY + 64, sz, 0, Math.PI * 0.02, 0, 0.86, 1.42, 1.18);
    add('white', new THREE.BoxGeometry(4, 148, 5), sx - 60, baseY + 6, sz + 16, 0, 0, 0.16); add('white', new THREE.BoxGeometry(4, 148, 5), sx - 60, baseY + 6, sz - 16, 0, 0, 0.16);
    add('white', new THREE.CylinderGeometry(13, 13, 1.8, 20), sx - 58, baseY + 128, sz, 0, 0, 0.15);
    addStrut('white', [sx - 52, baseY + 122, sz], [sx - 22, baseY + 170, sz], 2.2, 16);
    addGlow(sx - 8, baseY + 95, sz + 22, 0x7fd6ff, 46, 0.32, null); addGlow(sx - 58, baseY + 130, sz, 0x9ecbff, 26, 0.4, null);
    // Museum of the Future-like torus
    const mx = 560, mz = -1790; add('steel', new THREE.TorusGeometry(26, 7.5, 12, 28), mx, 24, mz, 0, 0.9, 0, 1, 1.25, 1); add('palmLeaf', new THREE.CylinderGeometry(22, 26, 12, 20), mx, 8, mz); addGlow(mx, 26, mz + 12, 0x9de8d8, 24, 0.35, null);
  }

  function sydney() {
    exclusions.push({ x: 330, z: -1600, r: 170 }); exclusions.push({ x: 300, z: -1740, r: 200 });
    // Opera House
    const ox = 330, oz = -1565;
    add('concreteL', new THREE.BoxGeometry(150, 8, 66), ox, 6.2, oz); add('stone', new THREE.BoxGeometry(168, 4, 78), ox, 3.2, oz);
    add('concreteL', new THREE.BoxGeometry(118, 16, 44), ox - 4, 16, oz - 6);
    const shellMat = mats.white;
    const shell = (x, z, s, ry, tilt, sy = 1.25) => { const g = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI, 0, Math.PI * 0.56); add('white', g, ox + x, 23 + s * 0.9 * sy, oz + z, 0.36, ry, tilt, s, s * sy, s * 1.05); };
    for (let i = 0; i < 4; i++) { const s = 15 + i * 3.6; shell(-58 + i * 28, 10 - i * 3, s, -0.35, 0.18, 1.3); }
    for (let i = 0; i < 4; i++) { const s = 12 + i * 3.2; shell(-44 + i * 27, -14, s, -0.35, 0.14, 1.25); }
    add('glassDark', new THREE.BoxGeometry(100, 12, 3), ox, 18, oz + 24);
    for (let i = 0; i < 5; i++) addGlow(ox - 50 + i * 24, 28, oz + 26, 0xfff2dc, 20, 0.35, null);
    // Harbour Bridge
    const bx = 300, bz = -1770, by = 46, span = 380;
    add('bridge', new THREE.BoxGeometry(span + 120, 5, 24), bx, by, bz);
    add('bridge', new THREE.BoxGeometry(span + 120, 1, 26), bx, by - 3, bz);
    for (const s of [-1, 1]) {
      const arch = new THREE.TorusGeometry(span / 2, 4.2, 8, 42, Math.PI); add('bridge', arch, bx, by, bz + s * 12, 0, 0, 0, 1, 0.52, 1);
      const arch2 = new THREE.TorusGeometry(span / 2 - 6, 3.0, 8, 42, Math.PI); add('bridge', arch2, bx, by, bz + s * 12, 0, 0, 0, 1, 0.44, 1);
      for (let i = 1; i < 16; i++) { const t = i / 16 * Math.PI; const ax = -Math.cos(t) * span / 2, ay = Math.sin(t) * span / 2 * 0.52; if (ay > 3) add('bridge', new THREE.BoxGeometry(0.7, ay, 0.7), bx + ax, by + ay / 2, bz + s * 12); }
      for (const ex of [-span / 2 - 30, span / 2 + 30]) { add('stone', new THREE.BoxGeometry(22, 62, 16), bx + ex, by + 14, bz + s * 12); add('stone', new THREE.BoxGeometry(16, 12, 16), bx + ex, by + 51, bz + s * 12); }
    }
    for (let i = -8; i <= 8; i++) addGlow(bx + i * 24, by + 20 + Math.sqrt(Math.max(0, 1 - Math.pow(i * 24 / (span / 2), 2))) * 62, bz + 14, 0xfff0d8, 13, 0.5, null);
    addGlow(bx, by + 112, bz, 0xff3a24, 8, 0.85, { speed: 1.6 });
  }

  function busan() {
    exclusions.push({ x: 350, z: -1760, r: 170 }); exclusions.push({ x: 560, z: -1900, r: 110 });
    // Gwangan bridge
    const bx = 360, bz = -1720, by = 40, half = 300;
    add('steel', new THREE.BoxGeometry(half * 2 + 160, 4.6, 24), bx, by, bz);
    add('concreteL', new THREE.BoxGeometry(half * 2 + 160, 1.2, 26), bx, by - 3, bz);
    const t1 = bx - 90, t2 = bx + 90;
    for (const tx of [t1, t2]) { for (const s of [-1, 1]) { add('white', new THREE.BoxGeometry(7, 118, 7), tx, by + 59, bz + s * 10); } add('white', new THREE.BoxGeometry(9, 6, 28), tx, by + 82, bz); add('white', new THREE.BoxGeometry(9, 6, 28), tx, by + 116, bz); addGlow(tx, by + 122, bz, 0xff4030, 8, 0.85, { speed: 1.5 }); }
    // main cable curve
    const pts = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20; let x, y; if (t < 0.18) { const k = t / 0.18; x = lerp(bx - half - 60, t1, k); y = lerp(by + 6, by + 118, k * k * (3 - 2 * k)); } else if (t < 0.82) { const k = (t - 0.18) / 0.64; x = lerp(t1, t2, k); y = by + 118 - Math.sin(k * Math.PI) * 44; } else { const k = (t - 0.82) / 0.18; x = lerp(t2, bx + half + 60, k); y = lerp(by + 118, by + 6, 1 - (1 - k) * (1 - k) * (3 - 2 * (1 - k))); } pts.push(new THREE.Vector3(x, y, bz)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    for (const s of [-1, 1]) {
      const tube = new THREE.TubeGeometry(curve, 64, 1.0, 6, false); add('white', tube, 0, 0, s * 10, 0, 0, 0);
      for (let i = 1; i < 24; i++) { const t = i / 24; const p = curve.getPoint(t); if (p.y > by + 6) add('steel', new THREE.BoxGeometry(0.55, p.y - by, 0.55), p.x, (p.y + by) / 2, bz + s * 10); }
    }
    const gcols = [0x5fe0ff, 0xffb347, 0xff6b9a, 0x9ef0a8, 0xc9a2ff];
    for (let i = 0; i < 18; i++) { const p = curve.getPoint(0.06 + i * 0.052); addGlow(p.x, p.y, bz + 12, gcols[i % gcols.length], 17, 0.55, null); }
    for (let i = 0; i < 6; i++) addGlow(bx - half + i * 120, by + 8, bz + 14, 0xffe6c0, 14, 0.5, null);
    // Haeundae-style tall residential towers
    for (let i = 0; i < 5; i++) tower({ x: 540 + i * 34 + (i % 2) * 14, z: -1930 - (i % 3) * 34, w: 28, d: 26, h: 190 + (i % 3) * 24, style: i % 2 ? 'glassBlue' : 'resWhite', crown: i % 2 ? 'crown' : 'step' });
  }

  function hamburg() {
    exclusions.push({ x: 350, z: -1640, r: 150 }); exclusions.push({ x: 260, z: -1740, r: 160 });
    // Elbphilharmonie
    const ex = 350, ez = -1625;
    add('brick', new THREE.BoxGeometry(128, 34, 62), ex, 2.2 + 17, ez);
    for (const zz of [-33, 33]) for (let i = 0; i < 12; i++) add('glassDark', new THREE.BoxGeometry(6, 10, 0.6), ex - 56 + i * 10.2, 22, ez + zz * 0.5);
    let yb = 36.2;
    const widths = [134, 130, 124, 116];
    for (let i = 0; i < widths.length; i++) {
      const w = widths[i]; const g = new THREE.BoxGeometry(w, 12.5, 66 - i * 2); uvBox(g, w, 12.5, 66, 24, 40); add('glassBlue', g, ex + (i % 2 ? 3 : -2), yb + 6.25, ez); yb += 12.2;
    }
    for (let i = 0; i < 7; i++) { const g = new THREE.CylinderGeometry(10, 10, 64, 16, 1, false, 0, Math.PI); add('archWhite', g, ex - 57 + i * 19, yb - 0.4, ez, Math.PI / 2, 0, Math.PI / 2, 1, 1, 0.72); }
    addGlow(ex, 66, ez + 36, 0xffdca0, 34, 0.35, null);
    // Köhlbrand bridge (cable-stayed)
    const kx = 300, kz = -1790, ky = 40;
    add('concreteL', new THREE.BoxGeometry(380, 4.4, 22), kx, ky, kz);
    for (let i = 0; i < 12; i++) add('concreteL', new THREE.BoxGeometry(5, 14, 16), kx - 175 + i * 32, ky - 8, kz);
    for (const s of [-1, 1]) {
      addStrut('steel', [kx - 16, ky, kz + s * 9], [kx, ky + 96, kz], 3.6, 3.6); addStrut('steel', [kx + 16, ky, kz + s * 9], [kx, ky + 96, kz], 3.6, 3.6);
      for (let i = 1; i <= 6; i++) { const ty = ky + 94 - i * 12; addStrut('steel', [kx, ty, kz], [kx - 22 - i * 22, ky + 2, kz + s * 8], 0.45, 0.45); addStrut('steel', [kx, ty, kz], [kx + 22 + i * 22, ky + 2, kz + s * 8], 0.45, 0.45); }
    }
    addGlow(kx, ky + 100, kz, 0xff3a24, 8, 0.85, { speed: 1.6 }); for (let i = 0; i < 6; i++) addGlow(kx - 150 + i * 60, ky + 8, kz + 12, 0xffe2b0, 16, 0.45, null);
    // St. Michaelis church
    const cx = 620, cz = -1830;
    add('concreteL', new THREE.BoxGeometry(26, 96, 26), cx, 2.2 + 48, cz);
    add('copper', new THREE.SphereGeometry(13, 16, 12), cx, 104, cz, 0, 0, 0, 1, 0.85, 1);
    add('copper', new THREE.CylinderGeometry(5.2, 10, 20, 10), cx, 124, cz); add('copper', new THREE.ConeGeometry(5.2, 24, 10), cx, 146, cz); add('gold', new THREE.CylinderGeometry(0.25, 0.35, 12, 6), cx, 164, cz);
    add('steel', new THREE.BoxGeometry(1.2, 4.5, 0.3), cx, 165.5, cz); addGlow(cx, 148, cz + 6, 0xe8c890, 20, 0.35, null);
    // Speicherstadt gabled brick warehouses near waterfront
    for (let i = 0; i < 7; i++) { const wx = -560 + i * 94, wz = -1120 - (i % 2) * 20; add('brick', new THREE.BoxGeometry(72, 24 + (i % 3) * 4, 34), wx, 2.2 + 13 + (i % 3) * 2, wz); add('dark', new THREE.ConeGeometry(48, 11, 4), wx, 2.2 + 27 + (i % 3) * 4 + 5, wz, 0, Math.PI / 4, 0, 1, 1, 0.5); }
    for (let i = 0; i < 6; i++) addGlow(-520 + i * 94, 12, -1100, 0xffcf8a, 22, 0.5, null);
  }

  // ---------- assemble
  if (landmarkBuilders[portDef.skyline]) landmarkBuilders[portDef.skyline]();
  genericSkyline();

  // merge batches
  for (const [key, list] of batches) {
    if (!list.length) continue;
    const merged = mergeGeometries(list, false); list.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key]); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; root.add(mesh);
  }

  // ---------- hills
  for (const hd of (portDef.hills || [])) {
    const nx = 80, nz = 8, W = hd.width, D = 1500; const pos = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / nz; const x = (u - 0.5) * W;
      const prof = Math.pow(0.5 + 0.5 * Math.sin(u * 7.3 + hd.seed) * 0.5 + fbm(u * 9, hd.seed, 4, hd.seed) * 0.9 - 0.28, 1.35) * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.55;
      const z = hd.z - D / 2 + v * D; const y = hd.h * clamp(prof, 0, 1.6) * Math.pow(Math.sin(Math.PI * v), 0.7);
      pos.push(x, y + 2, z);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: hd.color, roughness: 1, metalness: 0 })); m.frustumCulled = false; group.add(m);
  }

  // ---------- city lights (single points draw call)
  {
    const N = 420; const pos = new Float32Array(N * 3), col = new Float32Array(N * 3); const palette = [[1.0, 0.78, 0.48], [1.0, 0.88, 0.66], [0.62, 0.84, 1.0], [1.0, 0.52, 0.36], [0.85, 0.95, 1.0]];
    for (let i = 0; i < N; i++) {
      let x, z, y;
      if (i < 90) { x = -700 + rng() * 1500; z = -545 + (rng() - 0.5) * 16; y = 8; }
      else if (i < 140) { x = 186 + (rng() - 0.5) * 22; z = -570 - rng() * 640; y = 8; }
      else if (i < 190) { x = -680 + rng() * 1400; z = -690 - rng() * 70; y = 6; }
      else { const a = rng() * TAU, r = Math.sqrt(rng()); x = cityInfo.cx + Math.cos(a) * r * cityInfo.spread * 1.2; z = cityInfo.cz + Math.sin(a) * r * 520 - 40; y = 4 + rng() * 8; }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const c = palette[Math.floor(rng() * palette.length)]; const k = 0.5 + rng() * 0.5; col[i * 3] = c[0] * k; col[i * 3 + 1] = c[1] * k; col[i * 3 + 2] = c[2] * k;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ map: glowTex, size: 22, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, fog: false });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 4; root.add(pts);
    customEmissive.push({ __points: pts, mat });
  }

  function setNight(n) {
    for (const m of signMats) m.emissiveIntensity = n * 2.4;
    for (const m of customEmissive) { if (m.__points) m.mat.opacity = n * 0.85; else m.emissiveIntensity = n * (m.emissive && m.emissive.getHex() ? 1.9 : 0); }
  }
  return { setNight };
}
