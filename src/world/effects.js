// Atmospheric effects: funnel smoke, bow spray, rain, seagulls.
import * as THREE from 'three';
import { clamp, lerp, damp, TAU, makeRng } from '../core/utils.js';
import { makeSmokeTexture, makeSoftCircle } from '../textures/textures.js';

const POINT_VERT = /* glsl */`
attribute float aSize; attribute float aAlpha; attribute float aTint;
uniform float uScale; varying float vAlpha; varying float vTint;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(aSize * uScale / max(-mv.z, 1.0), 600.0);
  gl_Position = projectionMatrix * mv; vAlpha = aAlpha; vTint = aTint;
}`;
const POINT_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uMap; uniform vec3 uColor;
varying float vAlpha; varying float vTint;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  vec3 col = uColor * vTint;
  gl_FragColor = vec4(col, t.a * vAlpha);
}`;

class ParticlePool {
  constructor(scene, count, map, { additive = false } = {}) {
    this.count = count; this.pos = new Float32Array(count * 3); this.size = new Float32Array(count); this.alpha = new Float32Array(count); this.tint = new Float32Array(count);
    this.data = Array.from({ length: count }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, size0: 1, size1: 2, alpha: 0.5, drag: 0, grav: 0, tint0: 1, tint1: 1 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aTint', new THREE.BufferAttribute(this.tint, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.uniforms = { uMap: { value: map }, uColor: { value: new THREE.Color(0.7, 0.72, 0.75) }, uScale: { value: 900 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
    this.cursor = 0;
  }
  emit(p) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.count;
    Object.assign(this.data[i], { life: 0, max: 3, vx: 0, vy: 0, vz: 0, size0: 1, size1: 3, alpha: 0.5, drag: 0.2, grav: 0, tint0: 1, tint1: 1 }, p);
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
  }
  update(dt) {
    for (let i = 0; i < this.count; i++) {
      const d = this.data[i];
      if (d.life >= d.max) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      d.life += dt; const k = clamp(d.life / d.max, 0, 1);
      const dr = Math.exp(-d.drag * dt);
      d.vx *= dr; d.vz *= dr; d.vy = d.vy * dr + d.grav * dt;
      this.pos[i * 3] += d.vx * dt; this.pos[i * 3 + 1] += d.vy * dt; this.pos[i * 3 + 2] += d.vz * dt;
      this.size[i] = lerp(d.size0, d.size1, k);
      this.alpha[i] = d.alpha * Math.pow(Math.sin(Math.min(1, k) * Math.PI), 0.55) * (k < 0.15 ? k / 0.15 : 1);
      this.tint[i] = lerp(d.tint0, d.tint1, k);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true; g.attributes.aTint.needsUpdate = true;
  }
}

export class ShipEffects {
  constructor(scene) {
    const smokeTex = makeSmokeTexture();
    this.smoke = new ParticlePool(scene, 56, smokeTex);
    this.spray = new ParticlePool(scene, 90, makeSoftCircle());
    this.smokeAcc = 0; this.sprayAcc = 0; this._v = new THREE.Vector3();
    this.rng = makeRng(1337);
  }
  update(dt, ship, { speedKn = 0, throttle = 0, day = 1, ambient = 0.5, storm = 0, wind = [0.42, -0.91], viewH = 900, fov = 50, time = 0, camera } = {}) {
    const scale = viewH / (2 * Math.tan((fov * Math.PI / 180) / 2));
    this.smoke.uniforms.uScale.value = scale; this.spray.uniforms.uScale.value = scale;
    const rng = this.rng;
    // smoke
    const surf = 0.25 + Math.min(1, Math.abs(throttle)) * 0.75 + (speedKn > 1 ? 0.15 : 0);
    this.smokeAcc += dt * (4.5 + surf * 7.0);
    ship.tilt.updateWorldMatrix(true, false);
    const org = this._v.copy(ship.smokeOrigin); ship.tilt.localToWorld(org);
    while (this.smokeAcc >= 1) {
      this.smokeAcc -= 1;
      const windy = 1 + storm * 1.6;
      this.smoke.emit({
        x: org.x + (rng() - 0.5) * 1.6, y: org.y, z: org.z + (rng() - 0.5) * 1.2,
        vx: wind[0] * (1.5 + rng() * 1.2) * windy * 2.2 + (rng() - 0.5), vy: 4.2 + rng() * 2.4 + surf * 1.8, vz: wind[1] * (1.5 + rng() * 1.2) * windy * 2.2 + (rng() - 0.5),
        max: 4.2 + rng() * 2.6, size0: 2.4 + rng() * 1.6, size1: 16 + rng() * 12, alpha: 0.38 + rng() * 0.16, drag: 0.22, grav: 0.25,
        tint0: 0.55 + rng() * 0.1, tint1: 0.95,
      });
    }
    const smokeCol = this.smoke.uniforms.uColor.value;
    const amb = clamp(ambient * 1.3, 0.16, 1.0); smokeCol.setRGB(amb * 0.86, amb * 0.88, amb * 0.9);
    this.smoke.update(dt);

    // bow spray
    const sp = clamp((speedKn - 3) / 14, 0, 1.2) * (0.5 + storm * 0.9);
    if (sp > 0.03) {
      this.sprayAcc += dt * (6 + sp * 38);
      const bowL = ship.tilt.localToWorld(new THREE.Vector3(84, 0.6, -6.5));
      const bowR = ship.tilt.localToWorld(new THREE.Vector3(84, 0.6, 6.5));
      while (this.sprayAcc >= 1) {
        this.sprayAcc -= 1; const side = rng() < 0.5 ? bowL : bowR; const out = (side === bowL ? -1 : 1);
        const fwd = ship._fwdXZ || { x: 1, z: 0 };
        this.spray.emit({
          x: side.x + (rng() - 0.5) * 2, y: side.y + rng() * 1.2, z: side.z + (rng() - 0.5) * 2,
          vx: fwd.x * (3 + rng() * 5) + side.x * 0 + out * (rng() * 3.5), vy: 2.2 + rng() * 3.8 * (0.6 + sp), vz: fwd.z * (3 + rng() * 5),
          max: 1.1 + rng() * 0.9, size0: 2.0 + rng() * 2.2, size1: 8 + rng() * 7, alpha: 0.42 + rng() * 0.25, drag: 0.7, grav: -6.5, tint0: 1, tint1: 0.92,
        });
      }
    }
    const sc = this.spray.uniforms.uColor.value; const sl = clamp(ambient * 1.9 + 0.18, 0.3, 1.25); sc.setRGB(sl * 0.92, sl * 0.97, sl * 1.02);
    this.spray.update(dt);
  }
}

export class RainSystem {
  constructor(scene, count = 1500) {
    this.count = count; this.rng = makeRng(555);
    this.box = { w: 58, h: 34, d: 58 };
    this.drops = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { this.drops[i * 4] = (this.rng() - 0.5) * this.box.w; this.drops[i * 4 + 1] = this.rng() * this.box.h; this.drops[i * 4 + 2] = (this.rng() - 0.5) * this.box.d; this.drops[i * 4 + 3] = 0.75 + this.rng() * 0.5; }
    this.pos = new Float32Array(count * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mat = new THREE.LineBasicMaterial({ color: 0x9fbcd8, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.lines = new THREE.LineSegments(g, this.mat); this.lines.frustumCulled = false; this.lines.renderOrder = 8; scene.add(this.lines);
    this.amount = 0;
  }
  update(dt, camera, amount, wind = [0.42, -0.91], speedMul = 1) {
    this.amount = damp(this.amount, amount, 1.4, dt);
    this.lines.visible = this.amount > 0.02;
    this.mat.opacity = this.amount * 0.34;
    if (!this.lines.visible) return;
    this.lines.position.copy(camera.position);
    const { w, h, d } = this.box; const n = Math.floor(this.count * clamp(this.amount * 1.15, 0, 1));
    const fall = 34 * speedMul, wx = wind[0] * 9, wz = wind[1] * 9;
    for (let i = 0; i < this.count; i++) {
      const k = i * 4; const sp = this.drops[k + 3];
      this.drops[k + 1] -= fall * sp * dt; this.drops[k] += wx * dt; this.drops[k + 2] += wz * dt;
      if (this.drops[k + 1] < -4) { this.drops[k + 1] += h; this.drops[k] = (this.rng() - 0.5) * w; this.drops[k + 2] = (this.rng() - 0.5) * d; }
      if (this.drops[k] > w / 2) this.drops[k] -= w; if (this.drops[k] < -w / 2) this.drops[k] += w;
      if (this.drops[k + 2] > d / 2) this.drops[k + 2] -= d; if (this.drops[k + 2] < -d / 2) this.drops[k + 2] += d;
      const o = i * 6;
      if (i < n) {
        const x = this.drops[k], y = this.drops[k + 1] - 5, z = this.drops[k + 2];
        const len = 0.55 * sp;
        this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
        this.pos[o + 3] = x - wind[0] * len * 0.45; this.pos[o + 4] = y + len * 1.85; this.pos[o + 5] = z - wind[1] * len * 0.45;
      } else { this.pos[o] = this.pos[o + 1] = this.pos[o + 2] = 0; this.pos[o + 3] = this.pos[o + 4] = this.pos[o + 5] = 0; }
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

export class GullFlock {
  constructor(scene, count = 16) {
    this.group = new THREE.Group(); scene.add(this.group); this.birds = []; this.rng = makeRng(808);
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.25, 1.3, 0.18, 0.1, 0, 0, 0.25, 1.3, 0.18, 0.1, 0, 0, -0.25], 3)); wingGeo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xe9edf0, roughness: 0.85, side: THREE.DoubleSide });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < count; i++) {
      const b = new THREE.Group();
      const L = new THREE.Mesh(wingGeo, mat); L.scale.x = 1; const R = new THREE.Mesh(wingGeo, mat); R.scale.x = -1;
      const Ld = new THREE.Mesh(wingGeo, matDark); Ld.scale.set(0.45, 1, 1); Ld.position.set(1.05, 0.02, 0.0); R.add(Ld); const R2 = Ld.clone(); R2.scale.x = -0.45; R2.position.x = -1.05;
      b.add(L, R, Ld); L.add(Ld); // mirrored tips
      this.group.add(b);
      b.userData = { cx: (this.rng() - 0.5) * 520, cz: 40 + this.rng() * 380, cy: 26 + this.rng() * 42, r: 28 + this.rng() * 70, speed: (0.16 + this.rng() * 0.18) * (this.rng() < 0.5 ? 1 : -1), phase: this.rng() * TAU, flap: 5 + this.rng() * 3, L, R, s: 1.2 + this.rng() * 0.9 };
    }
    this.anchor = new THREE.Vector3(0, 0, 200); this.visible = 1;
  }
  update(dt, time, { day = 1, storm = 0, rain = 0, harbor = 1, camera } = {}) {
    const vis = clamp(harbor * (1 - storm * 0.85) * (1 - rain * 0.6) * (day * 1.2 - 0.15), 0, 1);
    this.visible = damp(this.visible, vis, 1.5, dt);
    this.group.visible = this.visible > 0.05;
    if (!this.group.visible) return;
    for (const b of this.birds) {
      const u = b.userData; u.phase += dt * u.speed;
      const x = u.cx + Math.cos(u.phase) * u.r, z = u.cz + Math.sin(u.phase) * u.r * 0.7;
      const y = u.cy + Math.sin(u.phase * 2.3) * 4.5;
      b.position.set(x, y, z);
      const dir = Math.sign(u.speed); const nx = -Math.sin(u.phase) * dir, nz = Math.cos(u.phase) * 0.7 * dir;
      b.rotation.y = Math.atan2(-nz, nx); b.rotation.z = Math.sin(u.phase * 2.0) * 0.25; b.scale.setScalar(u.s);
      const fl = Math.sin(time * u.flap + u.cx) * 0.55 + 0.12;
      u.L.rotation.z = fl; u.R.rotation.z = -fl;
    }
  }
}