// Instanced shipping containers with an atlas of fictional carriers, colour variation and animated transforms.
import * as THREE from 'three';
import { makeRng } from '../core/utils.js';

export class ContainerSystem {
  constructor(scene, atlasMap, max = 1500) {
    this.scene = scene; this.max = max; this.next = 0;
    const geo = new THREE.BoxGeometry(12.19, 2.59, 2.44);
    // face order: px, nx, py, ny, pz, nz → kinds: 1 = door(end), 2 = roof/bottom, 0 = long side
    const kinds = new Float32Array(24);
    const seq = [1, 1, 2, 2, 0, 0];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) kinds[f * 4 + v] = seq[f];
    geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    const colArr = new Float32Array(max); geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(colArr, 1));

    const mat = new THREE.MeshStandardMaterial({ map: atlasMap, roughness: 0.62, metalness: 0.22 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float aCol;\nattribute float aKind;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vec2 _tuv;
        if (aKind < 0.5) { _tuv = vec2(uv.x * 0.2 + aCol * 0.2, 0.5 + uv.y * 0.5); }
        else if (aKind < 1.5) { _tuv = vec2(uv.x * 0.2 + aCol * 0.2, uv.y * 0.5); }
        else { _tuv = vec2((aCol + 0.015 + uv.x * 0.055) * 0.2, 0.5 + (0.918 + uv.y * 0.05) * 0.5); }
        vMapUv = _tuv;`);
    };
    mat.customProgramCacheKey = () => 'pelagic-container-atlas-v1';

    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.mesh.visible = true;
    scene.add(this.mesh);
    this.colArr = colArr;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._e = new THREE.Euler();
    for (let i = 0; i < max; i++) { this._m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this._m); }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.rng = makeRng(90210);
  }

  alloc({ x = 0, y = -100, z = 0, ry = 0, tile = 0, bright = 1, tint = null, visible = true } = {}) {
    if (this.next >= this.max) return -1;
    const id = this.next++;
    this.colArr[id] = tile;
    const rng = this.rng;
    const b = bright * rng.range(0.82, 1.02);
    if (tint) this.mesh.setColorAt(id, new THREE.Color(tint[0] * b, tint[1] * b, tint[2] * b));
    else this.mesh.setColorAt(id, new THREE.Color(b, b * rng.range(0.95, 1.0), b * rng.range(0.9, 1.0)));
    if (visible) this.set(id, x, y, z, ry); else this.hide(id);
    this.mesh.instanceColor.needsUpdate = true;
    return id;
  }

  // quick allocator that reuses the shared buffers
  allocMany(n, fn) { const ids = []; for (let i = 0; i < n; i++) { const p = fn(i); if (p) ids.push(this.alloc(p)); } return ids; }

  set(id, x, y, z, ry = 0, rz = 0, rx = 0, scale = 1) {
    if (id < 0) return;
    this._p.set(x, y, z); this._e.set(rx, ry, rz, 'YXZ'); this._q.setFromEuler(this._e); this._s.set(scale, scale, scale);
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(id, this._m);
    this.dirty = true;
  }
  setMatrixAt(id, m) { if (id < 0) return; this.mesh.setMatrixAt(id, m); this.dirty = true; }
  hide(id) { if (id < 0) return; this._m.makeScale(0, 0, 0); this.mesh.setMatrixAt(id, this._m); this.dirty = true; }
  showAt(id, x, y, z, ry = 0) { this.set(id, x, y, z, ry); }
  setBrightness(id, r, g, b) { if (id < 0) return; this.mesh.setColorAt(id, new THREE.Color(r, g, b)); this.mesh.instanceColor.needsUpdate = true; }

  flush() {
    if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.geometry.getAttribute('aCol').needsUpdate = true; this.dirty = false; }
  }
  reset() {
    this.next = 0;
    for (let i = 0; i < this.max; i++) { this._m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this._m); }
    this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false;
  }
  pickTile(rng, weights) {
    // brand distribution: PELAGIC is the home carrier, slightly favoured
    const r = rng();
    if (r < 0.28) return 0; if (r < 0.48) return 1; if (r < 0.66) return 2; if (r < 0.83) return 3; return 4;
  }
}
