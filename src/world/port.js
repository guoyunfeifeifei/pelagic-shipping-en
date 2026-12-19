// Harbor world: quay, terminal, yard, tank farm, gate, breakwater, lighthouses, channel buoys, city skyline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep, makeRng, hashString, TAU, DEG } from '../core/utils.js';
import {
  makeConcreteTexture, makeCityWindowStyles, makeCladdingTexture, makeHazardTexture, makeGlowTexture, makeTextTexture, makeRoadTexture,
  FONT_COND, FONT_DISP, FONT_BODY, FONT_MONO,
} from '../textures/textures.js';
import { buildCity } from './city.js';
import { CraneSystem } from './cranes.js';

export const HARBOR = {
  quayHalf: 650, apronZ1: -60, railZ: [-4, -24], laneZ: -34, berthZ: 23, berthX: 0, berthHeading: 90,
  breakZ: 640, gapHalf: 130, seaGateZ: 860, boundX: 1400, boundZ: 1500,
  speedup: 2.0, // arcade time-space compression inside the harbor
  outbound: [{ x: 160, z: 150 }, { x: 160, z: 330 }, { x: 65, z: 425 }, { x: 0, z: 520 }, { x: 0, z: 880 }],
  inbound: [{ x: 0, z: 600 }, { x: 0, z: 465 }, { x: 32, z: 372 }, { x: 72, z: 298 }, { x: 80, z: 250 }],
  berthTo: { x: 0, z: 23, heading: 90 }, berthFrom: { x: 80, z: 250, heading: 0 },
  unberthFrom: { x: 0, z: 23, heading: 90 }, unberthTo: { x: 0, z: 150, heading: 90 },
  unberthPath: [{ x: 0, z: 23, h: 90 }, { x: 0, z: 48, h: 90 }, { x: 0, z: 100, h: 90 }, { x: 0, z: 150, h: 90 }],
  berthPath: [{ x: 80, z: 250, h: 0 }, { x: 58, z: 205, h: 8 }, { x: 20, z: 152, h: 32 }, { x: -14, z: 104, h: 58 }, { x: -16, z: 58, h: 80 }, { x: 0, z: 23, h: 90 }],
};

class GeoBatch {
  constructor() { this.geos = []; }
  add(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m); this.geos.push(geo.index ? geo.toNonIndexed() : geo);
  }
  build(mat, parent, cast = false, receive = true) {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false); this.geos.forEach((x) => x.dispose()); this.geos = [];
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; parent.add(m); return m;
  }
}

function uvBox(geo, w, h, d, tileW = 24, tileH = 42) {
  const uv = geo.attributes.uv; const ru = Math.max(1, Math.round(w / tileW)), rd = Math.max(1, Math.round(d / tileW)), rv = Math.max(1, Math.round(h / tileH));
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i, u = uv.getX(k), v = uv.getY(k);
    if (f === 0 || f === 1) uv.setXY(k, u * rd, v * rv); else if (f === 4 || f === 5) uv.setXY(k, u * ru, v * rv); else uv.setXY(k, 0.004, 0.004);
  }
}

function makePoolTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.35, 'rgba(255,255,255,0.32)'); g.addColorStop(0.7, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Port {
  constructor(scene, cs, def, quality = 2) {
    this.scene = scene; this.cs = cs; this.def = def; this.quality = quality;
    this.group = new THREE.Group(); this.group.name = 'port-' + def.id; scene.add(this.group);
    this.glows = []; this.pools = []; this.beams = []; this.buoys = []; this.signMats = []; this.lanternMats = [];
    this._spriteCount = 0; this.dropUsed = 0;
    this._initTextures(); this._initMaterials();
    this._buildLand(); this._buildYard(); this._buildTerminal(); this._buildMasts(); this._buildBreakwater(); this._buildBuoys();
    this.city = buildCity({ group: this.group, portDef: def, winMats: this.winMats, addGlow: this.addGlow.bind(this), glowTex: this.tex.glow });
    this.cargo = new CraneSystem(this);
  }

  // ------------------------------------------------------------ textures & materials
  _initTextures() {
    const T = this.tex = {};
    T.apron = makeConcreteTexture({ base: [146, 144, 136], seed: 5, joints: 4 }); T.apron.repeat.set(30, 1.6);
    T.yard = makeConcreteTexture({ base: [116, 118, 112], seed: 9, joints: 3, stains: 1.2 }); T.yard.repeat.set(26, 11);
    T.quay = makeConcreteTexture({ base: [128, 128, 122], seed: 13, joints: 2, stains: 1.5 }); T.quay.repeat.set(40, 0.5);
    T.ground = makeConcreteTexture({ base: [98, 108, 94], seed: 17, joints: 1, stains: 0.5 }); T.ground.repeat.set(64, 36);
    T.road = makeRoadTexture();
    T.win = makeCityWindowStyles();
    T.cladA = makeCladdingTexture('#9aa2a6'); T.cladB = makeCladdingTexture('#71818d'); T.cladC = makeCladdingTexture('#b2a898');
    T.hazard = makeHazardTexture(); T.glow = makeGlowTexture(); T.pool = makePoolTexture();
  }

  _initMaterials() {
    const T = this.tex, M = this.mats = {};
    const std = (o) => new THREE.MeshStandardMaterial(o);
    M.concrete = std({ map: T.apron, roughness: 0.92, metalness: 0.02 });
    M.yard = std({ map: T.yard, roughness: 0.94, metalness: 0.02 });
    M.quay = std({ map: T.quay, roughness: 0.9, metalness: 0.02 });
    M.ground = std({ map: T.ground, roughness: 1, metalness: 0 });
    M.coping = std({ color: 0xb8b6ac, roughness: 0.86 });
    M.darkSteel = std({ color: 0x252b31, roughness: 0.5, metalness: 0.66 });
    M.steel = std({ color: 0x7c848a, roughness: 0.42, metalness: 0.76 });
    M.white = std({ color: 0xe8e7e1, roughness: 0.56, metalness: 0.08 });
    M.building = std({ color: 0xd7d5cd, roughness: 0.72, metalness: 0.05 });
    M.dark = std({ color: 0x2f353b, roughness: 0.65, metalness: 0.3 });
    M.roof = std({ color: 0x3f474e, roughness: 0.62, metalness: 0.42 });
    M.yellow = std({ color: 0xe0ac22, roughness: 0.5, metalness: 0.2 });
    M.rtgYellow = std({ color: 0xdca320, roughness: 0.5, metalness: 0.25 });
    M.rubber = std({ color: 0x14171a, roughness: 0.93, metalness: 0.02 });
    M.craneGlass = std({ color: 0x0c1a26, roughness: 0.1, metalness: 0.7, emissive: 0xffcf8a, emissiveIntensity: 0.2 });
    M.lampWarm = std({ color: 0x444444, emissive: 0xffd9a0, emissiveIntensity: 0.4 });
    M.lampRed = std({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 0.5 });
    M.hazard = std({ map: T.hazard, roughness: 0.6 });
    M.rock = std({ color: 0x6e6b64, roughness: 0.96, metalness: 0.02 });
    M.tankWhite = std({ color: 0xe6e4dc, roughness: 0.42, metalness: 0.28 });
    M.red = std({ color: 0xbf3a2c, roughness: 0.55, metalness: 0.1 });
    M.green = std({ color: 0x2f7d4f, roughness: 0.55, metalness: 0.1 });
    M.blue = std({ color: 0x25568d, roughness: 0.55, metalness: 0.2 });
    M.truckCab = std({ color: 0xe07a1f, roughness: 0.52, metalness: 0.2 });
    this.winMats = {};
    for (const key in T.win) {
      const s = T.win[key]; const glassy = key.startsWith('glass');
      this.winMats[key] = std({ map: s.map, emissiveMap: s.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: glassy ? 0.28 : 0.7, metalness: glassy ? 0.45 : 0.08 });
    }
  }

  addGlow(x, y, z, color, size, base = 1, blink = null) {
    const mat = new THREE.SpriteMaterial({ map: this.tex.glow, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.setScalar(size); this.group.add(sp);
    const g = { sp, base, blink, phase: this._spriteCount++ * 1.37 }; this.glows.push(g); return g;
  }
  addPool(x, z, size, color = 0xffc98a, base = 0.42, y = 2.27) {
    const mat = new THREE.MeshBasicMaterial({ map: this.tex.pool, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 2; this.group.add(m);
    this.pools.push({ mat, base }); return m;
  }

  // ------------------------------------------------------------ land & quay
  _buildLand() {
    const g = this.group, M = this.mats, H = HARBOR;
    const plane = (w, h, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); g.add(m); return m; };
    plane(1400, 60, M.concrete, 0, 2.2, -30);
    plane(1400, 560, M.yard, 0, 2.19, -340);
    plane(9000, 5600, M.ground, 0, 2.05, -3420);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1400, 14.4, 3.0), M.quay); wall.position.set(0, -5.0, -1.5); wall.receiveShadow = true; wall.matrixAutoUpdate = false; wall.updateMatrix(); g.add(wall);
    const cope = new THREE.Mesh(new THREE.BoxGeometry(1400, 0.5, 1.5), M.coping); cope.position.set(0, 2.0, 0.1); cope.receiveShadow = true; cope.matrixAutoUpdate = false; cope.updateMatrix(); g.add(cope);
    const line = new THREE.Mesh(new THREE.BoxGeometry(1380, 0.03, 0.28), M.yellow); line.position.set(0, 2.215, -2.75); line.matrixAutoUpdate = false; line.updateMatrix(); g.add(line);
    const fenders = new GeoBatch(), bollards = new GeoBatch();
    for (let x = -690; x <= 690; x += 13.8) {
      fenders.add(new THREE.CylinderGeometry(0.95, 0.95, 1.55, 14), x, 0.9, 0.95, Math.PI / 2, 0, 0);
      fenders.add(new THREE.BoxGeometry(0.5, 1.6, 0.6), x, 0.9, 0.15);
    }
    for (let x = -684; x <= 684; x += 18) for (const dx of [-0.5, 0.5]) {
      bollards.add(new THREE.CylinderGeometry(0.3, 0.34, 0.72, 10), x + dx, 2.56, -2.15);
      bollards.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 10), x + dx, 2.27, -2.15);
      bollards.add(new THREE.BoxGeometry(0.9, 0.12, 0.4), x + dx, 2.26, -2.15);
    }
    fenders.build(M.rubber, g, false, false); bollards.build(M.darkSteel, g, false, true);
    const rails = new GeoBatch();
    for (const rz of H.railZ) { rails.add(new THREE.BoxGeometry(1360, 0.22, 0.44), 0, 2.31, rz); rails.add(new THREE.BoxGeometry(1360, 0.1, 1.3), 0, 2.22, rz); }
    rails.build(M.steel, g, false, false);
    const marks = new GeoBatch();
    for (const mz of [-30.4, -37.6]) marks.add(new THREE.BoxGeometry(1200, 0.025, 0.22), 0, 2.22, mz);
    marks.add(new THREE.BoxGeometry(1200, 0.025, 0.18), 0, 2.22, -42.5);
    marks.build(M.yellow, g, false, false);
  }

  // ------------------------------------------------------------ container yard
  _buildYard() {
    const cs = this.cs, rng = makeRng(hashString(this.def.id) + 77);
    const rows = [-104, -131, -158, -185, -212, -239, -266, -293, -320];
    const leftCols = [], rightCols = [], extraCols = [];
    for (let i = 0; i < 13; i++) { leftCols.push(-392 + i * 14.6); rightCols.push(92 + i * 14.6); }
    for (let i = 0; i < 9; i++) extraCols.push(300 + i * 14.6);
    this.dropSlots = [];
    for (let i = 0; i < 6; i++) for (let t = 0; t < 2; t++) this.dropSlots.push({ x: 100 + i * 14.6, y: 3.615 + t * 2.62, z: -131 });
    const yBase = 3.615, pitch = 2.62;
    const heights = [1, 2, 2, 3, 3, 3, 4, 4, 4, 2, 1, 3, 2, 4, 3, 1, 2, 3, 2, 3];
    const put = (x, z, depth) => {
      const h = heights[Math.floor(rng() * heights.length)];
      for (let t = 0; t < h; t++) cs.alloc({ x, y: yBase + t * pitch, z: z + depth * 2.58, tile: cs.pickTile(rng), bright: rng.range(0.86, 1.0) });
    };
    for (const zRow of rows) {
      for (const x of leftCols) { if (rng() < 0.12) continue; put(x, zRow, 0); if (rng() < 0.86) put(x, zRow, 1); }
      for (const x of rightCols) {
        if (zRow === -131 && x > 88 && x < 186) continue;
        if (rng() < 0.12) continue; put(x, zRow, 0); if (rng() < 0.86) put(x, zRow, 1);
      }
      if (zRow <= -239) for (const x of extraCols) { if (rng() < 0.15) continue; put(x, zRow, 0); if (rng() < 0.8) put(x, zRow, 1); }
    }
    const tr = new GeoBatch();
    for (let i = 0; i < 12; i++) {
      const x = -470 + i * 15.2, z = -440 + (i % 2) * 4;
      tr.add(new THREE.BoxGeometry(12.6, 0.5, 2.55), x, 6.15, z);
      for (const dx of [-4.2, 4.2]) for (const dz of [-1.1, 1.1]) tr.add(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 10), x + dx, 3.2, z + dz, Math.PI / 2, 0, 0);
    }
    tr.build(this.mats.darkSteel, this.group, false, true);
  }

  // ------------------------------------------------------------ terminal buildings, warehouses, tank farm, gate
  _buildTerminal() {
    const g = this.group, M = this.mats, def = this.def;
    const addWarehouse = (x, z, w, h, d, tex, cn, en) => {
      const t = tex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(2, w / 8.5), Math.max(1, h / 8.5));
      const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.58, metalness: 0.32 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); box.position.set(x, 2.2 + h / 2, z); box.receiveShadow = true; g.add(box);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.8, 0.9, d + 1.8), M.roof); roof.position.set(x, 2.2 + h + 0.3, z); g.add(roof);
      for (const k of [-1, 0, 1]) { const mon = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, 1.9, d * 0.44), M.building); mon.position.set(x + k * w * 0.29, 2.2 + h + 1.6, z); g.add(mon); const mr = new THREE.Mesh(new THREE.BoxGeometry(w * 0.21, 0.3, d * 0.48), M.roof); mr.position.set(x + k * w * 0.29, 2.2 + h + 2.65, z); g.add(mr); }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 1.0, 0.5, 6.0), M.coping); canopy.position.set(x, 10.0, z + d / 2 + 2.8); g.add(canopy);
      const cols = new GeoBatch(), doors = new GeoBatch(), lamps = new GeoBatch(), glowPos = [];
      const nDock = 8;
      for (let k = 0; k < nDock; k++) {
        const dx = x - w / 2 + 14 + k * ((w - 28) / (nDock - 1));
        doors.add(new THREE.BoxGeometry(5.4, 5.6, 0.35), dx, 2.2 + 2.8, z + d / 2 + 0.18);
        doors.add(new THREE.BoxGeometry(6.1, 0.35, 0.5), dx, 2.2 + 5.7, z + d / 2 + 0.25);
        if (k % 2 === 0) cols.add(new THREE.BoxGeometry(0.55, 7.5, 0.55), dx - 4.2, 6.45, z + d / 2 + 5.4);
      }
      cols.add(new THREE.BoxGeometry(w, 0.4, 0.45), x, 10.4, z + d / 2 + 5.5);
      for (let k = 0; k < 4; k++) { const lx = x - w * 0.36 + k * w * 0.24; lamps.add(new THREE.BoxGeometry(2.4, 0.22, 0.5), lx, 9.7, z + d / 2 + 3.4); glowPos.push(lx); }
      cols.build(M.building, g, false, true); doors.build(M.dark, g, false, true); lamps.build(M.lampWarm, g, false, false);
      for (const lx of glowPos) this.addGlow(lx, 9.4, z + d / 2 + 5.2, 0xffd8a4, 22, 0.8);
      this.addPool(x, z + d / 2 + 8, Math.min(w * 0.86, 120), 0xffc98a, 0.32);
      const txt = makeTextTexture({ w: 2048, h: 256, transparent: true, lines: [
        { text: cn + '  ·  ' + en, size: 104, weight: 700, font: FONT_BODY, color: '#f2f4f4', x: 1024, y: 96, spacing: 2, stroke: { color: 'rgba(0,0,0,0.35)', width: 5 } },
        { text: def.terminalEn, size: 50, weight: 600, font: FONT_COND, color: '#ffffff', x: 1024, y: 200, spacing: 8, alpha: 0.9 },
      ] });
      const sm = new THREE.MeshStandardMaterial({ map: txt, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.56, w * 0.56 * 256 / 2048), sm); sign.position.set(x, 2.2 + h * 0.7, z + d / 2 + 0.35); g.add(sign);
    };
    addWarehouse(-380, -494, 180, 24, 44, this.tex.cladA, 'Pelagic Logistics', 'PELAGIC LOGISTICS');
    addWarehouse(-160, -494, 140, 21, 38, this.tex.cladB, 'Global Reefer', 'GLOBAL REEFER');
    addWarehouse(98, -496, 152, 22, 40, this.tex.cladC, 'Bonded Terminal', 'BONDED TERMINAL');

    const addWinBox = (x, y, z, w, h, d, styleKey, tileW = 24, tileH = 42) => {
      const geo = new THREE.BoxGeometry(w, h, d); uvBox(geo, w, h, d, tileW, tileH);
      const m = new THREE.Mesh(geo, this.winMats[styleKey]); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m;
    };
    addWinBox(-380, 2.2 + 8.5, -562, 74, 17, 30, 'office');
    const adminRoof = new THREE.Mesh(new THREE.BoxGeometry(76, 0.8, 32), M.roof); adminRoof.position.set(-380, 2.2 + 17.3, -562); g.add(adminRoof);
    const adminSign = makeTextTexture({ w: 1536, h: 160, transparent: true, lines: [{ text: 'PELAGIC PORTS  ·  ' + def.terminal, size: 72, weight: 700, font: FONT_BODY, color: '#ffffff', x: 768, y: 84, spacing: 2 }] });
    const asm = new THREE.MeshStandardMaterial({ map: adminSign, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
    const as = new THREE.Mesh(new THREE.PlaneGeometry(40, 40 * 160 / 1536), asm); as.position.set(-380, 2.2 + 17.9, -546.5); g.add(as);

    // control tower
    addWinBox(448, 2.2 + 6.5, -506, 54, 13, 34, 'officeDark');
    const ctr = new GeoBatch();
    ctr.add(new THREE.CylinderGeometry(3.3, 4.6, 40, 18), 448, 2.2 + 13 + 20, -506);
    ctr.add(new THREE.CylinderGeometry(5.6, 4.0, 2.2, 18), 448, 53.2, -506);
    ctr.add(new THREE.CylinderGeometry(9.6, 9.0, 1.0, 20), 448, 60.3, -506);
    ctr.add(new THREE.CylinderGeometry(0.22, 0.34, 16, 8), 468, 62, -496);
    ctr.add(new THREE.BoxGeometry(26, 0.9, 0.9), 458, 64, -496);
    ctr.build(M.building, g, false, true);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 5.6, 6.6, 20), M.craneGlass); cab.position.set(448, 56.8, -506); g.add(cab);
    this.addGlow(448, 57, -498, 0xffdca8, 46, 0.6); this.addGlow(468, 70.5, -496, 0xff3020, 7, 1.0, { speed: 1.8 });
    const cabRing = new THREE.Mesh(new THREE.CylinderGeometry(9.25, 9.25, 0.35, 20, 1, true), M.lampWarm); cabRing.position.set(448, 53.8, -506); g.add(cabRing);

    // tank farm
    const tank = new GeoBatch(), tankTrim = new GeoBatch();
    const tankPos = [[-742, -150], [-688, -150], [-634, -150], [-580, -150], [-742, -214], [-688, -214], [-634, -214], [-580, -214]];
    for (const [tx, tz] of tankPos) {
      tank.add(new THREE.CylinderGeometry(13, 13, 16, 26), tx, 10.2, tz);
      tank.add(new THREE.SphereGeometry(13, 24, 10, 0, TAU, 0, Math.PI / 2), tx, 18.2, tz);
      tankTrim.add(new THREE.CylinderGeometry(13.25, 13.4, 1.0, 26), tx, 2.7, tz);
      tankTrim.add(new THREE.TorusGeometry(13.05, 0.12, 5, 30), tx, 18.3, tz, Math.PI / 2, 0, 0);
      tankTrim.add(new THREE.BoxGeometry(0.5, 16, 0.16), tx + 13.15, 10.2, tz + 1.6);
      tankTrim.add(new THREE.CylinderGeometry(0.9, 0.9, 0.8, 10), tx, 31.7, tz);
    }
    for (const [sx, sz] of [[-710, -300], [-640, -300]]) {
      tank.add(new THREE.SphereGeometry(9.5, 22, 14), sx, 21, sz);
      tankTrim.add(new THREE.TorusGeometry(9.55, 0.16, 5, 24), sx, 21, sz, Math.PI / 2, 0, 0);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; tankTrim.add(new THREE.CylinderGeometry(0.5, 0.5, 12.5, 8), sx + Math.cos(a) * 6.8, 8.5, sz + Math.sin(a) * 6.8); }
    }
    tank.build(M.tankWhite, g, false, true); tankTrim.build(M.steel, g, false, true);
    const bund = new GeoBatch();
    bund.add(new THREE.BoxGeometry(248, 2.4, 1.2), -664, 3.4, -112); bund.add(new THREE.BoxGeometry(248, 2.4, 1.2), -664, 3.4, -252);
    bund.add(new THREE.BoxGeometry(1.2, 2.4, 140), -788, 3.4, -182); bund.add(new THREE.BoxGeometry(1.2, 2.4, 140), -540, 3.4, -182);
    bund.build(M.coping, g, false, true);
    const pipes = new GeoBatch();
    for (const dx of [-1.2, 0, 1.2]) pipes.add(new THREE.CylinderGeometry(0.32, 0.32, 260, 8), -536 + dx, 3.6, -180, Math.PI / 2, 0, 0);
    pipes.build(M.steel, g, false, true);

    // gate complex + roads
    const roadMat = (len) => { const t = this.tex.road.clone(); t.needsUpdate = true; t.repeat.set(1, len / 26); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.86 }); };
    const strip = (cx, cz, length, width, alongX) => {
      const geo = new THREE.PlaneGeometry(width, length, 1, 1); geo.rotateX(-Math.PI / 2); if (alongX) geo.rotateY(Math.PI / 2);
      const m = new THREE.Mesh(geo, roadMat(length)); m.position.set(cx, 2.245, cz); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); g.add(m); return m;
    };
    strip(0, -548, 1400, 18, true);
    strip(250, -1100, 1100, 18, false);
    strip(250, -566, 26, 15, false);
    const gate = new GeoBatch();
    gate.add(new THREE.BoxGeometry(116, 1.2, 26), 250, 11.4, -552);
    gate.add(new THREE.BoxGeometry(118, 2.6, 0.9), 250, 11.5, -539.2);
    for (const gx of [192, 230.5, 269.5, 308]) for (const gz of [-540.5, -563.5]) gate.add(new THREE.BoxGeometry(1.3, 9.2, 1.3), gx, 6.8, gz);
    for (let k = 0; k < 5; k++) { gate.add(new THREE.BoxGeometry(3.2, 3.1, 6.4), 206 + k * 22, 3.75, -552); gate.add(new THREE.BoxGeometry(3.5, 0.22, 6.8), 206 + k * 22, 5.4, -552); }
    gate.build(M.building, g, false, true);
    const gGlass = new GeoBatch(), gLamps = new GeoBatch(), gArms = new GeoBatch();
    for (let k = 0; k < 5; k++) {
      gGlass.add(new THREE.BoxGeometry(3.3, 1.3, 5.8), 206 + k * 22, 4.3, -552);
      gArms.add(new THREE.BoxGeometry(0.16, 0.16, 5.2), 206 + k * 22 + 4.2, 4.6, -547.5);
      for (const dz of [-4, 3]) gLamps.add(new THREE.BoxGeometry(1.8, 0.22, 0.6), 206 + k * 22, 10.65, -552 + dz * 2.4);
    }
    gGlass.build(M.craneGlass, g, false, false); gLamps.build(M.lampWarm, g, false, false); gArms.build(M.yellow, g, false, false);
    for (let k = 0; k < 5; k++) this.addGlow(206 + k * 22, 10.3, -548, 0xffd9a6, 20, 0.75);
    this.addPool(250, -544, 130, 0xffc98a, 0.34);
    const gTex = makeTextTexture({ w: 2048, h: 160, bg: 'rgba(8,22,36,0.92)', lines: [
      { text: def.name + ' · ' + def.terminal.split(' · ')[0] + '    ' + def.en, size: 72, weight: 700, font: FONT_BODY, color: '#ffffff', x: 1024, y: 68, spacing: 3 },
      { text: def.terminalEn, size: 32, weight: 600, font: FONT_COND, color: '#7fd8e6', x: 1024, y: 132, spacing: 8 },
    ] });
    const gMat = new THREE.MeshStandardMaterial({ map: gTex, emissiveMap: gTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.6 });
    this.signMats.push({ mat: gMat, base: 0.85 });
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(56, 56 * 160 / 2048), gMat); gs.position.set(250, 11.5, -538.7); g.add(gs);

    const misc = new GeoBatch(), yel = new GeoBatch();
    for (const [rx, rz, ang] of [[150, -92, 0.5], [-235, -96, -0.8], [215, -250, 2.2]]) {
      yel.add(new THREE.BoxGeometry(9, 2.8, 3.6), rx, 3.9, rz, 0, ang, 0);
      yel.add(new THREE.BoxGeometry(0.8, 0.8, 10), rx + Math.sin(ang) * 4, 6.5, rz + Math.cos(ang) * 4, -0.45, ang, 0);
      misc.add(new THREE.BoxGeometry(4.5, 2.2, 3.2), rx - Math.cos(ang) * 4, 3.6, rz + Math.sin(ang) * 4, 0, ang, 0);
    }
    yel.build(M.yellow, g, false, true); misc.build(M.darkSteel, g, false, true);
  }

  // ------------------------------------------------------------ light masts
  _buildMasts() {
    const M = this.mats, g = this.group, poles = new GeoBatch(), lamps = new GeoBatch();
    const masts = [];
    for (let x = -500; x <= 500; x += 50) masts.push([x, -29.8, 34]);
    for (const z of [-92, -178, -264, -344]) for (let x = -330; x <= 430; x += 108) masts.push([x + (z === -178 || z === -344 ? 54 : 0), z, 36]);
    for (const [x, z, h] of masts) {
      poles.add(new THREE.CylinderGeometry(0.2, 0.32, h, 8), x, 2.2 + h / 2, z);
      poles.add(new THREE.CylinderGeometry(0.5, 0.62, 1.2, 8), x, 2.8, z);
      poles.add(new THREE.BoxGeometry(7.8, 0.36, 0.42), x, 2.2 + h - 0.2, z);
      poles.add(new THREE.BoxGeometry(4.6, 0.26, 0.32), x, 2.2 + h + 0.4, z);
      for (const dx of [-3.2, -1.4, 1.4, 3.2]) lamps.add(new THREE.BoxGeometry(0.85, 0.3, 0.6), x + dx, 2.2 + h - 0.55, z);
      this.addGlow(x, 2.2 + h - 0.9, z, 0xffd9a6, 24, 0.85);
      this.addPool(x, z + 2.5, 62, 0xffc98a, 0.36, z < -60 ? 2.26 : 2.262);
    }
    poles.build(M.steel, g, false, true); lamps.build(M.lampWarm, g, false, false);
  }

  // ------------------------------------------------------------ breakwater + lighthouses
  _buildBreakwater() {
    const M = this.mats, g = this.group, H = HARBOR, zc = H.breakZ;
    const rng = makeRng(4242 + zc);
    const rockInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M.rock, 560);
    rockInst.frustumCulled = false; g.add(rockInst);
    const dummy = new THREE.Object3D(); const color = new THREE.Color(); let ri = 0;
    for (const side of [-1, 1]) {
      const xa = side * (H.gapHalf + 14), xb = side * 1680;
      const segsX = 36, zoff = [-34, -23, -9.5, 9.5, 23, 34], ys = [-3.0, 3.4, 8.4, 8.4, 3.4, -3.0];
      const pos = [], idx = [], col = [];
      for (let i = 0; i <= segsX; i++) {
        const t = i / segsX, x = lerp(xa, xb, t);
        for (let j = 0; j < zoff.length; j++) {
          const jz = (j === 0 || j === zoff.length - 1) ? 0 : (rng() - 0.5) * 2.2, jy = (j === 0 || j === zoff.length - 1) ? 0 : (rng() - 0.5) * 1.0;
          pos.push(x, ys[j] + jy, zc + zoff[j] + jz);
          const c = 0.2 + rng() * 0.08; col.push(c * 1.08, c * 0.98, c * 0.86);
        }
      }
      for (let i = 0; i < segsX; i++) for (let j = 0; j < zoff.length - 1; j++) {
        const a = i * 6 + j, b = a + 1, c = a + 6, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.02, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false; g.add(mesh);
      if (!this.bwMat) { this.bwMat = new THREE.MeshStandardMaterial({ color: 0x7d7a71, roughness: 0.9, metalness: 0.03 }); this.bwDark = new THREE.MeshStandardMaterial({ color: 0x5d5b55, roughness: 0.95, metalness: 0.02 }); }
      const crown = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(xb - xa), 0.45, 12), this.bwMat); crown.position.set((xa + xb) / 2, 8.45, zc); g.add(crown);
      const headX = side * (H.gapHalf + 16);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(19, 22, 11.5, 28), this.bwDark); head.position.set(headX, 3.1, zc); g.add(head);
      const headTop = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.8, 0.6, 28), this.bwMat); headTop.position.set(headX, 8.95, zc); g.add(headTop);
      this._makeLighthouse(side * (H.gapHalf + 20), 9.0, zc - 2, side);
      for (let k = 0; k < 280 && ri < 560; k++) {
        const x = side * (H.gapHalf + 40 + Math.pow(rng(), 0.85) * 1150);
        const sgn = rng() < 0.5 ? -1 : 1; const off = 10.5 + rng() * 22; const z = zc + sgn * off;
        const baseY = 8.4 - (off - 9.5) * 0.44;
        const s = 1.2 + rng() * 2.4;
        dummy.position.set(x, baseY + s * 0.2 + (rng() - 0.5), z); dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3); dummy.scale.set(s * (0.8 + rng() * 0.5), s * (0.6 + rng() * 0.4), s * (0.8 + rng() * 0.5)); dummy.updateMatrix();
        rockInst.setMatrixAt(ri, dummy.matrix); const v = 0.62 + rng() * 0.3; color.setRGB(v * 0.62, v * 0.6, v * 0.56); rockInst.setColorAt(ri, color); ri++;
      }
    }
    rockInst.count = ri; rockInst.instanceMatrix.needsUpdate = true; if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  }

  _makeLighthouse(x, yBase, z, side) {
    const M = this.mats; const towerH = 34;
    const lg = new THREE.Group(); lg.position.set(x, yBase, z); this.group.add(lg);
    const white = new GeoBatch(), red = new GeoBatch(), trim = new GeoBatch();
    white.add(new THREE.CylinderGeometry(2.6, 3.9, towerH, 20), 0, towerH / 2, 0);
    red.add(new THREE.CylinderGeometry(2.9, 3.15, 5.2, 20), 0, 19.5, 0);
    red.add(new THREE.CylinderGeometry(2.68, 2.8, 3.6, 20), 0, 30.6, 0);
    trim.add(new THREE.CylinderGeometry(5.4, 5.8, 3.2, 20), 0, 1.6, 0);
    trim.add(new THREE.CylinderGeometry(4.1, 4.3, 0.6, 20), 0, towerH + 0.3, 0);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; trim.add(new THREE.BoxGeometry(0.09, 1.1, 0.09), Math.cos(a) * 3.95, towerH + 1.1, Math.sin(a) * 3.95); }
    trim.add(new THREE.TorusGeometry(3.95, 0.07, 6, 28), 0, towerH + 1.65, 0, Math.PI / 2, 0, 0);
    trim.add(new THREE.BoxGeometry(0.6, 1.2, 0.2), 0, 5.6, 3.68); trim.add(new THREE.BoxGeometry(0.6, 1.2, 0.2), 0, 12.0, 3.34); trim.add(new THREE.BoxGeometry(0.6, 1.2, 0.2), 0, 24.0, 2.94);
    red.add(new THREE.SphereGeometry(2.75, 16, 8, 0, TAU, 0, Math.PI / 2), 0, towerH + 3.75, 0);
    trim.add(new THREE.CylinderGeometry(0.14, 0.2, 3.4, 8), 0, towerH + 7.4, 0);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; trim.add(new THREE.BoxGeometry(0.12, 3.2, 0.12), Math.cos(a) * 2.2, towerH + 2.2, Math.sin(a) * 2.2); }
    white.build(new THREE.MeshStandardMaterial({ color: 0xeeece4, roughness: 0.55 }), lg, false, false);
    red.build(M.red, lg, false, false); trim.build(M.darkSteel, lg, false, false);
    const lmat = new THREE.MeshStandardMaterial({ color: 0xffe9b8, emissive: 0xffd27a, emissiveIntensity: 2.0, roughness: 0.3, metalness: 0.15 });
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 3.2, 16), lmat); lantern.position.set(0, towerH + 2.2, 0); lg.add(lantern);
    this.lanternMats.push(lmat);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const bgeo = new THREE.ConeGeometry(7, 130, 20, 1, true); bgeo.translate(0, -65, 0); bgeo.rotateZ(-Math.PI / 2);
    const pivot = new THREE.Group(); pivot.position.set(0, towerH + 2.2, 0); lg.add(pivot);
    const b1 = new THREE.Mesh(bgeo, beamMat); pivot.add(b1);
    const b2 = new THREE.Mesh(bgeo, beamMat); b2.rotation.y = Math.PI; pivot.add(b2);
    this.beams.push({ pivot, mat: beamMat, offset: side > 0 ? 0 : 1.5 });
    this.addGlow(x, yBase + towerH + 2.3, z, 0xffe1a8, 44, 0.95);
  }

  _buildBuoys() {
    const M = this.mats, g = this.group;
    const makeBuoyGeo = (isRed) => {
      const b = new GeoBatch();
      b.add(new THREE.CylinderGeometry(2.5, 2.9, 1.6, 14), 0, 0.3, 0);
      b.add(new THREE.CylinderGeometry(0.55, 0.95, 3.2, 10), 0, 2.6, 0);
      b.add(new THREE.CylinderGeometry(1.9, 2.1, 0.3, 14), 0, 1.25, 0);
      if (isRed) { b.add(new THREE.CylinderGeometry(1.35, 1.35, 2.3, 14), 0, 5.2, 0); b.add(new THREE.ConeGeometry(1.42, 0.7, 14), 0, 6.7, 0); }
      else { b.add(new THREE.ConeGeometry(1.55, 2.7, 14), 0, 5.35, 0); b.add(new THREE.CylinderGeometry(1.7, 1.7, 0.25, 14), 0, 3.95, 0); }
      b.add(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 6), 0, 7.35, 0);
      return mergeGeometries(b.geos, false);
    };
    const redGeo = makeBuoyGeo(true), greenGeo = makeBuoyGeo(false);
    const defs = [];
    for (let i = 0; i < 6; i++) { const z = 230 + i * 68; defs.push({ x: 60, z, red: true }); defs.push({ x: -60, z, red: false }); }
    for (let i = 0; i < 3; i++) { const z = 760 + i * 82; defs.push({ x: 112, z, red: true }); defs.push({ x: -112, z, red: false }); }
    const nRed = defs.filter((d) => d.red).length, nGreen = defs.length - nRed;
    const redIM = new THREE.InstancedMesh(redGeo, M.red, nRed), greenIM = new THREE.InstancedMesh(greenGeo, M.green, nGreen);
    redIM.frustumCulled = greenIM.frustumCulled = false; g.add(redIM, greenIM);
    let ir = 0, ig = 0;
    defs.forEach((d, idx) => {
      const mat = new THREE.SpriteMaterial({ map: this.tex.glow, color: d.red ? 0xff3a26 : 0x2cff7c, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(mat); sp.scale.setScalar(7.5); sp.position.set(d.x, 8, d.z); g.add(sp);
      this.buoys.push({ ...d, idx, im: d.red ? redIM : greenIM, inst: d.red ? ir++ : ig++, sp });
    });
    this.buoyMeshes = [redIM, greenIM];
  }

  // ------------------------------------------------------------ per-frame update
  update(dt, time, opts = {}) {
    const night = opts.night ?? 0, ocean = opts.ocean;
    for (const gl of this.glows) {
      let o = night * gl.base * 0.68;
      if (gl.blink) { const s = Math.sin(time * gl.blink.speed * Math.PI + gl.phase); o *= s > -0.15 ? 1 : 0.04; }
      gl.sp.material.opacity = o; gl.sp.visible = o > 0.008;
    }
    for (const p of this.pools) p.mat.opacity = night * p.base * 0.85;
    for (const b of this.beams) { b.pivot.rotation.y = time * 0.42 + b.offset; b.mat.opacity = night * 0.11; b.pivot.visible = night > 0.03; }
    for (const m of this.lanternMats) m.emissiveIntensity = 0.4 + night * 3.5;
    for (const s of this.signMats) s.mat.emissiveIntensity = night * s.base;
    for (const k in this.winMats) this.winMats[k].emissiveIntensity = night * 1.55;
    this.mats.craneGlass.emissiveIntensity = 0.18 + night * 1.6;
    this.mats.lampWarm.emissiveIntensity = 0.45 + night * 6.0;
    this.mats.lampRed.emissiveIntensity = 0.5 + night * 6.0;
    if (this.city) this.city.setNight(night);
    if (ocean) {
      const dummy = new THREE.Object3D();
      for (const b of this.buoys) {
        const h = ocean.heightAt(b.x, b.z);
        const hx = ocean.heightAt(b.x + 3, b.z) - ocean.heightAt(b.x - 3, b.z);
        const hz = ocean.heightAt(b.x, b.z + 3) - ocean.heightAt(b.x, b.z - 3);
        dummy.position.set(b.x, h + 0.25, b.z); dummy.rotation.set(hz * 0.55, b.idx * 0.7, -hx * 0.55); dummy.scale.setScalar(1); dummy.updateMatrix();
        b.im.setMatrixAt(b.inst, dummy.matrix);
        b.sp.position.set(b.x, h + 8.5, b.z);
        const on = Math.sin(time * 1.7 + b.idx * 1.13) > 0.15;
        const op = 0.08 + night * (on ? 0.95 : 0.05); b.sp.material.opacity = op; b.sp.visible = op > 0.02;
      }
      for (const im of this.buoyMeshes) im.instanceMatrix.needsUpdate = true;
    }
    if (this.cargo) this.cargo.update(dt, time, night);
  }

  dispose() {
    this.scene.remove(this.group);
    const disposed = new Set();
    this.group.traverse((o) => {
      if (o.geometry && !disposed.has(o.geometry)) { disposed.add(o.geometry); o.geometry.dispose(); }
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) { if (m && !disposed.has(m)) { disposed.add(m); if (m.map && !disposed.has(m.map)) { disposed.add(m.map); m.map.dispose(); } if (m.emissiveMap && !disposed.has(m.emissiveMap)) { disposed.add(m.emissiveMap); m.emissiveMap.dispose(); } m.dispose(); } }
    });
  }
}
