// Procedural Panamax container vessel "MV PELAGIC HORIZON"
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smoothstep, TAU, DEG, lerp } from '../core/utils.js';
import { makeTextTexture, makeAccommodationTextures, makeDraftMarksTexture, makePlimsollTexture, makeFlagTexture, makeGlowTexture, makeSoftCircle, makeDeckTexture, FONT_COND, FONT_DISP, FONT_BODY } from '../textures/textures.js';

export const SHIP_DIMS = { length: 186, beam: 30, draft: 9.6, deckY: 11.2 };

export const BAY_X = [-50, -35, -20, -5, 10, 25, 40, 55];
export const ROW_Z = [-6.40, -3.84, -1.28, 1.28, 3.84, 6.40];
export const TIER_Y = [13.595, 16.215, 18.835, 21.455];

// Loading order: bottom tier first, outer rows then inner rows, bays from the centre outwards
export const CARGO_SLOTS = [];
{
  const bayOrder = [3, 4, 2, 5, 1, 6, 0, 7], rowOrder = [0, 5, 1, 4, 2, 3];
  for (const tier of [0, 1, 2, 3]) for (const r of rowOrder) for (const b of bayOrder) {
    CARGO_SLOTS.push({ x: BAY_X[b], y: TIER_Y[tier], z: ROW_Z[r], bay: b, tier, row: r });
  }
}

// ---------------- hull lines
export function bDeck(x) {
  if (x <= 42) { const t = clamp((-x - 78) / 15, 0, 1); return 15 - 1.45 * t * t; }
  const s = clamp((x - 42) / 51, 0, 1);
  return 15 * Math.pow(Math.max(0, 1 - Math.pow(s, 2.3)), 0.75) + 0.22 * (1 - s);
}
export function keelYf(x) { if (x <= 52) return -9.6; const t = clamp((x - 52) / 41, 0, 1); return -9.6 + 10.0 * t * t; }
export function deckYf(x) { return 11.2 + 1.5 * smoothstep(46, 84, x) + 0.25 * (1 - smoothstep(-93, -40, x)); }
export function sectionW(x, y) {
  const yD = deckYf(x), yK = keelYf(x), bD = bDeck(x);
  if (y >= yD) return bD;
  const u = clamp((yD - y) / (yD - yK), 0, 1);
  const bK = Math.min(3.0, bD * 0.38);
  return bK + (bD - bK) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 0.62);
}

class Batch {
  constructor() { this.geos = []; }
  add(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m);
    this.geos.push(geo.index ? geo.toNonIndexed() : geo);
  }
  build(mat, parent, cast = true, receive = true) {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false);
    this.geos.forEach((x) => x.dispose()); this.geos = [];
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = cast; mesh.receiveShadow = receive; parent.add(mesh); return mesh;
  }
}

function hullDecalGeo(x0, x1, y0, y1, side, uSegs = 20, vSegs = 3, offset = 0.09) {
  const pos = [], uv = [], idx = [];
  for (let a = 0; a <= uSegs; a++) {
    const u = a / uSegs;
    const x = side > 0 ? lerp(x0, x1, u) : lerp(x1, x0, u);
    for (let b = 0; b <= vSegs; b++) {
      const v = b / vSegs; const y = lerp(y0, y1, v);
      pos.push(x, y, side * (sectionW(x, y) + offset)); uv.push(u, v);
    }
  }
  for (let a = 0; a < uSegs; a++) for (let b = 0; b < vSegs; b++) {
    const i0 = a * (vSegs + 1) + b, i1 = (a + 1) * (vSegs + 1) + b, i2 = i1 + 1, i3 = i0 + 1;
    idx.push(i0, i1, i3, i1, i2, i3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function createShip(scene) {
  const root = new THREE.Group(); root.name = 'shipRoot';
  const tilt = new THREE.Group(); root.add(tilt); scene.add(root);
  const model = new THREE.Group(); tilt.add(model);

  // ---------------- materials
  // DoubleSide keeps the hull watertight from every viewing angle, even at grazing angles or when the camera dips near the waterline.
  const red = new THREE.MeshPhysicalMaterial({ color: 0x7e2f22, roughness: 0.72, metalness: 0.1, clearcoat: 0.12, clearcoatRoughness: 0.7, side: THREE.DoubleSide });
  const stripe = new THREE.MeshStandardMaterial({ color: 0xe9e5d8, roughness: 0.42, metalness: 0.12, side: THREE.DoubleSide });
  const navy = new THREE.MeshPhysicalMaterial({ color: 0x14365e, roughness: 0.34, metalness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.28, side: THREE.DoubleSide });
  const deckTex = makeDeckTexture();
  const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, color: 0xffffff, roughness: 0.9, metalness: 0.06, side: THREE.DoubleSide });
  const white = new THREE.MeshStandardMaterial({ color: 0xedece5, roughness: 0.5, metalness: 0.08 });
  const whiteTrim = new THREE.MeshStandardMaterial({ color: 0xf4f3ee, roughness: 0.42, metalness: 0.1 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x252c33, roughness: 0.5, metalness: 0.68 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6f777d, roughness: 0.42, metalness: 0.82 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xe4571d, roughness: 0.48, metalness: 0.05 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0f12, roughness: 0.72, metalness: 0.2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1a26, roughness: 0.08, metalness: 0.8, emissive: 0xffcf8a, emissiveIntensity: 0 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x1997a8, roughness: 0.42, metalness: 0.25 });
  const hatchMat = new THREE.MeshStandardMaterial({ color: 0x2c3e49, roughness: 0.6, metalness: 0.45 });
  const funnelMat = new THREE.MeshStandardMaterial({ color: 0x0e2947, roughness: 0.4, metalness: 0.32 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xdfaa22, roughness: 0.55 });
  const fireRed = new THREE.MeshStandardMaterial({ color: 0xb32017, roughness: 0.5 });
  const lampWarmMat = new THREE.MeshStandardMaterial({ color: 0xfff2d8, emissive: 0xffd79c, emissiveIntensity: 0.1, roughness: 0.3 });
  const lampRedMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2211, emissiveIntensity: 0.2 });
  const lampGreenMat = new THREE.MeshStandardMaterial({ color: 0x002200, emissive: 0x22ff66, emissiveIntensity: 0.2 });
  const lampWhiteMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xfff8e8, emissiveIntensity: 0.2 });

  const accomTex = makeAccommodationTextures();
  const accomMat = new THREE.MeshStandardMaterial({ map: accomTex.map, emissiveMap: accomTex.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.52, metalness: 0.08 });

  // ---------------- hull loft
  const stations = [-93, -92.2, -90.5, -87.5, -83, -77, -70, -61, -51, -41, -31, -21, -11, -1, 9, 19, 29, 37, 43, 48, 53, 58, 63, 68, 73, 77.5, 81.5, 85, 88, 90.5, 92.2, 93];
  const rings = [];
  for (const x of stations) {
    const yD = deckYf(x), yK = keelYf(x), bD = bDeck(x), bK = Math.min(3.0, bD * 0.38);
    const baseU = Array.from({ length: 11 }, (_, i) => Math.pow(i / 10, 0.82));
    const us1 = clamp((yD - 0.64) / (yD - yK), 0, 0.999), us2 = clamp((yD - 0.02) / (yD - yK), 0, 0.999);
    const us = [...baseU, us1, us2].sort((a, b) => a - b);
    const half = us.map((u) => { const y = yD - (yD - yK) * u; const w = bK + (bD - bK) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 0.62); return [y, w]; });
    const ring = [];
    for (let j = 0; j < half.length; j++) ring.push([x, half[j][0], -half[j][1]]);           // port deck → keel
    for (let j = half.length - 1; j >= 0; j--) ring.push([x, half[j][0], half[j][1]]);       // starboard keel → deck
    rings.push(ring);
  }
  const buckets = { red: [], stripe: [], top: [] };
  function tri(bucket, a, b, c, hint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    // drop zero-area triangles: the loft collapses to a line at the stem tip (and transom edge), which would
    // leave zero-length vertex normals that shade to NaN and black out the bloom pass for a frame
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { const t = b; b = c; c = t; }
    bucket.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }
  // guarantee unit-length finite normals on every vertex (a zero-length normal would shade to NaN)
  function fixNormals(g) {
    const na = g.attributes.normal.array;
    for (let i = 0; i < na.length; i += 3) {
      const l = Math.hypot(na[i], na[i + 1], na[i + 2]);
      if (!(l > 1e-6) || !Number.isFinite(l)) { na[i] = 0; na[i + 1] = 1; na[i + 2] = 0; }
    }
    return g;
  }
  function classify(cx, cy, cz) { return cy < 0.02 ? 'red' : cy < 0.64 ? 'stripe' : 'top'; }
  const R = 13; // points per side
  for (let i = 0; i < stations.length - 1; i++) {
    const r0 = rings[i], r1 = rings[i + 1]; const midX = (stations[i] + stations[i + 1]) / 2; const yKmid = (keelYf(stations[i]) + keelYf(stations[i + 1])) / 2;
    const interior = [midX, yKmid + 2.2, 0];
    for (let j = 0; j < 2 * R - 1; j++) {
      const a = r0[j], b = r1[j], c = r0[j + 1], d = r1[j + 1];
      if (Math.abs(a[2]) < 1e-5 && Math.abs(c[2]) < 1e-5) continue;
      const cx = (a[0] + b[0] + c[0] + d[0]) / 4, cy = (a[1] + b[1] + c[1] + d[1]) / 4, cz = (a[2] + b[2] + c[2] + d[2]) / 4;
      const hint = [cx - interior[0], cy - interior[1], cz - interior[2]];
      const key = classify(cx, cy, cz);
      tri(buckets[key], a, b, c, hint); tri(buckets[key], b, d, c, hint);
    }
  }
  // transom & stem caps
  function cap(ring, xc, hintX) {
    const ys = ring.map((p) => p[1]); const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const center = [xc, cy, 0];
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j], b = ring[(j + 1) % ring.length]; const key = classify(xc, (a[1] + b[1] + cy) / 3, 0);
      tri(buckets[key], center, a, b, [hintX, 0, 0]);
    }
  }
  cap(rings[0], stations[0] - 0.02, -1);
  const lastRing = rings[rings.length - 1].map((p) => [p[0] + 0.02, p[1], p[2]]); cap(lastRing, stations[stations.length - 1] + 0.02, 1);

  function bucketMesh(key, mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(buckets[key], 3)); g.computeVertexNormals(); fixNormals(g);
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; model.add(m); return m;
  }
  bucketMesh('red', red); bucketMesh('stripe', stripe); bucketMesh('top', navy);

  // main deck — capped across the full beam at every station, facing upward, with a procedural non-slip plating texture
  {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < stations.length; i++) {
      const x = stations[i], y = deckYf(x) - 0.02, b = bDeck(x);
      pos.push(x, y, -b, x, y, b);
      const u = ((x + 93) / 186) * 12; uv.push(u, -b / 15 + 1, u, b / 15 + 1);
    }
    for (let i = 0; i < stations.length - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); fixNormals(g);
    const m = new THREE.Mesh(g, deckMat); m.receiveShadow = true; m.castShadow = false; model.add(m);
    // watertight keel plate along the flat of bottom (safety against any pixel cracks between hull strips)
    const keelG = new THREE.BufferGeometry();
    const kp = [], kidx = [];
    for (let i = 0; i < stations.length; i++) { const x = stations[i], y = keelYf(x) - 0.03, b = Math.min(3.0, bDeck(x) * 0.38) + 0.05; kp.push(x, y, -b, x, y, b); }
    for (let i = 0; i < stations.length - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; kidx.push(a, c, b, b, c, d); }
    keelG.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); keelG.setIndex(kidx); keelG.computeVertexNormals();
    const km = new THREE.Mesh(keelG, red); model.add(km);
  }
  // bulbous bow
  {
    const g = new THREE.SphereGeometry(1, 24, 16); const m = new THREE.Mesh(g, red); m.scale.set(7.2, 3.0, 2.45); m.position.set(90.6, -4.8, 0); m.castShadow = true; model.add(m);
  }

  // ---------------- batches
  const bWhite = new Batch(), bTrim = new Batch(), bDark = new Batch(), bSteel = new Batch(), bHatch = new Batch(), bNavy = new Batch(), bOrange = new Batch(), bBlack = new Batch(), bFunnel = new Batch(), bYellow = new Batch(), bTeal = new Batch(), bRed = new Batch(), bLampW = new Batch();

  // hatch covers + coamings + lashing bridges
  for (let b = 0; b < 8; b++) {
    bHatch.add(new THREE.BoxGeometry(13.3, 0.5, 14.8), BAY_X[b], 12.0, 0);
    bHatch.add(new THREE.BoxGeometry(13.7, 0.45, 15.2), BAY_X[b], 11.5, 0);
    // reefer sockets along hatch coaming
    for (const s of [-1, 1]) bDark.add(new THREE.BoxGeometry(11.5, 0.35, 0.18), BAY_X[b], 12.15, s * 7.55);
  }
  for (let b = 0; b < 7; b++) {
    const x = BAY_X[b] + 7.5;
    for (const s of [-1, 1]) {
      bNavy.add(new THREE.BoxGeometry(0.26, 8.6, 0.26), x, 16.4, s * 7.95);
      bNavy.add(new THREE.BoxGeometry(0.2, 0.2, 0.2), x, 20.75, s * 7.95);
    }
    for (const y of [14.7, 17.3, 19.9]) bNavy.add(new THREE.BoxGeometry(0.2, 0.22, 16.1), x, y, 0);
    for (const s of [-1, 1]) bNavy.add(new THREE.BoxGeometry(0.16, 6.3, 0.16), x, 16.2, s * 4.0, 0.52, 0, 0);
  }

  // bulwark ribbon along forecastle + rails
  const ribbon = (batch, height, zInset, yOff, xs) => {
    for (const s of [-1, 1]) for (let i = 0; i < xs.length - 1; i++) {
      const x1 = xs[i], x2 = xs[i + 1], z1 = s * (bDeck(x1) - zInset), z2 = s * (bDeck(x2) - zInset);
      const y1 = deckYf(x1) + yOff, y2 = deckYf(x2) + yOff; const len = Math.hypot(x2 - x1, z2 - z1);
      const ry = Math.atan2(-(z2 - z1), x2 - x1);
      batch.add(new THREE.BoxGeometry(len + 0.14, height, 0.14), (x1 + x2) / 2, (y1 + y2) / 2 + height / 2, (z1 + z2) / 2, 0, ry, 0);
    }
  };
  const bowXs = [57, 63, 69, 75, 80, 84.5, 88, 90.6, 92.2];
  ribbon(bNavy, 1.15, 0.16, 0, bowXs);
  ribbon(bTrim, 0.1, 0.16, 1.15, bowXs);
  // forecastle breakwater V-plates
  for (const s of [-1, 1]) {
    const bx = BAY_X[7] + 7.2; // just ahead of cargo zone
    bNavy.add(new THREE.BoxGeometry(0.26, 1.9, 9.8), bx + 3.9, 12.55, s * 4.6, 0, s * 0.52, 0);
  }
  // forecastle windlasses, chain, foremast
  for (const s of [-1, 1]) {
    bDark.add(new THREE.BoxGeometry(2.4, 1.25, 2.1), 73.5, 12.95, s * 4.4);
    bSteel.add(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 12), 73.2, 13.6, s * 4.4, 0, 0, Math.PI / 2);
    bNavy.add(new THREE.BoxGeometry(16, 0.16, 0.28), 81.5, 12.5, s * 2.6, 0.08, s * -0.19, 0);
  }
  bTrim.add(new THREE.CylinderGeometry(0.22, 0.3, 9.5, 10), 66.8, 17.5, 0);
  bTrim.add(new THREE.BoxGeometry(0.18, 0.18, 3.4), 66.8, 20.2, 0);
  bTrim.add(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 8), 66.8, 21.2, 0);
  // anchors
  for (const s of [-1, 1]) {
    bDark.add(new THREE.BoxGeometry(0.5, 3.1, 1.5), 85.2, 6.4, s * (sectionW(85.2, 6.4) + 0.35), 0.25, 0, 0.18 * s);
    bDark.add(new THREE.BoxGeometry(2.6, 0.55, 1.2), 85.6, 5.0, s * (sectionW(85.6, 5.0) + 0.35));
  }
  // deck bollards along cargo zone & forecastle
  for (let x = -56; x <= 56; x += 14) for (const s of [-1, 1]) {
    const z = s * (bDeck(x) - 0.95); const y = deckYf(x) + 0.02;
    if (Math.abs(x) < 55) { bDark.add(new THREE.CylinderGeometry(0.26, 0.3, 0.62, 8), x, y + 0.31, z); bDark.add(new THREE.CylinderGeometry(0.34, 0.36, 0.12, 8), x, y + 0.06, z); bDark.add(new THREE.CylinderGeometry(0.26, 0.3, 0.62, 8), x + 1.6, y + 0.31, z); bDark.add(new THREE.CylinderGeometry(0.34, 0.36, 0.12, 8), x + 1.6, y + 0.06, z); }
  }

  // ---------------- superstructure
  const mainBlockGeo = new THREE.BoxGeometry(26, 12.4, 26);
  const mainBlock = new THREE.Mesh(mainBlockGeo, [accomMat, accomMat, white, white, accomMat, accomMat]);
  mainBlock.position.set(-75, 17.4, 0); mainBlock.castShadow = true; mainBlock.receiveShadow = true; model.add(mainBlock);
  const bridgeHouse = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 32), white); bridgeHouse.position.set(-69.5, 25.2, 0); bridgeHouse.castShadow = true; bridgeHouse.receiveShadow = true; model.add(bridgeHouse);
  bTrim.add(new THREE.BoxGeometry(18.2, 0.32, 34.6), -69.5, 26.96, 0);

  // bridge glazing + mullions
  const glassFront = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.85, 31.2), glass); glassFront.position.set(-61.4, 25.72, 0); model.add(glassFront);
  for (const s of [-1, 1]) { const gs = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.85, 0.16), glass); gs.position.set(-69.6, 25.72, s * 16.06); model.add(gs); }
  for (let z = -15; z <= 15.01; z += 3.75) bTrim.add(new THREE.BoxGeometry(0.24, 2.15, 0.16), -61.32, 25.72, z);
  bTrim.add(new THREE.BoxGeometry(0.24, 0.2, 32.4), -61.32, 26.74, 0); bTrim.add(new THREE.BoxGeometry(0.28, 0.26, 32.4), -61.32, 24.72, 0);
  for (const s of [-1, 1]) {
    for (let x = -77; x <= -62.01; x += 3.0) bTrim.add(new THREE.BoxGeometry(0.16, 2.15, 0.22), x, 25.72, s * 16.14);
    bTrim.add(new THREE.BoxGeometry(16.4, 0.2, 0.24), -69.5, 26.74, s * 16.16);
    bTrim.add(new THREE.BoxGeometry(16.4, 0.26, 0.28), -69.5, 24.72, s * 16.16);
    // bridge wing struts
    bTrim.add(new THREE.BoxGeometry(0.5, 0.5, 7.6), -64.5, 22.6, s * 13.8, s * 0.85, 0, 0);
    bTrim.add(new THREE.BoxGeometry(0.5, 0.5, 7.6), -74.5, 22.6, s * 13.8, s * 0.85, 0, 0);
  }
  // monkey island railing
  const railRect = (batch, cx, cy, cz, w, d, h, postStep = 1.8) => {
    batch.add(new THREE.BoxGeometry(w, 0.07, 0.07), cx, cy + h, cz - d / 2); batch.add(new THREE.BoxGeometry(w, 0.07, 0.07), cx, cy + h, cz + d / 2);
    batch.add(new THREE.BoxGeometry(0.07, 0.07, d), cx - w / 2, cy + h, cz); batch.add(new THREE.BoxGeometry(0.07, 0.07, d), cx + w / 2, cy + h, cz);
    batch.add(new THREE.BoxGeometry(w, 0.05, 0.05), cx, cy + h * 0.52, cz - d / 2); batch.add(new THREE.BoxGeometry(w, 0.05, 0.05), cx, cy + h * 0.52, cz + d / 2);
    for (let x = -w / 2; x <= w / 2 + 0.01; x += postStep) { batch.add(new THREE.BoxGeometry(0.06, h, 0.06), cx + x, cy + h / 2, cz - d / 2); batch.add(new THREE.BoxGeometry(0.06, h, 0.06), cx + x, cy + h / 2, cz + d / 2); }
    for (let z = -d / 2 + postStep; z < d / 2; z += postStep) { batch.add(new THREE.BoxGeometry(0.06, h, 0.06), cx - w / 2, cy + h / 2, cz + z); batch.add(new THREE.BoxGeometry(0.06, h, 0.06), cx + w / 2, cy + h / 2, cz + z); }
  };
  railRect(bTrim, -69.5, 27.12, 0, 17.8, 34.2, 1.05, 2.1);

  // mast & platforms
  for (const s of [-1, 1]) {
    bTrim.add(new THREE.BoxGeometry(0.22, 10.6, 0.22), -68.5, 32.3, s * 0.72, s * 0.065, 0, 0);
    bTrim.add(new THREE.BoxGeometry(0.22, 10.6, 0.22), -70.4, 32.3, s * 0.72, s * 0.065, 0, 0);
  }
  for (const y of [29.4, 32.1, 35.2, 37.4]) { bTrim.add(new THREE.BoxGeometry(0.16, 0.16, 1.7), -67.85, y, 0); bTrim.add(new THREE.BoxGeometry(0.16, 0.16, 1.7), -71.05, y, 0); }
  bTrim.add(new THREE.BoxGeometry(3.8, 0.12, 2.4), -69.4, 32.02, 0); bTrim.add(new THREE.BoxGeometry(3.4, 0.12, 2.2), -69.4, 35.15, 0);
  bTrim.add(new THREE.BoxGeometry(0.14, 2.6, 0.14), -69.4, 38.6, 0);
  // satcom domes & antennas
  for (const [x, y, z, r] of [[-69.5, 28.1, -5.2, 0.72], [-69.5, 28.1, 5.2, 0.72], [-66.0, 27.85, 6.8, 0.52], [-66.0, 27.85, -6.8, 0.52], [-73.5, 28.0, 0, 0.85]]) {
    bTrim.add(new THREE.CylinderGeometry(r * 0.35, r * 0.4, 0.8, 8), x, y - r * 0.5, z);
    bTrim.add(new THREE.SphereGeometry(r, 14, 10), x, y + r * 0.3, z);
  }
  for (const [x, z, h] of [[-67.3, -1.4, 5.2], [-71.4, 1.3, 6.2], [-65.8, -4.8, 4.2], [-66.8, 2.6, 4.8]]) bTrim.add(new THREE.CylinderGeometry(0.045, 0.06, h, 6), x, 27.12 + h / 2 + 1.0, z);

  // funnel
  bFunnel.add(new THREE.BoxGeometry(12.0, 17.0, 11.0), -83.5, 32.1, 0);
  bFunnel.add(new THREE.BoxGeometry(12.5, 0.5, 11.5), -83.5, 40.35, 0);
  bTeal.add(new THREE.BoxGeometry(12.14, 2.3, 11.14), -83.5, 37.3, 0);
  bTrim.add(new THREE.BoxGeometry(12.3, 0.5, 11.3), -83.5, 38.65, 0);
  bBlack.add(new THREE.BoxGeometry(12.6, 1.0, 11.6), -83.5, 41.1, 0);
  for (const x of [-80.0, -87.0]) { bBlack.add(new THREE.CylinderGeometry(1.05, 1.2, 2.6, 14), x, 42.3, 0); bBlack.add(new THREE.CylinderGeometry(1.35, 1.35, 0.35, 14), x, 43.65, 0); }
  // funnel logo decals
  const logoTex = makeTextTexture({ w: 1024, h: 640, lines: [
    { text: 'P', size: 360, weight: 700, font: FONT_COND, color: '#f4f6f6', x: 330, y: 270 },
    { text: 'PELAGIC', size: 150, weight: 700, font: FONT_COND, color: '#f4f6f6', x: 560, y: 440, spacing: 10 },
    { text: 'LINE', size: 80, weight: 600, font: FONT_COND, color: '#5fd0e0', x: 880, y: 310, spacing: 6 },
  ] });
  const logoMat = new THREE.MeshStandardMaterial({ map: logoTex, transparent: true, roughness: 0.5, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [-1, 1]) {
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 5.25), logoMat);
    logo.position.set(-83.5, 32.0, s * 5.53); if (s < 0) logo.rotation.y = Math.PI; model.add(logo);
  }

  // lifeboats + davits
  for (const s of [-1, 1]) {
    const boat = new THREE.Mesh(new THREE.CapsuleGeometry(1.72, 5.2, 8, 18), orange);
    boat.rotation.z = Math.PI / 2; boat.scale.set(1, 1, 1.12); boat.position.set(-71.2, 21.1, s * 15.05); boat.castShadow = true; model.add(boat);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.42, 2.9), whiteTrim); roof.position.set(-71.2, 22.72, s * 15.05); model.add(roof);
    const win = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.1), glass); win.position.set(-71.2, 21.55, s * 16.78); model.add(win);
    for (const x of [-75.6, -66.8]) {
      bTrim.add(new THREE.BoxGeometry(0.34, 5.4, 0.34), x, 23.6, s * 14.05);
      bTrim.add(new THREE.BoxGeometry(0.3, 0.3, 2.3), x, 26.1, s * 14.95);
      bDark.add(new THREE.CylinderGeometry(0.045, 0.045, 2.4, 6), x, 24.75, s * 15.55, 0.2, 0, 0);
    }
  }
  // stairwells, doors, life rings, fire boxes on block faces
  for (const s of [-1, 1]) {
    bTrim.add(new THREE.BoxGeometry(1.5, 12.4, 0.2), -64.2, 17.4, s * 13.08);
    bTrim.add(new THREE.BoxGeometry(1.5, 12.4, 0.2), -86.4, 17.4, s * 13.08);
    for (let d = 0; d < 5; d++) bDark.add(new THREE.BoxGeometry(1.1, 0.22, 0.26), -64.2, 13.1 + d * 2.48, s * 13.16);
  }
  for (const z of [-4.2, 4.2]) bDark.add(new THREE.BoxGeometry(0.14, 2.15, 1.15), -61.94, 12.4, z);
  bDark.add(new THREE.BoxGeometry(0.14, 2.1, 1.0), -61.94, 24.35, 0);
  for (const [z, y] of [[-2.2, 14.2], [2.2, 14.2], [-6.8, 19.2], [6.8, 19.2]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 20), fireRed); ring.position.set(-61.9, y, z); ring.rotation.y = Math.PI / 2; model.add(ring);
  }
  for (const [z, y] of [[-9, 12.4], [9, 12.4], [-9, 17.2], [9, 17.2]]) bRed.add(new THREE.BoxGeometry(0.18, 0.85, 0.65), -61.93, y, z);
  // ventilation mushrooms & deck lockers
  for (const z of [-8.5, -5.5, 5.5, 8.5]) { bTrim.add(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 10), -61.0, 11.75, z); bTrim.add(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 10), -61.0, 12.25, z); }
  for (const z of [-10.5, 10.5]) bTrim.add(new THREE.BoxGeometry(2.2, 1.5, 1.6), -60.2, 12.0, z);
  // provision crane on deck forward of block
  bYellow.add(new THREE.CylinderGeometry(0.38, 0.46, 4.2, 12), -59.4, 13.35, -9.8);
  bYellow.add(new THREE.BoxGeometry(0.42, 0.42, 7.0), -59.4, 15.7, -6.8, 0.42, 0, 0);

  // stern mooring gear
  for (const s of [-1, 1]) {
    bDark.add(new THREE.CylinderGeometry(0.95, 0.95, 2.6, 14), -90.2, 12.5, s * 5.2, 0, 0, Math.PI / 2);
    bDark.add(new THREE.BoxGeometry(3.0, 0.5, 3.0), -90.2, 11.65, s * 5.2);
    for (const dx of [-1.2, 1.2]) { bDark.add(new THREE.CylinderGeometry(0.28, 0.32, 0.7, 8), -91.8 + dx * 0.6, 11.9, s * 10.8); }
  }
  // rails around stern
  railRect(bTrim, -91.8, 11.45, 0, 0.1, 25.5, 1.0, 3.0);

  // batches → meshes
  bWhite.build(white, model); bTrim.build(whiteTrim, model); bDark.build(darkSteel, model); bSteel.build(steel, model);
  bHatch.build(hatchMat, model); bNavy.build(navy, model); bOrange.build(orange, model); bBlack.build(black, model);
  bFunnel.build(funnelMat, model); bYellow.build(yellow, model); bTeal.build(teal, model); bRed.build(fireRed, model); bLampW.build(lampWarmMat, model, false, false);

  // ---------------- decals
  const decalMat = (tex) => new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide });
  const nameTex = makeTextTexture({ w: 1536, h: 256, lines: [
    { text: 'PELAGIC', size: 196, weight: 700, font: FONT_COND, color: '#f1f4f4', x: 480, y: 128, spacing: 18 },
    { text: 'HORIZON', size: 100, weight: 700, font: FONT_COND, color: '#e9edee', x: 1130, y: 100, spacing: 8 },
    { text: 'SHANGHAI', size: 58, weight: 600, font: FONT_COND, color: '#8fd7e2', x: 1132, y: 182, spacing: 10 },
  ] });
  const nameMat = decalMat(nameTex);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(hullDecalGeo(28, 60, 8.35, 10.95, s, 24, 3, 0.09), nameMat); m.renderOrder = 2; model.add(m); }
  const draftMat = decalMat(makeDraftMarksTexture());
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(hullDecalGeo(73.5, 76.5, -1.0, 10.6, s, 2, 8, 0.085), draftMat); m.renderOrder = 2; model.add(m);
    const pm = new THREE.Mesh(hullDecalGeo(24, 27.2, 6.6, 10.8, s, 1, 1, 0.085), decalMat(makePlimsollTexture())); pm.renderOrder = 2; model.add(pm);
  }
  const sternTex = makeTextTexture({ w: 1024, h: 192, lines: [
    { text: 'PELAGIC HORIZON', size: 116, weight: 700, font: FONT_COND, color: '#eef1f0', x: 512, y: 72, spacing: 10 },
    { text: 'SHANGHAI  ·  PELAGIC LINE', size: 44, weight: 600, font: FONT_COND, color: '#d7c27a', x: 512, y: 152, spacing: 4 },
  ] });
  const sternName = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.0), decalMat(sternTex)); sternName.position.set(-93.09, 8.4, 0); sternName.rotation.y = -Math.PI / 2; model.add(sternName);

  // stern flag
  const flagMat = new THREE.MeshStandardMaterial({ map: makeFlagTexture('cn'), side: THREE.DoubleSide, roughness: 0.8 });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.25, 8, 1), flagMat); flag.position.set(-90.4, 16.6, 0); model.add(flag);
  bTrim.add(new THREE.CylinderGeometry(0.06, 0.08, 6.4, 6), -92.2, 14.4, 0, 0, 0, 0.18);
  const flagBase = flag.geometry.attributes.position.array.slice();

  // ---------------- rudder & propeller
  const propGroup = new THREE.Group(); propGroup.position.set(-89.2, -6.9, 0); tilt.add(propGroup);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 1.8, 16), steel); hub.rotation.z = Math.PI / 2; propGroup.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 1.5), steel);
    blade.position.set(0, 0, 0); blade.geometry.translate(0, 2.2, 0); blade.rotation.x = (i / 4) * TAU; blade.rotation.y = 0.5;
    const pivot = new THREE.Group(); pivot.rotation.x = (i / 4) * TAU; const inner = new THREE.Mesh(blade.geometry, steel); inner.rotation.y = 0.5; inner.castShadow = true; pivot.add(inner); propGroup.add(pivot);
  }
  const rudder = new THREE.Group(); rudder.position.set(-94.2, -6.4, 0); tilt.add(rudder);
  const rudderBlade = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.6, 0.55), red); rudderBlade.position.set(-1.4, 0, 0); rudderBlade.geometry.translate(0, 0, 0); rudderBlade.castShadow = true; rudder.add(rudderBlade);
  const rudderStock = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5.0, 10), steel); rudderStock.position.set(0, 1.8, 0); rudder.add(rudderStock);

  // ---------------- animated radar scanners
  const radar1 = new THREE.Group(); radar1.position.set(-69.4, 32.32, 0); tilt.add(radar1);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 4.8), whiteTrim); r1.position.z = 2.4; radar1.add(r1);
  const radar1b = r1.clone(); radar1b.position.z = -2.4; radar1.add(radar1b);
  const radar2 = new THREE.Group(); radar2.position.set(-66.6, 29.0, -4.0); tilt.add(radar2);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 3.4), whiteTrim); r2.position.z = 1.7; radar2.add(r2);
  const r2b = r2.clone(); r2b.position.z = -1.7; radar2.add(r2b);
  bTrim.add(new THREE.CylinderGeometry(0.16, 0.2, 1.9, 8), -66.6, 27.95, -4.0);

  // ---------------- navigation lights & glows
  const glowTex = makeGlowTexture();
  const glows = [];
  function addGlow(x, y, z, color, size, base = 1, blink = null) {
    const mat = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.setScalar(size); tilt.add(sp);
    const g = { sp, base, blink, phase: Math.random() * 10 }; glows.push(g); return g;
  }
  function addLamp(x, y, z, mat, glowColor, size) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mat); m.position.set(x, y, z); tilt.add(m); return m;
  }
  // nav lights
  addLamp(-62.6, 26.95, -16.55, lampRedMat, 0xff3020, 0.01); addGlow(-62.6, 26.95, -16.55, 0xff3524, 4.2, 1);
  addLamp(-62.6, 26.95, 16.55, lampGreenMat, 0x22ff66, 0.01); addGlow(-62.6, 26.95, 16.55, 0x2cff72, 4.2, 1);
  addLamp(-69.4, 39.9, 0, lampWhiteMat, 0xfff6e6, 0.01); addGlow(-69.4, 39.9, 0, 0xfff2da, 5.6, 1);
  addLamp(66.8, 22.4, 0, lampWhiteMat, 0xfff6e6, 0.01); addGlow(66.8, 22.4, 0, 0xfff2da, 4.6, 0.95);
  addLamp(-93.2, 13.2, 0, lampWhiteMat, 0xfff6e6, 0.01); addGlow(-93.2, 13.2, 0, 0xfff2da, 3.6, 0.9);
  // funnel beacons (blink)
  for (const x of [-79.0, -88.0]) { addLamp(x, 42.1, 4.4, lampRedMat, 0xff2a1a, 0.01); addGlow(x, 42.1, 4.4, 0xff3020, 3.0, 1.0, { speed: 2.4 }); addGlow(x, 42.1, -4.4, 0xff3020, 3.0, 1.0, { speed: 2.4 }); }
  // mast & deck flood lamps (steady warm)
  addGlow(-61.7, 26.9, -10, 0xffe3b8, 5.0, 0.85); addGlow(-61.7, 26.9, 10, 0xffe3b8, 5.0, 0.85);
  addGlow(-68.0, 32.6, 0, 0xffe8c6, 3.4, 0.8); addGlow(-70.5, 35.6, 0, 0xffe8c6, 3.0, 0.75);
  for (const x of [-59.6, -58.9]) { } // noop
  addGlow(24, 24.7, 0, 0xffe2b8, 5.5, 0.55); addGlow(-20, 24.7, 0, 0xffe2b8, 5.5, 0.55);
  // glowing lamp fixtures
  bTrim.add(new THREE.BoxGeometry(0.5, 0.25, 0.5), -61.6, 26.8, -10); bTrim.add(new THREE.BoxGeometry(0.5, 0.25, 0.5), -61.6, 26.8, 10);

  // interior lights
  addGlow(-61.2, 25.75, -8, 0xffd9a0, 6.5, 0.35); addGlow(-61.2, 25.75, 8, 0xffd9a0, 6.5, 0.35);

  // spotlights for night deck illumination
  const spotDeck = new THREE.SpotLight(0xffe0b0, 0, 200, 0.78, 0.65, 1.15); spotDeck.position.set(-60.5, 27.4, 0);
  const spotTarget1 = new THREE.Object3D(); spotTarget1.position.set(8, 11, 0); tilt.add(spotTarget1); spotDeck.target = spotTarget1; tilt.add(spotDeck);
  const spotAft = new THREE.SpotLight(0xffe0b0, 0, 110, 0.95, 0.7, 1.2); spotAft.position.set(-62, 27.2, 0); const spotTarget2 = new THREE.Object3D(); spotTarget2.position.set(-88, 12, 0); tilt.add(spotTarget2); spotAft.target = spotTarget2; tilt.add(spotAft);

  // ---------------- API
  const ship = {
    root, tilt, model, mats: { red, stripe, navy, deckMat, white, whiteTrim, darkSteel, steel, orange, black, glass, teal, funnelMat, hatchMat, accomMat, lampRedMat, lampGreenMat, lampWhiteMat, lampWarmMat },
    glows, slots: CARGO_SLOTS, radar1, radar2, propGroup, rudder, flag, flagBase,
    smokeOrigin: new THREE.Vector3(-83.5, 43.9, 0),
    bridgeCam: { local: new THREE.Vector3(-60.6, 26.0, 0), look: new THREE.Vector3(40, 18, 0) },
    seabed: 0,
    _t: 0,
    setRudder(rad) { rudder.rotation.y = clamp(rad, -0.62, 0.62); },
    setNight(night, time) {
      glass.emissiveIntensity = night * 0.8; accomMat.emissiveIntensity = night * 1.05;
      lampRedMat.emissiveIntensity = 0.25 + night * 4; lampGreenMat.emissiveIntensity = 0.25 + night * 4; lampWhiteMat.emissiveIntensity = 0.25 + night * 4.5; lampWarmMat.emissiveIntensity = 0.1 + night * 2.4;
      for (const g of glows) {
        let o = night * g.base * 0.58;
        if (g.blink) { const s = Math.sin(time * g.blink.speed * Math.PI + g.phase); o *= s > -0.2 ? 1 : 0.06; }
        g.sp.material.opacity = o; g.sp.visible = o > 0.01;
      }
      spotDeck.intensity = night * 1500; spotAft.intensity = night * 520;
    },
    update(dt, speedKn = 0, night = 0, time = 0) {
      this._t += dt;
      propGroup.rotation.x += dt * (0.6 + speedKn * 1.8);
      radar1.rotation.y += dt * 2.4; radar2.rotation.y += dt * 2.9;
      // flag flutter
      const p = flag.geometry.attributes.position; const arr = p.array;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = flagBase[i], by = flagBase[i + 1]; const k = (bx + 1.7) / 3.4;
        arr[i + 2] = Math.sin(this._t * 4.2 + k * 6.0 + by * 1.4) * 0.28 * k;
        arr[i + 1] = by + Math.sin(this._t * 3.1 + k * 4.0) * 0.05 * k;
      }
      p.needsUpdate = true;
      this.setNight(night, time);
    },
  };
  return ship;
}
