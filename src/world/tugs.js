// Harbor tugs used for unberthing and berthing manoeuvres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, damp, DEG } from '../core/utils.js';
import { makeGlowTexture } from '../textures/textures.js';

class B {
  constructor() { this.g = []; }
  add(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m); this.g.push(geo.index ? geo.toNonIndexed() : geo);
  }
  build(mat, parent, cast = true) { if (!this.g.length) return; const g = mergeGeometries(this.g, false); this.g.forEach((x) => x.dispose()); this.g = []; const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); }
}

function makeTug(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const tilt = new THREE.Group(); root.add(tilt);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const black = std({ color: 0x15191d, roughness: 0.6, metalness: 0.3 });
  const red = std({ color: 0x8c2b20, roughness: 0.6, metalness: 0.15 });
  const white = std({ color: 0xeeece5, roughness: 0.5, metalness: 0.1 });
  const orange = std({ color: 0xe25a1c, roughness: 0.5, metalness: 0.12 });
  const dark = std({ color: 0x24292e, roughness: 0.6, metalness: 0.5 });
  const glass = std({ color: 0x0d1a24, roughness: 0.1, metalness: 0.7, emissive: 0xffd08a, emissiveIntensity: 0.2 });
  const rubber = std({ color: 0x121416, roughness: 0.95 });
  const lamp = std({ color: 0x555555, emissive: 0xfff2d8, emissiveIntensity: 1 });
  const bh = new B(), bw = new B(), bo = new B(), bd = new B(), br = new B(), bg = new B(), bl = new B(), blk = new B();
  // hull: rounded, raked bow (bow +X)
  const hull = new THREE.CapsuleGeometry(4.2, 15.5, 8, 18); hull.rotateZ(Math.PI / 2); hull.scale(1, 0.62, 1.02); bh.add(hull, 0, 0.9, 0);
  // lower antifouling band
  const band = new THREE.CapsuleGeometry(4.05, 15.0, 8, 18); band.rotateZ(Math.PI / 2); band.scale(1, 0.36, 1.06); br.add(band, 0, -0.9, 0);
  // deck plate
  bw.add(new THREE.BoxGeometry(18.5, 0.35, 7.2), -2.0, 2.65, 0);
  bh.add(new THREE.BoxGeometry(13.0, 0.5, 8.0), -3.5, 2.4, 0);
  // deckhouse
  bw.add(new THREE.BoxGeometry(9.0, 3.6, 6.6), -4.0, 4.45, 0);
  bw.add(new THREE.BoxGeometry(6.4, 1.9, 5.6), -2.2, 7.1, 0);
  for (const s of [-1, 1]) bg.add(new THREE.BoxGeometry(5.2, 0.95, 0.12), -2.3, 7.35, s * 2.86);
  bg.add(new THREE.BoxGeometry(0.12, 0.95, 4.8), 1.04, 7.35, 0);
  bw.add(new THREE.BoxGeometry(7.4, 0.3, 6.2), -2.2, 8.2, 0);
  // funnel
  bo.add(new THREE.CylinderGeometry(1.55, 1.9, 4.6, 12), -6.6, 8.2, 0); blk.add(new THREE.CylinderGeometry(1.62, 1.62, 0.8, 12), -6.6, 10.2, 0); bw.add(new THREE.CylinderGeometry(1.6, 1.6, 0.6, 12), -6.6, 9.2, 0);
  // mast & lights
  bd.add(new THREE.CylinderGeometry(0.18, 0.26, 6.0, 8), -1.0, 11.2, 0); bd.add(new THREE.BoxGeometry(0.18, 0.18, 4.0), -1.0, 12.6, 0);
  bl.add(new THREE.BoxGeometry(0.5, 0.35, 0.5), -1.0, 14.2, 0); bl.add(new THREE.BoxGeometry(0.4, 0.3, 0.4), 1.15, 8.5, 0);
  // bow winch / towing bitts
  bd.add(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 12), 4.0, 3.1, 0, Math.PI / 2, 0, 0);
  bd.add(new THREE.BoxGeometry(1.0, 1.2, 6.4), 7.6, 3.0, 0);
  for (const x of [5.8, 8.0]) for (const s of [-1, 1]) bd.add(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 8), x, 3.25, s * 2.8);
  // tires as fenders along both sides
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { br.add(new THREE.TorusGeometry(0.85, 0.34, 7, 14), -8.0 + i * 3.2, 1.35, s * 4.25, 0, 0, 0); }
  // life raft / boxes
  bw.add(new THREE.CylinderGeometry(0.5, 0.5, 1.5, 10), -7.5, 7.3, 2.2, Math.PI / 2, 0, 0); bw.add(new THREE.CylinderGeometry(0.5, 0.5, 1.5, 10), -7.5, 7.3, -2.2, Math.PI / 2, 0, 0);
  bh.build(black, tilt); bw.build(white, tilt); bo.build(orange, tilt); bd.build(dark, tilt); br.build(red, tilt); bg.build(glass, tilt); bl.build(lamp, tilt); blk.build(rubber, tilt);
  // glows
  const glowTex = makeGlowTexture();
  const glows = [];
  const addGlow = (x, y, z, color, size) => { const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(size); tilt.add(sp); glows.push({ sp, base: 1 }); };
  addGlow(-1.0, 14.4, 0, 0xfff0d4, 5); addGlow(1.3, 8.5, 0, 0xfff0d4, 4); addGlow(-2.2, 8.3, -3.2, 0xff3020, 3.4); addGlow(-2.2, 8.3, 3.2, 0x2cff7c, 3.4);
  return { root, tilt, glows, cur: { x: 0, z: 0, h: 90, y: 0 }, target: null, active: false };
}

export class TugSystem {
  constructor(scene) { this.tugs = [makeTug(scene), makeTug(scene)]; }
  hideAll() { for (const t of this.tugs) { t.active = false; t.root.visible = false; } }
  setTarget(i, x, z, headingDeg, y = 0) { const t = this.tugs[i]; t.target = { x, z, h: headingDeg, y }; if (!t.active) { t.active = true; t.cur.x = x; t.cur.z = z; t.cur.h = headingDeg; t.cur.y = y; t.root.visible = true; } }
  update(dt, time, night) {
    for (let i = 0; i < this.tugs.length; i++) {
      const t = this.tugs[i];
      if (!t.active) continue; const tg = t.target; if (!tg) continue;
      const k = 1 - Math.exp(-3.2 * dt);
      t.cur.x = lerp(t.cur.x, tg.x, k); t.cur.z = lerp(t.cur.z, tg.z, k); t.cur.y = lerp(t.cur.y, tg.y, k);
      let dh = ((tg.h - t.cur.h + 540) % 360) - 180; t.cur.h += dh * k;
      t.root.position.set(t.cur.x, t.cur.y, t.cur.z);
      t.root.rotation.y = Math.PI / 2 - t.cur.h * DEG;
      t.tilt.rotation.z = Math.sin(time * 1.7 + i * 2) * 0.025; t.tilt.rotation.x = Math.sin(time * 1.3 + i) * 0.03;
      for (const g of t.glows) { const o = night * g.base; g.sp.material.opacity = o; g.sp.visible = o > 0.02; }
    }
  }
}
